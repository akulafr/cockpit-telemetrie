// STARPIT télémétrie — tableau de bord pour la télémétrie locale de Star Citizen.
// Outil non officiel, non affilié à Cloud Imperium Games. Basé sur le Telemetry Viewer du SDK.
// L'app lit le flux de télémétrie. Les seules actions envoyées au jeu viennent d'un clic du joueur (commandes.ts), et c'est éteint par défaut.

import "@fontsource/saira-condensed/400.css";
import "@fontsource/saira-condensed/600.css";
import "@fontsource/saira-condensed/700.css";
import type { TelemetryFrame, FieldReading, Availability } from "./types";
import { commandeHint, commandesFrame, commandesStop, drawCommandes, setupCommandes, vtolOn } from "./commandes";
import { demoFrame } from "./demo";
import qrcode from "qrcode-generator";
import { StarMap, type ReadPosition } from "./starmap";
import { icon, type Icon } from "./icons";
import { silhouetteVaisseau, voyantAiles } from "./silhouettes";
import { silhouetteVehicule } from "./silhouettes-vehicules";
import { groundSeat, isGroundType, type GroundKind } from "./vehicles";
import { $, duration, el, escapeHtml, forgetNodes, html, show, state, text } from "./dom";
import { armed, armesHtml, renderArmes } from "./armes";
import { noteJournal, setupJournal } from "./journal";
import { renderServeur, setupServeur } from "./serveur";
import { drawOptions, setupOptions } from "./options";
import { loadTheme, pal, theme } from "./theme";
import { renderRouge } from "./seuils";
import { collectPage, lang, locale, percent, say, sayRaw, setLang, t, translatePage, type Key } from "./i18n";

// ───────────────────────── Pont natif (Tauri) ─────────────────────────

const IS_TAURI = "__TAURI_INTERNALS__" in window;
type Invoke = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
type Listen = <T>(ev: string, cb: (e: { payload: T }) => void) => Promise<() => void>;
let invoke: Invoke = async () => { throw new Error("Pas d'app native"); };
let listen: Listen = async () => () => {};

async function loadTauri(): Promise<void> {
  if (!IS_TAURI) return;
  const core = await import("@tauri-apps/api/core");
  const event = await import("@tauri-apps/api/event");
  invoke = core.invoke as Invoke;
  listen = event.listen as Listen;
}

// ───────────────────────── Réglages stockés ─────────────────────────

const STORE_KEY = "cockpit.settings";
interface Settings { address: string; passphrase: string; remember: boolean; }
function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}");
    return { address: s.address || "127.0.0.1:2942", passphrase: s.passphrase || "", remember: s.remember !== false };
  } catch { return { address: "127.0.0.1:2942", passphrase: "", remember: true }; }
}
function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(s.remember ? s : { address: s.address, passphrase: "", remember: false }));
  } catch { /* stockage indisponible : on garde en mémoire */ }
}

// ───────────────────────── Petits outils DOM ─────────────────────────

function bar(k: string, ratio: number | null, level: string = ""): void {
  const r = ratio == null || !isFinite(ratio) ? 0 : Math.max(0, Math.min(1, ratio));
  for (const n of el(k)) {
    const w = `${(r * 100).toFixed(1)}%`;
    if (n.style.getPropertyValue("--v") !== w) n.style.setProperty("--v", w);
    if (n.dataset.s !== level) n.dataset.s = level;
  }
}

const DASH = "—";
let F: Record<string, FieldReading> = {};
// Texte d'un champ du catalogue, avec les nombres au format de la langue choisie.
function ft(id: string, fallback = DASH): string {
  const r = F[id];
  if (!r) return fallback;
  if (r.value == null || !/^-?[\d.,]+$/.test(r.bare.trim())) return r.text;
  const dec = (r.bare.split(".")[1] ?? "").replace(/\D/g, "").length;
  const num = r.value.toLocaleString(locale(), { minimumFractionDigits: dec, maximumFractionDigits: dec });
  if (!r.unit) return num;
  if (r.unit === "%") return percent(num);
  return r.unit.startsWith("°") && r.unit.length <= 2 ? `${num} ${r.unit === "°" ? "°C" : r.unit}` : `${num} ${r.unit}`;
}
const fl = (id: string): string => F[id]?.level ?? "";

let fmtInt: Intl.NumberFormat, fmt1: Intl.NumberFormat;
function setFormats(): void {
  fmtInt = new Intl.NumberFormat(locale(), { maximumFractionDigits: 0 });
  fmt1 = new Intl.NumberFormat(locale(), { maximumFractionDigits: 1, minimumFractionDigits: 1 });
}
setFormats();

function distance(m: number): string {
  const v = Math.max(0, m);
  if (v < 1e3) return `${fmtInt.format(v)} m`;
  if (v < 1e6) return `${fmt1.format(v / 1e3)} km`;
  if (v < 1e9) return `${(v / 1e6).toLocaleString(locale(), { maximumFractionDigits: 2, minimumFractionDigits: 2 })} Mm`;
  return `${(v / 1e9).toLocaleString(locale(), { maximumFractionDigits: 2, minimumFractionDigits: 2 })} Gm`;
}

// ───────────────────────── Traductions ─────────────────────────

const T: Record<string, Record<string, Key | "—" | "">> = {
  master: { navigation: "NAV", scm: "SCM", stealth: "FURTIF", unspecified: "SMP" },
  gear: { retracted: "Rentré", deploying: "Sortie…", deployed: "Sorti", retracting: "Rentrée…", unspecified: DASH },
  qt: { off: "Éteint", idle: "Prêt", aligning: "Alignement", traveling: "En voyage", cooldown: "Refroidissement", unspecified: DASH },
  loco: { on_foot: "À pied", eva: "EVA", seated: "Assis", unspecified: DASH },
  role: { pilot: "Pilote", gunner: "Artilleur", crew: "Équipage", unspecified: DASH },
  op: {
    inactive: "Inactif", flight: "Vol", combat: "Combat", turret: "Tourelle", missile: "Missiles", scanning: "Scan",
    mining: "Minage", quantum_navigation: "Navigation quantique", refuel: "Ravitaillement", salvage: "Récupération", unspecified: DASH,
  },
  door: { opened: "Ouvertes", closed: "Fermées", unspecified: DASH },
  lock: { locked: "Verrouillées", unlocked: "Déverrouillées", unspecified: "" },
  game: { front_end: "Menu principal", loading: "Chargement", in_game: "En jeu", unspecified: DASH },
  vtype: { spaceship: "Vaisseau", ground: "Véhicule terrestre", gravlev: "Gravlev", boat: "Bateau", unspecified: "" },
};
const tr = (map: string, v: string | null | undefined): string => {
  if (v == null) return DASH;
  const k = T[map][v];
  return k === undefined ? v.toUpperCase() : k === "" || k === DASH ? k : t(k);
};

let starmap: StarMap | null = null;

// ───────────────────────── Construction des panneaux ─────────────────────────

/** Système de la rangée Énergie → voyant du jeu. Le voyant colore les pannes ; marche ou arrêt vient de `power` (le voyant des refroidisseurs reste éteint alors qu'ils tournent). */
const VOYANT: Record<string, string> = { weapons: "wpn", engines: "thr", shield_generators: "shld", quantum: "qdrv", sensors: "radr", coolers: "cool", powerplants: "pwr" };
// Ordre demandé par Kevin. Retirés à sa demande : émetteurs de bouclier, générateurs de gravité, missile, impact et proximité.
const POWER: [string, Icon, Key][] = [["weapons", "weapon", "Armes"], ["engines", "thruster", "Moteurs"], ["shield_generators", "shield", "Générateurs de bouclier"],
  ["quantum", "quantum", "Moteur quantique"], ["sensors", "radar", "Radar et capteurs"], ["life_support", "life", "Support de vie"], ["coolers", "cooler", "Refroidisseurs"],
  ["powerplants", "power", "Centrale"]];
const LUMIERES: [string, Icon, Key][] = [["lights", "light", "Lumières"]];
const IFCS: [string, Icon, Key][] = [["ifcs_coupled", "coupled", "Mode couplé (stabilisation auto par les propulseurs)"], ["ifcs_cruise_mode", "cruise", "Croisière"], ["ifcs_g_safe", "gsafe", "G-Safe"],
  ["ifcs_esp", "esp", "ESP (aide à la visée)"], ["ifcs_speed_limiter", "limiter", "Limiteur de vitesse"], ["ifcs_proximity_assist", "proximity", "Assistance de proximité"],
  ["ifcs_gravity_compensation", "antigravity", "Compensation de gravité"], ["ifcs_stability", "stability", "Stabilité"]];
const VTOL: [string, Icon, Key][] = [["vtol", "vtol", "VTOL (propulseurs vers le bas)"]];
const PANNES: Record<string, Key> = { minor_on: "Problème mineur", minor_flashing: "Problème mineur", major_on: "Problème grave", major_flashing: "Problème grave" };
const SYS_STATE: Record<string, Key> = { ...PANNES, on: "Actif", off: "Inactif", na: "Indisponible" };
/** Rangée d'icônes d'état. `prefix` : clé des éléments. */
const icons = (list: [string, Icon, Key][], prefix: string) =>
  list.map(([k, i, l]) => `<span class="sys" role="img" aria-label="${t(l)}" data-name="${t(l)}" data-k="${prefix}.${k}">${icon(i)}</span>`).join("");
/** État d'une icône : couleur, et nom accessible « nom : état ». */
function iconState(k: string, v: string, names: Record<string, Key>): void {
  for (const n of el(k)) {
    if (n.dataset.s === v) continue;
    n.dataset.s = v;
    n.dataset.state = names[v] ? t(names[v]) : DASH;
    if (k === "pwr.weapons" && Object.prototype.hasOwnProperty.call(PANNES, v)) {
      n.dataset.state += " · " + t("Le jeu signale un problème du système d'armes sans en préciser la cause.");
    }
    n.setAttribute("aria-label", `${n.dataset.name} : ${n.dataset.state}`);
  }
}

/** Bulle « nom · état » d'une icône : au survol à la souris, 2,5 s au toucher. */
function setupIconTips(): void {
  const tip = document.createElement("div");
  tip.className = "icotip"; tip.hidden = true;
  document.body.append(tip);
  let timer: number | undefined;
  const hide = () => { window.clearTimeout(timer); tip.hidden = true; };
  const open = (target: EventTarget | null): boolean => {
    const n = (target as Element | null)?.closest?.<HTMLElement>("[data-name]");
    if (!n) { hide(); return false; }
    const name = document.createElement("b"), st = document.createElement("span");
    name.textContent = n.dataset.name!; st.textContent = n.dataset.state ?? "";
    tip.replaceChildren(name, st);
    const cmd = commandeHint(n);
    if (cmd) { const c = document.createElement("small"); c.textContent = cmd; tip.append(c); }
    tip.hidden = false;
    tip.style.left = "0";
    const r = n.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = `${Math.max(4, Math.min(window.innerWidth - w - 4, r.left + r.width / 2 - w / 2))}px`;
    tip.style.top = `${r.top - h - 6 >= 4 ? r.top - h - 6 : r.bottom + 6}px`;
    window.clearTimeout(timer);
    return true;
  };
  $("grid").addEventListener("pointerover", (e) => { if (e.pointerType === "mouse") open(e.target); });
  $("grid").addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hide(); });
  $("grid").addEventListener("click", (e) => { if (open(e.target)) timer = window.setTimeout(hide, 2500); });
  $("scroll").addEventListener("scroll", hide, { passive: true, capture: true });
}

const meter = (k: string, label: Key) =>
  `<div class="meter" data-k="${k}"><span>${t(label)}</span><div class="mbar" data-k="${k}.b"><i></i></div><b data-k="${k}.t">${DASH}</b></div>`;
const cell = (k: string, label: Key) => `<div class="cell" data-k="${k}.c"><span>${t(label)}</span><b data-k="${k}">${DASH}</b></div>`;

