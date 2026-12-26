// Carte des systèmes (Stanton, Pyro, Nyx) : vue de dessus, position du joueur, trajectoire quantique.
//
// Données : positions extraites des fichiers du jeu par la communauté (projet scunpacked-data du
// Star Citizen Wiki). Elles ne sont pas incluses dans l'app : elles sont téléchargées au premier
// affichage depuis leur source, puis gardées en cache dans le navigateur de l'app (fonctionne hors ligne).
// La télémétrie ne donne que des noms de lieux : la position du joueur est donc celle du lieu reconnu
// et estimée le long de la trajectoire en saut quantique. Près d'un astre, elle est avancée avec le cap et la vitesse (suivi.ts).

import { distance } from "./distance";
import { fond, fondCarte, pal } from "./theme";
import { bodyTexture, paintTextures } from "./planets";
import { Navigation } from "./navigation";
import { route, type GroundPos } from "./points";
import { relativePosition, toMapFrame } from "./position.ts";
import { bodyRadius, halfTurn, onBody, placeAt, surfaceKm, Tracker, turned, type Flight, type Vec } from "./suivi.ts";
import { OLD_POIS } from "./releves2022";
import { locale, t, tAny, type Key } from "./i18n";

const DATA_URL = "https://raw.githubusercontent.com/StarCitizenWiki/scunpacked-data/master/starmap_positions.json";
// Lieux de Nyx I, absents de scunpacked-data même en 5.0 : relevés dans les fichiers du jeu par le projet Quantum (Sammmy1036).
const NYX_URL = "https://raw.githubusercontent.com/Sammmy1036/Quantum/main/game_bodies.json";
const NYX_KEY = "cockpit.nyx1.v2"; // v2 : halls de guilde reconnus
const CACHE_KEY = "cockpit.starmap.v2"; // v2 : installations souterraines et avant-postes abandonnés
const LAYERS_KEY = "cockpit.map.layers";
const REFRESH_AFTER_MS = 7 * 24 * 3600 * 1000;
const AU = 1.495978707e11;

export type Kind = "star" | "planet" | "moon" | "city" | "station" | "jump" | "outpost" | "poi" | "site" | "old";
export interface Ent { n: string; k: Kind; s: string; p: string; x: number; y: number; z: number; t?: string; } // t : catégorie, en français, traduite à l'affichage
interface Cache { at: number; ents: Ent[]; }

export const SYSTEMS = [
  { id: "stanton", name: "Stanton", star: "#fff1c9", glow: "255, 214, 140", tint: ["#0b1c2e", "#06101a"] },
  { id: "pyro", name: "Pyro", star: "#ffb27a", glow: "255, 120, 60", tint: ["#33260a", "#110c05"] },
  { id: "nyx", name: "Nyx", star: "#e4f0ff", glow: "170, 200, 255", tint: ["#121a3c", "#080b1a"] },
] as const;
type SysId = (typeof SYSTEMS)[number]["id"];

// ───────────────────────── Données ─────────────────────────

function kindOf(type: string, name: string, hidden: boolean): Kind | null {
  if (name.startsWith("UGF_") || /^jumppoint/i.test(name) || /wreck/i.test(name)) return null;
  switch (type) {
    case "Star": return "star";
    case "Planet": return "planet";
    case "Moon": return "moon";
    case "LandingZone": return hidden ? null : "city";
    case "Manmade": return hidden ? null : /^Comm Array/i.test(name) ? null : "station";
    case "Manmade_VisibleOnInteraction": return "station";
    case "JumpPoint": return "jump";
    case "Outpost": return hidden ? null : "outpost";
    default: return type === "unknown" && /Jump Point$/i.test(name) ? "jump" : null;
  }
}

/** Lieux au sol que la carte du jeu n'affiche pas : catégorie affichée et nom lisible, ou null si ce n'en est pas un. */
function surfacePoi(type: string, name: string, hidden: boolean): { n: string; t: Key } | null {
  if (name.startsWith("UGF_")) { // installations souterraines nommées par leur identifiant : "UGF_SP_Thaquray"
    const id = name.slice(4);
    const n = ({ OldSecDep: "Security Depot Lyria-1", TheGarden: "The Garden", Connors: "Connor's" } as Record<string, string>)[id]
      ?? id.replace(/^SP_/, "Security Post ");
    return { n, t: "Installation souterraine" };
  }
  if (name.includes("UNINITIALIZED")) return null;
  if (type === "NavPoint") return { n: name, t: "Point remarquable" };
  if (type === "Outpost_InvalidQT") return { n: name, t: "Complexe" };
  if (type !== "Outpost" || !hidden) return null;
  return { n: name, t: /^Onyx Facility/.test(name) ? "Installation Onyx" : /^Derelict/.test(name) ? "Avant-poste abandonné" : "Lieu masqué" };
}

function compact(raw: { entities: Array<Record<string, unknown>> }): Ent[] {
  const byId = new Map<string, Record<string, unknown>>();
  for (const e of raw.entities) if (!byId.has(String(e.uuid))) byId.set(String(e.uuid), e);
  const bodies = [...byId.values()].filter((e) => e.type === "Planet" || e.type === "Moon");
  const gap = (a: Record<string, unknown>, b: Record<string, unknown>) =>
    Math.hypot(Number(a.x) - Number(b.x), Number(a.y) - Number(b.y), Number(a.z) - Number(b.z));
  const seen = new Set<string>(); const out: Ent[] = [];
  for (const e of raw.entities) {
    const id = String(e.uuid); if (seen.has(id)) continue; seen.add(id);
    if (![e.x, e.y, e.z].every((v) => Number.isFinite(Number(v)))) continue;
    let k = kindOf(String(e.type), String(e.name), !!e.hidden);
    let parent = byId.get(String(e.parent_uuid));
    let poi: ReturnType<typeof surfacePoi> = null;
    if (!k && (poi = surfacePoi(String(e.type), String(e.name), !!e.hidden))) {
      // Certaines installations n'ont pas d'astre parent dans les données : on prend le plus proche.
      parent ??= bodies.filter((b) => b.system === e.system).sort((a, b) => gap(a, e) - gap(b, e))[0];
      if (parent && bodies.includes(parent)) k = "poi"; // sinon : clinique ou hangar d'une station
    }
    if (!k) continue;
    out.push({ n: poi?.n ?? String(e.name), k, ...(poi && { t: poi.t }), s: String(e.system), p: parent ? String(parent.name) : "",
      x: Math.round(Number(e.x) / 1000), y: Math.round(Number(e.y) / 1000), z: Math.round(Number(e.z) / 1000) });
  }
  return out; // coordonnées en km
}

function readCache(): Cache | null {
  try { localStorage.removeItem("cockpit.starmap.v1"); const c = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "null"); return c && Array.isArray(c.ents) ? c : null; }
  catch { return null; }
}

/** Épaves et circuits relevés en 2022, replacés autour de leur astre. */
function oldPois(bodies: Ent[]): Ent[] {
  const T: Record<string, Key> = { wreck: "Épave", race: "Circuit de course" };
  const by = new Map(bodies.filter((b) => b.s === "stanton").map((b) => [b.n, b]));
  return OLD_POIS.flatMap(([body, cat, n, x, y, z]) => {
    const b = by.get(body);
    return b ? [{ n, k: "old" as const, s: b.s, p: b.n, x: b.x + x, y: b.y + y, z: b.z + z, t: T[cat] }] : [];
  });
}

/** Lieu relevé autour de son astre : x, y, z en km depuis le centre, dans le même repère que scunpacked-data. */
interface Site { n: string; z: boolean; t: Key; x: number; y: number; zz: number; }

/** Type de site, lu dans l'identifiant de son modèle ("location_ht_a_securitypost_m_001"). */
const SITE_TYPES: Record<string, Key> = {
  campsite: "Campement", habitation: "Habitations", outlaw: "Repaire hors-la-loi", securitypost: "Poste de sécurité",
  surveyance: "Site de relevé", science: "Site de recherche", extraction: "Site d'extraction", construction: "Chantier",
  agriculture: "Exploitation agricole", logistics: "Site logistique", communications: "Site de communications", cave: "Grotte",
  moisture: "Récupération d'eau",
};
/** Hall de guilde : modèle de site principal ("…_xl_hub_001", "…_m_hubremote_001"), hors annexes et camps fortifiés. */
const isGuildHall = (model: string) => /_hub(remote)?(_|$)/.test(model) && !/sublocation|compound/.test(model);
function compactNyx(raw: { places?: unknown }): Site[] {
  if (!Array.isArray(raw.places)) return [];
  return raw.places.flatMap((p): Site[] => {
    const l = p?.local;
    if (p?.body !== "Nyx I" || typeof p.name !== "string" || !Array.isArray(l) || l.length !== 3 || !l.every(Number.isFinite)) return [];
    const model = String(p.container ?? ""), zone = model.startsWith("cluster_"), km = (v: number) => Math.round(v / 100) / 10;
    return [{ n: p.name, z: zone, t: zone ? "Zone" : isGuildHall(model) ? "Hall de guilde" : SITE_TYPES[model.split("_")[3]] ?? "Site", x: km(l[0]), y: km(l[1]), zz: km(l[2]) }];
  });
}
function readNyx(): { at: number; sites: Site[] } | null {
  try { const c = JSON.parse(localStorage.getItem(NYX_KEY) ?? "null"); return c && Array.isArray(c.sites) ? c : null; }
  catch { return null; }
}
/** Télécharge les lieux de Nyx I. Un échec n'empêche jamais la carte de s'afficher : on garde les derniers connus. */
async function downloadNyx(): Promise<void> {
  try {
    const r = await fetch(NYX_URL, { cache: "no-store" });
    const sites = r.ok ? compactNyx(await r.json()) : [];
    if (sites.length) localStorage.setItem(NYX_KEY, JSON.stringify({ at: Date.now(), sites }));
  } catch { /* hors ligne, fichier déplacé ou cache plein */ }
}
/** Lieux de Nyx I replacés autour de la planète, là où la carte la situe. */
function nyxSites(ents: Ent[]): Ent[] {
  const b = ents.find((e) => e.k === "planet" && e.s === "nyx" && e.n === "Nyx I");
  if (!b || ents.some((e) => e.p === b.n && e.k === "outpost")) return []; // scunpacked-data les fournit : inutile de les doubler
  // Pas de grottes sur la carte tant que leur présence en jeu n'est pas confirmée.
  return (readNyx()?.sites ?? []).filter((l) => l.t !== "Grotte").map((l) => ({ n: l.n, s: b.s, p: b.n,
    k: l.z ? "outpost" as const : l.t === "Hall de guilde" ? "poi" as const : "site" as const, x: b.x + l.x, y: b.y + l.y, z: b.z + l.zz, t: l.t }));
}

async function download(): Promise<Cache> {
  const r = await fetch(DATA_URL, { cache: "no-store" });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const ents = compact(await r.json());
  if (ents.length < 50) throw new Error(t("données incomplètes"));
  const c = { at: Date.now(), ents };
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch { /* cache plein : on garde en mémoire */ }
  return c;
}

