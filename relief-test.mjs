import assert from "node:assert/strict";
import data from "./dist/monaco.json" with { type: "json" };
import { altitude } from "./src/monaco.js";
import { niveaux } from "./src/quais.js";

// Mesurer sur les triangles réellement utilisés pour la pose du véhicule.
// Pente sur 1 m et dévers sur 4 m, avec un échantillon par mètre.
function controle(ids, pente, devers, bosse) {
  for (const id of ids) {
    const path = id === "tunnel" ? data.tunnel : data.roads[id][1];
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1], [u, v] = path[i];
      const l = Math.hypot(u - x, v - z);
      if (!l) continue;
      const c = (u - x) / l, s = (v - z) / l;
      for (let t = 0; t < l; t++) {
        const h = (d, b = 0) => altitude(x + (t + d) * c - b * s, z + (t + d) * s + b * c);
        const ref = `voie ${id}, segment ${i} à ${t} m`;
        assert(Math.abs(h(0.5) - h(-0.5)) < pente, "Pente " + ref);
        assert(Math.abs(h(0, 2) - h(0, -2)) / 4 < devers, "Dévers " + ref);
        assert(Math.abs(h(-1) + h(1) - 2 * h(0)) < bosse, "Bosse " + ref);
      }
    }
  }
}

controle([33, 448, 2757, 68, "tunnel", 110], 0.04, 0.015, 0.02);
controle([41, 1265], 0.11, 0.06, 0.03);
controle([2274, 567, 1170, 1171, 831, 1747, 108, 17, 506], 0.02, 0.03, 0.01);
controle([3313, 505, 3157, 3159, 21, 350, 845, 100, 40, 1074, 578, 2580, 85, 3318, 86], 0.14, 0.08, 0.065);

const original = data.heights.slice();
const relief = niveaux(data);
assert.deepEqual(data.heights, original);
assert(relief.every(Number.isFinite));
assert(Math.abs(altitude(82, -92) - 41.8) < 0.01, "Plateau du Casino");
assert(altitude(-920, 310) > 40, "Rocher");
assert(altitude(-1242, 259) < 2, "Fontvieille");

// La correction n'altère ni la base ni le relief éloigné du circuit.
const loin = (1024 - 400) / 8 * 513 + (2048 + 800) / 8;
assert.equal(relief[loin], Math.fround(data.heights[loin]));
assert.equal(altitude(800, -400), relief[loin]);
console.log("Relief vérifié sur le circuit, le tunnel et les quais.");
