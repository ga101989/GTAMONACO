import assert from "node:assert/strict";
import * as T from "three";
import data from "./dist/monaco.json" with { type: "json" };
import { ports } from "./src/ports.js";
import { circuitPort } from "./src/quais.js";

// Simulation minimale du canvas pour construire la scène, sans valider le rendu.
global.location = {search: ""};
global.document = {
  createElement: () => ({
    getContext: () => new Proxy({}, {get: (_,key) => key==="getImageData"
      ? () => ({data: new Uint8Array(4096*2048*4).fill(255)}) : () => {} }),
  }),
};
const {monaco, altitude, real, spots} = await import("./src/monaco.js");
const {game} = await import("./src/jeu.js");
assert(real);
const scene = new T.Scene();
const city = monaco(scene);
const run = game(scene,city);
const checked = new Set();
scene.traverse(o => {
  const geo = o.geometry;
  if (!geo) return;
  if (o.instanceMatrix) assert(o.instanceMatrix.array.every(Number.isFinite));
  if (checked.has(geo)) return;
  checked.add(geo);
  for (const [k,v] of Object.entries(geo.attributes))
    assert(v.array.every(Number.isFinite),geo.type+" "+k);
  geo.computeBoundingSphere();
  assert(Number.isFinite(geo.boundingSphere.radius));
});
for (const id of [108,1747,506,17,831,1171])
  for (const [x,z] of data.roads[id][1]) assert(altitude(x,z)<3,"Quai surélevé "+id);
const obstacles=[];
circuitPort({add() {},palm() {}},data.roads,altitude,p=>obstacles.push(p));
for (const [i,poly] of obstacles.entries()) {
  const bounds = new T.Box2().setFromPoints(poly.map(p=>new T.Vector2(...p))).expandByScalar(6);
  for (const [id,[w,path]] of data.roads.entries()) {
    if (w<5) continue;
    for (let j=1;j<path.length;j++) {
      const [x,z]=path[j-1], [u,v]=path[j];
      if (Math.max(x,u)<bounds.min.x || Math.min(x,u)>bounds.max.x ||
        Math.max(z,v)<bounds.min.y || Math.min(z,v)>bounds.max.y) continue;
      const seg = new T.Line3(new T.Vector3(x,0,z),new T.Vector3(u,0,v));
      for(let edge=0;edge<4;edge++) {
        const [a,b]=poly[edge], [c,d]=poly[(edge+1)%4];
        for(let t=0;t<=1;t+=.01){
          const q=new T.Vector3(a+(c-a)*t,0,b+(d-b)*t);
          const near=seg.closestPointToPoint(q,true,new T.Vector3());
          assert(near.distanceTo(q)>w/2, "Emprise "+i+" sur voie "+id);
        }
      }
    }
  }
}
function land(x,z) {
  let inside = false;
  const shore=data.shore;
  for(let i=1;i<shore.length;i++){
    const [a,b]=shore[i-1],[u,v]=shore[i];
    if ((a>x)!==(u>x) && z < b+(v-b)*(x-a)/(u-a)) inside=!inside;
  }
  return inside;
}
let boats=0;
ports({add(){},yacht(x,z,s,a){
  boats++;
  for(const d of [-10.8,0,10.8]) {
    const u=x+d*s*Math.sin(a),v=z+d*s*Math.cos(a);
    assert(!land(u,v),"Yacht hors bassin "+boats);
  }
}},data.shore);
assert(boats>200);
run.action("e");
assert.equal(run.h.car?.type,1);
const recovered = run.h.car, previous = recovered.p.clone();
recovered.speed = 16;
run.action("t");
assert.equal(run.h.car,recovered);
assert.equal(recovered.speed,0);
assert(recovered.p.distanceTo(previous)>=4);
assert.equal(run.message,"Véhicule replacé sur la route");
run.action("e");
run.action("k");
assert(run.godMode);
const target = run.nearest(run.h);
assert(target);
target.owner = 1;
run.action("e");
assert.equal(run.h.car, target);
assert.equal(run.h.stars, 0);
run.step(1/60,0);
assert.equal(run.alarm.units.length, 0);
run.action("e");
run.action("k");
assert(!run.godMode);
assert(run.travel(...spots[1].slice(1)));
assert(run.h.p.distanceTo(run.heroes[1].p)>1);
console.log(checked.size+" géométries, "+boats+" bateaux, "+obstacles.length+" emprises et voyage rapide vérifiés.");
