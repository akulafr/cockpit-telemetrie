// Voyants cliquables : un clic envoie au jeu la commande du voyant.
//
// Règles : éteint tant que le joueur ne l'a pas demandé dans les Options, app Windows seulement (jamais par le partage),
// un envoi par geste, aucun nouvel essai. Le sens est fixé à l'appui et l'état affiché vient toujours du jeu. Rien ici
// n'envoie de commande depuis une trame. Un clic sans effet dit pourquoi.

import { $, el, show, store, stored } from "./dom";
import { t, type Key } from "./i18n";
import type { Availability, TelemetryFrame, VehicleState } from "./types";

type Invoke = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
type Source = "game" | "relay" | "demo" | "none";
interface Report { status: string; detail: string | null; }
/** Un voyant : `sys` est le nom connu du programme natif, `get` son état dans la trame (null = inconnu ou absent).
    `fixed` : le jeu ne donne pas l'état, le bouton a donc toujours le même sens. */
interface Cible { sys: string; k: string; label: Key; on: Key; off: Key; get: (v: VehicleState) => boolean | null; fixed?: boolean; hold?: boolean; wait?: number; }

const KEY = "cockpit.commandes";
/** Au-delà, la dernière trame ne dit plus assez sûrement dans quel état est le vaisseau. */
const STALE_MS = 1000;
/** Sans changement visible après ce délai, le résultat est inconnu. */
const WAIT_MS = 3000;
/** Couper les moteurs demande un appui long. */
const HOLD_MS = 1500;
/** Nouvelle demande de la liste des actions tant que le jeu n'en donne pas. */
const LIST_MS = 10000;

const ifcs = (sys: string, k: string, label: Key): Cible => ({
  sys, k: `ifcs.${k}`, label, on: "Clic : activer", off: "Clic : désactiver",
  get: (v) => { const a = (v.flight?.settings as unknown as Record<string, Availability | undefined> | undefined)?.[k]; return a?.enabled ? a.active : null; },
});
const CIBLES: Cible[] = [
  { sys: "lights", k: "shp.lights", label: "Lumières", on: "Clic : allumer", off: "Clic : éteindre", get: (v) => v.lights_enabled },
  { sys: "weapons", k: "pwr.weapons", label: "Armes", on: "Clic : allumer", off: "Clic : éteindre", get: (v) => v.power?.weapons ?? null },
  { sys: "engines", k: "pwr.engines", label: "Moteurs", on: "Clic : allumer", off: "Maintenir 1,5 s : couper", get: (v) => v.power?.engines ?? null, hold: true },
  { sys: "shields", k: "pwr.shield_generators", label: "Boucliers", on: "Clic : allumer", off: "Clic : éteindre", get: (v) => v.power?.shield_generators ?? null },
  { sys: "doors", k: "cmd.doors", label: "Portes", on: "Clic : ouvrir", off: "Clic : fermer", wait: 10000,
    get: (v) => ({ opened: true, closed: false } as Record<string, boolean>)[v.doors?.open_state ?? ""] ?? null },
  { sys: "locks", k: "cmd.locks", label: "Verrous", on: "Clic : verrouiller", off: "Clic : déverrouiller",
    get: (v) => ({ locked: true, unlocked: false } as Record<string, boolean>)[v.doors?.lock_state ?? ""] ?? null },
  { sys: "ports", k: "cmd.ports.lock", label: "Ports d'armes", on: "Clic : verrouiller", off: "Clic : verrouiller", get: () => null, fixed: true },
  { sys: "ports", k: "cmd.ports.unlock", label: "Ports d'armes", on: "Clic : déverrouiller", off: "Clic : déverrouiller", get: () => null, fixed: false },
  { sys: "gear", k: "flt.gear.c", label: "Train", on: "Clic : sortir", off: "Clic : rentrer", wait: 10000,
    get: (v) => ({ deployed: true, deploying: true, retracted: false, retracting: false } as Record<string, boolean>)[v.flight?.state.gear ?? ""] ?? null },
  { sys: "nav", k: "flt.mode", label: "Mode SCM / NAV", on: "Clic : passer en NAV", off: "Clic : passer en SCM", wait: 10000,
    get: (v) => ({ navigation: true, scm: false } as Record<string, boolean>)[v.master_mode?.mode ?? ""] ?? null },
  ifcs("coupled", "ifcs_coupled", "Mode couplé"), ifcs("cruise", "ifcs_cruise_mode", "Croisière"), ifcs("gsafe", "ifcs_g_safe", "G-Safe"),
  ifcs("esp", "ifcs_esp", "ESP (aide à la visée)"), ifcs("limiter", "ifcs_speed_limiter", "Limiteur de vitesse"),
  ifcs("proximity", "ifcs_proximity_assist", "Assistance de proximité"), ifcs("gravity", "ifcs_gravity_compensation", "Compensation de gravité"),
  ifcs("stability", "ifcs_stability", "Stabilité"),
];
const SELECTOR = CIBLES.map((c) => `[data-k="${c.k}"]`).join();

