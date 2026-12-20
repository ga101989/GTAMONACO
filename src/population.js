import * as T from "three";
import { height, roads as compactRoads } from "./monde.js";
import { streets } from "./rues.js";
import { model, touches, delta } from "./vehicules.js";

const man = "walking-pedestrian-man", woman = "walking-pedestrian-woman",
  guest = "traveler-with-suitcase", clerk = "female-office-worker",
  banker = "office-worker-character";
const walkers = [man, woman, clerk, man, banker, woman, guest];
const palette = [0x966d48, 0x95273a, 0x596888, 0x16877d, 0xead8b1];

// Coordonnées du mode exploration, puis du mode missions et orientation en radians.
// Les groupes de travail demeurent auprès de leur matériel.
const staff = [
  ["security-guard-character", 65, -102, 113, -99, .42],
  ["female-security-guard", 73, -103, 127, -99, .75],
  ["security-guard-in-white-shirt", 63, -118, 130, -78, .68],
  ["bartender-character", 82.4, -132.6, 79, -77, 1.65],
  ["female-bartender", 84.9, -124.9, 84, -77, 2.45],
  ["street-sweeper-worker", 68.3, -132, 109, -69, 1.95],
  [clerk, 61.2, -123.8, 123, -80, -1.65],
  [banker, 62.7, -123.7, 124.5, -79.9, 1.5],
  [guest, 78.9, -135.6, 74, -77, -.87],
  ["coast-guard-rescuer", 866, -443, 334, -6, -2.64],
  ["fast-food-worker", 850, -470, 322, -9, 1.88],
  ["shopkeeper-in-apron", 859, -475, 317, -9, -2.09],
  ["prison-guard-character", -926, 309, -179, 157, 2.92],
  ["rice-farmer-in-conical-hat", -907, 301, -167, 162, .86],
  ["warehouse-worker-character", -704, 119, -86, 66, 2.86],
  ["office-worker-sitting-at-desk", -695, 114, -85.8, 68, -.28],
  ["garbage-collector-worker", -699, 139, -104, 36, -1.35],
  ["construction-worker-character", -1246, 256, -337, 109, 2.75],
  ["female-construction-worker", -1247, 258, -338, 111, -.46],
  ["road-worker-with-jackhammer", -1244, 258, -335, 111, 1.8],
  ["power-line-worker", -1260, 266, -346, 115, .51],
];
const shade = new T.CircleGeometry(.33, 12).rotateX(-Math.PI/2);
const shadeMat = new T.MeshBasicMaterial({
  transparent: true, opacity: .25, color: 0x211c23, depthWrite: false,
});

function person(scene, id, index, x, z, yaw) {
  const root = new T.Group();
  const color = index % palette.length;
  const fallback = model("passant" + color, box => {
    box(0, 1.1, 0, .45, .68, .28, palette[color]);
    box(0, 1.59, 0, .27, .33, .29, 0xba8969);
    box(0, 1.74, 0, .29, .12, .31, 0x402c24);
    for(const s of [-1,1]) {
      box(s*.105, .39, s*.07, .17, .78, .21, 0x263346);
      box(s*.282, 1.08, 0, .12, .64, .18, palette[color]);
    }
  });
  const contact = new T.Mesh(shade, shadeMat);
  contact.position.y = .022;
  contact.scale.z = .76;
  root.add(fallback, contact);
  root.userData.pnj = { id, moving:false, phase:index*2.4, fallback };
  root.position.set(x, height(x,z), z);
  root.rotation.y = yaw;
  root.visible = false;
  scene.add(root);
  return root;
}

