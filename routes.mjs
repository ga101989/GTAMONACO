import "./check.mjs";
import * as T from "three";
import { world } from "./src/monde.js";
import { game } from "./src/jeu.js";
import { dist, delta } from "./src/vehicules.js";
import assert from "node:assert/strict";
const scene = new T.Scene(),
  city = world(scene),
  g = game(scene, city);
function route(list) {
  for (const [x, z, r = 5] of list) {
    const dest = { x, z };
    for (let i = 0; i < 90 * 25; i++) {
      const h = g.h,
        v = h.car;
      if (dist(dest, h.p) < r) break;
      const a = Math.atan2(h.p.x - x, h.p.z - z);
      g.keys.clear();
      if (v) {
        const t = delta(a - v.yaw);
        if (Math.abs(t) > 0.09) g.keys.add(t > 0 ? "q" : "d");
        if (v.speed < (Math.abs(t) > 0.45 ? 5 : 10)) g.keys.add("z");
        else if (Math.abs(t) > 0.45) g.keys.add(" ");
      } else {
        g.keys.add("z");
        g.keys.add("shift");
      }
      g.step(1 / 90, a);
    }
    g.keys.clear();
    assert(dist(dest, g.h.p) < r, JSON.stringify([g.h.name, g.h.p, x, z]));
  }
}
g.action("f");
g.action("e");
route([
  [114, -60, 3],
  [85, -60],
  [40, -59],
  [21, -57],
  [-50, -17],
  [-85, -9],
  [-99, 8],
  [-99, 60],
  [-93, 72],
]);
assert.equal(g.mission.won[0], 1);
console.log("Livraison réussie");
g.change(0);
g.change(0);
g.action("f");
g.action("r");
route([
  [-324, 98],
  [-295, 98],
  [-274, 75],
  [-254, 76],
  [-253, 116],
  [-202, 126],
  [-199, 141, 1],
  [-199, 162, 1],
  [-175, 160],
]);
g.change(0);
g.change(0);
g.action("e");
route([
  [-92, 11],
  [-78, -4],
  [-44, -11],
  [32, -55],
  [93, -56],
  [145, -55],
  [170, -48],
  [172, -24],
  [190, -9],
  [188, 2],
  [153, 4],
  [43, 4],
]);
g.change(0);
g.change(0);
console.log(g.mission.goal(g.h));
g.keys.add(" ");
for (let i = 0; i < 130; i++) g.step(1 / 90, 0);
g.keys.clear();
g.action("e");
route([
  [-103, 68, 1],
  [-103, 7, 1],
  [-89, 7],
  [-46, -11],
  [32, -56],
  [84, -60],
  [120, -61],
  [120, -74],
]);
g.action("f");
assert.equal(g.mission.won[2], 1);
console.log("Relais complet réussi");
