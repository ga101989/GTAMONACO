import assert from "node:assert/strict";
import {BoxGeometry,Mesh,Matrix4,Scene,PerspectiveCamera} from "three";
import {features,buildingsIon} from "./src/batiments-ion.js";
import {fixture} from "./fixture-ion.mjs";
globalThis.window=globalThis;
globalThis.location=new URL('https://test.invalid/');
globalThis.requestAnimationFrame=fn=>setTimeout(fn,2);
globalThis.cancelAnimationFrame=clearTimeout;
const {json,glb}=fixture(), scene=new Scene(), camera=new PerspectiveCamera(60,1,.1,5000);
camera.position.set(20,45,-30);
let covered,count=0;
const resource={url:"https://test.invalid/tileset.json",getDerivedResource({url}){
  count++;
  return {fetchArrayBuffer:async()=>url.endsWith('glb')?glb:new TextEncoder().encode(JSON.stringify(json)).buffer};
}};
const tiles=buildingsIon({resource,assetId:96188,scene,camera,city:{hideBuildings(fn){covered=fn;}},altitude:()=>35,status:()=>{}});
for(let i=0;i<80 && !covered;i++){
  tiles.update(800,600);
  await new Promise(resolve=>setTimeout(resolve,5));
}
assert(covered?.(20,-88) && !covered(80,-88));
assert.equal(count,2);
const building = scene.getObjectByProperty("isMesh",true);
const {styleId,uv,color} = building.geometry.attributes;
assert(building.material.vertexColors && color.count===24);
assert(styleId.array.includes(0) && styleId.array.some(style=>style>0));
assert(uv.array.every(Number.isFinite) && Math.max(...uv.array)>5);
tiles.toggle();
tiles.update(800,600);
assert.equal(covered,null);
tiles.toggle();
tiles.update(800,600);
assert(covered(20,-88));
tiles.dispose();
assert.equal(covered,null);
console.log("Lecture GLB, remplacement et restauration des bâtiments vérifiés.");

// Une rue coupe le milieu du mur, sans toucher les coins du bâtiment.
for(const [x,z,width,expected] of [[0,0,20,0],[219,-11,140,0],[60,0,20,1]]) {
  const mesh=new Mesh(new BoxGeometry(width,18,14));
  mesh.position.set(x,9,z);
  const boxes=features(mesh,new Matrix4(),()=>0,(u,v)=>Math.abs(u)<1 && Math.abs(v-7)<1);
  assert.equal(boxes.length,expected);
  assert.equal(mesh.geometry.index.count,36*expected);
}

// La couche brute doit rester indépendante du filtrage des rues et de la caméra.
const raw=buildingsIon({resource,assetId:96188,scene,camera,isolated:true,
  city:{hideBuildings(fn){covered=fn;},onRoad(){assert.fail("Découpe en mode brut");}},
  altitude(){assert.fail("Recalage en mode brut");},status:()=>{}});
assert(covered(219,-11,"fairmont") && covered(80,-88));
for(let i=0;i<80 && !scene.getObjectByProperty("isMesh",true);i++){
  raw.update(800,600);
  await new Promise(resolve=>setTimeout(resolve,5));
}
const original=scene.getObjectByProperty("isMesh",true);
assert(original && !original.geometry.attributes.styleId);
for(const angle of [Math.PI,0,Math.PI,0]){
  camera.rotation.y=angle;
  raw.update(800,600);
  assert.equal(scene.getObjectByProperty("isMesh",true),original);
}
assert.equal(count,4);
raw.toggle();
assert.equal(covered,null);
raw.toggle();
assert(covered(0,0));
raw.dispose();
assert.equal(covered,null);