function buildPanels(): void {
  $("grid").innerHTML = `
  <section class="panel" data-panel="vaisseau" data-k="box.ship">
    <h2><span data-k="shp.title">${t("Vaisseau")}</span> <small data-k="shp.type" class="tag"></small><small data-k="flt.mode" class="tag"></small></h2>
    <div class="inner">
    <div class="empty" data-k="shp.empty">${t("Aucun vaisseau")}</div>
    <div class="body ship" data-k="shp.body" hidden>
      <div class="flight half" data-k="flt.body" hidden><div>
        <div class="speed"><b data-k="flt.speed">0</b><span data-k="flt.unit">m/s</span><em data-k="flt.kmh">${DASH}</em></div>
        <canvas class="compass" data-k="flt.compass" width="600" height="70"></canvas>
        <div class="cells">
          ${cell("flt.alt", "Altitude")}${cell("flt.ralt", "Alt. radar")}${cell("flt.vsi", "Vit. verticale")}
          ${cell("flt.g", "Facteur G")}${cell("flt.atmo", "Densité atmo")}${cell("flt.gear", "Train")}
        </div>
        ${meter("flt.h2", "Hydrogène")}${meter("flt.qf", "Carburant quantique")}${meter("flt.boost", "Boost (réserve)")}
        <div class="chips"><span class="chip" data-k="flt.landed">${DASH}</span><span class="chip" data-k="flt.boosting">${t("BOOST")}</span><span class="chip" data-k="flt.spool">${DASH}</span><span class="chip" data-k="flt.pli" hidden></span></div>
        </div><div data-k="shp.ifcs"><h3>${t("IFCS")}</h3>
        <div class="icos">${icons(IFCS, "ifcs")}${icons(VTOL, "flt")}</div></div>
      </div>
      <div class="hullside half"><div>
        <div class="shipname"><b data-k="shp.name">${DASH}</b><span data-k="shp.manu"></span></div>
        ${meter("shp.shld", "Boucliers")}
        <div class="schema" data-k="shp.schema">
          <div class="hullbar" data-k="shp.hull"><b data-k="shp.hull.t">${DASH}</b><div class="mbar" data-k="shp.hull.b"><i></i></div><span>${t("Coque")}</span></div>
          <div class="shieldwrap" data-k="shp.faces"><svg class="shield" id="shield-svg" data-k="shp.ring" viewBox="0 0 300 300" aria-label="${t("Boucliers par face")}"></svg></div>
        </div>
        </div><div data-k="shp.power"><h3>${t("Énergie")}</h3>
        <div class="icos">${icons(POWER, "pwr")}${icons(LUMIERES, "shp")}</div>
        <div class="doorline" data-k="shp.doors.c"><div class="cell doors"><span>${t("Portes")}</span><b data-k="shp.doors">${DASH}</b><b class="lockt" data-k="shp.doors.lock"></b></div>
          <button type="button" class="sys" data-k="cmd.doors" data-name="${t("Portes")}" aria-label="${t("Portes")}" hidden></button><span class="sys" role="img" data-k="shp.lock" data-name="${t("Verrous")}" aria-label="${t("Verrous")}" hidden></span>
          <button type="button" class="sys" data-k="cmd.ports" data-name="${t("Ports d'armes")}" data-state="${t("état non donné par le jeu")}" aria-label="${t("Ports d'armes")} : ${t("verrouiller ou déverrouiller")}" hidden>${icon("port")}</button></div></div>
      </div>
    </div>
    </div>
  </section>

  <section class="panel" data-panel="nav">
    <h2>${t("Navigation")}</h2>
    <div class="inner">
    <div class="loc">
      <div class="crumbs" data-k="nav.crumbs">${t("Position inconnue")}</div>
      <div class="chips"><span class="chip" data-k="nav.armistice">${DASH}</span><span class="chip ghostchip" data-k="nav.juris"></span></div>
    </div>
    <h3>${t("Saut quantique")} <small class="tag" data-k="qt.state">${DASH}</small></h3>
    <div class="qt">
      <div class="dest" data-k="qt.dest">${t("Aucune destination")}</div>
      <div class="cells two">${cell("qt.eta", "Arrivée dans")}${cell("qt.dist", "Distance restante")}</div>
      ${meter("qt.prog", "Progression")}${meter("qt.spool", "Spool")}${meter("qt.calib", "Calibration")}
    </div>
    <h3>${t("Mission suivie")}</h3>
    <div class="empty small" data-k="ctr.empty">${t("Aucune mission suivie")}</div>
    <div class="contract" data-k="ctr.body" hidden>
      <div class="ctitle" data-k="ctr.title">${DASH}</div>
      <div class="cgiver" data-k="ctr.giver"></div>
      <div class="cobj" data-k="ctr.obj"></div>
      ${meter("ctr.prog", "Objectifs")}
      <div class="cells two">${cell("ctr.time", "Temps restant")}${cell("ctr.state", "État")}</div>
    </div>
    </div>
  </section>

  <section class="stack" data-panel="perso">
    <div class="inner">
    <div class="panel" data-k="box.perso">
    <h2>${t("Personnage")} <small class="tag" data-k="act.loco">${DASH}</small></h2>
    <div class="empty" data-k="act.empty">${t("Personnage absent")}</div>
    <div class="cells mini" data-k="mini" hidden>${cell("mini.temp", "Temp. corporelle")}${cell("mini.hunger", "Faim")}${cell("mini.thirst", "Soif")}${cell("mini.health", "Santé")}${cell("mini.oxygen", "Oxygène")}</div>
    <div class="cells two env" data-k="env" hidden>${cell("env.air", "Atmosphère")}${cell("env.temp", "Temp. extérieure")}${cell("env.press", "Pression")}${cell("env.rad", "Radiations")}</div>
    <div class="body" data-k="act.body" hidden>
      <div class="who">
        <div><b data-k="act.name">${DASH}</b><span>${t("Solde")}</span></div>
        <div class="ride" data-k="act.ride" hidden><svg viewBox="108 106 84 88" aria-hidden="true" data-k="act.ride.s"></svg><b data-k="act.ride.n">${DASH}</b></div>
        <div><span class="stars" data-k="act.crime"></span><b class="uec" data-k="act.uec">${DASH}</b></div>
      </div>
      ${meter("act.health", "Santé")}${meter("act.oxy", "Oxygène")}${meter("act.hunger", "Faim")}${meter("act.thirst", "Soif")}
      <div class="cells">
        ${cell("act.temp", "Temp. corporelle")}${cell("act.bpm", "Rythme cardiaque")}${cell("act.grav", "Gravité")}
        ${cell("act.press", "Pression")}${cell("act.ext", "Temp. extérieure")}${cell("act.rad", "Radiations")}
        ${cell("act.atmo", "Atmosphère")}${cell("act.drunk", "Intoxication")}${cell("act.role", "Rôle")}
      </div>
      <div class="seat" data-k="act.seat"></div>
    </div>
    </div>
    ${armesHtml()}
    </div>
  </section>`;
  forgetNodes();
}

// ───────────────────────── Boussole ─────────────────────────

let compassKey = "";
function drawCompass(heading: number): void {
  const key = `${heading.toFixed(1)}|${document.fonts?.status}|${lang()}|${theme()}`;
  if (key === compassKey) return;
  compassKey = key;
  const c = el("flt.compass")[0] as HTMLCanvasElement | undefined;
  if (!c) return;
  const ctx = c.getContext("2d");
  if (!ctx) return;
  const w = c.width, h = c.height, pxPerDeg = 4;
  ctx.clearRect(0, 0, w, h);
  ctx.font = "600 20px 'Saira Condensed', sans-serif";
  ctx.textAlign = "center";
  const cards: Record<number, Key> = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SO", 270: "O", 315: "NO" };
  const start = Math.floor(heading - w / 2 / pxPerDeg);
  for (let d = start; d <= heading + w / 2 / pxPerDeg; d++) {
    const deg = ((d % 360) + 360) % 360;
    const x = w / 2 + (d - heading) * pxPerDeg;
    if (deg % 5 !== 0) continue;
    const major = deg % 15 === 0;
    ctx.strokeStyle = major ? `rgba(${pal.compassTick},.9)` : `rgba(${pal.compassTick},.35)`;
    ctx.beginPath(); ctx.moveTo(x, h - 4); ctx.lineTo(x, h - (major ? 22 : 12)); ctx.stroke();
    if (deg % 45 === 0) { ctx.fillStyle = pal.compass; ctx.fillText(t(cards[deg]), x, 26); }
    else if (major) { ctx.fillStyle = pal.compass2; ctx.fillText(String(deg), x, 26); }
  }
  ctx.fillStyle = pal.compassMark;
  ctx.beginPath(); ctx.moveTo(w / 2 - 9, 0); ctx.lineTo(w / 2 + 9, 0); ctx.lineTo(w / 2, 12); ctx.fill();
  ctx.fillRect(w / 2 - 1, 34, 2, h - 34);
}

// ───────────────────────── Boucliers ronds ─────────────────────────
// Faces reçues dans l'ordre Avant, Arrière, Gauche, Droite, avec 1 (bulle), 2 (avant/arrière) ou 4 entrées.
// Chaque face : un anneau fin extérieur, l'arc épais du niveau (il se vide vers son centre) et un anneau fin intérieur.

