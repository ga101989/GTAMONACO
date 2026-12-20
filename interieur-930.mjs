import fs from "node:fs/promises";
import sharp from "sharp";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { compactPrimitive, meshopt, prune } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

// Adapter l'habitacle normalisé sans modifier les roues ni les surfaces des miroirs.
await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready]);
const file="assets/voitures/turbo.glb";
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "meshopt.decoder":MeshoptDecoder,"meshopt.encoder":MeshoptEncoder,
});
const doc=await io.read(file), root=doc.getRoot(), scene=root.listScenes()[0];
for(const node of [...root.listNodes()]) if(node.getName()==="Habitacle 930") node.dispose();
// Les pneus avant du modèle source sont déjà braqués de 18,6°.
// Leur axe géométrique doit coïncider avec X avant la rotation de roulement.
for(const wheel of root.listNodes().filter(node=>/^Roue[12]$/.test(node.getName()))) {
  const extras=wheel.getExtras();
  if(extras.axleAligned) continue;
  const alignment=doc.createNode("Alignement essieu 930");
  alignment.setRotation(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),.3245).toArray());
  for(const child of [...wheel.listChildren()]) alignment.addChild(child);
  wheel.addChild(alignment);
  wheel.setExtras({...extras,axleAligned:true});
}
const buffer=root.listBuffers()[0];
const group=doc.createNode("Habitacle 930");
scene.addChild(group);
const leather=doc.createMaterial("930 cuir grainé").setBaseColorFactor([.012,.014,.017,1]).setMetallicFactor(0).setRoughnessFactor(.55);
const inset=doc.createMaterial("930 cuir plissé").setBaseColorFactor([.016,.018,.021,1]).setMetallicFactor(0).setRoughnessFactor(.68);
const carpet=doc.createMaterial("930 moquette anthracite").setBaseColorFactor([.012,.014,.017,1]).setMetallicFactor(0).setRoughnessFactor(.97);
const metal=doc.createMaterial("930 aluminium brossé").setBaseColorFactor([.30,.33,.36,1]).setMetallicFactor(.8).setRoughnessFactor(.38);
const stitch=doc.createMaterial("930 coutures").setBaseColorFactor([.09,.095,.10,1]).setMetallicFactor(0).setRoughnessFactor(.85);
const red=doc.createMaterial("930 boucles de ceinture").setBaseColorFactor([.32,.006,.008,1]).setMetallicFactor(0).setRoughnessFactor(.55);

// Grain original reproductible, intégré dans le GLB en texture normale.
let seed=930;
const noise=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
const size=256, heights=Float32Array.from({length:size*size},()=>noise());
const pixels=new Uint8Array(size*size*3);
for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
  const i=y*size+x;
  const dx=(heights[y*size+(x+1)%size]-heights[y*size+(x+size-1)%size])*.16;
  const dy=(heights[((y+1)%size)*size+x]-heights[((y+size-1)%size)*size+x])*.16;
  const n=new T.Vector3(-dx,-dy,1).normalize();
  pixels.set(n.toArray().map(value=>Math.round((value*.5+.5)*255)),i*3);
}
const image=await sharp(pixels,{raw:{width:size,height:size,channels:3}}).png().toBuffer();
const grain=doc.createTexture("Grain cuir 930").setImage(image).setMimeType("image/png");
for(const material of [leather,inset]) material.setNormalTexture(grain).setNormalScale(.35);

