import { facadePhoto } from "./facades-photo.js";
import * as T from "three";

// Façade d'après le contour OSM 157719657, relation 8280869. L'origine est le
// seuil de la place du Casino, à l'extrémité du chemin piéton 2746.
// L'axe u longe la façade vers les jardins, v pointe vers la place.
export function hotelParis(scene, g, altitude, block, texture) {
  const photo=texture && facadePhoto(scene,texture,850,400,"Façade · Hôtel de Paris");
  const bays=[[255,152,324,223,146,228],[324,146,396,219,140,223],
    [396,140,472,214,133,219],[472,133,552,209,126,214],
    [552,126,637,204,119,209],[637,119,725,198,112,204]];
  const angle = Math.PI / 2 + .282, c = Math.cos(angle), s = Math.sin(angle);
  const point = (u, v) => [29 + c*u + s*v, -88 - s*u + c*v];
  const base = altitude(29, -88);
  const stone = "#efdac0", chalk = "#fff6e3", gold = "#bc8747", slate = "#374856";
  const glass = "#315263", iron = "#26363c", bronze = "#946942";
  function part(k, u, y, v, w, h, d, color, yaw=0, tilt=0, material=0) {
    const [x,z] = point(u,v);
    g.add(k,x,base+y,z,w,h,d,color,angle+yaw,tilt,material);
  }
  const box = (...args) => part("box", ...args);
  const tube = (...args) => part("tube", ...args);
  function footprint(vertices) { block(vertices.map(([u,v]) => point(u,v))); }
  function wing(l,r,back,front,top) {
    footprint([[l,back],[r,back],[r,front],[l,front]]);
    const w=r-l, d=front-back, u=(l+r)/2, v=(back+front)/2;
    // Le socle suit la déclivité vers le port, les étages restent horizontaux.
    const bottom=Math.min(...[l,r].flatMap(a=>[back,front].map(b=>altitude(...point(a,b)))))-base-2;
    box(u,(top+bottom)/2,v,w,top-bottom,d,stone);
    box(u,top,v,w+.8,.55,d+.8,chalk);
    box(u,top+.32,v,w-.6,.2,d-.6,"#ccb79f");
  }

  // Les ailes entourent le patio des joailliers. Conserver le passage public
  // de l'avenue des Beaux-Arts, notamment les voies 2337, 2858 et 2861.
  wing(-21.7,55,-22,-5,24);
  wing(-13.7,3.5,-5,-1.7,24);
  wing(3.5,20,-5,1.35,24);
  wing(20,54,-5,2.1,24);
  wing(39,55,-32,-22,23);
  wing(39,55,-54,-42,23);
  wing(-21.7,55,-75,-54,23);
  wing(-21.7,-11,-54,-22,23);

  // Un atlas de travées dessiné au lancement pour les parties en retrait.
  // Une seule géométrie pour les fenêtres, les garde-corps et les enseignes.
  const canvas=document.createElement("canvas");
  canvas.width=1024;
  canvas.height=1024;
  const ctx=canvas.getContext("2d");
  function paint(x,y,w,h,color) { ctx.fillStyle=color; ctx.fillRect(x,y,w,h); }
  for(let i=0;i<4;i++) {
    const left=i*256;
    ctx.save();
    ctx.translate(left,0);
    paint(0,0,256,512,i===2?"#bba58c":"#f4e4cc");
    for(let j=0;j<10;j++) paint(0,51*j,256,2,"#d4c0a7");
    paint(26,35,204,413,"#dac5a6");
    paint(30,40,192,402,chalk);
    paint(40,52,176,386,bronze);
    paint(44,56,168,378,i===1?"#876b51":"#314751");
    for(let k=0;k<4;k++) {
      paint(48,60+92*k,160,84,i===1?"#ffdb93":k<2?"#637e89":"#4d6268");
      for(const x of [49,188]) paint(x,63+92*k,18,81,"#d7cdb5");
    }
    paint(124,56,8,378,chalk);
    for(let k=0;k<3;k++) paint(42,146+k*92,172,4,chalk);
    paint(20,24,216,10,chalk);
    paint(19,442,218,14,chalk);
    if(i!==3) {
      for(let j=0;j<15;j++) {
        const x=14+j*16;
        paint(x,340,3,111,iron);
        ctx.strokeStyle=iron;
        ctx.lineWidth=2;
        ctx.beginPath();
        ctx.ellipse(x+8,394,7,33,0,0,Math.PI*2);
        ctx.stroke();
        paint(x+5,391,6,6,gold);
      }
      for(const y of [331,352,435,452]) paint(4,y,248,5,iron);
      paint(2,328,252,4,gold);
    }
    paint(0,460,256,20,chalk);
    paint(0,480,256,8,"#c0ab8f");
    ctx.restore();
  }
  paint(0,512,1024,176,iron);
  for(const y of [519,676]) paint(0,y,1024,4,gold);
  ctx.fillStyle="#ffdf94";
  ctx.textAlign="center";
  ctx.font="bold 100px Georgia, serif";
  ctx.fillText("HÔTEL DE PARIS",512,614,970);
  ctx.font="35px Georgia, serif";
  ctx.fillText("M O N T E - C A R L O",512,660);
  // Panneau de ferronnerie ajourée, plaqué sur la tranche des balcons.
  for(let j=0;j<16;j++) {
    const x=32+64*j;
    paint(x-2,730,4,270,iron);
    ctx.strokeStyle=iron;
    ctx.lineWidth=5;
    for(const dir of [-1,1]) {
      ctx.beginPath();
      ctx.ellipse(x+dir*15,864,14,92,0,0,Math.PI*2);
      ctx.stroke();
    }
    paint(x-7,850,14,24,gold);
  }
  for(const y of [727,743,976,992]) paint(0,y,1024,8,iron);
  const positions=[], uvs=[], indices=[];
  function panel(u,y,v,w,h,index,yaw=0) {
    const n=positions.length/3, a=Math.cos(yaw)*w/2, b=Math.sin(yaw)*w/2;
    for (const [dx,dy] of [[-1,0],[1,0],[1,1],[-1,1]]) {
      const [x,z]=point(u+dx*a,v-dx*b);
      positions.push(x,base+y+h*dy,z);
    }
    const [l,t,r,bottom] = index===4 ? [2,514,1022,684] :
      index===5 ? [1,720,1023,1006] : [index*256+2,2,index*256+254,509];
    uvs.push(l,1024-bottom,r,1024-bottom,r,1024-t,l,1024-t);
    indices.push(n,n+1,n+2,n,n+2,n+3);
  }
  function windows(u,v,length,yaw,rows=5) {
    const count=Math.floor(length/3.6), width=length/count;
    for(let i=0;i<count;i++) {
      const dx=(i+.5)*width-length/2;
      for(let j=0;j<rows;j++)
        panel(u+dx*Math.cos(yaw),23-(j+1)*4.2,v-dx*Math.sin(yaw),
          width,4.2,(i*3+j*5)%11===0?1:0,yaw);
    }
  }
  windows(16.65,-75.04,76.7,Math.PI,8);
  windows(55.04,-64.5,21,Math.PI/2,6);
  windows(55.04,-13.5,17,Math.PI/2,5);
  windows(16.65,-53.96,76.7,0,7);
  windows(16.65,-22.04,76.7,Math.PI,6);
  windows(-21.74,-13.5,17,-Math.PI/2,6);
  windows(54.04,-1.45,7.1,Math.PI/2);
  // Le Grill en retrait, au-dessus du patio. La verrière et les brise-soleil
  // restent visibles depuis le survol et la montée vers le Casino.
  box(17,24.76,-65,63,3.1,13,glass);
  box(17,26.42,-65,65,.4,14.7,chalk);
  box(17,26.73,-65,44,.24,10.8,"#779096",0,0,2);
  for(let i=-11;i<=11;i++) box(17+2*i,26.94,-65,.12,.19,11,chalk);
  for(const z of [-71.55,-58.45])
    for(let i=-10;i<=10;i++) box(17+3.1*i,24.8,z,.23,3.15,.42,chalk);

  // La Rotonde côté mer. Les terrasses courbes suivent la demi-circonférence
  // du relevé. L'aile droite laisse le fond de la cour ouvert aux piétons.
  const radius=21.4, center=-24, depth=-41;
  const arc=[];
  for(let i=0;i<=24;i++) {
    const a=-i*Math.PI/24;
    arc.push([center+radius*Math.sin(a),depth+radius*Math.cos(a)]);
  }
  footprint([...arc,[-21.7,depth-radius],[-21.7,depth+radius]]);
  box(-22.85,2,depth,2.3,40,2*radius,stone);
  for(let i=1;i<arc.length;i++) {
    const [x,z]=arc[i-1],[X,Z]=arc[i];
    const a=-(i-.5)*Math.PI/24, w=Math.hypot(X-x,Z-z);
    const strip=(offset,y,h,d,col) =>
      box((x+X)/2+offset*Math.sin(a),y,(z+Z)/2+offset*Math.cos(a),w+.18,h,d,col,a);
    strip(-.3,1.5,41,.61,glass);
    for(let j=-4;j<6;j++) {
      const y=j*4.05-1.6;
      strip(.45,y,.5,1.8,chalk);
      strip(1.3,y+.74,.79,.08,"#8cb0b5");
      strip(1.3,y+1.18,.075,.09,bronze);
    }
    box(x,1.5,z,.17,41,.17,chalk,a);
  }
  tube(center,22,depth,42.85,.56,42.85,chalk);
  tube(center,23.7,depth,36,3.2,36,glass);
  tube(center,25.5,depth,37.5,.4,37.5,chalk);
  tube(center,25.75,depth,34,.16,34,"#c8af8a");
  box(-30,25.89,depth,6,.22,17,chalk);
  box(-30,26.02,depth,5.3,.1,16.3,"#59b9c9",0,0,2);

  // Façade Belle Époque côté place. Baies cintrées du rez-de-chaussée,
  // travées en pierre, balcons saillants et lucarnes sur le brisis d'ardoise.
  function bay(u,v,w,i) {
    const radius=w*.345;
    box(u,1.35,v+.06,2*radius,5.5,.18,glass);
    part("ball",u,4,v+.05,2*radius,2*radius,.34,glass);
    for(let k=0;k<11;k++) {
      const t=k*Math.PI/10;
      const r=radius+.11;
      box(u+r*Math.cos(t),4+r*Math.sin(t),v+.16,.32,k===5?.63:.54,.31,
        k===5?gold:chalk,0,t);
    }
    for(const dir of [-1,1]) {
      box(u+dir*(radius+.13),1.25,v+.15,.35,5.55,.47,chalk);
      box(u+dir*(radius+.13),3.99,v+.19,.63,.24,.64,chalk);
      box(u+dir*radius*.5,1.65,v+.18,.075,4.7,.06,gold);
    }
    box(u,4,v+.19,w*.71,.1,.07,gold);
    box(u,1.55,v+.19,.085,4.9,.09,gold);
    for(let j=0;j<4;j++) {
      const y=6.4+j*4.28;
      if(photo) {
        const [x,z]=point(u,v+.055);
        photo.pan(x,base+y,z,angle,w,4.28,bays[(i+j*2)%bays.length]);
      } else panel(u,y,v+.05,w-.18,4.27,(i*3+j)%7===2?1:3);
      box(u+w*.5-.13,y+2.12,v+.12,.32,4.3,.32,chalk);
      box(u,y+.19,v+.36,w*.93,.22,.93,chalk);
      panel(u,y+.29,v+.82,w*.91,1.01,5);
      box(u,y+1.29,v+.82,w*.93,.07,.08,bronze);
      for(const dir of [-1,1]) {
        box(u+dir*w*.45,y+.81,v+.43,.06,1.02,.08,iron);
        box(u+dir*w*.45,y+1.29,v+.44,.06,.07,.75,bronze);
      }
    }
    box(u,25.28,v-.25,2.52,2.68,1.18,chalk);
    box(u,25.23,v+.36,1.51,2.05,.14,glass);
    box(u,25.23,v+.45,.07,2.06,.08,chalk);
    part("ball",u,26.6,v-.25,2.64,1.8,1.3,chalk);
    part("ball",u,26.6,v+.12,1.32,.99,.58,slate);
  }
  for(const [left,right,v,count] of [[-13.7,3.5,-1.7,4],[3.5,20,1.35,4],[20,54,2.1,8]]) {
    const w=right-left,u=(left+right)/2;
    for(const y of [6.24,10.64,19.18,23.5,24])
      box(u,y,v+.23,w+.08,.28,.83,chalk);
    box(u,23.78,v+.24,w,.12,.98,gold);
    box(u,25.92,v-3.45,w,4.12,4.6,slate);
    // Brisis incliné de la mansarde.
    box(u,25.97,v-.55,.28,4.37,w,slate,Math.PI/2,-.33);
    box(u,28.04,v-2.8,w,.24,6.1,"#60737b");
    for(let i=0;i<count;i++) bay(left+(i+.5)*w/count,v,w/count,i);
  }

  // Pavillons d'angle, dômes à nervures, lanternons et drapeaux monégasques.
  function pavilion(u,v,r) {
    const ring=[];
    for(let i=0;i<16;i++) {
      const a=i*Math.PI/8;
      ring.push([u+r*Math.sin(a),v+r*Math.cos(a)]);
    }
    footprint(ring);
    tube(u,10,v,r*2,29,r*2,stone);
    for(const y of [5.98,6.35,10.68,14.95,19.23,23.42,24.1])
      tube(u,y,v,2*r+1,.34,2*r+1,chalk);
    for(let j=-3;j<=3;j++) {
      const a=j*Math.PI/8, x=Math.sin(a), z=Math.cos(a);
      const width=.39*r;
      for(let k=0;k<4;k++) {
        if(photo) {
          const [px,pz]=point(u+(r+.05)*x,v+(r+.05)*z);
          photo.pan(px,base+6.5+k*4.28,pz,angle+a,width,4.18,bays[(j+3+k)%bays.length]);
        } else panel(u+r*x,6.5+k*4.28,v+r*z,width,4.18,k===1?1:0,a);
      }
      box(u+r*x,2.26,v+r*z,width*.74,5.42,.16,glass,a);
      box(u+(r+.1)*x,2.26,v+(r+.1)*z,.06,5.42,.1,gold,a);
    }
    part("ball",u,24.1,v,2*r+.3,12.3,2*r+.3,slate);
    for(let i=0;i<12;i++) {
      const a=i*Math.PI/6;
      for(let j=0;j<5;j++) {
        const t=(j+.5)*Math.PI/10, d=(r+.2)*Math.cos(t);
        const slope=Math.atan2(6.15*Math.cos(t),(r+.2)*Math.sin(t));
        const length=2*Math.sin(Math.PI/20)*Math.hypot(6.15*Math.cos(t),(r+.2)*Math.sin(t));
        box(u+d*Math.sin(a),24.1+6.15*Math.sin(t),v+d*Math.cos(a),
          length+.04,.105,.1,bronze,a+Math.PI/2,slope);
      }
    }
    tube(u,30.36,v,1.75,1.39,1.75,chalk);
    part("spire",u,31.72,v,2.34,1.77,2.34,slate);
    tube(u,33.46,v,.09,4,.09,gold);
    for(const [y,color] of [[35.1,"#c62f3f"],[34.51,chalk]])
      box(u+1.02,y,v,2,.59,.056,color);
  }
  pavilion(-17.3,-7.72,4.03);
  pavilion(51.5,-1.28,3.72);

  // Marquise en verre avec ossature de bronze et files d'ampoules.
  footprint([[-3.5,-1.7],[3.5,-1.7],[3.5,-1.05],[-3.5,-1.05]]);
  box(0,1.89,-1.52,5.62,4.48,.4,bronze);
  for(const x of [-1.76,0,1.76]) {
    box(x,1.91,-1.31,1.63,3.75,.11,"#422e28");
    box(x,2.13,-1.23,1.48,2.95,.08,"#96724b");
    box(x,1.92,-1.17,.07,3.66,.08,gold);
    for(const dir of [-1,1]) {
      box(x+dir*.15,1.32,-1.09,.047,.55,.09,chalk);
      box(x+dir*.38,3.29,-1.17,.055,.56,.05,gold);
    }
    box(x,2.98,-1.17,1.5,.075,.05,gold);
  }
  for(const dir of [-1,1]) {
    tube(dir*3.13,1.86,-1.42,.53,4.43,.53,chalk);
    for(const y of [.36,3.78]) tube(dir*3.13,y,-1.42,.76,.34,.76,stone);
  }
  box(0,4.27,.98,9.3,.23,5.47,"#66837b",0,0,2);
  for(let i=-5;i<=5;i++)
    box(i*.9,4.4,.98,.08,.23,5.6,bronze);
  box(0,4.24,3.76,9.46,.44,.17,iron);
  for(let j=-20;j<=20;j++)
    part("ball",j*.22,4.13,3.88,.085,.085,.085,"#ffe3a2",0,0,1);
  panel(0,4.43,3.82,9.3,1.55,4);
  for(const dir of [-1,1]) {
    const x=dir*4.28;
    tube(x,1.9,2.49,.18,4.75,.18,bronze);
    tube(x,.34,2.49,.39,1.6,.39,iron);
    footprint([[x-.21,2.28],[x+.21,2.28],[x+.21,2.70],[x-.21,2.70]]);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(uvs.map(q=>q/1024),2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  const hotel=new T.Mesh(geo,new T.MeshLambertMaterial({map,alphaTest:.47,side:T.DoubleSide}));
  hotel.name="Hôtel de Paris Monte-Carlo";
  hotel.receiveShadow=true;
  hotel.matrixAutoUpdate=false;
  scene.add(hotel);
  photo?.finish();
}
