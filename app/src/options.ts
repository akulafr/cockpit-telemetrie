// Fenêtre Options (engrenage de la barre du haut) : langue, thème, fond de carte, seuils d'alerte, mention « non officiel » et lien GitHub.
// Les réglages sont gardés sur chaque appareil.

import { $ } from "./dom";
import { icon } from "./icons";
import { lang, t, type Key } from "./i18n";
import { fond, setFond, setTheme, theme, THEMES } from "./theme";
import { resetSeuils, seuils, setSeuil, type Seuil } from "./seuils";

const CHAMPS: [Seuil, Key][] = [["fuel", "Carburant"], ["shield", "Boucliers"], ["hull", "Coque"], ["hunger", "Faim"], ["thirst", "Soif"]];

/** Boutons de couleur : `attr` distingue le thème du fond de carte. */
const pastilles = (attr: string, current: string, name = (l: Key, _id: string): Key => l): string => THEMES.map(([id, l, c]) =>
  `<button type="button" class="tog" ${attr}="${id}" data-s="${id === current ? "on" : "off"}" aria-pressed="${id === current}"><i style="--p:${c}"></i>${t(name(l, id))}</button>`).join("");

/** Remplit la fenêtre ; à refaire quand la langue change. */
export function drawOptions(): void {
  for (const b of document.querySelectorAll<HTMLElement>("[data-lang]")) b.dataset.s = b.dataset.lang === lang() ? "on" : "off";
  $("opt-themes").innerHTML = pastilles("data-theme-id", theme());
  $("opt-fonds").innerHTML = pastilles("data-fond-id", fond(), (l, id) => (id === "bleu" ? "Origine" : l));
  $("opt-seuils").innerHTML = CHAMPS.map(([k, l]) =>
    `<label>${t(l)} <span class="pw"><input type="number" min="0" max="100" data-seuil="${k}" value="${seuils[k]}" />%</span></label>`).join("");
}

/** `openRepo` : dans l'app Windows, le programme natif ouvre le navigateur ; null ailleurs, le lien suffit. */
export function setupOptions(switchLang: () => void, repaint: () => void, openRepo: () => (() => void) | null): void {
  const b = $("btn-options");
  b.innerHTML = icon("gear");
  b.addEventListener("click", () => { drawOptions(); $("opt").hidden = false; });
  $("opt-close").addEventListener("click", () => { $("opt").hidden = true; });
  for (const l of document.querySelectorAll<HTMLElement>("[data-lang]")) l.addEventListener("click", () => { if (l.dataset.lang !== lang()) switchLang(); });
  $("opt-themes").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-theme-id]");
    if (b) { setTheme(b.dataset.themeId!); drawOptions(); repaint(); }
  });
  $("opt-fonds").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-fond-id]");
    if (b) { setFond(b.dataset.fondId!); drawOptions(); repaint(); }
  });
  $("opt-seuils").addEventListener("change", (e) => {
    const i = e.target as HTMLInputElement, k = i.dataset.seuil as Seuil;
    setSeuil(k, Number(i.value)); i.value = String(seuils[k]);
  });
  $("opt-reset").addEventListener("click", () => { resetSeuils(); drawOptions(); });
  $("opt-repo").addEventListener("click", (e) => { const open = openRepo(); if (open) { e.preventDefault(); open(); } });
}