const C = 150; // centre du dessin (viewBox 300 x 300)
const R_OUT = 117, R_BAR = 107, R_BAR_W = 12, R_IN = 97, R_HUB = 86, R_LABEL = 136;
const COQUE = 1.4; // agrandissement de la silhouette dans le cadran : le plus large des dessins (rayon 62) touche juste le cercle intérieur
interface Seg { face: number; a0: number; a1: number; }
const LAYOUTS: Record<number, Seg[]> = {
  // angles en degrés, 0 = avant (haut), sens horaire
  4: [{ face: 0, a0: -40, a1: 40 }, { face: 3, a0: 50, a1: 130 }, { face: 1, a0: 140, a1: 220 }, { face: 2, a0: 230, a1: 310 }],
  2: [{ face: 0, a0: -84, a1: 84 }, { face: 1, a0: 96, a1: 264 }],
  1: [{ face: 0, a0: -40, a1: 40 }, { face: 0, a0: 50, a1: 130 }, { face: 0, a0: 140, a1: 220 }, { face: 0, a0: 230, a1: 310 }],
};
function pt(r: number, deg: number): string {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(C + r * Math.cos(a)).toFixed(2)} ${(C + r * Math.sin(a)).toFixed(2)}`;
}
function arcPath(r: number, a0: number, a1: number): string {
  if (a1 - a0 < 0.05) return "";
  return `M ${pt(r, a0)} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${pt(r, a1)}`;
}
const level = (v: number): string => (v <= 0.01 ? "critical" : v < 0.25 ? "danger" : v < 0.5 ? "warning" : "on");

const JET = `<path class="sh-ship" d="M ${C} ${C - 40} L ${C + 7} ${C - 14} L ${C + 9} ${C + 2} L ${C + 34} ${C + 20} L ${C + 34} ${C + 27} L ${C + 9} ${C + 21} L ${C + 6} ${C + 34} L ${C + 15} ${C + 40} L ${C + 15} ${C + 44} L ${C} ${C + 41} L ${C - 15} ${C + 44} L ${C - 15} ${C + 40} L ${C - 6} ${C + 34} L ${C - 9} ${C + 21} L ${C - 34} ${C + 27} L ${C - 34} ${C + 20} L ${C - 9} ${C + 2} L ${C - 7} ${C - 14} Z"/>`;
const WHEELS = `${[[-27, -33], [17, -33], [-27, 13], [17, 13]].map(([x, y]) => `<rect class="sh-ship" x="${C + x}" y="${C + y}" width="10" height="20" rx="3"/>`).join("")}`;
const BODY = `<path class="sh-ship" d="M ${C - 12} ${C - 40} H ${C + 12} L ${C + 17} ${C - 30} V ${C + 38} H ${C - 17} V ${C - 30} Z M ${C - 11} ${C - 14} H ${C + 11} L ${C + 8} ${C - 2} H ${C - 8} Z"/>`;
/** Silhouette vue de dessus : celle du modèle si elle est dessinée, sinon une forme générale (vaisseau, roues, ou caisse seule). */
const silhouette = (kind: GroundKind | null, modele = ""): string => silhouetteVaisseau(modele, C) ?? (kind === null ? JET : kind === "ground" ? WHEELS + BODY : BODY);

/** Symbole au-dessus du nom, d'après le siège : dessin du véhicule, sinon de la moto volante, sinon forme générale. */
function rideSymbol(kind: GroundKind, siege: string): { svg: string; cadre: string } {
  const v = silhouetteVehicule(siege);
  if (v) return v;
  // Les motos dessinées montent jusqu'à 50 du centre, les formes générales jusqu'à 40.
  const moto = silhouetteVaisseau(siege, C);
  return moto ? { svg: moto, cadre: "98 95 104 110" } : { svg: silhouette(kind), cadre: "108 106 84 88" };
}

let shieldLayout = -1, shieldKind: GroundKind | null = null, shieldModele = "";
function buildShields(n: number, kind: GroundKind | null, modele: string): void {
  const svg = document.getElementById("shield-svg");
  if (!svg) return;
  const segs = n ? LAYOUTS[n] : [];
  // Sans bouclier : la silhouette seule, cadrée au plus près.
  svg.setAttribute("viewBox", n ? "0 0 300 300" : "52 52 196 196"); svg.classList.toggle("nu", !n);
  const showLabel = (i: number) => n !== 1 || i === 0; // bulle : un seul chiffre
  const segHtml = segs.map((g, i) => {
    const mid = (g.a0 + g.a1) / 2;
    const tickA = [g.a0, g.a1].map((a) => `<path class="sh-tick" d="M ${pt(R_OUT - 5, a)} L ${pt(R_OUT + 5, a)}"/>`).join("");
    const lbl = showLabel(i)
      ? `<text class="sh-val" data-sv="${i}" x="${pt(R_LABEL, mid).split(" ")[0]}" y="${pt(R_LABEL, mid).split(" ")[1]}">—</text>` : "";
    return `<g>
      <path class="sh-thin" d="${arcPath(R_OUT, g.a0, g.a1)}"/>${tickA}
      <path class="sh-track" d="${arcPath(R_BAR, g.a0, g.a1)}" stroke-width="${R_BAR_W}"/>
      <path class="sh-fill" data-sf="${i}" d="" stroke-width="${R_BAR_W}"/>
      <path class="sh-thin" d="${arcPath(R_IN, g.a0 + 3, g.a1 - 3)}"/>
      ${lbl}</g>`;
  }).join("");
  const letters = (n === 2 ? [["F", 0], ["B", 180]] : [["F", 0], ["R", 90], ["B", 180], ["L", 270]]) as [string, number][];
  const hub = `
    <circle class="sh-hub" cx="${C}" cy="${C}" r="${R_HUB}"/>
    ${letters.map(([l, a]) => { const [x, y] = pt(R_HUB, a).split(" "); return `<circle class="sh-lbg" cx="${x}" cy="${y}" r="10"/><text class="sh-letter" x="${x}" y="${y}">${l}</text>`; }).join("")}
    <path class="sh-cross" d="M ${C} ${C - 64} V ${C + 64} M ${C - 64} ${C} H ${C + 64}"/>
    <g transform="translate(${C} ${C}) scale(${COQUE}) translate(${-C} ${-C})">${silhouette(kind, modele)}</g>`;
  svg.innerHTML = segHtml + hub;
  shieldLayout = n; shieldKind = kind; shieldModele = modele;
}
function renderShields(faces: number[], kind: GroundKind | null, modele: string): void {
  const n = faces.length >= 4 ? 4 : faces.length >= 2 ? 2 : faces.length;
  if (n !== shieldLayout || kind !== shieldKind || modele !== shieldModele) buildShields(n, kind, modele);
  const svg = document.getElementById("shield-svg");
  if (!svg) return;
  (LAYOUTS[n] ?? []).forEach((g, i) => {
    const v = Math.max(0, Math.min(1, faces[g.face] ?? 0));
    const mid = (g.a0 + g.a1) / 2, half = ((g.a1 - g.a0) / 2) * v;
    const fill = svg.querySelector<SVGPathElement>(`[data-sf="${i}"]`);
    if (fill) {
      const d = arcPath(R_BAR, mid - half, mid + half);
      if (fill.getAttribute("d") !== d) fill.setAttribute("d", d);
      const s = level(v);
      if (fill.dataset.s !== s) fill.dataset.s = s;
    }
    const t = svg.querySelector<SVGTextElement>(`[data-sv="${i}"]`);
    if (t) {
      const txt = `${Math.round(v * 100)}`;
      if (t.textContent !== txt) t.textContent = txt;
      t.dataset.s = level(v);
    }
  });
}

// ───────────────────────── Rendu d'une trame ─────────────────────────

const avail = (a: Availability | undefined): string => (!a ? "na" : !a.enabled ? "na" : a.active ? "on" : "off");
let qtStartDist: number | null = null;

let shown: TelemetryFrame | null = null; // dernière trame affichée
function render(f: TelemetryFrame): void {
  shown = f;
  F = f.fields ?? {};
  const v = f.vehicle.state;
  const fl1 = v.flight;
  // Au sol : le jeu l'annonce par le type du véhicule ; s'il n'envoie pas l'état du véhicule, on le lit dans le nom du siège.
  const seat = f.has_actor ? groundSeat(f.actor.state.seat_name) : null;
  const groundType = isGroundType(v.vehicle_type);
  const hasVehicle = !!(v.name || fl1 || groundType);
  const ground = groundType || (!!seat && !(hasVehicle && v.vehicle_type === "spaceship"));
  const kind: GroundKind | null = !ground ? null : isGroundType(v.vehicle_type) ? v.vehicle_type : seat!.kind;
  noteAboard({ vehicle: hasVehicle, flight: !!fl1, ground, mini: f.has_actor && hasVehicle && (!ground || kind === "gravlev") && f.actor.state.locomotion === "seated" && armed(f.weapons) });

  // Barre du haut
  $("top-game").textContent = f.game.menu_open ? t("{0} · menu ouvert", tr("game", f.game.state)) : tr("game", f.game.state);
  renderServeur(f.game);
  noteJournal(f, mode === "demo");

  renderRouge(f);

  // ── Vol
  show("flt.body", !!fl1);
  text("flt.mode", v.master_mode ? tr("master", v.master_mode.mode) : "");
  if (fl1) {
    const ins = fl1.instruments;
    // En saut quantique la vitesse dépasse les millions de m/s : au-delà de 10 000 m/s, on passe en km/s.
    const fast = ins.speed >= 10000;
    text("flt.speed", fast ? fmtInt.format(ins.speed / 1000) : fmtInt.format(ins.speed));
    text("flt.unit", fast ? "km/s" : "m/s");
    text("flt.kmh", fast ? `${percent(fmt1.format((ins.speed / 299792458) * 100))} c` : `${fmtInt.format(ins.speed * 3.6)} km/h`);
    drawCompass(ins.heading);
    text("flt.alt", ft("alt")); text("flt.ralt", ft("radar_alt")); text("flt.vsi", ft("vsi"));
    text("flt.g", ins.g_meter ? `${fmt1.format(ins.g_meter.current)} / ${fmt1.format(ins.g_meter.max)}` : DASH);
    text("flt.atmo", ft("atmo_density")); text("flt.gear", tr("gear", fl1.state.gear));
    text("flt.h2.t", ft("h2_fuel")); bar("flt.h2.b", ins.hydrogen_fuel, fl("h2_fuel"));
    text("flt.qf.t", ins.quantum_fuel == null ? DASH : ft("qt_fuel")); bar("flt.qf.b", ins.quantum_fuel, fl("qt_fuel"));
    text("flt.boost.t", percent(fmtInt.format(ins.boost.reserves * 100)));
    bar("flt.boost.b", ins.boost.reserves, ins.boost.critical ? "critical" : "");
    text("flt.landed", t(fl1.state.is_landed ? "POSÉ" : "EN VOL")); state("flt.landed", fl1.state.is_landed ? "on" : "info");
    state("flt.boosting", ins.boost.engaged ? "warn" : "off");
    // Au sol, rien de ce qui ne sert qu'en vol. Réservoirs et boost : seulement s'ils contiennent quelque chose.
    for (const k of ["flt.alt.c", "flt.vsi.c", "flt.atmo.c", "flt.gear.c", "flt.landed", "flt.spool", "shp.ifcs"]) show(k, !ground);
    show("flt.ralt.c", !ground || (kind === "gravlev" && ins.radar_altitude != null)); // une moto volante envoie sa hauteur au-dessus du sol
    show("flt.g.c", !ground || !!ins.g_meter);
    show("flt.h2", !ground || ins.hydrogen_fuel > 0); show("flt.qf", !ground || !!ins.quantum_fuel);
    const boost = !ground || ins.boost.engaged || ins.boost.reserves > 0;
    show("flt.boost", boost); show("flt.boosting", boost);
    const sp = v.master_mode?.spooled;
    text("flt.spool", sp == null ? DASH : t(sp ? "MODE PRÊT" : "SPOOL…")); state("flt.spool", sp ? "on" : "warn");
    const pli = ground ? null : voyantAiles(v.class_name, fl1.state);
    show("flt.pli", !!pli);
    if (pli) {
      const mots: Record<typeof pli.etat, Key> = pli.piece === "ailes" ? { ouvert: "AILES OUVERTES", plie: "AILES PLIÉES", mouvement: "AILES…", inconnu: "AILES ?" }
        : { ouvert: "BRAS OUVERTS", plie: "BRAS FERMÉS", mouvement: "BRAS…", inconnu: "BRAS ?" };
      text("flt.pli", t(mots[pli.etat])); state("flt.pli", { ouvert: "on", plie: "info", mouvement: "warn", inconnu: "off" }[pli.etat]);
      for (const n of el("flt.pli")) n.title = pli.deduit ? t("Déduit du train d'atterrissage") : "";
    }
  }

  // ── Vaisseau
  show("shp.empty", !hasVehicle); show("shp.body", hasVehicle);
  text("shp.title", t(ground ? "Véhicule" : "Vaisseau"));
  text("shp.type", kind ? tr("vtype", kind) : ""); // « Vaisseau » est déjà le titre
  text("shp.empty", seat && ground ? seat.name : t("Aucun vaisseau"));
  if (hasVehicle) {
    text("shp.name", v.name || v.class_name || seat?.name || DASH);
    text("shp.manu", v.manufacturer || "");
    text("shp.hull.t", ft("hull")); bar("shp.hull.b", v.health, fl("hull"));
    text("shp.shld.t", ft("shields")); bar("shp.shld.b", v.shields?.level ?? null, fl("shields"));
    const faces = v.shields?.faces ?? [];
    // Sans bouclier (moto volante), la silhouette reste.
    const schema = faces.length > 0 || !ground || !!v.annunciators || v.health != null;
    show("shp.schema", schema);
    if (schema) renderShields(faces, kind, v.class_name);
    // Au sol, un bloc que le jeu n'envoie pas est masqué au lieu de rester vide.
    show("shp.hull", !ground || v.health != null); show("shp.shld", !!v.shields && !faces.length); // les faces disent déjà tout, sur le cadran
    show("shp.power", !ground || !!v.power || !!v.annunciators); show("shp.doors.c", !ground || !!v.doors);
    const a = v.annunciators as unknown as Record<string, string> | null;
    const p = v.power;
    // Pas d'interrupteur quantique dans l'API : état du moteur (absent = pas de moteur quantique), et voyant, éteint en mode combat.
    const qd = v.quantum_travel?.state;
    const power = { ...p, quantum: !!qd && qd !== "off" && a?.qdrv !== "off" } as unknown as Record<string, boolean>;
    for (const [k] of POWER) {
      const known = k === "quantum" ? !!qd && qd !== "unspecified" : !!p;
      const lamp = a?.[VOYANT[k]] ?? "";
      const panne = lamp in PANNES;
      iconState(`pwr.${k}`, panne ? lamp : !known ? "na" : power[k] ? "on" : "off", SYS_STATE);
    }
    const st = fl1?.settings as unknown as Record<string, Availability> | undefined;
    for (const [k] of IFCS) iconState(`ifcs.${k}`, st ? avail(st[k]) : "off", SYS_STATE);
    const vtol = vtolOn(v);
    iconState("flt.vtol", vtol === null ? "na" : vtol ? "on" : "off", SYS_STATE);
    iconState("shp.lights", v.lights_enabled ? "on" : "off", { on: "Allumées", off: "Éteintes" });
    const lock = v.doors ? tr("lock", v.doors.lock_state).toLowerCase() : "";
    text("shp.doors", tr("door", v.doors?.open_state)); text("shp.doors.lock", lock && `· ${lock}`);
    // Bouton des portes et cadenas (indicateur seul) : l'icône et la couleur montrent l'état actuel (jaune : ouvertes ; vert : verrouillé, rouge : déverrouillé).
    state("cmd.doors", v.doors?.open_state === "opened" ? "open" : ""); state("shp.lock", { locked: "on", unlocked: "unlocked" }[v.doors?.lock_state ?? ""] ?? "na");
    html("cmd.doors", icon(v.doors?.open_state === "opened" ? "doorOpen" : "doorClosed")); html("shp.lock", icon(v.doors?.lock_state === "unlocked" ? "unlocked" : "locked"));
    for (const n of el("cmd.doors")) n.dataset.state = tr("door", v.doors?.open_state);
    for (const n of el("shp.lock")) { n.dataset.state = tr("lock", v.doors?.lock_state) || DASH; n.setAttribute("aria-label", `${n.dataset.name} : ${n.dataset.state}`); }
  }

  // ── Navigation
  const loc = f.has_actor ? f.actor.state.location : null;
  const crumbs = loc?.hierarchy?.map((x) => x.display_name).filter(Boolean) ?? [];
  for (const n of el("nav.crumbs")) {
    const html = crumbs.length ? crumbs.map((c, i) => `<span>${i ? "<i>›</i>" : ""}${escapeHtml(c)}</span>`).join("") : t("Position inconnue");
    if (n.dataset.h !== html) { n.innerHTML = html; n.dataset.h = html; }
  }
  text("nav.armistice", loc ? t(loc.armistice_zone ? "ZONE D'ARMISTICE" : "ZONE OUVERTE") : DASH);
  state("nav.armistice", loc ? (loc.armistice_zone ? "on" : "warn") : "off");
  text("nav.juris", loc?.jurisdiction?.display_name ? t("Juridiction : {0}", loc.jurisdiction.display_name) : "");
  show("nav.juris", !!loc?.jurisdiction?.display_name);

  const q = v.quantum_travel;
  text("qt.state", q ? tr("qt", q.state) : DASH);
  state("qt.state", q?.state === "traveling" ? "on" : q?.state === "aligning" ? "warn" : "");
  text("qt.dest", q?.destination?.display_name || t("Aucune destination"));
  text("qt.eta", q?.eta_seconds != null ? duration(q.eta_seconds) : DASH);
  text("qt.dist", q?.remaining_distance_m != null ? distance(q.remaining_distance_m) : DASH);
  if (q?.state === "traveling" && q.remaining_distance_m != null) {
    if (qtStartDist == null || q.remaining_distance_m > qtStartDist) qtStartDist = q.remaining_distance_m;
    const r = qtStartDist > 0 ? 1 - q.remaining_distance_m / qtStartDist : 0;
    text("qt.prog.t", percent(fmtInt.format(r * 100))); bar("qt.prog.b", r, "info");
  } else {
    if (q?.state !== "traveling") qtStartDist = null;
    text("qt.prog.t", DASH); bar("qt.prog.b", 0);
  }
  text("qt.spool.t", q ? percent(fmtInt.format(q.spool_ratio * 100)) : DASH); bar("qt.spool.b", q?.spool_ratio ?? 0, "info");
  text("qt.calib.t", q ? percent(fmtInt.format(q.calibration_ratio * 100)) : DASH); bar("qt.calib.b", q?.calibration_ratio ?? 0, "info");

  starmap?.update(f.has_actor ? {
    location: f.actor.state.location?.hierarchy ?? [],
    qtState: q?.state ?? null,
    qtDest: q?.destination ?? null,
    qtRemainingM: q?.remaining_distance_m ?? null,
    playerName: f.actor.state.player_name,
    atGround: !aboard.vehicle || aboard.ground,
  } : null);

  const tc = f.has_actor ? f.actor.state.tracked_contract : null;
  const cd = tc?.details ?? null;
  show("ctr.empty", !cd); show("ctr.body", !!cd);
  if (cd) {
    text("ctr.title", cd.title || DASH);
    text("ctr.giver", cd.giver_name ? t("Donneur : {0}", cd.giver_name) : "");
    text("ctr.obj", cd.current_objective ?? t("Aucun objectif visible"));
    text("ctr.prog.t", `${cd.objectives_completed} / ${cd.objectives_total}`);
    bar("ctr.prog.b", cd.objectives_total ? cd.objectives_completed / cd.objectives_total : 0, "on");
    if (cd.ends_at_unix_ms == null) text("ctr.time", t("Illimité"));
    else {
      const left = (cd.ends_at_unix_ms - Date.now()) / 1000;
      text("ctr.time", left > 0 ? duration(left) : t("Expirée"));
    }
    text("ctr.state", t(tc?.pending ? "Mise à jour…" : "À jour"));
  }

  // ── Personnage
  const act = f.actor;
  // Aux commandes d'un vaisseau armé, ou d'une moto volante armée : température, faim et soif seulement, pour laisser la place aux armes.
  // Santé et oxygène ne reviennent que s'ils baissent.
  const mini = f.has_actor && aboard.mini;
  const moto = mini && kind === "gravlev"; // pilote exposé : oxygène et environnement en plus
  show("act.empty", !f.has_actor); show("act.body", f.has_actor && !mini); show("mini", mini);
  renderArmes(f.weapons, mini, Object.prototype.hasOwnProperty.call(PANNES, v.annunciators?.wpn ?? ""));
  if (mini) for (const [k, id] of [["mini.temp", "body_temp"], ["mini.hunger", "hunger"], ["mini.thirst", "thirst"], ["mini.health", "health"], ["mini.oxygen", "oxygen"]]) {
    text(k, ft(id)); state(k, fl(id));
    if (id === "health" || id === "oxygen") show(`${k}.c`, !!fl(id) || (moto && id === "oxygen" && !!F[id]));
  }
  show("env", moto);
  if (moto) {
    // Un champ que le jeu n'envoie pas est masqué.
    const ok = act.environment?.breathable_atmosphere;
    show("env.air.c", ok != null); text("env.air", t(ok ? "Respirable" : "Dangereuse")); state("env.air", ok ? "good" : "warning");
    for (const [k, id] of [["env.temp", "ext_temp"], ["env.press", "pressure"], ["env.rad", "ambient_radiation"]]) { show(`${k}.c`, !!F[id]); text(k, ft(id)); state(k, fl(id)); }
  }
  text("act.loco", f.has_actor ? tr("loco", act.state.locomotion) : DASH);
  if (f.has_actor) {
    text("act.name", act.state.player_name || DASH);
    const cs = Math.max(0, Math.min(5, act.state.crime_stat));
    for (const n of el("act.crime")) {
      const html = cs === 0 ? `<em>${t("Casier vierge")}</em>` : `CrimeStat ${"★".repeat(cs)}<s>${"★".repeat(5 - cs)}</s>`;
      if (n.dataset.h !== html) { n.innerHTML = html; n.dataset.h = html; }
      n.dataset.s = cs === 0 ? "on" : cs >= 3 ? "critical" : "warning";
    }
    text("act.uec", `${fmtInt.format(act.state.uec_balance)} aUEC`);
    const vt = act.vitals;
    const g = (x: { current: number; max: number }) => (x.max > 0 ? x.current / x.max : 0);
    text("act.health.t", ft("health")); bar("act.health.b", g(vt.health), fl("health") || "on");
    text("act.oxy.t", ft("oxygen")); bar("act.oxy.b", g(vt.oxygen), fl("oxygen") || "info");
    text("act.hunger.t", ft("hunger")); bar("act.hunger.b", g(vt.hunger), fl("hunger") || "on");
    text("act.thirst.t", ft("thirst")); bar("act.thirst.b", g(vt.thirst), fl("thirst") || "on");
    text("act.temp", ft("body_temp")); text("act.bpm", ft("heart_rate")); text("act.grav", ft("gravity"));
    text("act.press", ft("pressure")); text("act.ext", ft("ext_temp")); text("act.rad", ft("ambient_radiation"));
    text("act.atmo", act.environment.breathable_atmosphere ? t("Respirable") : t("Dangereuse"));
    const drunk = (["Sobre", "Léger", "Ivre", "Overdose"] as const)[Math.max(0, Math.min(3, Math.round(vt.intoxication_level)))];
    text("act.drunk", drunk ? t(drunk) : DASH);
    text("act.role", seat?.kind === "ground" && act.state.crew_role === "pilot" ? t("Conducteur") : tr("role", act.state.crew_role));
    // Le jeu n'envoie que le siège des véhicules au sol : symbole et nom ici. S'il envoie leur état, le panneau Véhicule s'ouvre.
    const ride = ground && !hasVehicle ? seat : null;
    show("act.ride", !!ride);
    if (ride) {
      text("act.ride.n", ride.name);
      const siege = act.state.seat_name;
      for (const n of el("act.ride.s")) if (n.dataset.siege !== siege) {
        const { svg, cadre } = rideSymbol(ride.kind, siege);
        n.dataset.siege = siege; n.setAttribute("viewBox", cadre); n.innerHTML = svg;
      }
    }
    const seatName = seat ? "" : act.state.seat_name; // siège reconnu : son nom remplace l'identifiant brut
    const op = act.state.operator_mode;
    text("act.seat", [seatName ? t("Siège : {0}", seatName) : "", op && op !== "unspecified" ? t("Mode : {0}", tr("op", op)) : ""].filter(Boolean).join(" · "));
  }
}

// ───────────────────────── Panneaux visibles et zoom ─────────────────────────

const PANELS = [["vaisseau", "Vaisseau"], ["nav", "Nav"], ["perso", "Perso"], ["carte", "Carte"]] as const;
const VIEW_KEY = "cockpit.view";
// hidden = panneaux masqués à la main ; autoVehicle = masquer Vaisseau quand on n'est pas à bord.
// v 2 : Vol et Vaisseau ne font plus qu'un panneau.
interface View { v: 2; hidden: string[]; zoom: number | null; autoVehicle: boolean; mapFull?: boolean; split: Split; } // zoom null = automatique
// Taille de la carte choisie avec la poignée, une par disposition : part de la hauteur pour "below",
// zoom des panneaux pour "nest" et "rails" (la carte prend le reste). Absent = automatique.
// nestRow : part de la hauteur laissée à la première rangée de "nest", quand le zoom ne suffit plus.
type Split = { below?: number; nest?: number; nestRow?: number; rails?: number };
function readSplit(v: unknown): Split {
  const out: Split = {};
  for (const k of ["below", "nest", "nestRow", "rails"] as const) {
    const n = (v as Record<string, unknown> | null | undefined)?.[k];
    if (typeof n === "number" && n > 0 && n < 3) out[k] = n;
  }
  return out;
}
let view: View = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(VIEW_KEY) ?? "{}");
    let hidden: string[] = Array.isArray(v.hidden) ? v.hidden : [];
    // Ancien réglage : le panneau commun n'est masqué que si les deux l'étaient.
    if (v.v !== 2) hidden = hidden.filter((id) => id !== "vol" && (id !== "vaisseau" || hidden.includes("vol")));
    return { v: 2, hidden, zoom: typeof v.zoom === "number" ? v.zoom : null, autoVehicle: v.autoVehicle !== false, mapFull: !!v.mapFull, split: readSplit(v.split) };
  } catch { return { v: 2, hidden: [], zoom: null, autoVehicle: true, split: {} }; }
})();

// État « à bord » retenu pour le mode Auto (mis à jour avec un délai pour éviter les clignotements).
// ground : véhicule au sol, même sans son état ; mini : assis dans un vaisseau ou sur une moto volante armés, Personnage est réduit et le panneau Armes affiché.
interface Aboard { vehicle: boolean; flight: boolean; ground: boolean; mini: boolean; }
let aboard: Aboard = { vehicle: true, flight: true, ground: false, mini: true };
let aboardPending: (Aboard & { since: number }) | null = null;
const ABOARD_DELAY_MS = 1500;

function noteAboard(next: Aboard): void {
  const same = (a: Aboard) => a.vehicle === next.vehicle && a.flight === next.flight && a.ground === next.ground && a.mini === next.mini;
  if (same(aboard)) { aboardPending = null; return; }
  const now = performance.now();
  if (!aboardPending || !same(aboardPending)) { aboardPending = { ...next, since: now }; return; }
  if (now - aboardPending.since >= ABOARD_DELAY_MS) { aboard = next; aboardPending = null; applyPanels(); }
}

/** Masqué automatiquement (mode Auto, pas à bord) ? */
function autoHidden(id: string): boolean {
  if (!view.autoVehicle) return false;
  return id === "vaisseau" && !aboard.vehicle;
}
/** Panneaux effectivement masqués. On garde toujours au moins un panneau visible. */
function effectiveHidden(): Set<string> {
  const h = new Set(PANELS.map(([id]) => id).filter((id) => view.hidden.includes(id) || autoHidden(id)));
  if (h.size >= PANELS.length) {
    const keep = PANELS.map(([id]) => id).find((id) => !view.hidden.includes(id)) ?? "perso";
    h.delete(keep);
  }
  return h;
}
function saveView(): void { try { localStorage.setItem(VIEW_KEY, JSON.stringify(view)); } catch { /* rien */ } }

function applyPanels(): void {
  const hidden = effectiveHidden();
  for (const [id] of PANELS) {
    const hide = hidden.has(id);
    document.querySelector<HTMLElement>(`[data-panel="${id}"]`)!.hidden = hide;
    const tog = document.querySelector<HTMLElement>(`[data-toggle="${id}"]`)!;
    // "auto" : masqué seulement par le mode Auto (pas à bord) ; il reviendra tout seul.
    if (id === "vaisseau") tog.textContent = t(aboard.vehicle && aboard.ground ? "Véhicule" : "Vaisseau");
    tog.dataset.s = view.hidden.includes(id) ? "off" : hide ? "auto" : "on";
    tog.title = tog.dataset.s === "auto" ? t("Masqué automatiquement (pas à bord). Clic : masquer aussi à bord.") : "";
  }
  document.body.classList.toggle("mapfull", !!view.mapFull && !hidden.has("carte"));
  const a = document.querySelector<HTMLElement>(`[data-toggle="auto"]`);
  if (a) a.dataset.s = view.autoVehicle ? "on" : "off";
  fitZoom();
}

function buildToggles(): void {
  $("toggles").innerHTML = PANELS.map(([id, l]) => `<button class="tog" data-toggle="${id}">${t(l)}</button>`).join("")
    + `<button class="tog togauto" data-toggle="auto" title="${t("Auto : masque Vaisseau quand tu n'es pas à bord, et le réaffiche quand tu montes dans un vaisseau")}">${t("Auto")}</button>`;
  $("toggles").onclick = (e) => {
    const id = (e.target as HTMLElement).dataset.toggle;
    if (!id) return;
    if (id === "auto") { view.autoVehicle = !view.autoVehicle; saveView(); applyPanels(); return; }
    const visible = PANELS.filter(([p]) => !view.hidden.includes(p)).length;
    if (view.hidden.includes(id)) view.hidden = view.hidden.filter((x) => x !== id);
    else if (visible > 1) view.hidden.push(id); // on garde au moins un panneau
    saveView(); applyPanels();
  };
}

