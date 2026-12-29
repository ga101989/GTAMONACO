/* Parking du Casino. Repère local en mètres, +z sous les Boulingrins,
   +x à gauche en entrant. Distribution intérieure reconstituée pour le jeu. */
import * as T from 'three';

const angle = Math.atan2(-.834,-.552), s = Math.sin(angle), c = Math.cos(angle);
export const acces = { x:125, z:-193 };
const local = (x,z) => [(x-125)*c-(z+193)*s,(x-125)*s+(z+193)*c];
const H=3.35, base=39.4, pente=(43.06-base)/30;
const couleurs=['#11669c','#b64236','#168271','#985427'];
const niveaux=couleurs.map((couleur,i)=>({
  lettre:'ABCD'[i], couleur, y:base-i*H, obstacles:[], autos:[],
  voie:{ t:1, v:20, parking:true, n:'Parking du Casino · '+'ABCD'[i] }
}));
const borne=(x,a,b)=>Math.max(a,Math.min(x,b));
const entree=z=>base+pente*borne(34-z,0,30);
const descente=z=>H*borne((z-60)/38,0,1);
export function dansPorche(X,Z) {
  if(X<101 || X>126 || Z< -211 || Z> -185) return false;
  const [x,z]=local(X,Z);
  return Math.abs(x)<5.7 && z>2 && z<19;
}
// La chaussée est oblique : son bord droit atteint z = 5,9 m devant le porche.
const debutMurDroit=7.25;
const biais=.39;
const bordRue=x=>4-biais*Math.min(0,x);
const seuil=(x,z)=>z<11 ? 43.06-(43.06-entree(11))*borne((z-bordRue(x))/(11-bordRue(x)),0,1) : entree(z);
const bras=[];
let groupe;

// Découpe de la bouche dans le terrain et le trottoir, limitée aux premiers mètres.
export const ouverture = `
  if (vW.x>101. && vW.x<126. && vW.z< -189. && vW.z> -211.) {
    vec2 pPark=vW.xz-vec2(125.,-193.);
    float dPark=dot(pPark,vec2(${s},${c}));
    float uPark=dot(pPark,vec2(${c},${-s}));
    if (abs(uPark)<4.96 && dPark>4.-${biais}*min(0.,uPark) && dPark<21. &&
        vW.y>42.-.13*dPark && vW.y<46.9-.122*dPark) discard;
  }
`;

// Chercher le tablier par l'altitude, jamais par la seule position sur le plan.
export function solParking(X,Z,y) {
  if(y>44.2 || y<27 || X>131 || X< -6 || Z> -182 || Z< -296) return null;
  const [x,z]=local(X,Z);
  if(z<bordRue(x) || z>134 || x< -18 || x>27) return null;
  let i=0, h;
  if(z<34) {
    if(Math.abs(x)>5) return null;
    h=seuil(x,z);
  } else {
    const rampe=x>18 ? descente(z) : 0;
    i=Math.round((base-y-rampe)/H);
    if(i<0 || i>=4 || x>18 && i===3 && z>49) return null;
    h=niveaux[i].y-rampe;
    if(rampe>H/2) i++;
  }
  if(Math.abs(y-h)>1.38) return null;
  return {y:h,e:niveaux[i].voie,d:0,h:5,tr:0,tx:s,tz:c,x,z,i};
}

function touche(x,z,r,rect) {
  return Math.abs(x-rect[0])<rect[2]+r && Math.abs(z-rect[1])<rect[3]+r;
}
export function obstacle(X,Z,y,r=.24) {
  const g=solParking(X,Z,y);
  if(!g) return false;
  const {x,z,i}=g;
  if(z<34 && Math.abs(x)<.42+r && z>13-r && z<23+r) return true;
  if(z<34+r && (i || x>5-r || (x<r-5 && z>debutMurDroit-r))) return true;
  if(z>134-r || x< -18+r || x>27-r) return true;
  if(Math.abs(x-18)<r+.15 && z>49-r && z<119+r) return true;
  if(x>18 && (i===3 && z<60 && z>49-r || i===0 && z>119-r)) return true;
  if(z<34 && bras.some(b=>Math.abs(z-20)<r+.12 && b.signe*x>0 && b.angle<1.28)) return true;
  return niveaux[i].obstacles.some(rect=>touche(x,z,r,rect));
}

