// Essai de bout en bout de la mise à jour automatique, sous Windows, avec le vrai exe et une fausse page de Release.
// Lancé par GitHub Actions (« Run workflow », case « Essayer la mise à jour automatique »).
// Usage : node essai-maj.mjs <ancien exe> <exe 99.0.0> <zip contenant STARPIT-telemetrie-v99.0.0.exe> <version de l'ancien exe>
// Les deux exe doivent être compilés avec COCKPIT_MAJ_API=http://127.0.0.1:8499/latest.
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [oldExe, newExe, zipPath, OLD_VERSION] = process.argv.slice(2);
const PORT = 8499;
const DEBUG_PORT = 9333; // ouvert seulement dans les deux exe d'essai (additionalBrowserArgs, construire-windows.yml)
const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const oldSha = sha(oldExe), newSha = sha(newExe), zipSha = sha(zipPath);

let answer = null; // réponse de la fausse page ; null = ne répond jamais
let checks = 0, downloads = 0;
const server = createServer((req, res) => {
  if (req.url === "/zip") { downloads++; res.end(readFileSync(zipPath)); return; }
  checks++;
  if (answer) res.end(JSON.stringify(answer));
});
const release = (tag, digest = zipSha, name = `STARPIT-telemetrie-${tag}.zip`) =>
  ({ tag_name: tag, assets: [{ name, browser_download_url: `http://127.0.0.1:${PORT}/zip`, digest: `sha256:${digest}` }] });

let IMAGE = "cockpit-essai.exe";
const running = () => execFileSync("tasklist", ["/FI", `IMAGENAME eq ${IMAGE}`, "/FO", "CSV", "/NH"], { encoding: "utf8" })
  .split("\n").filter((l) => l.includes(IMAGE)).length;
/** Titre de la fenêtre, lu par Windows (dernière colonne de tasklist /V). */
const title = () => execFileSync("tasklist", ["/V", "/FI", `IMAGENAME eq ${IMAGE}`, "/FO", "CSV", "/NH"], { encoding: "latin1" })
  .trim().split('","').pop().replace(/"$/, "");
async function until(test, ms) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(500)) if (test()) return true;
  return test();
}

let failed = 0;
function expect(what, ok) { console.log(`  ${ok ? "OK   " : "ÉCHEC"} ${what}`); if (!ok) failed++; }

async function scenario(title, response, check, image = "cockpit-essai.exe") {
  IMAGE = image;
  console.log(title);
  answer = response; checks = 0; downloads = 0;
  const dir = mkdtempSync(join(tmpdir(), "cockpit-essai-"));
  const exe = join(dir, IMAGE);
  copyFileSync(oldExe, exe);
  spawn(exe, [], { detached: true, stdio: "ignore" }).unref();
  await check(exe, dir);
  for (const im of new Set([image, IMAGE])) try { execFileSync("taskkill", ["/F", "/T", "/IM", im], { stdio: "ignore" }); } catch { /* déjà fermée */ }
  await until(() => running() === 0, 10000);
}
const unchanged = (asked) => async (exe, dir) => {
  if (asked) expect("l'app a interrogé la page des Releases", await until(() => checks > 0, 30000));
  await wait(asked ? 6000 : 12000);
  if (!asked) console.log(`  titre : ${title()}`);
  expect("le titre de la fenêtre donne la version", / v\d+\.\d+\.\d+(-[\w.]+)?$/.test(title()) && !title().endsWith("v99.0.0"));
  expect("l'app reste ouverte", running() === 1);
  expect("l'exe n'a pas changé, aucun fichier en trop", sha(exe) === oldSha && readdirSync(dir).length === 1);
};
const updated = async (exe, dir) => {
  expect("l'exe est remplacé", await until(() => { try { return sha(exe) === newSha; } catch { return false; } }, 45000));
  expect("les licences sont à côté", existsSync(join(dir, "licences", "LICENSE.txt")));
  // Seule la nouvelle app, une fois relancée, peut supprimer l'ancien exe et interroger la page une 2e fois.
  expect("l'app a redémarré seule sur la nouvelle version", await until(() => checks >= 2, 30000));
  expect("l'ancien exe est supprimé", await until(() => !existsSync(`${exe}.ancien`), 15000));
  await wait(6000);
  expect("le titre donne la nouvelle version", title().endsWith(" v99.0.0"));
  expect("une seule app ouverte, un seul téléchargement (pas de boucle)", running() === 1 && downloads === 1);
};

