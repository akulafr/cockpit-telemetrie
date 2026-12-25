// Fenêtre Options (engrenage de la barre du haut) : langue, thème, fond de carte, seuils d'alerte, mention « non officiel » et lien GitHub.
// Les réglages sont gardés sur chaque appareil.

import { $ } from "./dom";
import { icon } from "./icons";
import { lang, t, type Key } from "./i18n";
import { fond, FOND_CHOIX, FOND_SYSTEMES, apparence, MODES, setFond, setTheme, theme, THEMES } from "./theme";
import { resetSeuils, seuils, setSeuil, type Seuil } from "./seuils";

const CHAMPS: [Seuil, Key][] = [["fuel", "Carburant"], ["shield", "Boucliers"], ["hull", "Coque"], ["hunger", "Faim"], ["thirst", "Soif"]];

/** Remplit la fenêtre ; à refaire quand la langue change. */
export function drawOptions(): void {
  for (const b of document.querySelectorAll<HTMLElement>("[data-lang]")) b.dataset.s = b.dataset.lang === lang() ? "on" : "off";
  const on = (b: boolean) => `data-s="${b ? "on" : "off"}" aria-pressed="${b}"`;
  $("opt-modes").innerHTML = MODES.map(([id, l]) => `<button type="button" class="tog" data-mode-id="${id}" ${on(id === apparence())}>${t(l)}</button>`).join("");
  $("opt-themes").innerHTML = THEMES.map(([id, l, c]) =>
    `<button type="button" class="tog" data-theme-id="${id}" ${on(id === theme())}><i style="--p:${c}"></i>${t(l)}</button>`).join("");
  // Une ligne par système : « Défaut », puis les autres couleurs en pastilles (leur nom au survol).
  $("opt-fonds").innerHTML = FOND_SYSTEMES.map(([sys, name, like, dot]) => `<div class="themes" role="group" aria-label="${name}"><span>${name}</span>${
    [...FOND_CHOIX].sort((a, b) => Number(b[0] === like) - Number(a[0] === like)).map(([id, l, c]) => { const v = id === like ? "" : id;
      return `<button type="button" class="tog" data-fond-sys="${sys}" data-fond-id="${v}" title="${t(v ? l : "Défaut")}" aria-label="${name} : ${t(v ? l : "Défaut")}" ${on(fond(sys) === v)}><i style="--p:${v ? c : dot}"></i>${v ? "" : t("Défaut")}</button>`; }).join("")}</div>`).join("");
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
  $("opt-modes").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-mode-id]");
    if (b) { setTheme(theme(), b.dataset.modeId!); drawOptions(); repaint(); }
  });
  $("opt-themes").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-theme-id]");
    if (b) { setTheme(b.dataset.themeId!, apparence()); drawOptions(); repaint(); }
  });
  $("opt-fonds").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-fond-sys]");
    if (b) { setFond(b.dataset.fondSys!, b.dataset.fondId!); drawOptions(); repaint(); }
  });
  $("opt-seuils").addEventListener("change", (e) => {
    const i = e.target as HTMLInputElement, k = i.dataset.seuil as Seuil;
    setSeuil(k, Number(i.value)); i.value = String(seuils[k]);
  });
  $("opt-reset").addEventListener("click", () => { resetSeuils(); drawOptions(); });
  $("opt-repo").addEventListener("click", (e) => { const open = openRepo(); if (open) { e.preventDefault(); open(); } });
}