const parts=new Map();
let section="Habitacle";
function mesh(name,geometry,material,x,y,z,rx=0,ry=0) {
  geometry.rotateX(rx).rotateY(ry).translate(x,y,z);
  const key=section+" / "+material.getName();
  if(!parts.has(key)) parts.set(key,{material,geometries:[]});
  parts.get(key).geometries.push(geometry);
}
function storeMesh(name,geometry,material) {
  const primitive=doc.createPrimitive().setMaterial(material);
  for(const [source,target,type] of [["position","POSITION","VEC3"],["normal","NORMAL","VEC3"],["uv","TEXCOORD_0","VEC2"]]) {
    const attribute=geometry.getAttribute(source);
    if(attribute) primitive.setAttribute(target,doc.createAccessor().setBuffer(buffer).setType(type).setArray(new Float32Array(attribute.array)));
  }
  if(geometry.index) primitive.setIndices(doc.createAccessor().setBuffer(buffer).setType("SCALAR").setArray(new Uint32Array(geometry.index.array)));
  const node=doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive));
  group.addChild(node);
  geometry.dispose();
}
function pad(name,x,y,z,w,h,d,material,rx=0,radius=.035) {
  mesh(name,new RoundedBoxGeometry(w,h,d,4,Math.min(radius,w/3,h/3,d/3)),material,x,y,z,rx);
}
function piping(name,points,radius=.002) {
  const curve=new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point)));
  mesh(name,new T.TubeGeometry(curve,48,radius,6,false),stitch,0,0,0);
}