export function heurte(X,Z,h,y,avant) {
  const g=solParking(X,Z,y);
  if(!g && !avant?.parking) return false;
  const [x,z]=local(X,Z);
  if(!g && z>=bordRue(x) && !(x< -5 && z<debutMurDroit)) return true;
  const a=Math.sin(h), b=Math.cos(h);
  for(const d of [-1.72,-.86,0,.86,1.72]) {
    const px=X+a*d,pz=Z+b*d;
    if(obstacle(px,pz,y,.92)) return true;
    if(!solParking(px,pz,y) && g && z>7) {
      const [u,dz]=local(px,pz);
      if(u>=-5 || dz>=debutMurDroit-.92) return true;
    }
  }
  return false;
}

// Caméra de poursuite : reculer jusqu'au premier pilier ou mur.
export function camera(p,cam) {
  if(!p.e?.parking) return;
  const a=cam.x-p.x,b=cam.z-p.z, n=Math.ceil(Math.hypot(a,b)/.28);
  for(let i=1;i<=n;i++) {
    const x=p.x+a*i/n,z=p.z+b*i/n;
    if(obstacle(x,z,p.y,.18) || !solParking(x,z,p.y) && local(x,z)[1]>5) {
      cam.x=p.x+a*(i-1)/n; cam.z=p.z+b*(i-1)/n; break;
    }
  }
  const h=solParking(cam.x,cam.z,p.y)?.y ?? p.y;
  cam.y=borne(cam.y,h+1.05,h+2.42);
}

export function anime(dt,p,cam) {
  if(!groupe) return;
  const [x,z]=local(cam.x,cam.z);
  groupe.visible=Math.abs(x)<220 && Math.abs(z-60)<260;
  if(!groupe.visible) return;
  for(const n of niveaux) n.groupe.visible=cam.y>n.y-3.6 && (n===niveaux[0] || cam.y<n.y+7);
  for(const b of bras) {
    const [u,d]=local(p.x,p.z);
    const ouvrir=u*b.signe>0 && Math.abs(u)<6 && d>8 && d<29 && Math.abs(p.y-entree(d))<1.6;
    b.angle=borne(b.angle+(ouvrir?3.5:-1.6)*dt,0,1.5);
    b.pivot.rotation.z=b.signe*b.angle;
  }
}

// Boîtes regroupées par étage. Les tubes et le béton utilisent un éclairage
// local indépendant de l'heure, sans une source dynamique par luminaire.
function atelier(parent) {
  const lots=[], objet=new T.Object3D();
  function bloc(x,y,z,w,h,d,couleur,rx=0,ry=0) {
    objet.position.set(x,y,z); objet.scale.set(w,h,d); objet.rotation.set(rx,ry,0);
    objet.updateMatrix(); lots.push([objet.matrix.clone(),new T.Color(couleur)]);
  }
  function dalle(x,z1,z2,w,h,f,couleur) {
    const dy=f(z1)-f(z2), dz=z2-z1;
    bloc(x,(f(z1)+f(z2))/2,(z1+z2)/2,w,h,Math.hypot(dy,dz),couleur,Math.atan2(dy,dz));
  }
  function fini() {
    const mat=new T.MeshBasicMaterial();
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 posP; varying vec3 normP;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        posP=(instanceMatrix*vec4(position,1.)).xyz; normP=normalize(mat3(instanceMatrix)*normal);`);
      shader.fragmentShader='varying vec3 posP; varying vec3 normP;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec3 p=posP;
        float l=0.76+0.12*cos((p.z-40.)*.7757)+.09*cos((abs(p.x)-9.)*.72);
        float grain=fract(sin(dot(floor(p*34.),vec3(19.73,37.57,78.13)))*4215.);
        float ao=smoothstep(.0,.65,p.y);
        if(max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))<.94)
          diffuseColor.rgb*= (l+.055*(grain-.5))*(.84+.16*abs(normP.y)+.14*normP.x)*mix(.63,1.,max(ao,abs(normP.y)));
      `);
    };
    const m=new T.InstancedMesh(new T.BoxGeometry(),mat,lots.length);
    lots.forEach(([a,b],i)=>{m.setMatrixAt(i,a);m.setColorAt(i,b);});
    parent.add(m);
  }
  return {bloc,dalle,fini};
}

