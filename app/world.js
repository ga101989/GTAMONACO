import { ouverture, dansPorche } from './parking_casino.js';
import * as THREE from 'three';
import { morceau, range, total, premier, VIDE } from './zones.js'; import { VOILE } from './brume.js';
import { bande, LECTURE } from './moulures.js';
import { charge as chargeLumiere } from './lumiere.js';
import { lg, lg3 } from './reserve.js';
import { libere as free, positions, posePositions, textures, poseTextures } from './quantifie.js';
import { dessins, facadeArrays, surfaces, waterNormals, moulures, SignAtlas, FSTY, FVAR } from './textures.js';
import { D } from './ville.js'; export { D };
const json = u => fetch(D + u).then(r => { if (!r.ok) throw Error(u + ' : ' + r.status); return r.json(); });
export const U = { night: { value: 0 }, mou: { value: 1 }, time: { value: 0 }, xray: { value: 0 }, tLo: { value: null }, tFar: { value: null }, tLamp: { value: null }, tMir: { value: null }, mMir: { value: new THREE.Matrix4() }, uMir: { value: 0 }, uRefl: { value: 0 }, soleil: { value: new THREE.Vector3(0, 1, 0) }, cSoleil: { value: new THREE.Color() }, cCiel: { value: new THREE.Color() }, vInv: { value: 1e-4 }, vCol: { value: new THREE.Color() } };
export const TX = -2200, TZ = 2400;
const W = { group: new THREE.Group(), layers: {} };
export default W;
const layer = n => { const g = new THREE.Group(); g.name = n; W.layers[n] = g; W.group.add(g); return g; };
async function bin(u, onp) { const r = await fetch(D + u); if (!r.ok) throw Error(u); const n = +r.headers.get('content-length'), out = new Uint8Array(n), rd = r.body.getReader(); let o = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; out.set(value, o); o += value.length; onp?.(value.length); } return out.buffer; }
/* coordonnées de texture d'un morceau, seulement si sa matière s'en sert */
const lisUV = m => !!(m.map || m.normalMap || m.roughnessMap || m.userData.uv), UV = (q, b, o, m) => { if (o.qu) poseTextures(q, new Uint16Array(b, o.u, o.n * 2), o.qu); else if (o.u !== undefined && lisUV(m)) { const s = new Float32Array(b, o.u, o.n * 2); if (o.qp) poseTextures(q, s); else textures(q, s, o.n); } };
/* positions d'un morceau : déjà compactes s'il vient de zones.js (qp) */
const POS = (q, b, o) => { if (o.qp) posePositions(q, new Uint16Array(b, o.p, o.n * 4), o.qp); else positions(q, new Float32Array(b, o.p, o.n * 3), o.n); };
const N8 = (b, o, n) => free(new THREE.BufferAttribute(new Int8Array(b, o, n * 4), 4, true));
const C8 = (b, o, n, norm = true) => free(new THREE.BufferAttribute(new Uint8Array(b, o, n * 4), 4, norm));
const IX = (b, o, n, big = 1) => free(new THREE.BufferAttribute(big ? new Uint32Array(b, o, n) : new Uint16Array(b, o, n), 1));
function bounds(g, p, n) { const a = p, b = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < n; i++) b.expandByPoint(v.set(a[i * 3], a[i * 3 + 1], a[i * 3 + 2])); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); }
const boite = (g, o) => { g.boundingBox = new THREE.Box3(new THREE.Vector3(...o.bb.slice(0, 3)), new THREE.Vector3(...o.bb.slice(3))); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); };
/* maillage d'un morceau : vide tant qu'il n'est pas en mémoire */
function absent(mat, o) { const me = new THREE.Mesh(VIDE, mat); me.userData = { ok: false, bb: new THREE.Box3(new THREE.Vector3(...o.bb.slice(0, 3)), new THREE.Vector3(...o.bb.slice(3))) }; return me; }
const rend = me => { for (const q of me.userData.L || []) q.dispose(); Object.assign(me.userData, { L: null, G: null, ok: false }); me.geometry = VIDE; me.visible = false; };
/* maillage allégé : sommets communs, un index par niveau de détail (pipeline/15_alleger.mjs) */
function niveaux(b, o, att) {
  const q0 = new THREE.BufferGeometry(); POS(q0, b, o); att(q0); boite(q0, o);
  return o.l.map(([ix, i], k) => { const q = k ? new THREE.BufferGeometry() : q0; if (k) { for (const n in q0.attributes) q.setAttribute(n, q0.attributes[n]); q.boundingBox = q0.boundingBox; q.boundingSphere = q0.boundingSphere; } q.setIndex(IX(b, ix, i, o.b)); return q; });
}
const NOISE = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float caustique(vec2 p,float t){vec2 w=vec2(vn(p*.7+t*.31),vn(p*.7-t*.27+7.))*1.7;float a=1.-abs(2.*vn(p+w+t*.16)-1.),b=1.-abs(2.*vn(p*1.31-w-t*.13+3.)-1.);return pow(a*b,5.)*3.2;}`;
/* relief procédural : incline la normale selon une hauteur en mètres */
const BUMP = `vec3 bosse(vec3 N,float h){vec3 X=dFdx(-vViewPosition),Y=dFdy(-vViewPosition),A=cross(Y,N),B=cross(N,X);float d=dot(X,A);vec3 g=sign(d)*(dFdx(h)*A+dFdy(h)*B);return normalize(abs(d)*N-g);}`;
/* ajoute la position monde aux shaders standards */
export function patch(m, { head = '', vhead = '', vbody = '', color = '', rough = '', normal = '', emis = '' }, key, uni = {}) {
  m.userData.uv = /\buv\b/.test(vhead + vbody); m.userData.uni = uni; /* textures propres à cette matière, envoyées d'avance (main.js) */
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni, { uNight: U.night, uTime: U.time, uXray: U.xray, uMir: U.uMir, tLamp: U.tLamp });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;varying vec3 vWN;${vhead}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvW=(modelMatrix*wq).xyz;vWN=normal;${vbody}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;varying vec3 vWN;uniform float uNight,uTime,uXray,uMir;uniform sampler2D tLamp;${NOISE}${head}`).replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${BUMP}`).replace('#include <map_fragment>', `#include <map_fragment>\n${color}`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emis}\nif(uNight>.01){vec2 lq=vec2((vW.x+2200.)/4400.,(vW.z+2400.)/4800.);if(lq.x>0.&&lq.x<1.&&lq.y>0.&&lq.y<1.){vec2 lm=texture2D(tLamp,lq).rg;float dy=vW.y-lm.g;totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.74,.45)*lm.r*uNight*smoothstep(-3.,-1.2,dy)*exp(-max(dy,0.)/6.5);}}`);
  }; m.customProgramCacheKey = () => key; return m;
}
export const std = o => new THREE.MeshStandardMaterial({ roughness: .92, metalness: 0, ...o });

/* ================= matières du sol : classe par mètre carré (végétation, revêtement, sable/terre battue, terre) ================= */
let aniso = 8; const lisses = [];
/* netteté des textures vues de biais (filtrage anisotrope) : changée directement sur la carte graphique, sans renvoyer les images */
export function nettete(R, v) {
  const gl = R.getContext(), x = R.extensions.get('EXT_texture_filter_anisotropic'); aniso = Math.min(v, R.capabilities.getMaxAnisotropy()); if (!x) return;
  for (const t of lisses) { t.anisotropy = aniso; const g = R.properties.get(t).__webglTexture, c = t.isDataArrayTexture ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D; if (!g) continue; R.state.bindTexture(c, g); gl.texParameterf(c, x.TEXTURE_MAX_ANISOTROPY_EXT, aniso); } R.state.unbindTexture();
}
const SOL = `float gvS=0.,pvS=0.,rS=.96;vec3 sol(vec3 w,vec3 P,float dC){vec2 p=P.xz;float nr=smoothstep(70.,8.,dC),n1=vn(p*.045),n2=vn(p*.8),n3=mix(.5,vn(p*7.),nr),n4=mix(.5,vn(p*29.),smoothstep(30.,4.,dC));
  float nat=1.-smoothstep(.1,.5,w.g),br=(vn(p*.21)-.5)*.5*nat+(n2-.5)*.4*nat;
  float gv=smoothstep(.44,.56,w.r+br*step(.2,w.r)),pv=smoothstep(.42,.58,w.g),sb=smoothstep(.42,.58,w.b);
  vec3 c=mix(vec3(.285,.225,.15),vec3(.4,.335,.235),n1*.5+n2*.5)*(.82+.2*n3+.16*n4);
  c=mix(c,mix(vec3(.075,.115,.032),vec3(.15,.185,.06),n1*.55+n2*.45)*(.7+.35*n3+.25*n4),gv);
  vec2 q=p/vec2(.6,.4);q.x+=.5*mod(floor(q.y),2.);vec2 f=abs(fract(q)-.5);float jo=max(smoothstep(.482,.495,f.x),smoothstep(.476,.492,f.y))*smoothstep(45.,8.,dC);
  c=mix(c,vec3(.455,.405,.325)*(.9+.16*n1+.06*(n2-.5))*(1.-.28*jo)*(1.+(h21(floor(q))-.5)*.09*nr),pv);
  c=mix(c,(P.y<7.?vec3(.6,.5,.35):vec3(.43,.18,.09))*(.92+.1*n2+.08*n4),sb);
  gvS=gv;pvS=pv;
  rS=mix(mix(.97,1.,gv),.74+.2*n2+.1*n4,pv);rS=mix(rS,.38,smoothstep(.75,.25,P.y)*(1.-gv));return c;}`;

/* ================= chargement ================= */
export async function load(renderer, prog, depart) {
  aniso = Math.min(aniso, renderer.capabilities.getMaxAnisotropy());
  const tl = new THREE.TextureLoader(), tex = u => tl.loadAsync(D + u).then(t => { t.anisotropy = aniso; lisses.push(t); return t; });
  let got = 0, tot = 190e6; const p = n => prog((got += n) / tot);
  const [tj, rj, bj, cj, pj, meta, pb, lo, far, trI, trB, boats, signs, graph, hg, bm, oc, tr, ilots, terr, pla] = await Promise.all([json('terrain_l.json'), json('roads_l.json'), json('buildings_l.json'), json('balconies_l.json'), json('props.json'), json('bmeta.json'), bin('props.bin', p), tex('sol.png'), tex('sol_loin.png'), json('trees.json'), bin('trees.bin', p), json('boats.json'), json('signs.json'), json('graph.json'), bin('height1m.bin', p), bin('bmask.bin', p), bin('occ.bin', p), bin('trot.bin', p), json('ilots.json'), json('terrasses.json'), bin('plantes.bin', p).catch(() => new ArrayBuffer(0))]); rangeTerrasses(terr); W.plantes = new Float32Array(pla.buffer || pla);
  U.tLo.value = lo; U.tFar.value = far; W.meta = meta; W.signs = signs.filter(o => o.k !== 'LAMP' || !dansPorche(o.p[0],o.p[2])); W.graph = graph; W.hgt = new Uint16Array(hg); W.bm = new Uint8Array(bm); W.occ = new Uint16Array(oc); const lum = chargeLumiere(groundH); W.trot = new Uint8Array(tr); W.ilots = ilots.filter(i => i.pl);
  des = await dessins(); const S = surfaces(des.matieres, aniso); for (const s of Object.values(S)) lisses.push(s.map, s.normalMap, s.roughnessMap); terrain(tj, S); buildings(bj); meshes('balcons', cj, null, S, 'balconies_l.bin'); meshes('voirie', rj, null, S, 'roads_l.bin'); meshes('divers', pj, pb, S); trees(trI, trB); boatsM(boats);
  signsM(W.signs); impasses(extrasGraphe(graph)); massifs(); lampMap(); water(); des = null; await lum;
  range(); tot = got + total(depart.p, depart.R); await premier(depart.p, depart.R, p);      // seulement ce qui se voit de l'accueil ; la suite arrive en roulant
}
/* impasses (nœuds à une seule arête) : barrière rayée rouge et blanche en travers. Les ronds-points, îlots et leurs panneaux viennent
   de la carte elle-même (pipeline/trottoirs.py et 05_signs.py) */
