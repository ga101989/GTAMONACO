import "./check.mjs";
import * as T from "three";
import { world, height, circuit } from "./src/monde.js";
import { game } from "./src/jeu.js";
import { valid } from "./src/vehicules.js";
const scene = new T.Scene(),
  city = world(scene),
  g = game(scene, city);
for (const v of g.cars)
  if (!valid(v, city, g.cars)) console.log("invalid", v.type, v.p);
for (let i = 0; i < 3; i++) {
  console.log(g.h.name, g.nearest(g.h)?.owner);
  g.change(0);
}
for (let i = 0; i < 3600; i++) g.step(1 / 60, 0);
console.log(
  g.cars.filter((v) => v.ai).map((v) => [v.p.x | 0, v.p.z | 0, v.speed | 0]),
);
if (g.cars.filter((v) => v.ai && v.speed > 0).length !== 16)
  throw Error("Trafic bloqué");
