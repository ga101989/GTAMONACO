import assert from "node:assert/strict";
import { NodeIO, getBounds } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { Scene } from "three";
import { parc, equip } from "./src/parc.js";
import { vehicle, drive } from "./src/vehicules.js";
import { streets } from "./src/rues.js";
import data from "./dist/monaco.json" with { type: "json" };

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({"meshopt.decoder":MeshoptDecoder});
const v = vehicle(new Scene(), 2, 0, 0);
const city = {real:true,clear:()=>true};
for(const [i,spec] of parc.entries()){
  const doc = await io.read("assets/voitures/"+spec.id+".glb");
  const scene = doc.getRoot().listScenes()[0], {min,max}=getBounds(scene);
  assert(Math.abs(max[2]-min[2]-spec.length)<.01, spec.id+" longueur");
  assert(Math.abs(min[1])<.01,spec.id+" contact");
  const {source} = scene.getExtras();
  assert(source.author.startsWith(spec.artist));
  assert(source.source.startsWith("https://sketchfab.com/3d-models/"));
  assert(source.license.startsWith(spec.id==="golf"?"CC-BY-NC-SA-4.0":"CC-BY-4.0"));
  const quadrants=new Set();
  for(let j=1;j<=4;j++){
    const hub=doc.getRoot().listNodes().find(n=>n.getName()==="Roue"+j);
    const [x,y,z]=hub.getTranslation(), {radius}=hub.getExtras();
    assert(radius>.26 && radius<.43 && Math.abs(y-radius)<.025);
    assert(Math.abs(x)>.65 && Math.abs(z)>.95);
    quadrants.add(Math.sign(x)+","+Math.sign(z));
  }
  assert.equal(quadrants.size,4);
  const old=v.spec;
  assert(!equip(v,i,{real:true,clear:()=>false},[v]));
  assert.equal(v.spec,old);
  assert(equip(v,i,city,[v]));
  assert.equal(v.spec,spec);
  assert(Math.abs(2*(v.r+v.half)-spec.length)<1e-6);
  const before=v.travelled;
  for(let k=0;k<15;k++) drive(v,1/60,new Set(["z","q"]),city,[v],assert.fail);
  assert(v.travelled<before && v.steer>0);
  assert(!equip(v,(i+1)%parc.length,city,[v]));
  v.speed=0;
}
const network=streets(data.roads);
assert(network.crossings.length>100);
assert(network.crossings.every(c=>network.occupied(c.x,c.z,0)));
const junction=streets([[7,[[0,0],[40,0]]],[6,[[9,-20],[9,20]]]]);
assert(junction.occupied(9,4,0,junction.segments[0]));
assert(!junction.occupied(16,4,0,junction.segments[0]));
assert(!junction.crossings.some(c=>c.x===9 && c.z===0));
console.log(parc.length+" GLB, 16 roues, crédits, échanges et "+network.crossings.length+" passages piétons vérifiés.");