const ZMIN = 0.6, ZMAX = 2.2;
let currentZoom = 1;
function setZoom(z: number): void {
  currentZoom = Math.floor(Math.max(ZMIN, Math.min(ZMAX, z)) * 100) / 100;
  $("grid").style.setProperty("zoom", String(currentZoom));
  const auto = view.zoom == null && view.split[place] == null;
  $("btn-zoom").textContent = `${auto ? `${t("AUTO")} ` : ""}${percent(String(Math.round(currentZoom * 100)))}`;
  $("btn-zoom").dataset.s = auto ? "on" : "off";
}
// La grille est zoomée, pas la zone qui défile : on compare la hauteur affichée de la grille à la fenêtre.
let reserve = 0; // hauteur gardée pour la carte, sous les panneaux
function overflows(): boolean {
  return $("grid").getBoundingClientRect().height > $("scroll").clientHeight - reserve + 1;
}
// La carte est prioritaire. Trois dispositions, selon la fenêtre :
//  - "below" : panneaux en bandeau, carte sur toute la largeur en dessous (cas courant, et téléphone) ;
//  - "nest"  : fenêtre étroite (demi-écran 16:9) : Vaisseau et Navigation en haut, Personnage à gauche de la carte ;
//  - "rails" : fenêtre très large : Vaisseau à gauche, Navigation et Personnage à droite, carte au centre sur toute la hauteur.
type Place = "below" | "nest" | "rails";
const COL_MIN = 340, RAIL = 390, GAP = 14, MAP_MIN = 300, MAP_LOW = 240, PANEL_LOW = 150;
const Z_AUTO = 0.85, Z_LOW = 0.75; // plus petit zoom choisi seul, et plus petit zoom accepté avec la poignée
let place: Place = "below";
function setPlace(p: Place): void {
  place = p;
  const g = $("grid");
  g.classList.toggle("nest", p === "nest"); g.classList.toggle("rails", p === "rails");
  g.classList.toggle("duo", p === "nest");
  g.style.minHeight = g.style.height = g.style.gridTemplateRows = "";
  g.classList.remove("clip");
  if (p !== "below") g.style.gridTemplateColumns = p === "nest" ? `${COL_MIN}px minmax(0, 1fr) calc((100% - ${2 * GAP}px) / 3)` : `${RAIL}px minmax(0, 1fr) ${RAIL}px`;
}
function setCols(c: number): void {
  setPlace("below");
  $("grid").style.gridTemplateColumns = `repeat(${c}, minmax(0, 1fr))`;
  $("grid").classList.toggle("duo", c >= 2 && shipUnits() === 2);
}
/** Largeur du panneau Vaisseau, en colonnes : deux avec les données de vol à côté, sinon une (allégé au sol). */
const shipUnits = (): number => (aboard.vehicle && aboard.flight && !aboard.ground ? 2 : 1);
/** Plus grand zoom entre `low` et zCap qui tient sans défilement ; null si `low` déborde déjà. */
function largestZoom(zCap: number, low: number): number | null {
  if (zCap < low) return null;
  setZoom(zCap);
  if (!overflows()) return zCap;
  setZoom(low);
  if (overflows()) return null;
  let lo = low, hi = zCap;
  for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2; setZoom(mid); if (overflows()) hi = mid; else lo = mid; }
  return lo;
}
/** Bandeau : meilleur nombre de colonnes (1 à n, au moins 340 px chacune). Si rien ne tient, celui qui déborde le moins. */
function bestLayout(n: number, W: number, low = Z_AUTO): { c: number; z: number; fits: boolean } {
  let best = { c: 1, z: low, fits: false }, ratio = Infinity;
  for (let c = 1; c <= n; c++) {
    const zCap = Math.min(1.8, W / (c * COL_MIN + (c - 1) * GAP));
    if (zCap < low) break;
    setCols(c);
    const z = largestZoom(zCap, low);
    if (z != null) { if (!best.fits || z > best.z) best = { c, z, fits: true }; continue; }
    const h = $("grid").getBoundingClientRect().height;
    if (!best.fits && h < ratio) { best = { c, z: low, fits: false }; ratio = h; }
  }
  return best;
}
/** Essaie une disposition où la carte est à côté des panneaux. `zoom` imposé, ou null pour le chercher. */
function tryBeside(p: "nest" | "rails", zCap: number, zoom: number | null): boolean {
  setPlace(p); reserve = 0;
  if (zoom != null) { setZoom(zoom); return zoom <= zCap && !overflows(); }
  // Taille choisie à la poignée : une limite de plus, à laquelle les panneaux peuvent descendre sous le zoom automatique.
  const wish = view.split[p];
  const z = wish == null ? largestZoom(zCap, Z_AUTO) : largestZoom(Math.max(Z_LOW, Math.min(zCap, wish)), Z_LOW);
  if (z != null) setZoom(z);
  if (z == null) return false;
  if (p === "nest" && view.split.nestRow != null) {
    const h = Math.max(PANEL_LOW, view.split.nestRow * $("scroll").clientHeight);
    if (h < document.querySelector<HTMLElement>('[data-panel="nav"]')!.getBoundingClientRect().height) {
      $("grid").style.gridTemplateRows = `${h / currentZoom}px minmax(0, 1fr)`;
      $("grid").classList.add("clip");
    }
  }
  return true;
}
/**
 * Bandeau à la hauteur choisie avec la poignée : les panneaux rétrécissent jusqu'à Z_LOW, encore lisible.
 * Plus bas, ils gardent cette taille et leur contenu défile. Faux si la fenêtre est trop étroite pour une seule rangée.
 */