// ───────────────────────── Reconnaissance des lieux ─────────────────────────

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/\((stanton|pyro|nyx)\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const KIND_RANK: Record<Kind, number> = { city: 0, station: 1, outpost: 2, moon: 3, planet: 4, jump: 5, star: 6, poi: 7, site: 8, old: 9 };

/** sys = système où se trouve le joueur ; ent = lieu reconnu (null si seul le système est connu). */
export interface Fix { sys: SysId; ent: Ent | null; approx: boolean; }

/** Numéros des astres dans les identifiants du jeu ("Stanton2b" = Daymar). */
export const BODY_CODES: Record<string, string> = {
  stanton1: "Hurston", stanton1a: "Arial", stanton1b: "Aberdeen", stanton1c: "Magda", stanton1d: "Ita",
  stanton2: "Crusader", stanton2a: "Cellin", stanton2b: "Daymar", stanton2c: "Yela",
  stanton3: "ArcCorp", stanton3a: "Lyria", stanton3b: "Wala",
  stanton4: "microTech", stanton4a: "Calliope", stanton4b: "Clio", stanton4c: "Euterpe",
  pyro1: "Pyro I", pyro2: "Monox", pyro3: "Bloom", pyro4: "Pyro IV", pyro5: "Pyro V", pyro6: "Terminus",
  pyro5a: "Ignis", pyro5b: "Vatra", pyro5c: "Adir", pyro5d: "Fairo", pyro5e: "Fuego", pyro5f: "Vuur",
  nyx1: "Nyx I", nyx2: "Nyx II", nyx3: "Nyx III",
};

/** Système nommé dans un texte du jeu : "Stanton", "Stanton System", "Système Pyro", "PyroSolarSystem", "Nyx_…". */
function systemIn(raw: string): SysId | null {
  const m = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/(?:^|[^a-z])(stanton|pyro|nyx)(?![a-z])|(Stanton|Pyro|Nyx)(?=[A-Z])/i);
  return m ? ((m[1] ?? m[2]).toLowerCase() as SysId) : null;
}

class Locator {
  private idx = new Map<string, Ent[]>();
  constructor(ents: Ent[]) {
    // Un nom porté par plusieurs lieux (« Derelict Outpost ») ne dit pas lequel : mieux vaut l'astre que le mauvais lieu.
    const count = new Map<string, number>();
    for (const e of ents) if (e.k === "poi") count.set(`${e.s}/${e.n}`, (count.get(`${e.s}/${e.n}`) ?? 0) + 1);
    for (const e of ents) {
      if (e.k === "old" || (count.get(`${e.s}/${e.n}`) ?? 0) > 1) continue;
      const keys = [norm(e.n)];
      if (e.k === "star") keys.push(norm(e.s)); // "Stanton" = étoile et système
      for (const key of keys) { const l = this.idx.get(key) ?? []; l.push(e); this.idx.set(key, l); }
    }
    for (const l of this.idx.values()) l.sort((a, b) => KIND_RANK[a.k] - KIND_RANK[b.k]);
  }
  private one(raw: string, sys?: string): Ent | null {
    const q = norm(raw);
    if (!q) return null;
    const pick = (l?: Ent[]) => l?.find((e) => !sys || e.s === sys) ?? null;
    let hit = pick(this.idx.get(q));
    if (hit) return hit;
    const code = BODY_CODES[q.replace(/ /g, "")] ?? BODY_CODES[q.split(" ")[0]];
    const body = q.includes(" ") ? null : code; // code seul : c'est l'astre lui-même
    if (body && (hit = pick(this.idx.get(norm(body))))) return hit;
    // Identifiants du type "Stanton_Crusader_Orison" : on essaie la fin, du plus précis au plus large.
    const parts = q.split(" ");
    for (let i = 1; i < parts.length && !hit; i++) hit = pick(this.idx.get(parts.slice(i).join(" ")));
    if (hit) return hit;
    // Nom partiel ("Green Glade" pour "HUR-L1 Green Glade Station"), seulement pour un nom assez long.
    if (q.length >= 6) for (const [k, l] of this.idx) if (k.includes(q)) { hit = pick(l.filter((e) => e.k !== "poi" && e.k !== "site")); if (hit) return hit; }
    return null;
  }
  /** Lieux reçus du plus large au plus précis (système > planète > lune > lieu). Renvoie le plus précis reconnu. */
  resolve(names: { id: string; display_name: string }[]): Fix | null {
    if (!names.length) return null;
    // Le premier niveau est le système. À défaut, les identifiants des niveaux suivants le portent souvent.
    let sys = systemIn(names[0].display_name) ?? systemIn(names[0].id);
    for (let i = 1; !sys && i < names.length; i++) sys = systemIn(names[i].id);
    for (let i = names.length - 1; i >= 0; i--) {
      for (const raw of [names[i].display_name, names[i].id]) {
        const e = raw ? this.one(raw, sys ?? undefined) : null;
        if (e && e.k !== "star") return { sys: e.s as SysId, ent: e, approx: e.k === "planet" || e.k === "moon" || i < names.length - 1 };
      }
    }
    return sys ? { sys, ent: null, approx: true } : null;
  }
  find(raw: string | undefined, sys?: string): Ent | null { return raw ? this.one(raw, sys) : null; }
}

// ───────────────────────── Carte ─────────────────────────

export interface MapInput {
  location: { id: string; display_name: string }[];
  qtState: string | null;
  qtDest: { id: string; display_name: string } | null;
  qtRemainingM: number | null;
  playerName: string;
  atGround: boolean; // à pied ou en véhicule au sol
  flight: Flight | null; // instruments, aux commandes seulement
  roam: number; // m/s possibles sans instruments : à pied ou en rover
}

/** Lieux au sol, affichables par famille. Les relevés anciens sont masqués par défaut car non vérifiés. */
const LAYERS = [
  { id: "outpost", name: "Avant-postes", hint: "et refuges, mines, fermes", on: true },
  { id: "poi", name: "Installations et sites cachés", hint: "Onyx, bunkers, guildes, avant-postes abandonnés", on: true },
  { id: "site", name: "Sites de Nyx I", hint: "mines, campements, labos ; zoome fort", on: true },
  { id: "old", name: "Épaves et circuits", hint: "Stanton, relevés de 2022, non vérifiés", on: false },
] as const;
type Layer = (typeof LAYERS)[number]["id"];
function readLayers(): Record<Layer, boolean> {
  let saved: Partial<Record<Layer, unknown>> = {};
  try { saved = JSON.parse(localStorage.getItem(LAYERS_KEY) ?? "{}") ?? {}; } catch { /* réglage illisible : valeurs par défaut */ }
  return Object.fromEntries(LAYERS.map((l) => [l.id, typeof saved[l.id] === "boolean" ? saved[l.id] : l.on])) as Record<Layer, boolean>;
}

const HALO = "rgba(3, 8, 14, 0.75)";
const MAX_SCALE = 12; // pixels par km : les sites de Nyx I sont à 2 ou 3 km les uns des autres
const SITE_SCALE = 0.8; // en dessous, seules les zones de Nyx I sont dessinées
interface View { cx: number; cy: number; scale: number; } // km au centre, pixels écran par km

/** Nom affiché. Les noms du jeu restent tels quels ; ceux des relevés de 2022 sont des noms communs français. */
function placeName(e: Ent): string {
  const m = e.k === "old" ? /^(Épave|Circuit) (.+)$/.exec(e.n) : null;
  return m ? t(`${m[1] as "Épave" | "Circuit"} {0}`, m[2]) : e.n;
}

function fmtDist(km: number): string {
  return km < 1000 ? `${Math.round(km).toLocaleString(locale())} km` : distance(km * 1000);
}

/** Réponse du programme à « Ma position » : coordonnées de /showlocation, en mètres. */
export type ReadPosition = { status: "ok"; metres: [number, number, number]; age_ms: number | null } | { status: "no_position" | "busy" };
/** x, y : km sur la carte ; at : heure de la copie ; on : relevé près d'un astre, km depuis son centre dans le repère des lieux de la carte. */
interface Reading { metres: [number, number, number]; x: number; y: number; at: number; sys: SysId; on: { body: string; local: Vec } | null; }
/** Marges supposées, en km : un lieu reconnu s'étend autour de son point, et un saut s'arrête au-dessus de sa destination. */
const ZONE_KM = 2, CITY_KM = 5, ARRIVAL_KM = 10;
const STALE_COPY: Key = "Copie trop ancienne, ou faite avant un saut : retape /showlocation, puis reclique.";
const ARRIVAL_MS = 10_000; // attente du lieu envoyé par le jeu après un saut
/** Écart entre deux séries d'angles relevés par les joueurs (0,2°), en part du rayon. */
const ANGLE_ERR = 0.0035;
const GROUND: Kind[] = ["city", "outpost", "poi", "site", "old"];

export class StarMap {
  private ents: Ent[] = [];
  private loc: Locator | null = null;
  private cacheAt = 0;
  private sys: SysId = "stanton";
  private view: View = { cx: 0, cy: 0, scale: 1 };
  private target: View | null = null;
  private follow = true;
  private layers = readLayers();
  private layersOpen = false;
  private selected: Ent | null = null;
  private player: { x: number; y: number; approx: boolean; label: string; sys: string; errKm?: number } | null = null;
  private lastFix: { x: number; y: number; sys: string } | null = null;
  private qt: { ox: number; oy: number; hasOrigin: boolean; dx: number; dy: number; remKm: number; dest: string } | null = null;
  private stars: { x: number; y: number; r: number; a: number }[] = [];
  private dirty = true;
  private drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null;
  private pinch: { d: number; scale: number } | null = null;
  private pointers = new Map<number, { x: number; y: number }>();
  private ctx: CanvasRenderingContext2D;
  private nav: Navigation;
  private W = 0; private H = 0; private px = 1; // taille du canevas en pixels réels, pixels réels par px CSS

  constructor(private canvas: HTMLCanvasElement, private hud: HTMLElement,
    private host: { toggleFull: () => boolean; isFull: () => boolean; readPosition?: () => Promise<ReadPosition>; canRead: () => boolean }) {
    this.ctx = canvas.getContext("2d")!;
    this.nav = new Navigation(hud, () => { this.dirty = true; this.syncHud(); }, (b, v) => this.mapLocal(b, v), (b) => this.radius(b));
    this.buildHud();
    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver((es) => { this.onScreen = es[es.length - 1].isIntersecting; this.dirty = true; }).observe(canvas);
    this.bindInput();
    const tick = (t: number) => { requestAnimationFrame(tick); this.frame(t); };
    requestAnimationFrame(tick);
    this.load();
    window.setInterval(() => { if (this.reading) this.syncHud(); }, 10_000); // âge de la position importée
  }

