// Thèmes de couleurs, choisis dans la fenêtre Options. Les teintes sont dans style.css ; le choix est gardé sur chaque appareil.
// La carte et la boussole sont dessinées sur un canvas, qui ne connaît pas les variables CSS : `pal` leur en donne une copie.

import { $, store, stored } from "./dom";
import type { Key } from "./i18n";

const KEY = "cockpit.theme";
/** Identifiant, nom, couleur de la pastille. */
export const THEMES: [string, Key, string][] = [["bleu", "Bleu", "#4fd1ff"], ["rouge", "Rouge", "#ff5f57"], ["violet", "Violet", "#b794ff"], ["jaune", "Jaune", "#f7e14b"], ["vert", "Vert", "#4fe07f"], ["clair", "Clair", "#ffffff"]];
const root = document.documentElement;

const VARS = { acc: "cyan", station: "station", warn: "amber", warnRgb: "warn-rgb", warnSoft: "warn-soft", edge: "edge-rgb", tick: "tick-rgb",
  poi: "poi", old: "old", city: "city", citySoft: "city-soft", jump: "jump", jumpSoft: "jump-soft" } as const;
/** La boussole, sur le fond des panneaux : la carte a ses propres teintes dans le thème clair. */
const VARS_BOUSSOLE = { compass: "compass", compass2: "compass2", compassTick: "tick-rgb", compassMark: "amber" } as const;
export const pal = {} as Record<keyof typeof VARS | keyof typeof VARS_BOUSSOLE, string>;
function readPal(): void {
  for (const [vars, node] of [[VARS, $("mapsec")], [VARS_BOUSSOLE, root]] as const) {
    const css = getComputedStyle(node);
    for (const [k, v] of Object.entries(vars)) pal[k as keyof typeof pal] = css.getPropertyValue(`--${v}`).trim();
  }
}

export const theme = (): string => root.dataset.theme ?? "bleu";
function apply(id: string): void {
  if (id !== "bleu" && THEMES.some(([k]) => k === id)) root.dataset.theme = id; else delete root.dataset.theme;
  readPal();
}

// Fond de la carte : un réglage par système, le thème n'y touche pas. Sans choix, chaque système a son fond par défaut.
const FOND_KEY = "cockpit.fondcarte";
const FONDS: Record<string, [string, string]> = { bleu: ["#0b1c2e", "#06101a"], rouge: ["#2a1012", "#100708"], violet: ["#1a1030", "#0a0714"], jaune: ["#211d0c", "#0d0c07"], vert: ["#0c2215", "#070e0a"] };
/** Système, nom, et la couleur à laquelle son fond par défaut ressemble : elle n'est pas proposée en double. Puis la pastille de ce fond. */
export const FOND_SYSTEMES: [string, string, string, string][] = [["stanton", "Stanton", "bleu", "#4fd1ff"], ["pyro", "Pyro", "jaune", "#f0b429"], ["nyx", "Nyx", "bleu", "#5b72c9"]];
const fonds: Record<string, string> = {};
/** Couleur choisie pour ce système, ou "" pour celle par défaut. */
export const fond = (sys: string): string => fonds[sys] ?? "";
/** Les thèmes proposés comme fond de carte : pas le clair, la carte reste sombre. */
export const FOND_CHOIX = THEMES.filter(([id]) => id in FONDS);
/** Les deux teintes du dégradé, ou null pour garder celles du système. */
export const fondCarte = (sys: string): [string, string] | null => FONDS[fond(sys)] ?? null;
export function setFond(sys: string, id: string): void {
  if (id in FONDS) fonds[sys] = id; else delete fonds[sys];
  store(FOND_KEY, fonds);
}

export function setTheme(id: string): void {
  apply(id);
  try { localStorage.setItem(KEY, theme()); } catch { /* stockage indisponible */ }
}
export function loadTheme(): void {
  let id = "";
  try { id = localStorage.getItem(KEY) ?? ""; } catch { /* stockage indisponible */ }
  apply(id);
  const v = stored(FOND_KEY);
  for (const [sys] of FOND_SYSTEMES) { const c = v[sys]; if (typeof c === "string" && c in FONDS) fonds[sys] = c; }
}
