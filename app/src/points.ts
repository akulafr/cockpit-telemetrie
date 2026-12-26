// Points personnels du joueur et cap à suivre à la surface d'un astre. Affichage seul : rien n'est envoyé au jeu.
// Les positions sont dans le repère de l'astre, comme les lieux de la carte : elles ne dépendent pas de sa rotation.

/** Position en km depuis le centre de l'astre ; nord = axe z. */
export interface Spot { sys: string; body: string; x: number; y: number; z: number; }
export interface Point extends Spot { id: number; n: string; }
/** Meilleure position connue du joueur, dans le repère des lieux de la carte. errKm : écart possible. */
export interface GroundPos extends Spot { errKm: number; }

export const MAX_NAME = 40;
const MAX_POINTS = 200;
const RAD = Math.PI / 180;

/**
 * Route la plus courte le long de la surface. heading : cap de départ, de 0 (nord) à 360 dans le sens horaire,
 * ou null quand il n'a pas de sens (arrivé, au pôle, ou point aux antipodes).
 */
export function steer(from: Spot, to: Spot): { km: number; heading: number | null } {
  const a = Math.hypot(from.x, from.y, from.z), b = Math.hypot(to.x, to.y, to.z);
  if (!(a > 0 && b > 0) || !Number.isFinite(a + b)) return { km: NaN, heading: null };
  const u = [from.x / a, from.y / a, from.z / a], v = [to.x / b, to.y / b, to.z / b];
  const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const s = Math.hypot(c[0], c[1], c[2]), d = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const km = Math.atan2(s, d) * b; // au sol du point visé : l'altitude du vaisseau ne compte pas
  if (s < 1e-9 || Math.hypot(u[0], u[1]) < 1e-9) return { km, heading: null };
  // Composantes vers l'est et vers le nord de la direction du point.
  const east = u[0] * v[1] - u[1] * v[0], north = v[2] - u[2] * d;
  return { km, heading: (Math.atan2(east, north) / RAD + 360) % 360 };
}

/** Angle à corriger, de -180 (gauche) à 180 (droite). */
export const turn = (current: number, wanted: number): number => ((wanted - current + 540) % 360 + 360) % 360 - 180;

/** Points intermédiaires de la route, en km depuis le centre de l'astre, pour la dessiner. */
export function route(from: Spot, to: Spot, steps = 48): [number, number, number][] {
  const r = Math.hypot(to.x, to.y, to.z), a = Math.hypot(from.x, from.y, from.z);
  const u = [from.x / a, from.y / a, from.z / a], v = [to.x / r, to.y / r, to.z / r];
  const w = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))), s = Math.sin(w);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const k = i / steps, p = s < 1e-9 ? 1 - k : Math.sin((1 - k) * w) / s, q = s < 1e-9 ? k : Math.sin(k * w) / s;
    return [0, 1, 2].map((j) => (u[j] * p + v[j] * q) * r) as [number, number, number];
  });
}

/** Points relus depuis le réglage gardé par l'appareil ; une entrée abîmée est ignorée, pas les autres. */
export function parsePoints(raw: unknown): Point[] {
  const list = (raw as { points?: unknown } | null)?.points;
  if (!Array.isArray(list)) return [];
  return list.filter((p): p is Point => !!p && typeof p.n === "string" && typeof p.sys === "string" && typeof p.body === "string"
    && [p.id, p.x, p.y, p.z].every(Number.isFinite) && Math.hypot(p.x, p.y, p.z) > 0).slice(0, MAX_POINTS);
}
export function addPoint(list: Point[], name: string, at: Spot): Point[] {
  const id = Math.max(0, ...list.map((p) => p.id)) + 1;
  return [...list, { id, n: name.trim().slice(0, MAX_NAME), sys: at.sys, body: at.body, x: at.x, y: at.y, z: at.z }].slice(-MAX_POINTS);
}
