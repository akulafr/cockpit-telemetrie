// Ajout « mode » : adapte le panneau Vaisseau au mode du siège (minage, récupération, tourelle…).
// Le jeu n'envoie rien sur la roche, l'épave, la soute ou la cible : on ne fait que mettre en avant les valeurs utiles.

import { el, html, show } from "./dom";
import { has } from "./ajouts";
import { icon, type Icon } from "./icons";
import { t, type Key } from "./i18n";
import type { ActorOperatorMode } from "./types";

/** Icône, nom, valeurs mises en avant et valeurs estompées (attributs data-k). */
const MODES: Partial<Record<ActorOperatorMode, [Icon, Key, string[], string[]]>> = {
  mining: ["mining", "Minage", ["flt.ralt.c", "flt.vsi.c", "flt.g.c", "shp.hull", "shp.shld"], ["flt.qf", "flt.boost", "flt.atmo.c", "shp.doors"]],
  salvage: ["salvage", "Récupération", ["flt.vsi.c", "flt.h2", "shp.hull", "shp.shld"], ["flt.qf", "flt.boost", "flt.atmo.c", "flt.alt.c"]],
  turret: ["turret", "Tourelle", ["shp.hull", "shp.shld", "shp.faces"], ["flt.h2", "flt.qf", "flt.gear.c", "flt.atmo.c", "shp.ifcs"]],
  combat: ["esp", "Combat", ["flt.g.c", "flt.boost", "shp.shld", "shp.faces"], ["flt.qf", "flt.atmo.c", "flt.gear.c"]],
  missile: ["missile", "Missiles", ["flt.g.c", "shp.shld", "shp.faces"], ["flt.qf", "flt.atmo.c", "flt.gear.c"]],
  scanning: ["radar", "Scan", ["flt.ralt.c"], ["flt.boost", "flt.gear.c"]],
  refuel: ["cruise", "Ravitaillement", ["flt.h2", "flt.qf", "flt.vsi.c"], ["flt.boost", "flt.atmo.c", "flt.alt.c"]],
};
const KEYS = [...new Set(Object.values(MODES).flatMap((m) => [...m[2], ...m[3]]))];
let done: string | null = null;

export const modeTag = (): string => (has("mode") ? `<small class="tag modetag" data-k="mode" hidden></small>` : "");
export const forgetMode = (): void => { done = null; };
export function renderMode(mode: ActorOperatorMode | null): void {
  if (!has("mode") || done === (mode ?? "")) return;
  done = mode ?? "";
  const m = mode ? MODES[mode] : undefined;
  show("mode", !!m);
  html("mode", m ? `${icon(m[0])}${t(m[1])}` : "");
  for (const k of KEYS) for (const n of el(k)) n.dataset.focus = m?.[2].includes(k) ? "on" : m?.[3].includes(k) ? "off" : "";
}