const blanc='#ecebe2', beton='#bab9b4', anthracite='#353c40', jaune='#ffbe30', bleu='#064477';
const panneaux=new Map();
function panneau(parent,x,y,z,w,h,texte,fond=bleu,angle=Math.PI,ink='#fff') {
  const key=[texte,fond,ink,w,h].join('|');
  if(!panneaux.has(key)) {
    const cv=document.createElement('canvas');
    cv.width=Math.min(1536,Math.round(128*w/h)); cv.height=128;
    const g=cv.getContext('2d'), n=cv.width;
    g.fillStyle=fond; g.fillRect(0,0,n,128); g.fillStyle=ink;
    g.textBaseline='middle'; g.textAlign='center'; g.font='bold 82px Arial';
    g.fillText(texte,n/2,67,n*.93);
    const map=new T.CanvasTexture(cv); map.colorSpace=T.SRGBColorSpace; map.anisotropy=8;
    panneaux.set(key,new T.MeshBasicMaterial({map}));
  }
  const m=new T.Mesh(new T.PlaneGeometry(w,h),panneaux.get(key));
  m.rotation.y=angle; m.position.set(x,y,z); parent.add(m);
}

// Grouper les panneaux identiques (en particulier les lettres sur les piliers).
function regroupe(parent) {
  const lots=new Map();
  for(const p of parent.children) if(p.isMesh && p.geometry.type==='PlaneGeometry') {
    if(!lots.has(p.material)) lots.set(p.material,[]);
    lots.get(p.material).push(p);
  }
  for(const [mat,liste] of lots) {
    if(liste.length<2) continue;
    const groupe=new T.InstancedMesh(liste[0].geometry,mat,liste.length);
    liste.forEach((p,i)=>{ p.updateMatrix(); groupe.setMatrixAt(i,p.matrix); parent.remove(p); });
    parent.add(groupe);
  }
}

function limitation(x,y,texte) {
  const cv=document.createElement('canvas'); cv.width=cv.height=192;
  const g=cv.getContext('2d');
  for(const [r,teinte] of [[96,'#fff'],[92,'#c81a1d'],[75,'#fff']]) {
    g.fillStyle=teinte; g.beginPath(); g.arc(96,96,r,0,Math.PI*2); g.fill();
  }
  g.fillStyle='#111'; g.font='bold 88px Arial'; g.textAlign='center'; g.textBaseline='middle';
  g.fillText(texte,96,99,132);
  const map=new T.CanvasTexture(cv); map.colorSpace=T.SRGBColorSpace;
  const m=new T.Mesh(new T.CircleGeometry(.33,40),new T.MeshBasicMaterial({map}));
  m.position.set(x,y,8.5); m.rotation.y=Math.PI; groupe.add(m);
}

