// Essai de la v2 : cliquer sur le voyant des lumières les allume ou les éteint dans le jeu.
//
// Règles : éteint à chaque lancement, app Windows seulement (jamais par le partage), un envoi par geste, aucun nouvel
// essai. Le sens est fixé à l'appui et l'état affiché vient toujours du jeu. Rien ici n'envoie de commande depuis une trame.
// Le compte rendu mesure ce qui n'est pas connu : la fenêtre active, la réponse du jeu et le délai avant le changement.

import { $, escapeHtml } from "./dom";
import { t, type Key } from "./i18n";
import type { TelemetryFrame } from "./types";

type Invoke = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
interface Report { status: string; detail: string | null; rpc_ms: number | null; }
interface Line { at: string; target: boolean; before: boolean | null; after: boolean | null; noFocus: boolean; result: string; delay: string; }

/** Au-delà, la dernière trame ne dit plus assez sûrement si les lumières sont allumées. */
const STALE_MS = 1000;
/** Sans changement visible après ce délai, le résultat est inconnu. */
const WAIT_MS = 3000;
const LIGHTS = '[data-k="shp.lights"]';

const RESULTS: Record<string, Key> = {
  ok: "acceptée", map_inactive: "refusée : commande inactive ici", filtered: "refusée : bloquée par le jeu", rate_limited: "refusée : trop rapide",
  unknown_action: "refusée : commande inconnue", failed: "refusée : échec dans le jeu", disabled: "non envoyée : commandes éteintes",
  not_connected: "non envoyée : pas de données du jeu", not_listed: "non envoyée : commande absente de la liste du jeu", error: "non envoyée : le jeu ne donne pas sa liste", unknown: "résultat inconnu",
};

let invoke: Invoke | null = null;
let connected: () => boolean = () => false;
let on = false, noFocus = false;
let frame: TelemetryFrame | null = null, frameAt = 0;
let ownActive: boolean | null = null;
/** Geste en cours : cible et véhicule fixés à l'appui. */
let press: { id: number; target: boolean; ship: string; before: boolean | null } | null = null;
/** Commande partie, en attente du changement. */
interface Wait { target: boolean; start: number; accepted: boolean; seen: number | null; line: Line; }
let wait: Wait | null = null;
const lines: Line[] = [];
let names = "";

const ship = (f: TelemetryFrame): string => `${f.vehicle.state.class_name}|${f.vehicle.state.name}`;
const usable = (): boolean => connected() && !!frame && performance.now() - frameAt < STALE_MS && ship(frame) !== "|";

function draw(): void {
  document.body.toggleAttribute("data-commandes", on);
  document.body.toggleAttribute("data-commande-attente", !!wait);
  $("essai").hidden = !on;
  $<HTMLInputElement>("opt-cmd").checked = on;
  $<HTMLInputElement>("opt-nofocus").checked = noFocus; $<HTMLInputElement>("opt-nofocus").disabled = !on;
  if (!on) return;
  const win = (own: boolean | null) => own === null ? "—" : t(own ? "cette app" : "autre fenêtre");
  $("essai-lignes").innerHTML = lines.map((l) => `<li><b>${l.at} · ${t(l.target ? "Allumer" : "Éteindre")}</b> ${l.noFocus ? `(${t("sans prendre la main")})` : ""}<br>${
    t("Fenêtre active avant : {0}, après : {1}", win(l.before), win(l.after))}<br>${t("Commande")} : ${escapeHtml(l.result)}<br>${t("Changement vu")} : ${escapeHtml(l.delay)}</li>`).join("")
    || `<li>${t("Aucun clic reçu pour l'instant. Clique sur le voyant des lumières.")}</li>`;
}

function finish(delay: string): void { if (wait) { wait.line.delay = delay; wait = null; draw(); } }

function cancel(): void { press = null; }

