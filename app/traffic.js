import { solParking } from './parking_casino.js';
import * as THREE from 'three';
import W, { groundH, phase, blocked, surTrottoir, terrasse } from './world.js';
import { heurte } from './choc.js';
import { lg, lg3 } from './reserve.js';
import { commun } from './quantifie.js';
import * as ia from './ia.js'; import { masque } from './visible.js'; import { portee } from './brume.js'; import { suivis, vise, voitAuto } from './champ.js';
/* ---------- index spatial des voies : altitude, tunnel, sens ---------- */
const CS = 20, H = new Map(), key = (i, j) => i * 10007 + j; let E, adj = [];
export const lens = e => e.L;
/* allure du trafic : multiplie la limitation de vitesse (plafonnée à 50) */
export const allure = { k: 2 };
/* un segment de voie, avec tout ce que voies() en lit, calculé une fois : bouts, tangentes, demi-largeur, trottoir, pente, abscisse */
const segment = (e, k, a, b) => { const A = e.T[k - 1], B = e.T[k], dx = b[0] - a[0], dz = b[2] - a[2], l = lg(dx, dz) || 1e-3; return { e, debut: k === 1 && !!e.p0, fin: k === e.q.length - 1 && !!e.p1, x0: a[0], y0: a[1], z0: a[2], x1: b[0], z1: b[2], Ax: A[0], Az: A[1], Bx: B[0], Bz: B[1], dx, dz, l, h0: a[3], dh: b[3] - a[3], dy: b[1] - a[1], sl: (b[1] - a[1]) / Math.max(.3, l), t0: a[4] || 0, dt: (b[4] || 0) - (a[4] || 0), s0: e.S[k - 1], tx: dx / l, tz: dz / l }; };
export function indexRoads() {
  E = W.graph; E.forEach((e, i) => {
    e.i = i; e.S = [0]; const n = e.q.length, pv = E[i - 1], nx = E[i + 1]; e.p0 = !(pv && pv.w === e.w && pv.b === e.a); e.p1 = !(nx && nx.w === e.w && nx.a === e.b); e.T = [];
    // tangente à chaque sommet, prise de part et d'autre (y compris dans le tronçon voisin de la même voie)
    for (let k = 0; k < n; k++) { const a = k ? e.q[k - 1] : e.p0 ? e.q[0] : pv.q.at(-2), b = k < n - 1 ? e.q[k + 1] : e.p1 ? e.q[n - 1] : nx.q[1], l = lg(b[0] - a[0], b[2] - a[2]) || 1; e.T.push([(b[0] - a[0]) / l, (b[2] - a[2]) / l]); }
    for (let k = 1; k < n; k++) { const a = e.q[k - 1], b = e.q[k]; e.S.push(e.S[k - 1] + lg(b[0] - a[0], b[2] - a[2])); const r = Math.max(a[3], b[3]) + 3.2, g = segment(e, k, a, b); for (let u = Math.floor((Math.min(a[0], b[0]) - r) / CS); u <= Math.floor((Math.max(a[0], b[0]) + r) / CS); u++) for (let v = Math.floor((Math.min(a[2], b[2]) - r) / CS); v <= Math.floor((Math.max(a[2], b[2]) + r) / CS); v++) { const K = key(u, v); (H.get(K) || H.set(K, []).get(K)).push(g); } }
    e.L = e.S.at(-1); (adj[e.a] ??= []).push([e, 1]); (adj[e.b] ??= []).push([e, -1]);
  }); ia.reseau(E, adj);
}
/* voies autour d'un point. L'abscisse est interpolée entre les normales des deux sommets : elle reste continue dans les courbes
   (même formule que pipeline/surface.py, d'où vient la chaussée affichée). */
const voie = () => ({ e: null, d: .1, h: .1, ov: .1, y: .1, s: .1, tx: .1, tz: .1, tr: .1, side: .1, ax: .1, az: .1 }), liste = () => ({ n: 0, l: [] });
/* même recherche, dans une liste R réutilisée d'un appel à l'autre : R.n voies, dans R.l */
function voies(x, z, pad, R) {
  R.n = 0; const L = H.get(key(Math.floor(x / CS), Math.floor(z / CS))); if (!L) return R;
  for (let i = 0; i < L.length; i++) {
    const g = L[i], u = x - g.x0, w = z - g.z0, p = u * g.Ax + w * g.Az, q = (x - g.x1) * g.Bx + (z - g.z1) * g.Bz; if (p < 0 && !g.debut || q > 0 && !g.fin) continue;
    const t = p <= 0 ? 0 : q >= 0 ? 1 : p / (p - q), dx = g.dx, dz = g.dz, px = u - dx * t, pz = w - dz * t, d = lg(px, pz), h = g.h0 + g.dh * t; if (d > h + pad) continue;
    const ov = p < 0 ? -p : q > 0 ? q : 0, r = R.l[R.n] ??= voie(); R.n++;
    r.e = g.e; r.d = d; r.h = h; r.ov = ov; r.y = g.y0 + g.dy * t + (p < 0 ? -g.sl : g.sl) * ov; r.s = g.s0 + g.l * t; r.tx = g.tx; r.tz = g.tz; r.tr = g.t0 + g.dt * t; r.side = px * -dz + pz * dx; r.ax = x - px; r.az = z - pz;
  } return R;
}
export const roadsAt = (x, z, pad = .3) => voies(x, z, pad, liste()).l;
const Rv = liste(), Rs = liste(), Rt = liste(), BY = [];
/* y a-t-il une chaussée ici, à la hauteur y ? */
export function surVoie(x, z, pad, y) { voies(x, z, pad, Rv); for (let i = 0; i < Rv.n; i++) if (Math.abs(Rv.l[i].y - y) < 2.2) return true; return false; }
/* surface praticable à la hauteur y : moyenne des chaussées de ce niveau, pondérée par la proximité de leur axe, donc sans marche
   aux carrefours. Une chaussée l'emporte toujours sur le terrain : dans un tunnel, rien au-dessus ne peut soulever le véhicule. */