const LISTE: Key = "le jeu n'accepte pas les commandes. Active « Game Telemetry Actions » dans le jeu (Options > Comms), puis relance-le si besoin.";
const RESULTS: Record<string, Key> = {
  map_inactive: "refusé par le jeu : commande inactive en ce moment", filtered: "refusé par le jeu : bloqué en ce moment (menu, cinématique…)",
  rate_limited: "refusé par le jeu : trop rapide", unknown_action: "refusé par le jeu : commande inconnue", failed: "refusé par le jeu : échec",
  disabled: "rien envoyé : les commandes sont désactivées", not_connected: "rien envoyé : pas de données du jeu", not_listed: "rien envoyé : le jeu ne propose pas cette commande",
  error: LISTE, unknown: "résultat inconnu, rien n'est renvoyé",
};

let invoke: Invoke | null = null;
let source: () => Source = () => "none";
let on = false, noFocus = false;
let frame: TelemetryFrame | null = null, frameAt = 0;
/** Systèmes que le jeu accepte de commander ; null tant qu'il n'a pas répondu. */
let listed: Set<string> | null = null, listAt = -LIST_MS, listRun = 0;
/** Geste en cours : cible et véhicule fixés à l'appui. */
let press: { id: number; c: Cible; target: boolean; ship: string; at: number } | null = null;
/** Commandes parties, une au plus par système, en attente du changement. */
const waits = new Map<string, { target: boolean; at: number; accepted: boolean; seen: boolean }>();
let toastTimer: number | undefined;

const ship = (f: TelemetryFrame): string => `${f.vehicle.state.class_name}|${f.vehicle.state.name}`;
const fresh = (): boolean => !!frame && performance.now() - frameAt < STALE_MS;
const known = (c: Cible, v: VehicleState): boolean => c.fixed !== undefined || c.get(v) !== null;
/** Sens d'un clic. */
const goal = (c: Cible, v: VehicleState): boolean => c.fixed ?? !c.get(v);
const cibleOf = (e: Event | Element | null): Cible | undefined => {
  const k = ((e instanceof Event ? e.target : e) as Element | null)?.closest?.<HTMLElement>(SELECTOR)?.dataset.k;
  return CIBLES.find((c) => c.k === k);
};

function toast(c: Cible, key: Key, detail?: string | null): void {
  const name = document.createElement("b");
  name.textContent = t(c.label);
  $("cmd-toast").replaceChildren(name, ` ${t(key)}${detail ? ` (${detail})` : ""}`);
  $("cmd-toast").hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { $("cmd-toast").hidden = true; }, 6000);
}

/** Raison pour laquelle un clic ne peut rien envoyer ; null s'il peut partir. */
function blocked(c: Cible): Key | null {
  const s = source();
  if (s === "relay") return "rien envoyé : le partage est en lecture seule. Clique dans l'app du PC de jeu.";
  if (s === "demo") return "rien envoyé : c'est la démonstration";
  if (s !== "game" || !frame) return RESULTS.not_connected;
  if (!fresh()) return "rien envoyé : les données du jeu sont en retard, réessaie";
  if (!known(c, frame.vehicle.state) || ship(frame) === "|") return "rien envoyé : absent de ce véhicule, ou état inconnu";
  if (!listed?.size) return LISTE;
  if (!listed.has(c.sys)) return RESULTS.not_listed;
  return waits.has(c.sys) ? "déjà en attente du jeu" : null;
}

