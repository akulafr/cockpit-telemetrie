// Ajouts « alertes » (bandeau en bas de l'écran) et « sons ». L'app ne fait que surveiller les valeurs déjà reçues.
// Chaque appareil garde ses propres réglages : le téléphone peut sonner pendant que le PC reste muet.

import { $, duration, escapeHtml, store, stored } from "./dom";
import { has } from "./ajouts";
import { icon, type Icon } from "./icons";
import { percent, t, type Key } from "./i18n";
import { problemes, seuils } from "./seuils";
import type { TelemetryFrame } from "./types";

type Grave = "info" | "warn" | "crit";
interface Alerte { id: string; grave: Grave; msg: string; }

/** Alertes réglables une par une. */
const LISTE: [string, Icon, Key][] = [
  ["missile", "missile", "Missile en approche"], ["shield", "shield", "Boucliers bas"], ["hull", "hit", "Coque endommagée"],
  ["stall", "gravity", "Risque de décrochage"], ["fuel", "cruise", "Carburant bas"], ["life", "life", "Santé ou oxygène bas"],
  ["temp", "cooler", "Température ou radiations"], ["food", "food", "Faim ou soif"], ["contract", "clock", "Fin de mission proche"],
  ["crime", "star", "CrimeStat en hausse"], ["arrival", "quantum", "Arrivée du saut quantique"],
];
const KEY = "cockpit.alertes";
interface Reglages { sound: boolean; volume: number; noShow: string[]; noSound: string[]; }
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
const reg: Reglages = (() => {
  const v = stored(KEY);
  return { sound: v.sound === true, volume: typeof v.volume === "number" ? Math.max(0, Math.min(1, v.volume)) : 0.5, noShow: list(v.noShow), noSound: list(v.noSound) };
})();

// ───────────────────────── Détection ─────────────────────────

const CRIME_MS = 15_000, LEAVE_MS = 3000;
let crime: number | null = null, crimeUntil = 0, hungry = false, hungryUntil = 0;

function detect(f: TelemetryFrame, now: number): Alerte[] {
  const out: Alerte[] = [], v = f.vehicle.state, F = f.fields;
  const add = (id: string, grave: Grave, msg: string) => { out.push({ id, grave, msg }); };
  const low = (id: string, field: string, label: Key, crit = false) => {
    const r = F[field];
    if (r?.level === "critical" || r?.level === "danger") add(id, crit || r.level === "critical" ? "crit" : "warn", `${t(label)} ${r.unit === "%" ? percent(r.bare) : r.text}`);
  };
  if (f.game.state !== "in_game") return out;

  const misl = v.annunciators?.misl ?? "";
  if (/^(minor|major)/.test(misl)) add("missile", "crit", t("Missile en approche"));
  const p = problemes(f), sh = v.shields, pc = (x: number) => percent(String(Math.round(x * 100)));
  if (p.shield && sh) {
    const side = sh.faces.length >= 2 ? p.faces.indexOf(true) : -1;
    if (sh.level * 100 < seuils.shield) add("shield", sh.level < 0.1 ? "crit" : "warn", `${t("Boucliers")} ${pc(sh.level)}`);
    else if (side >= 0) add("shield", "warn", t((["Bouclier avant tombé", "Bouclier arrière tombé", "Bouclier gauche tombé", "Bouclier droit tombé"] as const)[side] ?? "Boucliers bas"));
  }
  if (p.hull) add("hull", "crit", `${t("Coque")} ${pc(v.health!)}`);
  if (f.force_feedback.stick_shaker > 0.1) add("stall", "crit", t("Risque de décrochage"));
  const ins = v.flight?.instruments;
  if (ins && p.h2) add("fuel", ins.hydrogen_fuel < 0.1 ? "crit" : "warn", `${t("Hydrogène")} ${pc(ins.hydrogen_fuel)}`);
  if (ins && p.qf) add("fuel", "warn", `${t("Carburant quantique")} ${pc(ins.quantum_fuel!)}`);

  const q = v.quantum_travel;
  if (q?.state === "traveling" && q.eta_seconds != null && q.eta_seconds <= 10) add("arrival", "info", t("Arrivée dans {0} s", Math.ceil(q.eta_seconds)));

  if (f.has_actor) {
    low("life", "health", "Santé", true); low("life", "oxygen", "Oxygène", true);
    low("temp", "body_temp", "Temp. corporelle"); low("temp", "ambient_radiation", "Radiations");
    // Avoir faim dure longtemps : le bandeau ne reste que quelques secondes, le cadre rouge prend le relais.
    const food = p.hunger || p.thirst, vt = f.actor.vitals;
    if (food && !hungry) hungryUntil = now + CRIME_MS;
    hungry = food;
    if (food && now < hungryUntil) add("food", "warn", [p.hunger ? `${t("Faim")} ${pc(vt.hunger.current / vt.hunger.max)}` : "", p.thirst ? `${t("Soif")} ${pc(vt.thirst.current / vt.thirst.max)}` : ""].filter(Boolean).join(" · "));
    const end = f.actor.state.tracked_contract?.details?.ends_at_unix_ms;
    const left = end == null ? Infinity : (end - Date.now()) / 1000;
    if (left > 0 && left <= 600) add("contract", left <= 120 ? "crit" : "warn", t("Mission : encore {0}", duration(left)));
    const cs = f.actor.state.crime_stat;
    if (crime != null && cs > crime) crimeUntil = now + CRIME_MS;
    if (cs < (crime ?? 0)) crimeUntil = 0;
    crime = cs;
    if (now < crimeUntil) add("crime", "warn", `CrimeStat ${cs}`);
  }
  const rank = { crit: 0, warn: 1, info: 2 };
  return out.sort((a, b) => rank[a.grave] - rank[b.grave]);
}

