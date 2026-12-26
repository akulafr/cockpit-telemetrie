import test from "node:test";
import assert from "node:assert/strict";
import { addPoint, parsePoints, route, steer, turn } from "../src/points.ts";

const at = (x: number, y: number, z: number) => ({ sys: "stanton", body: "Daymar", x, y, z });
const near = (a: number | null, b: number, e = 1e-6) => assert.ok(a != null && Math.abs(a - b) < e, `${a} ≠ ${b}`);

test("the four cardinal headings from the equator", () => {
  const o = at(295, 0, 0);
  near(steer(o, at(290, 0, 50)).heading, 0);
  near(steer(o, at(290, 50, 0)).heading, 90);
  near(steer(o, at(290, 0, -50)).heading, 180);
  near(steer(o, at(290, -50, 0)).heading, 270);
});
test("distance is along the ground, whatever the ship's altitude", () => {
  near(steer(at(295, 0, 0), at(0, 295, 0)).km, 295 * Math.PI / 2);
  near(steer(at(310, 0, 0), at(0, 295, 0)).km, 295 * Math.PI / 2);
});
test("following the heading again and again reaches the point", () => {
  let p = at(-19, 293, 25); const goal = at(126.03, -149.58, 221.25);
  const start = steer(p, goal).km; let flown = 0;
  while (steer(p, goal).km > 1 && flown < 2 * start) {
    const h = steer(p, goal).heading! * Math.PI / 180, r = Math.hypot(p.x, p.y, p.z), q = Math.hypot(p.x, p.y);
    const e = [-p.y / q, p.x / q, 0], n = [-p.x * p.z / (q * r), -p.y * p.z / (q * r), q / r], w = 0.5 / r;
    const f = [0, 1, 2].map((i) => e[i] * Math.sin(h) + n[i] * Math.cos(h)), c = [p.x, p.y, p.z].map((v, i) => v * Math.cos(w) + f[i] * r * Math.sin(w));
    p = at(c[0], c[1], c[2]); flown += 0.5;
  }
  assert.ok(Math.abs(flown - start) < 3, `${flown} km volés pour ${start}`);
});
test("no heading on the spot, at the pole or for bad data", () => {
  assert.equal(steer(at(295, 0, 0), at(295, 0, 0)).heading, null);
  assert.equal(steer(at(0, 0, 295), at(295, 0, 0)).heading, null);
  assert.equal(steer(at(0, 0, 0), at(295, 0, 0)).heading, null);
  assert.equal(steer(at(NaN, 0, 0), at(295, 0, 0)).heading, null);
});
test("turn takes the short way", () => {
  assert.equal(turn(350, 10), 20); assert.equal(turn(10, 350), -20); assert.equal(turn(90, 90), 0);
});
test("route starts and ends at the right places", () => {
  const r = route(at(295, 0, 0), at(0, 295, 0), 10);
  near(r[0][0], 295); near(r[10][1], 295); near(Math.hypot(...r[5]), 295);
});
test("saved points: bad entries are dropped, ids stay unique", () => {
  let l = addPoint([], "  Épave  ", at(295, 0, 0));
  l = addPoint(l, "x".repeat(60), at(0, 295, 0));
  assert.deepEqual(l.map((p) => p.id), [1, 2]); assert.equal(l[0].n, "Épave"); assert.equal(l[1].n.length, 40);
  assert.deepEqual(parsePoints(JSON.parse(JSON.stringify({ points: l }))), l);
  assert.deepEqual(parsePoints({ points: [null, 3, { ...l[0], x: "1" }, l[1]] }), [l[1]]);
  assert.deepEqual(parsePoints({}), []); assert.deepEqual(parsePoints(null), []);
});