function stripAt(share: number, n: number, W: number, H: number): boolean {
  reserve = Math.max(MAP_LOW + GAP, Math.min(H - PANEL_LOW, share * H));
  const best = bestLayout(n, W, Z_LOW), oneRow = W >= Z_LOW * (n * COL_MIN + (n - 1) * GAP);
  if (!best.fits && !oneRow) return false;
  setCols(best.fits ? best.c : n); setZoom(best.z);
  if (!best.fits) {
    $("grid").classList.add("clip");
    $("grid").style.height = `${(H - reserve) / currentZoom}px`;
  }
  return true;
}
/** Place la carte : à côté des panneaux, dessous si elle tient, sinon sur sa propre page en dessous. */
function fitMap(): void {
  const page = $("scroll").clientHeight, m = $("mapsec").style;
  m.position = m.left = m.top = m.width = m.margin = "";
  if (place === "below") {
    const left = page - Math.ceil($("grid").getBoundingClientRect().height) - ($("grid").hidden ? 0 : GAP);
    // 85 % de la page : il reste toujours un bord pour faire défiler au doigt sur téléphone.
    m.height = `${left >= (view.split.below != null && canSplit ? MAP_LOW : MAP_MIN) ? left : Math.max(MAP_MIN, Math.round(page * 0.85))}px`;
    return;
  }
  $("grid").style.minHeight = `${Math.floor(page / currentZoom)}px`;
  const g = $("grid").getBoundingClientRect(), pad = GAP * currentZoom;
  const box = (id: string): DOMRect | null => {
    const e = document.querySelector<HTMLElement>(`[data-panel="${id}"]`)!;
    return e.hidden ? null : e.getBoundingClientRect();
  };
  const left = box(place === "nest" ? "perso" : "vaisseau"), right = place === "nest" ? null : box("nav") ?? box("perso");
  const x0 = left ? left.right - g.left + pad : pad;
  const x1 = right ? right.left - g.left - pad : g.width - pad;
  const y0 = place === "nest" ? left!.top - g.top : pad;
  Object.assign(m, { position: "absolute", margin: "0", left: `${x0}px`, top: `${y0}px`, width: `${x1 - x0}px`, height: `${page - y0 - pad}px` });
}
function fitZoom(): void {
  const sc = $("scroll"), hidden = effectiveHidden();
  const map = !hidden.has("carte");
  // Nombre de colonnes utiles : Vaisseau en vaut deux quand il montre aussi le vol.
  const n = PANELS.reduce((s, [id]) => s + (id === "carte" || hidden.has(id) ? 0 : id === "vaisseau" ? shipUnits() : 1), 0);
  $("grid").hidden = n === 0;
  const W = sc.clientWidth - 2 * GAP, H = sc.clientHeight, fixed = view.zoom;
  canSplit = false;
  if (n > 0) layoutPanels(n, W, H, map, fixed); else setPlace("below");
  reserve = 0;
  if (map) fitMap();
  placeGrips(map && n > 0 && !view.mapFull);
}
function layoutPanels(n: number, W: number, H: number, map: boolean, fixed: number | null): void {
  const beside = map && !view.mapFull;
  if (beside && W / H >= 2 && tryBeside("rails", Math.min(1.5, W / (4 * RAIL)), fixed)) return;
  const nest = () => beside && n === 4 && tryBeside("nest", Math.min(1, W / (3 * COL_MIN + 2 * GAP)), fixed);
  if (fixed != null) {
    const c = Math.max(1, Math.min(n, Math.floor(W / fixed / COL_MIN)));
    if (c === 3 && nest()) return;
    setCols(c); setZoom(fixed); return;
  }
  const wish = view.split.below;
  if (dragging && wish != null && place === "below" && stripAt(wish, n, W, H)) { canSplit = true; return; } // pendant le geste, on garde la disposition
  let best = { c: 1, z: 0.85, fits: false };
  const strip = (shares: number[]) => shares.some((r) => { reserve = r; best = bestLayout(n, W); return best.fits; });
  // La carte vise 60 % de la hauteur, puis on accepte moins si les panneaux ne tiennent pas.
  const fits = map ? strip([H * 0.6, H * 0.5]) : strip([0]);
  if (!fits && nest()) return;
  const auto = best;
  canSplit = map && stripAt(wish ?? 1, n, W, H);
  if (canSplit && wish != null) return;
  best = auto;
  if (map && !fits) strip([Math.max(MAP_MIN, H * 0.4), MAP_MIN, 0]);
  setCols(best.c); setZoom(best.z);
}

// ───────────────────────── Poignées : taille de la carte ─────────────────────────

let dragging = false; // geste en cours sur une poignée
let canSplit = false; // en bandeau : assez de place pour les panneaux et la carte sans défiler
type Side = "top" | "left" | "right";
function placeGrips(on: boolean): void {
  const m = $("mapsec"), pct = Math.round((m.offsetHeight * m.offsetWidth) / Math.max(1, $("scroll").clientHeight * $("scroll").clientWidth) * 100);
  const rail = (id: string) => !document.querySelector<HTMLElement>(`[data-panel="${id}"]`)!.hidden;
  const shown: Record<Side, boolean> = {
    top: place === "nest" || (place === "below" && canSplit),
    left: place === "nest" || (place === "rails" && rail("vaisseau")),
    right: place === "rails" && (rail("nav") || rail("perso")),
  };
  for (const g of document.querySelectorAll<HTMLElement>(".grip")) {
    const side = g.dataset.side as Side;
    g.hidden = !on || !shown[side];
    if (g.hidden) continue;
    const x = m.offsetLeft, y = m.offsetTop, gap = place === "below" ? GAP : GAP * currentZoom;
    Object.assign(g.style, side === "top"
      ? { left: `${x}px`, top: `${y - gap / 2}px`, width: `${m.offsetWidth}px`, height: "" }
      : { left: `${side === "left" ? x - gap / 2 : x + m.offsetWidth + gap / 2}px`, top: `${y}px`, width: "", height: `${m.offsetHeight}px` });
    g.setAttribute("aria-valuenow", String(pct));
  }
}
/** Demande que le bord `side` de la carte passe au point (x, y) de la fenêtre. Les panneaux suivent. */
function dragTo(side: Side, x: number, y: number): void {
  const sc = $("scroll").getBoundingClientRect(), H = $("scroll").clientHeight, W = $("scroll").clientWidth;
  view.zoom = null; dragging = true;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  if (place === "below") view.split.below = clamp((H - (y - sc.top) - GAP / 2) / H, 0.05, 1);
  else if (place === "rails") view.split.rails = clamp((side === "left" ? x - sc.left : W - (x - sc.left)) / (RAIL + 1.5 * GAP), Z_LOW, 1.5);
  else if (side === "left") view.split.nest = clamp((x - sc.left) / (COL_MIN + 1.5 * GAP), Z_LOW, 1);
  else {
    // "nest" par le haut : le zoom pour lequel la première rangée s'arrête au pointeur.
    const row = document.querySelector<HTMLElement>('[data-panel="perso"]')!;
    let lo = Z_LOW, hi = 1;
    setPlace("nest");
    for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2; setZoom(mid); if (row.getBoundingClientRect().top > y + (GAP / 2) * mid) hi = mid; else lo = mid; }
    view.split.nest = lo;
    setZoom(Z_LOW);
    // Même au plus petit zoom, la rangée dépasse le pointeur : on la raccourcit, son contenu défile.
    if (row.getBoundingClientRect().top > y + (GAP / 2) * Z_LOW) view.split.nestRow = clamp((y - sc.top - 1.5 * GAP * Z_LOW) / H, PANEL_LOW / H, 1);
    else delete view.split.nestRow;
  }
  fitZoom();
  dragging = false;
}
function setupGrips(): void {
  for (const side of ["top", "left", "right"] as const) {
    const g = document.createElement("div");
    g.className = "grip"; g.dataset.side = side; g.hidden = true; g.tabIndex = 0;
    g.setAttribute("role", "separator");
    g.setAttribute("aria-orientation", side === "top" ? "horizontal" : "vertical");
    $("scroll").append(g);
    let start: { x: number; y: number } | null = null, moved = false, lastTap = -Infinity, frame = 0, at = { x: 0, y: 0 };
    const apply = () => { frame = 0; dragTo(side, at.x, at.y); };
    g.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      g.setPointerCapture(e.pointerId); start = { x: e.clientX, y: e.clientY }; moved = false;
    });
    g.addEventListener("pointermove", (e) => {
      if (!start) return;
      if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4) return;
      moved = true; g.dataset.drag = ""; at = { x: e.clientX, y: e.clientY };
      if (!frame) frame = requestAnimationFrame(apply);
    });
    const end = (e: PointerEvent) => {
      if (!start) return;
      start = null; delete g.dataset.drag;
      if (moved) { if (frame) { cancelAnimationFrame(frame); apply(); } saveView(); return; }
      if (e.type !== "pointerup") return;
      if (e.timeStamp - lastTap < 400) { lastTap = -Infinity; manualZoom(null); } else lastTap = e.timeStamp; // double-clic ou double appui
    };
    g.addEventListener("pointerup", end);
    g.addEventListener("pointercancel", end);
    g.addEventListener("keydown", (e) => {
      const step = { ArrowUp: [0, -20], ArrowDown: [0, 20], ArrowLeft: [-20, 0], ArrowRight: [20, 0] }[e.key];
      if (step && (side === "top" ? step[1] : step[0])) {
        e.preventDefault();
        const r = g.getBoundingClientRect();
        dragTo(side, r.left + r.width / 2 + step[0], r.top + r.height / 2 + step[1]); saveView();
      } else if (e.key === "Home") { e.preventDefault(); manualZoom(null); }
    });
  }
  nameGrips();
}
/** Textes des poignées, dans la langue courante. */
function nameGrips(): void {
  for (const g of document.querySelectorAll<HTMLElement>(".grip")) {
    g.title = t("Glisser pour changer la taille de la carte · double-clic : taille automatique");
    g.setAttribute("aria-label", t("Taille de la carte"));
  }
}

