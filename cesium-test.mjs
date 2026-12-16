import assert from "node:assert/strict";
import {Scene} from "three";

global.location={search:""};
global.document={
  createElement:()=>({
    getContext:()=>new Proxy({}, {get:(_,key)=>key==="getImageData"
      ? ()=>({data:new Uint8Array(4096*2048*4).fill(255)}):()=>{} }),
  }),
};
const {terrainTile,departure}=await import("./src/cesium.js");
const {toGeo}=await import("./src/geo.js");
const {altitude,monaco}=await import("./src/monaco.js");
const {game}=await import("./src/jeu.js");
const {sampleRoute}=await import("./src/route-cesium.js");
for(const [x,z] of [[57,-127],[-710,124],[252,-128],[810,-415]]) {
  const {lat,lon}=toGeo(x,z), rad=Math.PI/180;
  const tile=terrainTile({north:(lat+.0002)*rad,south:(lat-.0002)*rad,
    west:(lon-.0002)*rad,east:(lon+.0002)*rad},5);
  assert(Math.abs(tile[12]-altitude(x,z))<.001);
  assert(tile.every(Number.isFinite));
}
assert(terrainTile({west:0,east:.01,north:0,south:-.01},33).every(y=>y===0));
const scene=new Scene(), city=monaco(scene), run=game(scene,city);
const before=run.h.p.clone();
assert(!departure(run,{real:true,clear:()=>false}));
assert(run.h.p.equals(before) && !run.h.car);
assert(departure(run,city));
assert.equal(run.h.car,run.cars[0]);
assert.equal(run.h.stars,0);
const {x,z}=sampleRoute(168);
assert(Math.hypot(run.h.p.x-x,run.h.p.z-z)<45);
assert(!departure(run,city));
const initial=run.h.p.clone();
run.keys.add("z");
for(let i=0;i<120;i++) run.step(1/90,run.h.car.yaw);
assert(run.h.p.distanceTo(initial)>10);
assert(run.h.car.speed>10);
console.log("Relief Cesium, refus du départ bloqué, départ au port et accélération vérifiés.");
