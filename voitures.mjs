// Reconstruction optionnelle à partir des quatre GLB d'origine, hors du dossier public.
import { NodeIO, getBounds, Logger } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { compactPrimitive, dedup, join, meshopt, prune, simplify, textureCompress, transformMesh, weld } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
import { Matrix4 } from "three";
import fs from "node:fs/promises";
import path from "node:path";

const folder = process.argv[2];
if (!folder) throw Error("Indiquer le répertoire des quatre GLB.");
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({"meshopt.encoder":MeshoptEncoder});
await Promise.all([MeshoptEncoder.ready,MeshoptSimplifier.ready]);
const specs = [
  ["gt3", "porsche_gt3_rs.glb", 4.57, true, .32],
  ["turbo", "free_1975_porsche_911_930_turbo.glb", 4.29, true, .43],
  ["golf", "2016_volkswagen_golf_gti_clubsport_mk7.glb", 4.27, true, .82],
  ["amr23", "aston_martin_f1_amr23_2023.glb", 5.48, true, .19],
];

// La monoplace n'a pas de nœuds de roues. Séparer les îlots connexes
// au voisinage des quatre moyeux, sans couper les triangles de la suspension.
function separateF1(doc,prim) {
  const pos=prim.getAttribute("POSITION"), indices=prim.getIndices().getArray();
  const parents=Uint32Array.from({length:pos.getCount()},(_,i)=>i);
  function root(i) {
    while (parents[i]!==i) i=parents[i]=parents[parents[i]];
    return i;
  }
  for (let k=0;k<indices.length;k+=3) {
    const a=root(indices[k]);
    parents[root(indices[k+1])]=a;
    parents[root(indices[k+2])]=a;
  }
  const parts=new Map(), buckets=[[],[],[],[],[]];
  for(let i=0;i<pos.getCount();i++){
    const [x,y,z]=pos.getElement(i,[]);
    const front=z>0;
    const axle=front?1.34:-1.02;
    const zone=Math.abs(x)>.39 && Math.hypot(y-.255,z-axle)<.286 ? 1+(front?0:2)+(x<0?1:0) : 0;
    const key=root(i);
    if (!parts.has(key)) parts.set(key,zone);
    else if (parts.get(key)!==zone) parts.set(key,0);
  }
  for(let i=0;i<indices.length;i+=3)
    buckets[parts.get(root(indices[i]))].push(indices[i],indices[i+1],indices[i+2]);
  return buckets.map((list,slot)=>{
    if (!list.length) return null;
    const p=prim.clone().setIndices(doc.createAccessor().setType("SCALAR")
      .setBuffer(prim.getIndices().getBuffer()).setArray(Uint32Array.from(list)));
    compactPrimitive(p);
    return [slot,p];
  }).filter(Boolean);
}

for(const [id,file,length,flip,ratio] of specs){
  const doc=await io.read(path.join(folder,file));
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  const root=doc.getRoot(), scene=root.listScenes()[0], nodes=root.listNodes();
  const source=root.getAsset().extras;
  for (const ext of root.listExtensionsUsed()) ext.dispose();
  const mats=root.listMaterials();
  if(id==="turbo") nodes[140].setMesh(null); // ombre plate du studio
  const {min,max}=getBounds(scene);
  const scale=length/(max[2]-min[2]), sign=flip?-1:1;
  const normalize=new Matrix4().makeScale(scale*sign,scale,scale*sign)
    .multiply(new Matrix4().makeTranslation(-(min[0]+max[0])/2,-min[1],-(min[2]+max[2])/2));
  const groups=Array.from({length:5},(_,i)=>doc.createNode(i?"Roue"+i:"Caisse"));
  const meshes=[];
  for(const [i,n] of nodes.entries()){
    if(!n.getMesh()) continue;
    const m=n.getMesh().clone();
    transformMesh(m,n.getWorldMatrix());
    for(const p of m.listPrimitives()){
      const mat=mats.indexOf(p.getMaterial());
      if(id==="turbo" && mat===10) continue; // vernis coplanaire avec la peinture
      p.setAttribute("TANGENT",null);
      if(id==="amr23") {
        meshes.push(...separateF1(doc,p));
        continue;
      }
      let slot=0;
      if(id==="gt3" && [27,28,84].includes(mat)) slot=i<378?1:i<388?3:i<398?2:4;
      if(id==="golf" && i<42) slot=1+Math.floor((i-6)/9);
      if(id==="turbo") slot=({8:4,9:4,11:2,12:2,88:1,89:1,117:3,118:3,120:1})[i]||0;
      meshes.push([slot,p]);
    }
  }
  scene.listChildren().forEach(n=>scene.removeChild(n));
  groups.forEach(n=>scene.addChild(n));
  for (const [slot,p] of meshes) {
    const m=doc.createMesh().addPrimitive(p);
    transformMesh(m,normalize.toArray());
    groups[slot].addChild(doc.createNode().setMesh(m));
  }
  for (const group of groups.slice(1)) {
    const {min,max}=getBounds(group);
    const hub=min.map((v,i)=>(v+max[i])/2);
    if(!hub.every(Number.isFinite)) throw Error(id+" moyeu absent");
    console.log(id,group.getName(),hub.map(x=>+x.toFixed(3)),max.map((v,i)=>+(v-min[i]).toFixed(3)));
    group.setTranslation(hub).setExtras({radius:(max[1]-min[1])/2});
    const offset=new Matrix4().makeTranslation(...hub.map(v=>-v));
    for (const n of group.listChildren()) transformMesh(n.getMesh(),offset.toArray());
  }
  await doc.transform(prune(),dedup(),join(),weld(),
    simplify({simplifier:MeshoptSimplifier,ratio,error:.0012}),prune(),
    textureCompress({encoder:sharp,targetFormat:"webp",resize:id==="amr23"?[2048,2048]:[1024,1024],quality:87}),
    meshopt({encoder:MeshoptEncoder,level:"medium",quantizePosition:15,quantizeNormal:10}));
  scene.setExtras({source,conversion:"Riviera • échelle métrique, roues articulées, maillages simplifiés, textures WebP."});
  const buf=await io.writeBinary(doc);
  await fs.writeFile("assets/voitures/"+id+".glb",buf);
  console.log(id,buf.length,source?.author,root.listMeshes().flatMap(m=>m.listPrimitives()).reduce((v,p)=>v+p.getIndices().getCount()/3,0));
}