// ───────────────────────── Sons (synthétisés, aucun fichier du jeu) ─────────────────────────

let audio: AudioContext | null = null;
/** Les navigateurs n'autorisent le son qu'après un geste : à appeler depuis un clic. */
function wake(): void { try { audio ??= new AudioContext(); if (audio.state === "suspended") audio.resume().catch(() => {}); } catch { /* pas de son sur cet appareil */ } }
function tone(freq: number, at: number, len: number): void {
  if (!audio) return;
  const o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime + at;
  o.type = "triangle"; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(reg.volume * 0.6, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
  o.connect(g).connect(audio.destination); o.start(t0); o.stop(t0 + len + 0.02);
}
function play(kind: Grave | "missile"): void {
  if (!audio || audio.state !== "running") return;
  if (kind === "missile") for (let i = 0; i < 4; i++) tone(1320, i * 0.11, 0.08);
  else if (kind === "crit") { tone(880, 0, 0.18); tone(620, 0.2, 0.18); tone(880, 0.4, 0.18); }
  else if (kind === "warn") { tone(660, 0, 0.16); tone(520, 0.18, 0.22); }
  else { tone(520, 0, 0.12); tone(780, 0.13, 0.25); }
}

// ───────────────────────── À chaque trame ─────────────────────────

const seen = new Map<string, { last: number; grave: Grave }>(); // alertes en cours : elles ne sonnent qu'à leur début
let missileAt = 0, shownKey = "";

export function updateAlertes(f: TelemetryFrame): void {
  const now = performance.now(), all = detect(f, now);
  if (has("sons")) {
    let loud: Grave | null = null;
    for (const a of all) {
      const was = seen.get(a.id);
      if ((!was || (was.grave !== "crit" && a.grave === "crit")) && a.id !== "missile" && !reg.noSound.includes(a.id)) loud ??= a.grave;
      seen.set(a.id, { last: now, grave: was?.grave === "crit" ? "crit" : a.grave });
    }
    for (const [id, s] of seen) if (now - s.last > LEAVE_MS) seen.delete(id); // évite de resonner quand la valeur oscille
    if (reg.sound) {
      if (all.some((a) => a.id === "missile") && !reg.noSound.includes("missile")) { if (now - missileAt > 1200) { missileAt = now; play("missile"); } }
      else if (loud) play(loud);
    }
  }
  if (!has("alertes")) return;
  const vis = all.filter((a) => !reg.noShow.includes(a.id)), top = vis.slice(0, 3);
  const html = top.map((a) => `<div data-g="${a.grave}">${icon(LISTE.find((l) => l[0] === a.id)![1])}<span>${escapeHtml(a.msg)}</span></div>`).join("")
    + (vis.length > 3 ? `<div data-g="more">+ ${vis.length - 3}</div>` : "");
  if (html === shownKey) return;
  shownKey = html;
  $("alertes").innerHTML = html;
  document.body.classList.toggle("danger", vis.some((a) => a.id === "missile"));
}
/** Plus de données (déconnexion) : rien ne doit rester affiché. */
export function clearAlertes(): void { $("alertes").innerHTML = ""; shownKey = ""; crime = null; document.body.classList.remove("danger"); }

// ───────────────────────── Réglages, dans la fenêtre Options ─────────────────────────

/** Remplit la partie « Alertes » de la fenêtre ; à refaire quand la langue change. */
export function drawAlertes(): void {
  shownKey = "-";
  if (!has("alertes") && !has("sons")) return;
  const box = (off: string[], id: string, k: string) => `<input type="checkbox" data-id="${id}" data-c="${k}" aria-label="${t(k === "show" ? "Afficher" : "Son")}"${off.includes(id) ? "" : " checked"} />`;
  $("al-list").innerHTML = `<tr><th></th>${has("alertes") ? `<th>${t("Afficher")}</th>` : ""}${has("sons") ? `<th>${t("Son")}</th>` : ""}</tr>` + LISTE.map(([id, i, l]) =>
    `<tr><td>${icon(i)} ${t(l)}</td>${has("alertes") ? `<td>${box(reg.noShow, id, "show")}</td>` : ""}${has("sons") ? `<td>${box(reg.noSound, id, "sound")}</td>` : ""}</tr>`).join("");
  $<HTMLInputElement>("al-on").checked = reg.sound;
  $<HTMLInputElement>("al-vol").value = String(Math.round(reg.volume * 100));
}
export function setupAlertes(): void {
  $("al").hidden = !has("alertes") && !has("sons");
  $("al-sound").hidden = !has("sons");
  $("al-list").addEventListener("change", (e) => {
    const i = e.target as HTMLInputElement, k = i.dataset.c === "show" ? "noShow" : "noSound", id = i.dataset.id!;
    reg[k] = i.checked ? reg[k].filter((x) => x !== id) : [...reg[k], id];
    store(KEY, reg);
  });
  $("al-on").addEventListener("change", () => { reg.sound = $<HTMLInputElement>("al-on").checked; store(KEY, reg); wake(); });
  $("al-vol").addEventListener("change", () => { reg.volume = Number($<HTMLInputElement>("al-vol").value) / 100; store(KEY, reg); });
  $("al-test").addEventListener("click", () => { wake(); audio?.resume().then(() => play("crit")).catch(() => {}); });
  if (has("sons") && reg.sound) window.addEventListener("pointerdown", wake, { once: true });
}
