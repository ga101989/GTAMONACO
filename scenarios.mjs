import "./check.mjs";
import * as T from "three";
import assert from "node:assert/strict";
import { world, height, circuit } from "./src/monde.js";
import { game } from "./src/jeu.js";
import { valid, pose, drive, vehicle } from "./src/vehicules.js";
const scene = new T.Scene(),
  city = world(scene),
  g = game(scene, city);
const press = (k) => g.action(k);
function tick(n = 1) {
  for (let i = 0; i < n; i++) g.step(1 / 90, 0);
}
function place(x, z) {
  const h = g.h;
  if (h.car) {
    h.car.p.set(x, height(x, z), z);
    pose(h.car);
    h.p.copy(h.car.p);
  } else h.reset(x, z);
}
for (const v of g.cars) assert(valid(v, city, g.cars));
for (let i = 0; i < 3; i++) {
  assert.equal(g.nearest(g.h).owner, i);
  g.change(0);
}
press("f");
press("e");
tick();
assert.equal(g.mission.active, 0);
const first = g.h.car;
g.keys.add("z");
tick(85);
g.keys.clear();
assert(first.speed > 10);
g.keys.add(" ");
tick(90);
g.keys.clear();
assert.equal(first.speed, 0);
const beforeRecovery = first.p.clone();
press("t");
assert.equal(g.h.car,first);
assert.equal(g.mission.active,0);
assert(first.p.distanceTo(beforeRecovery)>=4);
assert(valid(first,city,g.cars));
assert.equal(first.heading,first.yaw);
assert.equal(first.speed,0);
const pos = g.h.p.clone();
for (let i = 0; i < 3; i++) g.change(0);
assert.equal(first, g.h.car);
assert.equal(g.h.p.distanceTo(pos), 0);
place(-90, 72);
tick();
assert.equal(g.h.money, 1900);
press("e");
assert(!g.h.car);
g.change(0);
press("f");
press("e");
press("r");
tick();
assert.equal(g.mission.active, 1);
assert(g.h.power > 6);
for (const [x, z] of [...circuit.slice(1, -1), [-96, 48]]) {
  place(x, z);
  tick();
}
assert.equal(g.h.money, 2000);
g.change(0);
press("r");
g.keys.add("z");
tick(65);
g.keys.clear();
assert(g.h.p.z < 103 && g.h.p.y > 2, "Franchissement du muret");
place(-326, 112);
press("f");
place(-175, 160);
tick();
assert.match(g.mission.goal(g.h).text, /Alexander/);
g.change(0);
g.change(0);
place(153, 2);
tick();
assert.equal(g.h.stars, 2);
place(43, 2);
tick();
g.change(0);
g.change(0);
place(120, -74);
tick();
assert.equal(g.h.stars, 2);
press("r");
assert.equal(g.h.stars, 1);
press("r");
assert.equal(g.h.stars, 1);
press("f");
assert.deepEqual(
  g.heroes.map((h) => h.money),
  [2500, 2600, 1550],
);
assert.deepEqual(g.mission.won, [1, 1, 1]);
console.log("Relais, compétences, freinage, sélection et récompenses OK");
place(125, -74);
press("e");
assert.equal(g.h.stars, 1);
tick(2);
assert(g.alarm.units.length);
g.keys.add("z");
tick(231);
g.keys.clear();
assert(g.h.stars >= 2, "Impact sur le bâtiment");
g.h.stars = 1;
place(-364, 42);
tick(560);
assert.equal(g.h.stars, 0);
console.log("Vol, patrouille, collision et perte de recherche OK");
g.h.stars = 5;
place(110, -58);
g.h.car.speed = 0;
tick(240);
assert(g.alarm.units.length >= 2);
g.h.stars = 0;
tick();
assert.equal(g.alarm.units.length, 0);
g.change(0);
g.change(0);
place(-326, 112);
press("e");
tick();
assert.equal(g.h.car.type, 2);
assert(g.h.root.visible);
press("e");
assert(!g.h.car);
console.log("Renforts et scooter OK");