const PAD = 1.2;
export const ground = (x, z, y = 1e9) => solParking(x, z, y) || sol(x, z, y, { y: 0, e: null });
/* la même, écrite dans l'objet o fourni par l'appelant (hors chaussée, seuls y et e sont à jour) */
export function sol(x, z, y, o) {
  const g = groundH(x, z), R = voies(x, z, PAD, Rs), n = R.n; if (y > 1e8) { y = g; for (let i = 0; i < n; i++) { const r = R.l[i]; if (!r.e.t && r.d < r.h && r.y > g - 1.5) y = Math.max(y, r.y); } }
  let nb = 0; for (let i = 0; i < n; i++) { const r = R.l[i]; if (Math.abs(r.y - y) > 2.2) continue; let j = 0; while (j < nb && BY[j].e.w !== r.e.w) j++; if (j === nb) BY[nb++] = r; else if (r.d < BY[j].d) BY[j] = r; }      // une voie par rue : la plus proche
  let S = 0, V = 0, b = null; for (let i = 0; i < nb; i++) { const r = BY[i], g1 = Math.min(1, Math.max(0, (2.2 - Math.abs(r.y - y)) / 1.2)), ov = Math.max(.02, 1 - r.ov / (r.h + PAD)), k = 1 - r.d / (r.h + PAD), u = k * k * g1 * g1 * (3 - 2 * g1) * ov * ov; S += u; V += u * r.y; if (r.d < r.h + Math.max(.3, r.tr) && r.ov < r.h + .3 && (!b || r.d - r.h < b.d - b.h)) b = r; }
  // trottoir : 15 cm au-dessus du bord de la chaussée voisine, ou du sol quand elle est plus loin
  let y0 = b ? S > 1e-12 ? V / S : b.y : g; if (b?.e.t) { if (b.d > b.h && b.tr > .2) y0 += .16; } else if ((!b || b.d > b.h) && surTrottoir(x, z)) { const t = terrasse(x, z); y0 = t !== null && (y > 1e7 || Math.abs(t - y) < 7) ? t + .15 : S > 1e-12 ? V / S + .15 : g + .13; } const m = b ? null : W.perron?.(x, z) ?? null; if (m !== null && y > m - 1.2) y0 = m; o.y = y0; if (!b) { o.e = null; return o; } o.e = b.e; o.d = b.d; o.h = b.h; o.ov = b.ov; o.s = b.s; o.tx = b.tx; o.tz = b.tz; o.tr = b.tr; o.side = b.side; o.ax = b.ax; o.az = b.az; return o;
}
/* ramène un point (caméra, véhicule) à l'intérieur du tunnel qui passe à la hauteur y ; m = marge aux parois */
export function dansTunnel(p, y, m) {
  let b = null; voies(p.x, p.z, 7, Rt); for (let i = 0; i < Rt.n; i++) { const r = Rt.l[i]; if (Math.abs(r.y - y) > 3.2) continue; if (!b || r.d - r.h < b.d - b.h) b = r; } if (!b) return null;
  const k = b.d - Math.max(.2, b.h + b.tr - m); if (b.e.t && k > 0) { p.x += (b.ax - p.x) * k / b.d; p.z += (b.az - p.z) * k / b.d; } return b;
}
const at = (e, s, o) => { s = Math.max(0, Math.min(e.L, s)); let k = 1; while (k < e.S.length - 1 && e.S[k] < s) k++; const a = e.q[k - 1], b = e.q[k], l = e.S[k] - e.S[k - 1] || 1e-6, t = (s - e.S[k - 1]) / l; o.x = a[0] + (b[0] - a[0]) * t; o.y = a[1] + (b[1] - a[1]) * t; o.z = a[2] + (b[2] - a[2]) * t; o.tx = (b[0] - a[0]) / l; o.tz = (b[2] - a[2]) / l; o.ty = (b[1] - a[1]) / l; return o; };
/* ---------- véhicule ---------- */
export function carGeo() {
  const L = [], add = (g, k) => { g = g.index ? g.toNonIndexed() : g; L.push([g, k]); };
  const ex = (pts, w, k, bev) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: w - 2 * bev, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 2 }); g.translate(0, 0, -(w - 2 * bev) / 2); g.rotateY(-Math.PI / 2); add(g, k); };
  ex([[-2.0, .27], [2.0, .27], [2.06, .6], [1.95, .78], [1.0, .9], [-1.9, .95], [-2.06, .8]], 1.78, 0, .07); ex([[-1.62, .92], [.98, .9], [.3, 1.36], [-1.0, 1.4]], 1.5, 1, .06); const rf = new THREE.BoxGeometry(1.34, .05, 1.35); rf.translate(0, 1.45, -.34); add(rf, 0);
  for (const [x, z] of [[.81, 1.28], [-.81, 1.28], [.81, -1.28], [-.81, -1.28]]) { const c = new THREE.CylinderGeometry(.33, .33, .24, 20), j = new THREE.CylinderGeometry(.2, .2, .25, 12); j.rotateZ(Math.PI / 2); j.translate(x, .33, z); add(j, 5); c.rotateZ(Math.PI / 2); c.translate(x, .33, z); add(c, 2); }
  for (const s of [1, -1]) { const h = new THREE.BoxGeometry(.36, .13, .05); h.translate(s * .62, .7, 2.1); add(h, 3); const r = new THREE.BoxGeometry(.34, .12, .05); r.translate(s * .64, .8, -2.12); add(r, 4); }
  const P = [], N = [], K = []; for (const [g, k] of L) { P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) K.push(k); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); q.setAttribute('kind', new THREE.Float32BufferAttribute(K, 1)); return q;
}
export function carMat(U) { const m = new THREE.MeshStandardMaterial({ roughness: .28, metalness: .35 }); m.onBeforeCompile = s => { s.uniforms.uNight = U.night; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind;varying float vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=kind;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK;uniform float uNight;').replace('#include <map_fragment>', 'int k=int(vK+.5);if(k==1)diffuseColor.rgb=vec3(.02,.026,.03);if(k==2)diffuseColor.rgb=vec3(.03);if(k==5)diffuseColor.rgb=vec3(.32,.33,.35);if(k==3)diffuseColor.rgb=vec3(.9);if(k==4)diffuseColor.rgb=vec3(.35,.01,.01);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif(k==2)roughnessFactor=.9;if(k==1)roughnessFactor=.05;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif(k==3)totalEmissiveRadiance+=vec3(1.,.95,.8)*(.15+uNight*7.);if(k==4)totalEmissiveRadiance+=vec3(1.,.03,.01)*(.12+uNight*2.2);'); }; m.customProgramCacheKey = () => 'car'; return m; }
/* ---------- modèles du trafic (pipeline/13_voitures) : cinq niveaux de détail. Les deux premiers gardent les textures d'origine
   (une couche par matière), l'habitacle et des vitres transparentes ; les suivants n'ont qu'une couleur par sommet ---------- */
/* sommets en dixièmes de millimètre, comme dans le fichier : position et hauteur du moyeu dans 8 octets */
function dixieme(g, P) { const b = new THREE.InterleavedBuffer(P, 4), v = new THREE.Vector3(), B = new THREE.Box3(); g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('moyeu', new THREE.InterleavedBufferAttribute(b, 1, 3)); g.setAttribute('qPos', commun(0, 0, 0, 1e-4)); for (let i = 0; i < P.length; i += 4) B.expandByPoint(v.set(P[i], P[i + 1], P[i + 2])); B.min.multiplyScalar(1e-4); B.max.multiplyScalar(1e-4); g.boundingBox = B; g.boundingSphere = B.getBoundingSphere(new THREE.Sphere()); }
async function couches(m) {
  const r = await fetch(`modeles/trafic_${m.f}.webp`); if (!r.ok) throw Error(r.status); const im = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), N = 512, D = new Uint8Array(m.couches * N * N * 4), c = new OffscreenCanvas(N, N).getContext('2d', { willReadFrequently: true });
  for (let k = 0; k < m.couches; k++) { c.clearRect(0, 0, N, N); c.drawImage(im, k % 4 * N, (k >> 2) * N, N, N, 0, 0, N, N); D.set(c.getImageData(0, 0, N, N).data, k * N * N * 4); } im.close();
  const t = new THREE.DataArrayTexture(D, N, N, m.couches); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export async function chargeModeles() {
  const [J, B] = await Promise.all([fetch('modeles/trafic.json').then(r => r.json()), fetch('modeles/trafic.bin').then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); })]), TX = await Promise.all(J.map(couches));
  return J.map((m, im) => ({ r: m.r, L: m.L, tex: TX[im], niv: m.niv.map(n => {
    const g = new THREE.BufferGeometry(); if (n.t) {
      const s16 = new THREE.InterleavedBuffer(new Int16Array(B, n.v, n.nv * 12), 12), u8 = new THREE.InterleavedBuffer(new Uint8Array(B, n.v, n.nv * 24), 24), u16 = new THREE.InterleavedBuffer(new Uint16Array(B, n.v, n.nv * 12), 12), P = new Int16Array(n.nv * 4), N = new Int16Array(n.nv * 4), I = new Uint8Array(n.nv * 4), C = new Uint8Array(n.nv * 4), U = new Uint16Array(n.nv * 2);
      for (let i = 0; i < n.nv; i++) { for (let k = 0; k < 4; k++) P[i * 4 + k] = s16.array[i * 12 + k]; for (let k = 0; k < 3; k++) N[i * 4 + k] = s16.array[i * 12 + 4 + k]; I[i * 4] = u8.array[i * 24 + 14]; I[i * 4 + 1] = u8.array[i * 24 + 15]; const rm = u8.array[i * 24 + 19]; I[i * 4 + 2] = rm >> 4; I[i * 4 + 3] = rm & 15; for (let k = 0; k < 3; k++) C[i * 4 + k] = u8.array[i * 24 + 16 + k]; U[i * 2] = u16.array[i * 12 + 10]; U[i * 2 + 1] = u16.array[i * 12 + 11]; }
      dixieme(g, P); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('infos', new THREE.BufferAttribute(I, 4)); g.setAttribute('teinte', new THREE.BufferAttribute(C, 4)); g.setAttribute('uvt', new THREE.Float16BufferAttribute(U, 2)); const X = new Uint32Array(B, n.i, n.ni); g.setIndex(new THREE.BufferAttribute(n.nv < 65536 ? Uint16Array.from(X) : X, 1));
      const v = new THREE.BufferGeometry(); for (const k in g.attributes) v.setAttribute(k, g.attributes[k]); v.setIndex(g.index); g.setDrawRange(0, n.no); v.setDrawRange(n.no, n.ni - n.no); g.userData = { vitres: v }; return g;
    }
    const S = new Int16Array(B, n.v, n.nv * 8), b8 = new Int8Array(B, n.v, n.nv * 16), u8 = new Uint8Array(B, n.v, n.nv * 16), P = new Int16Array(n.nv * 4), N = new Int8Array(n.nv * 4), C = new Uint8Array(n.nv * 4); for (let i = 0; i < n.nv; i++) { for (let k = 0; k < 4; k++) P[i * 4 + k] = S[i * 8 + k]; for (let k = 0; k < 3; k++) N[i * 4 + k] = b8[i * 16 + 8 + k]; for (let k = 0; k < 4; k++) C[i * 4 + k] = u8[i * 16 + 12 + k]; }
    dixieme(g, P); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('teinte', new THREE.BufferAttribute(C, 4)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(B, n.i, n.ni), 1)); return g;
  }) }));
}
/* genres : 0 carrosserie (couleur de la voiture), 1 vitre, 2 pneu, 3 phare, 4 feu arrière, 5 autre. etat = (rotation des roues, freinage + 2 × clignotant (1 gauche, 2 droit), braquage) */
const ROUES = `
#define moyeu (moyeu*1e-4)
attribute vec3 etat;flat varying float vS;vec2 tourne(vec2 p){float c=cos(etat.x),s=sin(etat.x);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
vec2 braque(vec2 p){float c=cos(etat.z),s=sin(etat.z);return vec2(c*p.x+s*p.y,c*p.y-s*p.x);}`;
const ROUES_N = '#include <beginnormal_vertex>\nif(moyeu!=0.){objectNormal.yz=tourne(objectNormal.yz);if(moyeu>0.)objectNormal.xz=braque(objectNormal.xz);}';
const ROUES_P = '#include <begin_vertex>\nif(moyeu!=0.){transformed.yz=tourne(transformed.yz-vec2(uR,moyeu))+vec2(uR,moyeu);if(moyeu>0.){vec2 ax=vec2(sign(transformed.x)*.76,moyeu);transformed.xz=braque(transformed.xz-ax)+ax;}}float sg=floor(etat.y*.5+.01);vS=sg==1.&&transformed.x>.3||sg==2.&&transformed.x<-.3?1.:0.;vF=sg>2.5?-1.:etat.y-2.*sg;';
const CLIGNE = 'if(vF<-.5)totalEmissiveRadiance=vec3(0.);if((k==3||k==4)&&vS>.5)totalEmissiveRadiance=mix(totalEmissiveRadiance,vec3(1.,.3,0.)*2.6,step(.5,fract(uTime*1.45)));';
function matModele(U, rayon) {
  const m = new THREE.MeshStandardMaterial({ roughness: .3, metalness: .25 }); m.onBeforeCompile = s => {
    s.uniforms.uNight = U.night; s.uniforms.uTime = U.time; s.uniforms.uR = { value: rayon };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 teinte;attribute float moyeu;varying vec3 vT;flat varying float vK;flat varying float vF;uniform float uR;
${ROUES}`).replace('#include <beginnormal_vertex>', ROUES_N).replace('#include <begin_vertex>', ROUES_P + 'vT=teinte.rgb/255.;vK=teinte.a;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vT;flat varying float vK;flat varying float vF;flat varying float vS;uniform float uNight,uTime;').replace('#include <color_fragment>', '#include <color_fragment>\nint k=int(vK+.5);vec3 T=vT*vT;if(k>0)diffuseColor.rgb=T;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=k==0?.3:k==1?.05:k==2?.92:k==5?.55:.2;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif(k>0)metalnessFactor=0.;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif(k==3)totalEmissiveRadiance+=vec3(1.,.95,.82)*(.05+T)*(.25+uNight*8.);if(k==4)totalEmissiveRadiance+=vec3(1.,.012,.006)*(.04+max(T.r,.12))*(.12+uNight*1.6+vF*3.2);' + CLIGNE);
  }; m.customProgramCacheKey = () => 'modele'; return m;
}
/* niveaux proches : genre, couche de texture, rugosité et métal par sommet. vitres : passe transparente (genre 6 : glace claire des optiques) */
function matProche(U, rayon, tex, vitres) {
  const m = vitres ? new THREE.MeshStandardMaterial({ roughness: .04, metalness: 0, transparent: true, depthWrite: false }) : new THREE.MeshPhysicalMaterial({ roughness: .3, metalness: 0, clearcoat: 1, clearcoatRoughness: .05, side: THREE.DoubleSide }); m.onBeforeCompile = s => {
    s.uniforms.uNight = U.night; s.uniforms.uTime = U.time; s.uniforms.uR = { value: rayon }; s.uniforms.uTex = { value: tex };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 teinte;attribute vec4 infos;attribute vec2 uvt;attribute float moyeu;varying vec3 vT;varying vec2 vU;varying vec2 vRM;flat varying float vK;flat varying float vC;flat varying float vF;uniform float uR;
${ROUES}`).replace('#include <beginnormal_vertex>', ROUES_N).replace('#include <begin_vertex>', ROUES_P + 'vT=teinte.rgb/255.;vU=uvt;vK=infos.x;vC=infos.y;vRM=infos.zw/15.;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray;uniform sampler2DArray uTex;varying vec3 vT;varying vec2 vU;varying vec2 vRM;flat varying float vK;flat varying float vC;flat varying float vF;flat varying float vS;uniform float uNight,uTime;')
      .replace('#include <color_fragment>', vitres ? '#include <color_fragment>\nint k=int(vK+.5);vec3 T=vT*vT;diffuseColor=k==6?vec4(vec3(.02),.12):vec4(T,.62);' : '#include <color_fragment>\nint k=int(vK+.5);vec3 T=vT*vT;vec4 X=vec4(1.);vec2 dx=dFdx(vU),dy=dFdy(vU);if(vC<254.5)X=textureGrad(uTex,vec3(vU,vC),dx,dy);if(X.a<.45)discard;T*=X.rgb;if(k==2)T=min(T*.5,vec3(.045));if(k>0)diffuseColor.rgb=T;')
      .replace('#include <roughnessmap_fragment>', vitres ? '#include <roughnessmap_fragment>' : '#include <roughnessmap_fragment>\nroughnessFactor=k==0?.34:k==2?.92:k==3||k==4?.12:clamp(vRM.x,.16,1.);').replace('#include <metalnessmap_fragment>', vitres ? '#include <metalnessmap_fragment>' : '#include <metalnessmap_fragment>\nmetalnessFactor=k==0?.12:k==5?vRM.y*.85:0.;')
      .replace('#include <emissivemap_fragment>', vitres ? '#include <emissivemap_fragment>' : '#include <emissivemap_fragment>\nif(k==3)totalEmissiveRadiance+=vec3(1.,.95,.82)*T*(.1+uNight*6.);if(k==4){float r=max(0.,T.r-max(T.g,T.b)*1.15);totalEmissiveRadiance+=vec3(1.,.012,.006)*r*(.12+uNight*1.6+vF*2.6);}' + CLIGNE)
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>').replace('#include <lights_physical_fragment>', vitres ? '#include <lights_physical_fragment>' : '#include <lights_physical_fragment>\nmaterial.clearcoat=k==0?1.:0.;');
  }; m.customProgramCacheKey = () => 'proche' + (vitres ? 1 : 0); return m;
}
/* ombre de contact : tache douce posée sous la caisse, visible même quand la rue est à l'ombre */
export function socle(n, l = .9, L = 2.25) {
  const g = new THREE.PlaneGeometry(2 * l + .7, 2 * L + .7).rotateX(-Math.PI / 2).translate(0, .025, 0), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'varying vec2 v;void main(){v=position.xz;vec4 p=vec4(position,1.);\n#ifdef USE_INSTANCING\np=instanceMatrix*p;\n#endif\ngl_Position=projectionMatrix*modelViewMatrix*p;}', fragmentShader: `varying vec2 v;void main(){vec2 d=abs(v)-vec2(${l.toFixed(2)},${L.toFixed(2)})+.38;float r=length(max(d,0.))+min(max(d.x,d.y),0.);gl_FragColor=vec4(0.,0.,0.,.68*(1.-smoothstep(-.25,.6,r)));}` });
  const o = n ? new THREE.InstancedMesh(g, m, n) : new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 1; if (n) { o.count = 0; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); } return o;
}
const PM = new THREE.Matrix4(), SP = new THREE.Sphere(new THREE.Vector3(), 4);
const SEUILS = [15, 42, 85, 170];      // distances (m) où l'on change de niveau de détail
const niveau = d => { for (let i = 0; i < SEUILS.length; i++) if (d < SEUILS[i]) return i; return -1; };
/* outils et listes de range(), les mêmes à chaque image : voitures visibles (L) et cachées (X), avec leur numéro */
const M = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), one = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3(), Lc = [], Li = [], Xc = [], Xi = [];
const trie = (c, i) => { if (voitAuto(c.x, c.y, c.z)) { Lc.push(c); Li.push(i); } else { Xc.push(c); Xi.push(i); } };
/* ---------- simulation : chaque voiture a son conducteur (ia.js) et suit les sens de circulation du graphe ---------- */
export class Traffic {
  constructor(n, U, modeles) {
    this.n = n; this.champ = new THREE.Frustum(); this.me = new THREE.Group(); this.couleurs = []; const nm = modeles?.length || 1, max = Math.ceil(n / nm) + 12 + Math.ceil(32 / nm);      // 12 : voitures garées (gares) de chaque modèle
    this.gares = [];
    this.V = []; this.O = []; this.G = (modeles || [{ niv: [carGeo()] }]).map((m, im) => {
      const mat = modeles ? matModele(U, m.r) : carMat(U), pr = m.tex && [matProche(U, m.r, m.tex), matProche(U, m.r, m.tex, true)]; const cree = (g, mat) => { const o = new THREE.InstancedMesh(g, mat, max); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.setColorAt(0, new THREE.Color()); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.count = 0; this.me.add(o); return o; };
      return m.niv.map((g, l) => {
        const e = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('etat', e); const v = g.userData.vitres, o = cree(g, v ? pr[0] : mat); o.etat = e;
        if (v) { v.setAttribute('etat', e); const w = cree(v, pr[1]); w.castShadow = false; w.renderOrder = 2; w.instanceMatrix = o.instanceMatrix; w.instanceColor = o.instanceColor; o.vitres = w; o.castShadow = false; } return o;
      });
    });
    // ombre des voitures proches : la coque légère du même modèle, dessinée dans la seule passe d'ombre
    if (modeles) this.G.forEach((L, k) => { const s = L.find(o => !o.vitres && o !== L[2]) || L.at(-1), o = new THREE.InstancedMesh(s.geometry.clone(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), max); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.castShadow = true; o.frustumCulled = false; o.count = 0; o.ombre = true; this.me.add(o); this.O[k] = o; });
    this.socle = socle(max * nm); this.me.add(this.socle); this.rayon = modeles?.map(m => m.r) || [.33]; this.boites = (modeles || [{ niv: [carGeo()] }]).map(m => { const g = m.niv[0]; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; return { L: (b.max.z - b.min.z) / 2 - .04, l: Math.min(.96, (b.max.x - b.min.x) / 2 - .08) }; }); this.C = []; const cols = ['#e8e9ea', '#e8e9ea', '#15171a', '#15171a', '#6d7276', '#a8adb1', '#1e2d4a', '#7a1519', '#c4bba6', '#2b3a33'];
    for (let i = 0; i < n; i++) { this.C.push({ e: null, d: 1, s: 0, v: 0, x: 0, y: 0, z: 0, h: 0, p: 0, m: i % nm, r: 0, f: 0, ph: (i * 1.6180339) % (Math.PI * 2), nd: (i * 2.4142135) % (Math.PI * 2), n: i, allure: () => allure.k }); ia.caractere(this.C[i], i); this.couleurs.push(new THREE.Color(cols[(i * 7 + (i / nm | 0)) % cols.length])); }
    for (const s of W.feux) { let b = null; for (const r of roadsAt(s.p[0], s.p[2], 2.5)) if (Math.abs(r.y - s.p[1]) < 2.5 && (!b || r.d < b.d)) b = r; if (!b) continue; const nx = Math.sin(s.h), nz = -Math.cos(s.h), d = b.tx * nx + b.tz * nz < 0 ? 1 : -1; (b.e.feu ??= []).push({ s: b.s, d, f: s }); }
  }
  /* le point est-il dans le champ de la caméra, sans immeuble ni brouillard devant ? Une voiture n'arrive et ne part que hors de vue. */
  vu(x, y, z, large) { const p = this.cam?.position; if (!p) return true; const d = lg3(x - p.x, y - p.y, z - p.z); if (d > portee() * .96) return false; if (d < (large ? 110 : 70)) return true; SP.radius = large ? 4 + d * .35 : 4; SP.center.set(x, y + .8, z); return this.champ.intersectsSphere(SP) && !masque(x, y + (large ? 4 : 1.6), z); }
  place(c, f, R, saut) {
    for (let t = 0; t < 40; t++) {
      const h = ia.hasard(f, R); if (!h) continue; const [e, d, s] = h, p = at(e, s, {}), D = lg(p.x - f.x, p.z - f.z); if (D > R || D < (saut ? 14 : 60) || !saut && this.vu(p.x, p.y, p.z, true)) continue; if (this.C.some(o => o.e && o !== c && Math.abs(o.x - p.x) < 13 && Math.abs(o.z - p.z) < 13 && Math.abs(o.y - p.y) < 4) || [this.ego, this.police].some(o => o && lg(o.x - p.x, o.z - p.z) < 14)) continue;
      c.hit = null; c.retour = c.att = c.a = 0; c.v = 6; ia.rend(c.P); c.P = null; ia.trace(c, e, d, s, Math.random() * 9 | 0, f, R); if (c.P.X.length < c.u + 12) { c.e = null; continue; } c.v = Math.min(c.P.V[c.u | 0], 14) * .8; c.y = p.y; c.p = 0; ia.roule(c, null, 1e-3, 0, 1); return true;
    } return false;
  }
  corps(c) { const b = this.boites[c.m], s = Math.sin(c.h), k = Math.cos(c.h); return { x: c.x, z: c.z, h: c.h, vx: c.hit ? c.hit.vx : s * c.v, vz: c.hit ? c.hit.vz : k * c.v, w: c.hit?.w || 0, L: b.L, l: b.l, m: b.L * .68, c }; }
  /* la voiture c, percutée, quitte le guidage de sa voie et devient un corps libre */
  lache(c, b) { const h = c.hit ??= { t: 0 }; h.vx = b.vx; h.vz = b.vz; h.w = Math.max(-5, Math.min(5, b.w)); h.t = 0; }
  /* déplace le corps si rien ne le retient (immeuble, paroi de tunnel) */
  pousse(c, dx, dz) { const g = ground(c.x + dx, c.z + dz, c.y); if (!g.e && (blocked(c.x + dx, c.z + dz) || c.tun || Math.abs(g.y - c.y) > .9)) return false; c.x += dx; c.z += dz; return true; }
  /* chocs de la voiture conduite (car : x, z, h, v, vl, w) avec le trafic ; renvoie la violence du choc le plus fort, en m/s */
  percute(car, dt) {
    let fort = 0; this.heurtee = null; for (const c of this.C) {
      if (!c.e || c.new || Math.abs(c.y - car.y) > 2.2 || lg(c.x - car.x, c.z - car.z) > 9) continue; const s = Math.sin(car.h), k = Math.cos(car.h), a = { x: car.x, z: car.z, h: car.h, vx: s * car.v - k * car.vl, vz: k * car.v + s * car.vl, w: car.w || 0, L: car.L || 2.2, l: car.l || .91, m: car.m || 1.6 }, b = this.corps(c), q = heurte(a, b, dt); if (!q) continue;
      if (q.dv > .05) { const v = s * a.vx + k * a.vz, l = -k * a.vx + s * a.vz; car.v = v; if (Math.abs(l) > .5 || Math.abs(a.w) > .5) { car.vl = l; car.w = Math.max(-2.6, Math.min(2.6, a.w)); car.ad = Math.min(car.ad, Math.max(.15, 1 - q.dv / 9)); } if (q.dv > fort) { fort = q.dv; this.heurtee = c; } }
      if (q.dv > .4 || c.hit) this.lache(c, b); else if (q.dv > 0) c.v = Math.max(0, Math.min(c.v, Math.sin(c.h) * b.vx + Math.cos(c.h) * b.vz));
      if (q.p > .01) { const e = q.p - .005, nous = ground(car.x - q.nx * e * .4, car.z - q.nz * e * .4, car.gy), libre = nous.e || !car.e; if (libre && this.pousse(c, q.nx * e * .6, q.nz * e * .6)) { car.x -= q.nx * e * .4; car.z -= q.nz * e * .4; } else if (!this.pousse(c, q.nx * e, q.nz * e) && (ground(car.x - q.nx * e, car.z - q.nz * e, car.gy).e || !car.e)) { car.x -= q.nx * e; car.z -= q.nz * e; } }
    } return fort;
  }
  /* mouvement d'une voiture percutée : pneus en travers, frottement, rebond sur les murs, carambolage, puis retour dans sa voie */
  libre(c, dt) {
    const h = c.hit, s = Math.sin(c.h), k = Math.cos(c.h); let a = h.vx * s + h.vz * k, l = h.vx * k - h.vz * s; const fr = (v, d) => Math.sign(v) * Math.max(0, Math.abs(v) - d * dt); a = fr(a, 3.6); l = fr(l, 7.5); h.w = fr(h.w, 3.2) * Math.exp(-dt * 1.2); h.vx = a * s + l * k; h.vz = a * k - l * s;
    if ((h.vx || h.vz) && !this.pousse(c, h.vx * dt, h.vz * dt)) { h.vx *= -.2; h.vz *= -.2; h.w *= .4; } c.h += h.w * dt; const g = ground(c.x, c.z, c.y); c.tun = !!g.e?.t; c.y += (g.y - c.y) * Math.min(1, dt * 12); c.f = 1; c.v = Math.max(0, a); c.r = (c.r + a * dt / this.rayon[c.m]) % (Math.PI * 2);
    if (g.e && g.e.c < 8) { const d = g.tx * s + g.tz * k; if (c.e !== g.e) { c.e = g.e; c.d = g.e.o ? 1 : d < 0 ? -1 : 1; } c.s = g.s; }
    for (const o of this.C) { if (o === c || !o.e || o.new || Math.abs(o.y - c.y) > 2.2 || lg(o.x - c.x, o.z - c.z) > 9) continue; const A = this.corps(c), B = this.corps(o), q = heurte(A, B, dt); if (!q) continue; if (q.dv > .05) { h.vx = A.vx; h.vz = A.vz; h.w = Math.max(-5, Math.min(5, A.w)); if (q.dv > .4) { this.lache(o, B); this.bruit = Math.max(this.bruit || 0, q.dv); } } if (q.p > .01) this.pousse(c, -q.nx * q.p, -q.nz * q.p); }
    if (lg(h.vx, h.vz) < .08 && Math.abs(h.w) < .05) { h.vx = h.vz = h.w = 0; if ((h.t += dt) > 2.5) { const { x, z, h } = c; c.hit = null; c.v = c.a = c.att = 0; ia.rend(c.P); c.P = null; ia.trace(c, c.e, c.d, c.s, c.ln || 0, this.foyer, this.R); ia.recale(c, x, z, h); c.lat = c.dh = 0; c.retour = .01; } }
  }
  /* nombre de voitures en circulation ; les autres sont mises de côté */
  densite(n) { this.toutes ??= this.C; n = Math.min(n, this.toutes.length); for (const c of this.toutes.slice(n)) { c.e = null; c.hit = null; } this.C = this.toutes.slice(0, n); }
  /* fait place nette autour d'un point : la voiture du joueur vient d'y être posée */
  degage(x, z, r = 11) { for (const c of this.C) if (c.e && lg(c.x - x, c.z - z) < r) { c.e = null; c.hit = null; } }
  /* une image : arrivées et départs hors de vue, décisions (chaque voiture dix fois par seconde, à tour de rôle), puis conduite */
  update(dt, t, f, R) {
    const saut = !this.foyer || lg(f.x - this.foyer.x, f.z - this.foyer.z) > 150 || R > this.R * 1.6; { const o = this.foyer ??= { x: 0, y: 0, z: 0 }; o.x = f.x; o.y = f.y; o.z = f.z; } this.R = R; this.im = (this.im || 0) + 1; if (this.cam) this.champ.setFromProjectionMatrix(PM.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse), this.cam.coordinateSystem, this.cam.reversedDepth);
    let n = saut ? 1e3 : 10; for (const c of this.C) {
      if (c.e) { const d = lg(c.x - f.x, c.z - f.z), loin = d > R * 1.25, coince = c.att > 25 || c.bou > 9 || c.P?.fin && c.v < .5; if (!loin && !coince || !saut && this.vu(c.x, c.y, c.z)) continue; c.e = null; c.hit = null; ia.rend(c.P); c.P = null; c.bou = 0; } if (n-- > 0) this.place(c, f, R, saut);
    }
    if (this.im % 30 === 0) ia.encombre(this.C); const O = this.obst ??= []; O.length = 0; for (const c of this.C) if (c.e) { const b = this.boites[c.m], o = c.obs ??= { c, x: .1, y: .1, z: .1, h: .1, v: .1, L: b.L, l: b.l }; o.x = c.x; o.y = c.y; o.z = c.z; o.h = c.h; o.v = c.hit ? 0 : c.v; O.push(o); }
    for (const E of [this.ego, this.police]) if (E) { const pied = E.yaw !== undefined; O.push({ genre: pied ? 'pieton' : 'joueur', x: E.x, y: E.gy ?? E.y, z: E.z, h: pied ? E.yaw : E.h || 0, v: pied ? 0 : Math.max(0, E.v || 0), L: pied ? .35 : E.L || 2.35, l: pied ? .35 : E.l || .95 }); }
    const pousse = this.pq ??= (c, x, z) => this.pousse(c, x, z); for (let i = 0; i < this.C.length; i++) {
      const c = this.C[i]; if (!c.e) continue; const me = this.boites[c.m], ray = this.rayon[c.m]; if (c.hit) this.libre(c, dt); else {
        if (!c.retour && (c.px !== c.x || c.pz !== c.z)) { const { x, z, h } = c; ia.recale(c, x, z, h); }      // poussée légère du joueur : la voiture garde son nouvel écart
        if ((this.im + i) % 6 === 0) ia.decide(c, me, O, t, f, R); if (c.retour) ia.rejoint(c, dt, pousse, ray); else ia.roule(c, me, dt, t, ray);
      }
    }
  }
  /* juste avant l'image, une fois la caméra en place : les voitures visibles sont rangées en tête de chaque lot (voir champ.js) */
  range(cam) {
    const vue = cam.position, zoom = (this.zoom || 1) / (this.finesse || 1); vise(cam); Lc.length = Li.length = Xc.length = Xi.length = 0;
    const lots = this.lots ??= (() => { const l = [...this.G.flat(), this.socle, ...this.O.filter(Boolean)]; for (const o of [...l]) if (o.vitres) l.push(o.vitres); suivis(l); return l; })(); for (const o of lots) o.count = 0;
    for (let i = 0; i < this.C.length; i++) if (this.C[i].e) trie(this.C[i], i); for (const c of this.gares) if ((!c.parking || vue.y >= c.y - .15 && vue.y < c.y + 3.2) && lg(c.x - vue.x, c.z - vue.z) < Math.min(260, portee())) trie(c, -1);
    for (let k = 0; k < Lc.length; k++) this.pose(Lc[k], Li[k], vue, zoom); for (const o of lots) o.userData.vus = o.count; for (const o of this.O) if (o) o.userData.vus = 0; /* silhouettes d'ombre : jamais dans l'image */ for (let k = 0; k < Xc.length; k++) this.pose(Xc[k], Xi[k], vue, zoom); this.vus = Lc.length;
    for (const g of this.G) for (const o of g) { if (o.vitres && !o.count) o.vitres.count = 0; if (o.count) o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = o.etat.needsUpdate = true; } if (this.socle.count) this.socle.instanceMatrix.needsUpdate = true; for (const o of this.O) if (o?.count) o.instanceMatrix.needsUpdate = true;
  }
  pose(c, i, vue, zoom) {
      eu.set(c.p, c.h, 0); M.compose(P.set(c.x, c.y + .02, c.z), q.setFromEuler(eu), one);
      const g = this.G[c.m], dv = lg3(c.x - vue.x, c.y - vue.y, c.z - vue.z) * zoom * (c.loin || 1), n = g.length > 1 ? niveau(dv) : 0, m = g[n < 0 ? g.length - 1 : Math.min(n, g.length - 1)], j = m.count++; m.setMatrixAt(j, M); m.setColorAt(j, c.couleur || this.couleurs[i]); if (m.vitres) { m.vitres.count = m.count; const s = this.O[c.m]; s.setMatrixAt(s.count++, M); } m.etat.setXYZ(j, c.r, Math.min(.99, c.f) + 2 * c.sig, c.br || 0); if (dv < 170) this.socle.setMatrixAt(this.socle.count++, M);
  }
}
