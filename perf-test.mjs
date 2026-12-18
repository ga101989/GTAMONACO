import assert from "node:assert/strict";
import * as T from "three";
import { garden } from "./src/riviera.js";
import { chaussee } from "./src/chaussee.js";

// Déplier les indices comme au rendu. Chaque triangle et sa normale doivent
// rester identiques même si les primitives partagent davantage de sommets.
const originals = {
  bush: new T.IcosahedronGeometry(.5, 1),
  tube: new T.CylinderGeometry(.5, .5, 1, 16),
  spire: new T.CylinderGeometry(.02, .5, 1, 12),
  ball: new T.SphereGeometry(.5, 16, 10),
};
const scene = new T.Scene();
const decor = garden(scene);
for (const name of Object.keys(originals)) decor.add(name, 0, 0, 0, 1, 1, 1, "#ffffff");
decor.done();
for (const {geometry} of scene.children) {
  const original = Object.values(originals).find(g => g.type === geometry.type &&
    (g.index?.count ?? g.attributes.position.count) === geometry.index.count);
  assert(original, "Topologie de la primitive modifiée");
  assert(geometry.attributes.position.count < original.attributes.position.count);
  for (let i = 0; i < geometry.index.count; i++) {
    const vertex = geometry.index.getX(i), source = original.index?.getX(i) ?? i;
    for (const attr of ["position", "normal"]) {
      const a = new T.Vector3().fromBufferAttribute(geometry.attributes[attr], vertex);
      const b = new T.Vector3().fromBufferAttribute(original.attributes[attr], source);
      assert(a.distanceTo(b) < 1e-6, geometry.type + " " + attr);
    }
  }
}
assert.equal(scene.children.length, Object.keys(originals).length);

// Deux tuiles adjacentes emploient le même tracé. Le dernier segment reste
// hors champ et ne doit entraîner aucune commande d’usure sur le canvas.
let points = 0, strokes = 0, segments = 0;
global.Path2D = class {
  lineTo() { points++; }
};
const canvas = new Proxy({
  stroke(path) { assert(path instanceof Path2D); strokes++; },
  rotate() { segments++; },
}, { get: (target, key) => target[key] ?? (() => {}) });
global.document = {createElement: () => ({getContext: () => canvas})};
const road = [[0, 0], [12, 0], [150, 0], [170, 0]];
const update = chaussee(new T.MeshLambertMaterial(), [[8, road]], []);
for (const x of [0, 10, 25]) update({position:{x,y:2,z:0}});
assert.equal(points, road.length);
assert.equal(strokes, 14);
assert.equal(segments, 4);
console.log("Triangles, normales, réutilisation des tracés et filtrage des segments vérifiés.");
