// Exécuté par Node lors de la compilation et des tests, jamais en jeu.
// Recouper les façades qui traversent la chaussée en conservant la même
// géométrie pour les murs visibles, le plan et les collisions.
import clipping from "polygon-clipping";
import data from "../dist/monaco.json" with {type:"json"};
import { streets } from "./rues.js";

const {segments} = streets(data.roads);
const corridors = segments.map(({x,z,d,u,v,w}) => {
  const r = w/2, a = x+u*d, b = z+v*d;
  // Extrémités biseautées pour raccorder les virages.
  const path = [[-.42,-1], [-1,-.42], [-1,.42], [-.42,1],
    [.42,1], [1,.42], [1,-.42], [.42,-1]].map(([i,j]) => [
      (i<0?x:a)+r*(i*u-j*v), (i<0?z:b)+r*(i*v+j*u)
    ]);
  return {left:Math.min(x,a)-r*1.1, right:Math.max(x,a)+r*1.1,
    top:Math.min(z,b)-r*1.1, bottom:Math.max(z,b)+r*1.1, path:[path]};
});

function cut([height, points]) {
  const xs=points.map(p=>p[0]), zs=points.map(p=>p[1]);
  const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...zs),bottom=Math.max(...zs);
  const cuts=corridors.filter(c=>c.right>=left && c.left<=right && c.top<=bottom && c.bottom>=top);
  if (!cuts.length) return [[height, points]];
  const parts=clipping.difference([points], ...cuts.map(c=>c.path));
  const result=[];
  for(const [ring] of parts) {
    // Éliminer les éclats de contour et les doublons produits par les intersections.
    let area=0;
    const path=[];
    for (let i=1;i<ring.length;i++) {
      const [x,z]=ring[i-1],[a,b]=ring[i];
      area+=x*b-z*a;
      if(Math.hypot(a-x,b-z)>.01) path.push([+x.toFixed(3),+z.toFixed(3)]);
    }
    if(path.length>=3 && Math.abs(area)>6) result.push([height,path]);
  }
  return result;
}

import extra from "../dist/immeubles.json" with {type:"json"};
export default data.buildings.concat(extra).flatMap(cut);

// Les étages du Fairmont franchissent le boulevard Louis-II. Au sol,
// réserver la galerie, les accès de l'hôtel et les deux cours.
import fairmont from "../dist/fairmont.json" with {type:"json"};
const cuts=corridors.filter(c=>c.right>=118 && c.left<=310 && c.bottom>=-76 && c.top<=66);
export const baseHotel=clipping.difference(fairmont,...cuts.map(c=>c.path)).map(([ring])=>ring.slice(0,-1));
