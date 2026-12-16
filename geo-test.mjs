import assert from "node:assert/strict";
import { toGeo, fromGeo, heading } from "./src/geo.js";

function close(actual, expected) {
  assert(Math.abs(actual - expected) < 1e-8, actual + " ≠ " + expected);
}

assert.deepEqual(toGeo(-400, 150), {lon: 7.425, lat: 43.735});
assert.deepEqual(fromGeo(7.425, 43.735), {x: -400, z: 150});

for (const [x,z] of [[-2048,-1024], [2048,1024], [0,0], [57,-127], [-698,92], [252,-128]]) {
  const {lon,lat} = toGeo(x,z);
  const back = fromGeo(lon,lat);
  close(back.x,x);
  close(back.z,z);
}

// Un pas de 100 mètres selon chacun des quatre points cardinaux.
for (const [dx,dz,east,north,cap] of [
  [60,-80,0,100,0], [80,60,100,0,90],
  [-60,80,0,-100,180], [-80,-60,-100,0,270],
]) {
  const {lon,lat} = toGeo(-400+dx,150+dz);
  close((lon-7.425)*80500,east);
  close((lat-43.735)*111100,north);
  const yaw = Math.atan2(-dx,-dz);
  close(heading(yaw),cap);
}
close(heading(0),323.130102354156);
for(let i=-720;i<=720;i++) {
  const cap=heading(i*Math.PI/180);
  assert(cap>=0 && cap<360);
}
console.log("Origine, conversions géographiques, quatre caps et rotation complète vérifiés.");
