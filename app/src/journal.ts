// Journal de session : ce qui s'est passé pendant que l'app était ouverte. Le jeu n'envoie aucun historique, l'app
// compare les trames entre elles. Elle voit donc qu'un solde a changé, jamais pourquoi. Gardé sur cet appareil seulement.

import { distance } from "./distance";
import { $, duration, escapeHtml, store, stored } from "./dom";
import { icon, type Icon } from "./icons";
import { locale, percent, t, type Key } from "./i18n";
import type { TelemetryFrame } from "./types";

type Kind = "money" | "place" | "jump" | "stop" | "dead" | "down" | "ship" | "contract" | "crime" | "blueprint";
/** `n` : aUEC, secondes de saut, ou niveau CrimeStat ; `m` : mètres parcourus ; `fuel` : part du réservoir quantique. */
interface Entry { at: number; k: Kind; s?: string; n?: number; m?: number; fuel?: number; }
interface Session { start: number; end: number; first: number | null; last: number | null; log: Entry[]; }

const KEY = "cockpit.journal", KEEP = 5, MAX_LOG = 400, GAP_MS = 60 * 60_000;
const ICONS: Record<Kind, Icon> = { money: "coin", place: "pin", jump: "quantum", stop: "quantum", dead: "hit", down: "life", ship: "thruster", contract: "clock", crime: "star", blueprint: "blueprint" };

let sessions: Session[] = (() => { const v = stored(KEY).sessions; return Array.isArray(v) ? (v as Session[]) : []; })();
let view = 0, demo = false, dirty = false, savedAt = 0;
const fresh = (at: number): Session => ({ start: at, end: at, first: null, last: null, log: [] });

// Suivi entre deux trames
let place = "", placeNew = "", placeSince = 0, ship = "", contract = "", crime: number | null = null, dead = false, lastSeq = -1;
let jump: { at: number; dest: string; m0: number; m: number; fuel0: number | null } | null = null;
let bank: { at: number; from: number } | null = null; // regroupe les variations de solde rapprochées

function push(e: Entry): void {
  const s = sessions[0];
  s.log.push(e);
  if (s.log.length > MAX_LOG) s.log.shift();
  dirty = true;
}

