import assert from "node:assert/strict";
import { Vector3 } from "three";
import { ecefToGame } from "./src/geo-ion.js";

// Points ECEF de référence calculés indépendamment par latitude réduite.
const origin = new Vector3(4577211.928889293, 596507.0248642882, 4386898.671195609);
const above = new Vector3(4577265.665364918, 596514.0278577479, 4386950.520489432);
const casino = new Vector3(4576880.121933657, 596666.8803491084, 4387280.2390443);
const port = new Vector3(4577238.4026257675, 596367.4849155726, 4386897.310979923);
const matrix = ecefToGame();
const local = (point, m = matrix) => point.clone().applyMatrix4(m);

assert(local(origin).distanceTo(new Vector3(-400, 0, 150)) < 1e-7);
assert(local(above).distanceTo(new Vector3(-400, 75, 150)) < 1e-7);
assert(local(origin, ecefToGame(47)).distanceTo(new Vector3(-400, 3, 150)) < 1e-7);

// La carte historique utilise des facteurs métriques arrondis par degré.
assert(local(casino).distanceTo(new Vector3(54.304, 41, -120.322)) < 1);
assert(local(port).distanceTo(new Vector3(-517.3436, 5, 70.3248)) < .5);
assert(Math.abs(matrix.determinant() - 1) < 1e-12, "Orientation directe");
assert(Math.abs(local(casino).distanceTo(local(port)) - casino.distanceTo(port)) < 1e-7);
assert(local(casino).applyMatrix4(matrix.clone().invert()).distanceTo(casino) < 1e-7);
console.log("Origine, altitude, orientation et distances ECEF vérifiées.");
