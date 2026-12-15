import "./check.mjs";
import * as T from "three";
import { world, height, circuit } from "./src/monde.js";
import { game } from "./src/jeu.js";
import { valid, pose, drive, vehicle, dist, delta } from "./src/vehicules.js";
const scene = new T.Scene(),
  city = world(scene),
  g = game(scene, city);
g.change(0);
g.action("f");
g.action("e");
const v = g.h.car;
let last = "";
for (let i = 0; i < 90 * 160; i++) {
  const a = g.mission.goal(g.h);
  if (!a) break;
  if (a.text !== last) {
    last = a.text;
    console.log((i / 90) | 0, last, v.p.x | 0, v.p.z | 0);
  }
  const t = delta(Math.atan2(v.p.x - a.x, v.p.z - a.z) - v.yaw);
  g.keys.clear();
  if (Math.abs(t) > 0.09) g.keys.add(t > 0 ? "q" : "d");
  if (v.speed < (Math.abs(t) > 0.42 ? 6 : 11)) g.keys.add("z");
  else if (Math.abs(t) > 0.42) g.keys.add(" ");
  g.step(1 / 90, 0);
}
console.log(v.p, v.speed, g.mission.won);
if (g.mission.won[1] !== 1) throw Error("Tour non terminé");
for (let i = 0; i < 100; i++) g.step(1 / 90, 0);
if (g.cars.filter((v) => v.ai && !v.off).length < 10)
  throw Error("Trafic interrompu");
console.log("32 portes et reprise du trafic OK");