function porche() {
  const {bloc,dalle,fini}=atelier(groupe);
  const ivoire='#e3d3b6';
  // Raccord oblique avec la rue, plat au seuil puis en pente jusqu'au tunnel.
  const raccord=new T.BufferGeometry(), sommets=[], indices=[];
  for(let j=0;j<=10;j++) {
    const x=j-5, i=2*j;
    sommets.push(x,43.06,bordRue(x)-.06, x,entree(11),11);
    if(j) indices.push(i-2,i-1,i, i,i-1,i+1);
  }
  raccord.setAttribute('position',new T.Float32BufferAttribute(sommets,3));
  raccord.setIndex(indices);
  groupe.add(new T.Mesh(raccord,new T.MeshBasicMaterial({color:'#737270'})));
  dalle(0,11,34,10,.18,d=>entree(d)-.09,'#858481');
  dalle(0,9,34,10.6,.24,d=>entree(d)+3.19,beton);
  for(const k of [-1,1]) {
    const debut=k<0 ? debutMurDroit : 5;
    dalle(k*5.13,debut,34,.4,4.2,d=>entree(d)+1.4,ivoire);
    dalle(k*4.77,debut,11,.45,.24,d=>seuil(k*4.77,d),blanc);
    dalle(k*4.77,11,34,.45,.24,entree,blanc);
    dalle(k*4.91,9,34,.06,.24,d=>entree(d)+.86,bleu);
    for(let d=11;d<34;d+=4) bloc(k*2.7,entree(d)+2.97,d,1.9,.07,.22,'#ffffff');
    // Îlot et bornes de lecture.
    bloc(k*.34,entree(18)+.64,18,.3,1.26,.48,anthracite);
    bloc(k*.34,entree(18)+1.05,18,.32,.49,.5,jaune);
    bloc(k*.51,entree(18)+1.12,18,.03,.19,.29,'#80e2fb');
    bloc(k*.31,entree(20)+.53,20,.36,1.05,.45,'#eb5238');
    bloc(k*.31,entree(20)+1.11,20,.17,.1,.18,'#63ff99');
    for(let j=0;j<5;j++) bloc(k*4.86,entree(14+3*j)+.53,14+3*j,.14,.56,.11,jaune);
    const pivot=new T.Group();
    pivot.position.set(k*.4,entree(20)+.95,20);
    for(let j=0;j<12;j++) {
      const m=new T.Mesh(new T.BoxGeometry(.345,.11,.08),new T.MeshBasicMaterial({color:j%2?'#ee332b':blanc}));
      m.position.x=k*(j+.5)*.345; pivot.add(m);
    }
    groupe.add(pivot); bras.push({pivot,signe:k,angle:0});
  }
  dalle(0,13,23,.85,.25,entree,blanc);
  for(let d=5;d<34;d+=2) bloc(0,entree(d)+.012,d,.11,.02,1.15,blanc,Math.atan(pente));
  const y=entree(9);
  bloc(0,y+3.74,9,10.72,1.56,.72,ivoire);
  bloc(0,y+4.62,9,10.8,.22,.93,blanc);
  for(let i=-5;i<=5;i++) bloc(i,y+5,9,.045,.8,.045,anthracite);
  bloc(0,y+5.4,9,10.6,.06,.07,anthracite);
  bloc(0,y+3.42,12,10.6,.2,6,ivoire);
  for(const k of [-1,1]) {
    bloc(k*5.25,y+1.79,8.65,.7,5.3,1.1,ivoire);
    for(let j=0;j<8;j++) bloc(k*5.25,y+.3+j*.52,8.09,.7,.021,.022,'#a69172');
  }
  bloc(0,y+4.95,9.52,10.6,.55,.72,'#3b6238');
  panneau(groupe,0,y+4.02,8.62,9.95,.82,'P    du Casino');
  panneau(groupe,0,y+3.32,8.62,9.95,.52,'Bienvenue   ·   Welcome   ·   Benvenuti',ivoire,Math.PI,'#263643');
  panneau(groupe,-2.52,y+2.78,8.63,3.96,.5,'↓    ENTRÉE','#183535',Math.PI,'#79ffad');
  limitation(-.36,y+2.72,'2,00 m');
  limitation(.36,y+2.72,'20');
  panneau(groupe,2.52,y+2.78,8.63,3.96,.5,'⊖    SORTIE','#952b2f');
  panneau(groupe,2.5,y+2.76,9.42,3.9,.48,'↑   PLACE DU CASINO',bleu,0);
  fini();
}

