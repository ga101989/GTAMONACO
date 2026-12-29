import * as THREE from 'three';

// Coordonnées sur la planche « salon » de la Polo Plus, en pixels sur 1024.
// Les commandes suivent les UV existants, y compris quand le volant tourne.
export function habitaclePolo(me) {
  for (const nom of ['siege', 'porte', 'porte_ar']) sellerie(me.getObjectByName("caisse|" + nom).material);
  const volant = me.getObjectByName('volant|salon'), caisse = me.getObjectByName('caisse|salon');
  const m = volant.material;
  const src = m.map;
  if (src.image.width !== 1024 || src.image.height !== 1024) return;
  const c = document.createElement('canvas');
  c.width = 4096; c.height = 3072;
  const g = c.getContext('2d');
  g.scale(3, 3);
  g.imageSmoothingQuality = 'high';
  g.drawImage(src.image, 0, 0);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = 'round';
  const blanc = '#e2e6eb', noir = '#16181b';
  function trait(x, y, X, Y, couleur, largeur) {
    g.strokeStyle = couleur; g.lineWidth = largeur;
    g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke();
  }
  function plaque(x, y, w, h, r, couleur) {
    g.fillStyle = couleur; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
  }
  function texte(s, x, y, taille) {
    g.fillStyle = blanc; g.font = '600 ' + taille + 'px Arial';
    // Les îlots de texture des commandes sont retournés verticalement.
    g.save(); g.translate(x, y); g.scale(1, -1); g.fillText(s, 0, 0); g.restore();
  }
  function metal(y, h) {
    const d = g.createLinearGradient(0, y, 0, y + h);
    for (const [k, v] of [[0,'#93979b'],[.2,'#45484b'],[.46,'#afb2b4'],[.8,'#525559'],[1,'#282a2d']]) d.addColorStop(k,v);
    return d;
  }
  // Fond satiné des commandes et cerclage du moyeu
  plaque(889,645,133,50,5,'#202226');
  for (const [r, couleur] of [[39,noir],[35,metal(509,70)],[33,'#101216'],[24,'#d7dce0'],[21,'#101216']]) {
    g.fillStyle=couleur; g.beginPath(); g.arc(570,544,r,0,Math.PI*2); g.fill();
  }
  g.save(); g.translate(570,544); g.scale(1,-1);
  g.beginPath(); g.arc(0,0,22,0,Math.PI*2); g.clip();
  for (const signe of [-1,1]) {
    trait(signe*10,-21,signe*1,-2,blanc,3.8);
    trait(signe*20,-11,signe*8,17,blanc,3.8);
    trait(signe*8,17,signe*.6,2,blanc,3.8);
  }
  g.restore();
  // Platines multifonctions
  for (const [x, haut, centre, bas] of [[921,'RES','OK','SET'],[980,'▲','OK','▼']]) {
    plaque(x-13,660,26,18,3,metal(660,18));
    plaque(x-11.5,661.5,23,15,2,noir);
    texte(centre,x,669.5,6);
    texte(haut,x,683.5,4.6); texte(bas,x,655,4.6);
    for (const s of [-1,1]) {
      trait(x+s*6.8,662,x+s*6.8,676,'#55595e',.6);
      texte(x===921 ? s<0?'−':'+' : s<0?'‹':'›',x+s*9,669,6);
    }
  }
  // Climatisation
  for (const [x,r] of [[758,18],[808,15],[859,18]]) {
    g.save(); g.translate(x,673); g.scale(1,1.18);
    function disque(a,couleur) {
      g.fillStyle=couleur; g.beginPath(); g.arc(0,0,a,0,2*Math.PI); g.fill();
    }
    disque(r,noir);
    for (let i=0;i<=28;i++) {
      const a = (135+i*270/28)*Math.PI/180;
      const couleur = x===758 ? i<13?'#4098eb':i>15?'#ee4836':blanc : blanc;
      const l = r-(i%4 ? 1.6 : 2.8);
      trait(l*Math.cos(a),l*Math.sin(a),(r-.6)*Math.cos(a),(r-.6)*Math.sin(a),couleur,.65);
    }
    disque(r-3.5,metal(-r,2*r)); disque(r-5,noir);
    disque(r-6,'#323438'); trait(0,r-5,0,r-9,blanc,1.35);
    g.restore();
  }
  for (const [x,s] of [[785,'A/C'],[832,'AUTO']]) {
    plaque(x-9,666,18,12,1.5,'#27292c'); texte(s,x,672,4.5);
  }
  // Aérateurs centraux et bouton de détresse
  for (const y of [703,766]) {
    plaque(849,y,159,55,5,'#0b0c0e');
    for (let i=0;i<3;i++) {
      const h=y+4+i*17;
      trait(852,h,1004,h,'#343638',4);
      trait(853,h-1,1003,h-1,'#909295',.9);
    }
    plaque(882,y+13,54,15,3,metal(y+13,15));
    plaque(885,y+16,48,9,2,'#3b3d40');
    trait(888,y+18,930,y+18,blanc,1);
  }
  // Lames côté conducteur, dans le trapèze de la bouche latérale.
  for (let i=0;i<4;i++) {
    const x=674-i*7, y=236+i*13;
    trait(x,y,763+i,y+5+i*2,'#242629',5);
    trait(x,y+1,763+i,y+6+i*2,'#a5a7aa',1);
  }
  trait(700,268,731,272,metal(267,6),5);
  trait(701,269,730,273,blanc,1);
  // Côté passager : ailettes, curseur et poignée de boîte à gants.
  g.save();
  g.clip(new Path2D('M792 329L861 327L884 337L889 362L804 368Z'));
  plaque(791,326,100,44,0,'#101114');
  for (let i=0;i<5;i++) {
    const y=332+8*i;
    trait(792,y,890,y-5,'#393b3e',3.3);
    trait(792,y+1,890,y-4,'#aaaeb2',.85);
  }
  g.translate(841,348); g.rotate(-.05);
  plaque(-12,-5,24,10,2,metal(-5,10));
  plaque(-10,-3,20,6,1,'#282a2d');
  trait(-8,1,8,1,blanc,.8);
  g.restore();
  plaque(486,482,27,15,2,'#101115');
  plaque(487,484,25,9,1,metal(484,9));
  trait(489,491,510,491,'#d7d9de',.65);

  // Fond mat derrière le combiné animé, sans reflet des anciens cadrans.
  plaque(671,457,217,90,12,'#0c0e11');
  plaque(946,841,72,35,5,'#1b1c20');

  // Patins de frein et d’accélérateur en caoutchouc strié.
  for (const [x,y,w,h] of [[49,328,72,54],[814,725,31,81]]) {
    g.save();
    g.beginPath(); g.roundRect(x,y,w,h,4); g.clip();
    plaque(x,y,w,h,4,'#191a1c');
    for (const sens of [-1,1]) {
      for (let j=-h;j<w+h;j+=10) {
        trait(x+j,y,x+j+sens*h,y+h,'#48494b',3);
        trait(x+j,y+1,x+j+sens*h,y+h+1,'#68696b',.8);
      }
    }
    g.restore();
  }

  // Sélecteur d’éclairage et molette de réglage de la portée.
  plaque(579,449,82,60,8,'#202125');
  for (const [r,c] of [[26,'#101114'],[19,'#35373a'],[17,noir]]) {
    g.fillStyle=c; g.beginPath(); g.arc(609,479,r,0,Math.PI*2); g.fill();
  }
  texte('0',609,501,5);
  for (const x of [588,630]) {
    g.strokeStyle=blanc; g.lineWidth=.85; g.beginPath();
    g.arc(x,480,2.4,-Math.PI/2,Math.PI/2); g.stroke();
    for (const j of [-2,0,2]) trait(x-1,480+j,x-4,480+j,blanc,.55);
  }
  plaque(603,463,12,32,4,metal(463,32));
  plaque(605,464,8,30,3,'#222428');
  trait(609,489,609,493,blanc,1.3);
  plaque(637,469,18,22,2,'#0c0d0f');
  for(let i=0;i<5;i++) trait(640,473+i*3,652,473+i*3,'#4a4b50',1.25);
  trait(642,479,650,479,blanc,1);
  // Entourage de l'écran, derrière le bouton de détresse.
  g.save();
  g.clip(new Path2D('M553 760L582 775L585 808L553 808Z'));
  plaque(553,760,32,49,0,'#202226');
  trait(578,780,581,805,'#66696e',.9);
  g.restore();
  plaque(556,778,13,12,2,noir);
  g.strokeStyle='#ff4940'; g.lineWidth=1.2;
  g.beginPath(); g.moveTo(562,788); g.lineTo(566,781); g.lineTo(558,781); g.closePath(); g.stroke();
  g.resetTransform();
  finitions(g, volant.geometry.attributes, caisse.geometry.attributes);
  const t = new THREE.CanvasTexture(c);
  t.flipY = src.flipY; t.colorSpace = src.colorSpace; t.anisotropy = 16;
  t.wrapS = src.wrapS; t.wrapT = src.wrapT;
  m.map = m.emissiveMap = t;
}

