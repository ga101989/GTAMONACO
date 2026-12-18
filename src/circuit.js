import * as T from "three";
import { streets } from "./rues.js";

const ivory = "#fff9ec", red = "#db203a", steel = "#a9b5b9";
const dark = "#172a39", ink = "#0d1822", orange = "#ef631f";

// Distances en mètres le long des sections OSM. Le repère transversal va
// de gauche à droite pour un pilote se déplaçant dans le sens de la ligne.
function frame(roads, id, distance) {
  const [width, path] = roads[id];
  for (let i=1; i<path.length; i++) {
    const [a,b]=path[i-1], [c,d]=path[i];
    const len=Math.hypot(c-a,d-b);
    if (len===0) continue;
    if (distance>len) { distance-=len; continue; }
    const u=(c-a)/len, v=(d-b)/len;
    const point=(side,forward=0)=>[
      a+u*(distance+forward)-v*side,
      b+v*(distance+forward)+u*side,
    ];
    return { point, width, yaw:-Math.atan2(u,-v) };
  }
  throw Error("Section OSM du circuit trop courte " + id);
}

// Toile peinte dans le jeu. Les deux faces d'un panneau se lisent à l'endroit.
function board(scene, title, size, height, x, y, z, yaw, start) {
  const canvas=document.createElement("canvas");
  const w=canvas.width=1536, h=canvas.height=Math.round(w*height/size);
  const c=canvas.getContext("2d");
  c.fillStyle=start?dark:red;
  c.fillRect(0,0,w,h);
  c.fillStyle=ivory;
  c.textAlign="center";
  c.textBaseline="middle";
  c.font="italic 900 "+Math.round(h*.61)+"px Arial, sans-serif";
  c.fillText(title,w/2,h*.54,w*.72);
  for (let i=0;i<6;i++) for(let j=0;j<4;j++) if ((i+j)%2===0) {
    for(const a of [0,w-1.5*h]) c.fillRect(a+i*h/4,j*h/4,h/4+.5,h/4+.5);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  const geometry=new T.PlaneGeometry(size,height);
  const material=new T.MeshBasicMaterial({map});
  for(const s of [-1,1]) {
    const panel=new T.Mesh(geometry,material);
    panel.name=title;
    panel.position.set(x+s*Math.sin(yaw)*.47,y,z+s*Math.cos(yaw)*.47);
    panel.rotation.y=yaw+(s<0?Math.PI:0);
    scene.add(panel);
  }
}

export function circuit(scene,g,data,altitude,free,network=streets(data.roads),obstacles) {
  const {roads}=data;
  function clear(x,z,r) {
    return free(x,z) && !network.occupied(x,z,r);
  }
  function gantry(id,t,left,right,title,start=false) {
    const {point,yaw}=frame(roads,id,t);
    if (![left,right].every(s=>clear(...point(s),.8))) return;
    const mid=(left+right)/2, span=right-left;
    const high=Math.max(...[left,0,right].map(s=>altitude(...point(s))));
    const level=high+(start?7.34:6.62);
    const H=start?1.67:1.26;
    function box(s,y,f,w,h,d,color,angle=0) {
      const [x,z]=point(s,f);
      g.add("box",x,y,z,w,h,d,color,yaw,angle);
    }
    for (const s of [left,right]) {
      const [x,z]=point(s), base=altitude(x,z), height=level-base;
      obstacles?.box(x,z,1.11,1.09,yaw);
      box(s,base+.43,0,1.08,1.37,1.06,ivory);
      box(s,base+.96,0,1.11,.22,1.09,red);
      for(const a of [-1,1]) for(const b of [-1,1])
        box(s+a*.31,base+height/2,b*.29,.12,height+.25,.12,steel);
      const n=Math.ceil(height/.76), step=height/n;
      for(let j=1;j<n;j++){
        box(s,base+j*step,0,.72,.07,.68,dark);
        for(const d of [-1,1])
          box(s,base+(j+.5)*step,d*.29,Math.hypot(.62,step),.069,.071,steel,
            Math.atan2(step,.62)*(j%2?1:-1));
      }
      // Drapeau monégasque, mât, pommeau.
      g.add("tube",x,level+1.62,z,.069,3.54,.069,steel);
      g.add("ball",x,level+3.41,z,.13,.13,.13,ivory);
      for(const b of [-1,1]) box(s+.93,level+2.55+b*.325,0,1.86,.65,.038,b>0?red:ivory);
    }
    box(mid,level,0,span+.89,H+.15,.89,ink);
    for(const s of [-1,1])
      box(mid,level+s*(H/2+.065),0,span+1,.12,.95,start?red:ivory);
    const [x,z]=point(mid);
    board(scene,title,span+.8,H,x,level,z,yaw,start);
    if (!start) return;
    // Cinq colonnes de doubles feux suspendues au milieu de la voie.
    box(0,level-1.47,0,3.4,1.12,.42,dark);
    for(let i=-2;i<=2;i++){
      const s=i*.6;
      box(s,level-1.47,0,.54,1.1,.54,ink);
      for(const h of [level-1.24,level-1.7]) {
        const [px,pz]=point(s,-.29);
        g.add("ball",px,h,pz,.375,.375,.185,"#fc1732",yaw);
        box(s,h+.21,-.37,.45,.05,.27,dark);
      }
    }
  }
  // Inclure l'autre chaussée du boulevard dans l'ouverture du portique.
  gantry(2274,92,-11.8,6.7,"R I V I E R A    /    M O N A C O",true);
  gantry(40,20,-4.6,4.6,"MONTE-CARLO");

  // Peinture à plat sur le relief. Une seule géométrie pour toutes les marques.
  const xyz=[],rgb=[],idx=[];
  function paint(t,side,w,d,color) {
    const {point}=frame(roads,2274,t);
    const start=xyz.length/3, tint=new T.Color(color);
    for(const a of [-1,1]) for(const b of [-1,1]) {
      const [x,z]=point(side+a*w/2,b*d/2);
      xyz.push(x,altitude(x,z)+.034,z);
      rgb.push(tint.r,tint.g,tint.b);
    }
    idx.push(start,start+2,start+1,start+1,start+2,start+3);
  }
  for(let i=0;i<22;i++) for(let j=0;j<2;j++)
    paint(91.4+j*.4,(i-10.5)*.4,.4,.4,(i+j)%2?ivory:ink);
  for(let i=0;i<14;i++){
    const t=86-i*6, side=(i%2?-1:1)*2.21;
    paint(t,side,2.78,.16,ivory);
    paint(t+.49,side,.88,.12,"#ffc632");
    for(const s of [-1,1]) paint(t-.67,side+s*1.32,.14,1.32,ivory);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  const grid=new T.Mesh(geometry,new T.MeshLambertMaterial({
    vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
  }));
  grid.name="Grille Albert-Ier";
  grid.receiveShadow=true;
  scene.add(grid);

  // Lisses métalliques, amortisseurs orange et blocs peints bicolores.
  // Tester les deux extrémités et le centre pour préserver les carrefours.
  function barriers(id,from,to,side,blocks=false) {
    for(let t=from;t<to;t+=2) {
      const {point,width,yaw}=frame(roads,id,t);
      const s=side*(width/2+.86);
      const [x,z]=point(s), a=point(s,-1), b=point(s,1);
      if(!clear(x,z,.49)||!clear(...a,.49)||!clear(...b,.49)) continue;
      const lo=altitude(...a), hi=altitude(...b), y=(lo+hi)/2;
      const rise=Math.atan2(hi-lo,2), length=Math.hypot(2,hi-lo)+.03;
      const strip=(h,size,depth,col)=>g.add("box",x,y+h,z,length,size,depth,col,yaw+Math.PI/2,rise);
      obstacles?.box(x,z,2.03,blocks ? .54 : .15,yaw+Math.PI/2);
      if(blocks) {
        strip(.33,.86,.54,Math.floor(t/2)%2?ivory:red);
        strip(.79,.12,.48,ivory);
      } else {
        for(const h of [.31,.59,.87]) strip(h,.236,.13,t%20===0?orange:steel);
        g.add("box",x,y+.47,z,.12,1.15,.22,dark,yaw);
      }
    }
  }
  barriers(2274,14,140,1);
  barriers(567,6,104,1);
  barriers(41,4,86,1);
  barriers(1265,4,78,-1,true);
  barriers(1265,4,78,1);
}
