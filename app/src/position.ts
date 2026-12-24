type XYZ = readonly [number, number, number];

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
