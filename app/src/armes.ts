// Panneau des armes du vaisseau.
// Le jeu envoie, par arme : nom, alimentée, prête à tirer, dans le groupe actif ; et les leurres et brouilleurs restants.
// Il n'envoie ni munitions, ni chaleur, ni nombre de missiles, ni cible : rien de tout cela n'est affiché.

import { escapeHtml, html, show, state, text } from "./dom";
import { t } from "./i18n";
import catalogue from "./catalogue-armes.json";
import type { WeaponsFrame } from "./types";

export const armesHtml = (): string => `
  <div class="panel arms" data-k="arm" hidden>
    <h2>${t("Armes")} <small class="tag" data-k="arm.preset"></small></h2>
    <small class="micro" data-k="arm.label"></small>
    <div class="armtop"><b data-k="arm.ready"></b><i></i><span class="chip" data-k="arm.gimbal">${t("CARDANS BLOQUÉS")}</span><span class="chip" data-k="arm.stagger">${t("TIR ALTERNÉ")}</span></div>
    <small class="armnotice" data-k="arm.notice" hidden>${t("Alerte du système d'armes · cause inconnue")}</small>
    <ul class="armlist" data-k="arm.list"></ul>
    <div class="cells two">
      <div class="cell" data-k="arm.decoy.c"><span>${t("Leurres")}</span><b data-k="arm.decoy"></b></div>
      <div class="cell" data-k="arm.noise.c"><span>${t("Brouillage")}</span><b data-k="arm.noise"></b></div>
    </div>
  </div>`;

// La classe complète conserve le fabricant et les variantes de série.
const nomsArmes = new Map(Object.entries(catalogue.armes));

/** Cherche le modèle exact, puis rend lisible une classe inconnue. */
export function nomArme(name: string): string {
  const brut = name.trim();
  const classe = brut.replace(/[_ ]\d{10,}$/, "");
  // Un numéro d'instance plus court n'est retiré que si le reste est une classe connue.
  const nom = nomsArmes.get(brut.toLowerCase()) ?? nomsArmes.get(classe.toLowerCase()) ?? nomsArmes.get(brut.replace(/[_ ]\d+$/, "").toLowerCase());
  if (nom) return nom;
  // Sans correspondance, ne pas tronquer les références commerciales numériques.
  const modele = /[_ ]S\d+$/i.test(classe) ? classe : brut;
  const m = /^[A-Z]{3,4}_(\w+?)(?:_S(\d+))?$/.exec(modele);
  if (!m) return modele.replace(/(?: ·)? S(\d+)$/, " · S$1");
  const mots = m[1].replace(/_+/g, " ").replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2").trim();
  return m[2] ? `${mots} · S${m[2]}` : mots;
}

/** Le jeu envoie-t-il de quoi remplir le panneau ? */
export const armed = (w: WeaponsFrame): boolean => w.weapons.length > 0 || w.countermeasures.length > 0;
export function renderArmes(w: WeaponsFrame, on: boolean, warning = false): void {
  show("arm", on);
  if (!on) return;
  text("arm.preset", w.preset_name || t("Groupe {0}", w.preset_index + 1));
  // Le compte porte sur le groupe actif, ou sur toutes les armes si le jeu n'en désigne aucune.
  const inGroup = w.weapons.filter((x) => x.contained_in_preset), counted = inGroup.length ? inGroup : w.weapons;
  const ready = counted.filter((x) => x.ready_to_fire).length;
  show("arm.notice", warning && counted.length > 0 && ready === counted.length);
  text("arm.ready", `${ready} / ${counted.length}`);
  text("arm.label", t(inGroup.length ? "prêtes au tir" : "armes prêtes"));
  state("arm.ready", counted.length && ready === counted.length ? "on" : ready ? "warn" : "off");
  show("arm.gimbal", w.settings.gimbals_locked); show("arm.stagger", w.settings.staggered_fire);

  // Conserver l'ordre du flux, même quand le groupe actif change.
  html("arm.list", w.weapons.map((x, index) => {
    const used = !inGroup.length || x.contained_in_preset;
    const s = x.ready_to_fire ? "on" : x.is_powered ? "wait" : "off";
    const label = t(s === "on" ? "Prête à tirer" : s === "wait" ? "Alimentée, pas prête" : "Non alimentée");
    const mot = t(s === "on" ? "Prête" : s === "wait" ? "Pas prête" : "Éteinte");
    return `<li${used ? "" : ' class="idle"'}><em>${String(index + 1).padStart(2, "0")}</em><span>${escapeHtml(nomArme(x.name))}</span><u data-s="${s}" title="${label}">${s === "on" ? "✓ " : ""}${mot}</u></li>`;
  }).join(""));

  for (const [k, type] of [["arm.decoy", "Decoy"], ["arm.noise", "Noise"]] as const) {
    const pods = w.countermeasures.filter((c) => c.cm_type === type), left = pods.reduce((s, c) => s + c.amount, 0);
    show(`${k}.c`, pods.length > 0);
    text(k, String(left)); state(k, left === 0 ? "critical" : left <= 5 ? "warning" : "");
  }
}