// Extension à droite de la planche : projection locale sur les pièces proches.
// Le grain reste attaché à la géométrie pendant le braquage.
function finitions(g, volant, caisse) {
  function degrade(y, h, couleurs) {
    const d = g.createLinearGradient(0,y,0,y+h);
    couleurs.forEach((v,i) => d.addColorStop(i/(couleurs.length-1),v));
    g.fillStyle=d; g.fillRect(3072,y,1024,h);
  }
  g.fillStyle='#242528'; g.fillRect(3072,0,1024,1024);
  const cuir=g.getImageData(3072,0,1024,1024);
  let seed=73;
  for (let i=0;i<cuir.data.length;i+=4) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const grain=((seed>>>27)-16)*.76;
    for (let j=i;j<i+3;j++) cuir.data[j]+=grain;
  }
  g.putImageData(cuir,3072,0);
  // Couture sur le bord intérieur de la jante et marquage du coussin.
  g.beginPath();
  // Interrompre les coutures au raccord avec les branches.
  for (const [debut,fin] of [[.33,1.31],[1.83,2.81],[3.6,5.83]]) {
    g.moveTo(3584+382*Math.cos(debut),512+382*Math.sin(debut));
    g.arc(3584,512,382,debut,fin);
  }
  g.setLineDash([9,6]); g.lineWidth=2.5; g.strokeStyle='#69696a'; g.stroke(); g.setLineDash([]);
  g.fillStyle='#101114'; g.font='600 15px Arial'; g.fillText('A I R B A G',3584,637);
  degrade(1024,512,['#202329','#363a40','#15171b','#41454a','#92969b','#282a2d']);
  g.fillStyle='#ebebeb'; g.font='italic 600 38px Arial'; g.fillText('DSG',3584,1280);
  degrade(1536,512,['#24262a','#52555a','#33363b','#282b30','#676a70','#202328']);
  // Jonc en aluminium du sélecteur
  g.strokeStyle='#898d90'; g.lineWidth=5;
  g.beginPath(); g.roundRect(3372,1667,425,252,31); g.stroke();
  // La peinture jaune suit les deux moulures, sans toucher les ouïes noires.
  degrade(2048,1024,['#644209','#b28b26','#deb94c','#cfa73a','#a57e21','#644209']);
  // Les deux extrémités des commodos occupent les marges libres du pommeau.
  for (const [cx,label] of [[3240,'◀   ▶'],[3925,'INT']]) {
    const fond=g.createLinearGradient(0,1200,0,1360);
    for (const [k,c] of [[0,'#44474a'],[.35,'#27292c'],[1,'#0e1013']]) fond.addColorStop(k,c);
    g.fillStyle=fond; g.fillRect(cx-150,1150,300,260);
    g.fillStyle='#dedfe2'; g.font='600 25px Arial'; g.fillText(label,cx,1280);
    for (const s of [-1,1]) {
      g.fillStyle='#101114'; g.fillRect(cx+s*86,1150,6,260);
      g.fillStyle='#5e6063'; g.fillRect(cx+s*86+6,1150,2,260);
    }
    if(cx===3925) {
      g.strokeStyle='#dedfe2'; g.lineWidth=3;
      g.stroke(new Path2D('M3855 1270Q3871 1260 3887 1270L3881 1287H3861Z M3871 1287L3880 1274'));
    }
  }
  // Grain mat sur la coiffe, la visière et les panneaux inférieurs.
  const grain=document.createElement('canvas');
  grain.width=grain.height=128;
  const ctx=grain.getContext('2d'), pixels=ctx.createImageData(128,128);
  for (let i=0;i<pixels.data.length;i+=4) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const v=112+(seed>>>27);
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v; pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  g.save(); g.globalCompositeOperation='overlay'; g.fillStyle=g.createPattern(grain,'repeat');
  for(const [x,y,w,h] of [[8,902,313,121],[765,945,95,33],[477,425,97,81],[8,752,360,60]]) {
    g.fillRect(3*x,3*y,3*w,3*h);
  }
  g.restore();
  for (const {position,uv} of [volant,caisse]) {
    const roue = uv===volant.uv;
    for (let i=0;i<uv.count;i++) {
      const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
      const u=uv.getX(i)*1024, v=uv.getY(i)*1024;
      let a=u*3, b=v*3;
      if (roue) {
        if ((u>650 && v>930 && u<945) || (u>975 && v>975)) {
          a=3584-x*2450; b=512-(y*.9188+z*.3948)*2450;
        }
      } else if (y>.86 && y<.92 && z>.409 && z<.47 &&
        ((x>.14 && x<.212 && u>640 && !(u>890 && v>960)) || (x>.46 && x<.535 && u>850))) {
        const gauche=x>.4;
        a=(gauche ? 3240 : 3925)-3500*(x-(gauche ? .497 : .178));
        b=1280-3500*(y-(gauche ? .891 : .888));
      } else if (y>.82 && y<1 && z>.46 && z<.64 && (
        (u>537 && u<940 && v>806 && v<900 && x<.242 && (v>810 || y<.94)) ||
        (u>643 && u<880 && v>912 && v<1021 && z>.50 && (v>976 || u<760))
      )) {
        // Les deux îlots jaunes ont des orientations différentes sur la planche.
        a=3584-x*700; b=2560-(y-.91)*5400;
      } else if (Math.abs(x)<.03 && y>.62 && y<.71 && z>.31 && z<.38) {
        if (u>964 && v>924) {
          a=3584+(u-980)*12; b=1280-(v-953)*8;
        } else if (u<180) {
          a=3584-x*3000; b=512-(y-.66)*3000;
        }
      } else if (u>477 && u<555 && v>566 && v<687 && y<.75 && z>.22 && z<.51) {
        a=3584+(u-518)*10; b=1792-(v-600)*4;
      }
      uv.setXY(i,a/4096,b/3072);
    }
    uv.needsUpdate=true;
  }
}

