import * as T from "three";

const iron="#263f43", gold="#c19956", cream="#fff3d4", red="#c72842";

// Index spatial des axes carrossables. Les deux côtés des rues sont traités
// séparément pour laisser les embranchements et les sorties libres.
export function streets(roads) {
  const segments=[], cells=new Map();
  const cell=(x,z)=>Math.floor(x/16)+Math.floor(z/16)*1000;
  for (const [w,p] of roads) {
    if (w<5) continue;
    for (let i=1;i<p.length;i++){
      const [x,z]=p[i-1],[a,b]=p[i],d=Math.hypot(a-x,b-z);
      if (d<.01) continue;
      const seg={x,z,w,d,u:(a-x)/d,v:(b-z)/d,start:i===1,end:i===p.length-1};
      segments.push(seg);
      for(let X=Math.min(x,a)-9;X<=Math.max(x,a)+25;X+=16)
        for(let Z=Math.min(z,b)-9;Z<=Math.max(z,b)+25;Z+=16){
          const key=cell(X,Z);
          if(!cells.has(key)) cells.set(key,[]);
          cells.get(key).push(seg);
        }
    }
  }
  function occupied(x,z,margin,ignore){
    for(const s of cells.get(cell(x,z))||[]){
      if(s===ignore) continue;
      const a=x-s.x,b=z-s.z,t=T.MathUtils.clamp(a*s.u+b*s.v,0,s.d);
      if((a-t*s.u)**2+(b-t*s.v)**2<(s.w/2+margin)**2) return true;
    }
    return false;
  }
  const crossings=[];
  for(const s of segments){
    if(s.w<6 || s.d<21 || !(s.start||s.end)) continue;
    const t=s.start?9:s.d-9, x=s.x+t*s.u,z=s.z+t*s.v;
    if(occupied(x,z,1.8,s) || crossings.some(c=>(x-c.x)**2+(z-c.z)**2<24**2)) continue;
    crossings.push({x,z,w:s.w,angle:Math.atan2(s.v,s.u)});
  }
  return {segments,occupied,crossings};
}