/** Hauteur réelle du contenu de chaque panneau, même quand le panneau est étiré. */
function contentKey(): string {
  return Array.from($("grid").children, (p) => Math.max(0, ...Array.from(p.querySelector(".inner")!.children, (c) => (c as HTMLElement).offsetTop + (c as HTMLElement).offsetHeight))).join();
}
let fitTimer: number | undefined;
function scheduleFit(): void { window.clearTimeout(fitTimer); fitTimer = window.setTimeout(fitZoom, 120); }

function manualZoom(delta: number | null): void {
  view.split = {}; // le zoom à la main et la poignée règlent la même chose : le dernier geste compte
  view.zoom = delta == null ? null : Math.max(ZMIN, Math.min(ZMAX, currentZoom + delta));
  saveView(); fitZoom();
}

function setupView(): void {
  starmap = new StarMap($<HTMLCanvasElement>("map-canvas"), $("map-hud"), {
    toggleFull: () => { view.mapFull = !view.mapFull; saveView(); applyPanels(); return !!view.mapFull; },
    isFull: () => !!view.mapFull,
    readPosition: IS_TAURI ? () => invoke<ReadPosition>("position_read") : undefined,
    canRead: () => mode === "connected",
  });
  setupGrips(); buildToggles(); applyPanels(); setupIconTips();
  window.addEventListener("resize", scheduleFit);
  // La hauteur du contenu change (mission qui apparaît, vaisseau quitté…) : on réajuste.
  let last = "";
  window.setInterval(() => {
    if (contentKey() !== last) { fitZoom(); last = contentKey(); }
  }, 1500);
  window.addEventListener("wheel", (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault(); manualZoom(e.deltaY < 0 ? 0.05 : -0.05);
  }, { passive: false });
  window.addEventListener("keydown", (e) => {
    if (!e.ctrlKey) return;
    if (e.key === "+" || e.key === "=") { e.preventDefault(); manualZoom(0.05); }
    else if (e.key === "-") { e.preventDefault(); manualZoom(-0.05); }
    else if (e.key === "0") { e.preventDefault(); manualZoom(null); }
  });
  $("btn-zoom").addEventListener("click", () => manualZoom(null));
}

// ───────────────────────── Relais réseau local ─────────────────────────
// Deux côtés :
//  - sur le PC (app Windows) : la fenêtre « Partage » démarre le relais natif (Rust, module relay.rs) ;
//  - sur un téléphone ou une tablette : la page est servie par ce relais et lit /api/v1/frame avec le code ;
//  - sur un second PC : l'app trouve le relais sur le réseau (lan.rs) et le lit de la même façon, voir `remote`.
// Toute l'API passe par relayFetch(), qui ajoute le code d'accès : une future version cliquable
// y ajoutera simplement un appel du type relayFetch("/api/v1/action", { method: "POST", ... }),
// à condition que /api/v1/info annonce "actions": true. Aucune action n'existe aujourd'hui.

const RELAY_CODE_KEY = "cockpit.relaycode";
let relayCode = (() => { try { return localStorage.getItem(RELAY_CODE_KEY) ?? ""; } catch { return ""; } })();
let relayBusy = false;
let relayFailSince = 0;
/** Change à chaque démarrage : une réponse en retard d'une connexion précédente est ignorée. */
let relayRun = 0;

/** PC de jeu lu par cette app sur le réseau local. `id` vide = adresse tapée à la main. */
interface Peer { id: string; name: string; address: string; }
interface Remote extends Peer { code: string; active: boolean; }
const REMOTE_KEY = "cockpit.remote";
let remote: Remote | null = null;
/** Dernier PC utilisé, gardé pour ne pas redemander son code. */
let savedRemote: Remote | null = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(REMOTE_KEY) ?? "null");
    return v && typeof v.address === "string" && typeof v.code === "string"
      ? { id: String(v.id ?? ""), name: String(v.name ?? ""), address: v.address, code: v.code, active: !!v.active } : null;
  } catch { return null; }
})();
function saveRemote(r: Remote): void {
  savedRemote = r;
  try { localStorage.setItem(REMOTE_KEY, JSON.stringify(r)); } catch { /* rien */ }
}
/** Retour à la connexion directe au jeu : le PC reste connu, mais ne sera pas rouvert au lancement. */
function leaveRemote(): void {
  remote = null;
  if (savedRemote?.active) saveRemote({ ...savedRemote, active: false });
}

async function relayFetch(path: string, init: RequestInit = {}, code = relayCode): Promise<Response> {
  if (remote) { // la page de l'app ne peut pas lire une autre adresse : c'est le programme natif qui le fait
    const r = await invoke<{ status: number; body: string }>("lan_get", { address: remote.address, route: path.split("/").pop(), code });
    return new Response(r.body, { status: r.status });
  }
  const headers = new Headers(init.headers);
  headers.set("x-code", code);
  return fetch(path, { ...init, headers, cache: "no-store" });
}

/** Page ouverte depuis le relais ? null = non (développement ou démo), sinon le statut de /api/v1/info. */
async function probeRelay(): Promise<number | null> {
  try {
    const r = await relayFetch("/api/v1/info");
    return [200, 401, 429].includes(r.status) ? r.status : null;
  } catch { return null; }
}

function showCodeGate(on: boolean, error: Key | "" = ""): void {
  $("codegate").hidden = !on;
  say("code-error", error);
  if (on) { $<HTMLInputElement>("in-code").value = ""; window.setTimeout(() => $<HTMLInputElement>("in-code").focus(), 50); }
}

function startRelayClient(): void {
  mode = "relay"; lastFrameAt = 0; lastSeq = -1; relayFailSince = 0; relayRun++;
  showLogin(false); showCodeGate(false);
  setStatus("wait", "Relais · en attente des données");
}

function relayTick(): void {
  if (relayBusy) return;
  relayBusy = true;
  const run = relayRun;
  const late = () => mode !== "relay" || run !== relayRun;
  relayFetch("/api/v1/frame").then(async (r) => {
    if (late()) return;
    if (r.status === 401) { mode = "idle"; setStatus("off", "Code requis"); showCodeGate(true, "Le code a changé sur le PC."); return; }
    if (!r.ok) throw new Error(String(r.status));
    relayFailSince = 0;
    const f = (await r.json()) as TelemetryFrame | null;
    if (late()) return;
    if (acceptFrame(f)) { if (remote) setStatus("ok", "{0} · en direct", remote.name); else setStatus("ok", "Relais · en direct"); }
    else if (performance.now() - lastFrameAt > STALE_MS) {
      setStatus("stale", f ? "Aucune donnée récente (jeu en menu, ou app PC déconnectée)" : "Le PC n'est pas connecté au jeu");
    }
  }).catch(async () => {
    if (late()) return;
    if (!relayFailSince) relayFailSince = performance.now();
    if (performance.now() - relayFailSince < 2000) return;
    setStatus("wait", "PC injoignable, nouvel essai…");
    await followRemote();
  }).finally(() => { window.setTimeout(() => { relayBusy = false; }, relayFailSince ? 500 : 80); }); // ~10 trames/s sur le réseau
}

// Côté second PC : recherche et choix du PC de jeu

const findPeers = () => invoke<Peer[]>("lan_find").catch(() => [] as Peer[]);

/** Le PC de jeu ne répond plus : sa box lui a peut-être donné une autre adresse. */
async function followRemote(): Promise<void> {
  const r = remote;
  if (!r?.id) return;
  const now = (await findPeers()).find((p) => p.id === r.id);
  if (remote !== r || !now || now.address === r.address) return;
  remote = { ...r, address: now.address, name: now.name };
  if (savedRemote?.active) saveRemote(remote);
}

function showPeers(peers: Peer[]): void {
  $("lan-list").replaceChildren(...peers.map((p) => {
    const b = document.createElement("button"), where = document.createElement("small");
    b.type = "button"; b.className = "peer";
    b.textContent = t("PC de jeu trouvé : {0}", p.name);
    where.textContent = p.address;
    b.append(where);
    b.addEventListener("click", () => openRemote(p));
    return b;
  }));
}

/** Cherche tant que l'écran de connexion est affiché. */
async function searchPeers(): Promise<void> {
  let shownPeers = "", misses = 0;
  for (;;) {
    if (!$("login").hidden && !document.hidden) {
      const peers = await findPeers();
      misses = peers.length ? 0 : misses + 1;
      const key = lang() + JSON.stringify(peers);
      // Une recherche sans réponse peut être un paquet perdu : on n'efface la liste qu'à la deuxième.
      if (key !== shownPeers && (peers.length || misses > 1)) { shownPeers = key; showPeers(peers); }
    }
    await new Promise((r) => window.setTimeout(r, 2000));
  }
}

async function openRemote(p: Peer): Promise<void> {
  await disconnect();
  const known = savedRemote && (p.id ? savedRemote.id === p.id : savedRemote.address === p.address) ? savedRemote.code : "";
  remote = { ...p, code: known, active: true };
  relayCode = known;
  say("login-error", "");
  const st = await probeRelay();
  if (st === 200) { acceptRemote(); return; }
  if (st === null) { remote = null; say("login-error", "PC injoignable. L'app est-elle ouverte, avec le partage actif ?"); return; }
  showLogin(false); setStatus("off", "Code requis");
  showCodeGate(true, st === 429 ? "Trop d'essais. Attends une minute." : "");
}

/** Le code est bon : on le retient (si « Se souvenir » est coché) et on lit le PC de jeu. */
function acceptRemote(): void {
  if (!remote) return;
  remote.code = relayCode;
  if ($<HTMLInputElement>("in-remember").checked) saveRemote(remote);
  startRelayClient();
}

function setupRemote(): void {
  if (!IS_TAURI) return;
  $("lan").hidden = false;
  $("code-back").hidden = false;
  $("lan-manual").addEventListener("click", () => { $("lan-form").hidden = false; $("lan-addr").focus(); });
  const open = () => {
    let address = $<HTMLInputElement>("lan-addr").value.trim().replace(/^http:\/\//i, "").replace(/\/.*$/, "");
    if (!address.includes(":")) address += ":8420";
    if (!/^\d{1,3}(\.\d{1,3}){3}:\d{1,5}$/.test(address)) { say("login-error", "Adresse attendue : celle affichée dans Partage, par exemple 192.168.1.20:8420."); return; }
    openRemote({ id: "", name: address, address });
  };
  $("lan-open").addEventListener("click", open);
  $("lan-addr").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); open(); } });
  $("code-back").addEventListener("click", () => { showCodeGate(false); leaveRemote(); showLogin(true); });
  searchPeers();
}