function extrasGraphe(graph) {
  const barr = [], adj = new Map(); for (const e of graph) { (adj.get(e.a) || adj.set(e.a, []).get(e.a)).push([e, 1]); (adj.get(e.b) || adj.set(e.b, []).get(e.b)).push([e, -1]); }
  for (const [n, es] of adj) {
    if (es.length !== 1) continue; const [e, d] = es[0]; if (e.c > 6 || e.L < 6 || e.t || e.r) continue;
    const q = e.q, i = d > 0 ? q.length - 1 : 0, j = d > 0 ? q.length - 2 : 1; if (i === j) continue;
    const dx = q[i][0] - q[j][0], dz = q[i][2] - q[j][2], L = lg(dx, dz) || 1, tx = dx / L, tz = dz / L;
    barr.push({ x: q[i][0] - tx * .6, y: q[i][1], z: q[i][2] - tz * .6, h: Math.atan2(tx, tz), w: Math.max(2.4, (e.h || 2) * 2 + .8) });
  }
  return barr;
}
/* obstacle fixe au point donné : barrière d'impasse, bras de barrière levante baissé, massif d'un rond-point */
export function barrHit(x, z, y) {
  if (poteauHit(x, z, y, .35)) return true;
  if (grilleHit(x, z, y, .4)) return true;
  for (const b of W.barrs || []) { const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) > b.w && Math.abs(dz) > b.w) continue; if (y !== undefined && Math.abs(y - b.y) > 2.5) continue; const sn = Math.sin(b.h), cs = Math.cos(b.h), along = dx * sn + dz * cs, across = dx * cs - dz * sn; if (Math.abs(along) < .6 && Math.abs(across) < b.w * .5) return true; }
  for (const b of W.levantes || []) { if (b.a > .9) continue; const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) > 9 || Math.abs(dz) > 9 || y !== undefined && Math.abs(y - b.y) > 2.5) continue; const u = dx * b.dx + dz * b.dz; if (Math.abs(dx * b.dz - dz * b.dx) < .45 && u > -.4 && u < b.w) return true; }
  for (const i of W.ilots || []) { const dx = x - i.x, dz = z - i.z; if (Math.abs(dx) > 40 || Math.abs(dz) > 40 || y !== undefined && Math.abs(y - i.y) > 2.5) continue; if (dansIlot(i, x, z)) return true; } return false;
}
const dansIlot = (i, x, z) => { let c = false; const p = i.p; for (let k = 0, j = p.length - 1; k < p.length; j = k++) if ((p[k][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[k][0]) * (z - p[k][1]) / (p[j][1] - p[k][1]) + p[k][0]) c = !c; return c; };
/* trottoir (ou îlot) sous ce point ? la bordure fait 15 cm */
/* terre-pleins entre deux rues (app/data/terrasses.json) : hauteur de la terrasse sous ce point, sinon null */
const TC = 8, tk = (x, z) => Math.floor(x / TC) * 100003 + Math.floor(z / TC);
function rangeTerrasses(d) {
  const P = new Map(), L = new Map(), met = (m, k, v) => { const a = m.get(k); a ? a.push(v) : m.set(k, [v]); };
  for (const t of d.t) { const X = t.p.map(p => p[0]), Z = t.p.map(p => p[1]); for (let x = Math.floor(Math.min(...X) / TC); x <= Math.floor(Math.max(...X) / TC); x++) for (let z = Math.floor(Math.min(...Z) / TC); z <= Math.floor(Math.max(...Z) / TC); z++) met(P, x * 100003 + z, t); }
  for (const l of [...d.g, ...d.b || [], ...d.m || []]) for (let i = 1; i < l.length; i++) { const s = [l[i - 1], l[i]]; for (const k of new Set([[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => tk(a ? Math.max(s[0][0], s[1][0]) + .5 : Math.min(s[0][0], s[1][0]) - .5, b ? Math.max(s[0][1], s[1][1]) + .5 : Math.min(s[0][1], s[1][1]) - .5)))) met(L, k, s); }
  W.terr = P; W.grilles = L;
}
export function terrasse(x, z) {
  for (const t of W.terr?.get(tk(x, z)) || []) if (dansIlot(t, x, z)) { let S = 0, V = 0; for (const q of t.q) { const d = (q[0] - x) ** 2 + (q[1] - z) ** 2; if (d > 64) continue; const k = 1 / (d + .15) ** 3; S += k; V += k * q[2]; } if (S) return V / S; } return null;
}
/* ajoute un grillage aux obstacles : l = [[x, z, y], …] */
export function clore(l) { const L = W.grilles ??= new Map(); for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]]; for (let x = Math.floor((Math.min(a[0], b[0]) - .5) / TC); x <= Math.floor((Math.max(a[0], b[0]) + .5) / TC); x++) for (let z = Math.floor((Math.min(a[1], b[1]) - .5) / TC); z <= Math.floor((Math.max(a[1], b[1]) + .5) / TC); z++) { const k = x * 100003 + z, v = L.get(k); v ? v.push([a, b]) : L.set(k, [[a, b]]); } } }
/* grillage : arrête la voiture et le piéton */
export function grilleHit(x, z, y, r = .3) {
  if (dansPorche(x,z) && y < 44.2) return false;
  for (const [a, b] of W.grilles?.get(tk(x, z)) || []) { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); if (lg(x - a[0] - dx * t, z - a[1] - dz * t) < r && (y === undefined || y - a[2] - (b[2] - a[2]) * t < 1.3 && y - a[2] - (b[2] - a[2]) * t > -1.6)) return true; } return false;
}
/* obstacles ronds de la place du Casino (casino.js) : potelets, palmiers, candélabres, bassin */
export function poteauHit(x, z, y, r = .2) { for (const p of W.poteaux?.get(Math.floor(x / 6) * 4096 + Math.floor(z / 6)) || []) if (lg(x - p[0], z - p[1]) < p[3] + r && (y === undefined || Math.abs(y - p[2]) < 2.2)) return true; return false; }
/* panneaux, lampadaires, feux, bornes, jardinières et balises de tunnel : pieds ronds, rangés par cases de 6 m */
const SOLIDES = new Map(), solide = (x, z, y, r) => { const k = Math.floor(x / 6) * 4096 + Math.floor(z / 6), a = SOLIDES.get(k); a ? a.push([x, z, y, r]) : SOLIDES.set(k, [[x, z, y, r]]); };
function* autour(x, z, y, R) { for (let i = Math.floor((x - R) / 6); i <= Math.floor((x + R) / 6); i++) for (let j = Math.floor((z - R) / 6); j <= Math.floor((z + R) / 6); j++) for (const p of SOLIDES.get(i * 4096 + j) || []) if (Math.abs(p[2] - y) < 2.2) yield p; }
/* caisse de la voiture (demi-longueur L, demi-largeur l) contre ces pieds : le plus enfoncé, vu de la voiture (u vers l'avant, v vers la gauche), sinon null */
export function caisseHit(x, z, h, y, L = 2.15, l = .9) {
  const sn = Math.sin(h), cs = Math.cos(h); let m = null;
  for (const p of autour(x, z, y, 2.7)) { const dx = p[0] - x, dz = p[1] - z, u = dx * sn + dz * cs, v = dx * cs - dz * sn, pu = L + p[3] - Math.abs(u), pv = l + p[3] - Math.abs(v); if (pu > 0 && pv > 0 && (!m || Math.min(pu, pv) > Math.min(m.pu, m.pv))) m = { p, u, v, pu, pv }; }
  return m;
}
/* piéton : un pied le bloque, sauf s'il s'en éloigne */
export function piedHit(x, z, y, w, r = .2) { for (const p of autour(x, z, y, 1)) { const d = lg(x - p[0], z - p[1]); if (d < p[3] + r && d < lg(w.x - p[0], w.z - p[1])) return true; } return false; }
export function surTrottoir(x, z) { const c = Math.floor(x - TX), r = Math.floor(z + 2400); if (c < 0 || r < 0 || c >= 4400 || r >= 4800) return false; const i = r * 4400 + c; return !!(W.trot[i >> 3] >> (7 - (i & 7)) & 1); }
function impasses(barr) {
  W.barrs = barr; const g = layer('extras'); const up = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
  if (barr.length) {
    const pl = new THREE.BoxGeometry(1, .22, .14); const mat = new THREE.MeshStandardMaterial({ roughness: .55, metalness: .05 });
    mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat st=step(.5,fract(vLP.x*2.4));diffuseColor.rgb=mix(vec3(.88,.04,.05),vec3(.95,.93,.88),st);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*(.08+uNight*.6);'); s.uniforms.uNight = U.night; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;'); }; mat.customProgramCacheKey = () => 'barrEnd';
    const inst = new THREE.InstancedMesh(pl, mat, barr.length * 3), postG = new THREE.CylinderGeometry(.07, .08, 1.3, 7), postM = new THREE.MeshStandardMaterial({ color: 0x1a1d20, roughness: .7 }), posts = new THREE.InstancedMesh(postG, postM, barr.length * 2);
    let bi = 0, pi = 0; for (const b of barr) {
      const sn = Math.sin(b.h), cs = Math.cos(b.h); Q.setFromAxisAngle(up, b.h);
      for (let k = 0; k < 3; k++) { M.compose(S.set(b.x, b.y + .35 + k * .32, b.z), Q, new THREE.Vector3(b.w, 1, 1)); inst.setMatrixAt(bi++, M); }
      for (const s of [-1, 1]) { M.compose(S.set(b.x + (-cs) * s * b.w * .5, b.y + .65, b.z + sn * s * b.w * .5), Q, new THREE.Vector3(1, 1, 1)); posts.setMatrixAt(pi++, M); }
    }
    inst.castShadow = inst.receiveShadow = true; posts.castShadow = posts.receiveShadow = true; g.add(inst, posts);
  }
}
/* massifs des ronds-points et des îlots : romarins, lauriers-roses et rochers, plantés par carreaux de 200 m */
function massifs() {
  const g = W.layers.signalisation, B = [], R = [], C = [], c = new THREE.Color(); let s = 7; const rn = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const i of W.ilots) {
    const n = Math.min(46, Math.round(i.a * (i.rond ? .55 : .4))), X = i.p.map(p => p[0]), Z = i.p.map(p => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z);
    for (let k = 0, e = 0; k < n && e < n * 6; e++) { const x = x0 + rn() * (x1 - x0), z = z0 + rn() * (z1 - z0), m = .75; if (![[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]].every(([a, b]) => dansIlot(i, x + a, z + b))) continue; k++; const d = lg(x - i.x, z - i.z) / Math.max(1, i.r), y = i.y - (i.rond ? .38 * Math.min(1, d * d) : .1), roc = rn() < .13, f = roc ? .35 + rn() * .4 : (.42 + rn() * .4) * (i.rond ? 1.25 - .5 * Math.min(1, d) : 1); (roc ? R : B).push({ x, y, z, f, h: f * (roc ? .7 : .75 + rn() * .5), a: rn() * 6.28 }); if (!roc) { const t = rn(); C.push(t < .5 ? [.075, .115, .06] : t < .82 ? [.06, .13, .035] : t < .92 ? [.32, .09, .16] : [.19, .17, .3]); } }
  }
  // jardins au bord des trottoirs (pipeline/abords.py)
  const TE = [[.075, .115, .06], [.05, .105, .03], [.34, .08, .17], [.2, .16, .32], [.36, .27, .07]], pl = W.plantes, BJ = [], CJ = []; for (let i = 0; i < pl.length; i += 6) { const k = .85 + rn() * .3; if (dansPorche(pl[i],pl[i+2])) continue; BJ.push({ x: pl[i], y: pl[i + 1], z: pl[i + 2], f: pl[i + 3], h: pl[i + 4], a: rn() * 6.28 }); CJ.push(TE[pl[i + 5] | 0].map(v => v * k)); }
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pose = (geo, mat, L, K, far, pas = 200) => { const T = new Map(); L.forEach((b, i) => { const k = Math.floor(b.x / pas) * 1000 + Math.floor(b.z / pas); (T.get(k) || T.set(k, []).get(k)).push(i); }); for (const l of T.values()) { const m = new THREE.InstancedMesh(geo, mat, l.length); l.forEach((i, n) => { const b = L[i]; M.compose(new THREE.Vector3(b.x, b.y, b.z), q.setFromAxisAngle(up, b.a), new THREE.Vector3(b.f, b.h, b.f)); m.setMatrixAt(n, M); if (K) m.setColorAt(n, c.setRGB(...K[i])); }); m.computeBoundingSphere(); m.castShadow = pas === 200; m.receiveShadow = true; m.userData.far = far; W.lampG.push(m); g.add(m); } };
  const buis = patch(std({ roughness: 1 }), { color: `float bn=vn(vW.xz*9.+vW.y*7.)*.6+vn(vW.xz*31.-vW.y*23.)*.4;diffuseColor.rgb*=.45+1.1*bn;`, normal: `normal=bosse(normal,.05*vn(vW.xz*17.+vW.y*13.));` }, 'buis'); pose(blob(2, 1, 1, 1, .55, .16, 5), buis, B, C, 420); pose(blob(1, 1, 1, 1, .5, .16, 9), buis, BJ, CJ, 130, 80); pose(blob(1, 1, .8, .9, .25, .2, 3), std({ color: 0xa79a86, roughness: .95, flatShading: true }), R, null, 300);
}
export function lampMap() {
  const w = 1467, h = 1600, d = new Uint16Array(w * h * 2), I = new Float32Array(w * h), hf = THREE.DataUtils.toHalfFloat, cs = 3; for (const s of [...W.signs, ...W.lampesPlace || []]) { if (s.k !== 'LAMP') continue; const x = s.p[0] + Math.sin(s.h) * 2, z = s.p[2] - Math.cos(s.h) * 2, cx = (x - TX) / cs, cz = (z + 2400) / cs; for (let j = Math.floor(cz - 6); j <= cz + 6; j++) for (let i = Math.floor(cx - 6); i <= cx + 6; i++) { if (i < 0 || j < 0 || i >= w || j >= h) continue; const r2 = ((i + .5 - cx) ** 2 + (j + .5 - cz) ** 2) * cs * cs; I[j * w + i] += 1.5 / Math.pow(1 + r2 / 42, 1.6) * Math.max(0, 1 - r2 / 330); } }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = j * w + i; d[o * 2] = hf(Math.min(2.2, I[o])); d[o * 2 + 1] = hf(groundH(TX + (i + .5) * cs, -2400 + (j + .5) * cs)); }
  const t = new THREE.DataTexture(d, w, h, THREE.RGFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.tLamp.value?.dispose(); U.tLamp.value = t;
}
export function groundH(x, z) { const c = x - TX - .5, r = z + 2400 - .5; const i = Math.max(0, Math.min(4398, Math.floor(c))), j = Math.max(0, Math.min(4798, Math.floor(r))), u = Math.min(1, Math.max(0, c - i)), v = Math.min(1, Math.max(0, r - j)), h = W.hgt, o = j * 4400 + i; return ((h[o] * (1 - u) + h[o + 1] * u) * (1 - v) + (h[o + 4400] * (1 - u) + h[o + 4401] * u) * v) / 50 - 40; }
export function blocked(x, z) { const c = Math.floor(x - TX), r = Math.floor(z + 2400); if (c < 0 || r < 0 || c >= 4400 || r >= 4800) return false; const i = r * 4400 + c; return !!(W.bm[i >> 3] >> (7 - (i & 7)) & 1); }

