import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// Repères mesurés dans les GLB normalisés, avant vers −Z.
const mounts = {
  gt3: {center:[-.344,.855,-.26], tilt:-.35, min:[-.53,.68,-.38], max:[-.15,1.03,-.18]},
  turbo: {center:[-.296,.758,-.34], tilt:-.4, min:[-.49,.75,-.405], max:[-.10,.94,-.29]},
  golf: {center:[-.35,.897,-.319], tilt:-.35, min:[-.54,.72,-.425], max:[-.16,1.067,-.215]},
  amr23: {center:[.005,.681,-.504], tilt:0, min:[-.105,.615,-.52], max:[.115,.75,-.49]},
};

// Retrouver les pièces connexes malgré les sommets dupliqués aux coutures UV.
// La sélection porte sur leurs emprises entières pour garder les jantes intactes.
function wheelTriangles(geometry,transform,bounds,id) {
  const position = geometry.getAttribute("position");
  const index = geometry.index;
  const count = index?.count ?? position.count;
  const parents = Array.from({length:position.count},(_,i)=>i);
  function root(i) {
    while(parents[i]!==i) {
      parents[i]=parents[parents[i]];
      i=parents[i];
    }
    return i;
  }
  const points = [], shared = new Map();
  for(let i=0;i<position.count;i++) {
    const point = new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(transform);
    points.push(point);
    const key = point.toArray().map(value=>Math.round(value*10000)).join(",");
    if(shared.has(key)) parents[root(i)]=root(shared.get(key));
    else shared.set(key,i);
  }
  const vertexAt = i=>index ? index.getX(i) : i;
  for(let i=0;i<count;i+=3) {
    const a=root(vertexAt(i));
    parents[root(vertexAt(i+1))]=a;
    parents[root(vertexAt(i+2))]=a;
  }
  const boxes = new Map();
  for(let i=0;i<count;i++) {
    const vertex=vertexAt(i), group=root(vertex);
    if(!boxes.has(group)) boxes.set(group,new T.Box3());
    boxes.get(group).expandByPoint(points[vertex]);
  }
  const moving=[], fixed=[];
  const golfHub=new T.Box3(new T.Vector3(-.44,.65,-.64),new T.Vector3(-.26,.94,-.25));
  for(let i=0;i<count;i+=3) {
    const indices=[vertexAt(i),vertexAt(i+1),vertexAt(i+2)];
    const selected=bounds.containsBox(boxes.get(root(indices[0]))) ||
      (id==="golf" && golfHub.containsBox(boxes.get(root(indices[0]))));
    (selected ? moving : fixed).push(...indices);
  }
  return {moving,fixed};
}

