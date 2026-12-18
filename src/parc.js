import { shell } from "./carrosseries.js";
import { valid, pose } from "./vehicules.js";
export const parc = [
  {id:"gt3", make:"Porsche", name:"911 GT3 RS", type:1, length:4.57, artist:"Black Snow"},
  {id:"turbo", make:"Porsche", name:"911 Turbo 930", type:1, length:4.29, artist:"Lionsharp Studios"},
  {id:"golf", make:"Volkswagen", name:"Golf GTI Clubsport", type:0, length:4.27, artist:"Ddiaz Design"},
  {id:"amr23", make:"Aston Martin", name:"AMR23", type:1, length:5.48, artist:"Redgrund"},
];

export function equip(v,index,city,others) {
  const spec = parc[index];
  if (!spec || Math.abs(v.speed) > .5) return false;
  const r = [ .97,.91,.92,1.02 ][index];
  const next = {type:spec.type, r, half:spec.length/2-r, spec};
  if (city && !valid({...v,...next}, city, others.filter(car=>car!==v))) return false;
  Object.assign(v,next);
  v.root.geometry = shell(spec.type);
  v.speed = v.steer = v.wheelAngle = v.drift = v.skid = 0;
  v.heading = v.yaw;
  pose(v);
  v.root.children[0].scale.set(r*1.14,1,spec.length*.53);
  return true;
}
