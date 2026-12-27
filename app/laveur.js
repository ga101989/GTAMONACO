/* Lavage automatique : quand la voiture s'arrête au fond d'une baie de lavage.js, le chariot part tout seul.
   Portique : mousse, brosses, rinçage, séchage. Baies haute pression : mousse, pause, deux rinçages. Repartir interrompt le cycle.
   Les gouttes sont calculées par la carte graphique ; la mousse est une seconde peau posée sur la carrosserie, bornée le long de la voiture. */
import * as THREE from 'three';
import { U, patch, std } from './world.js';
import { mobiles, postes, occupe } from './lavage.js';
import * as son from './son.js';
const borne = (v, a, b) => Math.max(a, Math.min(b, v)), vers = (v, but, pas) => v + borne(but - v, -pas, pas), doux = t => t * t * (3 - 2 * t);
/* de, a : F = devant (côté rue), B = au fond, R = repos ; m : 1 mousse, 2 eau, 3 air ; b : brosses */
const CYCLE = {
  auto: [{ de: 'R', a: 'F', t: 2.4, n: 'le portique avance' }, { de: 'F', a: 'B', t: 5.5, m: 1, n: 'mousse' }, { de: 'B', a: 'F', t: 6, m: 2, b: 1, d: .3, n: 'brossage' }, { de: 'F', a: 'B', t: 6, m: 2, b: 1, d: .3, n: 'brossage' }, { de: 'B', a: 'F', t: 5.5, m: 2, d: 1, r: 1, n: 'rinçage' }, { de: 'F', a: 'B', t: 5.5, m: 3, s: 1, n: 'séchage' }],
  hp: [{ de: 'R', a: 'F', t: 1.8, n: 'l’arceau avance' }, { de: 'F', a: 'B', t: 5, m: 1, n: 'mousse' }, { de: 'B', a: 'B', t: 2, n: 'la mousse agit' }, { de: 'B', a: 'F', t: 5, m: 2, d: 1, r: 1, n: 'rinçage haute pression' }, { de: 'F', a: 'B', t: 4, m: 2, d: .8, n: 'eau osmosée' }]
};
/* mou, eau : intervalles le long de la voiture (avant positif) couverts de mousse, de gouttes ; ep : épaisseur de mousse ; go : quantité de gouttes */
export const E = { poste: null, phase: -1, t: 0, g: 0, arme: true, attente: 0, dit: null, ep: 0, go: 0 }; const mou = [9, 9], eau = [9, 9];
/* ---------- mousse et gouttes sur la carrosserie ---------- */
const peau = { uMou: { value: new THREE.Vector4(9, 9, 9, 9) }, uEp: { value: 0 }, uGo: { value: 0 } }, coque = new THREE.Group(); coque.visible = false; coque.matrixAutoUpdate = false; let vetu = null, haut = null;
const matPeau = () => patch(std({ roughness: .5, transparent: true, side: THREE.DoubleSide }), {
  vhead: 'varying vec3 vP,vQ;uniform vec4 uMou;uniform float uEp;', vbody: 'vP=position;vQ=normal;{float k=smoothstep(uMou.x-.1,uMou.x+.25,position.z)*smoothstep(uMou.y+.1,uMou.y-.25,position.z)*uEp;vec3 b=sin(position*vec3(21.,17.,19.)+sin(position.yzx*13.));transformed+=normal*(.004+k*(.026+.014*(b.x*b.y+b.z*.6)));}',
  head: 'varying vec3 vP,vQ;uniform vec4 uMou;uniform float uEp,uGo;float mh=0.,mk=0.;',
  color: `{vec3 a=abs(vQ);vec2 q=a.y>.62?vP.xz:a.x>a.z?vP.zy:vP.xy;float pl=step(.62,a.y),b=vn(q*5.)*.5-.25,z=vP.z+b*.5;
float k=smoothstep(uMou.x-.12,uMou.x+.12,z)*smoothstep(uMou.y+.12,uMou.y-.12,z)*uEp;vec2 f=q;f.y+=(1.-pl)*uTime*.045;
float n=vn(f*vec2(7.,4.5))*.46+vn(f*19.)*.3+vn(f*61.)*.24;vec2 h=mat2(.8,.6,-.6,.8)*f+vn(f*6.)*.09;float bu=vn(h*17.)*.5+vn(h*41.+5.)*.3+vn(h*97.)*.2,gr=vn(h*7.);mk=smoothstep(1.-k,1.13-k,n*.75+bu*.25+.1)*step(.01,k);mh=bu*.8+gr*2.2;
float w=smoothstep(uMou.z-.1,uMou.z+.1,z)*smoothstep(uMou.w+.1,uMou.w-.1,z)*uGo;vec2 g=q*46.;g.y+=(1.-pl)*floor(uTime*3.+h21(floor(g.xx))*9.)*.21;vec2 c=floor(g),r=fract(g)-.5-(vec2(h21(c+3.),h21(c+9.))-.5)*.5;float d=(.12+.3*h21(c))-length(r*vec2(1.,.8)),go=smoothstep(0.,.06,d)*step(h21(c+17.),w*.75);
vec3 te=mix(vec3(.96,.97,.98),vec3(.97,.5,.76),.6*smoothstep(.5,.78,vn(f*1.7)));te=mix(te,vec3(.36,.8,.93),.55*smoothstep(.5,.78,vn(f*1.7+11.)));
diffuseColor=mk>.02?vec4(te*(.62+.26*bu+.16*gr)*(1.-.45*uNight),mk):vec4(mix(vec3(.2,.24,.28),vec3(.85,.9,.95),smoothstep(.1,-.25,r.y))*(1.-.5*uNight),go*(gl_FrontFacing?.42:.24));mh=mk>.02?mh*.012:d*.01;if(diffuseColor.a<.03)discard;}`,
  rough: 'roughnessFactor=mk>.02?.6:.05;', normal: 'normal=bosse(normal,mh);', emis: 'totalEmissiveRadiance+=diffuseColor.rgb*mk*(.14-uNight*.1);'
}, 'lavMousse', peau); let mP = null;
const HABIT = /^(CarPaint|black_Shine|glass|red_glass|glass_D|Panorama|Back_black_bamper|glass_Lights|body|vitre|verre_rouge|verre_feu|verre_orange|bande|laque|toit|lampe)$/;
function habille(x) {      // une fois par véhicule : peau et profil de hauteur (tranches de 10 cm)
  if (vetu === x) return; vetu = x; mP ??= matPeau(); coque.clear(); haut = new Float32Array(64).fill(0); const v = new THREE.Vector3(); x.me.updateMatrixWorld(true);
  for (const o of x.me.children) { if (!o.isMesh || !HABIT.test(o.name.split('|').pop())) continue; const m = new THREE.Mesh(o.geometry, mP); m.receiveShadow = true; m.renderOrder = 4; o.updateMatrix(); m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.frustumCulled = false; coque.add(m); const p = o.geometry.attributes.position, I = o.geometry.index.array, w = new THREE.Vector3(), n = o.geometry.attributes.normal, garde = [];
    /* hauteur prise le long des arêtes : un toit n'a parfois aucun sommet sur un mètre. Les faces tournées vers l'habitacle (planche de bord, montants) restent sèches */
    for (let i = 0; i < I.length; i += 3) {
      let d = 0, dedans = !!x.sec; for (let e = 0; e < 3; e++) {
        const A = I[i + e], B = I[i + (e + 1) % 3]; v.fromBufferAttribute(p, A).applyMatrix4(o.matrix); w.fromBufferAttribute(p, B).applyMatrix4(o.matrix); const N = Math.max(1, Math.ceil(Math.abs(w.z - v.z) / .05));
        for (let q = 0; q < N; q++) { const t = q / N; if (Math.abs(v.x + (w.x - v.x) * t) < .7) { const k = Math.round((v.z + (w.z - v.z) * t) * 10) + 32; if (k >= 0 && k < 64) haut[k] = Math.max(haut[k], v.y + (w.y - v.y) * t); } }
        if (Math.abs(v.x) > x.cote.l - .09 || Math.abs(v.z) > 1.3 || v.y < .5) dedans = false; d += n.getX(A) * v.x + n.getY(A) * (v.y - .95) + n.getZ(A) * (v.z + .1);
      } if (!(dedans && d < 0)) garde.push(I[i], I[i + 1], I[i + 2]);
    } if (garde.length < I.length) { const g = new THREE.BufferGeometry(); for (const k in o.geometry.attributes) g.setAttribute(k, o.geometry.attributes[k]); g.setIndex(garde); m.geometry = g; } }
  for (let k = 1; k < 63; k++) if (!haut[k] && haut[k - 1] && haut[k + 1]) haut[k] = (haut[k - 1] + haut[k + 1]) / 2;
}
const hauteur = z => { const u = z * 10 + 32, k = borne(Math.floor(u), 0, 62), f = u - k; return haut ? haut[k] * (1 - f) + haut[k + 1] * f : 1.5; };
/* ---------- jets, brume, gouttes qui tombent ---------- */
const NG = 1500, gp = { uT: { value: 0 }, uG: { value: 0 }, uH: { value: 1.5 }, uM: { value: 0 }, uD: { value: 0 }, uV: { value: 0 }, uX: { value: new THREE.Vector2(0, .92) }, uC: { value: new THREE.Vector4() }, uB: { value: 1.55 }, uL: { value: 1 } }; let gouttes = null;
function pluie() {
  const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); const s = new Float32Array(NG * 4), k = new Float32Array(NG); for (let i = 0; i < NG; i++) { s.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4); k[i] = i % 20 < 11 ? 0 : i % 20 < 15 ? 1 : 2; } g.setAttribute('sd', new THREE.InstancedBufferAttribute(s, 4)); g.setAttribute('ge', new THREE.InstancedBufferAttribute(k, 1)); g.instanceCount = NG;
  /* repère de la baie. uG : place du chariot ; uH : hauteur de la voiture dessous ; uM : mode ; uD : débit ; uX : milieu et demi-largeur de la voiture ; uC : avant, arrière (d), bornes mouillées ; uB : écart des buses */
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: gp, vertexShader: `attribute vec4 sd;attribute float ge;uniform float uT,uG,uH,uM,uD,uV,uB;uniform vec2 uX;uniform vec4 uC;varying vec2 v;varying float vA,vK;
void main(){v=position.xy*2.;vec3 p,w;float L=.02,l=.006,a=0.;bool sur=uG>uC.x-.1&&uG<uC.y+.1;float mo=step(uM,1.5);
if(ge<.5){float s=sd.x,ou;vec3 o;if(s<.62){float c=s<.31?-1.:1.;o=vec3(c*uB,.4+floor(sd.y*9.)*.22,uG);w=normalize(vec3(-c,-.12+(sd.z-.5)*.3,(sd.w-.5)*.55));ou=uB-(sur?uX.y+c*uX.x:.1);ou+=smoothstep(1.,1.5,o.y)*.25;}else{o=vec3((floor(sd.y*9.)-4.)*.27,2.5,uG);w=normalize(vec3((sd.z-.5)*.35,-1.,(sd.w-.5)*.5));ou=2.5-(sur?uH:.05);}
float f=fract(sd.z*7.+uT*(mo>.5?5.:9.)/max(ou,.3)*(.8+.4*sd.w));p=o+w*f*ou;a=(mo>.5?.5:.42)*smoothstep(0.,.1,f);L=mo>.5?.05+.05*sd.w:.13;l=mo>.5?.005+.016*f*sd.w:.0045+.006*f;a*=step(uM,2.5);}
else if(ge<1.5){float f=fract(sd.z+uT*(uM>2.5?1.6:.75)*(.7+.6*sd.w));float c=sd.x<.5?-1.:1.;bool t=sd.y>.55;p=t?vec3(uX.x+(sd.x-.5)*1.7,sur?uH:.1,uG):vec3(uX.x+c*uX.y,.35+sd.y*1.7,uG);if(!sur&&!t)p.x=c*.4;p+=vec3(c*(t?.1:.45)*f,(t?.4:.12)*f-.35*f*f,(sd.w-.5)*1.1*f);if(uM>2.5)p.z+=uV*1.3*f;w=vec3(0.,1.,0.);L=l=.07+.34*f;a=(uM>2.5?.06:mo>.5?.13:.17)*(1.-f)*smoothstep(0.,.15,f);}
else{float f=fract(sd.z+uT*(1.3+.5*sd.w)),c=sd.x<.5?-1.:1.;float z=mix(uC.z,uC.w,sd.w);p=vec3(uX.x+c*(uX.y+.03*sd.y),(.25+.55*sd.y)*(1.-f*f),z);w=vec3(0.,-1.,0.);L=.02+.05*f;l=.005;a=.5*step(uC.z+.05,uC.w);}
if(ge<1.5)a*=step(fract(sd.y*13.7+sd.x*5.3),uD);vA=a;vK=ge<1.5&&ge>.5?1.:0.;if(a<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
vec4 c=modelViewMatrix*vec4(p,1.);vec3 x=normalize(mat3(modelViewMatrix)*w);vec2 e=length(x.xy)>.05?normalize(x.xy):vec2(0.,1.);if(vK>.5)e=vec2(0.,1.);c.xy+=e*position.y*2.*L*(vK>.5?1.:max(.35,length(x.xy)))+vec2(e.y,-e.x)*position.x*2.*l;gl_Position=projectionMatrix*c;}`, fragmentShader: 'varying vec2 v;varying float vA,vK;uniform float uL,uM;void main(){float r=dot(v,v);if(r>1.)discard;float a=vA*(vK>.5?(1.-r)*(1.-r):1.-r*r);gl_FragColor=vec4(mix(vec3(.72,.82,.9),vec3(.95,.93,.96),step(uM,1.5))*uL,a);}' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; o.visible = false; return o;
}
/* ---------- montage ---------- */
let scene_, pret = false; export function installe(scene) { if (!postes.length) return; scene_ = scene; scene.add(mobiles, coque); gouttes = pluie(); mobiles.add(gouttes); E.g = 0; }
const loc = (q, c) => { const x = c.x - q.x, z = c.z - q.z; return [x * q.cs + z * q.sn, -x * q.sn + z * q.cs]; };
/* ---------- à chaque image. o : { car, x1, sortie (voiture garée, joueur à pied), conduit, dedans (vue conducteur), cam, R, dit } ---------- */
export function anime(dt, { car, x1, present, conduit, dedans, cam, R, dit }) {
  if (!scene_) return; let pr = 1e9; for (const q of postes) { const d = Math.hypot(q.x - cam.position.x, q.z - cam.position.z); q.g.visible = d < 130; if (d < pr) pr = d; } if (pr > 160 && !E.poste && !E.ep && !E.go) { son.lavage(null); return; }
  if (pr < 90 && !pret && x1) { pret = true; habille(x1); for (const o of [coque, mobiles]) R.compileAsync?.(o, cam, scene_).catch(() => { }); }
  // voiture arrêtée au fond d'une baie ?
  const L = car.L || 2.2, l = car.l || .92; let ici = null, uc = 0, dc = 0; if (present && x1) for (const q of postes) { const [u, d] = loc(q, car); if (Math.abs(u) < 1.2 && d < 1 && d > -6 && Math.abs(car.y - q.y) < 1.2) { ici = q; uc = u; dc = d; } }
  const q0 = E.poste, sens = q => Math.cos(car.h) * -q.cs + Math.sin(car.h) * q.sn;
  if (!ici) { E.arme = true; E.attente = 0; E.dit = null; }
  else if (!q0 && E.arme && conduit) {
    const bien = Math.abs(sens(ici)) > .97 && Math.abs(uc) < .5 && dc + L < .25; if (E.dit !== ici) { E.dit = ici; dit('Avance jusqu’à la butée jaune et arrête-toi : le lavage démarre tout seul'); }
    if (bien && Math.abs(car.v) < .15) E.attente += dt; else E.attente = 0; if (E.attente > .7) { habille(x1); Object.assign(E, { poste: ici, phase: 0, t: 0, arme: false, s: Math.sign(sens(ici)), dep: ici.ch.position.z, ep: 0, go: 0 }); mou[0] = mou[1] = eau[0] = eau[1] = 9; dit('Lavage en cours · reste à l’arrêt, ou repars pour l’interrompre'); }
  }
  let m = 0, deb = 0, br = 0, vit = 0; const q = E.poste;
  if (q) {
    const C = CYCLE[q.auto ? 'auto' : 'hp']; if (ici !== q || Math.abs(car.v) > .5) { dit('Lavage interrompu'); E.poste = null; } else {
      const F = Math.min(-.62, dc + L + .35), B = q.auto ? -5.36 : Math.max(-5.7, dc - L - .1), ou = { F, B, R: E.dep }, p = C[E.phase]; E.t += dt; const k = Math.min(1, E.t / p.t), a = E.g; E.g = ou[p.de] + (ou[p.a] - ou[p.de]) * (p.de === 'R' ? doux(k) : k * .7 + doux(k) * .3); vit = dt > 0 ? (E.g - a) / dt : 0;
      const z = (dc - E.g) * E.s, bout = L + .35, av = E.s > 0 ? [-bout, z] : [z, bout], ap = E.s > 0 ? [z, bout] : [-bout, z];      // av : côté rue du chariot ; ap : côté fond
      if (p.m === 1) { mou.splice(0, 2, ...av); E.ep = .95; } else if (p.b) E.ep = vers(E.ep, .62, dt * .05); if (p.r) { mou.splice(0, 2, ...(E.s > 0 ? [-bout, z] : [z, bout])); eau.splice(0, 2, ...ap); E.go = 1; } if (p.s) { eau.splice(0, 2, ...ap); }
      m = p.m || 0; br = p.b || 0; deb = m === 1 ? .8 : m === 2 ? p.d : m === 3 ? 1 : 0; if (k >= 1) { E.phase++; E.t = 0; if (p.r) E.ep = 0; if (p.s) E.go = 0; if (E.phase >= C.length) { E.poste = null; dit('Voiture propre ! Recule pour sortir de la baie'); } else if (C[E.phase].n !== p.n) dit('Lavage · ' + C[E.phase].n); }
      gp.uG.value = E.g + (q.auto ? .3 : 0); gp.uX.value.set(uc, l + .02); gp.uH.value = hauteur((dc - gp.uG.value) * E.s); gp.uC.value.set(dc - L, dc + L, 0, 0); gp.uB.value = q.auto ? 1.55 : 1.34; E.uc = uc; E.dc = dc; gouttes.position.copy(q.g.position); gouttes.rotation.copy(q.g.rotation);
    }
  }
  if (!E.poste) { E.ep = Math.max(0, E.ep - dt * (Math.abs(car.v) > 3 ? .22 : .06)); E.go = Math.max(0, E.go - dt * .035); }      // la mousse glisse et tombe, les gouttes sèchent
  occupe.value = E.poste?.auto ? 1 : 0;
  // chariots, brosses
  for (const p of postes) {
    const act = p === E.poste; p.ch.position.z = act ? E.g : vers(p.ch.position.z, p.repos, dt * 1.1); if (!p.auto) continue; const b = act ? br : 0; p.w = vers(p.w || 0, b, dt * 1.6); p.an = ((p.an || 0) + dt * 10 * p.w) % 6.2832; const zb = E.g - .12, zl = act ? (E.dc - zb) * E.s : 9, sur = act && Math.abs(zl) < L - .02, l0 = l + .29;
    p.bv.forEach((o, i) => { const s = i ? 1 : -1, but = !b ? s * 1.34 : sur ? borne(E.uc + s * l0, s < 0 ? -1.4 : .9, s < 0 ? -.9 : 1.4) : s * .5; o.position.x = vers(o.position.x, but, dt * (sur ? 2.6 : 1.1)); const e = .8 + .2 * p.w; o.scale.set(e, 1, e); o.rotation.y = -s * p.an; });
    /* rouleau de 27 cm de rayon posé sur le profil, poils enfoncés de 3 cm, avec 15 cm d'avance pour monter à temps */ let y = b ? 1 : 2.2; if (b) for (let k = -4; k <= 4; k++) { const e = k * .06, zr = (E.dc - E.g - .02) * E.s; for (const av of [0, .15, -.15]) { const z = zr + e + av; if (Math.abs(z) < L) y = Math.max(y, hauteur(z) + Math.sqrt(.0729 - e * e) - .03); } } y = Math.min(y, 2.2); p.bh.position.y = vers(p.bh.position.y, y, dt * (b ? 1.5 : .9)); p.bt.rotation.x = p.an * E.s; const e = .85 + .15 * p.w; p.bt.scale.set(1, e, e);
  }
  // gouttes : un filet continue de couler quand les jets s'arrêtent
  const mouille = E.ep > .05 || E.go > .55; gp.uT.value = U.time.value % 1000; gp.uM.value = m || 2; gp.uD.value = deb; gp.uV.value = Math.sign(vit); gp.uL.value = .85 - .3 * U.night.value; if (q && mouille && E.poste) { const a = eau[0] < 8 ? [Math.min(mou[0], eau[0]), Math.max(mou[1] > 8 ? -9 : mou[1], eau[1] > 8 ? -9 : eau[1])] : mou, x = E.dc - borne(a[0], -L, L) * E.s, y = E.dc - borne(a[1], -L, L) * E.s; gp.uC.value.z = Math.min(x, y); gp.uC.value.w = Math.max(x, y); } gouttes.visible = !!E.poste && (deb > 0 || mouille);
  // peau
  coque.visible = !!vetu && vetu === x1 && present && (E.ep > .02 || E.go > .02); if (coque.visible) { peau.uMou.value.set(mou[0], mou[1], eau[0], eau[1]); peau.uEp.value = E.ep; peau.uGo.value = Math.min(1, E.go * 1.4); x1.me.updateMatrix(); coque.matrix.copy(x1.me.matrix); coque.matrixWorldNeedsUpdate = true; }
  const d = E.poste ? Math.hypot(E.poste.x - cam.position.x, E.poste.z - cam.position.z) : 99; son.lavage(E.poste ? { eau: m === 2 ? .35 + .65 * deb : m === 1 ? .3 : 0, brosse: postes.find(p => p.auto && p === E.poste)?.w || 0, air: m === 3 ? 1 : 0, moteur: Math.min(1, Math.abs(vit)), d, dedans } : null);
}