export function mobilier(scene,g,network,altitude,free,lamps,blocks) {
  const add=g.add;
  function post(x,z){
    blocks?.circle(x,z,.11);
    const y=altitude(x,z);
    add("tube",x,y+.39,z,.14,.86,.14,iron);
    add("tube",x,y+.1,z,.23,.26,.23,iron);
    add("tube",x,y+.7,z,.152,.068,.152,cream);
    add("ball",x,y+.83,z,.163,.16,.163,gold);
  }
  function planter(x,z,yaw){
    blocks?.box(x,z,1.61,.8,yaw);
    const y=altitude(x,z);
    add("box",x,y+.21,z,1.5,.57,.72,"#c79370",yaw);
    add("box",x,y+.49,z,1.61,.12,.8,"#ffe7c0",yaw);
    add("bush",x,y+.69,z,1.54,.56,.77,"#3e773c",yaw);
    for(let i=-1;i<=1;i++)
      add("bush",x+i*.48*Math.cos(yaw),y+.92,z-i*.48*Math.sin(yaw),.54,.25,.58,i?red:cream,yaw);
  }
  function bench(x,z,yaw){
    blocks?.box(x,z,1.88,.5,yaw);
    const y=altitude(x,z);
    const piece=(a,h,b,w,H,d,col)=>add("box",x+a*Math.cos(yaw)+b*Math.sin(yaw),
      y+h,z-a*Math.sin(yaw)+b*Math.cos(yaw),w,H,d,col,yaw);
    for(const a of [-.65,.65]){
      piece(a,.18,0,.09,.57,.42,iron);
      piece(a,.66,.225,.08,.54,.07,iron);
    }
    for(let i=-1;i<=1;i++) {
      piece(0,.47,i*.162,1.88,.07,.15,"#bb7746");
      piece(0,.78+i*.125,.18,1.88,.112,.05,"#a56339");
    }
  }
  const taken=new Set();
  for(const [id,s] of network.segments.entries()){
    if(s.w<6 || s.d<2) continue;
    const {x,z,w,d,u,v}=s,yaw=-Math.atan2(v,u);
    const n=Math.ceil(d/3.2),len=d/n;
    for(const side of [-1,1]){
      const normal=side*(w/2+.24);
      for(let i=0;i<n;i++){
        const t=(i+.5)*len,X=x+u*t-v*normal,Z=z+v*t+u*normal;
        const dx=u*len*.5,dz=v*len*.5;
        if(!free(X,Z) || network.occupied(X-dx,Z-dz,-.08,s) ||
          network.occupied(X+dx,Z+dz,-.08,s) || network.occupied(X,Z,0,s)) continue;
        const a=altitude(X-dx,Z-dz), b=altitude(X+dx,Z+dz), slope=Math.atan2(b-a,len);
        if(Math.abs(slope)>.38) continue;
        add("box",X,(a+b)*.5-.05,Z,Math.hypot(len,b-a)-.018,.33,.31,
          (id+i)%3?"#d2c7b5":"#e6decb",yaw,slope);
        if(w<7 || (i+id)%4) continue;
        const A=X-v*side*.88,B=Z+u*side*.88,key=Math.floor(A/7)+Math.floor(B/7)*1000;
        if(taken.has(key)||Math.abs(slope)>.1||!free(A,B)||network.occupied(A,B,.93)) continue;
        taken.add(key);
        if((i+id*3+side)%5===0) bench(A,B,yaw+(side<0?Math.PI:0));
        else if((id+i+side)%3===0) planter(A,B,yaw);
        else post(A,B);
      }
    }
  }
  // Candélabres à trois lanternes sur la place. Éclairage ponctuel la nuit.
  for(const [x,z] of [[69,-148],[63,-137],[74,-119],[52,-130]]){
    const base=altitude(x,z);
    if(!free(x,z)||network.occupied(x,z,.6)) continue;
    blocks?.circle(x,z,.23);
    const tube=(h,d,w,c)=>add("tube",x,base+h,z,w,d,w,c);
    tube(2.04,4.2,.135,iron);
    tube(.37,.84,.34,iron);
    tube(.13,.26,.49,iron);
    for(const h of [.8,.94,3.54,3.82]) tube(h,.065,h<1?.37:.21,gold);
    add("box",x,base+3.72,z,1.66,.08,.105,iron,-.52);
    for(const s of [-1,0,1]){
      const a=x+s*.67,b=z+s*.385,h=base+(s?4.1:4.55);
      add("tube",a,h-.29,b,.23,.22,.23,iron);
      add("ball",a,h,b,.43,.58,.43,cream,0,0,1);
      add("spire",a,h+.32,b,.52,.24,.52,iron);
      add("ball",a,h+.46,b,.095,.135,.095,gold);
    }
    lamps.push(new T.Vector3(x,base+3.95,z));
  }
  for(const [x,z] of [[73,-125],[77,-115]]){
    const h=altitude(x,z);
    blocks?.circle(x,z,1.825);
    g.palm(x,h,z,1.17);
    add("tube",x,h+.17,z,3.65,.4,3.65,cream);
    add("tube",x,h+.36,z,3.45,.14,3.45,"#527935");
    for(let i=0;i<18;i++) add("bush",x+Math.cos(i*.349)*1.32,h+.54,z+Math.sin(i*.349)*1.32,
      .57,.41,.57,i%3?red:cream);
  }
  // Terrasse et devanture dessinées le long du contour du bâtiment du Casino.
  const yaw=-Math.atan2(41.4,13.2), y=altitude(84,-134);
  const point=(a,b)=>[84.1+a*Math.cos(yaw)+b*Math.sin(yaw),-134.9-a*Math.sin(yaw)+b*Math.cos(yaw)];
  blocks?.box(...point(10,.2),20,.5,yaw);
  function part(k,a,h,b,w,H,d,col,ang=yaw,tilt=0) {
    const [x,z]=point(a,b);
    add(k,x,y+h,z,w,H,d,col,ang,tilt);
  }
  for(let i=0;i<5;i++){
    const a=2+i*4;
    part("box",a,1.59,.12,3.98,3.24,.26,iron);
    for(const j of [-1,0,1]){
      part("box",a+j*1.14,1.51,.265,1.07,2.77,.06,"#295064");
      part("box",a+j*1.14,2.24,.31,1.1,.048,.045,gold);
    }
    part("box",a-1.92,1.63,.32,.23,3.28,.32,cream);
    for(let j=0;j<10;j++){
      const t=a-1.8+j*.4,c=j%2?cream:red;
      part("box",t,3.04,1.4,2.76,.095,.402,c,yaw-Math.PI/2,-.18);
      part("box",t,2.69,2.74,.4,.27,.09,c);
    }
  }
  const label=document.createElement("canvas");
  label.width=1536;label.height=96;
  const ctx=label.getContext("2d");
  ctx.fillStyle=iron;ctx.fillRect(0,0,1536,96);
  ctx.strokeStyle=gold;ctx.lineWidth=3;ctx.strokeRect(5,5,1526,86);
  ctx.textAlign="center";ctx.font="54px Georgia, serif";ctx.fillStyle=cream;
  ctx.fillText("B R A S S E R I E      •      C A F É   D E   L A   R I V I E R A      •      G L A C E S",768,66,1470);
  const map=new T.CanvasTexture(label);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const enseigne=new T.Mesh(new T.PlaneGeometry(19.95,1.25),new T.MeshLambertMaterial({map}));
  const [sx,sz]=point(10,.31);
  enseigne.position.set(sx,y+3.99,sz);
  enseigne.rotation.y=yaw;
  scene.add(enseigne);
  for(let i=0;i<5;i++){
    const a=1.6+i*3.88,b=4.2;
    blocks?.box(...point(a,b),2.16,1.04,yaw);
    part("tube",a,1.39,b,.065,2.78,.065,gold);
    part("spire",a,2.67,b,3.56,.64,3.56,i%2?red:cream);
    part("tube",a,2.32,b,3.56,.13,3.56,i%2?red:cream);
    part("ball",a,3,b,.12,.16,.12,gold);
    part("tube",a,.76,b,1.08,.085,1.08,cream);
    part("tube",a,.36,b,.12,.72,.12,iron);
    part("tube",a,.05,b,.6,.1,.6,iron);
    for(const s of [-1,1]){
      part("box",a+s*.83,.47,b,.48,.08,.5,"#af7239");
      for(const j of [-1,1]) for(const k of [-1,1])
        part("tube",a+s*.83+j*.19,.22,b+k*.19,.043,.48,.043,iron);
      part("box",a+s*1.04,.7,b,.056,.55,.49,iron);
      part("box",a+s*1.01,.79,b,.062,.27,.42,"#c98e51");
    }
    planter(...point(a,6.7),yaw);
  }
  for(let i=0;i<6;i++) post(...point(i*3.88,6.7));
  for (const a of [-1,20]){
    part("tube",a,3.56,1,.095,7.14,.095,iron);
    part("ball",a,7.16,1,.2,.2,.2,gold);
    for(const s of [-1,1]) part("box",a,6.15+s*.32,1.96,.04,.64,1.92,s>0?red:cream);
  }
}
