// Distances affichées : m, km, puis Mm et Gm comme dans le jeu, ou millions de km au choix dans les Options. Le choix est gardé sur chaque appareil.

import { store, stored } from "./dom";
import { locale, t } from "./i18n";

const KEY = "cockpit.distances";
let gm = stored(KEY).unit !== "km";

/** `fixe` : décimales toujours écrites, pour une valeur qui défile. */
export function distance(m: number, fixe = false): string {
  const v = Math.max(0, m), n = (x: number, max: number, min = 0) => x.toLocaleString(locale(), { maximumFractionDigits: max, minimumFractionDigits: min });
  if (v < 1e3) return `${n(v, 0)} m`;
  if (v < 1e6) return `${n(v / 1e3, 1, 1)} km`;
  if (gm) return v < 1e9 ? `${n(v / 1e6, 2, fixe ? 2 : 0)} Mm` : `${n(v / 1e9, 2, fixe ? 2 : 0)} Gm`;
  if (v < 999_999_500) return `${n(v / 1e3, 0)} km`;
  const d = v < 1e10 ? 2 : 1;
  return t("{0} M km", n(v / 1e9, d, fixe ? d : 0));
}

/** Boutons km / Gm de la fenêtre Options. */
export function setupDistance(repaint: () => void): void {
  const all = document.querySelectorAll<HTMLElement>("[data-unit]");
  const draw = () => { for (const b of all) { const on = (b.dataset.unit === "gm") === gm; b.dataset.s = on ? "on" : "off"; b.setAttribute("aria-pressed", String(on)); } };
  for (const b of all) b.addEventListener("click", () => { gm = b.dataset.unit === "gm"; store(KEY, { unit: gm ? "gm" : "km" }); draw(); repaint(); });
  draw();
}
