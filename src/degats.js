import * as T from "three";
import { DecalGeometry } from "three/addons/geometries/DecalGeometry.js";

const models = new WeakMap();
const paintName = /carpaint|caarpaaint|^paint$|^Body_Baked$/i;
const lampName = /light|lamp|red_glass/i;
const clamp = T.MathUtils.clamp;

export function damageState(vehicle, id = vehicle.spec?.id || "traffic") {
  vehicle.damageByModel ||= {};
  return vehicle.damageByModel[id] ||= { hits: [], version: 0 };
}

export function recordDamage(vehicle, speed, dx, dz) {
  if (speed < 6 || vehicle.type === 2 || vehicle.damageCooldown > 0) return false;
  const state = damageState(vehicle);
  const c = Math.cos(vehicle.yaw), s = Math.sin(vehicle.yaw);
  const x = dx*c-dz*s, z = dx*s+dz*c;
  const side = Math.abs(x) > Math.abs(z)*.7;
  const hit = {
    x: side ? Math.sign(x)*vehicle.r : clamp(x/(Math.abs(z)||1),-.8,.8)*vehicle.r,
    z: side ? Math.sign(z)*(vehicle.half+vehicle.r)*.35 : Math.sign(z || -1)*(vehicle.half+vehicle.r),
    strength: clamp((speed-4)/28,.12,1),
  };
  if(state.hits.length<8)state.hits.push(hit);
  else {
    const nearest=state.hits.reduce((a,b)=>
      Math.hypot(a.x-hit.x,a.z-hit.z)<Math.hypot(b.x-hit.x,b.z-hit.z)?a:b);
    nearest.strength=Math.min(1,nearest.strength+hit.strength*.4);
  }
  state.version++;
  vehicle.damageCooldown = .8;
  return true;
}

export function repairVehicle(vehicle) {
  const state = damageState(vehicle);
  state.hits.length = 0;
  state.version++;
  vehicle.damageCooldown = 0;
}

export function damagePercent(vehicle) {
  return Math.round(Math.min(1,damageState(vehicle).hits.reduce((sum,h)=>sum+h.strength*.22,0))*100);
}

let scratchTexture, crackTexture;
function markingTexture(cracked) {
  if (cracked ? crackTexture : scratchTexture) return cracked ? crackTexture : scratchTexture;
  const size=128, pixels=new Uint8Array(size*size*4);
  function pixel(x,y,color) {
    if(x<0 || y<0 || x>=size || y>=size)return;
    const i=(Math.floor(y)*size+Math.floor(x))*4;
    pixels.set(color,i);
  }
  for(let line=0;line<(cracked?14:9);line++) {
    const startX=cracked?64:12+line*3, startY=cracked?64:27+line*8;
    const endX=cracked?64+Math.cos(line*2.399)*60:112-line*2;
    const endY=cracked?64+Math.sin(line*2.399)*60:startY-12-line%3*3;
    for(let step=0;step<150;step++) {
      const t=step/149,x=Math.round(startX+(endX-startX)*t),y=Math.round(startY+(endY-startY)*t);
      pixel(x,y+1,[22,25,28,220]);pixel(x,y,[185,192,195,235]);
    }
  }
  const texture=new T.DataTexture(pixels,size,size);
  texture.colorSpace=T.SRGBColorSpace;
  texture.needsUpdate=true;
  if(cracked)crackTexture=texture;else scratchTexture=texture;
  return texture;
}

function isWheel(mesh,model) {
  for(let node=mesh;node && node!==model;node=node.parent)
    if(/^Roue[1-4]$/.test(node.name) || node.name==="Volant")return true;
  return false;
}

function prepare(model) {
  model.updateMatrixWorld(true);
  const inverse=model.matrixWorld.clone().invert();
  const body=[], lamps=[];
  model.traverse(mesh=>{
    if(!mesh.isMesh || mesh.userData.instrumentGeometry || mesh.userData.mirrorGeometry || isWheel(mesh,model))return;
    if(paintName.test(mesh.material.name)) {
      body.push({mesh, original:mesh.geometry, matrix:new T.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld)});
    }
    if(lampName.test(mesh.material.name))lamps.push(mesh);
  });
  const marks=new T.Group();
  marks.name="Dégâts visuels";
  model.add(marks);
  const cache={body,lamps,marks,state:null,version:-1};
  models.set(model,cache);
  return cache;
}

function clearMarks(cache) {
  for(const mesh of [...cache.marks.children]) {
    mesh.geometry.dispose();mesh.material.dispose();cache.marks.remove(mesh);
  }
}