/** Ce que fait un clic sur ce voyant, pour sa bulle ; vide si rien. */
export function commandeHint(n: Element): string {
  const c = cibleOf(n);
  if (!invoke || !c || source() !== "game" || !frame) return "";
  if (!on) return t("Pour cliquer : Options, « Commandes »");
  const v = frame.vehicle.state;
  return !known(c, v) || !listed?.has(c.sys) ? "" : t(goal(c, v) ? c.on : c.off);
}

/** Apparence des voyants : cliquable, appui en cours, en attente. */
function draw(): void {
  const live = on && source() === "game" && !!frame;
  for (const k of ["cmd.doors", "cmd.locks", "cmd.ports.lock", "cmd.ports.unlock"]) show(k, live);
  for (const c of CIBLES) {
    const s = !live ? "" : waits.has(c.sys) ? "wait" : press?.c === c && c.hold && !press.target ? "hold" : known(c, frame!.vehicle.state) && listed?.has(c.sys) ? "on" : "";
    for (const n of el(c.k)) {
      if ((n.dataset.cmd ?? "") !== s) { if (s) n.dataset.cmd = s; else delete n.dataset.cmd; }
      if (n.classList.contains("sys")) continue; // les icônes ont leur bulle
      const tip = s ? commandeHint(n) : "";
      if (n.title !== tip) n.title = tip;
    }
  }
}

function cancel(): void { press = null; if (invoke) draw(); }

async function loadList(): Promise<void> {
  const run = ++listRun;
  listAt = performance.now();
  const r = await invoke!<string[]>("commands_list").catch(() => null);
  if (run !== listRun) return;
  listed = r && new Set(r);
  draw();
}

async function send(c: Cible, target: boolean): Promise<void> {
  const mine = { target, at: performance.now(), accepted: false, seen: false };
  waits.set(c.sys, mine);
  draw();
  const r = await invoke!<Report>("command_send", { command: { system: c.sys, on: target } }).catch((e): Report => ({ status: "unknown", detail: String(e) }));
  if (waits.get(c.sys) !== mine) return; // véhicule ou connexion changés, ou délai dépassé
  if (r.status === "ok" && c.fixed !== undefined) { waits.delete(c.sys); toast(c, "commande acceptée. Le jeu ne donne pas l'état des ports, vérifie en jeu."); draw(); return; }
  if (r.status === "ok") { mine.accepted = true; if (mine.seen) waits.delete(c.sys); draw(); return; }
  waits.delete(c.sys);
  if (r.status === "unknown_action" || r.status === "error") void loadList();
  // Réponse perdue mais changement vu : la commande est bien passée.
  if (r.status !== "unknown" || !mine.seen) toast(c, RESULTS[r.status] ?? RESULTS.unknown, r.detail);
  draw();
}

/** À chaque trame reçue du jeu, en connexion directe. N'envoie jamais rien. */
export function commandesFrame(f: TelemetryFrame): void {
  if (!invoke) return;
  if (frame && ship(frame) !== ship(f)) { press = null; waits.clear(); }
  frame = f; frameAt = performance.now();
  for (const [sys, w] of waits) {
    if (CIBLES.find((c) => c.sys === sys)!.get(f.vehicle.state) !== w.target) continue;
    w.seen = true;
    if (w.accepted) waits.delete(sys);
  }
  draw();
}

/** Connexion perdue, arrêtée ou refaite : le geste et les attentes en cours ne valent plus rien. */
export function commandesStop(): void { press = null; frame = null; waits.clear(); listed = null; listRun++; listAt = -LIST_MS; if (invoke) draw(); }

