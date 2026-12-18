import assert from "node:assert/strict";
import data from "./dist/monaco.json" with { type: "json" };
import { terrainIon } from "./src/terrain-ion.js";
import { niveaux } from "./src/quais.js";

// Fournisseur simulé, sans compte ni requête réseau. Chaque tuile renvoie
// une altitude au-dessus de l'ellipsoïde avec la mer à 47 m.
const original = Float32Array.from(data.heights);
const index = (x, z) => (z + 1024) / 8 * 513 + (x + 2048) / 8;
const provider = { credit: { html: "Crédit de test" } };
function cesium(delta) {
  return {
    createWorldTerrainAsync: async () => provider,
    Cartographic: { fromDegrees: (lon, lat) => ({ lon, lat }) },
    async sampleTerrainMostDetailed(source, points) {
      assert.equal(source, provider);
      assert.equal(points.length, 65 * 33);
      for (const [k, p] of points.entries()) {
        const x = (k % 65) * 64 - 2048, z = Math.floor(k / 65) * 64 - 1024;
        const e = (p.lon - 7.425) * 80500, n = (p.lat - 43.735) * 111100;
        assert(Math.abs(.8 * e + .6 * n - 400 - x) < .001);
        assert(Math.abs(.6 * e - .8 * n + 150 - z) < .001);
        const d = delta(x, z);
        if (d === undefined) p.height = undefined;
        else if (z >= 832) p.height = k % 10 ? 47 : 1000;
        else p.height = 47 + original[index(x, z)] + d;
      }
      return points;
    },
  };
}

let credit;
const heights = await terrainIon(cesium(() => 12), data, c => { credit = c; });
assert.equal(credit, provider.credit);
assert(heights instanceof Float32Array && heights.length === original.length);
assert(heights.every(Number.isFinite));
const change = (x, z) => heights[index(x, z)] - original[index(x, z)];
assert(Math.abs(change(-1024, -768) - 12 * .78) < .001, "Coteaux");
assert(Math.abs(change(960, -640) - 12 * .16) < .001, "Ville");
assert(Math.abs(change(-1024, -736) - (change(-1024, -768) + change(-1024, -704)) / 2) < .001);
for (const [x, z] of data.shore) {
  assert.equal(change(Math.round(x / 8) * 8, Math.round(z / 8) * 8), 0, "Littoral");
}

const local = niveaux(data), connected = niveaux({ ...data, heights });
for (const id of [40, 1074, 578, 1265, 41, 110, 68, 448, 33, 83, 2274, 567, 845, 100, 17, 108, 1747]) {
  for (const [x, z] of data.roads[id][1]) {
    const k = index(Math.round(x / 8) * 8, Math.round(z / 8) * 8);
    assert.equal(connected[k], local[k], "Chaussée " + id);
  }
}
for (const [x, z] of [[80, -96], [256, -128], [-920, 312], [-1240, 256], [-704, 128]]) {
  assert.equal(change(x, z), 0, "Zone protégée");
}

const partial = await terrainIon(cesium((x, z) => {
  if (x === -1024 && z === -768) return undefined;
  if (x === 0 && z === -768) return 3000;
  return 200;
}), data);
for (const x of [-1024, 0]) {
  assert.equal(partial[index(x, -768)], original[index(x, -768)], "Tuile absente ou aberrante");
}
assert(partial.every((h, k) => Math.abs(h - original[k]) <= 28.001));
assert(partial[index(-960, -768)] - original[index(-960, -768)] <= 6.001, "Raccord");
await assert.rejects(terrainIon(cesium(() => undefined), data), /Couverture/);
assert.deepEqual(Float32Array.from(data.heights), original);
console.log("Terrain ion simulé, référence marine, raccords et secteurs protégés vérifiés.");
