// Panneau des armes du vaisseau.
// Le jeu envoie, par arme : nom, alimentée, prête à tirer, dans le groupe actif ; et les leurres et brouilleurs restants.
// Il n'envoie ni munitions, ni chaleur, ni nombre de missiles, ni cible : rien de tout cela n'est affiché.

import { escapeHtml, html, show, state, text } from "./dom";
import { t } from "./i18n";
import type { WeaponsFrame } from "./types";

const ROWS = 5; // au-delà, les modèles suivants sont résumés sur une ligne : la carte garde sa place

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

// Une instance peut porter un identifiant numérique après la taille.
// Garder le fabricant dans la clé pour distinguer les modèles de même type.
function modeleArme(name: string): string {
  return name.trim().replace(/([_ ]S\d+)[_ ]\d{10,}$/, "$1");
}

/** Le jeu envoie parfois l'identifiant interne au lieu du nom : « APAR_BallisticScatterGun_S1 » devient « Ballistic Scatter Gun · S1 ».
    Un nom lisible conserve son libellé et sa taille. */
export function nomArme(name: string): string {
  const modele = modeleArme(name);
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

  const models = new Map<string, { dots: string; n: number; used: boolean }>();
  for (const x of w.weapons) {
    const key = `${modeleArme(x.name)}|${x.contained_in_preset}`, m = models.get(key) ?? { dots: "", n: 0, used: !inGroup.length || x.contained_in_preset };
    const s = x.ready_to_fire ? "on" : x.is_powered ? "wait" : "off";
    const label = t(s === "on" ? "Prête à tirer" : s === "wait" ? "Alimentée, pas prête" : "Non alimentée");
    m.dots += `<i data-s="${s}" title="${label}"></i>`; m.n++;
    models.set(key, m);
  }
  const rows = [...models].sort((a, b) => Number(b[1].used) - Number(a[1].used));
  const shown = rows.length > ROWS ? rows.slice(0, ROWS - 1) : rows, rest = rows.slice(shown.length).reduce((s, r) => s + r[1].n, 0);
  html("arm.list", shown.map(([key, m]) => `<li${m.used ? "" : ` class="idle"`}><em>${m.n}×</em><span>${escapeHtml(nomArme(key.slice(0, key.lastIndexOf("|"))))}</span><u>${m.dots}</u></li>`).join("")
    + (rest ? `<li class="idle"><span>${t("+ {0} autres", rest)}</span></li>` : ""));

  for (const [k, type] of [["arm.decoy", "Decoy"], ["arm.noise", "Noise"]] as const) {
    const pods = w.countermeasures.filter((c) => c.cm_type === type), left = pods.reduce((s, c) => s + c.amount, 0);
    show(`${k}.c`, pods.length > 0);
    text(k, String(left)); state(k, left === 0 ? "critical" : left <= 5 ? "warning" : "");
  }
}
