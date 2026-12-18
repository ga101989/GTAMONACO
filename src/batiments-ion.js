import { dressBuildings } from "./architecture.js";
import { dark } from "./riviera.js";
import { TilesRenderer } from "3d-tiles-renderer/three";
import { GLTFExtensionsPlugin } from "3d-tiles-renderer/three/plugins";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "meshoptimizer/meshopt_decoder.module.js";
import { Box3, Vector3, Matrix4, Float32BufferAttribute } from "three";
import { ecefToGame } from "./geo-ion.js";

// Garder les modèles locaux déjà découpés au droit des chaussées.
// Une tuile peut réunir des dizaines de bâtiments indépendants.
function protectRoads(geo, matrix, ids, groups, onRoad) {
  const pos=geo.attributes.position, index=geo.index;
  const count=index?.count ?? pos.count;
  const vertex=i=>index ? index.getX(i) : i;
  const idAt=i=>ids?.getX(vertex(i)) ?? 0;
  const blocked=new Set(), a=new Vector3(), b=new Vector3();
  for (const [id,{min,max}] of groups) {
    if(min.x<219 && max.x>219 && min.z< -11 && max.z> -11 &&
       max.x-min.x>100) blocked.add(id);
  }
  for(let i=0;i<count;i+=3) {
    const id=idAt(i);
    if(blocked.has(id)) continue;
    const floor=groups.get(id).min.y+1;
    for(let j=0;j<3;j++) {
      a.fromBufferAttribute(pos,vertex(i+j)).applyMatrix4(matrix);
      b.fromBufferAttribute(pos,vertex(i+(j+1)%3)).applyMatrix4(matrix);
      if(a.y>floor || b.y>floor) continue;
      const steps=Math.max(1,Math.ceil(a.distanceTo(b)/2));
      for(let k=0;k<=steps;k++) {
        const t=k/steps;
        if(onRoad(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,-.25)) {
          blocked.add(id);
          break;
        }
      }
      if(blocked.has(id)) break;
    }
  }
  if(blocked.size) {
    const keep=[];
    for(let i=0;i<count;i+=3)
      if(!blocked.has(idAt(i))) keep.push(vertex(i),vertex(i+1),vertex(i+2));
    geo.setIndex(keep);
  }
  return blocked;
}

// Les volumes OSM sont souvent regroupés dans un seul maillage par tuile.
// Mesurer chaque entité en mètres avant de masquer son équivalent local.
export function features(root, transform, altitude, onRoad) {
  const boxes = [], p = new Vector3();
  root.updateMatrixWorld(true);
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.castShadow = mesh.receiveShadow = true;
    const geometry = mesh.geometry;
    const a = geometry.attributes, pos = a.position;
    const ids = a._batchid || a.batchid || a._feature_id_0;
    const matrix = new Matrix4().multiplyMatrices(transform, mesh.matrixWorld);
    const groups = new Map();
    for (let i=0; i<pos.count; i++) {
      const id = ids?.getX(i) ?? 0;
      if (!groups.has(id)) groups.set(id, new Box3());
      groups.get(id).expandByPoint(p.fromBufferAttribute(pos,i).applyMatrix4(matrix));
    }
    const blocked = altitude && onRoad ? protectRoads(geometry,matrix,ids,groups,onRoad) : null;
    const shifts = new Map();
    for (const [id, box] of groups) {
      if (blocked?.has(id)) continue;
      const {x,z} = box.getCenter(p);
      const size = box.getSize(p);
      if (Math.abs(x)>2300 || Math.abs(z)>1300 || size.y<1) continue;
      if (Math.max(size.x,size.z)<=300) boxes.push(box);
      if (!altitude || !ids || Math.max(size.x,size.z)>300) continue;
      shifts.set(id, altitude(x,z)-.45-box.min.y);
    }
    if (altitude) dressBuildings(mesh,matrix,groups,ids,dark);
    if (!shifts.size) return;
    const inv = matrix.invert().elements;
    const xyz = new Float32BufferAttribute(new Float32Array(pos.count*3),3);
    for(let i=0;i<pos.count;i++) {
      const dy = shifts.get(ids.getX(i)) || 0;
      xyz.setXYZ(i,pos.getX(i)+inv[4]*dy,pos.getY(i)+inv[5]*dy,pos.getZ(i)+inv[6]*dy);
    }
    geometry.setAttribute("position",xyz);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  });
  return boxes;
}

