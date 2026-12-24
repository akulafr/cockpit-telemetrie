// Panneau des armes du vaisseau.
// Le jeu envoie, par arme : nom, alimentée, prête à tirer, dans le groupe actif ; et les leurres et brouilleurs restants.
// Il n'envoie ni munitions, ni chaleur, ni nombre de missiles, ni cible : rien de tout cela n'est affiché.

import { escapeHtml, html, show, state, text } from "./dom";
import { t } from "./i18n";
import type { WeaponsFrame } from "./types";

export const armesHtml = (): string => `
  <div class="panel arms" data-k="arm" hidden>
    <h2>${t("Armes")} <small class="tag" data-k="arm.preset"></small></h2>
    <div class="armtop"><b data-k="arm.ready"></b><span data-k="arm.label"></span><i></i><span class="chip" data-k="arm.gimbal">${t("CARDANS BLOQUÉS")}</span><span class="chip" data-k="arm.stagger">${t("TIR ALTERNÉ")}</span></div>
    <ul class="armlist" data-k="arm.list"></ul>
    <div class="cells two">
      <div class="cell" data-k="arm.decoy.c"><span>${t("Leurres")}</span><b data-k="arm.decoy"></b></div>
      <div class="cell" data-k="arm.noise.c"><span>${t("Brouillage")}</span><b data-k="arm.noise"></b></div>
    </div>
  </div>`;

// Classes vérifiées sur https://api.star-citizen.wiki/items/omnisky-vi-cannon
// et les fiches des autres modèles. Chaque liste va de S1 à S6.
const canonsLaser = new Map([
  ["AMRS", ["Omnisky III", "Omnisky VI", "Omnisky IX", "Omnisky XII", "Omnisky XV", "Omnisky XVIII"]],
  ["BEHR", ["M3A", "M4A", "M5A", "M6A", "M7A", "M8A"]],
  ["ESPR", ["Lightstrike I", "Lightstrike II", "Lightstrike III", "Lightstrike IV", "Lightstrike V", "Lightstrike VI"]],
]);

// Une instance peut porter un identifiant numérique après la taille.
function modeleArme(name: string): string {
  return name.trim().replace(/([_ ]S\d+)[_ ]\d{10,}$/, "$1");
}

/** Le jeu envoie parfois l'identifiant interne au lieu du nom : « APAR_BallisticScatterGun_S1 » devient « Ballistic Scatter Gun · S1 ».
    Un nom lisible conserve son libellé et sa taille. */
export function nomArme(name: string): string {
  const modele = modeleArme(name);
  const canon = /^([A-Z]{4})_LaserCannon_S([1-6])$/i.exec(modele);
  if (canon) {
    const nom = canonsLaser.get(canon[1].toUpperCase())?.[Number(canon[2]) - 1];
    if (nom) return `${nom} · S${canon[2]}`;
  }
  const m = /^[A-Z]{3,4}_(\w+?)(?:_S(\d+))?$/.exec(modele);
  if (!m) return modele.replace(/(?: ·)? S(\d+)$/, " · S$1");
  const mots = m[1].replace(/_+/g, " ").replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2").trim();
  return m[2] ? `${mots} · S${m[2]}` : mots;
}

/** Le jeu envoie-t-il de quoi remplir le panneau ? */
export const armed = (w: WeaponsFrame): boolean => w.weapons.length > 0 || w.countermeasures.length > 0;
export function renderArmes(w: WeaponsFrame, on: boolean): void {
  show("arm", on);
  if (!on) return;
  text("arm.preset", w.preset_name || t("Groupe {0}", w.preset_index + 1));
  // Le compte porte sur le groupe actif, ou sur toutes les armes si le jeu n'en désigne aucune.
  const inGroup = w.weapons.filter((x) => x.contained_in_preset), counted = inGroup.length ? inGroup : w.weapons;
  const ready = counted.filter((x) => x.ready_to_fire).length;
  text("arm.ready", `${ready} / ${counted.length}`);
  text("arm.label", t(inGroup.length ? "prêtes au tir" : "armes prêtes"));
  state("arm.ready", counted.length && ready === counted.length ? "on" : ready ? "warn" : "off");
  show("arm.gimbal", w.settings.gimbals_locked); show("arm.stagger", w.settings.staggered_fire);

  // Conserver l'ordre du flux, même quand le groupe actif change.
  html("arm.list", w.weapons.map((x, index) => {
    const used = !inGroup.length || x.contained_in_preset;
    const s = x.ready_to_fire ? "on" : x.is_powered ? "wait" : "off";
    const label = t(s === "on" ? "Prête à tirer" : s === "wait" ? "Alimentée, pas prête" : "Non alimentée");
    return `<li${used ? "" : ' class="idle"'}><em>#${index + 1}</em><span>${escapeHtml(nomArme(x.name))}</span><u><i data-s="${s}" title="${label}"></i></u></li>`;
  }).join(""));

  for (const [k, type] of [["arm.decoy", "Decoy"], ["arm.noise", "Noise"]] as const) {
    const pods = w.countermeasures.filter((c) => c.cm_type === type), left = pods.reduce((s, c) => s + c.amount, 0);
    show(`${k}.c`, pods.length > 0);
    text(k, String(left)); state(k, left === 0 ? "critical" : left <= 5 ? "warning" : "");
  }
}
