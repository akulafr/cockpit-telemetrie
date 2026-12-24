// Fenêtre Options (engrenage de la barre du haut) : langue, seuils d'alerte, mention « non officiel » et lien GitHub.
// Les réglages sont gardés sur chaque appareil.

import { $ } from "./dom";
import { drawAlertes } from "./alertes";
import { icon } from "./icons";
import { lang, t, type Key } from "./i18n";
import { resetSeuils, seuils, setSeuil, type Seuil } from "./seuils";

const CHAMPS: [Seuil, Key][] = [["fuel", "Carburant"], ["shield", "Boucliers"], ["hull", "Coque"], ["hunger", "Faim"], ["thirst", "Soif"]];

/** Remplit la fenêtre ; à refaire quand la langue change. */
export function drawOptions(): void {
  for (const b of document.querySelectorAll<HTMLElement>("[data-lang]")) b.dataset.s = b.dataset.lang === lang() ? "on" : "off";
  $("opt-seuils").innerHTML = CHAMPS.map(([k, l]) =>
    `<label>${t(l)} <span class="pw"><input type="number" min="0" max="100" data-seuil="${k}" value="${seuils[k]}" />%</span></label>`).join("");
  drawAlertes();
}

/** `openRepo` : dans l'app Windows, le programme natif ouvre le navigateur ; null ailleurs, le lien suffit. */
export function setupOptions(switchLang: () => void, openRepo: () => (() => void) | null): void {
  const b = $("btn-options");
  b.innerHTML = icon("gear");
  b.addEventListener("click", () => { drawOptions(); $("opt").hidden = false; });
  $("opt-close").addEventListener("click", () => { $("opt").hidden = true; });
  for (const l of document.querySelectorAll<HTMLElement>("[data-lang]")) l.addEventListener("click", () => { if (l.dataset.lang !== lang()) switchLang(); });
  $("opt-seuils").addEventListener("change", (e) => {
    const i = e.target as HTMLInputElement, k = i.dataset.seuil as Seuil;
    setSeuil(k, Number(i.value)); i.value = String(seuils[k]);
  });
  $("opt-reset").addEventListener("click", () => { resetSeuils(); drawOptions(); });
  $("opt-repo").addEventListener("click", (e) => { const open = openRepo(); if (open) { e.preventDefault(); open(); } });
}
