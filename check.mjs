import { world, height, places, circuit } from "./src/monde.js";
import * as T from "three";
global.document = {
  createElement: () => ({
    getContext: () => new Proxy({}, { get: () => () => {} }),
  }),
};
const w = world(new T.Scene());
for (let [name, x, z] of places) console.log(name, w.clear(x, z, height(x, z)));
for (let i = 1; i < circuit.length; i++) {
  const [a, b] = circuit[i - 1],
    [u, v] = circuit[i];
  for (let j = 0; j <= 100; j++) {
    const x = a + ((u - a) * j) / 100,
      z = b + ((v - b) * j) / 100;
    if (!w.clear(x, z, height(x, z), 1.2)) {
      throw Error("Circuit bloqué en " + x + " " + z);
    }
  }
}
import { axel } from "./src/personnages.js";
import assert from "node:assert/strict";
const player = axel(new T.Scene(), w);
for (let [name, x, z] of places) assert(w.clear(x, z, height(x, z)), name);
const walk = new Set(["z", "shift"]);
for (let i = 0; i < 180; i++) player.move(1 / 60, walk, 0);
assert(player.p.z < -85 && player.p.z > -86.5, "Arrêt devant la fontaine");
player.reset(120, -74);
player.move(1 / 60, new Set([" "]), 0);
assert(player.p.y > height(120, -74));
for (let i = 0; i < 80; i++) player.move(1 / 60, new Set(), 0);
assert.equal(player.p.y, height(120, -74));
console.log("Course, collision, saut et réception OK");
