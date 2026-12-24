// Ce qui compte comme un problème, et les cadres rouges qui le signalent.
// Seuils en %, modifiables dans la fenêtre Options. Valeurs demandées par Kevin : faim et soif 40, coque 25.

import { el, state, store, stored } from "./dom";
import type { TelemetryFrame } from "./types";

export const DEFAUT = { fuel: 25, shield: 25, hull: 25, hunger: 40, thirst: 40 };
export type Seuil = keyof typeof DEFAUT;
const KEY = "cockpit.seuils";
export const seuils: typeof DEFAUT = (() => {
  const v = stored(KEY), out = { ...DEFAUT };
  for (const k of Object.keys(out) as Seuil[]) { const n = v[k]; if (typeof n === "number" && n >= 0 && n <= 100) out[k] = n; }
  return out;
})();
export function setSeuil(k: Seuil, n: number): void { seuils[k] = Math.max(0, Math.min(100, Math.round(n) || 0)); store(KEY, seuils); }

export function resetSeuils(): void { Object.assign(seuils, DEFAUT); store(KEY, seuils); }

export interface Problemes { h2: boolean; qf: boolean; shield: boolean; faces: boolean[]; hull: boolean; hunger: boolean; thirst: boolean; }
export function problemes(f: TelemetryFrame): Problemes {
  const v = f.vehicle.state, ins = v.flight?.instruments, sh = v.shields, vt = f.actor.vitals;
  const under = (x: number | null | undefined, k: Seuil) => x != null && x * 100 < seuils[k];
  const flying = !v.vehicle_type || v.vehicle_type === "spaceship";
  // Boucliers éteints exprès : interrupteur coupé, mode NAV (le jeu les coupe), ou vaisseau posé. Sans faces, pas de bouclier.
  const live = !!sh && sh.faces.length > 0 && v.power?.shield_generators !== false && v.master_mode?.mode !== "navigation" && !v.flight?.state.is_landed;
  const faces = live ? sh.faces.map((x) => x <= 0.01) : [];
  const g = (x: { current: number; max: number }) => (f.has_actor && x.max > 0 ? x.current / x.max : null);
  return {
    h2: flying && under(ins?.hydrogen_fuel, "fuel"), qf: flying && under(ins?.quantum_fuel, "fuel"),
    faces, shield: live && (under(sh.level, "shield") || faces.includes(true)), hull: under(v.health, "hull"),
    hunger: under(g(vt.hunger), "hunger"), thirst: under(g(vt.thirst), "thirst"),
  };
}

/** Le cadre du panneau en cause rougit, et la valeur fautive ressort dedans. Une coque basse ne rougit que sa ligne et
    la silhouette : elle ne remonte pas en vol, le cadre resterait rouge pour rien (demande de Kevin). */
export function renderRouge(f: TelemetryFrame): void {
  const p = problemes(f), s = (b: boolean) => (b ? "on" : "");
  state("box.ship", s(p.h2 || p.qf || p.shield)); state("box.perso", s(p.hunger || p.thirst));
  for (const [k, on] of [["flt.h2", p.h2], ["flt.qf", p.qf], ["shp.shld", p.shield], ["shp.hull", p.hull], ["shp.faces", p.hull], ["act.hunger", p.hunger],
    ["act.thirst", p.thirst], ["mini.hunger.c", p.hunger], ["mini.thirst.c", p.thirst]] as const) for (const n of el(k)) if (n.dataset.bad !== s(on)) n.dataset.bad = s(on);
}
