import assert from "node:assert/strict";
import { NodeIO, getBounds } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import sharp from "sharp";
import { prepareRig } from "./src/articulations.js";
import { Scene, Vector3, Mesh, BufferGeometry, Float32BufferAttribute } from "three";
import data from "./dist/monaco.json" with { type: "json" };

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({"meshopt.decoder":MeshoptDecoder});
const root = (await io.read("assets/pnj/pnj.glb")).getRoot();
const models = root.getDefaultScene().listChildren();
const ids = new Set(models.map(n=>n.getName()));
assert.equal(models.length,23);
assert.equal(ids.size,23);
for (const node of models) {
  const name = node.getName(), {min,max} = getBounds(node);
  assert(Math.abs(min[1]) < .002,name+" contact au sol");
  assert(Math.abs(max[1]-node.getExtras().height) < .002,name+" taille");
  assert(max[1]>1.2 && max[1]<2,name+" échelle");
  const [p] = node.getMesh().listPrimitives();
  const count = p.getAttribute("POSITION").getCount();
  for (const key of ["POSITION","NORMAL","TEXCOORD_0"]) {
    const attr = p.getAttribute(key);
    assert.equal(attr.getCount(),count);
    assert(attr.getArray().every(Number.isFinite),name+" "+key);
  }
  // Vérifier le squelette même dans Node, sans moteur de rendu.
  const coords=new Float32Array(count*3);
  const position=p.getAttribute("POSITION");
  for(let i=0;i<count;i++) coords.set(position.getElement(i,[]),i*3);
  const geo=new BufferGeometry().setAttribute("position",new Float32BufferAttribute(coords,3));
  const template=new Mesh(geo);
  template.name=name;
  template.userData=node.getExtras();
  template.position.fromArray(node.getTranslation());
  template.scale.fromArray(node.getScale());
  const {group,animate}=prepareRig(template)();
  const mesh=group.children[0], vertex=new Vector3();
  const weights=geo.attributes.skinWeight.array;
  for(let i=0;i<weights.length;i+=4)
    assert(Math.abs(weights[i]+weights[i+1]+weights[i+2]+weights[i+3]-1)<.0001,name+" poids");
  const walks=/^(walking-|traveler-|female-office|office-worker-character)/.test(name);
  if(walks) {
    const mins=[];
    for(let i=0;i<12;i++){
      animate({phase:i*Math.PI/6,moving:true},1);
      group.updateMatrixWorld(true);
      let ymin=Infinity;
      for(let j=0;j<count;j++){
        mesh.getVertexPosition(j,vertex).applyMatrix4(mesh.matrixWorld);
        assert(Number.isFinite(vertex.lengthSq()));
        ymin=Math.min(ymin,vertex.y);
      }
      mins.push(ymin);
    }
    assert(mins.every(y=>Math.abs(y)<.005),name+" appui des pieds");
  }
  const indices = p.getIndices().getArray();
  assert(indices.length>0 && indices.length%3===0 && indices.length<=45000,name+" triangles");
  assert(indices.every(i=>i<count),name+" indices");
  const mat = p.getMaterial();
  for (const [texture,size] of [[mat.getBaseColorTexture(),512],[mat.getNormalTexture(),256],
    [mat.getMetallicRoughnessTexture(),256]]) {
    assert.equal(texture.getMimeType(),"image/webp");
    const {info} = await sharp(texture.getImage()).raw().toBuffer({resolveWithObject:true});
    assert.deepEqual([info.width,info.height],[size,size],name+" texture");
  }
}

// Simuler les trajets OSM sans le masque des bâtiments ni les véhicules.
global.location = {search:""};
const {population} = await import("./src/population.js");
const {height} = await import("./src/monde.js");
const scene = new Scene(), hero = {p:new Vector3(57,42,-127)};
const tick = population(scene,[],null,data.roads);
const people = scene.children.filter(o=>o.userData.pnj);
assert.deepEqual(new Set(people.map(o=>o.userData.pnj.id)),ids);
const initial = people.map(o=>o.position.clone());
for (let frame=0;frame<60;frame++) tick(1/30,hero);
let moving = 0;
for (const [i,o] of people.entries()) {
  const {x,y,z}=o.position, npc=o.userData.pnj;
  assert([x,y,z,o.rotation.y,npc.phase].every(Number.isFinite),npc.id);
  assert(Math.abs(y-height(x,z))<.002,npc.id+" relief");
  if (o.visible && npc.moving && o.position.distanceTo(initial[i])>.5) moving++;
}
assert(moving>0,"Aucun piéton en mouvement au Casino");
hero.p.set(5000,0,5000);
tick(1/30,hero);
assert(people.every(o=>!o.visible),"Masquage à distance");
console.log(ids.size+" modèles de PNJ, "+root.listTextures().length+" textures, "+
  people.length+" placements simulés et déplacement au Casino vérifiés.");

const {panoramaURL}=await import("./src/survol.js");
const locationURL=new URL(panoramaURL(-400,150));
assert.equal(locationURL.searchParams.get("viewpoint"),"43.735000,7.425000");
assert.equal(locationURL.searchParams.get("map_action"),"pano");
const {circuit}=await import("./src/circuit.js");
global.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})};
const gridScene=new Scene();
circuit(gridScene,{add(){}},data,height,()=>true);
const grid=gridScene.getObjectByName("Grille Albert-Ier").geometry;
assert.equal(grid.getIndex().count,600);
assert.equal(gridScene.children.filter(o=>o.name==="MONTE-CARLO").length,2);
assert.equal(gridScene.children.filter(o=>o.name.includes("R I V I E R A")).length,2);
const points=grid.attributes.position;
for(let i=0;i<points.count;i++){
  const h=height(points.getX(i),points.getZ(i));
  assert(Math.abs(points.getY(i)-h-.034)<.003);
}
console.log("Appuis des cinq marcheurs, grille de départ, portiques et coordonnées du survol vérifiés.");
