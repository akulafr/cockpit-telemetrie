// Position près d'une planète ou d'une lune : rotation des astres, et position estimée en vol entre deux relevés.
//
// Le jeu n'envoie aucune coordonnée. Depuis un point connu (lieu reconnu, arrivée d'un saut, ou /showlocation), la position
// est avancée avec le cap, la vitesse et l'altitude de chaque trame, dans le repère de l'astre : sa rotation n'intervient donc pas.
// Le cap est celui du nez du vaisseau : un déplacement de côté n'est pas vu, d'où une marge d'erreur qui grandit avec le trajet.
// Méthode, marge de 8 % et angles des astres : projet Quantum (Sammmy1036, licence MIT, voir LICENCES-AJOUTS.txt).

import { toMapFrame } from "./position.ts";

export type Vec = [number, number, number];

/** c : centre (km, repère de /showlocation, z = 0) ; r : rayon (km) ; h : durée d'un tour (heures, 0 = immobile) ; a : angle au 1er janvier 2020 (UTC), en degrés.
    Les durées gardent toutes leurs décimales : sur sept ans, la dernière compte pour un quart de degré. */
interface Spin { s: string; c: [number, number]; r: number; h: number; a: number }
const BODIES: Record<string, Spin> = {
  "Aberdeen": { s: "stanton", c: [12905757.636, 40955.551], r: 274, h: 2.5999999, a: 288.916 },
  "ArcCorp": { s: "stanton", c: [18587664.74, -22151916.92], r: 800, h: 3.1099999, a: 178.8556 },
  "Arial": { s: "stanton", c: [12892673.309, -31476.129], r: 344.5, h: 5.51000023, a: 23.7399 },
  "Calliope": { s: "stanton", c: [22398369.308, 37168840.679], r: 240, h: 4.59000015, a: 204.3776 },
  "Cellin": { s: "stanton", c: [-18987611.119, -2709009.661], r: 260, h: 4.44999981, a: 30.6094 },
  "Clio": { s: "stanton", c: [22476728.221, 37091020.074], r: 337.17, h: 3.25, a: 15.3815 },
  "Crusader": { s: "stanton", c: [-18962176.0, -2664960.0], r: 7450.01, h: 5.0999999, a: 242.3534 },
  "Daymar": { s: "stanton", c: [-18930539.54, -2610158.765], r: 295, h: 2.48000002, a: 117.3434 },
  "Euterpe": { s: "stanton", c: [22488109.736, 37081123.565], r: 213, h: 4.28000021, a: 162.5178 },
  "Hurston": { s: "stanton", c: [12850457.093, 0.0], r: 1000, h: 2.48000002, a: 117.5059 },
  "Ita": { s: "stanton", c: [12830194.716, 114913.609], r: 325, h: 4.8499999, a: 233.9257 },
  "Lyria": { s: "stanton", c: [18703607.172, -22121650.134], r: 223, h: 6.42999983, a: 175.3443 },
  "Magda": { s: "stanton", c: [12792686.359, -74464.581], r: 340.83, h: 1.94000006, a: 207.432 },
  "microTech": { s: "stanton", c: [22462085.252, 37185744.965], r: 1000, h: 4.11999989, a: 221.5123 },
  "Wala": { s: "stanton", c: [18379649.31, -22000466.768], r: 283, h: 6.32000017, a: 24.8948 },
  "Yela": { s: "stanton", c: [-19022916.799, -2613996.152], r: 313, h: 1.8200005, a: 2.2255 },
  "Terminus": { s: "pyro", c: [-48118274.994, 48503115.853], r: 285, h: 2.8699999, a: 126.5397 },
  "Vuur": { s: "pyro", c: [-4049984.18, -42648941.419], r: 452.83, h: 5.1599998, a: 113.5726 },
  "Fuego": { s: "pyro", c: [-3780111.838, -42827195.804], r: 465.67, h: 0, a: 274.821 },
  "Fairo": { s: "pyro", c: [-3946426.939, -42879832.783], r: 392.24, h: 5.0799999, a: 353.223 },
  "Adir": { s: "pyro", c: [-3815633.251, -42729087.627], r: 431, h: 2.3699999, a: 280.5211 },
  "Vatra": { s: "pyro", c: [-3889829.129, -42688062.494], r: 365.81, h: 3.4200001, a: 321.7743 },
  "Ignis": { s: "pyro", c: [-3965327.313, -42774792.827], r: 393.17, h: 3.4400001, a: 340.9148 },
  "Pyro IV": { s: "pyro", c: [-3704137.009, -43071659.048], r: 321.4, h: 4.0900002, a: 203.3642 },
  "Bloom": { s: "pyro", c: [-16103893.419, 7587934.808], r: 413.9, h: 5.0300002, a: 200.0997 },
  "Monox": { s: "pyro", c: [6057267.758, -8724928.708], r: 529.5, h: 3.1099999, a: 177.346 },
  "Pyro I": { s: "pyro", c: [-7920919.212, -2386977.493], r: 411.7, h: 2.4200001, a: 346.9605 },
};
const EPOCH = Date.UTC(2020, 0, 1);
const RAD = Math.PI / 180;