function etage(n,i) {
  const p=n.groupe=new T.Group(); p.position.y=n.y; groupe.add(p);
  const {bloc,dalle,fini}=atelier(p), couleur=n.couleur;
  const mur=(x,z,w,d)=>{
    bloc(x,1.6,z,w,3.2,d,blanc);
    bloc(x,.38,z,w+.02,.76,d+.02,anthracite);
    bloc(x,1,z,w+.025,.35,d+.025,couleur);
  };
  bloc(0,-.1,84,36,.2,100,'#85888a');
  bloc(0,3.19,84,36,.21,100,beton);
  mur(-18,84,.25,100); mur(4.5,134,45,.24); mur(27,84,.24,100);
  if(!i) {mur(-11.5,34,13,.25);mur(16,34,22,.25);}
  else mur(4.5,34,45,.25);
  mur(18,84,.25,70);
  if(!i) { mur(22.5,119,9,.25); mur(18,126.5,.25,15); }
  if(i===3) { mur(22.5,49,9,.25); mur(18,41.5,.25,15); }
  for(const [a,b] of [[34,60],[98,134]]) bloc(22.5,-.1,(a+b)/2,9,.2,b-a,'#85888a');
  if(i<3) {
    dalle(22.5,60,98,9,.2,z=>-descente(z)-.1,'#85888a');
    for(let z=60;z<98;z+=3) bloc(22.5,.012-descente(z+1),z+1,.13,.025,1.65,blanc,Math.atan(H/38));
    for(let z=63;z<98;z+=6) bloc(22.5,2.92-descente(z),z,3.3,.06,.21,'#ffffff');
  }
  if(!i) bloc(22.5,3.2,84,9,.22,100,beton);
  for (const z of [40,46,53,105,112,121,128]) {
    bloc(22.5,2.88,z,3.5,.08,.23,'#ffffff');
  }
  // Allées de circulation et trames de 3 places.
  for(const x of [-9,9]) {
    for(let k=0;k<12;k++) {
      const z=40+8.1*k;
      bloc(x,2.98,z,7.8,.16,.28,anthracite);
      bloc(x,2.87,z,4.7,.08,.23,'#ffffff');
    }
    for(const dx of [-2.7,2.7]) bloc(x+dx,2.91,84,.095,.1,99,dx>0?'#ab4134':anthracite);
    for(let z=54;z<120;z+=19) {
      const sens=x<0?1:-1;
      bloc(x,.012,z,.22,.018,2.6,blanc);
      for(const k of [-1,1]) bloc(x+.38*k,.013,z+.87*sens,.22,.018,1.24,blanc,0,-k*sens*.7);
    }
    for(const z of [47,91,121]) {
      panneau(p,x,2.52,z,5.6,.57,n.lettre+'    ↑   STATIONNEMENT',couleur);
      panneau(p,x,2.52,z+.02,5.6,.57,i?'SORTIE AU FOND   •   '+n.lettre:'↑   SORTIE   •   CASINO','#176846',0);
    }
  }
  for(const x of [-15.25,-2.75,2.75,15.25]) {
    for(let j=0;j<=26;j++) {
      const z=49+j*2.7;
      bloc(x,.009,z,5.1,.015,.085,blanc);
      if(j%3===0 && (Math.abs(x)>10 || x>0)) {
        const a=Math.abs(x)>10?Math.sign(x)*13.35:0;
        mur(a,z,.55,.55); n.obstacles.push([a,z,.275,.275]);
        for(const k of [-1,1]) {
          bloc(a,1.72,z+k*.29,.56,.92,.035,couleur);
          panneau(p,a,1.73,z+k*.315,.54,.56,n.lettre,couleur,k<0?Math.PI:0);
        }
      }
      if(j===26) continue;
      const d=z+1.35;
      if(x===-2.75 && (!j || i===1 && j===1)) continue;
      const id=n.autos.length;
      const charge=x===-15.25 && j<3;
      if(charge) {
        bloc(x,.019,d,5,.02,2.55,'#248062');
        panneau(p,-17.84,1.64,d,1.7,.58,'⚡  RECHARGE','#166849',Math.PI/2);
        bloc(-17.7,.94,d,.24,1.17,.54,blanc);
      }
      const occupe=!charge && (j*17+Math.round(x*4)+i*31+100)%7<2;
      const voyant=x-Math.sign(x)* (Math.abs(x)>10?2.45:-2.45);
      bloc(voyant,2.89,d,.15,.25,.13,anthracite);
      bloc(voyant,2.74,d,.19,.085,.16,occupe?'#ff3429':'#31ff87');
      if(occupe) {
        n.autos.push({x,z:d,h:x===-15.25 || x===2.75?Math.PI/2:-Math.PI/2,m:id});
        n.obstacles.push([x,d,2.35,.96]);
        bloc(x,.027,d,4.6,.016,1.95,'#323638');
      }
    }
  }
  // Cheminement piéton devant le sas et balisage de la file de sortie.
  for(let x=-12;x< -5;x+=.86) bloc(x,.018,46,.42,.014,1.9,blanc);
  for(const x of [-9,9]) {
    for(let k=0;k<6;k++) {
      const z=53+k*12;
      bloc(x,2.92,z,.62,.22,1.33,'#787d81');
      for(let j=0;j<7;j++) bloc(x,2.80,z-.51+j*.17,.53,.025,.07,anthracite);
    }
    for(const z of [56,107]) {
      const a=Math.sign(x)*17.72;
      bloc(a,1.18,z,.34,1.35,.86,'#c12a23');
      bloc(a*.99,1.31,z,.08,.54,.56,'#551c21');
      bloc(a*.99,1.73,z,.09,.08,.59,blanc);
    }
  }
  const longueur=i===1?5.4:2.7;
  mur(-2.75,49+longueur/2,5.5,longueur);
  n.obstacles.push([-2.75,49+longueur/2,2.75,longueur/2]);
  bloc(-2.8,1.15,48.84,2.15,2.3,.1,'#747f85');
  bloc(-2.8,1.15,48.77,.035,2.3,.03,anthracite);
  bloc(-1.36,1.17,48.81,.18,.38,.1,anthracite);
  bloc(-1.36,1.2,48.75,.09,.08,.03,'#8de597');
  bloc(-4.65,.83,48.73,.67,1.66,.3,bleu);
  bloc(-4.65,1.26,48.55,.47,.29,.08,'#a4d5e0');
  bloc(-4.65,.85,48.55,.38,.08,.08,anthracite);
  panneau(p,-4.65,1.9,48.77,1.2,.27,'CAISSE');
  if(i===1) {
    bloc(-5.55,1.63,51.7,.11,1.38,4,'#405965');
    bloc(-5.65,1.01,51.7,.33,.13,4.2,blanc);
    for(const z of [50,51.7,53.4]) bloc(-5.63,1.66,z,.06,1.28,.055,anthracite);
  }
  panneau(p,-2.75,2.61,48.77,5.22,.47,i===1?'B   AGENCE COMMERCIALE':'ASCENSEURS   •   CASINO',couleur);
  if(i<3) panneau(p,22.5,2.49,51,7.4,.62,'↓   NIVEAU '+niveaux[i+1].lettre, niveaux[i+1].couleur);
  if(i) panneau(p,22.5,2.49,117,7.4,.62,'↑   SORTIE   •   '+niveaux[i-1].lettre,'#176846',0);
  panneau(p,0,1.92,133.84,9,.85,i?'SORTIE   •   RAMPE    ←':'→    SORTIE   •   CASINO','#176846');
  panneau(p,0,2.57,38,7.5,.61,i?'RAMPE SORTIE AU FOND':'↑   SORTIE   •   MONTE-CARLO','#176846',0);
  if(i<3) panneau(p,12,2.52,46,6,.58,'←   NIVEAU '+niveaux[i+1].lettre,niveaux[i+1].couleur);
  panneau(p,0,2.56,38-.02,7.5,.61,'←  '+n.lettre+'   STATIONNEMENT    →',couleur);
  fini(); regroupe(p);
}

export function installe(scene,trafic) {
  groupe=new T.Group(); groupe.name='Parking du Casino';
  groupe.rotation.y=angle; groupe.position.set(125,0,-193);
  scene.add(groupe); porche();
  const palette=['#e9ebea','#4a5661','#76151a','#242427','#c4bcb4','#1d314a','#adb3b5'];
  niveaux.forEach((n,i)=>{
    etage(n,i);
    for(const a of n.autos) {
      trafic.gares.push({
        x:125+c*a.x+s*a.z, z:-193-s*a.x+c*a.z, y:n.y, h:angle+a.h,
        p:0, m:a.m%trafic.G.length, r:a.m, f:0, sig:3, br:0, parking:true,
        couleur:new T.Color(palette[(i+3*a.m)%palette.length])
      });
    }
  });
}