export function population(scene, cars, city, roads) {
  const real = !!roads;
  const network = streets(roads || compactRoads.map(p=>[12,p]));
  const people = [];
  function free(x,z,r=.38) {
    return !network.occupied(x,z,r) && (!city || city.clear(x,z,height(x,z),r));
  }
  for(const [id,X,Z,A,B,yaw] of staff) {
    const radius = id==="office-worker-sitting-at-desk" ? .92 : .49;
    // Un changement de plan ou une voiture garée peut masquer le point prévu.
    for(let i=0;i<196;i++) {
      const d = .91*Math.sqrt(i), a = i*2.4;
      const x = (real ? X : A) + d*Math.cos(a);
      const z = (real ? Z : B) + d*Math.sin(a);
      if(!free(x,z,radius) || cars.some(v=>touches(v,x,z,radius+.6)) ||
        people.some(({root})=>Math.hypot(root.position.x-x,root.position.z-z)<radius+.72)) continue;
      const root = person(scene,id,people.length,x,z,yaw);
      people.push({root,yaw});
      break;
    }
  }

  // Retenir le plus long tronçon praticable entre deux points. Les piétons
  // restent sur les allées et font demi-tour avant une voie ou un bâtiment.
  function path(id,x,z,X,Z,t=.35) {
    const length = Math.hypot(X-x,Z-z);
    if(length<6) return false;
    const steps=Math.ceil(length/.75), u=(X-x)/length, v=(Z-z)/length;
    let start=0,end=0,from=0;
    for(let i=0;i<=steps;i++){
      const d=length*i/steps;
      if(!free(x+d*u,z+d*v)) from=i+1;
      else if(i-from>end-start) { start=from; end=i; }
    }
    const distance = length*(end-start)/steps;
    if(distance<6) return false;
    x += u*length*start/steps;
    z += v*length*start/steps;
    const sign = people.length%2 ? 1 : -1;
    const yaw = Math.atan2(-u*sign,-v*sign);
    const root = person(scene,id,people.length,x+u*t*distance,z+v*t*distance,yaw);
    people.push({root,x,z,u,v,distance,progress:t*distance,sign,yaw,wait:0,
      speed: id===guest ? 1.05 : 1.24+(people.length%5)*.084 });
    return true;
  }
  // Places, promenades du bord de mer et parvis des tribunes.
  const routes = real ? [
    [woman,53,-124,64,-114,.24], [man,55,-121,61,-104,.48],
    [clerk,65,-127,70,-137,.39], [guest,71,-131,72,-149,.23],
    [woman,51,-119,55,-105,.61], [man,67,-145,65,-136,.52],
    [woman,-721,102,-726,127], [man,-716,103,-724,127,.75],
    [banker,-660,55,-680,110], [guest,-657,55,-677,110,.78],
    [woman,835,-439,880,-453], [man,830,-436,875,-450,.77],
  ] : [
    [woman,110,-83,130,-83], [man,127,-85,127,-96],
    [clerk,108,-77,130,-77,.63], [guest,112,-95,112,-84],
    [banker,70,-68,95,-68], [man,-104,25,-104,84],
    [clerk,-86,20,-86,44], [woman,-69,33,-69,70],
    [guest,-394,108,-350,108], [man,-321,109,-321,125],
    [woman,-189,167,-161,167], [man,-187,172,-162,172],
    [guest,260,-10,293,-10], [woman,305,-6,350,-6],
    [man,274,4,375,4], [clerk,342,-13,395,-13],
    [woman,41,12,160,12], [banker,42,-10,157,-10],
    [man,-163,8,-163,72], [guest,-130,85,-106,85],
  ];
  for(const route of routes) path(...route);
  if(real) {
    const occupied = new Set();
    for(const [w,p] of roads) {
      if(w>3.5 || occupied.size>=185) continue;
      for(let j=1;j<p.length;j++) {
        const [x,z]=p[j-1], [X,Z]=p[j];
        const key=Math.floor((x+X)/80)+Math.floor((z+Z)/80)*1000;
        if(occupied.has(key) || Math.hypot(X-x,Z-z)<14 ||
          Math.hypot(x-63,z+123)<38) continue;
        const i=occupied.size;
        if(path(walkers[i%walkers.length],x,z,X,Z,.1+.8*(i*.618%1))) {
          occupied.add(key);
          break;
        }
      }
    }
  }

  // Les voitures interrogent cette fonction pour freiner devant un piéton
  // engagé sur la chaussée. On ne tient compte que des passants visibles.
  update.near = (x,z,r) => people.some(({root}) => root.visible &&
    (root.position.x-x)**2 + (root.position.z-z)**2 < r*r);
  return update;

  function update(dt,hero) {
    for(const a of people) {
      const {root}=a, p=root.position, data=root.userData.pnj;
      const dx=p.x-hero.p.x,dz=p.z-hero.p.z,d2=dx*dx+dz*dz;
      root.visible=d2<100*100;
      if(!root.visible) continue;
      let yaw=a.yaw;
      data.moving=false;
      if(a.distance) {
        a.wait-=dt;
        const ahead = a.progress + a.sign*.8;
        const x = a.x+a.u*ahead,z = a.z+a.v*ahead;
        if(a.wait<=0) {
          const crowded = people.some(b=>{
            if(a===b || !b.root.visible) return false;
            const q=b.root.position;
            return (q.x-x)**2+(q.z-z)**2<.75**2;
          });
          if(crowded || cars.some(v=>touches(v,x,z,.59)) ||
            Math.hypot(x-hero.p.x,z-hero.p.z)<.72) {
            a.wait=.85;
          } else {
            a.progress+=dt*a.speed*a.sign;
            data.moving=true;
            if(a.progress>=a.distance || a.progress<=0) {
              a.progress=T.MathUtils.clamp(a.progress,0,a.distance);
              a.wait=1.35;
            }
            p.x=a.x+a.u*a.progress;
            p.z=a.z+a.v*a.progress;
            p.y=height(p.x,p.z);
          }
          if(a.wait>0) {
            a.sign*=-1;
            a.yaw=Math.atan2(-a.u*a.sign,-a.v*a.sign);
          }
        }
        yaw=a.yaw;
      } else if(d2<11 && data.id.includes("security-guard")) {
        yaw=Math.atan2(dx,dz);
      }
      root.rotation.y+=T.MathUtils.clamp(delta(yaw-root.rotation.y),-4.8*dt,4.8*dt);
      data.phase+=dt*(data.moving ? a.speed*4.85 : 1.67);
    }
  };
}
