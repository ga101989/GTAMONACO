import { MathUtils } from "three";
import { nivelerCircuit } from "./relief.js";

// Correction locale du relief synthétique. Le Rocher reste en surplomb,
// tandis que les appontements et les virages de la Rascasse restent au port.
export function niveaux(data) {
  const heights = Float32Array.from(data.heights);
  const ramp = MathUtils.smoothstep;
  for (let i = 0; i < heights.length; i++) {
    const x = (i % 513) * 8 - 2048, z = Math.floor(i / 513) * 8 - 1024;
    const hercule = ramp(x, -831, -742) *
      (1 - ramp(z, 320 + (x + 680) * 0.39, 370 + (x + 680) * 0.39)) *
      ramp(z, 125, 172);
    const fontvieille = (1 - ramp(x, -1090, -1048)) * ramp(z, 165, 215);
    heights[i] = MathUtils.lerp(heights[i], 1.65, Math.max(hercule, fontvieille));
  }
  nivelerCircuit(heights, data.roads);
  return heights;
}

// Repères des voies de la version fournie de monaco.json.
const route = [17, 108, 1747, 831, 1171, 1170, 485, 83, 3284, 41, 1265];
const white = "#f4f2e8", steel = "#a3afb4", blue = "#29549c";

export function circuitPort(g, roads, altitude, block, obstacles) {
  // x local suit la voie, z local est perpendiculaire à celle-ci.
  function module(x, z, angle) {
    const c = Math.cos(angle), s = Math.sin(angle), y = altitude(x, z);
    const xy = (u, v) => [x + c*u - s*v, z + s*u + c*v];
    function box(u, h, v, w, a, d, color) {
      const [px, pz] = xy(u, v);
      g.add("box", px, y+h, pz, w, a, d, color, -angle);
    }
    function footprint(w, d) {
      block([xy(-w,-d), xy(w,-d), xy(w,d), xy(-w,d)]);
    }
    return {box, footprint};
  }
  // Rangées sur gradins, allées et garde-corps. La première rangée regarde -z.
  for (const [x,z,a,n] of [
    [-596, -36, 1.78, 4], [-608, 33, 2.03, 5],
    [-640, 77, 2.52, 4], [-671, 138, 1.88, 5],
    [-685, 198, 1.59, 5], [-505,-150,-0.46+Math.PI,3],
    [-544,-109,2.38,5],
  ]) {
    const {box, footprint} = module(x,z,a);
    const w = n * 8;
    footprint(w/2, 6);
    for(let i=0;i<15;i++) {
      const h = 1.25+i*.42, v = (i-7)*.78;
      box(0,h,v,w,.44,.8,"#ced1cf");
      for(let j=0;j<n;j++)
        box((j-(n-1)/2)*8,h+.42,v,7.15,.42,.55,i%3 ? blue : "#3868ae");
    }
    for (let j=0;j<=n;j++) {
      for (let i=0;i<3;i++){
        const h = 1.15+i*2.7;
        box(j*8-w/2,h/2,i*4.9-4.9,.18,h,.18,steel);
      }
      box(j*8-w/2,7.32,5.74,.09,1.55,.09,steel);
    }
    box(0,8.07,5.74,w,.09,.09,white);
    box(0,7.43,5.74,w,.52,.08,"#233a4d");
    box(0,.63,-5.7,w,1.25,.25,white);
  }
  // Garages modulaires Albert-Ier et bassin du stade nautique.
  for (let j=0;j<10;j++) {
    const {box,footprint} = module(-663.5-j*3.48, 47+j*9.36, 1.927);
    footprint(4.98,5.7);
    box(0,2.8,0,9.96,5.9,11.4,"#e6dfd5");
    for (let d of [-1,1]) {
      box(0,1.82,d*5.73,9.14,3.55,.1,"#303e44");
      box(0,4.84,d*5.78,9.67,1.26,.15,"#456178");
      box(0,3.99,d*5.9,10,.31,.9,"#d13d32");
    }
    box(0,5.93,0,10,.36,12,white);
    box(0,6.27,3,7,.38,2.7,"#d77054");
  }
  const pool = module(-633,8,2.05);
  pool.footprint(27,14);
  pool.box(0,.34,0,54,.9,28,white);
  pool.box(0,.81,0,50,.05,25,"#54c7df");
  for(let j=-4;j<=4;j++)
    pool.box(0,.85,j*2.5,50,.055,.12,j%2 ? white : blue);

  // Allée de palmiers et jardinières dans le paddock.
  for (const [x,z,a,count] of [[-652,49,1.93,9],[-671,168,1.65,7],[-609,-42,2.03,5],[-574,-85,2.28,5]]) {
    for(let i=0;i<count;i++) {
      const px=x+Math.cos(a)*i*9, pz=z+Math.sin(a)*i*9;
      const y=altitude(px,pz);
      g.add("tube",px,y+.19,pz,3.8,.47,3.8,white);
      g.add("tube",px,y+.46,pz,3.55,.18,3.55,"#458050");
      obstacles?.circle(px,pz,1.9);
      g.palm(px,y+.53,pz,1.17+.13*Math.cos(i));
    }
  }

  for (const id of route) {
    const [width,path] = roads[id];
    for (let i=1;i<path.length;i++) {
      const [x,z]=path[i-1], [u,v]=path[i];
      const len = Math.hypot(u-x,v-z);
      if (len < .2) continue;
      const a = Math.atan2(v-z,u-x), c=Math.cos(a), s=Math.sin(a);
      function strip(t, offset, w, d, h, rise, color) {
        const px=x+t*c-offset*s, pz=z+t*s+offset*c;
        const y=altitude(px,pz);
        const slope=(altitude(px+c*w/2,pz+s*w/2)-altitude(px-c*w/2,pz-s*w/2))/w;
        g.add("box",px,y+rise,pz,w,h,d,color,-a,Math.atan(slope));
      }
      const n = Math.ceil(len/3.2), step=len/n;
      for(let j=0;j<n;j++) {
        const t=(j+.5)*step;
        for(const side of [-1,1]) {
          strip(t,side*(width/2-.23),step+.05,.14,.048,.025,white);
          if ([108,1747,1171,1170,1265,41].includes(id) && len<17) {
            for(let k=0;k<2;k++)
              strip(t+step*(k-.5)/2,side*(width/2+.24),step/2+.01,.73,.145,.05,k ? "#d3412e" : white);
          }
        }
        // Glissière côté bassin uniquement, hors des accès transversaux.
        if ([1747,1170,1171].includes(id)) {
          const side = id===1747 ? -1 : 1;
          const off = side*(width/2+1.05);
          obstacles?.box(x+t*c-off*s,z+t*s+off*c,step+.1,.24,-a);
          for (const h of [.31,.62,.93,2.6])
            strip(t,off,step+.1,.12,h>2?.055:.24,h,steel);
          strip(t,off,.105,.15,2.75,1.28,"#59636a");
        }
      }
    }
  }
}
