// Thèmes de couleurs, choisis dans la fenêtre Options. Les teintes sont dans style.css ; le choix est gardé sur chaque appareil.
// La carte et la boussole sont dessinées sur un canvas, qui ne connaît pas les variables CSS : `pal` leur en donne une copie.

import type { Key } from "./i18n";

const KEY = "cockpit.theme";
/** Identifiant, nom, couleur de la pastille. */
export const THEMES: [string, Key, string][] = [["bleu", "Bleu", "#4fd1ff"], ["rouge", "Rouge", "#ff5f57"], ["violet", "Violet", "#b794ff"], ["jaune", "Jaune", "#f7e14b"], ["vert", "Vert", "#4fe07f"]];
const root = document.documentElement;

const VARS = { acc: "cyan", station: "station", warn: "amber", warnRgb: "warn-rgb", warnSoft: "warn-soft", edge: "edge-rgb", tick: "tick-rgb",
  poi: "poi", old: "old", city: "city", citySoft: "city-soft", jump: "jump", jumpSoft: "jump-soft", map1: "map1", map2: "map2" } as const;
export const pal = {} as Record<keyof typeof VARS, string>;
function readPal(): void {
  const css = getComputedStyle(root);
  for (const [k, v] of Object.entries(VARS)) pal[k as keyof typeof VARS] = css.getPropertyValue(`--${v}`).trim();
}

export const theme = (): string => root.dataset.theme ?? "bleu";
function apply(id: string): void {
  if (id !== "bleu" && THEMES.some(([k]) => k === id)) root.dataset.theme = id; else delete root.dataset.theme;
  readPal();
}
export function setTheme(id: string): void {
  apply(id);
  try { localStorage.setItem(KEY, theme()); } catch { /* stockage indisponible */ }
}
export function loadTheme(): void {
  let id = "";
  try { id = localStorage.getItem(KEY) ?? ""; } catch { /* stockage indisponible */ }
  apply(id);
}
