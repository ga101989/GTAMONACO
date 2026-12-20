import * as T from "three";
import { updateDamage, disposeDamage } from "./degats.js";
import { mirrorGlass } from "./retroviseurs.js";
import { steeringWheel } from "./volant.js";
import { instrumentSurfaces } from "./combine.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { MeshoptDecoder } from "meshoptimizer/meshopt_decoder.module.js";
import { parc } from "./parc.js";
import gt3 from "../assets/voitures/gt3.glb";
import turbo from "../assets/voitures/turbo.glb";
import golf from "../assets/voitures/golf.glb";
import amr23 from "../assets/voitures/amr23.glb";

import crestUrl from "../assets/voitures/ecusson-930.png";
let crest;
function porscheCrest() {
  if (!crest) {
    crest = new T.TextureLoader().load(crestUrl);
    crest.colorSpace = T.SRGBColorSpace;
  }
  return crest;
}
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const files = {gt3,turbo,golf,amr23}, loaded = new Map();
function load(spec) {
  if (!loaded.has(spec)) {
    const bytes = Uint8Array.from(atob(files[spec.id]),c=>c.charCodeAt(0));
    const job=loader.parseAsync(bytes.buffer,"").then(({scene})=>{
      scene.traverse(obj=>{
        if (!obj.isMesh) return;
        const mat=obj.material;
        obj.receiveShadow=true;
        if(spec.id==="turbo" && mat.name==="paint"){
          mat.color.set("#82949e");
          mat.roughness=.26;
          mat.metalness=.6;
        }
        if(spec.id==="golf" && mat.name==="interior") {
          mat.color.set("#555b61");
          mat.metalness=.03;
          mat.roughness=.85;
        }
        if(mat.transparent) {
          mat.depthWrite=false;
          mat.forceSinglePass=true;
        }
        if (/^windows$|^glass$|992_glass\./i.test(mat.name)) {
          mat.color.set("#28465c");
          mat.metalness=.42;
          mat.roughness=.12;
          mat.opacity=.62;
        }
        if (/carpaint\.003/i.test(mat.name)) {
          mat.color.set("#ef4124");
          mat.metalness=.41;
          mat.roughness=.21;
        }
      });
      return scene;
    });
    loaded.set(spec,job);
  }
  return loaded.get(spec);
}

function install(v,model,spec) {
  if(v.detailed) {
    disposeDamage(v.detailed);
    v.detailed.traverse(obj=>{if(obj.userData.steeringGeometry || obj.userData.mirrorGeometry || obj.userData.instrumentGeometry) obj.geometry.dispose();
      if(obj.userData.steeringMaterial || obj.userData.instrumentMaterial) {
        obj.material.bumpMap?.dispose();
        if(obj.userData.steeringTexture)obj.material.map?.dispose();
        obj.material.dispose();
      }});
    v.root.remove(v.detailed);
  }
  for(const {interior} of v.cockpitTrim || []) interior.dispose();
  v.detailed=model.clone();
  v.loadedSpec=spec;
  v.steeringWheel=steeringWheel(v.detailed,spec.id,spec.id==="turbo" ? porscheCrest() : null);
  const cluster=instrumentSurfaces(v.detailed,spec.id);
  v.instrumentFaces=cluster.faces;
  v.instrumentNeedles=cluster.hide;
  v.mirrorGlass=mirrorGlass(v.detailed,spec.id);
  v.hubs=[1,2,3,4].map(i=>v.detailed.getObjectByName("Roue"+i));
  v.cockpitGlass=[];
  v.cockpitTrim=[];
  v.detailed.traverse(obj=>{
    if(!obj.isMesh) return;
    if(/^(windows|glass)$|992_glass[._]/i.test(obj.material.name)) v.cockpitGlass.push(obj);
    // La finition noire métallisée de la 930 masque les détails de l'habitacle.
    if(spec.id === "turbo" && obj.material.name === "black") {
      const original = obj.material, interior = original.clone();
      interior.color.set("#292d31");
      interior.metalness = .04;
      interior.roughness = .85;
      v.cockpitTrim.push({obj,original,interior});
    }
  });
  v.detailed.position.y=-.027;
  v.root.add(v.detailed);
}

