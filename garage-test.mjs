import assert from "node:assert/strict";
import { NodeIO, getBounds } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { Scene, PerspectiveCamera, Vector3, Group, Mesh, BufferGeometry, BufferAttribute, Matrix4, MeshBasicMaterial, Box3, Raycaster } from "three";
import { mirrorGlass } from "./src/retroviseurs.js";
import { steeringWheel } from "./src/volant.js";
import { instrumentSurfaces } from "./src/combine.js";
import { parc, equip } from "./src/parc.js";
import { driverEye, driverCamera, cockpit } from "./src/camera-voiture.js";
import { vehicle, drive, pose } from "./src/vehicules.js";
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
  // Construire les géométries réelles sans textures pour vérifier le découpage.
  const model=new Group();
  let triangleCount=0;
  for(const node of doc.getRoot().listNodes()) {
    for(const primitive of node.getMesh()?.listPrimitives() || []) {
      const positions=primitive.getAttribute("POSITION");
      const values=new Float32Array(positions.getCount()*3);
      for(let j=0;j<positions.getCount();j++) values.set(positions.getElement(j,[]),j*3);
      const geometry=new BufferGeometry();
      geometry.setAttribute("position",new BufferAttribute(values,3));
      const indices=primitive.getIndices();
      if(indices) geometry.setIndex(Array.from(indices.getArray()));
      triangleCount+=(indices?.getCount() ?? positions.getCount())/3;
      const mesh=new Mesh(geometry,new MeshBasicMaterial());
      mesh.material.name=primitive.getMaterial()?.getName() || "";
      new Matrix4().fromArray(node.getWorldMatrix()).decompose(mesh.position,mesh.quaternion,mesh.scale);
      model.add(mesh);
    }
  }
  const glass=mirrorGlass(model,spec.id);
  assert.equal(glass.filter(Boolean).length,spec.id==="amr23" ? 2 : 3);
  for(const mirror of glass) {
    if(!mirror) continue;
    const positions=mirror.geometry.getAttribute("position");
    assert(positions.count>=3,spec.id+" : surface réfléchissante trouvée");
    assert(mirror.geometry.getAttribute("uv").array.every(Number.isFinite));
    model.remove(mirror);
  }
  const steering=steeringWheel(model,spec.id);
  assert(steering.children.length>0,spec.id+" : volant trouvé");
  const movingBounds=new Box3();
  for(const mesh of steering.children) {
    const positions=mesh.geometry.getAttribute("position"), indices=mesh.geometry.index;
    for(let j=0;j<(indices?.count ?? positions.count);j++) movingBounds.expandByPoint(new Vector3().fromBufferAttribute(positions,indices ? indices.getX(j) : j));
  }
  const dimensions=movingBounds.getSize(new Vector3());
  assert(dimensions.x>.15 && dimensions.x<.42,spec.id+" : volant complet");
  assert(dimensions.y>.1 && dimensions.y<.42,spec.id+" : tableau de bord fixe");
  const original=steering.children[0].geometry.getAttribute("position").array.slice();
  for(const angle of [1,-1,0]) {steering.rotation.z=angle;model.updateMatrixWorld(true);}
  assert.deepEqual(steering.children[0].geometry.getAttribute("position").array,original);
  let remaining=0;
  model.traverse(obj=>{if(obj.isMesh && !obj.userData.steeringAddition) remaining+=(obj.geometry.index?.count ?? obj.geometry.getAttribute("position").count)/3;});
  assert.equal(remaining,triangleCount,spec.id+" : triangles conservés");
  const cluster=instrumentSurfaces(model,spec.id);
  assert.equal(cluster.faces.length,{gt3:2,turbo:5,golf:1,amr23:0}[spec.id],spec.id+" : logements des instruments");
  for(const face of cluster.faces) {
    assert(!face.visible,spec.id+" : affichage dynamique réservé à la vue intérieure");
    for(const name of ["position","normal","uv"])assert(face.geometry.getAttribute(name).array.every(Number.isFinite),spec.id+" : surface finie");
    assert(face.material.depthTest,spec.id+" : profondeur du logement conservée");
  }
  if(spec.id==="golf") assert.equal(cluster.faces[0].geometry.getAttribute("position").count,18,"Golf : seulement les deux faces et l’écran central");
  if(spec.id==="turbo") {
    model.updateMatrixWorld(true);
    const dash=[];
    model.traverse(o=>{if(o.isMesh && o.parent!==steering && /^(black|930_plastics)$/.test(o.material.name))dash.push(o);});
    const eye=new Vector3(...driverEye({spec}));
    for(const face of cluster.faces) {
      const target=face.getWorldPosition(new Vector3());
      const ray=new Raycaster(eye,target.clone().sub(eye).normalize(),0,eye.distanceTo(target)-.001);
      assert.equal(ray.intersectObjects(dash,false).length,0,"930 : le tableau de bord ne traverse pas les cadrans");
    }
  }
  if(spec.id==="turbo") {
    const interior=doc.getRoot().listNodes().find(node=>node.getName()==="Habitacle 930");
    assert(interior,"930 : habitacle intégré au GLB");
    const floor=interior.listChildren().find(node=>node.getName().startsWith("Plancher"));
    const floorBounds=getBounds(floor);
    assert(floorBounds.min[2]<-1 && floorBounds.min[1]<.24 && floorBounds.max[1]>.8,"930 : sous-plancher et tablier avant fermés");
    const bounds=getBounds(interior);
    assert(bounds.min[1]>.18 && bounds.max[1]<1.25,"930 : sellerie entre plancher et pavillon");
    assert(bounds.min[0]>-.72 && bounds.max[0]<.72,"930 : garnitures dans l’habitacle");
    assert(interior.listChildren().some(node=>node.getName().startsWith("Siège conducteur")));
    assert(interior.listChildren().some(node=>node.getName().startsWith("Siège passager")));
    const leather=doc.getRoot().listMaterials().find(material=>material.getName()==="930 cuir grainé");
    assert(leather.getNormalTexture() && leather.getMetallicFactor()===0);
  }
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
    if(spec.id==="turbo") {
      const bounds=getBounds(hub);
      assert(bounds.max[0]-bounds.min[0]<.32,"930 : axe du pneu aligné avec l’essieu");
    }
  }
  assert.equal(quadrants.size,4);
  const old=v.spec;
  assert(!equip(v,i,{real:true,clear:()=>false},[v]));
  assert.equal(v.spec,old);
  assert(equip(v,i,city,[v]));
  assert.equal(v.spec,spec);
  const eye = driverEye(v);
  assert(eye.every((value,axis)=>value>min[axis] && value<max[axis]),spec.id+" : siège conducteur");
  const camera = new PerspectiveCamera();
  v.root.rotation.set(.03,1.2,.04,"YXZ");
  const expected = v.root.localToWorld(new Vector3(...eye));
  driverCamera(camera,v,0,0,new Vector3());
  assert(camera.position.distanceTo(expected)<1e-6);
  assert(camera.getWorldDirection(new Vector3()).distanceTo(new Vector3(0,0,-1).applyQuaternion(v.root.quaternion))<1e-6);
  pose(v);
  assert(Math.abs(2*(v.r+v.half)-spec.length)<1e-6);
  const before=v.travelled;
  for(let k=0;k<15;k++) drive(v,1/60,new Set(["z","q"]),city,[v],assert.fail);
  assert(v.travelled<before && v.steer>0);
  assert(!equip(v,(i+1)%parc.length,city,[v]));
  v.speed=0;
}
const fallback=cockpit();
fallback.update(v);
assert.equal(v.root.children.length,2);
v.loadedSpec=v.spec;
fallback.update(v);
assert.equal(v.root.children.length,1);
const network=streets(data.roads);
assert(network.crossings.length>100);
assert(network.crossings.every(c=>network.occupied(c.x,c.z,0)));
const junction=streets([[7,[[0,0],[40,0]]],[6,[[9,-20],[9,20]]]]);
assert(junction.occupied(9,4,0,junction.segments[0]));
assert(!junction.occupied(16,4,0,junction.segments[0]));
assert(!junction.crossings.some(c=>c.x===9 && c.z===0));
console.log(parc.length+" GLB, 16 roues, crédits, échanges et "+network.crossings.length+" passages piétons vérifiés.");