await scenario("Hors ligne (connexion refusée)", null, unchanged(false));
await new Promise((r) => server.listen(PORT, "127.0.0.1", r));
await scenario("GitHub ne répond pas", null, unchanged(true));
await scenario("Release plus ancienne", release("v1.0.0"), unchanged(true));
await scenario("Release sans zip (compilation en cours)", release("v99.0.0", zipSha, "autre.txt"), unchanged(true));
await scenario("Téléchargement abîmé", release("v99.0.0", "0".repeat(64)), unchanged(true));
await scenario("Nouvelle version", release("v99.0.0"), updated);
/** Exe téléchargé, avec sa version dans le nom : le numéro suit la version et la nouvelle app démarre sous ce nom. */
const renamed = async (exe, dir) => {
  IMAGE = "STARPIT-telemetrie-v99.0.0.exe";
  await updated(join(dir, IMAGE), dir);
  expect("l'exe au nom périmé a disparu", !existsSync(exe) && readdirSync(dir).sort().join() === `${IMAGE},licences`);
};
await scenario("Nouvelle version, exe avec sa version dans le nom", release("v99.0.0"), renamed, `STARPIT-telemetrie-v${OLD_VERSION}.exe`);

/** Exécute du JavaScript dans la page de l'app, par le port de débogage de WebView2. */
async function page(method, params) {
  const [target] = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
  const answer = new Promise((ok) => { ws.onmessage = (m) => ok(JSON.parse(m.data).result); });
  ws.send(JSON.stringify({ id: 1, method, params }));
  const result = await answer;
  ws.close();
  return result;
}
const js = async (expression) => { try { return (await page("Runtime.evaluate", { expression, returnByValue: true })).result.value; } catch { return undefined; } };
async function untilPage(expression, ms) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(500)) if (await js(expression)) return true;
  return false;
}
const bar = () => js('document.getElementById("maj-text").textContent');
async function capture(name) {
  mkdirSync("captures-maj", { recursive: true });
  try { writeFileSync(`captures-maj/${name}.png`, Buffer.from((await page("Page.captureScreenshot", {})).data, "base64")); } catch (e) { console.log(`  pas de capture : ${e}`); }
}

/**
 * App rangée dans Program Files et lancée par un compte administrateur ordinaire, donc sans ses droits tant que Windows ne
 * les accorde pas. Le serveur les accorde sans rien afficher (ConsentPromptBehaviorAdmin = 0) : la fenêtre de Windows
 * elle-même et le refus du joueur ne sont pas essayés ici.
 */
async function protectedFolder() {
  console.log("Dossier protégé, autorisation demandée au clic");
  IMAGE = `STARPIT-telemetrie-v${OLD_VERSION}.exe`;
  answer = release("v99.0.0"); checks = 0; downloads = 0;
  const dir = join(process.env.ProgramFiles, "STARPIT essai");
  mkdirSync(dir);
  const exe = join(dir, IMAGE);
  copyFileSync(oldExe, exe);
  const script = `
    $ErrorActionPreference = "Stop"
    Set-ItemProperty HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System ConsentPromptBehaviorAdmin 0
    $mdp = ConvertTo-SecureString ("Mdp-" + [guid]::NewGuid()) -AsPlainText -Force
    New-LocalUser joueur -Password $mdp | Out-Null
    Add-LocalGroupMember Administrators -Member joueur
    Start-Process $env:EXE -Credential ([pscredential]::new("joueur", $mdp)) -LoadUserProfile -WorkingDirectory C:\\`;
  execFileSync("pwsh", ["-NoProfile", "-Command", script], { env: { ...process.env, EXE: exe }, stdio: ["ignore", "ignore", "inherit"], timeout: 60000 });
  expect("le bouton Autoriser s'affiche", await untilPage('!document.getElementById("maj-allow").hidden', 45000));
  console.log(`  message : ${await bar()}`);
  await capture("autoriser");
  expect("rien n'est écrit avant le clic", readdirSync(dir).join() === IMAGE && sha(exe) === oldSha);
  await js('document.getElementById("maj-allow").click()');
  expect("la mise à jour est installée après le clic", await untilPage('!document.getElementById("maj-restart").hidden', 45000));
  console.log(`  message : ${await bar()}`);
  await capture("installee");
  console.log(`  dossier : ${readdirSync(dir).join(", ")}`);
  const next = join(dir, "STARPIT-telemetrie-v99.0.0.exe");
  expect("le nouvel exe et les licences sont en place", existsSync(next) && sha(next) === newSha && existsSync(join(dir, "licences", "LICENSE.txt")));
  expect("la copie autorisée s'est fermée", running() <= 1);
  await js('document.getElementById("maj-restart").click()');
  IMAGE = "STARPIT-telemetrie-v99.0.0.exe";
  expect("l'app redémarre sur la nouvelle version", await until(() => checks >= 2, 30000));
  await wait(4000);
  expect("une seule app ouverte, un seul téléchargement", running() === 1 && downloads === 1);
  for (const im of [IMAGE, `STARPIT-telemetrie-v${OLD_VERSION}.exe`]) try { execFileSync("taskkill", ["/F", "/T", "/IM", im], { stdio: "ignore" }); } catch { /* déjà fermée */ }
}
await protectedFolder();
await scenario("Release mal numérotée (99.0.1 contenant la 99.0.0)", release("v99.0.1"), unchanged(true));

server.closeAllConnections(); server.close();
console.log(failed ? `${failed} vérification(s) en échec` : "Tout est bon");
process.exit(failed ? 1 : 0);