function dentBody(cache,hits) {
  for(const entry of cache.body) {
    const {mesh,original,matrix}=entry;
    if(mesh.geometry!==original)mesh.geometry.dispose();
    mesh.geometry=original;
    if(!hits.length)continue;
    const geometry=original.clone(), position=original.getAttribute("position");
    const deformed=new Float32Array(position.count*3), inverse=matrix.clone().invert();
    const changed=new Uint8Array(position.count);
    const point=new T.Vector3();
    for(let i=0;i<position.count;i++) {
      point.fromBufferAttribute(position,i).applyMatrix4(matrix);
      if(point.y>.28 && point.y<1.10) {
        for(const hit of hits) {
          const distance=Math.hypot(point.x-hit.x,(point.y-.65)*1.3,point.z-hit.z);
          if(distance>.85)continue;
          const weight=(1-distance/.85)**2*hit.strength*.09;
          changed[i]=1;
          const normalLength=Math.hypot(hit.x,hit.z)||1;
          point.x-=hit.x/normalLength*weight;
          point.z-=hit.z/normalLength*weight;
        }
      }
      point.applyMatrix4(inverse);
      point.toArray(deformed,i*3);
    }
    geometry.setAttribute("position",new T.BufferAttribute(deformed,3));
    geometry.computeVertexNormals();
    const normals=geometry.getAttribute("normal"), originalNormals=original.getAttribute("normal");
    if(originalNormals)for(let i=0;i<position.count;i++)
      if(!changed[i])normals.setXYZ(i,originalNormals.getX(i),originalNormals.getY(i),originalNormals.getZ(i));
    geometry.computeBoundingSphere();
    mesh.geometry=geometry;
  }
}

function scratch(model,cache,hit) {
  const normal=new T.Vector3(hit.x,0,hit.z).normalize();
  const target=new T.Vector3(hit.x,.65,hit.z);
  const origin=target.clone().addScaledVector(normal,1);
  model.localToWorld(origin);
  const worldTarget=model.localToWorld(target.clone());
  const ray=new T.Raycaster(origin,worldTarget.sub(origin).normalize(),0,2.4);
  const intersection=ray.intersectObjects(cache.body.map(e=>e.mesh),false)[0];
  if(!intersection)return;
  const outward=intersection.face.normal.clone().transformDirection(intersection.object.matrixWorld);
  const orientation=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),outward));
  const size=new T.Vector3(.45+hit.strength*.45,.20+hit.strength*.18,.12);
  const geometry=new DecalGeometry(intersection.object,intersection.point,orientation,size);
  geometry.applyMatrix4(model.matrixWorld.clone().invert());
  const material=new T.MeshStandardMaterial({map:markingTexture(false),transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,roughness:.9,metalness:.15});
  cache.marks.add(new T.Mesh(geometry,material));
}

function brokenLamps(model,cache,hits,length) {
  const inverse=model.matrixWorld.clone().invert();
  for(const lamp of cache.lamps) {
    const matrix=new T.Matrix4().multiplyMatrices(inverse,lamp.matrixWorld);
    const original=lamp.geometry, position=original.getAttribute("position"),index=original.index;
    const vertices=[],uvs=[];
    for(let i=0;i<(index?.count ?? position.count);i+=3) {
      const triangle=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(position,index?index.getX(i+j):i+j).applyMatrix4(matrix));
      const center=triangle.reduce((sum,p)=>sum.add(p),new T.Vector3()).divideScalar(3);
      if(center.y<.3 || center.y>1.12 || Math.abs(center.z)<length*.29)continue;
      const hit=hits.find(h=>h.strength>.25 && h.z*center.z>0 &&
        Math.abs(h.z)>length*.3 && (Math.abs(h.x)<.25 || h.x*center.x>0));
      if(!hit)continue;
      for(const point of triangle) {
        vertices.push(...point.toArray());
        uvs.push(((point.x*2)%1+1)%1,((point.y*3)%1+1)%1);
      }
    }
    if(!vertices.length)continue;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
    geometry.setAttribute("uv",new T.Float32BufferAttribute(uvs,2));
    geometry.computeVertexNormals();
    // Fond opaque pour masquer la texture lumineuse, fissures au-dessus.
    const dark=new T.MeshStandardMaterial({color:0x11151b,roughness:.8,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    cache.marks.add(new T.Mesh(geometry,dark));
    const cracks=new T.MeshStandardMaterial({map:markingTexture(true),transparent:true,depthWrite:false,
      roughness:.5,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3});
    cache.marks.add(new T.Mesh(geometry.clone(),cracks));
  }
}

export function updateDamage(vehicle,model=vehicle.detailed,id=vehicle.spec?.id) {
  if(!model)return;
  const state=damageState(vehicle,id);
  const cache=models.get(model)||prepare(model);
  if(cache.state===state && cache.version===state.version)return;
  clearMarks(cache);
  dentBody(cache,state.hits);
  model.updateMatrixWorld(true);
  for(const hit of state.hits)scratch(model,cache,hit);
  brokenLamps(model,cache,state.hits,vehicle.spec?.length || (vehicle.half+vehicle.r)*2);
  cache.state=state;cache.version=state.version;
}

export function disposeDamage(model) {
  const cache=models.get(model);
  if(!cache)return;
  clearMarks(cache);
  for(const {mesh,original} of cache.body) {
    if(mesh.geometry!==original)mesh.geometry.dispose();
    mesh.geometry=original;
  }
  cache.marks.removeFromParent();
  models.delete(model);
}
