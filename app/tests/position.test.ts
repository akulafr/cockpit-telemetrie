import test from "node:test";
import assert from "node:assert/strict";
import { relativePosition, toMapFrame } from "../src/position.ts";

test("metres to km, from reading to target", () => {
  assert.deepEqual(relativePosition([1000, -2000, 500], [4, -6, 0.5]),
    { distanceKm: 5, direction: [0.6, -0.8, 0] });
});
test("coincident points have no direction", () => {
  assert.deepEqual(relativePosition([-250, 0, 1000], [-0.25, 0, 1]),
    { distanceKm: 0, direction: null });
});
test("three axes and unit length", () => {
  const r = relativePosition([40000000000, -20000000000, 0], [40000002, -19999997, -6]);
  assert.ok(Math.abs(r.distanceKm - 7) < 1e-12);
  assert.ok(r.direction && r.direction[2] < 0 && Math.abs(Math.hypot(...r.direction) - 1) < 1e-12);
});
test("non-finite coordinates", () => {
  assert.throws(() => relativePosition([0, NaN, 0], [0, 0, 0]), RangeError);
});
test("Pyro: a real /showlocation at Stanton Gateway lands on the station of the map", () => {
  const reading = [34178602716.244999, 40592012681.869659, 5875.998474] as const; // Quantum, KNOWN_POS
  const station = [-37609223.453, 37435743.642, 6.728] as const; // scunpacked-data
  assert.ok(relativePosition(toMapFrame("pyro", reading), station).distanceKm < 50);
  assert.ok(relativePosition(reading, station).distanceKm > 7e7);
  assert.deepEqual(toMapFrame("stanton", reading), [...reading]);
});