function studio() {
  const scene=new T.Scene();
  scene.background=new T.Color(0x152c3a);
  const lights = new T.HemisphereLight(0xfffaf0,0x8292ae,1.1);
  const key = new T.DirectionalLight(0xfff0d7,2.4);
  key.position.set(-5,7,-4);
  const rim = new T.DirectionalLight(0xbde4ff,2);
  rim.position.set(1,2,4);
  scene.add(key,rim,lights);
  const floor = new T.Mesh(new T.PlaneGeometry(200,200),new T.ShaderMaterial({
    vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
      void main(){
        float r=length(p);
        vec3 col=mix(vec3(.15,.23,.27),vec3(.007,.025,.042),smoothstep(1.,11.,r));
        col+=.12*(1.-smoothstep(.007,.026,abs(r-3.35)));
        col*=.12+.88*smoothstep(.62,1.52,length(p*vec2(.95,.44)));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }));
  floor.rotation.x=-Math.PI/2;
  scene.add(floor);
  return scene;
}

export function garage(renderer,cityScene,cars){
  const pmrem = new T.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const showroom=studio();
  cityScene.environment=showroom.environment=pmrem.fromScene(room,.035).texture;
  room.dispose();
  pmrem.dispose();
  showroom.environmentIntensity=.8;
  const cam=new T.PerspectiveCamera(33,1,.05,190);
  const menu=document.getElementById("garage");
  const select=id=>menu.querySelector("#"+id);
  const options=select("models");
  let current=0, preview, garageVehicle, angle=.85, lastX, lastTurn=0;
  for(const [i,spec] of parc.entries()){
    const b=document.createElement("button");
    b.textContent=spec.name;
    b.onclick=()=>show(i);
    options.append(b);
  }
  async function show(i) {
    current=i;
    const spec=parc[i];
    for(const [j,b] of [...options.children].entries()) b.setAttribute("aria-pressed",String(i===j));
    select("brand").textContent=spec.make+"   /   0"+(i+1)+"  —  04";
    select("modelName").textContent=spec.name;
    select("applyCar").disabled=true;
    select("carInfo").textContent="Chargement…";
    for(const id of ["author","license"]) {
      select(id).textContent="";
      select(id).removeAttribute("href");
    }
    if(preview) { disposeDamage(preview);showroom.remove(preview); }
    try {
      const template=await load(spec);
      if (current!==i) return;
      preview=template.clone();
      showroom.add(preview);
      if(garageVehicle?.spec===spec)updateDamage(garageVehicle,preview,spec.id);
      const credit=template.userData.source;
      select("author").href=credit.source;
      select("author").textContent=spec.artist;
      select("license").href=credit.license.match(/https?:[^)]+/)[0].replace('http:', 'https:');
      select("license").textContent=credit.license.split(" ")[0];
      select("carInfo").textContent=spec.length.toFixed(2).replace(".",",")+" m   ·   "+(spec.type?"Sport":"Citadine");
      select("applyCar").disabled=false;
    } catch (e) {
      console.error(e);
      select("carInfo").textContent="Modèle indisponible";
    }
  }
  menu.onpointerdown=e=>{
    if(e.target.closest("button,a")) return;
    menu.setPointerCapture(e.pointerId);
    lastX=e.clientX;
  };
  menu.onpointermove=e=>{
    if(lastX===undefined) return;
    angle-=(e.clientX-lastX)*.013;
    lastX=e.clientX;
    lastTurn=performance.now();
  };
  menu.onlostpointercapture=()=>{lastX=undefined;};
  return {
    open(v) {
      garageVehicle=v;
      menu.hidden=false;
      angle=.85;
      show(Math.max(0,parc.indexOf(v.spec)));
    },
    refresh(){if(preview && garageVehicle?.spec===parc[current])updateDamage(garageVehicle,preview);},
    next(step){show((current+step+parc.length)%parc.length);},
    get index(){return current;},
    render(dt){
      if(lastX===undefined && performance.now()-lastTurn>1800) angle+=dt*.15;
      cam.aspect=innerWidth/innerHeight;
      const length=parc[current].length;
      const d=Math.max(6.7,length*1.45,length*2.15/cam.aspect);
      cam.position.set(Math.sin(angle)*d,.65+d*.245,-Math.cos(angle)*d);
      cam.lookAt(0,.66,0);
      cam.updateProjectionMatrix();
      renderer.render(showroom,cam);
    },
    update(camera,night,inside){
      cityScene.environmentIntensity=.64-.52*night;
      for(const v of cars){
        if(!v.spec) {
          v.root.material.visible = v!==inside || v.type===2;
          continue;
        }
        const near=v.root.visible && camera.position.distanceToSquared(v.p)<55**2;
        if(near && v.requested!==v.spec){
          const spec=v.requested=v.spec;
          load(spec).then(model=>{
            if(v.spec===spec) install(v,model,spec);
          }).catch(console.error);
        }
        const use=near && v.loadedSpec===v.spec;
        v.root.material.visible=!use && v!==inside;
        for(const window of v.cockpitGlass || []) window.visible=v!==inside;
        for(const {obj,original,interior} of v.cockpitTrim || []) obj.material=v===inside ? interior : original;
        if(v.detailed) v.detailed.visible=use;
        if(!use) continue;
        updateDamage(v);
        for(const face of v.instrumentFaces) face.visible=v===inside;
        for(const needle of v.instrumentNeedles) needle.visible=v!==inside;
        v.steeringWheel.rotation.z = (v.wheelAngle ?? v.steer*.34)*(v.spec.id === "amr23" ? 3.2 : 5.2);
        for(const hub of v.hubs) {
          hub.rotation.set((v.travelled||0)/hub.userData.radius,hub.position.z<0?(v.ai || !v.driver ? v.steer*.34 : (v.wheelAngle ?? v.steer*.34)):0,0,"YXZ");
        }
      }
    },
  };
}