async function send(p: NonNullable<typeof press>): Promise<void> {
  const line: Line = { at: new Date().toLocaleTimeString(), target: p.target, before: p.before, after: null, noFocus, result: "…", delay: "…" };
  lines.unshift(line); lines.length = Math.min(lines.length, 4);
  const mine: Wait = { target: p.target, start: performance.now(), accepted: false, seen: null, line };
  wait = mine;
  draw();
  const r = await invoke!<Report>("command_send", { command: p.target ? "lights_on" : "lights_off" }).catch((e): Report => ({ status: "unknown", detail: String(e), rpc_ms: null }));
  line.result = `${RESULTS[r.status] ? t(RESULTS[r.status]) : r.status}${r.rpc_ms == null ? "" : ` (${r.rpc_ms} ms)`}${r.detail ? ` · ${r.detail}` : ""}`;
  line.after = await invoke!<boolean | null>("own_window_active").catch(() => null);
  if (wait !== mine) { draw(); return; }
  if (r.status !== "ok" && r.status !== "unknown") { finish("—"); return; }
  mine.accepted = true;
  if (mine.seen !== null) finish(`${Math.round(mine.seen)} ms`); else draw();
}

/** À chaque trame reçue du jeu, en connexion directe. N'envoie jamais rien. */
export function commandesFrame(f: TelemetryFrame): void {
  const now = performance.now();
  if (frame && ship(frame) !== ship(f)) { cancel(); if (wait) finish(t("résultat inconnu")); }
  frame = f; frameAt = now;
  if (wait && f.vehicle.state.lights_enabled === wait.target && wait.seen === null) {
    wait.seen = now - wait.start;
    if (wait.accepted) finish(`${Math.round(wait.seen)} ms`);
  }
  if (!on) return;
  const raw = [...new Set(f.weapons.weapons.map((w) => w.name))].join("\n");
  if (raw !== names) { names = raw; $("essai-armes").textContent = raw || "—"; }
}

/** Connexion perdue ou arrêtée : le geste et l'attente en cours ne valent plus rien. */
export function commandesStop(): void { cancel(); frame = null; if (wait) finish(t("résultat inconnu")); }

async function setOn(v: boolean): Promise<void> {
  cancel(); on = v; names = ""; $("essai-armes").textContent = "—";
  if (!v) await setNoFocus(false);
  await invoke!("commands_enable", { on: v });
  draw();
}
async function setNoFocus(v: boolean): Promise<void> {
  noFocus = v;
  await invoke!("window_no_focus", { on: v }).catch((e) => { noFocus = false; $("essai-armes").textContent = String(e); });
  draw();
}

/** `call` : null hors de l'app Windows, où rien de tout cela n'existe. */
export function setupCommandes(call: Invoke | null, isConnected: () => boolean): void {
  if (!call) return;
  invoke = call; connected = isConnected;
  $("opt-commandes").hidden = false;
  $<HTMLInputElement>("opt-cmd").addEventListener("change", (e) => { void setOn((e.target as HTMLInputElement).checked); });
  $<HTMLInputElement>("opt-nofocus").addEventListener("change", (e) => { void setNoFocus((e.target as HTMLInputElement).checked); });
  $("essai-stop").addEventListener("click", () => { void setOn(false); });
  const onLights = (e: Event) => (e.target as Element | null)?.closest?.(LIGHTS);
  document.addEventListener("pointerdown", (e) => {
    if (press) { cancel(); return; } // deuxième doigt : le geste n'est plus clair
    if (!on || e.button !== 0 || !e.isPrimary || wait || !onLights(e) || !usable()) return;
    press = { id: e.pointerId, target: !frame!.vehicle.state.lights_enabled, ship: ship(frame!), before: ownActive };
  });
  document.addEventListener("pointerup", (e) => {
    const p = press; cancel();
    // Annulé si le bouton est quitté, si le véhicule a changé ou si les lumières sont déjà dans l'état voulu.
    if (!on || !p || wait || e.pointerId !== p.id || !onLights(e) || !usable() || ship(frame!) !== p.ship || frame!.vehicle.state.lights_enabled === p.target) return;
    void send(p);
  });
  document.addEventListener("pointercancel", cancel);
  document.addEventListener("visibilitychange", cancel);
  window.setInterval(() => {
    if (!on) return;
    if (wait && performance.now() - wait.start > WAIT_MS) finish(t("aucun en 3 s, résultat inconnu"));
    if (!press) invoke!<boolean | null>("own_window_active").then((v) => { if (!press) ownActive = v; }).catch(() => {});
  }, 250);
  draw();
}
/** Après un changement de langue. */
export function drawCommandes(): void { if (invoke) draw(); }
