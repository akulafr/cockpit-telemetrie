// Grottes de Stanton, Pyro et Nyx I, et halls de guilde de Nyx I (Star Citizen 5.0).
//
// Source : public/map-sites.json du projet starorg-lab (voidput), extrait des fichiers du jeu, propriété de Cloud
// Imperium Games. Le fichier est téléchargé par l'app puis gardé en cache ; il n'est pas inclus dans ce dépôt.
//
// Les deux sources ne tournent pas les astres de la même façon (Pyro : 85° d'écart ; microTech : 180° selon la version
// du jeu). L'angle est donc recalculé à chaque chargement, à partir de lieux nommés présents des deux côtés.

import type { Ent } from "./starmap";
import type { Key } from "./i18n";

const URL_SITES = "https://raw.githubusercontent.com/voidput/starorg-lab/main/public/map-sites.json";
const CACHE = "cockpit.caves.v1";

/** Astre de la source : nom sur la carte, puis lieux repères et leur longitude en degrés dans la source. */
const BODIES: Record<string, readonly [name: string, marks: readonly (readonly [string, number])[]]> = {
  Stanton1: ["Hurston", [["HDRSO-Tillman", -136.72], ["HDRSO-Walker", -127.53], ["HDRSO-Hosley", -170.04]]],
  Stanton1a: ["Arial", [["Smokestack", -154.70], ["HDMS-Lathan", 5.67], ["Coven", 64.74]]],
  Stanton1b: ["Aberdeen", [["The Grove", 137.75], ["HDMS-Norgaard", 125.94], ["Boondoggle", -54.82]]],
  Stanton1c: ["Magda", [["HDMS-Hahn", -116.76], ["Gonzo", -15.40], ["HDMS-Perlman", 116.04]]],
  Stanton1d: ["Ita", [["HDMS-Ryder", -123.73], ["The Shades", 54.05], ["Thimblerig", -145.66]]],
  Stanton2a: ["Cellin", [["Ashburn Channel Aid Shelter", -89.33], ["Security Post Chilad", -152.62], ["Security Post Birbari", -127.94]]],
  Stanton2b: ["Daymar", [["Security Post Dawu", -61.89], ["Nuen Waste Management", 93.69], ["Security Post Erden", -67.00]]],
  Stanton2c: ["Yela", [["Deakins Research Outpost", -42.24], ["Talarine Divide Aid Shelter", 93.91], ["Mainline", 102.79]]],
  Stanton3a: ["Lyria", [["ArcCorp Security Post 011", 158.51], ["Balto's Blind", -111.20], ["Shubin Processing Facility SPAL-9", -49.05]]],
  Stanton3b: ["Wala", [["ArcCorp Security Post 087", 43.10], ["ArcCorp Mining Area 045", 177.14], ["ArcCorp Security Post 066", -163.82]]],
  Stanton4: ["microTech", [["Dunboro", -42.67], ["microTech Logistics Depot S4LD01", -152.13], ["Calhoun Pass Emergency Shelter", 159.66]]],
  Stanton4a: ["Calliope", [["Shubin Processing Facility SPMC-3", -2.74], ["Shubin Processing Facility SPMC-5", 163.85], ["MT SecurityCenter 6EE-GVH-9", 129.93]]],
  Stanton4b: ["Clio", [["Rayari McGrath Research Outpost", -165.26], ["Tremonte", -57.76], ["Rayari Cantwell Research Outpost", 135.25]]],
  Stanton4c: ["Euterpe", [["Adair's Retreat", 140.83], ["Shanks", -1.23], ["Devlin Scrap & Salvage", 85.97]]],
  Pyro1: ["Pyro I", [["Gray Gardens Depot", 77.18], ["Stag's Rut", 79.21], ["Lazarus Transport Hub Phoenix-II", 25.53]]],
  Pyro2: ["Monox", [["Arid Reach", 5.46], ["Ostler's Claim", -91.33], ["Yang's Place", -100.34]]],
  Pyro3: ["Bloom", [["Windfall", -156.98], ["Narena's Rest", 77.50], ["The Golden Riviera", 73.03]]],
  Pyro4: ["Pyro IV", [["Farro Data Center I", -117.72], ["Farro Data Center VI", -10.95], ["Farro Data Center V", 19.04]]],
  Pyro5a: ["Ignis", [["Kabir's Post", 28.89], ["Ashland", 99.77]]],
  Pyro5b: ["Vatra", [["Seer's Canyon", -9.22]]],
  Pyro5c: ["Adir", [["Prophet's Peak", 149.31]]],
  Pyro5d: ["Fairo", [["Feo Canyon Depot", 125.85]]],
  Pyro5e: ["Fuego", []],
  Pyro5f: ["Vuur", []],
  Pyro6: ["Terminus", [["Blackrock Exchange", 52.73], ["Scarper's Turn", 86.84], ["Last Landings", 97.33]]],
  Nyx1: ["Nyx I", []],
};
const TYPES: readonly [RegExp, Key][] = [
  [/^Rock cave/, "Grotte rocheuse"], [/^Sand cave/, "Grotte de sable"], [/^Acidic cave/, "Grotte acide"], [/^Cave/, "Grotte"],
];

