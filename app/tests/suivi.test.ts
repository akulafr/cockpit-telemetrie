import test from "node:test";
import assert from "node:assert/strict";
import { advance, halfTurn, onBody, placeAt, surfaceKm, Tracker, turned, type Flight, type Vec } from "../src/suivi.ts";
import { toMapFrame } from "../src/position.ts";

const near = (a: number, b: number, e: number, m?: string) => assert.ok(Math.abs(a - b) <= e, `${m ?? ""} ${a} ≠ ${b} (± ${e})`);
const fly = (o: Partial<Flight> = {}): Flight => ({ speed: 200, vspeed: 0, altitude: 1000, heading: 0, landed: false, ...o });
const R = 295, T0 = Date.UTC(2026, 11, 26, 12);
const run = (t: Tracker, f: Flight | null, from: number, s: number, roam = 0) => { for (let ms = 0; ms <= s * 1000; ms += 50) t.frame(f, from + ms, roam); };

test("cap : nord vers +z, est dans le sens de rotation", () => {
  const p: Vec = [R, 0, 0], n = advance(p, 0, 10), e = advance(p, 90, 10);
  assert.ok(n[2] > 9.9 && Math.abs(n[1]) < 1e-9); assert.ok(e[1] > 9.9 && Math.abs(e[2]) < 1e-9);
  near(surfaceKm(p, advance(p, 37, 50), R), 50, 1e-9);
});
test("vol de 100 s à 200 m/s : 20 km parcourus, altitude suivie, marge de 8 %", () => {
  const t = new Tracker(); t.anchor("Daymar", R, [R, 0, 0], 2, T0); run(t, fly({ heading: 90 }), T0, 100);
  const e = t.get()!;
  near(surfaceKm([R, 0, 0], e.local, R + 1), 20, 0.1); near(Math.hypot(...e.local), R + 1, 1e-6); near(e.errKm, 3.6, 0.02);
});
test("la montée ne compte pas comme un trajet au sol", () => {
  const t = new Tracker(); t.anchor("Daymar", R, [R, 0, 0], 2, T0); run(t, fly({ vspeed: 200 }), T0, 20);
  near(surfaceKm([R, 0, 0], t.get()!.local, R), 0, 1e-9);
});
test("posé : immobile ; quitter les commandes : le point reste, la marge grandit", () => {
  const t = new Tracker(); t.anchor("Daymar", R, [R, 0, 0], 2, T0); run(t, fly({ landed: true, altitude: 0 }), T0, 10);
  near(t.get()!.errKm, 2, 1e-9);
  run(t, null, T0 + 10_000, 100, 30); near(t.get()!.errKm, 5, 0.05); near(t.get()!.local[0], R, 1e-9);
  run(t, null, T0 + 200_000, 4000, 30); assert.equal(t.get(), null);
});
test("espace : le suivi s'arrête", () => {
  const t = new Tracker(); t.anchor("Daymar", R, [R, 0, 0], 2, T0); run(t, fly({ altitude: 70_000 }), T0, 1); assert.equal(t.get(), null);
  t.anchor("Daymar", R, [R, 0, 0], 2, T0 + 1000); run(t, fly({ altitude: null }), T0 + 1000, 7); assert.equal(t.get(), null);
});
test("un relevé copié il y a 30 s rejoue le vol fait depuis", () => {
  const t = new Tracker(); run(t, fly({ heading: 90 }), T0, 60);
  assert.ok(t.anchor("Daymar", R, [R, 0, 0], 1, T0 + 30_000, T0 + 60_000));
  near(surfaceKm([R, 0, 0], t.get()!.local, R + 1), 6, 0.1);
  assert.equal(t.anchor("Daymar", R, [R, 0, 0], 1, T0, T0 + 11 * 60_000), false);
});
test("aller-retour entre le repère du jeu et celui de l'astre, Stanton et Pyro", () => {
  const raw: Vec = [-18930539540 + 200e3, -2610158765 + 150e3, 160e3];
  const hit = onBody("stanton", raw, T0)!; assert.equal(hit.body, "Daymar");
  placeAt("Daymar", hit.local, T0)!.forEach((v, i) => near(v, raw[i], 1e-2));
  assert.equal(onBody("stanton", raw, T0 + 20 * 60_000)!.body, "Daymar");
  near(surfaceKm(hit.local, onBody("stanton", raw, T0 + 60_000)!.local, R), Math.hypot(200, 150) * 2.4194 * Math.PI / 180, 0.6, "une minute d'écart");
  const p: Vec = [-16103893419 + 300e3, 7587934808, 280e3], q = onBody("pyro", p, T0)!; assert.equal(q.body, "Bloom");
  placeAt("Bloom", q.local, T0)!.forEach((v, i) => near(v, toMapFrame("pyro", p)[i], 1e-2));
  assert.equal(onBody("nyx", raw, T0), null); assert.equal(onBody("stanton", [0, 0, 0], T0), null); assert.equal(placeAt("Nyx I", [1, 0, 0], T0), null);
});
test("microTech : demi-tour des données 4.10.3, plus aucun en 5.0", () => {
  assert.equal(turned("microTech", [735.9, -678.3, 10.8]), true); assert.equal(turned("microTech", [-735.9, 678.3, 10.8]), false);
  assert.equal(turned("Daymar", [735.9, -678.3, 10.8]), false); assert.deepEqual(halfTurn([1, 2, 3]), [-1, -2, 3]);
});
test("un saut coupe le trajet : une copie faite avant ne rétablit pas l'ancien point", () => {
  const t = new Tracker(); run(t, fly({ heading: 90 }), T0, 1); t.drop(T0 + 1000); t.frame(fly({ landed: true }), T0 + 2000);
  assert.equal(t.anchor("Daymar", R, [R, 0, 0], 1, T0, T0 + 2000), false); assert.equal(t.get(), null);
  assert.ok(t.anchor("Daymar", R, [R, 0, 0], 1, T0 + 1500, T0 + 2000));
});
test("copie plus ancienne que la première trame : refusée, l'estimation en cours reste", () => {
  const t = new Tracker(); assert.equal(t.anchor("Daymar", R, [R, 0, 0], 1, T0 - 100_000, T0), false);
  t.frame(null, T0); t.anchor("Daymar", R, [0, R, 0], 2, T0);
  assert.equal(t.anchor("Daymar", R, [R, 0, 0], 1, T0 - 100_000, T0), false); assert.equal(t.get()!.local[1], R);
});
test("trames manquantes avant l'atterrissage : la marge couvre le vol non vu", () => {
  const t = new Tracker(); t.anchor("Daymar", R, [R, 0, 0], 0, T0);
  t.frame(fly({ altitude: 0 }), T0); t.frame(fly({ altitude: 0 }), T0 + 1000); t.frame(fly({ altitude: 0, speed: 0, landed: true }), T0 + 11_000);
  assert.ok(t.get()!.errKm >= 1.7, `${t.get()!.errKm}`);
});
test("le temps passé hors du siège compte aussi quand le trajet est rejoué", () => {
  const t = new Tracker(); t.frame(null, T0, 30); t.anchor("Daymar", R, [R, 0, 0], 0, T0); t.frame(null, T0 + 60_000, 30); near(t.get()!.errKm, 1.8, 1e-9);
  assert.ok(t.anchor("Daymar", R, [R, 0, 0], 0, T0, T0 + 60_000)); near(t.get()!.errKm, 1.8, 1e-9);
});
test("copie au milieu d'un pas, trame en retard : ni l'une ni l'autre n'ajoute de trajet", () => {
  const f = fly({ heading: 90, altitude: 0 }), t = new Tracker(); t.frame(f, T0); t.frame(f, T0 + 1000);
  t.anchor("Daymar", R, [R, 0, 0], 0, T0 + 900, T0 + 1000); near(surfaceKm([R, 0, 0], t.get()!.local, R), 0.02, 1e-9);
  const u = new Tracker(); u.anchor("Daymar", R, [R, 0, 0], 0, T0); for (const ms of [0, 1000, 500, 1000]) u.frame(f, T0 + ms);
  near(surfaceKm([R, 0, 0], u.get()!.local, R), 0.2, 1e-9);
});
test("vol découplé : signalé jusqu'au prochain point connu", () => {
  const t = new Tracker(); t.anchor("Daymar", R, [R, 0, 0], 1, T0); run(t, fly(), T0, 2); assert.equal(t.get()!.loose, false);
  run(t, fly({ decoupled: true }), T0 + 2050, 1); run(t, fly(), T0 + 3100, 1); assert.equal(t.get()!.loose, true);
  t.anchor("Daymar", R, [R, 0, 0], 1, T0 + 4100); assert.equal(t.get()!.loose, false);
});
test("saut juste après une copie, entre deux pas de calcul : copie refusée", () => {
  const t = new Tracker(); t.frame(fly(), T0); t.frame(fly(), T0 + 100); t.drop(T0 + 100); t.frame(fly(), T0 + 300);
  assert.equal(t.anchor("Daymar", R, [R, 0, 0], 1, T0 + 50, T0 + 300), false);
});