  // ── Chargement
  private async load(force = false): Promise<void> {
    const c = readCache();
    if (c && !force) this.setData(c);
    const nyx = readNyx(), staleNyx = force || !nyx || Date.now() - nyx.at > REFRESH_AFTER_MS;
    const nyxDone = staleNyx ? downloadNyx() : null;
    if (!c || force || Date.now() - c.at > REFRESH_AFTER_MS) {
      this.status(() => t(c ? "Mise à jour des données de la carte…" : "Téléchargement des données de la carte…"));
      try { this.setData(await download()); }
      catch (e) {
        this.status(() => c ? t("Mise à jour impossible ({0}) : données en cache utilisées.", e instanceof Error ? e.message : String(e))
          : t("Impossible de télécharger la carte. Une connexion Internet est nécessaire au premier affichage."), true);
        return;
      }
    }
    if (nyxDone) { // la carte s'affiche sans attendre ce second fichier
      await nyxDone;
      const now = readCache();
      if (now && readNyx()?.at !== nyx?.at) this.setData(now, true);
    }
  }
  private setData(c: Cache, keepView = false): void {
    c = { ...c, ents: c.ents.concat(nyxSites(c.ents)) };
    this.ents = c.ents; this.loc = new Locator(c.ents); this.cacheAt = c.at;
    this.bodyR.clear();
    for (const b of c.ents) if (b.k === "planet" || b.k === "moon") {
      const r = c.ents.filter((e) => e.p === b.n && e.s === b.s && (e.k === "outpost" || e.k === "city" || e.k === "poi"))
        .map((e) => Math.hypot(e.x - b.x, e.y - b.y, e.z - b.z)).sort((x, y) => x - y);
      if (r.length) this.bodyR.set(b.n, r[r.length >> 1]);
    }
    // Lieux « au sol » placés loin de leur astre par les données (12 centres de sécurité de Calliope, à 66 000 km) : écartés.
    const bodies = new Map(c.ents.filter((e) => e.k === "planet" || e.k === "moon").map((b) => [`${b.s}/${b.n}`, b]));
    this.ents = c.ents.filter((e) => {
      const b = e.k === "outpost" || e.k === "city" || e.k === "poi" ? bodies.get(`${e.s}/${e.p}`) : undefined, r = b && this.bodyR.get(b.n);
      return !b || !r || Math.hypot(e.x - b.x, e.y - b.y, e.z - b.z) < r * 1.2;
    });
    this.loc = new Locator(this.ents); this.fixKey = "";
    const known = this.ents.length;
    this.ents = this.ents.concat(oldPois([...bodies.values()]));
    this.inputKey = "";
    const source = `scunpacked-data${this.ents.some((e) => e.k === "site") ? ", Quantum" : ""}`;
    this.status(() => t("Données communautaires ({0}) du {1} · {2} lieux", source, new Date(c.at).toLocaleDateString(locale(), { dateStyle: "medium" }), known));
    this.listKey = "";
    if (!keepView) this.fitSystem(true);
    this.dirty = true;
  }
  private statusText: () => string = () => ""; private statusErr = false;
  private status(make: () => string, err = false): void {
    this.statusText = make; this.statusErr = err;
    const el = this.hud.querySelector<HTMLElement>(".map-status")!;
    el.textContent = make(); el.classList.toggle("err", err);
  }

