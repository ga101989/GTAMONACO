import assert from "node:assert/strict";
import { Scene } from "three";
import { axel } from "./src/personnages.js";
import { vehicle, drive, advance, touches, overlap, valid } from "./src/vehicules.js";
import { equip } from "./src/parc.js";
import { game } from "./src/jeu.js";
import { localTraffic } from "./src/ia.js";

const scene = new Scene();
const empty = { real: true, clear: () => true, ledge: () => 0 };
const car = vehicle(scene, 1, 0, 0);
const other = vehicle(scene, 0, 1.8, 4.5);
assert(equip(car, 3));
assert(touches(car, .95, 2.64, .1), "Angle arrière de l'AMR23");
assert(!touches(car, 1.5, 2.64, .1));
assert(overlap(car, other) && overlap(other, car), "Contact par les coins");
other.p.x = 2.05;
assert(!overlap(car, other), "Deux voitures parallèles séparées de 5 cm");
other.yaw = Math.PI / 4;
other.p.z = 3;
assert(overlap(car, other) && overlap(other, car), "Contact oblique");
other.off = true;
assert(valid(car, empty, [car, other]), "Véhicule hors circulation");
const post = { clear: (x, z, y, r) => Math.hypot(x - .83, z - 2.49) > r + .03 };
assert(!valid(car, post), "Poteau au coin de l'aileron");

// Un pas volontairement beaucoup plus long que ceux de la boucle du jeu.
other.off = false;
other.p.set(0, 0, -7);
other.yaw = Math.PI / 2;
car.speed = 52;
let impacts = 0;
drive(car, .3, new Set(["z"]), empty, [car, other], () => impacts++);
assert.equal(impacts, 1);
assert(car.p.z > -3.29 && car.p.z < -3 && car.speed < 0);
assert(valid(car, empty, [other]));
const wall = { ...empty, clear: (x, z, y, r = .39) => Math.abs(z + 9) > r };
assert(!advance(car, wall, [], 0, -16, 0));
assert(car.p.z > -6.27 && valid(car, wall));
const runner = axel(scene, wall, 2);
runner.reset(0, -7);
runner.power = 2;
runner.move(.4, new Set(["z", "d"]), 0);
assert(runner.p.z > -8.62 && runner.p.x > 3, "Glissement le long du mur");

const city = { ...empty };
const run = game(new Scene(), city);
const parked = run.cars[0];
city.clear = (x, z, y, r = .39) => Math.abs(x - 118.4) > r;
run.action("e");
assert(!run.h.car, "Entrée à travers une cloison");
city.clear = empty.clear;
run.action("e");
assert.equal(run.h.car, parked);
city.clear = (x, z, y, r = .39) => Math.abs(x - parked.p.x) > 2.1 ||
  Math.abs(x - parked.p.x) < 1.5 - r;
run.action("e");
assert(!run.h.car && Math.abs(run.h.p.x - parked.p.x) < 1.5, "Sortie sans franchir le mur");
city.clear = empty.clear;
const patrol = vehicle(scene, 3, parked.p.x, parked.p.z);
assert(!valid(patrol, city), "Apparition de patrouille dans une voiture");
patrol.p.copy(run.heroes[1].p);
assert(!valid(patrol, city), "Patrouille sur un autre héros");
run.alarm.units.push(patrol);
run.heroes[1].reset(0, 0);
assert(city.occupied(patrol.p.x, patrol.p.z));

// Une route OSM factice à sens aller/retour, avec une barrière amovible.
const lane = { ...empty, clear: (x, z, y, r = .39) => Math.abs(x - 62) > r };
const cars = [], hero = { p: { x: 50, z: 0 } };
const tick = localTraffic(new Scene(), cars, [[7, [[0, 0], [100, 0], [200, 0]]]], lane);
for (let i = 0; i < 120; i++) tick(1 / 30, hero);
assert(!cars[0].off && cars[0].p.x > 63.95 && cars[0].p.x < 64.25);
assert.equal(cars[0].speed, 0);
lane.clear = empty.clear;
for (let i = 0; i < 45; i++) tick(1 / 30, hero);
assert(cars[0].p.x < 62, "Reprise du trafic");
// Sur cet axe est-ouest, un véhicule vers l'ouest roule au nord,
// puis vers le sud au retour. Vérifier les deux sens en situation réelle.
assert(Math.sin(cars[0].yaw) > .99 && cars[0].p.z < -1.7,
  "Circulation vers l’ouest sur la voie de droite");
let returned = false;
for (let i = 0; i < 400; i++) {
  tick(1 / 30, hero);
  if (!cars[0].off && Math.sin(cars[0].yaw) < -.99 && cars[0].p.x > 5) {
    assert(cars[0].p.z > 1.7, "Circulation vers l’est sur la voie de droite");
    returned = true;
    break;
  }
}
assert(returned, "Retour sur la voie opposée");

console.log("Coins, trajectoires, obstacles, accès aux véhicules et patrouilles vérifiés.");