/** Rayon connu d'un astre, en km. */
export const bodyRadius = (body: string): number | undefined => BODIES[body]?.r;

function rotZ([x, y, z]: Vec, deg: number): Vec {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD);
  return [x * c - y * s, x * s + y * c, z];
}
function angle(b: Spin, at: number): number {
  return (b.a + (b.h ? (360 * (at - EPOCH)) / 3.6e6 / b.h : 0)) % 360;
}

/** Astre près duquel tombe une position de /showlocation (mètres, repère du jeu), et position dans le repère qui tourne avec lui (km).
    null loin de tout astre dont l'angle est connu. */
export function onBody(sys: string, metres: Vec, at: number): { body: string; local: Vec } | null {
  for (const [body, b] of Object.entries(BODIES)) {
    if (b.s !== sys) continue;
    const rel: Vec = [metres[0] / 1000 - b.c[0], metres[1] / 1000 - b.c[1], metres[2] / 1000];
    if (Math.hypot(...rel) <= b.r * (1 + LEAVE)) return { body, local: rotZ(rel, -angle(b, at)) };
  }
  return null;
}

/** Où se trouve à l'instant `at` un point posé sur un astre : mètres, repère de la carte. null si l'angle de l'astre est inconnu. */
export function placeAt(body: string, local: Vec, at: number): Vec | null {
  const b = BODIES[body];
  if (!b) return null;
  const [x, y, z] = rotZ(local, angle(b, at));
  return toMapFrame(b.s, [(b.c[0] + x) * 1000, (b.c[1] + y) * 1000, z * 1000]);
}

/** Position de Dunboro dans le repère de microTech. Les données de la carte (4.10.3) y sont tournées d'un demi-tour ; celles de la 5.0 ne le sont plus. */
const DUNBORO: Vec = [-735.875, 678.289, 10.806];
/** Demi-tour à appliquer entre le repère de l'astre et celui des lieux de la carte. `dunboro` : ce lieu sur la carte, depuis le centre de microTech. */
export function turned(body: string, dunboro: Vec | null): boolean {
  return body === "microTech" && !!dunboro && dunboro[0] * DUNBORO[0] + dunboro[1] * DUNBORO[1] < 0;
}
export const halfTurn = ([x, y, z]: Vec): Vec => [-x, -y, z];