function coverage(visible,assetId) {
  const cells=new Map(), key=(x,z)=>x+z*1024;
  for (const list of visible.values()) for (const {min,max} of list) {
    for(let i=Math.floor((min.x-1)/64);i<=Math.floor((max.x+1)/64);i++)
      for(let j=Math.floor((min.z-1)/64);j<=Math.floor((max.z+1)/64);j++) {
        const k=key(i,j);
        if (!cells.has(k)) cells.set(k,[]);
        cells.get(k).push({min,max});
      }
  }
  return (x,z,kind)=>assetId===96188 && kind==="fairmont" ? false : cells.get(key(Math.floor(x/64),Math.floor(z/64)))?.some(
    ({min,max})=>x>=min.x-1 && x<=max.x+1 && z>=min.z-1 && z<=max.z+1
  ) ?? false;
}

export function buildingsIon({resource,assetId,scene,camera,city,altitude,status,isolated=false}) {
  const tiles = new TilesRenderer(resource.url);
  // IonResource conserve les autorisations et renouvelle le jeton de la ressource.
  tiles.registerPlugin({
    name:"ION_RESOURCE",
    async fetchData(url,{signal}={}) {
      if (new URL(url).origin !== new URL(resource.url).origin) throw Error("Origine de tuile inattendue");
      const source=resource.getDerivedResource({url});
      const data=await source.fetchArrayBuffer();
      if(signal?.aborted) throw new DOMException("Annulé","AbortError");
      return new Response(data);
    }
  });
  const dracoLoader = new DRACOLoader().setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.7/");
  tiles.registerPlugin(new GLTFExtensionsPlugin({dracoLoader,meshoptDecoder:MeshoptDecoder,autoDispose:false,metadata:false}));
  tiles.group.matrixAutoUpdate=false;
  tiles.group.matrix.copy(ecefToGame());
  scene.add(tiles.group);
  tiles.group.updateMatrixWorld(true);
  tiles.setCamera(camera);
  // Garder les rues proches derrière la voiture pendant les demi-tours.
  const viewError=tiles.calculateTileViewError.bind(tiles);
  tiles.calculateTileViewError=(tile,target)=>{
    viewError(tile,target);
    if(target.distanceFromCamera<150) target.inView=true;
    if(target.distanceFromCamera>650+Math.max(0,camera.position.y-150)) target.inView=false;
  };
  tiles.errorTarget=7;
  tiles.downloadQueue.maxJobsPerOrigin=4;
  tiles.parseQueue.maxJobs=2;
  // Le cache du lecteur reste plafonné en octets, même avec de nombreuses petites tuiles.
  const models=new WeakMap(), visible=new Map();
  let dirty=true, enabled=true, failed=false;
  if (!isolated) tiles.registerPlugin({
    name:"FACADES_MONACO",
    processTileModel(root) {
      models.set(root,features(root,tiles.group.matrix,assetId===96188 ? altitude : null,city.onRoad));
    }
  });
  tiles.addEventListener("tile-visibility-change",({scene:root,visible:show})=>{
    const boxes=models.get(root);
    if(show && root && (isolated || boxes?.length)) visible.set(root,boxes);
    else visible.delete(root);
    dirty=true;
  });
  tiles.addEventListener("load-error",()=>{failed=true; dirty=true;});
  function refresh() {
    if(!isolated) city.hideBuildings(enabled && visible.size ? coverage(visible,assetId) : null);
    const label=isolated ? "Cesium seul" : "Cesium 3D";
    status(!enabled ? "Bâtiments locaux" : visible.size ?
      label+" · "+visible.size+(visible.size===1?" tuile":" tuiles")+(failed?" · partiel":"") :
      failed ? (isolated ? "Tuiles indisponibles" : "Tuiles indisponibles · bâtiments locaux") : label+" · chargement");
    dirty=false;
  }
  if(isolated) city.hideBuildings(()=>true);
  return {
    toggle() {
      enabled=!enabled;
      tiles.group.visible=enabled;
      if(isolated) city.hideBuildings(enabled ? ()=>true : null);
      dirty=true;
    },
    update(width,height) {
      if(enabled) {
        camera.updateMatrixWorld();
        tiles.setResolution(camera,width,height);
        tiles.update();
      }
      if(!dirty) return false;
      refresh();
      return true;
    },
    dispose() {
      city.hideBuildings(null);
      tiles.group.removeFromParent();
      tiles.dispose();
      dracoLoader.dispose();
    }
  };
}
