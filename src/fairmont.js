import { facadePhoto } from "./facades-photo.js";
import * as T from "three";
import rings from "../dist/fairmont.json" with {type:"json"};
import {baseHotel} from "./emprises.js";

// Emprise OSM 2093796. La dalle de transfert reste au-dessus du tunnel.
// Les chambres sont distribuées par travées sur le front de mer en gradins.
export function fairmont(scene,g,block,texture) {
  const photo=texture && facadePhoto(scene,texture,850,309,"Façade · Fairmont");
  const bays=[
    [19,35,168,123,33,124],[169,33,324,118,27,123],[325,27,492,113,22,118],
    [493,22,659,108,16,113],[660,16,829,102,10,108],
    [20,124,168,211,123,213],[169,123,324,208,118,211],[325,118,492,205,113,208],
    [493,113,659,201,108,205],[660,108,829,198,102,201],
    [20,213,168,300,211,301],[169,211,324,298,208,300],[325,208,492,296,205,298],
    [493,205,659,293,201,296],[660,201,829,290,198,293]
  ];
  const stone="#e7daca", trim="#fffae9", glass="#254657", rail="#80aab4";
  function slab(paths,y,color){
    const paths2=paths.map(p=>p.map(([x,z])=>new T.Vector2(x,-z)));
    const shape=new T.Shape(paths2[0]);
    shape.holes=paths2.slice(1).map(p=>new T.Path(p));
    const mesh=new T.Mesh(new T.ShapeGeometry(shape).rotateX(-Math.PI/2),
      new T.MeshLambertMaterial({color,side:T.DoubleSide}));
    mesh.position.y=y;
    mesh.receiveShadow=true;
    mesh.name="Fairmont Monte Carlo";
    scene.add(mesh);
  }
  slab(rings,23.6,stone);
  slab(rings,36.8,"#d6c6b0");
  function walls(p,upper,court=false){
    for(let i=0;i<p.length;i++){
      const [x,z]=p[i],[u,v]=p[(i+1)%p.length];
      const len=Math.hypot(u-x,v-z);
      if(len<.08) continue;
      const c=(u-x)/len,s=(v-z)/len, yaw=-Math.atan2(s,c);
      const box=(a,y,b,w,h,d,col)=>g.add("box",x+a*c+b*s,y,z+a*s-b*c,w,h,d,col,yaw);
      const mid=len/2, depth=court ? .45 : 1.28;
      if(!upper) box(mid,10,0,len+.02,27.2,.22,stone);
      const count=Math.max(1,Math.round(len/3.95)),step=len/count;
      for(let j=upper?0:-4;j<(upper?4:0);j++){
        const y=23.6+j*3.3;
        box(mid,y+1.65,0,len+.02,3.3,.24,j%2?glass:"#315466");
        box(mid,y,depth*.45,len+.16,.32,depth+1,trim);
        const covered=photo && upper && !court && len>2;
        if(!covered) box(mid,y+.66,depth,len,.84,.09,rail);
        box(mid,y+1.13,depth,len,.07,.12,trim);
        for(let k=0;k<count;k++){
          box(k*step,y+1.65,depth*.38,.19,3.3,depth+.34,stone);
          if(covered) {
            const a=(k+.5)*step;
            photo.pan(x+a*c+.15*s,y,z+a*s-.15*c,yaw+Math.PI,step,3.3,
              bays[(i+count-k)%5+5*((3-j)%3)]);
          } else box((k+.55)*step,y+1.65,.16,.067,3.2,.08,"#b2a898");
        }
      }
      if(upper){
        box(mid,36.78,depth*.4,len+.28,.5,depth+1.25,trim);
        box(mid,37.34,.1,len,.73,.18,stone);
      }
    }
  }
  for(const p of baseHotel){block(p);walls(p,false);}
  rings.forEach((p,i)=>walls(p,true,i>0));
  photo?.finish();
  // Piscines en toiture, plage en bois, bains de soleil et parasols.
  function pool(x,z,w,d,yaw){
    function part(kind,u,h,v,a,b,c,color){
      g.add(kind,x+u*Math.cos(yaw)+v*Math.sin(yaw),36.8+h,
        z-u*Math.sin(yaw)+v*Math.cos(yaw),a,b,c,color,yaw);
    }
    part("box",0,.1,0,w+9,.2,d+9,"#bb926b");
    part("box",0,.22,0,w+1,.18,d+1,trim);
    part("box",0,.33,0,w,.09,d,"#2ab9ce");
    for(let s of [-1,1]) for(let i=-w/2;i<w/2;i+=2.2){
      part("box",i,.47,s*(d/2+2),.87,.32,2.1,trim);
      if(Math.round((i+w/2)/2.2)%3===1){
        part("tube",i,1.3,s*(d/2+3),.075,2.35,.075,stone);
        part("spire",i,2.48,s*(d/2+3),3.7,.58,3.7,trim);
      }
    }
  }
  pool(251,-24,23,9,.27);
  pool(180,46,26,8,.29);
  const a=.27;
  g.add("box",255,22.2,-64.7,21,.58,7,trim,a);
  // Hall en retrait sous la marquise. La chaussée reste libre devant les portes.
  for(let i=-5;i<=5;i++){
    const x=255+i*1.52*Math.cos(a), z=-63.4-i*1.52*Math.sin(a);
    g.add("box",x,19.5,z,1.51,4.7,.3,glass,a);
    g.add("box",x+.67,19.5,z-.27,.095,4.8,.18,"#cfab71",a);
    g.add("box",x,21.64,z-.3,1.46,.11,.1,"#fff1c7",a,0,1);
  }
  g.add("box",254,22.94,-68.3,15.2,1.68,.22,"#162f3c",a);
  const label=document.createElement("canvas");
  label.width=1024;label.height=128;
  const ctx=label.getContext("2d");
  ctx.fillStyle="#132f3f";ctx.fillRect(0,0,1024,128);
  ctx.font="italic 76px Georgia";ctx.textAlign="center";ctx.fillStyle="#ffdda0";
  ctx.fillText("Fairmont   MONTE CARLO",512,92,965);
  const map=new T.CanvasTexture(label);map.colorSpace=T.SRGBColorSpace;
  const sign=new T.Mesh(new T.PlaneGeometry(14.8,1.62),new T.MeshBasicMaterial({map}));
  sign.position.set(253.95,22.94,-68.44);sign.rotation.y=Math.PI+a;scene.add(sign);
}