/** Distance le long de la surface entre deux points d'un même astre de rayon r. */
export function surfaceKm(a: Vec, b: Vec, r: number): number {
  const cross = Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
  return r * Math.atan2(cross, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
}

/** Point atteint depuis `p` en suivant le cap (0 = nord, axe z de l'astre ; 90 = est) sur `km` à la même hauteur. */
export function advance(p: Vec, heading: number, km: number): Vec {
  const r = Math.hypot(...p), flat = Math.hypot(p[0], p[1]);
  if (!r || flat < r * 1e-9) return p; // au pôle, le cap ne veut plus rien dire
  const u = p.map((v) => v / r) as Vec;
  const east: Vec = [-p[1] / flat, p[0] / flat, 0];
  const north: Vec = [-u[2] * east[1], u[2] * east[0], flat / r];
  const h = heading * RAD, a = km / r;
  return u.map((v, i) => r * (v * Math.cos(a) + (north[i] * Math.cos(h) + east[i] * Math.sin(h)) * Math.sin(a))) as Vec;
}

// ───────────────────────── Suivi en vol ─────────────────────────

/** Instruments du vaisseau aux commandes : m/s, mètres, degrés. decoupled : le vaisseau peut glisser ailleurs que vers son nez. */
export interface Flight { speed: number; vspeed: number; altitude: number | null; heading: number; landed: boolean; decoupled?: boolean }
/** angleKm : part de errKm due à l'angle de l'astre, la même pour tous les relevés de /showlocation faits sur lui.
    loose : une partie du trajet s'est faite en découplé, l'écart réel peut donc dépasser errKm. */
export interface Estimate { body: string; local: Vec; errKm: number; angleKm: number; loose: boolean }

const DRIFT = 0.08;        // erreur supposée, en part du trajet
const STEP_MS = 200;       // un calcul toutes les 200 ms suffit
const GAP_MS = 1500;       // au-delà, des trames manquent : on ne devine pas, la marge s'élargit
const KEEP_MS = 10 * 60e3; // vol gardé en mémoire pour rejouer le trajet fait depuis un /showlocation
const MAX_SPEED = 2500;    // m/s : au-delà, ce n'est plus un vol près du sol
const LEAVE = 0.2;         // plus haut que cette part du rayon, le vaisseau a quitté l'astre
const LOST = 0.25;         // marge, en part du rayon, au-delà de laquelle le point ne veut plus rien dire

/** v : plus grande vitesse possible sur ce pas, en m/s, quand les instruments ne la donnent pas. */
interface Step { at: number; ms: number; f: Flight | null; v: number }

export class Tracker {
  private est: (Estimate & { r: number }) | null = null;
  private log: Step[] = [];
  private last: number | null = null;
  private since: number | null = null; // début du trajet connu : première trame, ou dernière rupture (saut, autre astre)
  private lost = 0;  // m/s : vitesse au moment où les instruments ont disparu
  private noAlt = 0; // ms sans altitude : le jeu ne l'envoie que près d'un astre

  get(): Estimate | null { return this.est && { body: this.est.body, local: this.est.local, errKm: this.est.errKm, angleKm: this.est.angleKm, loose: this.est.loose }; }
  /** Le trajet est rompu : la position est perdue, et une copie faite avant ne peut plus la rétablir. */
  drop(at: number): void { this.est = null; this.log = []; this.since = this.last = at; }

  /** Nouveau point connu, valable à l'instant `at` : le trajet fait depuis est rejoué. false, sans rien changer, si ce trajet n'est pas connu en entier. */
  anchor(body: string, r: number, local: Vec, errKm: number, at: number, now = at, angleKm = 0): boolean {
    if (now - at > KEEP_MS || (at < now && (this.since === null || at < this.since))) return false;
    const old = this.est, noAlt = this.noAlt;
    this.est = { body, r, local, errKm, angleKm, loose: false }; this.noAlt = 0;
    for (const s of this.log) if (s.at > at) this.move({ ...s, ms: Math.min(s.ms, s.at - at) }); // seulement la part du pas faite après la copie
    this.check();
    if (this.est) return true;
    this.est = old; this.noAlt = noAlt;
    return false;
  }

  /** À appeler à chaque trame, avec une horloge qui ne recule pas (ms). `f` : null hors des commandes d'un vaisseau. Le point reste alors en place, et la marge
      grandit de `roam` m/s (à pied, en rover) ou de la dernière vitesse connue si le vaisseau volait encore. */
  frame(f: Flight | null, at: number, roam = 0): void {
    if (this.last === null) { this.last = this.since = at; return; }
    if (at - this.last < STEP_MS) return; // y compris une trame en retard
    const ms = at - this.last;
    this.last = at;
    // Trames manquantes : la vitesse était peut-être celle d'avant, pas celle d'après (un vaisseau posé affiche 0).
    const s: Step = { at, ms, f, v: f ? Math.max(f.speed, this.lost) : Math.max(roam, this.lost) };
    if (f) this.lost = f.landed ? 0 : f.speed;
    this.log.push(s);
    while (this.log.length && at - this.log[0].at > KEEP_MS) this.log.shift();
    this.move(s);
  }

  private move({ ms, f, v }: Step): void {
    const e = this.est;
    if (!e) return;
    if (!f) { e.errKm += (v * ms) / 1e6; this.check(); return; }
    if (ms > GAP_MS) e.errKm += (v * (ms - GAP_MS)) / 1e6;
    if (f.speed > MAX_SPEED) e.errKm += (f.speed * Math.min(ms, GAP_MS)) / 1e6; // fin de saut : la direction ne se lit pas dans le cap
    else if (!f.landed) {
      const s = Math.min(ms, GAP_MS) / 1000, km = (Math.sqrt(Math.max(0, f.speed ** 2 - f.vspeed ** 2)) * s) / 1000;
      if (km) { e.local = advance(e.local, f.heading, km); e.errKm += km * DRIFT; e.loose ||= !!f.decoupled; }
    }
    this.noAlt = f.altitude == null ? this.noAlt + ms : 0;
    if (this.noAlt > 5000) { this.est = null; return; }
    if (f.altitude != null) {
      const r = Math.hypot(...e.local), to = e.r + f.altitude / 1000;
      if (to > e.r * (1 + LEAVE)) { this.est = null; return; }
      if (r && to > 0) e.local = e.local.map((v) => (v * to) / r) as Vec;
    }
    this.check();
  }
  private check(): void { if (this.est && this.est.errKm > this.est.r * LOST) this.est = null; }
}
