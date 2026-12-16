import data from "../dist/monaco.json" with { type: "json" };

// Du quai Antoine-Ier au nord du port par la grille de départ et Sainte-Dévote.
// Les indices désignent les polylignes orientées dans le sens du trajet.
export const voies = [17, 3273, 506, 114, 3, 2274, 567, 3313, 505, 3158, 3161, 1701, 83, 3284];
const axe = voies.flatMap((id, i) => data.roads[id][1].slice(i ? 1 : 0));
const distance = ([x,z], [a,b]) => Math.hypot(a-x, b-z);
const lerp = ([x,z], [a,b], t) => [x+t*(a-x), z+t*(b-z)];
const chainage = path => {
  let total=0;
  return path.map((p,i) => i ? total+=distance(p,path[i-1]) : 0);
};

function point(path, lengths, d) {
  if (d<=0) return path[0];
  if (d>=lengths.at(-1)) return path.at(-1);
  let a=0, b=lengths.length-1;
  while (b-a>1) {
    const m=(a+b)>>1;
    if (lengths[m]<d) a=m;
    else b=m;
  }
  return lerp(path[a], path[b], (d-lengths[a])/(lengths[b]-lengths[a]));
}

const source = chainage(axe);
const n = Math.ceil(source.at(-1));
const samples = Array.from({length:n+1}, (_,i)=>point(axe,source,i*source.at(-1)/n));
// Lissage symétrique sur des échantillons équidistants pour négocier les
// raccordements OSM sans à-coups et sans modifier les deux extrémités.
const smooth = samples.map((p,i) => {
  const r=Math.min(i,n-i,8);
  let x=0, z=0;
  for(let k=-r;k<=r;k++) {
    const w=r+1-Math.abs(k);
    x+=samples[i+k][0]*w;
    z+=samples[i+k][1]*w;
  }
  return [x/(r+1)**2,z/(r+1)**2];
});

// Décalage sur la voie de droite. Le cap nul du moteur pointe vers −Z.
export const trajet = smooth.map(([x,z],i)=>{
  const [a,b]=smooth[Math.max(0,i-2)], [c,d]=smooth[Math.min(n,i+2)];
  const k=1.65/Math.hypot(c-a,d-b);
  return [x-k*(d-b),z+k*(c-a)];
});
const metres = chainage(trajet);
export const longueur = metres.at(-1);
export function sampleRoute(distance) {
  const d=Math.min(longueur,Math.max(0,distance));
  const [x,z]=point(trajet,metres,d);
  const [a,b]=point(trajet,metres,d-2);
  const [c,e]=point(trajet,metres,d+2);
  return {x,z,yaw:Math.atan2(a-c,b-e)};
}
