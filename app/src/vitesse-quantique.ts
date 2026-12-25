// Vitesse pendant un voyage quantique. Le jeu ne la donne pas : sa vitesse de vol reste figée sur celle d'avant le saut.
// Elle est calculée d'après la baisse de la distance restante, avec l'horloge du jeu écrite dans chaque trame.

import type { VehicleQuantumTravel } from "./types";

/** Durée de lissage, et âge au-delà duquel une distance qui ne bouge plus ne dit plus rien. */
const WINDOW_MS = 2000;
/** En dessous, deux mesures sont trop proches pour donner une vitesse. */
const MIN_MS = 400;

let points: { t: number; d: number }[] = [];
let dest = "";

/** Vitesse en m/s ; null tant qu'elle n'est pas calculable. À appeler à chaque trame, voyage ou non. */
export function vitesseQuantique(q: VehicleQuantumTravel | null, t: number): number | null {
  const d = q?.remaining_distance_m;
  if (q?.state !== "traveling" || d == null) { points = []; return null; }
  const id = q.destination?.id ?? "";
  const last = points[points.length - 1];
  // Autre destination, distance qui remonte, horloge qui recule ou longue coupure : on repart de zéro.
  if (last && (id !== dest || d > last.d || t < last.t || t - last.t > 2 * WINDOW_MS)) points = [];
  dest = id;
  if (!points.length || (d < points[points.length - 1].d && t > points[points.length - 1].t)) points.push({ t, d });
  while (points.length > 2 && t - points[1].t >= WINDOW_MS) points.shift();
  const a = points[0], b = points[points.length - 1];
  if (b.t - a.t < MIN_MS || t - b.t > WINDOW_MS) return null;
  return ((a.d - b.d) * 1000) / (b.t - a.t);
}
