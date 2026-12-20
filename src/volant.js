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

export function steeringWheel(model,id,crest=null) {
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
    pivot.position.y=.91;
    pivot.scale.setScalar(.90);
    for(const child of pivot.children) child.visible=false;
    const leather=new T.MeshStandardMaterial({color:0x151719,roughness:.72,metalness:.02});
    const aluminum=new T.MeshStandardMaterial({color:0x7d848a,roughness:.35,metalness:.75});
    const yellow=new T.MeshStandardMaterial({color:0xd9bd3e,roughness:.78});
    // Éclats de carbone forgé et inclusions dorées, texture propre au volant.
    const flakes=new Uint8Array(128*128*4);
    for(let y=0;y<128;y++)for(let x=0;x<128;x++) {
      const cellX=Math.floor((x+(y%9)*.35)/5),cellY=Math.floor(y/4);
      const hash=(Math.imul(cellX+47,73856093)^Math.imul(cellY+13,19349663))>>>0;
      const gold=hash%43===0;
      const shade=17+hash%44;
      const offset=(y*128+x)*4;
      flakes.set(gold ? [181,141,52,255] : [shade,shade+2,shade+3,255],offset);
    }
    const carbonMap=new T.DataTexture(flakes,128,128);
    carbonMap.colorSpace=T.SRGBColorSpace;
    carbonMap.wrapS=carbonMap.wrapT=T.RepeatWrapping;
    carbonMap.repeat.set(5,1);
    carbonMap.needsUpdate=true;
    const carbon=new T.MeshPhysicalMaterial({
      map:carbonMap,roughness:.28,metalness:.45,clearcoat:1,clearcoatRoughness:.16
    });
    function add(geometry,material,x=0,y=0,z=0) {
      const mesh=new T.Mesh(geometry,material);
      mesh.position.set(x,y,z);
      mesh.userData={steeringGeometry:true,steeringAddition:true,steeringMaterial:true};
      mesh.userData.steeringTexture=material===carbon;
      pivot.add(mesh);
      return mesh;
    }
    function flatten(geometry) {
      const positions=geometry.getAttribute("position");
      for(let i=0;i<positions.count;i++) {
        const y=positions.getY(i);
        if(y<-.130)positions.setY(i,-.130+(y+.130)*.22);
        if(y>.150)positions.setY(i,.150+(y-.150)*.68);
      }
      geometry.computeVertexNormals();
      return geometry;
    }
    add(flatten(new T.TorusGeometry(.166,.024,20,112)),carbon);
    // Poignées sculptées, séparées des arcs en carbone.
    for(const angle of [-.68,Math.PI-.68]) {
      const grip=new T.TorusGeometry(.166,.025,20,48,1.36);
      grip.rotateZ(angle);
      add(flatten(grip),leather);
    }
    for(const side of [-1,1]) {
      const spoke=add(new RoundedBoxGeometry(.122,.048,.025,3,.009),
        carbon,side*.098,-.018,-.008);
      spoke.rotation.z=-side*.13;
      add(new RoundedBoxGeometry(.066,.031,.027,3,.007),leather,side*.100,-.012,.011);
      for(const row of [-1,1])
        add(new RoundedBoxGeometry(.018,.004,.002,2,.001),aluminum,side*.100,row*.008-.012,.026);
    }
    add(new RoundedBoxGeometry(.058,.103,.028,3,.010),carbon,0,-.099,-.005);
    add(new RoundedBoxGeometry(.025,.027,.008,3,.004),aluminum,0,-.122,.013);
    add(new T.CylinderGeometry(.076,.070,.040,80).rotateX(Math.PI/2),leather,0,-.009,.014);
    add(new T.TorusGeometry(.071,.0014,8,80),yellow,0,-.009,.035);
    add(new T.CylinderGeometry(.034,.034,.006,64).rotateX(Math.PI/2),aluminum,0,-.006,.037);
    add(new T.CylinderGeometry(.030,.030,.007,64).rotateX(Math.PI/2),leather,0,-.006,.041);
    // Petit insert fumé au sommet du volant.
    add(new RoundedBoxGeometry(.052,.012,.007,3,.003),leather,0,.165,.025);
    // Émail sombre, cercle et monogramme VW en relief.
    const chrome=new T.MeshStandardMaterial({color:0xe9edf0,metalness:.65,roughness:.27});
    add(new T.TorusGeometry(.025,.0013,8,64),chrome,0,-.006,.058);
    for(const [x1,y1,x2,y2] of [
      [-.008,.014,0,.001],[0,.001,.008,.014],
      [-.015,.007,-.008,-.012],[-.008,-.012,0,-.001],
      [0,-.001,.008,-.012],[.008,-.012,.015,.007]
    ]) {
      const strip=add(new T.BoxGeometry(.0025,Math.hypot(x2-x1,y2-y1)*1.4,.0014),
        chrome,(x1+x2)*.7,(y1+y2)*.7-.006,.058);
      strip.rotation.z=-Math.atan2(x2-x1,y2-y1);
    }
    // Coutures jaunes sur les poignées et autour du coussin central.
    const stitches=new T.InstancedMesh(new T.CapsuleGeometry(.0006,.0023,2,4),yellow,144);
    stitches.userData={steeringGeometry:true,steeringAddition:true,steeringMaterial:true};
    const stitch=new T.Object3D();
    for(let i=0;i<stitches.count;i++) {
      if(i<64) {
        const side=i<32 ? 0 : Math.PI;
        const angle=side-.65+(i%32)/31*1.3;
        stitch.position.set(.150*Math.cos(angle),.150*Math.sin(angle),.022);
        stitch.rotation.z=angle-.45;
      } else {
        const angle=(i-64)/80*2*Math.PI;
        stitch.position.set(.068*Math.cos(angle),.068*Math.sin(angle)-.009,.037);
        stitch.rotation.z=angle-.4;
      }
      stitch.updateMatrix();
      stitches.setMatrixAt(i,stitch.matrix);
    }
    pivot.add(stitches);
  }
  if(id==="turbo") {
    for(const child of pivot.children) child.visible=false;
    pivot.position.set(-.296,.82,-.28);
    const suede=new T.MeshStandardMaterial({color:0x242321,roughness:.98,metalness:0});
    const leather=new T.MeshStandardMaterial({color:0x111314,roughness:.79,metalness:.01});
    const metal=new T.MeshStandardMaterial({color:0xaeb4b8,roughness:.38,metalness:.85});
    const thread=new T.MeshStandardMaterial({color:0x66615a,roughness:1});
    // Grain fin de la suédine, généré une seule fois à l'installation du volant.
    const grain=new Uint8Array(128*128*4);
    let seed=930;
    for(let i=0;i<grain.length;i+=4) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const value=100+(seed>>>24)%55;
      grain.set([value,value,value,255],i);
    }
    const bump=new T.DataTexture(grain,128,128);
    bump.wrapS=bump.wrapT=T.RepeatWrapping;
    bump.repeat.set(16,3);
    bump.needsUpdate=true;
    suede.bumpMap=bump;
    suede.bumpScale=.00018;
    function add(geometry,material,x=0,y=0,z=0) {
      const mesh=new T.Mesh(geometry,material);
      mesh.position.set(x,y,z);
      mesh.userData={steeringGeometry:true,steeringAddition:true,steeringMaterial:true};
      pivot.add(mesh);
      return mesh;
    }
    add(new T.TorusGeometry(.176,.021,20,112),suede);
    // Branches évidées avec épaisseur et bords biseautés.
    const branch=new T.Shape();
    branch.moveTo(.052,-.030);
    branch.quadraticCurveTo(.115,-.024,.166,-.027);
    branch.lineTo(.166,.027);
    branch.quadraticCurveTo(.115,.024,.052,.030);
    branch.closePath();
    const opening=new T.Path();
    opening.moveTo(.099,-.010);
    opening.lineTo(.099,.010);
    opening.quadraticCurveTo(.122,.013,.145,.011);
    opening.lineTo(.145,-.011);
    opening.quadraticCurveTo(.122,-.013,.099,-.010);
    branch.holes.push(opening);
    for(const angle of [0,Math.PI,-Math.PI/2]) {
      const spoke=add(new T.ExtrudeGeometry(branch,{
        depth:.008,bevelEnabled:true,bevelSize:.002,bevelThickness:.002,
        bevelSegments:3,curveSegments:16
      }),metal,0,0,-.004);
      spoke.rotation.z=angle;
    }
    add(new T.CylinderGeometry(.076,.070,.031,80).rotateX(Math.PI/2),leather,0,0,.013);
    add(new T.TorusGeometry(.075,.0023,10,80),metal,0,0,.030);
    add(new T.CylinderGeometry(.071,.071,.009,80).rotateX(Math.PI/2),leather,0,0,.032);
    add(new T.TorusGeometry(.060,.0011,8,80),leather,0,0,.037);
    if(crest) {
      const badgeMaterial=new T.MeshStandardMaterial({
        map:crest,alphaTest:.45,roughness:.38,metalness:.18
      });
      add(new T.PlaneGeometry(.028,.040),badgeMaterial,0,0,.038);
    }
    const stitches=new T.InstancedMesh(new T.CapsuleGeometry(.00045,.002,2,4),thread,128);
    stitches.userData={steeringGeometry:true,steeringAddition:true,steeringMaterial:true};
    const stitch=new T.Object3D();
    for(let i=0;i<stitches.count;i++) {
      const angle=i*2*Math.PI/stitches.count;
      stitch.position.set(.163*Math.cos(angle),.163*Math.sin(angle),.016);
      stitch.rotation.z=angle-.4;
      stitch.updateMatrix();
      stitches.setMatrixAt(i,stitch.matrix);
    }
    pivot.add(stitches);
  }
  return pivot;
}
