// Thèmes de couleurs, choisis dans la fenêtre Options. Les teintes sont dans style.css ; le choix est gardé sur chaque appareil.
// La carte et la boussole sont dessinées sur un canvas, qui ne connaît pas les variables CSS : `pal` leur en donne une copie.

import type { Key } from "./i18n";

const KEY = "cockpit.theme";
/** Identifiant, nom, couleur de la pastille. */
export const THEMES: [string, Key, string][] = [["bleu", "Bleu", "#4fd1ff"], ["rouge", "Rouge", "#ff5f57"], ["violet", "Violet", "#b794ff"], ["jaune", "Jaune", "#f7e14b"], ["vert", "Vert", "#4fe07f"]];
const root = document.documentElement;

const VARS = { acc: "cyan", station: "station", warn: "amber", warnRgb: "warn-rgb", warnSoft: "warn-soft", edge: "edge-rgb", tick: "tick-rgb",
  poi: "poi", old: "old", city: "city", citySoft: "city-soft", jump: "jump", jumpSoft: "jump-soft" } as const;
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

// Fond de la carte : réglage à part, le thème n'y touche pas. « bleu » est le fond d'origine, propre à chaque système.
const FOND_KEY = "cockpit.fondcarte";
const FONDS: Record<string, [string, string]> = { rouge: ["#2a1012", "#100708"], violet: ["#1a1030", "#0a0714"], jaune: ["#211d0c", "#0d0c07"], vert: ["#0c2215", "#070e0a"] };
let fondId = "bleu";
export const fond = (): string => fondId;
/** Les deux teintes du dégradé, ou null pour garder celles du système affiché. */
export const fondCarte = (): [string, string] | null => FONDS[fondId] ?? null;
export function setFond(id: string): void {
  fondId = id in FONDS ? id : "bleu";
  try { localStorage.setItem(FOND_KEY, fondId); } catch { /* stockage indisponible */ }
}

export function setTheme(id: string): void {
  apply(id);
  try { localStorage.setItem(KEY, theme()); } catch { /* stockage indisponible */ }
}
export function loadTheme(): void {
  let id = "";
  try { id = localStorage.getItem(KEY) ?? ""; } catch { /* stockage indisponible */ }
  apply(id);
  try { const v = localStorage.getItem(FOND_KEY) ?? ""; if (v in FONDS) fondId = v; } catch { /* stockage indisponible */ }
}
