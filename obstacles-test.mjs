import assert from "node:assert/strict";
import { Scene, Texture, SRGBColorSpace } from "three";
import data from "./dist/monaco.json" with { type: "json" };
import buildings from "./src/emprises.js";

// Aucun pixel simulé pour les collisions. Le canvas ne sert qu'au dessin.
global.location = { search: "" };
global.document = {
  createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }),
};
const { monaco, altitude, spots } = await import("./src/monaco.js");
const { game } = await import("./src/jeu.js");
const { valid, advance } = await import("./src/vehicules.js");
const scene = new Scene(), city = monaco(scene, {
  paris:new Texture(), fairmont:new Texture(), casino:new Texture()
}), run = game(scene, city);
for(const nom of ["Hôtel de Paris","Fairmont","Casino"]){
  const mesh=scene.getObjectByName("Façade · "+nom);
  assert.equal(mesh.material.map.colorSpace,SRGBColorSpace);
  const {uv,position}=mesh.geometry.attributes;
  assert(uv.count>0 && uv.count===position.count);
  assert(uv.array.every(v=>v>=0 && v<=1));
  assert(position.array.every(Number.isFinite));
  assert(mesh.geometry.index.array.every(i=>i<position.count));
}
const libre = (x, z, r = .39) => city.clear(x, z, altitude(x, z), r);

assert.equal(spots.length, 10);
for (const [i, [name, x, z]] of spots.entries()) {
  const car = run.cars[i];
  assert(libre(x, z, .75), "Départ à pied " + name);
  assert(libre(car.p.x, car.p.z, 3), "Stationnement " + name);
  assert(valid(car, city, run.cars), "Véhicule " + name);
  assert(libre((x + car.p.x) / 2, (z + car.p.z) / 2, 1.45), "Accès " + name);
}

// Isoler le décor fixe pour vérifier la place de la GT3 tous les 50 cm.
const decor = { real: true, clear: city.clear };
const gt3 = run.cars[0];
const voies = [
  40, 1074, 578, 1265, 41, 2580, 85, 3318, 86, 110, 68, 2757, 448, 33,
  3284, 83, 485, 1170, 1171, 831, 1747, 108, 17, 506, 114, 3, 2274, 567,
  3313, 505, 3157, 3159, 21, 350, 845, 100,
];
let poses = 0;
for (const id of voies) {
  const path = data.roads[id][1];
  for (let i = 1; i < path.length; i++) {
    const [x, z] = path[i - 1], [a, b] = path[i];
    const d = Math.hypot(a - x, b - z), yaw = Math.atan2(x - a, z - b);
    for (let s = 0; s < d; s += .5) {
      const p = { x: x + (a - x) * s / d, z: z + (b - z) * s / d };
      assert(valid({ ...gt3, yaw, p }, decor), `Voie ${id}, segment ${i} à ${s} m`);
      poses++;
    }
  }
}

// Le piéton et la voiture frôlent le milieu d'une arête oblique à 1 cm près.
function bord([x, z], [a, b], nom) {
  const d = Math.hypot(a - x, b - z), yaw = Math.atan2(x - a, z - b);
  const position = r => [(a + x) / 2 + r * (b - z) / d, (b + z) / 2 - r * (a - x) / d];
  assert(!libre(...position(-2), .01), nom);
  for (const ecart of [-.01, .01]) {
    assert.equal(libre(...position(.39 + ecart)), ecart > 0, nom);
    const [u, v] = position(gt3.r + ecart);
    assert.equal(valid({ ...gt3, yaw, p: { x: u, z: v } }, decor), ecart > 0, nom);
  }
}
bord(data.shore[355], data.shore[356], "Quai du port Hercule");
bord(data.shore[404], data.shore[405], "Digue opposée");
bord(buildings[1][1][0], buildings[1][1][1], "Façade OSM");
for (const [, path] of buildings) {
  for (let i = 0; i < path.length; i++) {
    const [x, z] = path[i], [u, v] = path[(i + 1) % path.length];
    assert(!libre((x + u) / 2, (z + v) / 2, .01), "Arête de façade traversable");
  }
}

for (const [x, z, r] of [
  [69, -148, .23], [73, -125, 1.825], [69.55, -110.1, 5.5], [-652, 49, 1.9],
]) {
  assert(!libre(x + r + .38, z), "Contact avec le mobilier");
  assert(libre(x + r + .40, z), "Dégagement du mobilier");
}
assert(!libre(82, -92) && !libre(-633, 8) && !libre(-663.5, 47), "Casino, piscine et stands");

// Une glissière du Fairmont à 50 m sur la voie 41 ne mesure que 15 cm.
const rail = { x: 254.844, z: -135.805 };
assert(!libre(rail.x, rail.z, .01));
assert(libre(rail.x + .1, rail.z, .01));
const essai = { ...gt3, yaw: 0, p: { x: rail.x + 4, z: rail.z } };
assert(valid(essai, decor));
assert(!advance(essai, decor, [], rail.x - 3, rail.z, 0));
assert(essai.p.x > rail.x + gt3.r && valid(essai, decor));

for (let i = 1; i < data.tunnel.length; i++) {
  const [a, b] = data.tunnel[i - 1], [u, v] = data.tunnel[i];
  const d = Math.hypot(u - a, v - b), x = (a + u) / 2, z = (b + v) / 2;
  const y = altitude(x, z);
  assert(!libre(u - 7 * (v - b) / d, v + 7 * (u - a) / d), "Pilier " + i);
  assert(city.clear(x, z, y + 2), "Passage sous le tunnel");
  assert(!city.clear(x, z, y + 7), "Voûte du tunnel");
  assert(city.clear(x, z, y + 9), "Espace au-dessus de la voûte");
}
console.log(`${spots.length} départs, ${poses} positions sur ${voies.length} voies et contacts du décor vérifiés.`);

assert(scene.getObjectByName("Hôtel de Paris Monte-Carlo"));
assert(scene.getObjectByName("Fairmont Monte Carlo"));
assert(!libre(20,-88), "Hall de l’Hôtel de Paris");
assert(!libre(251,-54.8), "Hall du Fairmont");
assert(libre(250,-79), "Accès au Fairmont");

// Depuis le voyage rapide, une accélération en ligne droite doit donner
// accès au tunnel sans buter sur le terre-plein.
const entree = run.cars[spots.findIndex(([nom]) => nom === "Tunnel")];
const depart = { ...entree, p: entree.p.clone() };
assert(advance(depart, decor, [], depart.p.x - 45 * Math.sin(depart.yaw),
  depart.p.z - 45 * Math.cos(depart.yaw), depart.yaw), "Entrée du tunnel");
assert(depart.p.x > 15 && Math.abs(depart.p.z - 52) < 3);