// Les dossiers noirs d'origine sont des îlots distincts de la garniture commune.
for(const node of root.listNodes()) for(const primitive of node.getMesh()?.listPrimitives() || []) {
  if(primitive.getMaterial()?.getName()!=="black") continue;
  const position=primitive.getAttribute("POSITION"), indices=primitive.getIndices();
  const transform=new T.Matrix4().fromArray(node.getWorldMatrix());
  const kept=[];
  for(let i=0;i<indices.getCount();i+=3) {
    const vertices=[0,1,2].map(j=>new T.Vector3().fromArray(position.getElement(indices.getScalar(i+j),[])).applyMatrix4(transform));
    const seat=vertices.every(v=>Math.abs(v.x)>.09 && Math.abs(v.x)<.52 && v.y>.68 && v.y<1.05 && v.z>.325 && v.z<.485);
    const placeholder=vertices.every(v=>Math.abs(v.x)<.70 && v.y>.65 && v.y<.86 && v.z>-.54 && v.z<1.32);
    if(!seat && !placeholder) kept.push(indices.getScalar(i),indices.getScalar(i+1),indices.getScalar(i+2));
  }
  primitive.setIndices(doc.createAccessor().setBuffer(buffer).setType("SCALAR").setArray(new Uint32Array(kept)));
  compactPrimitive(primitive);
}
for(const side of [-1,1]) {
  const x=side*.32;
  section=side<0 ? "Siège conducteur" : "Siège passager";
  // Assise basse, bourrelets latéraux et dossier incliné vers l'arrière.
  pad("Assise cuir",x,.465,.17,.48,.12,.58,leather,.04);
  pad("Coussin d'assise",x,.530,.12,.29,.055,.44,inset,.04,.025);
  for(const edge of [-1,1]) {
    pad("Bourrelet d'assise",x+edge*.195,.535,.17,.09,.13,.52,leather,.04);
    const profile=[[0,-.225],[.033,-.21],[.048,-.16],[.050,-.04],[.043,.10],[.032,.18],[.015,.22],[0,.225]];
    mesh("Bourrelet sculpté de dossier",new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),24).scale(1,1,1.2),leather,x+edge*.186,.78,.487,.13);
  }
  pad("Coque de dossier",x,.765,.555,.46,.49,.11,leather,.13);
  pad("Dossier central",x,.78,.475,.29,.40,.06,inset,.13,.025);
  for(let pleat=-3;pleat<=3;pleat++) {
    pad("Plissé assise",x,.559,.12+pleat*.054,.27,.013,.045,inset,.04,.006);
    pad("Plissé dossier",x,.78+pleat*.048,.439+pleat*.006,.27,.040,.012,inset,.13,.005);
  }
  for(const edge of [-1,1]) {
    mesh("Tige appui-tête",new T.CylinderGeometry(.009,.009,.105,10),metal,x+edge*.07,1.027,.60);
    piping("Couture du bourrelet",[[x+edge*.18,.58,.428],[x+edge*.183,.73,.445],[x+edge*.183,.88,.465],[x+edge*.17,.97,.49]]);
  }
  pad("Appui-tête",x,1.09,.602,.29,.17,.13,leather,.05,.043);
  pad("Face appui-tête",x,1.09,.542,.25,.13,.012,inset,.05,.005);
  pad("Rail de siège",x,.380,.17,.38,.045,.48,metal);
  pad("Boucle de ceinture",x-side*.245,.495,.28,.035,.075,.05,leather,-.12,.01);
  pad("Déverrouillage ceinture",x-side*.245,.535,.28,.030,.01,.038,red,0,.003);
  pad("Tapis de sol",x,.30,-.31,.43,.018,.49,carpet,0,.006);
  section="Garnitures de portes";
  // Panneau de porte avec vide-poche, poignée et accoudoir.
  pad("Bas de porte moquetté",side*.676,.405,.095,.03,.24,2.29,carpet,0,.008);
  pad("Flanc du repose-pieds",side*.676,.53,-.65,.03,.42,.80,carpet,0,.008);
  pad("Sangle de ceinture",side*.64,.91,.56,.035,.40,.006,carpet,.03,.002);
  pad("Garniture de porte",side*.666,.65,.16,.035,.30,.87,leather,0,.01);
  pad("Accoudoir de porte",side*.63,.68,.17,.09,.05,.32,leather,0,.02);
  pad("Poignée de porte",side*.641,.785,-.06,.02,.018,.11,metal,0,.006);
  pad("Poche de porte",side*.634,.515,.28,.07,.07,.34,carpet,0,.015);
  mesh("Haut-parleur de porte",new T.CylinderGeometry(.055,.055,.008,32).rotateZ(Math.PI/2),carpet,side*.638,.57,-.09);
  mesh("Cerclage haut-parleur",new T.TorusGeometry(.056,.003,6,32).rotateY(Math.PI/2),metal,side*.632,.57,-.09);
  section="Banquette arrière";
  // Petites places arrière sous la tablette, aux proportions de la caisse.
  pad("Assise arrière",x,.54,1.02,.43,.07,.28,leather,0,.025);
  pad("Dossier arrière",x,.735,1.205,.43,.33,.07,inset,.14,.025);
}
section="Plancher";
pad("Sous-plancher fermé",0,.22,.095,1.38,.035,2.35,carpet,0,.008);
pad("Moquette du plancher",0,.285,.095,1.37,.025,2.29,carpet,0,.008);
pad("Tablier avant",0,.55,-1.03,1.30,.55,.045,carpet,-.14,.01);
section="Console centrale";
pad("Tunnel moquetté",0,.37,.10,.15,.13,.79,carpet,0,.02);
pad("Soufflet de levier",0,.485,-.22,.11,.08,.12,leather,0,.02);
mesh("Levier de vitesses",new T.CylinderGeometry(.008,.010,.15,12),metal,0,.58,-.22,.15);
mesh("Pommeau de vitesses",new T.SphereGeometry(.027,20,12),leather,0,.657,-.232);
pad("Frein à main",.09,.46,.04,.025,.025,.22,leather,-.12,.01);

// Cuir et moquette d'origine sans finition métallique artificielle.
for(const material of root.listMaterials()) {
  if(["black","930_plastics"].includes(material.getName())) material.setMetallicFactor(.02).setRoughnessFactor(.78);
  if(material.getName()==="black") material.setBaseColorFactor([.016,.018,.021,1]);
}
for(const [name,{material,geometries}] of parts) {
  const expanded=geometries.map(geometry=>geometry.index ? geometry.toNonIndexed() : geometry);
  storeMesh(name,mergeGeometries(expanded),material);
  for(const geometry of new Set([...geometries,...expanded])) geometry.dispose();
}
group.setExtras({description:"Habitacle Riviera 930, sièges plissés et garnitures créés pour le jeu",version:1});
await doc.transform(prune(),meshopt({encoder:MeshoptEncoder,level:"medium"}));
const output=await io.writeBinary(doc);
await fs.writeFile(file,output);
console.log("Habitacle 930 intégré au GLB",output.byteLength,"octets");