function terrain(j, S) {
  const g = layer('terrain'); W.ter = [];
  const color = ouverture + `vec3 nW=normalize(vWN);float dC=length(cameraPosition-vW);vec3 sw=texture2D(tLo,vec2((vW.x+2200.)/4400.,1.-(vW.z+2400.)/4800.)).rgb;vec3 oc=sol(sw,vW,dC);
    float gy=abs(normalize(cross(dFdx(vW),dFdy(vW))).y),st=smoothstep(.8,.62,min(nW.y,gy+.12));float urb=smoothstep(26.,10.,vW.y);
    if(st>.0){vec3 w=pow(abs(nW),vec3(4.));w/=w.x+w.y+w.z;vec3 rk=texture2D(tRock,vW.zy/14.).rgb*w.x+texture2D(tRock,vW.xz/14.).rgb*w.y+texture2D(tRock,vW.xy/14.).rgb*w.z;vec3 rc=mix(oc,mix(rk*vec3(.98,.93,.84),oc,.05+.9*smoothstep(.4,.6,sw.r)*smoothstep(.45,.7,nW.y)),st);
      vec2 hu=abs(nW.x)>abs(nW.z)?vW.zy:vW.xy;vec3 wl=texture2D(tWall,hu/3.2).rgb*vec3(.95,.92,.86)*(.72+.4*vn(hu*.4));oc=mix(rc,mix(oc,wl,st),smoothstep(.35,.65,vM));}
    float sea=smoothstep(-2.3,-6.5,vW.y);
    diffuseColor.rgb=mix(mix(oc,vec3(.5,.45,.33)*(.8+.3*vn(vW.xz*.3)),smoothstep(.1,-.8,vW.y)),vec3(.012,.06,.095),sea);@X if(!gl_FrontFacing){diffuseColor.rgb=vec3(0.);}`;
  const mk2 = c => patch(std({ roughness: .96, side: THREE.DoubleSide }), { vhead: 'attribute vec4 man;varying float vM;', vbody: 'vM=man.x;', head: 'uniform sampler2D tLo,tRock,tWall,tNg,tNd,tNr;uniform vec3 soleil,cSoleil;varying float vM;' + SOL, color: (c ? 'if(uMir>.5&&vW.y<.1)discard;' : '') + color.replace('@X', c ? 'if(uXray>.5){if(!gl_FrontFacing)discard;diffuseColor.a=.3;}else ' : ''), rough: 'roughnessFactor=rS;', normal: `if(gl_FrontFacing){vec3 dn=vec3(0.);float n0=smoothstep(60.,8.,dC);
    if(n0>0.&&st<1.){vec2 g1=texture2D(tNg,vW.xz/3.).xy*2.-1.,g2=texture2D(tNg,vW.zx/11.).xy*2.-1.,dl=texture2D(tNd,vW.xz/4.8).xy*2.-1.;vec2 e=mix((g1*.45+g2*.6)*mix(.8,1.25,gvS),(g1*.3+dl*.0),pvS);dn+=vec3(e.x,0.,-e.y)*n0*(1.-st);}
    if(st>0.){vec3 w=pow(abs(nW),vec3(4.));w/=w.x+w.y+w.z;vec2 a=texture2D(tNr,vW.zy/14.).xy*2.-1.,b=texture2D(tNr,vW.xz/14.).xy*2.-1.,c=texture2D(tNr,vW.xy/14.).xy*2.-1.;dn+=(vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,-b.y)*w.y+vec3(c.x,c.y,0.)*w.z)*1.1*st*smoothstep(260.,40.,dC);}
    normal=normalize((viewMatrix*vec4(normalize(nW+dn),0.)).xyz);}`, emis: 'if(vW.y<.15&&vW.y>-9.&&uXray<.5&&gl_FrontFacing){float pf=.15-vW.y;totalEmissiveRadiance+=diffuseColor.rgb*cSoleil*soleil.y*caustique(vW.xz*.55,uTime*1.3)*smoothstep(0.,.5,pf)*exp(-pf*.42)*.55*smoothstep(700.,150.,length(cameraPosition-vW));}' }, c ? 'terC' : 'ter', { tLo: U.tLo, tRock: { value: S.rock.map }, tWall: { value: S.stone.map }, tNg: { value: S.grain.normalMap }, tNd: { value: S.dalle.normalMap }, tNr: { value: S.rock.normalMap }, soleil: U.soleil, cSoleil: U.cSoleil }); const m = mk2(0); W.terC = mk2(1); W.terM = m;
  for (const t of j.tiles) {
    const u = { cx: TX + t.x * 200 + 100, cz: TZ - t.y * 200 - 100 };
    const me = absent(m, t.lo); me.userData.bb.union(absent(m, t.h).userData.bb); u.mesh = me; u.land = !!t.land; u.G = [null, null, null, null]; u.k = 3; me.receiveShadow = me.castShadow = true; g.add(me); W.ter.push(u);
    // deux morceaux par carreau : le sol grossier d'abord, le sol fin seulement près de la caméra
    const mk = (o, i, r) => morceau('terrain_l.bin', o, r, (b, o) => { niveaux(b, o, q => { q.setAttribute('normal', N8(b, o.nr, o.n)); q.setAttribute('man', C8(b, o.mn, o.n)); }).forEach((q, k) => u.G[i + k] = q); me.userData.ok = true; me.geometry = finesse(u, u.k); }, () => { for (const k of [i, i + 1]) { u.G[k]?.dispose(); u.G[k] = null; } me.geometry = finesse(u, u.k); me.userData.ok = me.geometry !== VIDE; if (!me.userData.ok) me.visible = false; });
    mk(t.lo, 2, R => R); mk(t.h, 0, R => Math.min(R, 420 * detail(R)));
  }
const fm = patch(std({ roughness: 1 }), { head: 'uniform sampler2D tFar,tRock;' + SOL, color: `vec3 nW=normalize(vWN);float dC=length(cameraPosition-vW);vec3 sw=texture2D(tFar,vec2((vW.x+8000.)/16000.,1.-(vW.z+10000.)/16000.)).rgb;vec3 oc=sol(sw,vW,dC);oc=mix(oc,texture2D(tRock,vW.xz/60.).rgb*vec3(.95,.9,.8),smoothstep(.72,.5,nW.y)*.8);diffuseColor.rgb=vW.y<-5.?vec3(.012,.06,.095):oc;` }, 'far', { tFar: U.tFar, tRock: { value: S.rock.map } }); W.farM = fm;
  { const p = new THREE.PlaneGeometry(4420, 4820); p.rotateX(-Math.PI / 2); p.translate(0, -34, 0); const f = new THREE.Mesh(p, fm); f.name = 'fond'; g.add(f); }      // sous le fond marin : aucune fente entre deux carreaux ne laisse voir le ciel
  for (const t of j.far) { const me = absent(fm, t); morceau('terrain_l.bin', t, R => R, (b, t) => { const q = new THREE.BufferGeometry(); POS(q, b, t); q.setAttribute('normal', N8(b, t.nr, t.n)); q.setIndex(IX(b, t.ix, t.i)); boite(q, t); me.geometry = q; me.userData.L = [q]; me.userData.ok = true; }, () => rend(me)); (W.farMeshes ??= []).push(me); g.add(me); }
}
/* finesse voulue k (0 fin … 3 grossier), ou la plus proche parmi celles en mémoire */
const finesse = (u, k) => { for (let i = k; i < 4; i++) if (u.G[i]) return u.G[i]; for (let i = k; i--;) if (u.G[i]) return u.G[i]; return VIDE; };
export const reglage = { finesse: 1, arbres: 1 };      // réglage de qualité (qualite.js)
export const detail = R => (.5 + .5 * Math.min(1, R / 1500)) * reglage.finesse;      // brouillard proche : la finesse s'arrête plus tôt, on ne la distingue plus
/* trim sheet commune (moulures.js) : créée une fois, partagée par les façades, les bordures et les murets */
let des = null, feuilles = null; const moul = () => { if (!feuilles) { const [a, b] = moulures(des.moulures, aniso); lisses.push(a, b); feuilles = { tMa: { value: a }, tMb: { value: b }, uMou: U.mou }; } return feuilles; };
function buildings(j) {
  const g = layer('batiments'); const [ca, cb] = facadeArrays(des.facades, aniso); lisses.push(ca, cb);
  const m = patch(std({ side: THREE.DoubleSide }), {
    vhead: 'attribute vec4 aA;attribute vec3 aC;varying vec4 vA;varying vec3 vC;varying vec2 vF;', vbody: 'vA=aA;vC=aC;vF=uv;',
    head: `precision highp sampler2DArray;uniform sampler2DArray tFa,tFb;varying vec4 vA;varying vec3 vC;varying vec2 vF;uniform float uMou;vec4 fb;float lit,mo=0.;vec2 mdx,mdy;${LECTURE}
      vec3 lin(vec3 c){return pow(c,vec3(2.2));}`,
    color: `vec2 ce=floor(vF),fu=fract(vF);vec2 gx=dFdx(vF),gy=dFdy(vF);bool bl=vA.y>.5||ce.y<0.||ce.y>=vA.w-.01;float hs=h21(ce+vA.z*3.17),hs2=h21(ce*1.7+vA.z);
      float ly=vA.x*${FVAR}.+(ce.y<.5?4.+floor(hs*2.):floor(hs*4.));if(bl)ly=${FSTY * FVAR}.;
      vec4 fa=textureGrad(tFa,vec3(fu,ly),gx,gy);fb=textureGrad(tFb,vec3(fu,ly),gx,gy);if(bl){fb=vec4(.92,0.,0.,.5);}
      vec3 wc=lin(vC);float gr=vn(vec2(vW.x+vW.z,vW.y*.35)*.55)*.5+vn(vec2(vW.x-vW.z,vW.y)*.11)*.5;wc*=.86+gr*.24;
      diffuseColor.rgb=mix(lin(fa.rgb),lin(fa.rgb)*wc,fa.a);lit=step(.52,hs2)*fb.b;
      /* moulures : hauteur d'étage en mètres tirée de la pente de vF.y, puis choix de la bande selon le style et la hauteur */
      float dM=length(cameraPosition-vW),st=floor(vA.x+.5);if(uMou>.5&&dM<300.&&st!=4.){float hE=clamp(length(vec2(dFdx(vW.y),dFdy(vW.y)))/max(length(vec2(gx.y,gy.y)),1e-6),2.2,7.),haut=(vA.w-vF.y)*hE,bas=vF.y*hE,et=fu.y*hE,tr=st==0.?3.4:st==1.?2.9:st==2.?3.4:st==3.?2.6:st==5.?4.:5.;
        vec3 nM=normalize(vWN);bool nu=abs(gx.x)+abs(gy.x)<1e-7;float lo=nu?dot(vW.xz,normalize(vec2(-nM.z,nM.x)+1e-6)):vF.x*tr;vec2 dl=nu?vec2(dot(dFdx(vW.xz),normalize(vec2(-nM.z,nM.x)+1e-6)),dot(dFdy(vW.xz),normalize(vec2(-nM.z,nM.x)+1e-6))):vec2(gx.x,gy.x)*tr,dv=vec2(gx.y,gy.y)*hE;
        bool sommet=vA.w<90.&&vA.w*hE>3.2;vec3 b=vec3(0.);float y=0.,ec=1.;
        if(sommet&&haut>0.&&haut<.5){if(st==0.||st==5.){b=${bande('acrotere')};}else if(st==2.||st==3.){b=${bande('genoise')};}else{b=${bande('corniche')};ec=st==1.?1.14:1.;}y=b.z-haut*ec;if(y<0.)b=vec3(0.);}
        if(b.z==0.&&bas<.8&&nM.y<.5&&vA.w<90.){if(st==0.){b=${bande('acrotere')};y=bas<0.?.15:bas<.35?bas:-1.;}else{b=${bande('soubassement')};y=mod(bas,.8);}if(y<0.)b=vec3(0.);}
        if(b.z==0.&&!bl&&ce.y>.5&&et<.25&&(st==1.||(st==2.||st==6.)&&ce.y<1.5)){b=${bande('bandeau')};y=et;}
        float mk=smoothstep(300.,200.,dM)*max(smoothstep(.2,.35,fa.a),bl?1.:0.);
        if(b.z>0.&&mk>0.){mdx=vec2(dl.x,dv.x*ec);mdy=vec2(dl.y,dv.y*ec);moulure(b,vec2(lo,y),mdx,mdy);mo=mk;diffuseColor.rgb=mix(diffuseColor.rgb,mA.rgb*mix(vec3(1.),wc*1.12,mA.a),mo);fb=mix(fb,vec4(mB.b,0.,0.,.5),mo);lit*=1.-mo;}
        else if(sommet&&haut>0.)diffuseColor.rgb*=1.-.34*smoothstep(1.05,.4,haut)*smoothstep(300.,200.,dM);}`,
    rough: `roughnessFactor=fb.r;`,
    normal: `{float dC=length(cameraPosition-vW);float k=smoothstep(220.,20.,dC);if(k>0.&&!bl){vec3 nw=normalize(vWN);if(!gl_FrontFacing)nw=-nw;vec3 tg=normalize(cross(vec3(0.,1.,0.),nw)+1e-5);float e=.006;float h0=fb.a;float hx=textureGrad(tFb,vec3(clamp(fu.x+e,0.,1.),fu.y,ly),gx,gy).a,hy=textureGrad(tFb,vec3(fu.x,clamp(fu.y+e,0.,1.),ly),gx,gy).a;vec3 nn=normalize(nw-tg*(hx-h0)*k*1.7-vec3(0.,1.,0.)*(hy-h0)*k*1.7);normal=normalize((viewMatrix*vec4(nn,0.)).xyz);}if(mo>0.){vec3 nw=normalize(vWN);if(!gl_FrontFacing)nw=-nw;normal=normalize((viewMatrix*vec4(mRelief(nw,mdx,mdy,mo*smoothstep(160.,30.,dC)),0.)).xyz);}}`,
    emis: `totalEmissiveRadiance+=mix(vec3(1.,.72,.42),vec3(1.,.9,.75),hs)*lit*uNight*(.35+hs*.9);`
  }, 'wall', { tFa: { value: ca }, tFb: { value: cb }, ...moul() });
  m.onBeforeCompile = (f => s => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=fb.g*.55;'); })(m.onBeforeCompile); W.wallM = m;
  const add = (o, mat, cb2) => { const me = absent(mat, o); morceau('buildings_l.bin', o, R => R, (b, o) => { me.userData.L = niveaux(b, o, q => { q.setAttribute('normal', N8(b, o.nr, o.n)); UV(q, b, o, mat); cb2(q, b, o); }); me.geometry = me.userData.L[0]; me.userData.ok = true; }, () => rend(me), lisUV(mat)); me.castShadow = me.receiveShadow = true; g.add(me); return me; };
  for (const o of j.walls) add(o, m, (q, b, o) => { q.setAttribute('aA', C8(b, o.a, o.n, false)); q.setAttribute('aC', C8(b, o.c, o.n)); });
  const rm = patch(std({ side: THREE.DoubleSide, roughness: .88 }), {
    vhead: 'attribute vec4 aC;varying vec4 vC;', vbody: 'vC=aC;', head: 'varying vec4 vC;',
    normal: 'if(dot(tT,tT)>0.)normal=normalize(normal+(viewMatrix*vec4(tT,0.)).xyz*(gl_FrontFacing?1.:-1.));', rough: 'roughnessFactor=rT;',
    color: `vec3 tT=vec3(0.);float rT=.88;float dC=length(cameraPosition-vW),nr=smoothstep(140.,25.,dC),L=dot(vC.rgb,vec3(.3333)),hs=h21(floor(vC.rg*61.)+floor(vC.br*37.)),mc=vn(vW.xz*.12)*.5+vn(vW.xz*.9)*.5;vec3 oc;
      if(vC.a>.4){oc=mix(vec3(.36,.145,.075),vec3(.5,.25,.14),hs)*(.86+.28*mc);if(vC.a>.9){vec3 n=normalize(vWN);vec2 d=normalize(n.xz+1e-5);float a=dot(vW.xz,vec2(-d.y,d.x)),c=dot(vW.xz,d);float rw=abs(sin(a*14.)),jn=smoothstep(.0,.12,fract(c*2.9));oc*=mix(1.,(.66+.48*rw)*(.8+.2*jn)*(.85+.3*h21(floor(vec2(a*4.456,c*2.9)))),nr);tT=(vec3(d.y,0.,-d.x)*cos(a*14.)*sign(sin(a*14.))*.5+vec3(d.x,0.,d.y)*(jn-1.)*.6)*smoothstep(60.,14.,dC);rT=.72+.2*rw;}}
      else if(vC.g>vC.r*1.07&&vC.g>vC.b*1.1)oc=mix(vec3(.08,.12,.035),vec3(.15,.18,.06),mc);
      else{oc=L<.3?vec3(.27,.265,.25):L<.52?mix(vec3(.4,.375,.335),vec3(.42,.41,.39),step(.5,hs)):L<.72?mix(vec3(.52,.49,.44),vec3(.5,.5,.485),step(.5,hs)):vec3(.64,.63,.6);oc*=.9+.16*mc;oc*=mix(1.,.86+.28*vn(vW.xz*9.),nr*.8);rT=.8+.18*mc;}diffuseColor.rgb=oc;` }, 'roof');
  for (const o of j.roofs) {
    add(o, rm, (q, b, o) => q.setAttribute('aC', C8(b, o.c, o.n)));
  }
}
function meshes(name, j, b, S, fichier) {
  const g = layer(name); W.mats ??= {};
  const macro = ouverture + `float mc=vn(vW.xz*.09)*.55+vn(vW.xz*.7)*.45;diffuseColor.rgb*=.8+mc*.36;`;
  /* bordures et murets : faces en (longueur, hauteur ou largeur) mètres ; les dessus posés à plat (texture calée sur le monde) gardent la pierre unie */
  const bordure = () => patch(std({ ...S.kerb, roughness: 1 }), { vhead: 'varying vec2 vF;', vbody: 'vF=uv;', head: `varying vec2 vF;uniform float uMou;float mo=0.;vec2 mdx,mdy;${LECTURE}`,
    color: ouverture + `if(uMou>.5){float dM=length(cameraPosition-vW);bool plan=abs(vF.x-vW.x)+abs(vF.y+vW.z)<.05;vec3 b=vec3(0.);float y=vF.y;if(!plan){if(abs(vWN.y)<.3&&y>-.07&&y<.2){b=${bande('bordure')};y+=.06;}else if(y>-.001&&y<.301)b=${bande('chaperon')};}mdx=dFdx(vF);mdy=dFdy(vF);mo=smoothstep(140.,90.,dM);if(b.z>0.&&mo>0.){moulure(b,vec2(vF.x,y),mdx,mdy);diffuseColor.rgb=mix(diffuseColor.rgb,mA.rgb,mo);}else mo=0.;}`,
    rough: `if(mo>0.)roughnessFactor=mix(roughnessFactor,mB.b,mo);`, normal: `if(mo>0.){vec3 nw=normalize(vWN);if(!gl_FrontFacing)nw=-nw;normal=normalize(mix(normal,(viewMatrix*vec4(mRelief(nw,mdx,mdy,1.),0.)).xyz,mo));}` }, 'bordure', moul());
  const sc = k => new THREE.Vector2(k, k), M = m => W.mats[m] ??= ({
    asphalt: () => patch(std({ ...S.asphalt, roughness: 1, normalScale: sc(.8) }), { color: macro + `float us=vn(vW.xz*.23)*.6+vn(vW.xz*1.7)*.4;`, rough: `roughnessFactor*=.78+.3*us;` }, 'asp'), mark: () => patch(std({ color: 0xe9e8e2, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), { color: `float wr=vn(vW.xz*7.)*.6+vn(vW.xz*23.)*.4;diffuseColor.rgb*=.72+wr*.4;` }, 'mark'),
    concrete: () => patch(std({ ...S.concrete, roughness: 1, side: THREE.DoubleSide }), { color: macro }, 'mac'), sidewalk: () => patch(std({ ...S.sidewalk, roughness: 1 }), { color: macro }, 'mac'), brique: () => patch(std({ ...S.brique, roughness: 1 }), { color: macro }, 'mac'), massif: () => patch(std({ color: 0xffffff, roughness: 1 }), { color: ouverture + `float mn=vn(vW.xz*2.1)*.55+vn(vW.xz*13.)*.45;diffuseColor.rgb=mix(vec3(.19,.12,.075),vec3(.075,.12,.035),smoothstep(.36,.6,mn))*(.65+.6*vn(vW.xz*37.));`, normal: `normal=bosse(normal,.03*vn(vW.xz*19.));` }, 'massif'),
    caniveau: () => patch(std({ ...S.kerb, color: 0xd6d3cb, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), { color: macro }, 'mac'), vibreur: () => patch(std({ color: 0xffffff, roughness: .55 }), { vhead: 'varying float vS;', vbody: 'vS=uv.x;', head: 'varying float vS;', color: `float fv=max(fwidth(vS),1e-4),sv=abs(fract(vS*.5)-.5)*2.;diffuseColor.rgb=mix(vec3(.62,.035,.03),vec3(.86,.85,.82),smoothstep(.5-fv,.5+fv,sv))*(.78+.3*vn(vW.xz*5.));` }, 'vibreur'),
    colonne: () => patch(std({ color: 0xe9e6de, roughness: .6, side: THREE.DoubleSide }), { emis: `totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.9,.75)*.16;` }, 'colonne'), lampeorange: () => new THREE.MeshBasicMaterial({ color: new THREE.Color(3.1, 1.15, .22), side: THREE.DoubleSide }),
    tunnelcreme: () => patch(std({ color: 0xe4d8bd, roughness: .5, side: THREE.DoubleSide }), { vhead: 'varying vec2 vF;', vbody: 'vF=uv;', head: 'varying vec2 vF;', color: `vec2 qc=vF*vec2(.42,.72),fw_=max(fwidth(qc),1e-4),fj=abs(fract(qc)-.5);vec2 jv=smoothstep(vec2(.488)-fw_,vec2(.496),fj)*min(vec2(1.),.02/fw_);float jo=clamp(jv.x+jv.y,0.,1.);diffuseColor.rgb*=(vF.y<.35?vec3(.5):vec3(1.))*(1.-.45*jo)*(.9+.16*h21(floor(qc)));`, emis: `totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.82,.55)*.26;` }, 'creme'),
    baie: () => patch(std({ color: 0xffffff, roughness: .8, side: THREE.DoubleSide }), { vhead: 'varying vec2 vF;', vbody: 'vF=uv;', head: 'varying vec2 vF;', color: `float ho=1.55+.05*sin(vF.x*.05);vec3 cie=mix(vec3(.62,.78,.93),vec3(.3,.52,.85),smoothstep(ho,4.6,vF.y)),me=mix(vec3(.03,.2,.33),vec3(.12,.36,.5),smoothstep(.8,ho,vF.y))*(.85+.3*vn(vF*vec2(3.,22.)));float mu=step(.95,vF.y)*step(vF.y,3.9);vec3 vue=vF.y>ho?cie:me;diffuseColor.rgb=mix(vec3(.62,.6,.56),vec3(.02),mu);`, emis: `totalEmissiveRadiance+=mix(vec3(.62,.6,.56)*vec3(1.,.85,.6)*.2,vue*mix(1.05,.03,uNight),mu);` }, 'baie'), kerb: bordure, kerbtop: bordure, paving: () => patch(std({ ...S.paving, roughness: 1 }), { color: macro }, 'mac'),
    steps: () => patch(std({ ...S.concrete, roughness: 1, color: 0xe2d8c8 }), { color: macro }, 'mac'), stone: () => patch(std({ ...S.stone, roughness: 1, side: THREE.DoubleSide }), { color: ouverture }, 'pl'), parapet: () => patch(std({ ...S.stone, roughness: 1, side: THREE.DoubleSide, color: 0xf2eadb }), { color: ouverture }, 'pl'), deck: () => std({ ...S.deck, roughness: 1 }),
    /* esplanade du Casino : grandes dalles de pierre claire polie, posées dans l'axe de la façade */
    parvis: () => patch(std({ color: 0xffffff, roughness: .6 }), { color: ouverture + `vec2 pq=vec2(dot(vW.xz,vec2(-.5522,.8337)),dot(vW.xz,vec2(-.8337,-.5522)));float dC=length(cameraPosition-vW);vec2 pd=pq/vec2(1.2,.6);pd.x+=.5*mod(floor(pd.y),2.);vec2 pf=abs(fract(pd)-.5),pw=fwidth(pd);float pj=max(smoothstep(.5-.005-pw.x,.5-.002,pf.x)*min(1.,.012/pw.x),smoothstep(.5-.01-pw.y,.5-.004,pf.y)*min(1.,.024/pw.y));float pn=vn(vW.xz*.31)*.5+vn(vW.xz*2.7)*.5,ph=h21(floor(pd))-.5,pl=smoothstep(60.,10.,dC);
      diffuseColor.rgb=mix(vec3(.5,.435,.355),vec3(.59,.525,.44),pn)*(1.+ph*.17*smoothstep(140.,30.,dC))*(1.-.42*pj)*(.95+.1*mix(.5,vn(pq*vec2(3.,26.)+ph*9.),pl));`, rough: `roughnessFactor=.42+.3*pn+.12*ph+.25*pj;` }, 'parvis'),
    enduit: () => patch(std({ color: 0xd6cab2, roughness: .95, side: THREE.DoubleSide }), { color: `float eh=dot(vW.xz,vec2(.73,.68));diffuseColor.rgb*=.9+.13*vn(vec2(eh,vW.y)*.55)+.07*vn(vec2(eh,vW.y)*7.);diffuseColor.rgb*=1.-.13*smoothstep(.45,.95,vn(vec2(eh*3.1,vW.y*.22)));` }, 'enduit'),
    voussoir: () => patch(std({ color: 0xcfc4ac, roughness: .9, side: THREE.DoubleSide }), { vhead: 'varying vec2 vF;', vbody: 'vF=uv;', head: 'varying vec2 vF;', color: `float vk=floor(vF.x/.42),vx=abs(fract(vF.x/.42)-.5)*.42;float va=max(fwidth(vF.x),.002);diffuseColor.rgb*=.82+.26*vn(vec2(vk*7.3,3.1))+.1*vn(vF*vec2(9.,11.));diffuseColor.rgb*=1.-.4*smoothstep(.21-.012-va,.21-.004,vx)*min(1.,.02/va);` }, 'voussoir'),
    poteau: () => std({ color: 0x2c3532, metalness: .45, roughness: .5 }),
    grillage: () => patch(std({ color: 0x33403b, side: THREE.DoubleSide, metalness: .45, roughness: .5, transparent: true, depthWrite: false }), { vhead: 'varying vec2 vF;', vbody: 'vF=uv;', head: `varying vec2 vF;float fil(float x,float w){float d=fwidth(x),f=.5-abs(fract(x)-.5);return mix(1.-smoothstep(w*.5-d*.5,w*.5+d*.5,f),w,smoothstep(.35,.9,d));}`, color: `float cadre=max(step(.965,vF.y),step(vF.y,.035));diffuseColor.a=max(cadre,max(fil(vF.x*28.,.13),fil(vF.y*9.,.1)));` }, 'grillage'),
    rail: () => patch(std({ color: 0x4a5055, side: THREE.DoubleSide, metalness: .5, roughness: .5 }), { vhead: 'varying vec2 vF;', vbody: 'vF=uv;', head: 'varying vec2 vF;', color: `if(fract(vF.x*7.)>.2&&vF.y<1.02&&vF.y>.1)discard;` }, 'rail'),
    /* parois : soubassement sombre, panneaux émaillés clairs de 3 × 1,20 m, liseré, béton lisse jusqu'au plafond ; vF = (abscisse, hauteur au-dessus de la route) */
    tunnelwall: () => patch(std({ color: 0xffffff, roughness: .5, side: THREE.DoubleSide }), { vhead: 'varying vec2 vF;', vbody: 'vF=uv;', head: 'varying vec2 vF;float trait(float x,float w){float d=max(fwidth(x),1e-4),f=.5-abs(fract(x)-.5);return clamp((w*.5+d*.5-f)/d,0.,1.)*min(1.,w/d);}',
      color: `float v=vF.y,fv=max(fwidth(v),1e-3),sb=smoothstep(.8+fv,.8-fv,v),bt=smoothstep(3.3-fv,3.3+fv,v),li=smoothstep(3.2-fv,3.2+fv,v)*(1.-bt),pn=1.-max(sb,max(bt,li));
        vec2 q=vec2(vF.x/3.,(v-.8)/1.2);float jv=trait(q.x,.006),jh=trait(q.y,.014)*pn,jo=max(jv*(1.-li),jh);
        vec3 c=vec3(.78,.765,.72)*(.965+.05*h21(floor(q)+3.))*mix(.8,1.,smoothstep(.75,1.7,v))*pn+vec3(.135,.145,.155)*(.9+.2*vn(vF*vec2(.7,5.)))*sb+vec3(.36,.05,.04)*li+vec3(.44,.43,.4)*(.93+.14*vn(vF*vec2(.5,1.6)))*bt;
        diffuseColor.rgb=c*(1.-.5*jo);`, rough: `roughnessFactor=mix(.85,.34+.3*jo,pn);`, emis: `totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.95,.85)*(.2+.035*v);` }, 'tw2'),
    garagewall: () => patch(std({ color: 0xbdbab2, side: THREE.DoubleSide }), { emis: `totalEmissiveRadiance+=diffuseColor.rgb*.22;` }, 'gw'), tunnelceil: () => patch(std({ color: 0xffffff, roughness: .92, side: THREE.DoubleSide }), { vhead: 'varying vec2 vF;', vbody: 'vF=uv;', head: 'varying vec2 vF;', color: `float ok=step(-40.,vF.x),x5=(vF.x-.5)/5.,dx=max(fwidth(x5),1e-4),jt=clamp((.004+dx*.5-(.5-abs(fract(x5)-.5)))/dx,0.,1.)*min(1.,.008/dx)*ok;diffuseColor.rgb=vec3(.2,.197,.19)*(.94+.12*vn(vW.xz*.8))*(1.-.45*jt);`, emis: `totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.93,.82)*(.2+.2*ok*(.5+.5*cos(1.25664*(vF.x-3.))));` }, 'gw3'),
    tunnellight: () => new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.7, 2.0), side: THREE.DoubleSide }), pool: () => patch(std({ color: 0x3fb6cc, roughness: .06 }), { color: `diffuseColor.rgb*=.75+1.1*caustique(vW.xz*1.7,uTime*1.5);`, normal: `normal=bosse(normal,.02*vn(vW.xz*3.+uTime*.6)+.015*vn(vW.xz*5.-uTime*.5));` }, 'pool'),
    balcony: () => std({ color: 0xebe8e1, roughness: .85 }), balglass: () => std({ color: 0xc9d2d2, roughness: .1, metalness: .1, transparent: true, opacity: .26, side: THREE.DoubleSide, depthWrite: false }),
  }[m] || (() => std({ color: 0xff00ff })))();
  for (const o of j) {
    const fait = (b, o) => { const att = q => { q.setAttribute('normal', N8(b, o.nr, o.n)); UV(q, b, o, M(o.m)); }; let L; if (o.l) L = niveaux(b, o, att); else { const q = new THREE.BufferGeometry(); positions(q, new Float32Array(b, o.p, o.n * 3), o.n); att(q); q.setIndex(IX(b, o.ix, o.i)); bounds(q, new Float32Array(b, o.p, o.n * 3), o.n); L = [q]; } return L; };
    const L = fichier ? [] : fait(b, o), me = fichier ? absent(M(o.m), o) : new THREE.Mesh(L[0], M(o.m)); me.receiveShadow = true; me.castShadow = !['mark', 'asphalt', 'sidewalk', 'brique', 'caniveau', 'vibreur', 'massif', 'parvis', 'kerbtop', 'pool', 'tunnellight', 'lampeorange', 'baie', 'balglass', 'kerb', 'grillage'].includes(o.m); Object.assign(me.userData, { m: o.m, G: L.length > 1 ? L : null, S: name === 'balcons' ? [220] : [110, 420], far: { mark: 800, caniveau: 420, vibreur: 900, lampeorange: 900, colonne: 600, kerb: 420, kerbtop: 700, rail: 500, grillage: 320, poteau: 260, steps: 1000, balglass: 700, balcony: 1700, tunnellight: 900 }[o.m] || 0 }); if (o.m === 'mark') me.renderOrder = 1; g.add(me);
    if (fichier) { const u = me.userData; morceau(fichier, o, R => u.far ? Math.min(R, u.far * (o.m === 'tunnellight' ? 1 : Math.min(1, R / 1500))) : R, (b, o) => { u.L = fait(b, o); u.G = u.L.length > 1 ? u.L : null; me.geometry = u.L[u.L.length - 1]; u.ok = true; }, () => rend(me), lisUV(M(o.m))); }
  }
}
/* ================= végétation ================= */
const merge = L => { const p = [], n = [], c = []; for (const [g0, col] of L) { const g = g0.index ? g0.toNonIndexed() : g0; p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) c.push(...col); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); q.setAttribute('kind', new THREE.Float32BufferAttribute(c, 1)); return q; };
function blob(d, sx, sy, sz, cy, am, seed) { const g = new THREE.IcosahedronGeometry(1, d), a = g.attributes.position, v = new THREE.Vector3(), nn = g.attributes.normal; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const k = 1 + am * (Math.sin(v.x * 5 + seed) * Math.cos(v.y * 4.3 + seed * 2) + .7 * Math.sin(v.z * 7.1 + v.x * 3 + seed)); nn.setXYZ(i, v.x, v.y * .9 + .15, v.z); a.setXYZ(i, v.x * k * sx, cy + v.y * k * sy, v.z * k * sz); } return g; }
function trees(idx, b) {
  const g = layer('arbres'), A = new Float32Array(b), tk = (h, r) => { const c = new THREE.CylinderGeometry(r * .6, r, h, 6, 1, true); c.translate(0, h / 2, 0); return c; };
  const palm = (nf = 14, sg = 4, lg = .34) => { const L = [[tk(.86, .1), [0]]]; for (let i = 0; i < nf; i++) { const a = i * 2.4, q = new THREE.PlaneGeometry(lg, 1.5, 1, sg); q.rotateX(-Math.PI / 2); q.translate(0, 0, .78); const p = q.attributes.position; for (let k = 0; k < p.count; k++) { const z = p.getZ(k); p.setY(k, (.12 - i % 3 * .05) * z - .19 * z * z); p.setX(k, p.getX(k) * (1 - z * .45)); } q.rotateY(a); q.translate(0, .88, 0); q.computeVertexNormals(); L.push([q, [1]]); } return merge(L); };
  const crown = (n, y0, y1, w, sr, sy, seed) => { const L = []; let r = seed; const rn = () => (r = (r * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { const a = i * 2.4 + rn(), t = (i + .5) / n, d = w * Math.sqrt(t) * (.75 + rn() * .3), k = 1 - t * .35, g = blob(1, sr * k * (.85 + rn() * .3), sy * k, sr * k * (.85 + rn() * .3), 0, .1, i + seed); g.translate(Math.cos(a) * d, y0 + (y1 - y0) * (1 - t * .8) * (.8 + rn() * .25), Math.sin(a) * d); L.push([g, [1]]); } return L; };
  const near = [merge([[tk(.45, .07), [0]], ...crown(8, .3, .82, .55, .5, .21, 11)]), merge([[tk(.78, .05), [0]], ...crown(9, .7, .9, .68, .46, .085, 23)]), merge([[tk(.5, .06), [0]], ...crown(10, .28, .86, .5, .46, .17, 37)]), palm(), merge([[tk(.62, .05), [0]], ...crown(10, .6, .88, .5, .46, .13, 53)])];
  const far = [merge([[tk(.42, .06), [0]], [blob(1, .9, .4, .9, .55, .12, 1), [1]]]), merge([[tk(.74, .05), [0]], [blob(1, .98, .14, .98, .83, .1, 2), [1]]]), merge([[tk(.4, .055), [0]], [blob(1, .82, .4, .82, .58, .13, 3), [1]]]), palm(10, 2, .42), merge([[tk(.6, .05), [0]], [blob(1, .86, .22, .86, .77, .12, 4), [1]]])];
  const fut = (h, r) => { const c = new THREE.CylinderGeometry(r * .7, r, h + .12, 3, 1, true); c.translate(0, (h - .12) / 2, 0); return [c, [0]]; };      // tronc à trois faces des arbres lointains
  const loin = [[.9, .4, .55], [.98, .14, .83], [.82, .4, .58]].map(([a, b, c], i) => merge([fut(c - b * .6, .065), [blob(0, a, b, a, c, .1, i + 1), [1]]])); loin.push(palm(6, 1, .6), merge([fut(.64, .06), [blob(0, .86, .22, .86, .77, .1, 5), [1]]]));
  const loin2 = [[.9, .4, .55], [.98, .14, .83], [.82, .4, .58]].map(([a, b, c], i) => { const o = new THREE.OctahedronGeometry(1), p = o.attributes.position, n = o.attributes.normal; for (let i = 0; i < p.count; i++) { n.setXYZ(i, p.getX(i), p.getY(i) * .9 + .15, p.getZ(i)); p.setXYZ(i, p.getX(i) * a * 1.08, c + p.getY(i) * b * 1.05, p.getZ(i) * a * 1.08); } return merge(i === 1 ? [fut(.75, .06), [o, [1]]] : [[o, [1]]]); }); loin2.push(loin[3], loin[4]);
  const mk3 = c => patch(std({ side: c ? THREE.DoubleSide : THREE.FrontSide, roughness: 1 }), { vhead: 'attribute float kind;varying float vK;varying vec3 vL;', vbody: 'vK=kind;vL=position;', head: 'varying float vK;varying vec3 vL;',
    color: `float n1=vn(vW.xz*2.3+vW.y*1.9),n2=vn(vec2(vW.x*5.+vW.z*3.,vW.y*5.));float dC=length(cameraPosition-vW),nk=smoothstep(90.,12.,dC),n3=mix(.5,vn(vec2(vW.x*19.+vW.y*11.,vW.z*19.-vW.y*8.))*.6+vn(vec2(vW.x*43.-vW.y*21.,vW.z*43.+vW.y*17.))*.4,nk);if(vK<.5)diffuseColor.rgb=vec3(.17,.125,.09)*(.7+n2*.5);else{vec3 vv=normalize(cameraPosition-vW);float fz=1.-abs(dot(normalize(vWN),vv));if(n2*.4+n1*.2+n3*.4<max(smoothstep(.35,1.,fz)*.72,.3*nk)){@D}diffuseColor.rgb*=(.35+.55*n1+.35*n2+(n3-.2)*.75)*(.62+.5*smoothstep(.1,.95,vL.y));}`.replace('{@D}', c ? 'discard;' : ';') }, c ? 'tree' : 'treeF'), m = mk3(1), mf = mk3(0);
  const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), Sc = new THREE.Vector3(), c = new THREE.Color(); W.treeT = [];
  for (const [k, st, ct] of idx) {
    const by = [[], [], [], [], []]; for (let i = st; i < st + ct; i++) if (!dansPorche(A[i*7], A[i*7+2])) by[A[i * 7 + 5]].push(i); const T = { b: new THREE.Box3(), cx: TX + (k / 100 | 0) * 200 + 100, cz: TZ - (k % 100) * 200 - 100, m: [] };
    by.forEach((L, kd) => {
      if (!L.length) return; const me = new THREE.InstancedMesh(loin[kd], m, L.length); L.forEach((i, n) => { const o = i * 7, h = A[o + 3], r = A[o + 4]; q.setFromAxisAngle(up, (i * 2.399) % 6.283); M4.compose(P.set(A[o], A[o + 1], A[o + 2]), q, Sc.set(r, h, r)); me.setMatrixAt(n, M4); T.b.expandByPoint(P); P.y += h * 1.1; T.b.expandByPoint(P); const v = A[o + 6]; c.setRGB((v / 65536 | 0) / 255, ((v / 256 | 0) & 255) / 255, (v & 255) / 255, THREE.SRGBColorSpace); const l = .3 * c.r + .59 * c.g + .11 * c.b, t = Math.min(.15, Math.max(.06, l * 1.2)); c.lerp(new THREE.Color(.085, .125, .042), .62); const l2 = .3 * c.r + .59 * c.g + .11 * c.b; c.multiplyScalar(t / l2); me.setColorAt(n, c); });
      me.computeBoundingSphere(); me.castShadow = me.receiveShadow = true; me.userData = { kd, far: 4200, G: kd === 3 ? null : [loin[kd], loin2[kd]], S: [700] }; me.material = kd === 3 ? m : mf; g.add(me); T.m.push(me);
    }); T.b.expandByVector(new THREE.Vector3(4, 0, 4)); W.treeT.push(T);
  }
  // autour de la caméra, chaque arbre choisit son niveau de détail ; ces lots sont remplis par arbresProches()
  const lot = (geo, kd, n, c) => { const o = new THREE.InstancedMesh(geo, kd === 3 || c === 0 ? m : mf, n); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.setColorAt(0, new THREE.Color()); o.instanceColor.setUsage(THREE.DynamicDrawUsage); o.count = 0; o.frustumCulled = false; o.receiveShadow = true; g.add(o); return o; };
  W.lots = [near, far, loin, loin.map((g, kd) => loin2[kd] || g)].map((G, l) => G.map((geo, kd) => lot(geo, kd, [900, 5000, 16000, 12000][l], l))); W.lotsO = [far[0], far[1], far[2], near[3], far[4]].map((geo, kd) => { const o = lot(geo, kd, 6000, 1); o.castShadow = true; o.receiveShadow = false; o.visible = false; return o; });
}
/* ================= bateaux ================= */
const LONG_MAX = 10;      // m : seules les petites barques restent à quai, les yachts relevés par le LiDAR ne sont pas dessinés (Infinity pour les revoir)
function boatsM(B) {
  B = B.filter(b => b[2] < LONG_MAX);
  const g = layer('bateaux'); const hull = () => { const s = new THREE.Shape(); s.moveTo(-.5, -.42); s.lineTo(.12, -.5); s.quadraticCurveTo(.36, -.42, .5, 0); s.quadraticCurveTo(.36, .42, .12, .5); s.lineTo(-.5, .42); s.closePath(); const e = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 6 }); e.rotateX(-Math.PI / 2); const p = e.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < .5) { p.setX(i, p.getX(i) * .9 - .02); p.setZ(i, p.getZ(i) * .74); } e.translate(0, -.25, 0); e.computeVertexNormals(); return e; };
  const bx = (l, h, w, x, y) => { const b = new THREE.BoxGeometry(l, h, w); b.translate(x, y, 0); return b; };
  const T = [merge([[hull(), [0]], [bx(.3, .5, .5, -.02, .95), [1]], [bx(.32, .1, .56, -.03, 1.22), [0]]]), merge([[hull(), [0]], [bx(.56, .55, .66, -.1, 1), [1]], [bx(.6, .12, .72, -.12, 1.3), [0]], [bx(.32, .42, .5, -.12, 1.55), [1]], [bx(.36, .1, .56, -.14, 1.8), [0]]]), merge([[hull(), [0]], [bx(.72, .4, .8, -.08, .95), [1]], [bx(.74, .1, .86, -.1, 1.18), [0]], [bx(.54, .38, .66, -.1, 1.42), [1]], [bx(.58, .1, .74, -.12, 1.64), [0]], [bx(.36, .36, .5, -.1, 1.86), [1]], [bx(.4, .08, .56, -.12, 2.06), [0]], [bx(.03, .6, .06, -.14, 2.4), [0]]])];
  const m = patch(std({ roughness: .3 }), { vhead: 'attribute float kind;varying float vK;', vbody: 'vK=kind;', head: 'varying float vK;', color: `if(vK>.5)diffuseColor.rgb=vec3(.03,.04,.05);`, rough: `if(vK>.5)roughnessFactor=.06;`, emis: `if(vK>.5)totalEmissiveRadiance+=vec3(1.,.75,.45)*uNight*.35;` }, 'boat');
  const L = [[], [], []]; for (const b of B) L[b[2] < 15 ? 0 : b[2] < 32 ? 1 : 2].push(b); const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  const TB = []; L.forEach((l, k) => { const C = new Map(); for (const b of l) { const c = Math.floor(b[0] / 200) * 1000 + Math.floor(b[1] / 200); (C.get(c) || C.set(c, []).get(c)).push(b); } for (const t of C.values()) TB.push([t, k]); });   // par carreaux de 200 m
  TB.forEach(([l, k]) => { const me = new THREE.InstancedMesh(T[k], m, l.length); l.forEach((b, i) => { const h = Math.max(.9, b[2] * [.1, .085, .075][k]); q.setFromAxisAngle(up, b[4] + ((b[0] * 7 + b[1]) & 1 ? Math.PI : 0)); M.compose(new THREE.Vector3(b[0], .25, b[1]), q, new THREE.Vector3(b[2], h, Math.max(1.6, b[3]))); me.setMatrixAt(i, M); me.setColorAt(i, c.set(['#f4f5f4', '#f7f7f5', '#eef0ef', '#25344a', '#f2efe6'][(b[0] * 13 | 0) & 3 ? (b[1] | 0) & 1 ? 0 : 1 : k ? 3 : 2])); }); me.castShadow = me.receiveShadow = true; g.add(me); });
}
/* ================= signalisation ================= */
function signsM(S) {
  const g = layer('signalisation'), at = new SignAtlas(aniso), blank = at.get('GRIS'), P = [], N = [], T = [], up = new THREE.Vector3(0, 1, 0), lamps = [], feux = [], bornes = [], barr = [], jardi = []; let balises = []; lisses.push(at.t);
  const quad = (c, r, n, w, h, y, q, d) => { const v = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a, b]) => [c.x + r.x * a * w / 2 + n.x * d, c.y + y + b * h, c.z + r.z * a * w / 2 + n.z * d]), uv = [[q.u0, q.v0], [q.u1, q.v0], [q.u1, q.v1], [q.u0, q.v1]]; for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...v[i]); N.push(n.x, 0, n.z); T.push(...uv[i]); } };
  const pole = (c, h, r = .035) => { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, n = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), t = new THREE.Vector3(-n.z, 0, n.x); quad(c, t.clone().negate(), n, r * 2, h, 0, blank, r); } };
  const Z = { B1: [.68, .68, 2.2], B14: [.68, .68, 2.2], B2a: [.68, .68, 2.2], B2b: [.68, .68, 2.2], B2c: [.68, .68, 2.2], AB4: [.72, .72, 2.1], AB3a: [.78, .78, 2.05], AB25: [.78, .78, 2.05], A3: [.78, .78, 2.05], A3a: [.78, .78, 2.05], K8: [1.1, .5, .75], C12: [.6, .6, 2.2], D21: [1.8, .56, 2.3], EB10: [1.7, .53, 1.6], TUNNEL: [4.2, .7, 0], BUS: [.45, .6, 2], B21: [.72, .72, .75], B21e: [.8, .8, .95], B21g: [.8, .8, .95], B21d: [.8, .8, .95], J5: [.5, .72, .32] };
  for (const k of ['B1', 'B21', 'B21e', 'B21g', 'B21d', 'J5', 'AB3a', 'AB25', 'C12', 'AB4', 'B2a', 'B2b', 'B2c']) at.get(k);      // les plus fréquents d'abord : la planche ne peut pas les refuser
  for (const s of S) {
    const c = new THREE.Vector3(...s.p), n = new THREE.Vector3(Math.sin(s.h), 0, -Math.cos(s.h)), r = new THREE.Vector3(-n.z, 0, n.x).negate(); if (s.k === 'LAMP') { lamps.push(s); continue; } if (s.k === 'BORNE') { bornes.push(s); continue; } if (s.k === 'BARRIERE') { barr.push(s); continue; } if (s.k === 'BALISE') { balises.push(s); continue; } if (s.k === 'JARDI') { jardi.push(s); continue; } if (s.k === 'FEU') { feux.push(s); continue; }
    const z = Z[s.k]; if (!z) continue; const q = at.get(s.k, s.t, s.r); if (!q) continue; quad(c, r, n, z[0], z[1], z[2], q, .05); if (['B1', 'B14', 'AB4', 'B2a', 'B2b', 'B2c', 'AB3a', 'AB25', 'A3', 'A3a', 'B21', 'B21e', 'B21g', 'B21d'].includes(s.k)) quad(c, r.clone().negate(), n.clone().negate(), .1, z[1], z[2], blank, -.04); else quad(c, r.clone().negate(), n.clone().negate(), z[0], z[1], z[2], blank, -.04); if (s.k !== 'TUNNEL') { for (const e of z[0] > 1 ? [-.35, .35] : [0]) solide(s.p[0] + r.x * z[0] * e, s.p[2] + r.z * z[0] * e, s.p[1], .04); if (z[0] > 1) { pole(c.clone().addScaledVector(r, z[0] * .35), z[2] + z[1]); pole(c.clone().addScaledVector(r, -z[0] * .35), z[2] + z[1]); } else pole(c, z[2] + z[1] * .9); }
  }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); const sm = std({ map: at.t, alphaTest: .5, roughness: .5, side: THREE.DoubleSide }); sm.emissiveMap = at.t; sm.emissive = new THREE.Color(0xffffff); sm.emissiveIntensity = .06; const me = new THREE.Mesh(q, sm); me.castShadow = true; me.receiveShadow = true; g.add(me); W.signMat = sm;
  const inst = (geo, mat, L, f = () => 1) => { if (!L.length) return; const m = new THREE.InstancedMesh(geo, mat, L.length), M = new THREE.Matrix4(), e = new THREE.Quaternion(); L.forEach((s, i) => { e.setFromAxisAngle(up, Math.PI - s.h); const k = f(s); M.compose(new THREE.Vector3(...s.p), e, new THREE.Vector3(k, k, k)); m.setMatrixAt(i, M); }); m.computeBoundingSphere(); m.castShadow = true; g.add(m); return m; };
  const cyl = (r0, r1, h, y, x = 0, z = 0, s = 7) => { const c = new THREE.CylinderGeometry(r0, r1, h, s); c.translate(x, y + h / 2, z); return c; }, bx = (w, h, d, x, y, z) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); return b; };
  // axe local : +z = direction de face
  const parCarreau = (geo, mat, L, far, T = 200) => { const by = new Map(); for (const l of L) { const k = Math.floor(l.p[0] / T) * 100 + Math.floor(l.p[2] / T); (by.get(k) || by.set(k, []).get(k)).push(l); } for (const l of by.values()) { const m = inst(geo, mat, l); m.userData.far = far; m.receiveShadow = true; W.lampG.push(m); } }, teint = (pal, o = {}, key = 't') => patch(std(o), { vhead: 'attribute float kind;varying float vK;', vbody: 'vK=kind;', head: 'varying float vK;', color: pal.map((c, i) => `${i ? 'else ' : ''}if(vK<${i}.5)diffuseColor.rgb=vec3(${c.map(v => v.toFixed(3))});`).join(''), rough: o.met ? '' : 'roughnessFactor=mix(roughnessFactor,.35,step(.5,vK)*.0);' }, 'teint' + key);
  const byT = new Map(); for (const l of lamps) { const k = Math.floor(l.p[0] / 200) * 100 + Math.floor(l.p[2] / 200); (byT.get(k) || byT.set(k, []).get(k)).push(l); }
  const mLamp = merge([[cyl(.05, .09, 7.2, 0), [0]], [bx(.07, .07, 1.5, 0, 7.15, .7), [0]], [bx(.24, .1, .6, 0, 7.12, 1.5), [0]], [bx(.2, .03, .5, 0, 7.055, 1.5), [1]]]), lm = patch(std({ color: 0x7d868b, metalness: .4, roughness: .5 }), { vhead: 'attribute float kind;varying float vK;', vbody: 'vK=kind;', head: 'varying float vK;', emis: `if(vK>.5)totalEmissiveRadiance+=vec3(1.,.78,.5)*(.2+uNight*9.);` }, 'lamp'); W.lampG = []; for (const L of byT.values()) { const m = inst(mLamp, lm, L); m.userData.far = 700; W.lampG.push(m); } W.lamps = lamps;
  // balises des tunnels, entre les deux sens : rigides, elles arrêtent la voiture
  // sauf là où deux tunnels jumeaux se rejoignent : une balise à moins de 2,15 m de la ligne médiane ne laisserait plus passer une voiture dans sa file
  { const q = W.graph.filter(e => e.t && e.o && e.l > 1).map(e => e.q), serre = ([x, y, z]) => q.some(q => q.some((b, i) => { if (!i) return false; const a = q[i - 1], dx = b[0] - a[0], dz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1))); return Math.abs(a[1] + (b[1] - a[1]) * t - y) < 1.5 && lg(x - a[0] - dx * t, z - a[2] - dz * t) < 2.15; })); balises = balises.filter(s => !serre(s.p)); W.nBalises = balises.length; }
  parCarreau(merge([[cyl(.11, .13, .04, 0, 0, 0, 10), [1]], [cyl(.045, .05, .74, .04, 0, 0, 9), [0]], [cyl(.052, .052, .1, .5, 0, 0, 9), [2]], [cyl(.052, .052, .1, .65, 0, 0, 9), [2]]]), teint([[.82, .82, .8], [.03, .03, .03], [.85, .2, .02]], { roughness: .45 }, 'balise'), balises, 170);
  // bornes inox à bandes rouges, jardinières, barrières levantes : mêmes proportions partout
  parCarreau(merge([[cyl(.055, .06, .82, 0, 0, 0, 9), [0]], [cyl(.058, .058, .07, .56, 0, 0, 9), [1]], [cyl(.058, .058, .07, .7, 0, 0, 9), [1]], [cyl(.02, .056, .05, .82, 0, 0, 9), [0]]]), teint([[.55, .57, .58], [.62, .03, .03]], { metalness: .35, roughness: .35 }, 'borne'), bornes, 170);
  parCarreau(merge([[bx(1.15, .52, .55, 0, .26, 0), [0]], [bx(1.02, .04, .43, 0, .53, 0), [2]], ...[-.36, 0, .36].map((x, i) => { const b = blob(1, .27, .3, .26, .74, .14, i + 2); b.translate(x, 0, 0); return [b, [1]]; })]), teint([[.5, .47, .42], [.07, .125, .04], [.12, .08, .05]], { roughness: .95 }, 'jardi'), jardi, 320);
  leveesM(barr, g, { bx, cyl, teint, inst });
  inst(merge([[cyl(.05, .06, 3.3, 0), [0]], [bx(.3, .92, .22, 0, 2.75, .1), [0]]]), std({ color: 0x1d2124, roughness: .6 }), feux);
  for (const [L, R] of [[lamps, .09], [bornes, .06], [balises, .06], [feux, .06], [barr, .3]]) for (const s of L) solide(s.p[0], s.p[2], s.p[1], R);
  for (const s of jardi) for (const e of [-.3, 0, .3]) solide(s.p[0] + Math.cos(s.h) * e, s.p[2] + Math.sin(s.h) * e, s.p[1], .28);
  W.feux = feux; const dg = new THREE.CircleGeometry(.1, 14); W.feuM = []; const E = new THREE.Quaternion(), M = new THREE.Matrix4(); const lmA = new THREE.InstancedMesh(dg, new THREE.MeshBasicMaterial({ toneMapped: false }), Math.max(1, feux.length * 3)); feux.forEach((s, i) => { E.setFromAxisAngle(up, Math.PI - s.h); const n = new THREE.Vector3(Math.sin(s.h), 0, -Math.cos(s.h)); s.ph = Math.abs(Math.cos(s.h * 1)) > .7 ? 0 : 1; for (let k = 0; k < 3; k++) { M.compose(new THREE.Vector3(s.p[0] + n.x * .22, s.p[1] + 3.03 - k * .28, s.p[2] + n.z * .22), E, new THREE.Vector3(1, 1, 1)); lmA.setMatrixAt(i * 3 + k, M); lmA.setColorAt(i * 3 + k, new THREE.Color(.05, .05, .05)); } }); lmA.computeBoundingSphere(); g.add(lmA); W.feuL = lmA;
}
/* barrières levantes : coffret gris sur son socle, lecteur de badge, bras blanc à bandes rouges. Le bras se lève à l'approche d'une voiture */
function leveesM(L, g, { bx, cyl, teint, inst }) {
  W.levantes = L.map(s => ({ x: s.p[0], y: s.p[1], z: s.p[2], dx: Math.sin(s.h), dz: -Math.cos(s.h), h: s.h, w: s.w, a: 0, t: 0 })); W.bras = null; if (!L.length) return;
  inst(merge([[cyl(.42, .46, .16, -.06, 0, 0, 14), [2]], [bx(.36, .98, .42, 0, .58, 0), [0]], [bx(.4, .05, .46, 0, 1.09, 0), [1]], [bx(.02, .2, .26, .19, .82, 0), [3]], [cyl(.045, .045, 1.05, 0, 1.7, -.1), [1]], [bx(.2, .3, .24, 1.7, 1.18, -.1), [0]], [bx(.012, .13, .16, 1.807, 1.2, -.1), [1]]]), teint([[.42, .44, .45], [.05, .055, .06], [.6, .58, .54], [.62, .03, .03]], { roughness: .5, metalness: .1 }, 'coffret'), L);
  const b = new THREE.BoxGeometry(.055, .1, 1); b.translate(0, 0, .5); const m = patch(std({ roughness: .45 }), { vhead: 'varying float vZ;', vbody: 'vZ=position.z*length(instanceMatrix[2].xyz);', head: 'varying float vZ;', color: `diffuseColor.rgb=mix(vec3(.86,.86,.84),vec3(.68,.03,.03),step(.62,fract(vZ*.85+.2)));`, emis: `totalEmissiveRadiance+=diffuseColor.rgb*(.05+uNight*.35);` }, 'bras');
  W.bras = new THREE.InstancedMesh(b, m, L.length); W.bras.frustumCulled = false; g.add(W.bras); W.levantes.forEach(poseBras);
}
const _bm = new THREE.Matrix4(), _bq = new THREE.Quaternion(), _be = new THREE.Euler(0, 0, 0, 'YXZ');
function poseBras(b, i) { _bq.setFromEuler(_be.set(-b.a, Math.PI - b.h, 0)); W.bras.setMatrixAt(i, _bm.compose(new THREE.Vector3(b.x + b.dx * .1, b.y + 1, b.z + b.dz * .1), _bq, new THREE.Vector3(1, 1, b.w))); }
/* V : véhicules { x, y, z, v } ; chacun ouvre à une distance qui dépend de sa vitesse, la barrière se referme derrière lui */
export function tickLevantes(dt, V) {
  let mu = false; const L = W.levantes || []; for (let i = 0; i < L.length; i++) { const b = L[i];
    const mx = b.x + b.dx * b.w * .5, mz = b.z + b.dz * b.w * .5; b.t -= dt; for (let k = 0; k < V.length; k++) { const c = V[k], dx = c.x - mx, dz = c.z - mz; if (dx > 35 || dx < -35 || dz > 35 || dz < -35) continue; const d = lg(dx, dz); if (d < 8.5 + Math.min(26, Math.abs(c.v || 0) * 1.9) && Math.abs(c.y - b.y) < 3) { b.t = 1.2; break; } }
    const but = b.t > 0 ? 1.5 : 0, a = b.a + Math.max(-dt * .9, Math.min(dt * 1.9, but - b.a)); if (a !== b.a) { b.a = a; poseBras(b, i); mu = true; }
  } if (mu) W.bras.instanceMatrix.needsUpdate = true;
}
export const phase = (ph, t) => { const c = (t + ph * 16) % 32; return c < 13 ? 2 : c < 16 ? 1 : 0; }; // 2 vert,1 orange,0 rouge
let lastP = -1; export function tickFeux(t) { const k = Math.floor(t * 2); if (k === lastP || !W.feuL) return; lastP = k; const on = [new THREE.Color(1, .06, .03), new THREE.Color(1, .55, .02), new THREE.Color(.05, 1, .35)], off = [new THREE.Color(.09, .01, .01), new THREE.Color(.09, .05, .01), new THREE.Color(.01, .07, .03)]; W.feux.forEach((s, i) => { const p = phase(s.ph, t); for (let j = 0; j < 3; j++) W.feuL.setColorAt(i * 3 + j, (p === j ? on : off)[j]); }); W.feuL.instanceColor.needsUpdate = true; }
/* mer : reflet planaire dosé par le terme de Fresnel, absorption selon la profondeur, éclat du soleil */
function water() {
  const g = layer('mer'), m = new THREE.ShaderMaterial({ transparent: true, uniforms: { tN: { value: waterNormals(des.vagues) }, tMir: U.tMir, mMir: U.mMir, uRefl: U.uRefl, tLamp: U.tLamp, uTime: U.time, uNight: U.night, sd: U.soleil, sc: U.cSoleil, cc: U.cCiel, vInv: U.vInv, vCol: U.vCol },
    vertexShader: `varying vec3 vW;varying vec4 vM;uniform mat4 mMir;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vM=mMir*w;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `varying vec3 vW;varying vec4 vM;uniform sampler2D tN,tMir,tLamp;uniform float uRefl,uTime,uNight;uniform vec3 sd,sc,cc,vCol;uniform float vInv;${NOISE}${VOILE}
    void main(){vec2 p=vW.xz;float t=uTime,dC=length(cameraPosition-vW);vec3 V=(cameraPosition-vW)/dC;
      vec2 a=texture2D(tN,p/11.+vec2(t*.018,t*.012)).xy*2.-1.,b=texture2D(tN,p/37.-vec2(t*.009,-t*.011)).xy*2.-1.,c=texture2D(tN,p/210.+vec2(t*.003)).xy*2.-1.;
      vec2 lq=vec2((p.x+2200.)/4400.,(p.y+2400.)/4800.);bool in_=lq.x>0.&&lq.x<1.&&lq.y>0.&&lq.y<1.;float dep=in_?max(.05,-texture2D(tLamp,lq).g):30.;
      float cal=mix(.35,1.,smoothstep(3.,14.,dep)),k=mix(.34,.1,smoothstep(150.,2600.,dC))*cal;vec2 d=(a*smoothstep(500.,40.,dC)*.8+b+c*1.2)*k;vec3 n=normalize(vec3(d.x,1.5,d.y));
      float F=.02+.98*pow(1.-max(dot(n,V),0.),5.);F=min(F,.96)*mix(1.,.72,smoothstep(300.,1500.,dC));
      vec3 ab=exp(-dep*vec3(.42,.12,.085));vec3 pro=mix(vec3(.006,.06,.115),vec3(.035,.24,.25),ab.g*.8)*(cc*1.2+sc*.14*max(sd.y,0.));
      vec3 R=reflect(-V,n);R.y=abs(R.y);vec3 re=cc*mix(vec3(1.),vec3(.62,.78,1.),smoothstep(0.,.5,R.y));if(uRefl>.5&&vM.w>0.){vec2 u=vM.xy/vM.w*.5+.5+vec2(d.x,d.y*1.6)*.075;re=texture2D(tMir,clamp(u,.002,.998)).rgb;}re=min(re,cc*1.35+.05);
      float sp=pow(max(dot(n,normalize(V+sd)),0.),420.)*9.+pow(max(dot(n,normalize(V+sd)),0.),60.)*.12;
      float ec=in_?smoothstep(.75,.0,dep)*smoothstep(.35,.75,vn(p*1.3+t*.4)+.25*sin(t*.9+vn(p*.2)*6.)):0.;
      vec3 col=mix(pro,re,F)+sc*sp*(.2+.8*F);col=mix(col,(cc*.8+sc*.25*max(sd.y,0.)),ec*.55);
      gl_FragColor=vec4(col,max(clamp(mix(.12,.97,1.-ab.g*.95),0.,1.),max(F,ec*.6)));float fF=voileD(dC*vInv);gl_FragColor=mix(gl_FragColor,vec4(vCol,1.),fF);}` });
  const p = new THREE.PlaneGeometry(60000, 60000); p.rotateX(-Math.PI / 2); const me = new THREE.Mesh(p, m); me.position.y = .18; me.renderOrder = 2; g.add(me);
}
/* ================= niveaux de détail ================= */
export function lod(cam, q = 1) {
  const x = cam.position.x, z = cam.position.z, y = cam.position.y;
  for (const t of W.ter) { const dx = Math.max(0, Math.abs(x - t.cx) - 100), dz = Math.max(0, Math.abs(z - t.cz) - 100); t.d = lg3(dx, dz, Math.max(0, y - 120) * .8); t.k = t.d < 110 * q ? 0 : t.d < 420 * q ? 1 : t.d < 950 * q ? 2 : 3; const g = finesse(t, t.k); if (t.mesh.geometry !== g) t.mesh.geometry = g; }
}
const pose = (o, m, i) => { const n = o.count; if (n >= o.instanceMatrix.count) return; o.instanceMatrix.array.set(m.instanceMatrix.array.subarray(i * 16, i * 16 + 16), n * 16); o.instanceColor.array.set(m.instanceColor.array.subarray(i * 3, i * 3 + 3), n * 3); o.count = n + 1; };
const envoie = L => { for (const o of L) { o.visible = o.count > 0; if (!o.count) continue; for (const [a, s] of [[o.instanceMatrix, 16], [o.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, o.count * s); a.needsUpdate = true; } } };
const av = new THREE.Vector3(), SPH = new THREE.Sphere();
/* massif lointain versé en entier dans le lot commun : un seul ordre de dessin pour tous les massifs de même forme ; faux s'il n'y a plus de place */
const verse = (o, m) => { const n = o.count, c = m.count; if (n + c > o.instanceMatrix.count) return false; o.instanceMatrix.array.set(m.instanceMatrix.array.subarray(0, c * 16), n * 16); o.instanceColor.array.set(m.instanceColor.array.subarray(0, c * 3), n * 3); o.count = n + c; return true; };
export function arbresProches(cam, q = 1, masque = null) {
  q *= reglage.arbres;
  const p = cam.position, R = 330 * q, n2 = (55 * q) ** 2, m2 = (190 * q) ** 2; cam.getWorldDirection(av); const demi = Math.atan(Math.tan(cam.fov * Math.PI / 360) * lg(1, cam.aspect)) + .22; W.arbresNeufs = false; for (const l of W.lots) for (const o of l) o.count = 0;
  for (const T of W.treeT) { const pr = T.b.distanceToPoint(p) < R; T.b.getBoundingSphere(SPH); const D = SPH.center.distanceTo(p), horsVue = D > SPH.radius && SPH.center.sub(p).dot(av) < D * Math.cos(Math.min(Math.PI, demi + Math.asin(SPH.radius / D)));
    for (const m of T.m) { const u = m.userData; u.masque = pr; m.visible = !pr && !u.cache; if (u.cache) continue; if (!pr) { if (m.count < 900 && (horsVue || verse(W.lots[u.G && m.geometry === u.G[1] ? 3 : 2][u.kd], m))) { u.masque = true; m.visible = false; } continue; } if (horsVue) continue; const A = m.instanceMatrix.array, kd = m.userData.kd; for (let i = 0; i < m.count; i++) { const dx = A[i * 16 + 12] - p.x, dy = A[i * 16 + 13] - p.y, dz = A[i * 16 + 14] - p.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 900 && dx * av.x + dy * av.y + dz * av.z < Math.sqrt(d2) * .2) continue; if (d2 > 1600 && masque) { const x = A[i * 16 + 12], z = A[i * 16 + 14], r = lg(A[i * 16], A[i * 16 + 2]) + 1, h = A[i * 16 + 13] + A[i * 16 + 5] * 1.15 + 1; if (masque(x, h, z) && masque(x + r, h, z) && masque(x - r, h, z) && masque(x, h, z + r) && masque(x, h, z - r)) continue; } pose(W.lots[d2 < n2 ? 0 : d2 < m2 ? 1 : 2][kd], m, i); } } }
  for (const l of W.lots) envoie(l);
}
export function arbresOmbre(f, r) {
  for (const o of W.lotsO) o.count = 0; for (const T of W.treeT) { if (Math.abs(T.cx - f.x) > r + 110 || Math.abs(T.cz - f.z) > r + 110) continue; for (const m of T.m) { const A = m.instanceMatrix.array; for (let i = 0; i < m.count; i++) if (Math.abs(A[i * 16 + 12] - f.x) < r && Math.abs(A[i * 16 + 14] - f.z) < r) pose(W.lotsO[m.userData.kd], m, i); } } envoie(W.lotsO);
}
export function setXray(v) { W.xray = v; U.xray.value = v ? 1 : 0; const m = W.terC; m.transparent = v; m.depthWrite = !v; m.needsUpdate = true; for (const t of W.ter) t.mesh.material = v ? W.terC : W.terM; W.layers.mer.visible = !v; W.layers.bateaux.visible = !v && W.want?.bateaux !== false; W.layers.batiments.visible = !v; W.layers.balcons.visible = !v; W.layers.arbres.visible = !v && W.want?.arbres !== false; for (const k of ['tunnelwall', 'garagewall', 'tunnelceil']) if (W.mats[k]) { W.mats[k].emissive.set(v ? (k === 'garagewall' ? 0x4a5a66 : 0xd06a1c) : 0); } }