export function steeringWheel(model,id) {
  const mount=mounts[id];
  model.updateMatrixWorld(true);
  const modelInverse=model.matrixWorld.clone().invert();
  const pivot=new T.Group();
  pivot.name="Volant";
  pivot.position.set(...mount.center);
  pivot.rotation.x=mount.tilt;
  model.add(pivot);
  model.updateMatrixWorld(true);
  const pivotInverse=pivot.matrixWorld.clone().invert();
  const bounds=new T.Box3(new T.Vector3(...mount.min),new T.Vector3(...mount.max));
  const meshes=[];
  model.traverse(obj=>{if(obj.isMesh) meshes.push(obj);});
  for(const mesh of meshes) {
    const geometry=mesh.geometry;
    const modelTransform=new T.Matrix4().multiplyMatrices(modelInverse,mesh.matrixWorld);
    const {moving,fixed}=wheelTriangles(geometry,modelTransform,bounds,id);
    if(!moving.length) continue;
    const rotating=mesh.clone();
    rotating.userData={...rotating.userData,steeringGeometry:true};
    rotating.geometry=geometry.clone();
    rotating.geometry.setIndex(moving);
    // Déquantifier avant transformation pour préserver les attributs GLB normalisés.
    for(const name of ["position","normal","tangent"]) {
      const attribute=geometry.getAttribute(name);
      if(!attribute) continue;
      const values=new Float32Array(attribute.count*attribute.itemSize);
      for(let j=0;j<attribute.count;j++) {
        values[j*attribute.itemSize]=attribute.getX(j);
        values[j*attribute.itemSize+1]=attribute.getY(j);
        values[j*attribute.itemSize+2]=attribute.getZ(j);
        if(attribute.itemSize===4) values[j*4+3]=attribute.getW(j);
      }
      rotating.geometry.setAttribute(name,new T.BufferAttribute(values,attribute.itemSize));
    }
    rotating.geometry.applyMatrix4(new T.Matrix4().multiplyMatrices(pivotInverse,mesh.matrixWorld));
    rotating.geometry.computeBoundingSphere();
    rotating.position.set(0,0,0);
    rotating.quaternion.identity();
    rotating.scale.set(1,1,1);
    pivot.add(rotating);
    mesh.userData={...mesh.userData,steeringGeometry:true};
    mesh.geometry=geometry.clone();
    mesh.geometry.setIndex(fixed);
  }
  if(id==="golf") {
    pivot.position.y=.95;
    pivot.scale.setScalar(.90);
    for(const child of pivot.children) child.visible=false;
    const leather=new T.MeshStandardMaterial({color:0x151719,roughness:.72,metalness:.02});
    const aluminum=new T.MeshStandardMaterial({color:0x7d848a,roughness:.35,metalness:.75});
    const red=new T.MeshStandardMaterial({color:0xc52c33,roughness:.6});
    function add(geometry,material,x=0,y=0,z=0) {
      const mesh=new T.Mesh(geometry,material);
      mesh.position.set(x,y,z);
      mesh.userData={steeringGeometry:true,steeringAddition:true,steeringMaterial:true};
      pivot.add(mesh);
      return mesh;
    }
    const rim=new T.TorusGeometry(.166,.022,14,80);
    const positions=rim.getAttribute("position");
    for(let i=0;i<positions.count;i++) {
      const y=positions.getY(i);
      if(y<-.135) positions.setY(i,-.135+(y+.135)*.35);
    }
    rim.computeVertexNormals();
    add(rim,leather);
    add(new T.TorusGeometry(.166,.023,12,8,.09),red).rotation.z=Math.PI/2-.045;
    for(const side of [-1,1]) {
      const spoke=add(new RoundedBoxGeometry(.122,.042,.023,2,.006),aluminum,side*.098,-.018,-.008);
      spoke.rotation.z=-side*.13;
      add(new RoundedBoxGeometry(.062,.035,.025,2,.006),leather,side*.096,-.014,.009);
      for(const row of [-1,1]) add(new T.BoxGeometry(.016,.004,.002),aluminum,side*.098,row*.008-.014,.023);
    }
    add(new RoundedBoxGeometry(.048,.11,.025,3,.009),aluminum,0,-.091,-.008);
    add(new RoundedBoxGeometry(.108,.105,.052,4,.024),leather,0,-.009,.020);
    add(new T.CylinderGeometry(.022,.022,.006,32).rotateX(Math.PI/2),aluminum,0,-.006,.049);
    add(new T.CylinderGeometry(.017,.017,.007,32).rotateX(Math.PI/2),leather,0,-.006,.053);
    // Repère du centre sur le moyeu, solidaire du volant.
    for(const side of [-1,1]) {
      const bar=add(new T.BoxGeometry(.003,.019,.002),aluminum,side*.005,-.006,.058);
      bar.rotation.z=side*.45;
    }
  }
  if(id==="turbo") {
    // La 930 fournie contient uniquement la partie haute de la jante.
    // Compléter le volant pour que chaque angle conserve une forme continue.
    const material=pivot.children[0].material;
    for(const child of pivot.children) child.visible=false;
    pivot.position.set(-.296,.83,-.20);
    function add(geometry) {
      const mesh=new T.Mesh(geometry,material);
      mesh.userData={steeringGeometry:true,steeringAddition:true};
      pivot.add(mesh);
      return mesh;
    }
    add(new T.TorusGeometry(.176,.018,10,48));
    add(new T.CylinderGeometry(.055,.055,.048,24).rotateX(Math.PI/2));
    for(const angle of [0,Math.PI,Math.PI*1.5]) {
      const spoke=add(new T.BoxGeometry(.145,.033,.024));
      spoke.position.set(Math.cos(angle)*.10,Math.sin(angle)*.10,-.005);
      spoke.rotation.z=angle;
    }
  }
  return pivot;
}
