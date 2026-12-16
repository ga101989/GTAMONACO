import assert from "node:assert/strict";
import data from "./dist/monaco.json" with { type: "json" };
import { altitude } from "./src/monaco.js";
import { circuitPort } from "./src/quais.js";
import { sampleRoute, longueur, voies, trajet } from "./src/route-cesium.js";

const dist=(x,z,[a,b],[c,d])=>{
  const u=c-a, v=d-b;
  const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v || 1)));
  return Math.hypot(x-a-u*t,z-b-v*t);
};
const road=[];
for(const [i,id] of voies.entries()) {
  const [width,p]=data.roads[id];
  assert(width>=9);
  if(i) assert.deepEqual(p[0],data.roads[voies[i-1]][1].at(-1),"Discontinuité OSM");
  for(let j=1;j<p.length;j++) road.push([p[j-1],p[j],width/2]);
}
const outlines=data.buildings.map(([,p])=>p);
circuitPort({add(){},palm(){}},data.roads,altitude,p=>outlines.push(p));
const obstacles=outlines.map(p=>{
  const xs=p.map(a=>a[0]), zs=p.map(a=>a[1]);
  return {p,xmin:Math.min(...xs)-4,xmax:Math.max(...xs)+4,zmin:Math.min(...zs)-4,zmax:Math.max(...zs)+4};
});
function clearance(x,z) {
  let nearest=4;
  for(const {p,xmin,xmax,zmin,zmax} of obstacles) {
    if(x<xmin || x>xmax || z<zmin || z>zmax) continue;
    let inside=false;
    for(let i=0,j=p.length-1;i<p.length;j=i++) {
      const [a,b]=p[i], [c,d]=p[j];
      if((b>z)!==(d>z) && x<a+(z-b)*(c-a)/(d-b)) inside=!inside;
      nearest=Math.min(nearest,dist(x,z,p[i],p[j]));
    }
    if(inside) return 0;
  }
  return nearest;
}

assert(longueur>800 && trajet.length>800);
assert.deepEqual(sampleRoute(-1),sampleRoute(0));
assert.deepEqual(sampleRoute(longueur+1),sampleRoute(longueur));
let prev, minEdge=Infinity, obstacle=Infinity, slope=0, turn=0, grid=Infinity;
for(let d=0;d<longueur;d+=.5){
  const {x,z,yaw}=sampleRoute(d), y=altitude(x,z);
  assert([x,z,yaw,y].every(Number.isFinite));
  assert(y>1 && y<5);
  grid=Math.min(grid,Math.hypot(x+690,z-72));
  // Capsule de l'AMR23, de longueur 5,48 m et rayon 1,02 m.
  for(const offset of [-1.72,0,1.72])
    obstacle=Math.min(obstacle,clearance(x+offset*Math.sin(yaw),z+offset*Math.cos(yaw)));
  minEdge=Math.min(minEdge,Math.max(...road.map(([a,b,r])=>r-dist(x,z,a,b))));
  if(prev) {
    const dx=x-prev.x,dz=z-prev.z;
    assert(Math.abs(Math.hypot(dx,dz)-.5)<.002,"Vitesse irrégulière");
    assert(-dx*Math.sin(yaw)-dz*Math.cos(yaw)>.49,"Sens du véhicule");
    turn=Math.max(turn,Math.abs(yaw-prev.yaw)/.5);
    slope=Math.max(slope,Math.abs(y-prev.y)/.5);
  }
  prev={x,z,yaw,y};
}
assert(grid<2,"Le parcours manque la grille de départ");
assert(minEdge>2.5,"Sortie de la chaussée");
assert(obstacle>1.3,"Trop près des immeubles ou des installations du port");
assert(slope<.06,"Pente trop forte");
assert(turn<.10,"Virage trop brutal");
console.log("Visite Cesium de "+longueur.toFixed(1)+" m, marge minimale mesurée aux bâtiments "+
  (obstacle-1.02).toFixed(2)+" m, pente maximale "+(slope*100).toFixed(1)+" %.");