// Côté PC : réglages du partage
const SHARE_KEY = "cockpit.share";
/** `asked` : le joueur a déjà choisi, l'app ne propose plus le partage. */
interface ShareCfg { enabled: boolean; port: number; code: string; id: string; asked: boolean; }
interface RelayInfo { running: boolean; port: number; code: string; urls: string[]; name: string; discoverable: boolean; }
/** Identifiant aléatoire de cette app, annoncé aux autres PC : il leur permet de la retrouver si son adresse change. */
const newShareId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
let share: ShareCfg = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(SHARE_KEY) ?? "{}");
    return { enabled: !!v.enabled, port: Number(v.port) || 8420, code: typeof v.code === "string" ? v.code : "", id: /^[0-9a-f]{16}$/.test(v.id) ? v.id : newShareId(),
      asked: !!v.asked || !!v.enabled || !!v.code }; // un code existe dès que le partage a servi une fois, même avant cette version
  } catch { return { enabled: false, port: 8420, code: "", id: newShareId(), asked: false }; }
})();
function saveShare(): void { try { localStorage.setItem(SHARE_KEY, JSON.stringify(share)); } catch { /* rien */ } }

function showShareInfo(info: RelayInfo | null, error = ""): void {
  sayRaw("sh-error", error);
  $<HTMLInputElement>("sh-on").checked = !!info?.running;
  $<HTMLInputElement>("sh-port").value = String(share.port);
  $<HTMLInputElement>("sh-code").value = share.code || "——————";
  $("btn-share").dataset.s = info?.running ? "on" : "off";
  say("btn-share", info?.running ? "Partagé" : "Partage");
  $("sh-live").hidden = !info?.running;
  if (info?.running) {
    if (info.discoverable) say("sh-lan", "Sur un autre PC : ouvre l'app, ce PC apparaît dans l'écran de connexion sous le nom « {0} ».", info.name);
    else say("sh-lan", "Sur un autre PC, il faudra taper l'adresse ci-dessus : un autre programme occupe le port de recherche (UDP 8420).");
    const urls = info.urls.length ? info.urls : [t("http://<adresse-du-PC>:{0}", info.port)];
    const pick = (url: string) => {
      $("sh-urls").innerHTML = urls.map((u) => `<button type="button" class="url" data-s="${u === url ? "on" : ""}" data-url="${escapeHtml(u)}">${escapeHtml(u)}</button>`).join("");
      const qr = qrcode(0, "M");
      qr.addData(`${url}/?code=${info.code}`);
      qr.make();
      $("sh-qr").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    };
    if (info.urls.length) {
      pick(info.urls[0]);
      $("sh-urls").onclick = (e) => { const u = (e.target as HTMLElement).dataset.url; if (u) pick(u); };
    } else $("sh-qr").innerHTML = "";
  }
}

async function shareApply(): Promise<void> {
  if (!IS_TAURI) return;
  if (!share.enabled) { saveShare(); await invoke("share_stop").catch(() => {}); showShareInfo(null); return; }
  if (!share.code) share.code = await invoke<string>("share_new_code");
  saveShare();
  try { showShareInfo(await invoke<RelayInfo>("share_start", { port: share.port, code: share.code, id: share.id })); }
  catch (e) { share.enabled = false; saveShare(); showShareInfo(null, String(e)); }
}

/** Proposé une seule fois, à la première connexion directe au jeu : un second PC n'a rien à partager. */
function askShare(): void { if (!share.asked) $("ask-share").hidden = false; }

function setupShare(): void {
  if (!IS_TAURI) return;
  const answer = async (yes: boolean) => {
    $("ask-share").hidden = true;
    share.asked = true; share.enabled = yes;
    await shareApply();
    if (yes && !share.enabled) $("share").hidden = false; // échec : la fenêtre de partage dit pourquoi
  };
  $("ask-yes").addEventListener("click", () => { void answer(true); });
  $("ask-no").addEventListener("click", () => { void answer(false); });
  $("btn-share").hidden = false;
  $("btn-share").addEventListener("click", async () => {
    $("share").hidden = false;
    showShareInfo(await invoke<RelayInfo>("share_status").catch(() => null));
  });
  $("sh-close").addEventListener("click", () => { $("share").hidden = true; });
  $("sh-on").addEventListener("change", () => { share.asked = true; share.enabled = $<HTMLInputElement>("sh-on").checked; shareApply(); });
  $("sh-port").addEventListener("change", () => {
    const p = Number($<HTMLInputElement>("sh-port").value);
    if (!Number.isInteger(p) || p < 1024 || p > 65535) { say("sh-error", "Port entre 1024 et 65535."); return; }
    share.port = p; saveShare(); if (share.enabled) shareApply();
  });
  $("sh-new").addEventListener("click", async () => {
    share.code = await invoke<string>("share_new_code"); saveShare();
    if (share.enabled) shareApply(); else showShareInfo(null);
  });
  if (share.enabled) shareApply(); else showShareInfo(null);
}

// ───────────────────────── Configuration du jeu (user.cfg) ─────────────────────────

const GAMEDIR_KEY = "cockpit.gamedir";
const K_ENABLED = "server.game.telemetry.enabled";
const K_PASS = "server.game.telemetry.passphrase";
const K_DEBUG = "server.game.telemetry.debug.displayinfo";
const K_ACTIONS = "server.game.telemetry.trigger.actions.enabled";
interface CfgState { dir: string; cfg_path: string; looks_like_game: boolean; cfg_exists: boolean; values: Record<string, string>; }
interface CfgChange { key: string; value: string | null; }
let gameState: CfgState | null = null;

function gameDirSaved(): string { try { return localStorage.getItem(GAMEDIR_KEY) ?? ""; } catch { return ""; } }
function gameDirSave(d: string): void { try { localStorage.setItem(GAMEDIR_KEY, d); } catch { /* rien */ } }

function fillDirSelect(dirs: string[], selected: string): void {
  const sel = $<HTMLSelectElement>("g-dir");
  const all = Array.from(new Set([selected, ...dirs].filter(Boolean)));
  sel.innerHTML = all.length
    ? all.map((d) => `<option value="${escapeHtml(d)}"${d === selected ? " selected" : ""}>${escapeHtml(d)}</option>`).join("")
    : `<option value="">${t("Aucun dossier trouvé : clique sur « Parcourir… »")}</option>`;
}

async function showGameState(dir: string): Promise<void> {
  say("g-error", ""); say("g-ok", "");
  if (!dir) { gameState = null; $("g-state").innerHTML = ""; return; }
  const st = await invoke<CfgState>("game_cfg_read", { dir });
  gameState = st;
  const v = st.values;
  const yes = (k: string) => v[k] === "1";
  $("g-state").innerHTML = [
    st.looks_like_game ? `<span class="good">${t("✓ Dossier du jeu reconnu (Data.p4k présent)")}</span>`
      : `<span class="warn">${t("⚠ Pas de Data.p4k ici : choisis le dossier LIVE (ou PTU), pas le dossier parent.")}</span>`,
    `${t("Fichier :")} <b>${escapeHtml(st.cfg_path)}</b> ${st.cfg_exists ? "" : t("(sera créé)")}`,
    `${t("Télémétrie :")} <b>${t(yes(K_ENABLED) ? "activée" : "non activée")}</b> · ${t("Phrase de passe :")} <b>${t(v[K_PASS] ? "définie dans user.cfg" : "non définie (le jeu en génère une)")}</b> · ${t("FPS/ping :")} <b>${t(yes(K_DEBUG) ? "oui" : "non")}</b>`,
  ].join("<br>");
  $<HTMLInputElement>("g-debug").checked = yes(K_DEBUG);
  $<HTMLInputElement>("g-actions").checked = yes(K_ACTIONS);
}

async function openGameDialog(): Promise<void> {
  $("game").hidden = false;
  const saved = gameDirSaved();
  fillDirSelect([], saved);
  if (saved) await showGameState(saved);
  const found = await invoke<string[]>("game_detect").catch(() => []);
  const pick = saved || found[0] || "";
  fillDirSelect(found, pick);
  if (pick && pick !== saved) await showGameState(pick);
}

/** Adresse et choix « Se souvenir » en vigueur : ceux du formulaire s'il est affiché, même pas encore validé. */
function currentChoice(): Pick<Settings, "address" | "remember"> {
  if ($("login").hidden) return settings;
  return { address: $<HTMLInputElement>("in-addr").value.trim() || settings.address, remember: $<HTMLInputElement>("in-remember").checked };
}
const isThisPc = (address: string) => /^(https?:\/\/)?(127(\.\d{1,3}){3}|localhost|\[::1\])(:\d+)?\/?$/i.test(address);

async function applyGameCfg(): Promise<void> {
  say("g-error", ""); say("g-ok", "");
  const dir = $<HTMLSelectElement>("g-dir").value;
  if (!dir) { say("g-error", "Choisis d'abord le dossier du jeu."); return; }
  const changes: CfgChange[] = [
    { key: K_ENABLED, value: $<HTMLInputElement>("g-enabled").checked ? "1" : "0" },
    { key: K_DEBUG, value: $<HTMLInputElement>("g-debug").checked ? "1" : null },
    { key: K_ACTIONS, value: $<HTMLInputElement>("g-actions").checked ? "1" : null },
  ];
  let pass: string | null = null;
  if ($<HTMLInputElement>("g-pass").checked) {
    // On garde la phrase déjà présente dans user.cfg (d'autres outils, comme StarDeck, peuvent l'utiliser).
    const existing = gameState?.dir === dir ? gameState.values[K_PASS] : undefined;
    pass = existing && /^[\x21-\x7e]([\x20-\x7e]{0,126}[\x21-\x7e])?$/.test(existing) ? existing : await invoke<string>("game_new_passphrase");
    changes.push({ key: K_PASS, value: pass });
  }
  try {
    gameState = await invoke<CfgState>("game_cfg_write", { dir, changes });
    gameDirSave(dir);
    await showGameState(dir);
    if (!pass) { say("g-ok", "Appliqué. Le jeu lit user.cfg au démarrage : lance-le (ou relance-le s'il tourne déjà)."); return; }
    const { address, remember } = currentChoice();
    // La phrase vient du jeu de ce PC : elle ne part pas d'elle-même vers un autre.
    if (!isThisPc(address)) { say("g-ok", "Appliqué. Le jeu lit user.cfg au démarrage : lance-le (ou relance-le s'il tourne déjà). L'app est réglée sur une autre adresse ({0}) : la phrase ne lui a pas été envoyée. Si le jeu tourne sur ce PC, mets 127.0.0.1:2942 comme adresse de connexion, puis reviens cliquer sur Appliquer.", address); return; }
    settings = { address, passphrase: pass, remember };
    saveSettings(settings);
    say("g-ok", remember ? "Appliqué. Le jeu lit user.cfg au démarrage : lance-le (ou relance-le s'il tourne déjà). L'app connaît la phrase de passe et se connectera toute seule."
      : "Appliqué. Le jeu lit user.cfg au démarrage : lance-le (ou relance-le s'il tourne déjà). L'app se connecte avec cette phrase, mais ne la garde pas (« Se souvenir » est décoché) : au prochain lancement de l'app, reviens ici et clique sur Appliquer.");
    if (mode === "idle" || !$("login").hidden) { showLogin(false); connect(); }
  } catch (e) {
    sayRaw("g-error", String(e));
  }
}

function setupGame(): void {
  if (!IS_TAURI) return;
  $("opt-game").hidden = false;
  $("btn-autocfg").hidden = false;
  $("btn-game").addEventListener("click", () => { $("opt").hidden = true; openGameDialog(); });
  $("btn-autocfg").addEventListener("click", () => { openGameDialog(); });
  $("g-close").addEventListener("click", () => { $("game").hidden = true; });
  $("g-dir").addEventListener("change", () => showGameState($<HTMLSelectElement>("g-dir").value));
  $("g-apply").addEventListener("click", applyGameCfg);
  $("g-browse").addEventListener("click", async () => {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const picked = await open({ directory: true, multiple: false, title: t("Dossier du jeu (LIVE, PTU…)") }).catch(() => null);
    if (typeof picked === "string" && picked) {
      fillDirSelect(Array.from($<HTMLSelectElement>("g-dir").options).map((o) => o.value), picked);
      await showGameState(picked);
    }
  });
}

// ───────────────────────── Mise à jour automatique ─────────────────────────

const MAJ_OFF_KEY = "cockpit.maj.off";
/** Version installée par la dernière mise à jour, jusqu'à ce que l'app ait bien redémarré dessus. */
const MAJ_DONE_KEY = "cockpit.maj.installee";
const MAJ_PAGE = "https://github.com/akulafr/cockpit-telemetrie/releases";
/** Au-delà, l'app est peut-être déjà en cours d'usage : on propose le redémarrage au lieu de l'imposer. */
const MAJ_AUTO_RESTART_MS = 20_000;
let touched = false;
for (const ev of ["pointerdown", "keydown", "wheel"]) window.addEventListener(ev, () => { touched = true; }, { once: true, capture: true });