  // ── Interface au-dessus du canevas
  /** Réécrit tous les textes dans la langue courante. */
  relabel(): void {
    this.fillHud();
    this.posText = this.cardHtml = this.localHtml = this.inputKey = "";
    this.status(this.statusText, this.statusErr);
    this.syncHud(); this.dirty = true;
  }
  private fillHud(): void {
    this.hud.innerHTML = `
      <div class="map-tabs">${SYSTEMS.map((s) => `<button class="map-tab" data-sys="${s.id}">${s.name}</button>`).join("")}</div>
      <div class="map-tools">
        <button class="map-btn" data-act="read" title="${t("Tape /showlocation dans le chat du jeu, puis clique ici : l'app lit une fois le presse-papiers")}" aria-label="${t("Ma position")}" hidden>⌖<span> ${t("Ma position")}</span></button>
        <button class="map-btn" data-act="follow" title="${t("Centrer sur ta position et la suivre")}">${t("◎ Suivre")}</button>
        <button class="map-btn" data-act="fit" title="${t("Voir tout le système")}">${t("⤢ Système")}</button>
        <button class="map-btn" data-act="places" title="${t("Choisir les lieux affichés sur les planètes et les lunes")}">${t("Lieux ▾")}</button>
        <button class="map-btn" data-act="points" title="${t("Tes points enregistrés et le cap pour y aller")}">${t("Points ▾")}</button>
        <button class="map-btn" data-act="full" title="${t("Carte sur toute la fenêtre")}">⛶</button>
        <button class="map-btn" data-act="refresh" title="${t("Retélécharger les données de la carte")}">↻</button>
      </div>
      <div class="map-layers" hidden>
        ${LAYERS.map((l) => `<button data-layer="${l.id}" data-off="${t("masqué")}" data-on="${t("affiché")}" aria-pressed="false"><i class="${l.id}"></i><span>${t(l.name)}<small>${t(l.hint)}</small></span></button>`).join("")}
        <p>${t("Zoome sur une planète ou une lune pour les voir.")}</p>
      </div>
      ${this.nav.markup()}
      <div class="map-zoom">
        <button class="map-btn" data-act="in" title="${t("Zoomer (molette, ou touche +)")}">+</button>
        <button class="map-btn" data-act="out" title="${t("Dézoomer (molette, ou touche −)")}">−</button>
      </div>
      <div class="map-pos"></div>
      <div class="map-read" role="status" hidden><span></span><button class="map-x" data-act="unread" title="${t("Effacer")}" aria-label="${t("Effacer")}">×</button></div>
      <div class="map-local" hidden></div>
      <div class="map-card" hidden></div>
      <div class="map-foot"><span class="map-status"></span></div>`;
  }
  private buildHud(): void {
    this.fillHud();
    this.hud.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("button");
      if (!b) return;
      if (b.dataset.sys) { this.sys = b.dataset.sys as SysId; this.follow = false; this.selected = null; this.fitSystem(); }
      const layer = b.dataset.layer as Layer | undefined;
      if (layer) {
        this.layers[layer] = !this.layers[layer];
        if (this.selected?.k === layer && !this.layers[layer]) this.selected = null;
        try { localStorage.setItem(LAYERS_KEY, JSON.stringify(this.layers)); } catch { /* réglage non gardé */ }
      }
      const act = b.dataset.act;
      if (act === "follow") {
        this.follow = true;
        if (this.playerSys && this.playerSys !== this.sys) this.showSystem(this.playerSys);
        this.centerOnPlayer();
      }
      if (act === "read" && e.isTrusted) void this.importReading();
      if (act === "unread") this.clearReading();
      if (act === "in") this.zoomCenter(3);
      if (act === "out") this.zoomCenter(1 / 3);
      if (act === "fit") { this.follow = false; this.fitSystem(); }
      if (act === "places") { this.layersOpen = !this.layersOpen; this.nav.open = false; }
      if (act === "points") { this.nav.open = !this.nav.open; this.layersOpen = false; }
      if (act === "goto" && this.selected) this.goTo(this.selected);
      if (act === "refresh") this.load(true);
      if (act === "full") this.host.toggleFull();
      if (act === "close") this.selected = null;
      this.dirty = true; this.syncHud();
    });
    this.syncHud();
  }
  private posText = ""; private cardHtml = "";
  private syncHud(): void {
    for (const b of this.hud.querySelectorAll<HTMLElement>(".map-tab")) b.dataset.s = b.dataset.sys === this.sys ? "on" : "";
    this.hud.querySelector<HTMLElement>('[data-act="follow"]')!.dataset.s = this.follow && this.player ? "on" : "";
    this.hud.querySelector<HTMLElement>('[data-act="places"]')!.dataset.s = this.layersOpen ? "on" : "";
    this.hud.querySelector<HTMLElement>('[data-act="points"]')!.dataset.s = this.nav.open ? "on" : "";
    this.nav.draw();
    this.hud.querySelector<HTMLElement>(".map-layers")!.hidden = !this.layersOpen;
    for (const b of this.hud.querySelectorAll<HTMLElement>("[data-layer]")) b.setAttribute("aria-pressed", String(this.layers[b.dataset.layer as Layer]));
    this.hud.querySelector<HTMLElement>('[data-act="full"]')!.dataset.s = this.host.isFull() ? "on" : "";
    this.hud.querySelector<HTMLElement>('[data-act="read"]')!.hidden = !this.host.readPosition || !this.host.canRead();
    const read = this.hud.querySelector<HTMLElement>(".map-read")!, line = this.readingText();
    read.hidden = !line; read.classList.toggle("err", !!this.readError);
    if (read.firstElementChild!.textContent !== line) read.firstElementChild!.textContent = line;
    const pos = this.hud.querySelector<HTMLElement>(".map-pos")!;
    if (pos.textContent !== this.posText) pos.textContent = this.posText;
    const card = this.hud.querySelector<HTMLElement>(".map-card")!;
    const e = this.selected;
    card.hidden = !e;
    this.hud.querySelector<HTMLElement>(".map-local")!.hidden = !!e || !this.localHtml || this.playerSys !== this.sys;
    if (e) {
      const KIND: Record<Kind, Key> = { star: "Étoile", planet: "Planète", moon: "Lune", city: "Ville", station: "Station",
        jump: "Point de saut", outpost: "Avant-poste", poi: "Lieu", site: "Site", old: "Lieu" };
      const fromStar = Math.hypot(e.x, e.y, e.z);
      const me = this.player && this.player.sys === e.s ? this.groundKm(e) ?? Math.hypot(e.x - this.player.x, e.y - this.player.y) : null;
      const html = `<button class="map-x" data-act="close">×</button>
        <b>${esc(placeName(e))}</b><span>${esc(tAny(e.t ?? KIND[e.k]))}${e.p && e.k !== "planet" ? ` · ${esc(e.p)}` : ""}</span>
        <dl><dt>${t("Distance à l'étoile")}</dt><dd>${t("{0} UA", (fromStar * 1000 / AU).toLocaleString(locale(), { maximumFractionDigits: 3 }))}</dd>
        ${me != null ? `<dt>${t("Distance de toi")}</dt><dd>${this.player!.approx ? "≈ " : ""}${fmtDist(me)}${this.player!.errKm ? ` ± ${fmtDist(Math.ceil(this.player!.errKm))}` : ""}</dd>` : ""}${this.readingRows(e)}</dl>${e.k === "old" ? `<em>${t("Relevé de mai 2022 (3.17), non vérifié depuis : ce lieu a pu bouger ou disparaître.")}</em>` : ""}${GROUND.includes(e.k) && this.bodyOf(e) ? `<button class="map-btn go" data-act="goto">${t("Y aller")}</button>` : ""}`;
      // Réécrit seulement si le contenu change : sinon le bouton × est recréé sous le clic.
      if (html !== this.cardHtml) { card.innerHTML = html; this.cardHtml = html; }
    }
  }

  // ── Guidage vers un lieu au sol ou un point personnel
  /** Cap à suivre vers le but choisi, pour la boussole du panneau de vol. */
  wantedHeading(): number | null { return this.nav.wanted; }
  private goTo(e: Ent): void {
    const b = this.bodyOf(e);
    if (b) this.nav.to({ n: placeName(e), sys: e.s, body: b.n, x: e.x - b.x, y: e.y - b.y, z: e.z - b.z });
  }
  /** Points personnels, et route jusqu'au but. Vue de dessus : les deux hémisphères se superposent, comme pour les lieux. */
  private drawPoints(label: (txt: string, x: number, y: number, size: number, color: string, weight?: number, upper?: boolean) => void): void {
    const { ctx, px } = this, g = this.nav.goal, me = this.groundPos();
    this.visiblePoints = [];
    const on = (s: { sys: string; body: string }) => (s.sys === this.sys ? this.names.get(s.body) : undefined);
    const gb = g && on(g);
    if (g && gb && me && me.sys === g.sys && me.body === g.body) {
      ctx.save(); ctx.lineWidth = 2 * px; ctx.strokeStyle = pal.goal; ctx.setLineDash([7 * px, 5 * px]); ctx.beginPath();
      for (const [x, y] of route(me, g)) ctx.lineTo(...this.toScreen(gb.x + x, gb.y + y));
      ctx.stroke(); ctx.restore();
    }
    for (const p of g && g.id == null ? [...this.nav.points, g] : this.nav.points) {
      const b = on(p);
      if (!b || (this.bodyR.get(b.n) ?? 0) * this.view.scale < 24 * px) continue; // astre trop petit à l'écran
      const [x, y] = this.toScreen(b.x + p.x, b.y + p.y), s = 5 * px, goal = p === g || (g?.id != null && g.id === p.id), color = goal ? pal.goal : pal.acc;
      ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s, y); ctx.closePath();
      ctx.strokeStyle = HALO; ctx.lineWidth = 3 * px; ctx.stroke(); ctx.fillStyle = color; ctx.fill();
      if (goal) { ctx.strokeStyle = color; ctx.lineWidth = 1.5 * px; ctx.beginPath(); ctx.arc(x, y, 10 * px, 0, Math.PI * 2); ctx.stroke(); }
      if (p.id != null) { label(p.n, x + 9 * px, y + 4 * px, 12, color, 700, false); this.visiblePoints.push({ id: p.id, x, y }); }
    }
  }
  private visiblePoints: { id: number; x: number; y: number }[] = [];

  // ── Position importée : coordonnées de /showlocation, copiées par le joueur. Un instantané, jamais une position en direct.
  private reading: Reading | null = null;
  private readError: Key | null = null; private readBusy = false;
  private errTimer: number | undefined;
  clearReading(): void {
    this.reading = null; this.readError = null; this.dirty = true; this.syncHud();
  }
  /** Nouvelle connexion ou changement de système : plus aucune position connue. */
  forget(): void { this.tracker = new Tracker(); this.placeKey = ""; this.arrival = this.near = null; this.moved = false; this.clearReading(); }

  // ── Position près d'un astre
  private tracker = new Tracker();
  private placeKey = ""; private arrival: { e: Ent; km: number; at: number } | null = null; // lieu où le suivi a démarré ; destination du saut, reste à parcourir et heure de la dernière trame du saut
  private near: string | null = null; // astre près duquel le jeu dit que tu voles
  private bodyEnt(name: string): Ent | null { return this.ents.find((e) => (e.k === "planet" || e.k === "moon") && e.n === name) ?? null; }
  private radius(name: string): number { return bodyRadius(name) ?? this.bodyR.get(name) ?? 0; }
  /** Passe du repère de l'astre à celui des lieux de la carte, et inversement. */
  private mapLocal(body: string, v: Vec): Vec {
    if (body !== "microTech") return v;
    const b = this.bodyEnt(body), d = this.ents.find((e) => e.n === "Dunboro");
    return turned(body, b && d ? [d.x - b.x, d.y - b.y, d.z - b.z] : null) ? halfTurn(v) : v;
  }
  /** Meilleure position connue près d'un astre, ou null. */
  groundPos(): GroundPos | null {
    const e = this.tracker.get(), b = e && this.bodyEnt(e.body);
    return e && b ? { sys: b.s, body: b.n, x: e.local[0], y: e.local[1], z: e.local[2], errKm: e.errKm, angleKm: e.angleKm, loose: e.loose } : null;
  }
  /** Distance le long du sol entre toi et un lieu du même astre. */
  private groundKm(e: Ent): number | null {
    const g = this.groundPos(), b = g && GROUND.includes(e.k) && e.p === g.body ? this.bodyEnt(g.body) : null;
    return g && b && this.player?.errKm != null ? surfaceKm([g.x, g.y, g.z], [e.x - b.x, e.y - b.y, e.z - b.z], this.radius(b.n)) : null;
  }
  private track(inp: MapInput, fix: Fix | null, dest: Ent | null): void {
    const now = performance.now(), T = this.tracker, ent = fix?.ent ?? null, ground = !!ent && GROUND.includes(ent.k);
    const body = ent && this.bodyOf(ent);
    this.near = body && (ground || inp.flight?.altitude != null) ? body.n : null;
    if (inp.qtState === "traveling") {
      T.frame(inp.flight, now); T.drop(now); this.placeKey = "";
      this.arrival = dest && GROUND.includes(dest.k) && (inp.qtRemainingM ?? Infinity) < 2e5 ? { e: dest, km: inp.qtRemainingM! / 1000, at: now } : null;
      return;
    }
    T.frame(inp.flight, now, inp.roam);
    const est = T.get();
    // Le jeu te dit ailleurs : autre astre, ou station.
    if (est && ent && (body ? body.n !== est.body : true)) T.drop(now);
    else if (est && ent && !fix!.approx && !ground && ent.k !== "planet" && ent.k !== "moon") T.drop(now);
    const start = (e: Ent, errKm: number, at = now) => {
      const b = this.bodyOf(e), r = b && this.radius(b.n);
      if (!b || !r) return;
      const local: Vec = [e.x - b.x, e.y - b.y, e.z - b.z], old = T.get();
      // Un point déjà plus précis, et qui concorde, n'est pas remplacé par le centre du lieu.
      if (old?.body === b.n && old.errKm <= errKm && surfaceKm(old.local, local, r) <= old.errKm + errKm) return;
      if (T.anchor(b.n, r, local, errKm, at, now)) this.moved = false;
    };
    // Fin de saut : l'arrivée ne compte que si le jeu te dit bien sur cet astre. Un saut interrompu laisse le reste du trajet comme marge.
    if (this.arrival && now - this.arrival.at > ARRIVAL_MS) this.arrival = null;
    if (this.arrival) {
      const { e, km, at } = this.arrival, there = body ? body.n === e.p : !ent && (!fix || fix.sys === e.s);
      if (there) { start(e, Math.max(ARRIVAL_KM, km), at); this.moved = true; }
      if (there) this.arrival = null; // sinon on attend : le lieu peut arriver quelques trames après la fin du saut
    }
    const key = ground && !fix!.approx ? `${ent!.p}/${ent!.n}` : "";
    if (key && key !== this.placeKey) start(ent!, ent!.k === "city" ? CITY_KM : ZONE_KM);
    this.placeKey = key;
    if (inp.flight && !inp.flight.landed && inp.flight.speed > 3) this.moved = true;
  }
  private moved = false; // le point n'est plus simplement celui du lieu reconnu

  private async importReading(): Promise<void> {
    if (this.readBusy || !this.host.readPosition) return;
    this.readBusy = true;
    const before = this.playerSys;
    let r: ReadPosition;
    try { r = await this.host.readPosition(); } catch { r = { status: "busy" }; }
    this.readBusy = false;
    // Les coordonnées ne disent pas dans quel système elles sont : il vient de la télémétrie.
    const sys = this.playerSys;
    window.clearTimeout(this.errTimer);
    this.readError = r.status === "busy" ? "Presse-papiers occupé par une autre app. Reclique dans un instant."
      : r.status !== "ok" ? "Pas de position dans le presse-papiers. Tape /showlocation dans le chat du jeu, puis reclique."
      : !sys || !this.host.canRead() ? "Le jeu n'indique pas encore ton système : position non importée."
      : sys !== before || (r.age_ms != null && performance.now() - r.age_ms < this.sysAt) ? STALE_COPY : null;
    const now = Date.now(), age = r.status === "ok" ? r.age_ms ?? 0 : 0, at = now - age;
    const hit = r.status === "ok" && sys ? onBody(sys, r.metres, at) : null, b = hit && this.bodyEnt(hit.body);
    if (!this.readError && r.status === "ok") {
      // L'astre tourne : sans l'heure de la copie, ou sans son angle, le point serait placé au hasard.
      if (hit && r.age_ms == null) this.readError = "Heure de la copie inconnue : retape /showlocation, puis reclique.";
      else if (!hit && this.near && bodyRadius(this.near) == null) this.readError = "Position non placée : la rotation de cet astre n'est pas encore connue.";
      // Copie d'avant un saut, d'avant la connexion ou trop ancienne : le trajet fait depuis n'est pas connu.
      else if (hit && b) {
        const tick = performance.now(), r2 = this.radius(b.n), err = r2 * ANGLE_ERR;
        if (this.tracker.anchor(b.n, r2, this.mapLocal(b.n, hit.local), err, tick - age, tick, err)) this.moved = true;
        else this.readError = STALE_COPY;
      }
    }
    if (this.readError) this.errTimer = window.setTimeout(() => { this.readError = null; this.syncHud(); }, 8000);
    else if (r.status === "ok" && sys) {
      const metres = toMapFrame(sys, r.metres), on = hit && b ? { body: b.n, local: this.mapLocal(b.n, hit.local) } : null;
      const [x, y] = on ? [b!.x + on.local[0], b!.y + on.local[1]] : [metres[0] / 1000, metres[1] / 1000];
      this.reading = { metres, x, y, at, sys, on };
      if (sys !== this.sys) this.showSystem(sys);
      this.follow = false;
      const near = this.nearest();
      this.target = { cx: this.reading.x, cy: this.reading.y, scale: Math.min(this.W, this.H) / 2 / (on ? Math.max(500, this.radius(on.body) * 1.35) : Math.max(2000, Math.min(3e6, (near?.km ?? 0) * 1.5))) };
    }
    this.dirty = true; this.syncHud();
  }
  private from(e: Ent): number { return relativePosition(this.reading!.metres, [e.x, e.y, e.z]).distanceKm; }
  /** Repère le plus proche hors des lieux au sol. `ground` : le relevé est à la surface de cet astre. */
  private nearest(): { e: Ent; km: number; ground: boolean } | null {
    const on = this.reading?.on, b = on && this.bodyEnt(on.body);
    if (on && b) return { e: b, km: Math.hypot(...on.local), ground: true };
    let best: { e: Ent; km: number; ground: boolean } | null = null;
    for (const e of this.ents) {
      if (e.s !== this.reading?.sys || GROUND.includes(e.k)) continue;
      const km = this.from(e), r = e.k === "planet" || e.k === "moon" ? this.bodyR.get(e.n) ?? 0 : 0;
      if (km < r * 1.02) return { e, km, ground: true };
      if (!best || km < best.km) best = { e, km, ground: false };
    }
    return best;
  }
  private readingText(): string {
    if (this.readError) return t(this.readError);
    const r = this.reading;
    if (!r) return "";
    const when = t("Position importée à {0} (il y a {1} min)", new Date(r.at).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }), Math.floor((Date.now() - r.at) / 60000));
    const n = this.nearest(), centre = n && ["planet", "moon", "star"].includes(n.e.k);
    const where = !n ? "" : n.ground ? t("près de la surface de {0}", n.e.n) : t(centre ? "à {0} du centre de {1}" : "à {0} de {1}", fmtDist(n.km), n.e.n);
    return `⌖ ${[when, where].filter(Boolean).join(" · ")}. ${this.selected ? "" : t("Clique un lieu pour voir sa distance.")}`.trim();
  }
  /** Distance et hauteur du lieu choisi. Un lieu au sol est replacé là où la rotation de son astre l'avait amené à l'heure du relevé. */
  private readingRows(e: Ent): string {
    if (this.reading?.sys !== e.s) return "";
    const dt = `<dt>${t("Depuis ta position importée")}</dt>`;
    if (GROUND.includes(e.k)) {
      const b = this.bodyOf(e), on = this.reading.on, local: Vec | null = b && [e.x - b.x, e.y - b.y, e.z - b.z];
      if (b && local && on?.body === b.n) return `${dt}<dd>${fmtDist(surfaceKm(on.local, local, this.radius(b.n)))}</dd>`;
      const p = b && local && placeAt(b.n, this.mapLocal(b.n, local), this.reading.at);
      return `${dt}<dd>${p ? fmtDist(relativePosition(this.reading.metres, [p[0] / 1000, p[1] / 1000, p[2] / 1000]).distanceKm) : t("non calculée : rotation de l'astre inconnue")}</dd>`;
    }
    const { distanceKm, direction } = relativePosition(this.reading.metres, [e.x, e.y, e.z]), up = (direction?.[2] ?? 0) * distanceKm;
    const height = Math.abs(up) < 1 ? t("même hauteur") : t(up > 0 ? "{0} plus haut" : "{0} plus bas", fmtDist(Math.abs(up)));
    return `${dt}<dd>${fmtDist(distanceKm)}</dd><dt>${t("Hauteur")}</dt><dd>${height}</dd>`;
  }

  // ── Position du joueur (appelé à chaque trame de télémétrie)
  private inputKey = ""; private fixKey = ""; private fix: Fix | null = null;
  private spotKey = ""; private cruiseScale = 1e-6; private localHtml = "";
  private bodyR = new Map<string, number>(); // rayon des astres (km), déduit des lieux posés dessus
  private bodyOf(e: Ent): Ent | null {
    if (e.k === "planet" || e.k === "moon") return e;
    const p = this.ents.find((o) => o.n === e.p && o.s === e.s); // pas this.names : limité au système affiché
    return p && (p.k === "planet" || p.k === "moon") ? p : null;
  }
  private footScale(e: Ent): number {
    const b = this.bodyOf(e), r = b && this.bodyR.get(b.n);
    const d = b ? Math.hypot(e.x - b.x, e.y - b.y) : 0;
    const half = b ? Math.max((r ?? 0) * 1.35, d * 1.35, 500) : 3e5; // l'astre entier, ou le voisinage d'une station isolée
    return Math.min(MAX_SCALE, Math.min(this.W, this.H) / 2 / Math.min(half, 3e5));
  }
  /** Mini-carte des alentours : lieux connus autour de toi, à la surface. Ce n'est pas un plan de l'intérieur. */
  private renderLocal(e: Ent | null): void {
    const el = this.hud.querySelector<HTMLElement>(".map-local")!;
    let html = "";
    const b = e && (e.k === "city" || e.k === "outpost" || e.k === "poi" || e.k === "site") ? this.bodyOf(e) : null;
    const R = b ? this.bodyR.get(b.n) : undefined;
    if (e && b && R) {
      const near = this.ents.filter((o) => o !== e && o.s === e.s && o.p === e.p && (o.k === "city" || o.k === "outpost" || o.k === "poi" || o.k === "site")
        && Math.abs(Math.hypot(o.x - b.x, o.y - b.y, o.z - b.z) / R - 1) < 0.1).map((o) => {
        // Cap et distance le long de la surface ; nord = axe z des données.
        const u = [e.x - b.x, e.y - b.y, e.z - b.z], v = [o.x - b.x, o.y - b.y, o.z - b.z];
        const lat = (a: number[]) => Math.atan2(a[2], Math.hypot(a[0], a[1])), lon = (a: number[]) => Math.atan2(a[1], a[0]);
        const p1 = lat(u), p2 = lat(v), dl = lon(v) - lon(u);
        const h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
        return { n: o.n, city: o.k === "city", d: 2 * R * Math.asin(Math.min(1, Math.sqrt(h))),
          a: Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) };
      }).sort((x, y) => x.d - y.d).slice(0, 5);
      if (near.length) {
        const max = near[near.length - 1].d * 1.15 || 1;
        const dots = near.map((o, i) => {
          const r = 50 * Math.sqrt(o.d / max), // racine : écarte les lieux proches ; la vraie distance est dans la liste
            x = r * Math.sin(o.a), y = -r * Math.cos(o.a);
          return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" class="${o.city ? "city" : ""}"/><text x="${(x + 4).toFixed(1)}" y="${(y + 3).toFixed(1)}">${i + 1}</text>`;
        }).join("");
        html = `<svg viewBox="-60 -60 120 120" role="img" aria-label="${esc(t("Lieux proches de {0}", e.n))}"><circle r="54" class="rim"/><circle r="25" class="ring"/><circle r="50" class="ring"/>
          <text x="0" y="-45" class="north">N</text>${dots}<path d="M0-5 5 0 0 5-5 0Z" class="me"/></svg>
          <div><b>${t("Alentours")}</b><ol>${near.map((o) => `<li><span>${esc(o.n)}</span><i>${fmtDist(Math.round(o.d))}</i></li>`).join("")}</ol></div>`;
      }
    }
    if (html !== this.localHtml) { el.innerHTML = html; this.localHtml = html; }
  }
  private playerSys: SysId | null = null; private sysAt = -Infinity; // système où tu es, et depuis quand
  private showSystem(sys: SysId): void { this.sys = sys; this.selected = null; this.fitSystem(true); }
  /** Identifiants bruts du dernier niveau, affichés quand le lieu n'est pas reconnu (utile pour corriger). */
  private unknown(l: { id: string }[]): string { const id = l[l.length - 1]?.id; return l.length > 1 && id ? ` [${id}]` : ""; }
  update(inp: MapInput | null): void {
    this.locate(inp);
    this.nav.update(inp ? this.groundPos() : null, inp?.flight?.heading ?? null); // à chaque trame : le cap change sans que le lieu change
    if (this.nav.goal) this.dirty = true;
  }
  private locate(inp: MapInput | null): void {
    if (!this.loc || !inp) return;
    const place = `${this.cacheAt}|${inp.location.map((l) => l.id + l.display_name).join(">")}`;
    if (place !== this.fixKey) { this.fixKey = place; this.fix = this.loc.resolve(inp.location); }
    const fix = this.fix;
    this.track(inp, fix, inp.qtDest ? this.loc.find(inp.qtDest.display_name, fix?.sys) ?? this.loc.find(inp.qtDest.id, fix?.sys) : null);
    const g = this.moved ? this.groundPos() : null;
    const key = `${place}|${inp.qtState}|${inp.qtDest?.id}|${inp.qtRemainingM}|${inp.atGround}|${g && [g.x, g.y, g.z, g.errKm].map((v) => v.toFixed(2)).join()}`;
    if (key === this.inputKey) return; // rien de neuf pour la carte
    this.inputKey = key;
    const raw = inp.location.map((l) => l.display_name).filter(Boolean).join(" › ");
    const dest = inp.qtDest ? this.loc.find(inp.qtDest.display_name, fix?.sys) ?? this.loc.find(inp.qtDest.id, fix?.sys) : null;
    let here: SysId | null = fix?.sys ?? null;
    this.player = null;
    if (inp.qtState === "traveling" && dest && inp.qtRemainingM != null) {
      const remKm = inp.qtRemainingM / 1000;
      if (!this.qt || this.qt.dest !== dest.n) {
        // Le départ n'est retenu que si sa distance à la destination colle avec celle annoncée par le jeu.
        const o = this.lastFix && this.lastFix.sys === dest.s ? this.lastFix : null;
        const len = o ? Math.hypot(o.x - dest.x, o.y - dest.y) : 0;
        const ok = !!o && len > 1 && Math.abs(remKm / len - 1) < 0.15;
        this.qt = { ox: ok ? o!.x : dest.x, oy: ok ? o!.y : dest.y, hasOrigin: ok, dx: dest.x, dy: dest.y, remKm, dest: dest.n };
      }
      const q = this.qt; q.remKm = remKm;
      if (q.hasOrigin) {
        const vx = q.ox - q.dx, vy = q.oy - q.dy, f = Math.min(1, remKm / Math.hypot(vx, vy));
        this.player = { x: q.dx + vx * f, y: q.dy + vy * f, approx: true, label: `→ ${dest.n}`, sys: dest.s };
      }
      this.posText = q.hasOrigin ? `→ ${dest.n} · ${fmtDist(remKm)}` : t("{0} · départ inconnu", `→ ${dest.n} · ${fmtDist(remKm)}`);
      here ??= dest.s as SysId;
    } else {
      this.qt = null;
      const b = g && this.bodyEnt(g.body);
      if (g && b) {
        this.player = { x: b.x + g.x, y: b.y + g.y, approx: true, label: fix?.ent && !fix.approx ? fix.ent.n : b.n, sys: b.s, errKm: g.errKm };
        this.lastFix = { x: this.player.x, y: this.player.y, sys: b.s };
        this.posText = `≈ ${raw || b.n} · ${t("position estimée, ± {0}", fmtDist(Math.ceil(g.errKm)))}`;
      } else if (fix?.ent) {
        // Sans point de départ connu sur une planète ou une lune, la position est inconnue : on se place sur l'astre.
        this.player = { x: fix.ent.x, y: fix.ent.y, approx: fix.approx, label: fix.ent.n, sys: fix.ent.s };
        this.lastFix = { x: fix.ent.x, y: fix.ent.y, sys: fix.ent.s };
        this.posText = `${fix.approx ? "≈ " : ""}${raw || fix.ent.n}`;
      } else if (fix) {
        // Seul le système est connu (espace profond) : ne pas te dessiner sur l'étoile.
        this.posText = t("{0} · position inconnue", raw) + this.unknown(inp.location);
      } else this.posText = raw ? t("{0} · lieu absent de la carte", raw) + this.unknown(inp.location) : t("Position inconnue");
    }
    // Changement de système : la carte y va toujours, même si le suivi était coupé.
    if (here && here !== this.playerSys) {
      if (this.playerSys) { this.forget(); this.sysAt = performance.now(); } // les coordonnées ne valent que dans leur système
      this.playerSys = here;
      if (here !== this.sys) this.showSystem(here);
    }
    // À pied ou en véhicule au sol, vue rapprochée à chaque nouvel endroit ; ensuite ton propre zoom est conservé.
    const spot = inp.atGround && this.player && fix?.ent ? fix.ent : null;
    const spotKey = spot ? `${spot.s}/${spot.p}/${spot.n}` : "";
    const enter = !!spot && spotKey !== this.spotKey, leave = !spot && !!this.spotKey;
    if (enter && !this.spotKey) this.cruiseScale = (this.target ?? this.view).scale;
    this.spotKey = spotKey;
    // Position suivie : les alentours partent de toi, pas du centre du lieu.
    const at = spot && g && this.bodyEnt(g.body);
    this.renderLocal(at ? { n: spot.n, k: "site", s: at.s, p: at.n, x: at.x + g!.x, y: at.y + g!.y, z: at.z + g!.z } : spot);
    if (this.follow && this.player && this.player.sys === this.sys && (enter || leave)) {
      this.view = { ...this.view, cx: this.player.x, cy: this.player.y }; // déjà centré : seul le zoom est animé
      this.target = { cx: this.player.x, cy: this.player.y, scale: enter ? this.footScale(spot!) : this.cruiseScale };
    } else if (this.follow) this.centerOnPlayer(true);
    this.syncHud();
    this.dirty = true;
  }

  // ── Caméra
  private sysEnts(): Ent[] {
    const key = `${this.sys}|${this.cacheAt}|${this.ents.length}`;
    if (key !== this.listKey) {
      this.listKey = key; this.list = this.ents.filter((e) => e.s === this.sys);
      this.names = new Map(this.list.map((e) => [e.n, e]));
    }
    return this.list;
  }
  private fitSystem(instant = false): void {
    const es = this.sysEnts().filter((e) => e.k !== "outpost" && e.k !== "poi" && e.k !== "site" && e.k !== "old");
    if (!es.length || !this.W) return;
    // Cadrage sur la boîte englobante (la carte est souvent plus large que haute).
    const xs = es.map((e) => e.x), ys = es.map((e) => e.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const m = 1.12, pad = 40 * this.px;
    const scale = Math.min((this.W - 2 * pad) / ((x1 - x0) * m || 1), (this.H - 2 * pad) / ((y1 - y0) * m || 1));
    this.fitScale = scale;
    const v = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, scale };
    if (instant) this.view = v; else this.target = v;
    this.dirty = true;
  }
  /** Échelle qui montre l'astre entier, quand la position est suivie près de lui : plus loin, on ne verrait pas le point avancer. */
  private bodyScale(): number | null {
    const g = this.player?.errKm != null ? this.groundPos() : null;
    return g && Math.min(MAX_SCALE, Math.min(this.W, this.H) / 2 / Math.max(500, this.radius(g.body) * 1.35));
  }
  private centerOnPlayer(soft = false): void {
    if (!this.player || this.player.sys !== this.sys) return;
    const scale = soft ? (this.target?.scale ?? this.view.scale) : Math.max(this.view.scale, this.bodyScale() ?? (Math.min(this.W, this.H) / 2) / 3e6);
    this.target = { cx: this.player.x, cy: this.player.y, scale };
  }
  private toScreen(x: number, y: number): [number, number] {
    return [this.W / 2 + (x - this.view.cx) * this.view.scale, this.H / 2 - (y - this.view.cy) * this.view.scale];
  }
  private toWorld(sx: number, sy: number): [number, number] {
    return [this.view.cx + (sx - this.W / 2) / this.view.scale, this.view.cy - (sy - this.H / 2) / this.view.scale];
  }

  // ── Entrées : molette, glisser, pincer, cliquer
  private evPos(e: { clientX: number; clientY: number }): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [(e.clientX - r.left) * (this.W / r.width), (e.clientY - r.top) * (this.H / r.height)];
  }
  private fitScale = 1e-8; // échelle « tout le système » : on ne dézoome pas au-delà de la moitié
  /** Zoom fluide des boutons et du clavier : vers le joueur si on le suit, sinon vers le centre de la vue. */
  private zoomCenter(f: number): void {
    const from = this.target ?? this.view;
    const scale = Math.min(Math.max(from.scale * f, this.fitScale * 0.5), MAX_SCALE);
    this.target = { cx: from.cx, cy: from.cy, scale }; this.dirty = true;
  }
  private zoomAt(sx: number, sy: number, f: number): void {
    const [wx, wy] = this.toWorld(sx, sy);
    const scale = Math.min(Math.max(this.view.scale * f, this.fitScale * 0.5), MAX_SCALE);
    this.view = { scale, cx: wx - (sx - this.W / 2) / scale, cy: wy + (sy - this.H / 2) / scale };
    this.target = null; this.dirty = true;
  }
  private bindInput(): void {
    const c = this.canvas;
    c.addEventListener("wheel", (e) => {
      if (e.ctrlKey) return; // Ctrl + molette = zoom de l'interface
      e.preventDefault();
      const lines = e.deltaMode === 1 ? 33 : 1; // certaines souris comptent en lignes
      const d = Math.max(-240, Math.min(240, e.deltaY * lines));
      const locked = this.follow && this.player?.sys === this.sys; // suivi actif : on zoome sur toi
      const [x, y] = locked ? this.toScreen(this.player!.x, this.player!.y) : this.evPos(e);
      this.zoomAt(x, y, Math.exp(-d * 0.0035));
    }, { passive: false });
    c.addEventListener("pointerdown", (e) => {
      c.setPointerCapture(e.pointerId);
      const p = this.evPos(e); this.pointers.set(e.pointerId, { x: p[0], y: p[1] });
      if (this.pointers.size === 1) this.drag = { x: p[0], y: p[1], cx: this.view.cx, cy: this.view.cy, moved: false };
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), scale: this.view.scale }; this.drag = null;
      }
    });
    c.addEventListener("pointermove", (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const p = this.evPos(e); this.pointers.set(e.pointerId, { x: p[0], y: p[1] });
      if (this.pinch && this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const f = Math.hypot(a.x - b.x, a.y - b.y) / this.pinch.d;
        this.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, (this.pinch.scale * f) / this.view.scale);
        this.follow = false; this.syncHud(); return;
      }
      if (this.drag) {
        const dx = p[0] - this.drag.x, dy = p[1] - this.drag.y;
        if (Math.hypot(dx, dy) > 4 * this.px) { this.drag.moved = true; this.follow = false; this.syncHud(); }
        if (this.drag.moved) {
          this.view = { ...this.view, cx: this.drag.cx - dx / this.view.scale, cy: this.drag.cy + dy / this.view.scale };
          this.target = null; this.dirty = true;
        }
      }
    });
    const end = (e: PointerEvent) => {
      if (!this.pointers.has(e.pointerId)) return;
      const p = this.evPos(e);
      if (this.drag && !this.drag.moved && this.pointers.size === 1) this.pick(p[0], p[1]);
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
      if (this.pointers.size === 0) this.drag = null;
    };
    c.addEventListener("pointerup", end);
    c.addEventListener("pointercancel", end);
    window.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.altKey || !this.onScreen || (e.target as HTMLElement).closest?.("input, select, textarea")) return;
      if (e.key === "+" || e.key === "=") this.zoomCenter(1.6);
      else if (e.key === "-") this.zoomCenter(1 / 1.6);
    });
    c.addEventListener("dblclick", (e) => { const [x, y] = this.evPos(e); this.zoomAt(x, y, 3); });
  }
  private visibleEnts: { e: Ent; x: number; y: number }[] = [];
  private edge: { x: number; y: number; w: number; h: number } | null = null; // flèche cliquable vers le joueur
  /** Flèche au bord de la carte vers le joueur hors champ. Un clic dessus recentre et réactive le suivi. */
  private drawEdge(x: number, y: number): void {
    const { ctx, W, H, px } = this;
    const txt = `${t("TOI")} · ${fmtDist(Math.hypot(x - W / 2, y - H / 2) / this.view.scale)}`;
    ctx.font = `700 ${12 * px}px "Saira Condensed", sans-serif`;
    const w = ctx.measureText(txt).width + 34 * px, h = 22 * px;
    // Cadre utile : sous les boutons du haut, au-dessus de l'échelle et du bas, à gauche des boutons de zoom.
    const l = 12 * px + w / 2, r = W - 62 * px - w / 2, u = 84 * px, d = Math.max(u, H - 74 * px);
    const cx = (l + r) / 2, cy = (u + d) / 2, dx = x - W / 2, dy = y - H / 2;
    const k = Math.min((r - l) / 2 / (Math.abs(dx) || 1), (d - u) / 2 / (Math.abs(dy) || 1));
    const bx = cx + dx * k, by = cy + dy * k, a = Math.atan2(dy, dx), ax = bx - w / 2 + 13 * px;
    ctx.fillStyle = "rgba(20, 12, 2, 0.85)"; ctx.fillRect(bx - w / 2, by - h / 2, w, h);
    ctx.strokeStyle = `rgba(${pal.warnRgb}, 0.7)`; ctx.lineWidth = px; ctx.strokeRect(bx - w / 2, by - h / 2, w, h);
    ctx.save(); ctx.translate(ax, by); ctx.rotate(a); ctx.fillStyle = pal.warn;
    ctx.beginPath(); ctx.moveTo(7 * px, 0); ctx.lineTo(-5 * px, 5 * px); ctx.lineTo(-2 * px, 0); ctx.lineTo(-5 * px, -5 * px); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.fillStyle = pal.warnSoft; ctx.fillText(txt, ax + 13 * px, by + 4 * px);
    this.edge = { x: bx - w / 2, y: by - h / 2, w, h };
  }
  private pick(sx: number, sy: number): void {
    const g = this.edge, m = 6 * this.px;
    if (g && sx > g.x - m && sx < g.x + g.w + m && sy > g.y - m && sy < g.y + g.h + m) {
      this.follow = true; this.selected = null; this.centerOnPlayer(); this.syncHud(); this.dirty = true; return;
    }
    const mine = this.visiblePoints.find((v) => Math.hypot(v.x - sx, v.y - sy) < 12 * this.px), p = mine && this.nav.points.find((o) => o.id === mine.id);
    if (p) { this.nav.to(p); return; }
    let best: Ent | null = null, bd = 16 * this.px;
    for (const v of this.visibleEnts) { const d = Math.hypot(v.x - sx, v.y - sy); if (d < bd) { bd = d; best = v.e; } }
    const again = !!best && best === this.selected; // second clic sur le même astre : on descend à sa surface
    this.selected = best;
    if (best && (best.k === "planet" || best.k === "moon")) {
      this.follow = false;
      const kids = this.sysEnts().filter((e) => e.p === best!.n);
      const r = Math.max(2e4, ...kids.map((k) => Math.hypot(k.x - best!.x, k.y - best!.y))) * 1.4;
      const surface = again ? this.bodyR.get(best.n) : undefined;
      this.target = { cx: best.x, cy: best.y, scale: (Math.min(this.W, this.H) / 2) / (surface ? surface * 1.1 : r) };
    }
    this.syncHud(); this.dirty = true;
  }

  // ── Dessin
  private resize(): void {
    const r = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (W === this.W && H === this.H) return;
    const first = this.W < 2;
    this.canvas.width = W; this.canvas.height = H; this.W = W; this.H = H;
    this.px = W / Math.max(1, this.canvas.clientWidth) || dpr;
    // Champ d'étoiles fixe (graine stable pour éviter le scintillement au redimensionnement).
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    this.stars = Array.from({ length: Math.round((W * H) / (2600 * this.px * this.px)) }, () =>
      ({ x: rnd() * W, y: rnd() * H, r: (rnd() < 0.92 ? 0.6 : 1.3) * this.px, a: 0.15 + rnd() * 0.55 }));
    if (first) {
      this.fitSystem(true);
      // Une cible calculée pendant que la carte n'avait pas de taille (masquée, ou pas encore affichée) est fausse.
      this.target = null; this.inputKey = ""; this.spotKey = "";
    }
    this.dirty = true;
  }

  private frame(t: number): void {
    if (this.W < 2 || !this.onScreen || document.hidden || this.canvas.offsetParent === null) return; // invisible : on ne dessine rien
    if (this.target) {
      const k = 0.18, v = this.view, g = this.target;
      const ls = Math.log(v.scale) + (Math.log(g.scale) - Math.log(v.scale)) * k;
      this.view = { cx: v.cx + (g.cx - v.cx) * k, cy: v.cy + (g.cy - v.cy) * k, scale: Math.exp(ls) };
      if (Math.abs(Math.log(g.scale / this.view.scale)) < 0.002 && Math.hypot(g.cx - this.view.cx, g.cy - this.view.cy) * this.view.scale < 0.5) {
        this.view = g; this.target = null;
      }
      this.dirty = true;
    }
    if (paintTextures(6)) this.dirty = true; // textures des astres, préparées par petits morceaux
    // Au repos, seul le marqueur est animé.
    const moving = !!this.target || !!this.drag || !!this.pinch;
    if (!this.dirty && !this.player) return;
    if (!moving && t - this.lastDraw < 66) return; // ~15 i/s au repos, fluide pendant un déplacement
    this.lastDraw = t; this.dirty = false;
    this.draw(t);
  }
  private lastDraw = 0;
  private onScreen = true;
  private bg: HTMLCanvasElement | null = null; private bgSys = "";
  private list: Ent[] = []; private listKey = ""; private names = new Map<string, Ent>();

  /** Fond (dégradé, nébuleuse, étoiles) dessiné une seule fois par système et par taille. */
  private background(def: (typeof SYSTEMS)[number]): HTMLCanvasElement {
    const { W, H } = this, key = `${def.id}|${W}|${H}|${fond(def.id)}`;
    if (this.bg && this.bgSys === key) return this.bg;
    const c = this.bg ?? document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d")!;
    const base = g.createRadialGradient(W * 0.3, H * 0.2, 0, W * 0.5, H * 0.5, Math.max(W, H));
    const [near, far] = fondCarte(def.id) ?? def.tint;
    base.addColorStop(0, near); base.addColorStop(1, far);
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    const neb = g.createRadialGradient(W * 0.75, H * 0.7, 0, W * 0.75, H * 0.7, Math.max(W, H) * 0.6);
    neb.addColorStop(0, `rgba(${def.glow}, 0.07)`); neb.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = neb; g.fillRect(0, 0, W, H);
    g.fillStyle = "#cfe8ff";
    for (const s of this.stars) { g.globalAlpha = s.a; g.fillRect(s.x, s.y, s.r, s.r); }
    this.bg = c; this.bgSys = key;
    return c;
  }

  /** Astre texturé. Au zoom, seule la partie visible est dessinée, un peu assombrie pour laisser lire les lieux. */
  private body(e: Ent, x: number, y: number, r: number, dim: boolean): void {
    const { ctx, W, H } = this, tex = bodyTexture(e.n, e.x, e.y, r), k = tex.width / (2 * r);
    const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(W, x + r), y1 = Math.min(H, y + r);
    if (x1 <= x0 || y1 <= y0) return;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(tex, (x0 - x + r) * k, (y0 - y + r) * k, (x1 - x0) * k, (y1 - y0) * k, x0, y0, x1 - x0, y1 - y0);
    if (dim) {
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = "rgba(3, 8, 14, 0.2)"; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.restore();
    }
  }

  /**
   * Cercle dont seule la partie visible est tracée. Au fort zoom, un anneau ou une orbite fait des millions de
   * pixels de rayon : le navigateur calculerait tous ses pointillés, même hors de l'écran (plus d'une demi-seconde par image).
   * dash = longueur du motif de pointillés, pour qu'il reste en place quand la carte glisse.
   */
  private circle(cx: number, cy: number, r: number, dash = 0): void {
    const { ctx, W, H } = this;
    if (r < 2 * Math.max(W, H)) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); return; }
    const vx = W / 2 - cx, vy = H / 2 - cy, d = Math.hypot(vx, vy), half = Math.hypot(W, H) / 2 + 4 * this.px;
    const k = half * half - (d - r) * (d - r);
    if (k <= 0) return; // le trait ne passe pas par l'écran
    const da = 2 * Math.asin(Math.min(1, Math.sqrt(k / (4 * r * d))));
    const a0 = (Math.atan2(vy, vx) - da + 2 * Math.PI) % (2 * Math.PI), n = 48;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) { const a = a0 + (2 * da * i) / n; ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
    if (dash) ctx.lineDashOffset = (a0 * r) % dash;
    ctx.stroke();
    if (dash) ctx.lineDashOffset = 0;
  }

  /** Trait pointillé limité à la partie visible, pour la même raison que circle(). */
  private dashedLine(x0: number, y0: number, x1: number, y1: number, dash: number, offset: number): void {
    const { ctx, W, H } = this, m = 10 * this.px, dx = x1 - x0, dy = y1 - y0;
    let a = 0, b = 1; // portion visible, entre 0 (départ) et 1 (arrivée)
    for (const [p, d, max] of [[x0, dx, W], [y0, dy, H]]) {
      if (d === 0) { if (p < -m || p > max + m) return; continue; }
      const u = (-m - p) / d, v = (max + m - p) / d;
      a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v));
    }
    if (a >= b) return;
    ctx.lineDashOffset = (offset + a * Math.hypot(dx, dy)) % dash;
    ctx.beginPath(); ctx.moveTo(x0 + dx * a, y0 + dy * a); ctx.lineTo(x0 + dx * b, y0 + dy * b); ctx.stroke();
  }

  private draw(now: number): void {
    const { ctx, W, H, px } = this;
    const sysDef = SYSTEMS.find((s) => s.id === this.sys)!;
    const sc = this.view.scale;
    ctx.drawImage(this.background(sysDef), 0, 0);

    const es = this.sysEnts();
    const [ox, oy] = this.toScreen(0, 0);
    // Anneaux de distance (UA).
    const step = [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1].find((a) => a * AU / 1000 * sc > 90 * px) ?? 1;
    ctx.save();
    ctx.setLineDash([2 * px, 6 * px]); ctx.lineWidth = px; ctx.strokeStyle = `rgba(${pal.tick}, 0.13)`;
    ctx.font = `${10 * px}px "Saira Condensed", sans-serif`; ctx.fillStyle = "rgba(140, 190, 215, 0.45)";
    // Seulement les anneaux qui passent par l'écran.
    const ringPx = step * AU / 1000 * sc, dStar = Math.hypot(ox - W / 2, oy - H / 2), reach = Math.hypot(W, H) / 2;
    const last = Math.min(Math.floor((dStar + reach) / ringPx), 20000);
    for (let i = Math.max(1, Math.ceil((dStar - reach) / ringPx)); i <= last; i++) {
      const r = i * ringPx;
      this.circle(ox, oy, r, 8 * px);
      ctx.fillText(t("{0} UA", (i * step).toLocaleString(locale())), ox + r * 0.707 + 4 * px, oy - r * 0.707 - 4 * px);
    }
    ctx.restore();

    const labels: { x: number; y: number; w: number; h: number }[] = [];
    const label = (txt: string, x: number, y: number, size: number, color: string, weight = 600, upper = true) => {
      ctx.font = `${weight} ${size * px}px "Saira Condensed", sans-serif`;
      const s = upper ? txt.toUpperCase() : txt;
      const w = ctx.measureText(s).width + 4 * px, h = size * px * 1.2;
      const box = { x: x - 2 * px, y: y - h * 0.8, w, h };
      if (labels.some((b) => b.x < box.x + box.w && box.x < b.x + b.w && b.y < box.y + box.h && box.y < b.y + b.h)) return;
      labels.push(box);
      ctx.fillStyle = "rgba(3, 8, 14, 0.55)"; ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.fillStyle = color; ctx.fillText(s, x, y);
    };
    this.visibleEnts = [];
    const onScreen = (x: number, y: number, m = 40 * px) => x > -m && y > -m && x < W + m && y < H + m;
    const byName = this.names;
    const offsetPx = (e: Ent) => { const p = byName.get(e.p); return p && p.k !== "star" ? Math.hypot(e.x - p.x, e.y - p.y) * sc : Infinity; };

    // Orbites des planètes autour de l'étoile, et des lunes autour de leur planète quand elles sont visibles.
    const playerBody = this.player && this.player.sys === this.sys ? this.player.label : "";
    for (const e of es) {
      if (e.k === "planet" && byName.get(e.p)?.k === "star") {
        const highlight = playerBody === e.n || byName.get(playerBody)?.p === e.n;
        // Au fort zoom, l'orbite devient une ligne quasi droite qui traverse la vue : on l'estompe.
        const rPx = Math.hypot(e.x, e.y) * sc, fade = Math.max(0, Math.min(1, 1 - (rPx / Math.max(W, H) - 3) / 5));
        if (fade <= 0.02) continue;
        ctx.globalAlpha = fade;
        ctx.strokeStyle = highlight ? `rgba(${pal.warnRgb}, 0.45)` : `rgba(${pal.edge}, 0.28)`;
        ctx.lineWidth = (highlight ? 1.6 : 1) * px;
        this.circle(ox, oy, rPx);
        ctx.globalAlpha = 1;
      }
      if (e.k === "moon" && offsetPx(e) > 14 * px) {
        const p = byName.get(e.p)!; const [cx, cy] = this.toScreen(p.x, p.y);
        ctx.strokeStyle = `rgba(${pal.edge}, 0.2)`; ctx.lineWidth = px;
        this.circle(cx, cy, offsetPx(e));
      }
    }

    // Trajectoire quantique.
    if (this.qt && this.names.has(this.qt.dest)) {
      const [ax, ay] = this.toScreen(this.qt.ox, this.qt.oy), [bx, by] = this.toScreen(this.qt.dx, this.qt.dy);
      const [mx, my] = this.player ? this.toScreen(this.player.x, this.player.y) : [bx, by];
      ctx.save(); ctx.lineWidth = 2 * px; ctx.lineCap = "round";
      if (this.qt.hasOrigin) {
        ctx.strokeStyle = `rgba(${pal.warnRgb}, 0.9)`; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(mx, my); ctx.stroke();
        ctx.setLineDash([6 * px, 6 * px]); ctx.strokeStyle = `rgba(${pal.warnRgb}, 0.55)`;
        this.dashedLine(mx, my, bx, by, 12 * px, -t / 40);
      } else {
        // Point de départ inconnu : cercle des positions possibles à la distance restante.
        ctx.setLineDash([4 * px, 6 * px]); ctx.strokeStyle = `rgba(${pal.warnRgb}, 0.45)`;
        this.circle(bx, by, this.qt.remKm * sc, 10 * px);
      }
      ctx.restore();
      ctx.strokeStyle = `rgba(${pal.warnRgb}, 0.9)`; ctx.lineWidth = 1.5 * px;
      ctx.beginPath(); ctx.arc(bx, by, 9 * px, 0, Math.PI * 2); ctx.stroke();
    }

    // Corps célestes et lieux, du plus large au plus précis.
    const order: Kind[] = ["jump", "star", "planet", "moon", "station", "city", "outpost", "poi", "site", "old"];
    for (const k of order) for (const e of es) {
      if (e.k !== k) continue;
      const [x, y] = this.toScreen(e.x, e.y);
      // Un astre à l'échelle peut être visible alors que son centre est hors de l'écran.
      if (!onScreen(x, y, 40 * px + (k === "planet" || k === "moon" ? (this.bodyR.get(e.n) ?? 0) * sc : 0))) continue;
      const off = offsetPx(e);
      const sel = this.selected === e;
      if (k === "star") {
        const g = ctx.createRadialGradient(x, y, 0, x, y, 70 * px);
        g.addColorStop(0, `rgba(${sysDef.glow}, 0.55)`); g.addColorStop(0.25, `rgba(${sysDef.glow}, 0.18)`); g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 70 * px, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = sysDef.star; ctx.shadowColor = sysDef.star; ctx.shadowBlur = 18 * px;
        ctx.beginPath(); ctx.arc(x, y, 9 * px, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
        label(e.n, x + 14 * px, y + 4 * px, 13, sysDef.star, 700);
      } else if (k === "planet") {
        const real = (this.bodyR.get(e.n) ?? 0) * sc, r = Math.max(7 * px, real);
        this.body(e, x, y, r, real > 20 * px);
        ctx.strokeStyle = sel ? pal.warn : `rgba(${pal.tick}, 0.6)`; ctx.lineWidth = (sel ? 2 : 1) * px; this.circle(x, y, r);
        label(e.n, x + 11 * px, y - 8 * px, 14, "#e6f6ff", 700);
      } else if (k === "moon") {
        if (off < 8 * px) continue;
        const real = (this.bodyR.get(e.n) ?? 0) * sc, r = Math.max(4 * px, real);
        this.body(e, x, y, r, real > 20 * px);
        if (sel) { ctx.strokeStyle = pal.warn; ctx.lineWidth = 2 * px; this.circle(x, y, r); }
        label(e.n, x + 7 * px, y - 5 * px, 12, "#b9d4e3", 600);
      } else if (k === "station") {
        if (off < 10 * px) continue;
        const s = 4 * px;
        ctx.fillStyle = sel ? pal.warn : pal.acc;
        ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s, y); ctx.closePath(); ctx.fill();
        if (sc * 4e5 > 60 * px || byName.get(e.p)?.k === "star") label(e.n, x + 7 * px, y + 4 * px, 11, pal.station, 500, false);
      } else if (k === "city") {
        if (off < 10 * px) continue;
        ctx.fillStyle = sel ? pal.warn : pal.city; ctx.fillRect(x - 3 * px, y - 3 * px, 6 * px, 6 * px);
        label(e.n, x + 7 * px, y + 4 * px, 12, pal.citySoft, 600);
      } else if (k === "jump") {
        ctx.strokeStyle = pal.jump; ctx.lineWidth = 2 * px; ctx.shadowColor = pal.jump; ctx.shadowBlur = 10 * px;
        ctx.beginPath(); ctx.arc(x, y, 6 * px, 0, Math.PI * 2); ctx.stroke(); ctx.shadowBlur = 0;
        label(e.n.replace(/ Jump Point$/i, ""), x + 10 * px, y + 4 * px, 11, pal.jumpSoft, 600, false);
      } else if (k === "outpost") {
        if (!this.layers.outpost || off < 24 * px) continue;
        ctx.fillStyle = HALO; ctx.fillRect(x - 2.6 * px, y - 2.6 * px, 5.2 * px, 5.2 * px); // détache le point des textures claires
        ctx.fillStyle = sel ? pal.warn : "#eef4fa"; ctx.fillRect(x - 1.5 * px, y - 1.5 * px, 3 * px, 3 * px);
        if (off > 120 * px) label(e.n, x + 5 * px, y + 3 * px, 10, "#a9bccb", 500, false);
      } else if (k === "poi") {
        if (!this.layers.poi || off < 24 * px) continue;
        const s = 2.8 * px; // triangle : installation, avant-poste abandonné, point remarquable
        ctx.fillStyle = sel ? pal.warn : pal.poi;
        ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s, y + s * 0.8); ctx.lineTo(x - s, y + s * 0.8); ctx.closePath();
        ctx.strokeStyle = HALO; ctx.lineWidth = 2.4 * px; ctx.stroke(); ctx.fill();
        if (off > 120 * px) label(e.n, x + 6 * px, y + 3 * px, 10, "#f0b3be", 500, false);
      } else if (k === "site") {
        if (!this.layers.site || (sc / px < SITE_SCALE && !sel)) continue;
        const s = 2.4 * px; // losange creux : site rattaché à une zone de Nyx I
        ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s, y); ctx.closePath();
        ctx.strokeStyle = HALO; ctx.lineWidth = 3.2 * px; ctx.stroke();
        ctx.strokeStyle = sel ? pal.warn : "#8fe3d0"; ctx.lineWidth = 1.2 * px; ctx.stroke();
        if (sc / px > 3) label(e.n, x + 6 * px, y + 3 * px, 10, "#a9d8cd", 500, false);
      } else if (k === "old") {
        if (!this.layers.old || off < 24 * px) continue;
        ctx.beginPath(); ctx.arc(x, y, 2.6 * px, 0, Math.PI * 2); // cercle creux : relevé ancien
        ctx.strokeStyle = HALO; ctx.lineWidth = 3.4 * px; ctx.stroke();
        ctx.strokeStyle = sel ? pal.warn : pal.old; ctx.lineWidth = 1.2 * px; ctx.stroke();
        if (off > 120 * px) label(placeName(e), x + 6 * px, y + 3 * px, 10, "#cfc38f", 500, false);
      }
      this.visibleEnts.push({ e, x, y });
    }

    this.drawPoints(label);

    // Position importée : réticule, et trait vers le lieu choisi.
    if (this.reading?.sys === this.sys) {
      const [x, y] = this.toScreen(this.reading.x, this.reading.y), e = this.selected;
      if (e && e.s === this.sys) {
        const [ex, ey] = this.toScreen(e.x, e.y);
        ctx.save(); ctx.setLineDash([6 * px, 6 * px]); ctx.lineWidth = 1.5 * px; ctx.strokeStyle = pal.acc;
        this.dashedLine(x, y, ex, ey, 12 * px, 0); ctx.restore();
      }
      if (onScreen(x, y)) {
        const a = 5 * px, b = 13 * px;
        ctx.strokeStyle = pal.acc; ctx.lineWidth = 2 * px;
        ctx.beginPath(); ctx.arc(x, y, 9 * px, 0, Math.PI * 2);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(x + dx * a, y + dy * a); ctx.lineTo(x + dx * b, y + dy * b); }
        ctx.stroke();
        ctx.font = `700 ${12 * px}px "Saira Condensed", sans-serif`;
        const txt = `${t("TA POSITION")} · ${new Date(this.reading.at).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })}`, w = ctx.measureText(txt).width;
        ctx.fillStyle = "rgba(3, 8, 14, 0.8)"; ctx.fillRect(x + 14 * px, y - 27 * px, w + 10 * px, 18 * px);
        ctx.fillStyle = pal.acc; ctx.fillText(txt, x + 19 * px, y - 14 * px);
      }
    }

    // Marqueur du joueur : losange ambre avec onde pulsée ; flèche au bord quand il est hors de la vue.
    this.edge = null;
    const at = this.player && this.player.sys === this.sys ? this.toScreen(this.player.x, this.player.y) : null;
    if (at && !onScreen(at[0], at[1], 0)) this.drawEdge(at[0], at[1]);
    else if (this.player && at) {
      const [x, y] = at;
      const ph = (now % 1800) / 1800;
      ctx.strokeStyle = `rgba(${pal.warnRgb}, ${0.7 * (1 - ph)})`; ctx.lineWidth = 2 * px;
      ctx.beginPath(); ctx.arc(x, y, (10 + ph * 26) * px, 0, Math.PI * 2); ctx.stroke();
      if (this.player.approx) {
        ctx.setLineDash([3 * px, 4 * px]); ctx.strokeStyle = `rgba(${pal.warnRgb}, 0.5)`; ctx.lineWidth = px;
        const err = (this.player.errKm ?? 0) * sc; // cercle des positions possibles, à l'échelle dès qu'il est assez grand
        this.circle(x, y, Math.max(16 * px, err), 7 * px); ctx.setLineDash([]);
        if (err > 16 * px && err < 2 * Math.max(W, H)) { ctx.fillStyle = `rgba(${pal.warnRgb}, 0.08)`; ctx.beginPath(); ctx.arc(x, y, err, 0, Math.PI * 2); ctx.fill(); }
      }
      const s = 7 * px;
      ctx.fillStyle = pal.warn; ctx.shadowColor = pal.warn; ctx.shadowBlur = 14 * px;
      ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s, y); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.font = `700 ${12 * px}px "Saira Condensed", sans-serif`;
      const txt = `${t("TOI")}${this.player.approx ? " ≈" : ""} · ${this.player.label}`;
      const w = ctx.measureText(txt).width;
      ctx.fillStyle = "rgba(20, 12, 2, 0.75)"; ctx.fillRect(x + 12 * px, y + 12 * px, w + 10 * px, 18 * px);
      ctx.fillStyle = pal.warnSoft; ctx.fillText(txt, x + 17 * px, y + 25 * px);
    }

    // Échelle en bas à gauche.
    const units = [1, 2, 5].flatMap((m) => [1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9].map((u) => m * u)).sort((a, b) => a - b);
    const unitKm = units.find((u) => u * sc > 70 * px) ?? 1e9;
    const bw = unitKm * sc;
    ctx.strokeStyle = "rgba(160, 210, 235, 0.7)"; ctx.lineWidth = px;
    ctx.beginPath(); ctx.moveTo(14 * px, H - 34 * px); ctx.lineTo(14 * px + bw, H - 34 * px); ctx.stroke();
    ctx.font = `${11 * px}px "Saira Condensed", sans-serif`; ctx.fillStyle = "rgba(160, 210, 235, 0.8)";
    ctx.fillText(fmtDist(unitKm), 14 * px, H - 40 * px);
  }
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
