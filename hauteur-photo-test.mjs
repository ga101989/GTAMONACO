import assert from "node:assert/strict";
import {hauteurPhoto} from "./src/hauteur-photo.js";
for (const start of [92,71]) {
  let level=start;
  for (const h of [undefined,-35518,-221,NaN,Infinity,0,35000])
    level=hauteurPhoto(level,h,.05);
  assert.equal(level,start);
  assert.equal(hauteurPhoto(level,start+3,.016),start+3);
  assert(hauteurPhoto(level,start-2,.016)>start-2);
}
console.log("Altitudes provisoires du Casino et du Fairmont filtrées.");