function showUpdate(canRestart: boolean, msg: Key, ...args: string[]): void {
  $("maj").hidden = false;
  say("maj-text", msg, ...args);
  $("maj-restart").hidden = !canRestart;
}

async function autoUpdate(): Promise<void> {
  if (!IS_TAURI) return;
  const { getVersion } = await import("@tauri-apps/api/app");
  const current = await getVersion();
  say("app-version", "· version {0}", current);
  $("maj-close").addEventListener("click", () => { $("maj").hidden = true; });
  $("maj-restart").addEventListener("click", () => { invoke("maj_restart").catch(() => {}); });
  const opt = $<HTMLInputElement>("in-maj");
  $("maj-opt").hidden = false;
  opt.checked = localStorage.getItem(MAJ_OFF_KEY) !== "1";
  opt.addEventListener("change", () => {
    if (opt.checked) localStorage.removeItem(MAJ_OFF_KEY); else localStorage.setItem(MAJ_OFF_KEY, "1");
  });

  const done = localStorage.getItem(MAJ_DONE_KEY);
  if (done === current) {
    localStorage.removeItem(MAJ_DONE_KEY);
    showUpdate(false, "App mise à jour : version {0}.", current);
    window.setTimeout(() => { $("maj").hidden = true; }, 8000);
  }
  if (!opt.checked) return;

  // Hors ligne ou GitHub muet : l'app continue sans rien dire, elle réessaiera au prochain lancement.
  const version = await invoke<string | null>("maj_check").catch(() => null);
  if (!version) return;
  if (version === done) { // déjà installée, mais l'app tourne encore dans l'ancienne version : ne pas boucler
    showUpdate(false, "La version {0} ne s'est pas installée correctement. Télécharge-la ici : {1}", version, MAJ_PAGE);
    return;
  }
  showUpdate(false, "Mise à jour {0} : téléchargement…", version);
  try { await invoke("maj_install"); }
  catch (e) {
    showUpdate(false, "Mise à jour {0} impossible : {1}. Tu peux la télécharger ici : {2}", version, String(e), MAJ_PAGE);
    return;
  }
  localStorage.setItem(MAJ_DONE_KEY, version);
  if (!touched && performance.now() < MAJ_AUTO_RESTART_MS) await invoke("maj_restart");
  else showUpdate(true, "Version {0} installée. Elle sera active au prochain lancement.", version);
}

// ───────────────────────── Connexion et boucle ─────────────────────────

const demoScene = new URLSearchParams(location.search).get("demo") ?? ""; // ?demo=combat, coque, pied…
type Mode = "idle" | "connecting" | "connected" | "waiting" | "demo" | "relay";
let mode: Mode = "idle";
let lastFrameAt = 0;
let lastSeq = -1;
let retryTimer: number | undefined;
let settings = loadSettings();

function setStatus(kind: "off" | "wait" | "ok" | "stale" | "demo", label: Key, ...args: string[]): void {
  if ($("st-text").textContent === t(label, ...args) && document.body.dataset.conn === kind) return;
  $("st-dot").className = `dot ${kind}`;
  say("st-text", label, ...args);
  document.body.dataset.conn = kind;
}

function showLogin(on: boolean, error: Key | "" = ""): void {
  $("login").hidden = !on;
  say("login-error", error);
  if (on) {
    $<HTMLInputElement>("in-addr").value = settings.address;
    $<HTMLInputElement>("in-pass").value = settings.passphrase;
    $<HTMLInputElement>("in-remember").checked = settings.remember;
    window.setTimeout(() => $<HTMLInputElement>("in-pass").focus(), 50);
  }
}

async function connect(): Promise<void> {
  if (!IS_TAURI) { startDemo(); return; }
  window.clearTimeout(retryTimer);
  leaveRemote();
  mode = "connecting";
  setStatus("wait", "Connexion à {0}…", settings.address);
  try {
    await invoke("connect", { address: settings.address, passphrase: settings.passphrase });
    // L'événement telemetry-connected confirme la connexion.
  } catch (e) {
    const msg = String(e);
    // Phrase vide ou mal formée (parse_passphrase, grpc.rs) : inutile de réessayer.
    if (/phrase de passe|^(Enter|Check) the passphrase/.test(msg)) { mode = "idle"; setStatus("off", "Déconnecté"); showLogin(true); sayRaw("login-error", msg); return; }
    scheduleRetry("Jeu introuvable, nouvel essai…");
  }
}

function scheduleRetry(label: Key): void {
  mode = "waiting";
  setStatus("wait", label);
  window.clearTimeout(retryTimer);
  retryTimer = window.setTimeout(() => { if (mode === "waiting") connect(); }, 3000);
}

async function disconnect(): Promise<void> {
  window.clearTimeout(retryTimer);
  if (IS_TAURI) await invoke("disconnect").catch(() => {});
  mode = "idle";
  setStatus("off", "Déconnecté");
}

function startDemo(): void {
  window.clearTimeout(retryTimer);
  if (IS_TAURI) invoke("disconnect").catch(() => {});
  mode = "demo";
  showLogin(false);
  setStatus("demo", "Mode démo (données fictives)");
}

const STALE_MS = 5000;
/** Affiche la trame si elle est nouvelle. Le pont natif renvoie toujours la dernière trame reçue, même ancienne. */
function acceptFrame(f: TelemetryFrame | null): boolean {
  if (!f || !f.vehicle || !f.actor || f.header.sequence === lastSeq) return false;
  lastSeq = f.header.sequence; lastFrameAt = performance.now();
  render(f);
  if (mode === "connected") commandesFrame(f);
  return true;
}

let lastRender = 0, reading = false;
function loop(now: number): void {
  requestAnimationFrame(loop);
  if (now - lastRender >= 45) step(now); // ~20 images/s, comme le flux du jeu
}
/** Fenêtre réduite ou cachée : plus aucune image, donc plus de loop. Le programme natif bat la seconde pour que le journal continue. */
function backgroundTick(): void { if (performance.now() - lastRender > 1000) step(performance.now()); }
function step(now: number): void {
  lastRender = now;
  if (mode === "demo") { render(demoFrame(now / 1000, demoScene)); return; }
  if (mode === "relay") { relayTick(); return; }
  // Une lecture à la fois : une réponse en retard ne doit pas remplacer une trame plus récente.
  if (mode !== "connected" || reading) return;
  reading = true;
  invoke<TelemetryFrame | null>("get_latest_frame").then((f) => {
    const fresh = acceptFrame(f);
    if (fresh) setStatus("ok", "Connecté · {0}", settings.address);
    else if (performance.now() - lastFrameAt > STALE_MS) {
      setStatus("stale", lastFrameAt ? "Aucune donnée récente (menu ou chargement ?)" : "Connecté · en attente des données du jeu");
    }
  }).catch(() => {}).finally(() => { reading = false; });
}

/** Boutons de langue : ils proposent l'autre langue, écrite dans cette langue. */
function labelLangButtons(): void {
  const other = lang() === "fr" ? ["English", "Switch to English", "en"] : ["Français", "Passer en français", "fr"];
  for (const b of document.querySelectorAll<HTMLElement>("[data-lang-switch]")) {
    b.textContent = other[0];
    b.title = other[1]; b.lang = other[2];
  }
}
/** Messages d'erreur et titre de la fenêtre, écrits par le programme natif. */
function nativeLang(): void { if (IS_TAURI) invoke("set_lang", { lang: lang() }).catch(() => {}); }

/** Après un changement de thème : les canvas ne suivent pas les variables CSS d'eux-mêmes. */
function repaint(): void { starmap?.relabel(); if (shown) render(shown); }

/** Change la langue sans recharger la page : la connexion au jeu et le partage continuent. */
function switchLang(): void {
  setLang(lang() === "fr" ? "en" : "fr");
  setFormats(); translatePage(); labelLangButtons(); nativeLang();
  shieldLayout = -1;
  buildPanels(); buildToggles(); nameGrips(); drawOptions(); drawCommandes(); starmap?.relabel();
  if (shown) render(shown);
  applyPanels();
}

async function main(): Promise<void> {
  loadTheme();
  collectPage(); translatePage(); labelLangButtons();
  for (const b of document.querySelectorAll("[data-lang-switch]")) b.addEventListener("click", switchLang);
  buildPanels();
  setupView(); setupJournal(); setupServeur();
  setupOptions(switchLang, repaint, () => (IS_TAURI ? () => { invoke("open_repo").catch(() => {}); } : null));
  await loadTauri();
  setupCommandes(IS_TAURI ? invoke : null, () => (mode === "connected" ? "game" : mode === "relay" || mode === "demo" ? mode : "none"));
  nativeLang();

  await listen("tick", backgroundTick);
  await listen<string>("telemetry-connected", () => {
    mode = "connected"; lastFrameAt = 0; lastSeq = -1; commandesStop(); starmap?.clearReading();
    setStatus("ok", "Connecté · {0}", settings.address);
    askShare();
  });
  await listen<{ reason: string; message: string | null }>("telemetry-disconnected", (e) => {
    commandesStop();
    if (mode === "demo" || mode === "idle") return;
    if (e.payload.reason === "unauthenticated") {
      mode = "idle"; setStatus("off", "Phrase de passe refusée");
      showLogin(true, "Le jeu a refusé la phrase de passe. Recopie-la depuis les options du jeu (elle change si tu la régénères).");
      return;
    }
    scheduleRetry("Connexion perdue, nouvel essai…");
  });

  $("login-form").addEventListener("submit", (ev) => {
    ev.preventDefault();
    settings = {
      address: $<HTMLInputElement>("in-addr").value.trim() || "127.0.0.1:2942",
      passphrase: $<HTMLInputElement>("in-pass").value.trim(),
      remember: $<HTMLInputElement>("in-remember").checked,
    };
    if (!settings.passphrase) { say("login-error", "Entre la phrase de passe."); return; }
    saveSettings(settings);
    showLogin(false);
    connect();
  });
  $("btn-demo").addEventListener("click", startDemo);
  $("btn-show").addEventListener("click", () => {
    const i = $<HTMLInputElement>("in-pass");
    i.type = i.type === "password" ? "text" : "password";
    say("btn-show", i.type === "password" ? "Voir" : "Cacher");
  });
  $("btn-settings").addEventListener("click", async () => {
    if (!IS_TAURI && (mode === "relay" || !$("codegate").hidden)) { mode = "idle"; showCodeGate(true); return; }
    await disconnect(); showLogin(true);
  });
  $("code-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const code = $<HTMLInputElement>("in-code").value.replace(/\D/g, "");
    if (code.length !== 6) { say("code-error", "Le code fait 6 chiffres."); return; }
    const r = await relayFetch("/api/v1/info", {}, code).catch(() => null);
    if (!r) { say("code-error", "PC injoignable. L'app est-elle ouverte, avec le partage actif ?"); return; }
    if (r.status === 429) { say("code-error", "Trop d'essais. Attends une minute."); return; }
    if (r.status !== 200) { say("code-error", "Code incorrect."); return; }
    relayCode = code;
    if (remote) { acceptRemote(); return; }
    try { localStorage.setItem(RELAY_CODE_KEY, code); } catch { /* rien */ }
    startRelayClient();
  });
  setupShare();
  setupRemote();
  setupGame();
  autoUpdate().catch(() => {});
  $("btn-lic").addEventListener("click", async () => {
    $("lic").hidden = false;
    $("lic-text").textContent = await fetch("./licences.txt").then((r) => r.text()).catch(() => t("Texte introuvable."));
  });
  $("lic-close").addEventListener("click", () => { $("lic").hidden = true; });

  // Adresse passée en ligne de commande (--endpoint, --host, --port ou --connect) : elle prime.
  let auto: string | null = null;
  if (IS_TAURI) {
    auto = await invoke<string | null>("get_autoconnect").catch(() => null);
    if (auto) settings.address = auto;
  }
  const params = new URLSearchParams(location.search);
  if (!IS_TAURI && !params.has("demo")) {
    // Page ouverte depuis le relais (téléphone, tablette) ? Le QR code transmet le code dans l'adresse.
    const fromQr = params.get("code");
    if (fromQr && /^\d{6}$/.test(fromQr)) {
      relayCode = fromQr;
      try { localStorage.setItem(RELAY_CODE_KEY, fromQr); } catch { /* rien */ }
      history.replaceState(null, "", location.pathname); // on retire le code de l'adresse affichée
    }
    const st = await probeRelay();
    if (st !== null) {
      say("btn-settings", "Code");
      if (st === 200) startRelayClient();
      else { showLogin(false); setStatus("off", "Code requis"); showCodeGate(true); }
      requestAnimationFrame(loop);
      return;
    }
  }
  if (params.has("demo") || !IS_TAURI) startDemo();
  else if (savedRemote?.active && !auto) { remote = savedRemote; relayCode = remote.code; startRelayClient(); }
  else if (settings.passphrase && settings.remember) { showLogin(false); connect(); }
  else showLogin(true);

  requestAnimationFrame(loop);
}

main();
