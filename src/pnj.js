import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "meshoptimizer/meshopt_decoder.module.js";
import { prepareRig } from "./articulations.js";
import file from "../assets/pnj/pnj.glb";

export function animateCrowd(scene) {
  const people=scene.children.filter(o=>o.userData.pnj);
  const models=new Map(), instances=new Map();
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const bytes=Uint8Array.from(atob(file),c=>c.charCodeAt(0));
  loader.parseAsync(bytes.buffer,"").then(({scene})=>{
    for(const mesh of scene.children) models.set(mesh.name,prepareRig(mesh));
  }).catch(e=>console.warn("PNJ de secours activés",e));

  return (camera,dt)=>{
    for(const person of people) {
      if(!person.visible) continue;
      const data=person.userData.pnj;
      const near=person.position.distanceToSquared(camera.position)<54**2;
      let instance=instances.get(person);
      if(near && !instance && models.has(data.id)) {
        instance=models.get(data.id)();
        person.add(instance.group);
        instances.set(person,instance);
      }
      data.fallback.visible=!instance || !near;
      if(instance) {
        instance.group.visible=near;
        if(near) instance.animate(data,dt);
      }
    }
  };
}