async function setOn(v: boolean): Promise<void> {
  press = null; on = v; waits.clear();
  store(KEY, { on });
  $<HTMLInputElement>("opt-cmd").checked = on; $<HTMLInputElement>("opt-nofocus").disabled = !on;
  if (!v) { $("cmd-toast").hidden = true; if (noFocus) await setNoFocus(false); }
  await invoke!("commands_enable", { on: v });
  listed = null; listRun++; listAt = -LIST_MS;
  draw();
}
async function setNoFocus(v: boolean): Promise<void> {
  noFocus = await invoke!("window_no_focus", { on: v }).then(() => v, () => false);
  $<HTMLInputElement>("opt-nofocus").checked = noFocus;
}

/** `call` : null hors de l'app Windows, où rien de tout cela n'existe. */
export function setupCommandes(call: Invoke | null, from: () => Source): void {
  if (!call) return;
  invoke = call; source = from;
  $("opt-commandes").hidden = false;
  $<HTMLInputElement>("opt-cmd").addEventListener("change", (e) => { void setOn((e.target as HTMLInputElement).checked); });
  $<HTMLInputElement>("opt-nofocus").addEventListener("change", (e) => { void setNoFocus((e.target as HTMLInputElement).checked); });
  document.addEventListener("pointerdown", (e) => {
    if (press) { cancel(); return; } // deuxième doigt : le geste n'est plus clair
    const c = on && e.isTrusted && e.button === 0 && e.isPrimary ? cibleOf(e) : undefined;
    if (!c) return;
    const why = blocked(c);
    if (why) { toast(c, why); return; }
    $("cmd-toast").hidden = true;
    press = { id: e.pointerId, c, target: goal(c, frame!.vehicle.state), ship: ship(frame!), at: performance.now() };
    draw();
  });
  document.addEventListener("pointerup", (e) => {
    const p = press;
    if (!p) return;
    cancel();
    if (!on || !e.isTrusted || e.pointerId !== p.id || cibleOf(document.elementFromPoint(e.clientX, e.clientY)) !== p.c) return; // relâché ailleurs : abandon voulu
    if (p.c.hold && !p.target && performance.now() - p.at < HOLD_MS) { toast(p.c, "rien envoyé : maintiens 1,5 s, puis relâche, pour couper"); return; }
    const why = blocked(p.c);
    if (why) { toast(p.c, why); return; }
    if (ship(frame!) !== p.ship || p.c.get(frame!.vehicle.state) === p.target) { toast(p.c, "rien envoyé : l'état a changé pendant l'appui"); return; }
    void send(p.c, p.target);
  });
  // Boutons des portes au clavier : pas de pointeur, donc pas d'appui à suivre. Touche maintenue : un seul envoi, sinon
  // la répétition refermerait la porte dès qu'elle est vue ouverte.
  document.addEventListener("keydown", (e) => { if (on && e.repeat && cibleOf(e)) e.preventDefault(); });
  document.addEventListener("click", (e) => {
    const c = on && e.isTrusted && e.detail === 0 ? cibleOf(e) : undefined;
    if (!c || c.hold) return;
    const why = blocked(c);
    if (why) toast(c, why); else void send(c, goal(c, frame!.vehicle.state));
  });
  document.addEventListener("pointercancel", cancel);
  document.addEventListener("visibilitychange", cancel);
  window.setInterval(() => {
    if (!on) return;
    const now = performance.now();
    for (const [sys, w] of waits) {
      const c = CIBLES.find((x) => x.sys === sys)!;
      if (now - w.at > (c.wait ?? WAIT_MS)) { waits.delete(sys); toast(c, "aucun changement vu, résultat inconnu. Rien n'est renvoyé."); draw(); }
    }
    if (source() === "game" && frame && !listed?.size && now - listAt >= LIST_MS) void loadList();
  }, 250);
  void setOn(stored(KEY).on === true);
}
/** Après un changement de langue : les panneaux sont neufs. */
export function drawCommandes(): void { if (invoke) { $("cmd-toast").hidden = true; draw(); } }