// Les trois planches de sellerie ont leurs propres coordonnées en 512 × 512.
function sellerie(m) {
  const src = m.map;
  if (src?.image.width !== 512 || src.image.height !== 512) return;
  const siege = m.name === 'siege', k = siege ? 4 : 3;
  const c = document.createElement('canvas');
  c.width = c.height = 512*k;
  const g = c.getContext('2d');
  g.scale(k,k);
  g.imageSmoothingQuality = 'high';
  g.drawImage(src.image,0,0);
  function couture(d) {
    const p = new Path2D(d);
    g.strokeStyle = '#111216'; g.lineWidth = .85; g.stroke(p);
    g.setLineDash([1.25,.78]); g.strokeStyle = '#aaa699'; g.lineWidth = .45;
    g.stroke(p); g.setLineDash([]);
  }
  if (siege) {
    // Inserts des assises et des dossiers. Les bords conservent leurs ombres.
    for (const [x,y,w,h] of [[52,232,55,66],[51,325,51,75],[307,229,50,73],[306,328,53,76],
      [116,143,54,64],[244,144,54,64],[116,260,46,63],[235,260,46,63]]) {
      const fond = g.createLinearGradient(x-w/2,0,x+w/2,0);
      for (const [a,b] of [[0,'#26272a'],[.15,'#343639'],[.5,'#414346'],[.85,'#343639'],[1,'#26272a']]) fond.addColorStop(a,b);
      g.fillStyle = fond; g.fillRect(x-w/2,y,w,h);
      for (const s of [-1,1]) {
        const bord = x+s*(w/2-2);
        couture('M'+bord+' '+y+'v'+h);
      }
      for (let j=y+3;j<y+h-2;j+=3.5) {
        g.fillStyle='#202226'; g.fillRect(x-6,j,12,1.3);
        g.fillStyle='#606166'; g.fillRect(x-6,j+1.3,12,.45);
      }
    }
    for (const [x,y] of [[50,418],[306,419],[432,142],[432,201]]) {
      g.fillStyle='#1b1c20'; g.fillRect(x-9,y-7,18,14);
      for (const i of [-1,0,1]) {
        g.fillStyle=i===-1?'#e7bb46':'#a2a3a5';
        g.fillRect(x-5.5,y+4*i-.7,11,1.4);
      }
    }
  } else {
    const av = m.name === 'porte';
    // Lève-vitres : quatre touches conducteur, une sur les autres portes.
    const touches = av ? [[452,27],[469,27],[452,58],[469,58],[492,149]] : [[472,92]];
    for (const [x,y] of touches) {
      g.save(); g.translate(x,y);
      if (x===492) g.rotate(-Math.PI/2);
      if (x>470) g.scale(1.7,1.7);
      g.fillStyle='#111216'; g.beginPath(); g.roundRect(-8,-7,16,15,2); g.fill();
      g.fillStyle='#323338'; g.fillRect(-6.8,-6,13.6,11);
      g.strokeStyle='#e2e4e6'; g.lineWidth=.85;
      g.stroke(new Path2D('M-3.5 2L-2 -2H3.5V2Z'));
      g.fillStyle='#8c9095'; g.fillRect(-6,5,12,1);
      g.restore();
    }
    if (av) {
      for (const [r,color] of [[15,'#15171a'],[11,'#898b8e'],[9,'#292b2e']]) {
        g.fillStyle=color; g.beginPath(); g.arc(461,95,r,0,Math.PI*2); g.fill();
      }
      g.fillStyle='#eee'; g.fillRect(460,99,2,5);
    }
    // Grille perforée, sous le vide-poche.
    g.save();
    g.clip(new Path2D(av ? 'M250 244L393 230L505 238L509 284L450 291L388 249L251 255Z'
      : 'M61 41L199 13L415 22L421 105L295 114L204 55L61 68Z'));
    g.fillStyle='#303135'; g.fillRect(0,0,512,512);
    g.fillStyle='#090a0d'; g.beginPath();
    for (let j=0;j<42;j++) for (let i=0;i<130;i++) {
      const x=(av?250:60)+i*3+(j%2)*1.5, y=(av?229:12)+j*2.6;
      g.moveTo(x+1,y); g.arc(x,y,1,0,Math.PI*2);
    }
    g.fill(); g.restore();
    // Panneau rembourré et poignée intérieure.
    couture(av ? 'M135 462L190 401L425 399' : 'M87 218L111 132Q115 109 141 108L245 104');
    const y=av?255:402;
    const alu=g.createLinearGradient(0,y,0,y+43);
    for(const [a,b] of [[0,'#24262b'],[.23,'#747980'],[.35,'#e1e3e5'],[.45,'#82878d'],[1,'#292a30']]) alu.addColorStop(a,b);
    g.fillStyle=alu;
    g.fill(new Path2D(av?'M20 269L36 258L130 262L139 278L69 280L47 295Z':'M202 417L340 402L342 437L308 438L287 411L233 416L222 428Z'));
  }
  // Motif répétable à la résolution finale, sans bruit animé.
  const tile=document.createElement('canvas');
  tile.width=tile.height=128;
  const ctx=tile.getContext('2d'), pixels=ctx.createImageData(128,128);
  let seed=117;
  for(let i=0;i<128*128;i++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const fil=siege ? ((i+(i>>7))%4<2 ? 18 : -18) : 0;
    const v=128+fil+(seed>>>26)-32;
    pixels.data.set([v,v,v,255],4*i);
  }
  ctx.putImageData(pixels,0,0);
  g.resetTransform(); g.globalCompositeOperation='overlay';
  g.globalAlpha = siege ? .68 : .5;
  g.fillStyle=g.createPattern(tile,'repeat'); g.fillRect(0,0,c.width,c.height);
  const t=new THREE.CanvasTexture(c);
  t.colorSpace=src.colorSpace; t.flipY=src.flipY; t.anisotropy=src.anisotropy;
  t.wrapS=src.wrapS; t.wrapT=src.wrapT;
  m.map=t;
}
