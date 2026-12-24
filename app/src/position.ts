type XYZ = readonly [number, number, number];

/** Dans les fichiers du jeu, d'où vient la carte, Pyro est tourné de cet angle autour de l'étoile par rapport à /showlocation.
    Valeur mesurée par Quantum (Sammmy1036) à Stanton Gateway ; Stanton et Nyx n'ont pas d'écart. */
const PYRO_ROTATION = (85.22993 * Math.PI) / 180;

/** Position de /showlocation, en mètres, ramenée dans le repère de la carte. */
export function toMapFrame(sys: string, [x, y, z]: XYZ): [number, number, number] {
  if (sys !== "pyro") return [x, y, z];
  const c = Math.cos(PYRO_ROTATION), s = Math.sin(PYRO_ROTATION);
  return [x * c - y * s, x * s + y * c, z];
}

/** Direction du relevé vers la cible, dans le repère de la carte. */
export function relativePosition(readingMetres: XYZ, targetKm: XYZ): {
  distanceKm: number;
  direction: XYZ | null;
} {
  const x = targetKm[0] - readingMetres[0] / 1000;
  const y = targetKm[1] - readingMetres[1] / 1000;
  const z = targetKm[2] - readingMetres[2] / 1000;
  const distanceKm = Math.hypot(x, y, z);
  if (!Number.isFinite(distanceKm)) throw new RangeError("Non-finite distance");
  return { distanceKm, direction: distanceKm === 0 ? null : [x / distanceKm, y / distanceKm, z / distanceKm] };
}