export function noteJournal(f: TelemetryFrame, isDemo: boolean): void {
  if (isDemo !== demo) { demo = isDemo; if (demo) sessions = [demoSession()]; else sessions = (stored(KEY).sessions as Session[]) ?? []; reset(); }
  if (demo) { draw(); return; } // la démo n'écrit rien
  if (f.game.state !== "in_game" || !f.has_actor) return;
  const now = Date.now(), a = f.actor.state, v = f.vehicle.state;
  if (!sessions.length || now - sessions[0].end > GAP_MS) { sessions = [fresh(now), ...sessions].slice(0, KEEP); reset(); }
  const s = sessions[0];
  s.end = now;

  // Solde : 0 arrive aussi pendant un chargement, on l'ignore.
  if (a.uec_balance > 0) {
    if (s.first == null) s.first = s.last = a.uec_balance;
    if (a.uec_balance !== s.last) { bank = { at: now, from: bank?.from ?? s.last! }; s.last = a.uec_balance; }
    if (bank && now - bank.at > 3000) { if (s.last !== bank.from) push({ at: bank.at, k: "money", n: s.last! - bank.from }); bank = null; }
  }

  const here = a.location?.hierarchy ?? [], id = here[here.length - 1]?.display_name ?? "";
  if (id !== placeNew) { placeNew = id; placeSince = now; }
  if (id && id !== place && now - placeSince > 5000) { place = id; push({ at: now, k: "place", s: here.map((x) => x.display_name).slice(-2).join(" › ") }); }

  const q = v.quantum_travel, fuel = v.flight?.instruments.quantum_fuel ?? null;
  if (q?.state === "traveling") {
    const m = q.remaining_distance_m;
    jump ??= { at: now, dest: "", m0: m ?? 0, m: m ?? 0, fuel0: fuel };
    if (q.destination) jump.dest = q.destination.display_name;
    if (m != null) { jump.m0 = Math.max(jump.m0, m); jump.m = m; }
  } else if (jump) {
    const done = jump.m <= jump.m0 * 0.05;
    push({ at: now, k: done ? "jump" : "stop", s: jump.dest, n: (now - jump.at) / 1000, m: jump.m0 - (done ? 0 : jump.m),
      fuel: jump.fuel0 != null && fuel != null && jump.fuel0 > fuel ? jump.fuel0 - fuel : undefined });
    jump = null;
  }

  if (v.name && v.name !== ship) { ship = v.name; push({ at: now, k: "ship", s: ship }); }
  const cd = a.tracked_contract?.details, key = cd ? cd.contract_id + cd.title : "";
  if (cd && key !== contract) { contract = key; push({ at: now, k: "contract", s: cd.title }); }
  if (crime != null && a.crime_stat !== crime) push({ at: now, k: "crime", n: a.crime_stat });
  crime = a.crime_stat;

  // Un événement ne figure que dans une trame : la santé à zéro sert de filet s'il a été manqué.
  const evs = f.header.sequence === lastSeq ? [] : f.events.events.map((e) => e.event_type);
  lastSeq = f.header.sequence;
  if (!dead && (evs.includes("actor_dead") || (f.actor.vitals.health.max > 0 && f.actor.vitals.health.current <= 0))) { dead = true; push({ at: now, k: "dead" }); }
  else if (evs.includes("actor_downed")) push({ at: now, k: "down" });
  if (dead && f.actor.vitals.health.current > 0 && !evs.includes("actor_dead")) dead = false;

  if (now - savedAt > (dirty ? 2000 : 30_000)) { save(now); draw(); }
}
/** Blueprints reçus, lus dans Game.log avec leur heure (gamelog.ts) : ceux d'avant la session sont ignorés. */
const seen = new Set<string>();
export function noteBlueprints(list: { at: string; name: string }[]): void {
  const s = sessions[0];
  if (demo || !s) return;
  for (const { at: iso, name } of list) {
    const at = Date.parse(iso), key = `${iso} ${name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!(at >= s.start) || s.log.some((e) => e.k === "blueprint" && e.at === at && e.s === name)) continue;
    push({ at, k: "blueprint", s: name });
    s.log.sort((a, b) => a.at - b.at); // reçu pendant que l'app était fermée : à sa place dans l'ordre
  }
}
function save(now: number): void { if (demo || !sessions.length) return; savedAt = now; dirty = false; store(KEY, { sessions }); }
function reset(): void { place = placeNew = ship = contract = ""; crime = null; dead = false; jump = null; bank = null; view = 0; }

// ───────────────────────── Fenêtre ─────────────────────────

const num = (n: number) => Math.round(n).toLocaleString(locale());
const signed = (n: number) => `${n < 0 ? "−" : "+"}${num(Math.abs(n))}`;

function line(e: Entry): [string, string, string] { // texte, détail à droite, couleur
  switch (e.k) {
    case "money": return [t(e.n! > 0 ? "Gain" : "Dépense"), `${signed(e.n!)} aUEC`, e.n! > 0 ? "on" : "warn"];
    case "place": return [e.s!, "", ""];
    case "jump": case "stop": return [t(e.k === "jump" ? "Saut vers {0}" : "Saut interrompu vers {0}", e.s || "?"),
      [distance(e.m ?? 0), duration(e.n ?? 0), e.fuel ? `−${percent(String(Math.round(e.fuel * 100)))}` : ""].filter(Boolean).join(" · "), e.k === "stop" ? "warn" : ""];
    case "dead": return [t("Mort"), "", "bad"];
    case "down": return [t("À terre"), "", "bad"];
    case "ship": return [t("À bord : {0}", e.s!), "", ""];
    case "contract": return [t("Mission suivie : {0}", e.s!), "", ""];
    case "blueprint": return [t("Blueprint reçu : {0}", e.s!), "", "on"];
    case "crime": return [`CrimeStat ${e.n}`, "", e.n ? "bad" : "on"];
  }
}
/** Bilan de la session en cours, dépenses comprises : le même que dans la fenêtre Journal ; null tant qu'aucun solde n'est reçu. */
export function bilan(): string | null {
  const s = sessions[0];
  return s?.first == null || s.last == null ? null : signed(s.last - s.first);
}
let drawn = "";
function draw(): void {
  if ($("jo").hidden) return;
  const s = sessions[view];
  const day = (at: number) => new Date(at).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" });
  const hour = (at: number) => new Date(at).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  let body = `<p class="hint">${t("Rien pour l'instant. Le journal se remplit pendant que l'app est ouverte et connectée au jeu.")}</p>`;
  if (s) {
    const money = s.log.filter((e) => e.k === "money").map((e) => e.n!), up = money.filter((n) => n > 0).reduce((a, b) => a + b, 0);
    const down = money.filter((n) => n < 0).reduce((a, b) => a + b, 0), jumps = s.log.filter((e) => e.k === "jump" || e.k === "stop");
    const hours = (s.end - s.start) / 3.6e6, net = (s.last ?? 0) - (s.first ?? 0);
    const cells: [Key, string, string][] = [
      ["Durée", duration((s.end - s.start) / 1000), ""], ["Bilan", `${signed(net)}`, net < 0 ? "warning" : "good"], ["Par heure", hours > 0.1 ? signed(net / hours) : "—", ""],
      ["Gains", signed(up), "good"], ["Dépenses", down ? signed(down) : "0", down ? "warning" : ""], ["Solde", num(s.last ?? 0), ""],
      ["Sauts", String(jumps.length), ""], ["Distance", distance(jumps.reduce((a, e) => a + (e.m ?? 0), 0)), ""], ["Morts", String(s.log.filter((e) => e.k === "dead").length), ""],
    ];
    body = `<div class="cells">${cells.map(([l, v, c]) => `<div class="cell"><span>${t(l)}</span><b data-s="${c}">${v}</b></div>`).join("")}</div>
      <ol class="jolog">${[...s.log].reverse().map((e) => { const [a, b, c] = line(e); return `<li data-s="${c}"><time>${hour(e.at)}</time>${icon(ICONS[e.k])}<span>${escapeHtml(a)}</span><b>${escapeHtml(b)}</b></li>`; }).join("")}</ol>`;
  }
  const tabs = sessions.length > 1 ? sessions.map((x, i) => `<button type="button" class="tog" data-i="${i}" data-s="${i === view ? "on" : "off"}">${i ? `${day(x.start)} ${hour(x.start)}` : t("En cours")}</button>`).join("") : "";
  if (tabs + body === drawn) return;
  drawn = tabs + body;
  $("jo-tabs").innerHTML = tabs; $("jo-body").innerHTML = body;
}
export function setupJournal(): void {
  const b = $("btn-journal");
  b.innerHTML = icon("log");
  window.addEventListener("pagehide", () => { if (dirty) save(Date.now()); }); // fermeture de l'app
  b.addEventListener("click", () => { $("jo").hidden = false; drawn = ""; draw(); });
  $("jo-close").addEventListener("click", () => { $("jo").hidden = true; });
  $("jo-tabs").addEventListener("click", (e) => { const i = (e.target as HTMLElement).dataset.i; if (i != null) { view = Number(i); draw(); } });
  $("jo-new").addEventListener("click", () => {
    if (demo) return;
    sessions = [fresh(Date.now()), ...sessions].slice(0, KEEP); reset(); store(KEY, { sessions }); draw();
  });
}

/** Session inventée pour le mode démo. */
function demoSession(): Session {
  const end = Date.now(), at = (min: number) => end - min * 60_000;
  return { start: at(134), end, first: 1_241_830, last: 1_284_530, log: [
    { at: at(134), k: "place", s: "microTech › New Babbage" }, { at: at(127), k: "money", n: -18_400 }, { at: at(121), k: "ship", s: "Cutlass Black" },
    { at: at(118), k: "contract", s: t("Livraison : composants médicaux") }, { at: at(112), k: "jump", s: "Crusader", n: 262, m: 38.4e9, fuel: 0.19 },
    { at: at(107), k: "place", s: "Crusader › Orison" }, { at: at(88), k: "money", n: 46_500 }, { at: at(71), k: "stop", s: "Daymar", n: 21, m: 0.9e9, fuel: 0.02 },
    { at: at(63), k: "crime", n: 1 }, { at: at(58), k: "dead" }, { at: at(41), k: "crime", n: 0 }, { at: at(30), k: "ship", s: "Cutlass Black" },
    { at: at(26), k: "money", n: -7_150 }, { at: at(10), k: "blueprint", s: "Deadbolt IV Cannon" }, { at: at(9), k: "money", n: 21_750 } ] };
}