/** Grotte : code de l'astre, type (rang dans TYPES), x, y, z en km dans le repère de la source. */
type Row = [body: string, type: number, x: number, y: number, z: number];
export interface Caves { at: number; rows: Row[]; guilds: string[]; }

export function readCaves(): Caves | null {
  try { const c = JSON.parse(localStorage.getItem(CACHE) ?? "null"); return c && Array.isArray(c.rows) && Array.isArray(c.guilds) ? c : null; }
  catch { return null; }
}

function compact(raw: { bodies?: Record<string, { sites?: unknown }> }): Omit<Caves, "at"> {
  const rows: Row[] = [], guilds: string[] = [], km = (v: number) => Math.round(v / 100) / 10;
  for (const [body, v] of Object.entries(raw.bodies ?? {})) {
    if (!BODIES[body] || !Array.isArray(v?.sites)) continue;
    for (const s of v.sites) {
      const l = s?.loc, n = s?.n;
      if (typeof n !== "string" || !Array.isArray(l) || l.length !== 3 || !l.every(Number.isFinite)) continue;
      if (s.gh) guilds.push(n);
      const type = s.c === "cave" ? TYPES.findIndex(([re]) => re.test(n)) : -1;
      if (type >= 0) rows.push([body, type, km(l[0]), km(l[1]), km(l[2])]);
    }
  }
  return { rows, guilds };
}
/** Un échec n'empêche jamais la carte de s'afficher : on garde les dernières données connues. */
export async function downloadCaves(): Promise<void> {
  try {
    const r = await fetch(URL_SITES, { cache: "no-store" });
    if (!r.ok) return;
    const c = compact(await r.json());
    if (c.rows.length) localStorage.setItem(CACHE, JSON.stringify({ at: Date.now(), ...c }));
  } catch { /* hors ligne, fichier déplacé ou cache plein */ }
}

const wrap = (d: number) => ((d % 360) + 540) % 360 - 180; // ramène un angle entre -180 et 180
/** Angle partagé par la majorité des mesures, ou null si elles se contredisent. */
function agree(angles: number[]): number | null {
  for (const a of angles) if (angles.filter((b) => Math.abs(wrap(a - b)) < 1).length * 2 > angles.length) return a;
  return null;
}
/** Angle, en degrés, à ajouter aux longitudes de la source pour chaque astre de la carte. */
export function rotations(ents: Ent[]): Map<string, number> {
  const bodies = new Map(ents.filter((e) => e.k === "planet" || e.k === "moon").map((b) => [b.n, b]));
  const out = new Map<string, number>(), bySys = new Map<string, number[]>();
  for (const [name, marks] of Object.values(BODIES)) {
    const b = bodies.get(name); if (!b) continue;
    const a = agree(marks.flatMap(([n, lon]) => {
      const e = ents.find((o) => o.n === n && o.p === name && o.s === b.s);
      return e ? [wrap(Math.atan2(e.y - b.y, e.x - b.x) * 180 / Math.PI - lon)] : [];
    }));
    if (a === null) continue;
    out.set(name, a); bySys.set(b.s, [...(bySys.get(b.s) ?? []), a]);
  }
  // Fuego et Vuur n'ont aucun lieu nommé : ils suivent les autres astres de Pyro. Sans accord, leurs grottes sont omises.
  for (const [name] of Object.values(BODIES)) {
    const b = bodies.get(name); if (!b || out.has(name)) continue;
    const a = b.s === "nyx" ? 0 : agree(bySys.get(b.s) ?? []); // Nyx I : même repère que les autres lieux de la planète (Quantum)
    if (a !== null) out.set(name, a);
  }
  return out;
}
export const turn = (x: number, y: number, deg: number): [number, number] => {
  const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
  return [x * c - y * s, x * s + y * c];
};
export function caveEnts(ents: Ent[], rot: Map<string, number>): Ent[] {
  const bodies = new Map(ents.filter((e) => e.k === "planet" || e.k === "moon").map((b) => [b.n, b]));
  return (readCaves()?.rows ?? []).flatMap(([code, type, x, y, z]): Ent[] => {
    const name = BODIES[code]?.[0], b = bodies.get(name), a = rot.get(name), kind = TYPES[type]?.[1];
    if (!b || a === undefined || !kind) return [];
    const [rx, ry] = turn(x, y, a);
    return [{ n: kind, k: "cave", s: b.s, p: b.n, x: b.x + rx, y: b.y + ry, z: b.z + z, t: "Grotte" }];
  });
}
