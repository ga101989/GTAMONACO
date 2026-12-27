/* Génération procédurale des équipements de toit. pipeline/23_toits.py donne, pour environ 50 000 objets, la place, la taille, le cap et le
   genre (relevés au laser) ; ici, une petite grammaire en tire les pièces : souche + chaperon + mitrons, climatiseur + pieds + hélice…
   Tout part de la graine de l'objet : le même toit donne toujours le même dessin. Les pièces d'un carreau de 200 m n'existent en mémoire que
   s'il est proche ; elles sont rangées de la plus grande à la plus petite, et `count` s'arrête à ce qui se distingue encore à cette distance. */
import * as THREE from 'three';
import W, { patch, std, reglage } from './world.js'; import { D } from './ville.js';
const PAS = 200, GARDE = 150, C = (...h) => h.map(x => new THREE.Color(x)), T = [];
const ENDUIT = C(0xd9cbb0, 0xcdb796, 0xc9a98a, 0xb9a58c, 0xe0d8c8, 0xa89a88), CUITE = C(0xa8553a, 0x9a4a30, 0xb5674a), METAL = C(0xa9adae, 0x8f9496, 0xc3c5c4), APPAREIL = C(0xdadcd8, 0xc9ccc8, 0xe6e4dc, 0xb4b8b6), VOLUME = C(0xd8d0c0, 0xc8c0b0, 0xe2ded4, 0xb8b2a6), FEUILLE = C(0x3f5a26, 0x4c6b2c, 0x2f4a24, 0x5d7434);
const [NOIR, GRIS, BLANC, VERRE, SOLEIL, EAU, PORTE, TERRE] = C(0x1c1f21, 0x6f7476, 0xeceae4, 0x274a66, 0x081226, 0x1f8fb0, 0x5a5f60, 0x8a6a4c);
/* pièces de base, posées sur y = 0 et de côté 1 : boîte sans dessous, fût à huit pans, boule de feuillage */
const FORMES = () => {
  const b = new THREE.BoxGeometry(1, 1, 1); b.translate(0, .5, 0); b.setIndex([...b.index.array].filter((_, i) => i < 18 || i >= 24)); const c = new THREE.CylinderGeometry(.5, .5, 1, 8, 1, false); c.translate(0, .5, 0);
  const f = new THREE.IcosahedronGeometry(.5, 1), p = f.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .16 * Math.sin(x * 9 + y * 7) * Math.cos(z * 8); p.setXYZ(i, x * k, y * k + .45, z * k); f.attributes.normal.setXYZ(i, x * 2, y * 2, z * 2); } for (const g of [b, c, f]) g.deleteAttribute('uv'); return [b, c, f];
};
/* une pièce : forme, centre du dessous (x le long du cap, z en travers), dimensions, teinte, bascule autour de l'axe x */
let P, o, ca, sa, g; const met = (f, x, y, z, l, h, w, c, t = 0) => {
  const ct = Math.cos(t), st = Math.sin(t), L = P[f], a = [l * ca, 0, l * sa, 0, -h * st * -sa, h * ct, -h * st * ca, 0, w * ct * -sa, w * st, w * ct * ca, 0, o.x + x * ca - z * sa, o.y + y, o.z + x * sa + z * ca, 1], d = [l, h, w].sort((a, b) => b - a); L.push({ a, c, t: Math.sqrt(d[0] * d[1]) });
};
const al = () => (g = Math.imul(g ^ g >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0, ((g ^ g >>> 13) >>> 0) / 4294967296), pris = L => L[al() * L.length | 0], B = 0, F = 1, V = 2;
const REGLES = [
  ({ l, h, w }) => {      // souche de cheminée : maçonnerie et mitrons, ou conduit métallique
    if (l < .85 && al() < .35) { const m = pris(METAL); met(F, 0, -.4, 0, .3, h + .3, .3, m); met(F, 0, h - .02, 0, .46, .07, .46, m); met(F, 0, h - .16, 0, .2, .16, .2, NOIR); return; }
    const e = pris(ENDUIT), n = Math.max(1, Math.min(8, l / (.42 + al() * .12) | 0)), k = al(), c = pris(CUITE); met(B, 0, -.7, 0, l, h + .6, w, e); met(B, 0, h - .1, 0, l + .14, .09, w + .14, k < .5 ? BLANC : e);
    if (k > .82) { for (const s of [-1, 1]) met(B, s * (l / 2 - .08), h - .01, 0, .1, .3, w, e); met(B, 0, h + .29, 0, l + .1, .07, w + .1, c); }      // couronnement à dalle
    else for (let i = 0; i < n; i++) { const x = (i + .5) * l / n - l / 2, r = .2 + al() * .05, q = .28 + al() * .22; met(F, x, h - .01, 0, r, q, r, c); if (al() < .3) met(F, x, h + q, 0, r * 1.5, .05, r * 1.5, pris(METAL)); }
  },
  ({ l, h, w }) => {      // climatiseurs : autant d'appareils que la surface relevée en contient
    const nx = Math.max(1, Math.round(l / 1.3)), nz = Math.max(1, Math.round(w / 1.25)), c = pris(APPAREIL), gros = nx * nz > 1 || h > 1, t = al() < .5 ? 1 : -1;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = (i + .5) * l / nx - l / 2, z = (j + .5) * w / nz - w / 2, a = Math.min(1.15, l / nx - .12), b = gros ? Math.min(1, w / nz - .1) : Math.min(.45, w), k = h * (.88 + al() * .12);
      for (const s of [-1, 1]) met(B, x + s * a * .36, 0, z, .07, .1, b, GRIS); met(B, x, .1, z, a, k - .1, b, c);
      if (gros) { met(F, x, k, z, Math.min(a, b) * .82, .05, Math.min(a, b) * .82, NOIR); met(B, x, .2, z + b / 2, a * .84, (k - .1) * .66, .02, GRIS); } else met(F, x - a * .14, .1 + (k - .1) / 2, z + t * b / 2, Math.min(a, k) * .68, .03, Math.min(a, k) * .68, NOIR, -t * Math.PI / 2); }
    if (al() < .4) met(B, l / 2 + .5, 0, 0, 1.2, .12, .1, GRIS);
  },
  ({ l, h, w }) => {      // cage d'escalier ou machinerie d'ascenseur
    const c = pris(VOLUME), s = al() < .5 ? 1 : -1; met(B, 0, -.4, 0, l, h + .3, w, c); met(B, 0, h - .1, 0, l + .3, .16, w + .3, al() < .5 ? BLANC : c);
    if (h > 2) { met(B, l * (al() - .5) * .5, 0, s * w / 2, .95, 2.02, .06, PORTE); if (l > 3.2) met(B, l * .34, h * .55, s * w / 2, .9, .5, .05, NOIR); } if (l > 2.6 && al() < .7) met(B, l * (al() - .5) * .3, h * .5, -s * w / 2, 1.1, .55, .05, GRIS);
    if (al() < .45) { const x = l * (al() - .5) * .5; met(B, x, h + .06, 0, .95, .72, .42, pris(APPAREIL)); met(F, x - .12, h + .42, .21, .5, .03, .5, NOIR, -Math.PI / 2); }
    if (h > 2.2 && al() < .5) for (const k of [-.2, .2]) met(B, l / 2 + .08, 0, k, .04, h + .7, .04, METAL[0]);      // échelle
  },
  ({ l, h, w }) => { met(V, 0, -.1, 0, l * 1.5, h, w * 1.5, pris(FEUILLE)); if (al() < .5) met(V, l * .5, -.1, w * .3, l, h * .7, w, pris(FEUILLE)); if (al() < .3) met(B, 0, 0, 0, l * 1.1, .4, w * 1.1, pris([BLANC, TERRE, GRIS])); },
  ({ l, h, w }) => {      // piscine de toit : quatre margelles, l'eau un peu plus bas
    for (const s of [-1, 1]) { met(B, s * (l / 2 + .15), 0, 0, .35, h, w + .65, BLANC); met(B, 0, 0, s * (w / 2 + .15), l, h, .35, BLANC); } met(B, 0, 0, 0, l, h - .07, w, EAU); if (l > 3) for (const s of [-.3, .3]) met(F, l / 2 + .1, h, s, .05, .7, .05, METAL[2]);
  },
  ({ l, h }) => {      // sortie de ventilation
    const m = pris(METAL), r = Math.min(.6, Math.max(.28, l * .6)); if (al() < .5) { met(B, 0, -.1, 0, r * 1.5, .3, r * 1.5, GRIS); met(F, 0, .15, 0, r, h - .3, r, m); met(F, 0, h - .16, 0, r * 1.6, .16, r * 1.6, m); } else { met(F, 0, -.1, 0, r, h, r, m); met(F, 0, h - .1, 0, r * .8, .12, r * .8, NOIR); met(F, 0, h + .02, 0, r * 1.35, .05, r * 1.35, m); }
  },
  ({ h }) => {      // antenne : râteau, parabole ou relais
    const m = METAL[1], k = al(); if (k < .5) { met(B, 0, -.2, 0, .05, h + .2, .05, m); met(B, 0, h - .15, 0, 1.3, .03, .03, m); for (let i = 0; i < 6; i++) met(B, i * .22 - .55, h - .15, 0, .02, .02, .75 - i * .07, m); if (al() < .5) met(B, 0, h - .6, 0, .02, .02, .9, m); }
    else if (k < .88) { met(B, 0, -.2, 0, .06, h * .55 + .2, .06, m); const r = .55 + al() * .35; met(F, 0, h * .55, .08, r, .05, r, BLANC, 1.05); met(B, 0, h * .55 + .06, .3, .04, .04, .4, GRIS, .4); }
    else { met(F, 0, -.2, 0, .1, h * 1.3, .1, m); for (const s of [-.28, .28]) met(B, s, h * .45, 0, .2, h * .6, .12, BLANC); met(B, 0, h * .7, 0, .6, .05, .05, m); }
  },
  ({ l: L, w: W }) => {      // panneaux solaires, penchés vers le sud ; une grande surface devient un champ de rangées
    const s = Math.cos(o.a) >= 0 ? 1 : -1, nx = Math.max(1, Math.round(L / 2.1 / 1.1)), nz = Math.max(1, Math.round(W / 2.2)), l = nx > 1 ? L / nx - .05 : L, w = nz > 1 ? 1.65 : W; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = (i + .5) * L / nx - L / 2, z = (j + .5) * W / nz - W / 2;
      met(B, x, .3, z, l, .04, w, METAL[2], -s * .3); met(B, x, .34, z, l - .06, .015, w - .06, SOLEIL, -s * .3); met(B, x, 0, z - s * w * .38, l * .9, .5, .05, GRIS); } },
  ({ l, h, w }) => { met(B, 0, -.1, 0, l, h * .7 + .1, w, pris(VOLUME)); met(B, 0, h * .7, 0, l - .12, .07, w - .12, VERRE); if (l > 2) met(B, 0, h * .7 + .05, 0, .06, .04, w - .1, BLANC); }      // lanterneau
];
let mats, geos;
function monte(t) {
  P = [[], [], []]; for (let i = t.i; i < t.j; i++) { const q = t.d.subarray(i * 8, i * 8 + 8), k = q[7] | 0; o = { x: q[0], y: q[1], z: q[2], a: q[3] }; ca = Math.cos(o.a); sa = Math.sin(o.a); g = Math.imul((q[0] * 20 | 0) ^ (q[2] * 20 | 0) << 12, 0x9e3779b1) ^ (q[7] * 1000 | 0); REGLES[k]({ l: q[4], h: q[5], w: q[6] }); }
  t.m.forEach((me, f) => {
    const L = P[f]; me.userData.ok = !!L.length; if (!L.length) return; L.sort((a, b) => b.t - a.t); const n = L.length, M = new Float32Array(n * 16), K = new Float32Array(n * 3), S = t.t[f] = new Float32Array(n);
    L.forEach((p, i) => { M.set(p.a, i * 16); K[i * 3] = p.c.r; K[i * 3 + 1] = p.c.g; K[i * 3 + 2] = p.c.b; S[i] = p.t; }); me.instanceMatrix = new THREE.InstancedBufferAttribute(M, 16); me.instanceColor = new THREE.InstancedBufferAttribute(K, 3); me.count = n;
  }); t.ok = true;
}
const demonte = t => { t.ok = false; for (const me of t.m) { me.dispose(); me.count = 0; me.visible = me.userData.ok = false; me.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(16), 16); me.instanceColor = null; } };
/* à appeler souvent : un carreau au plus est construit par appel, sauf `tout` (chargement, téléportation) */
export const etat = { pieces: 0, ms: 0 };
export function suivre(p, R, tout, q = 1) {
  let libre = 1; const s = .0021 / (reglage.finesse * Math.max(.6, q)); T.sort((a, b) => a.p - b.p);
  for (const t of T) { const d = t.p = t.b.distanceToPoint(p); if (t.ok && d > R + 2 * GARDE) demonte(t); else if (!t.ok && d < R + GARDE && (tout || libre-- > 0)) { const a = performance.now(); monte(t); etat.ms = performance.now() - a; } if (t.ok) t.m.forEach((me, f) => { const S = t.t[f]; if (!S) return; let a = 0, b = S.length; const v = Math.max(0, d) * s; while (a < b) { const c = a + b >> 1; S[c] >= v ? a = c + 1 : b = c; } me.count = a; }); }
}
export async function charge() {
  const r = await fetch(D + 'toits.bin'); if (!r.ok) throw Error('toits.bin : ' + r.status); const d = new Float32Array(await r.arrayBuffer()), n = d.length / 8; geos = FORMES();
  mats = patch(std({ roughness: .82 }), { color: 'float sl=vn(vW.xz*2.7+vW.y*1.9),fe=0.;diffuseColor.rgb*=.8+.32*sl;if(vColor.g>vColor.r*1.25&&vColor.g>vColor.b*1.5){fe=vn(vW.xz*11.+vW.y*9.);diffuseColor.rgb*=.4+1.1*fe;}', rough: 'if(vColor.b>vColor.r*2.)roughnessFactor=.08;', normal: 'if(fe>0.)normal=bosse(normal,.05*fe);' }, 'toits');
  const cle = i => Math.floor(d[i * 8] / PAS) * 1000 + Math.floor(d[i * 8 + 2] / PAS), G = W.layers.batiments;
  for (let i = 0, j; i < n; i = j) { const k = cle(i), b = new THREE.Box3(), v = new THREE.Vector3(); for (j = i; j < n && cle(j) === k; j++) { const e = Math.max(d[j * 8 + 4], d[j * 8 + 6]) + .8; b.expandByPoint(v.set(d[j * 8] - e, d[j * 8 + 1] - .7, d[j * 8 + 2] - e)); b.expandByPoint(v.set(d[j * 8] + e, d[j * 8 + 1] + d[j * 8 + 5] + 1.6, d[j * 8 + 2] + e)); }
    const S = b.getBoundingSphere(new THREE.Sphere()), t = { i, j, d, b, p: 0, ok: false, t: [], m: geos.map(q => { const me = new THREE.InstancedMesh(q, mats, 1); me.count = 0; me.visible = false; me.castShadow = me.receiveShadow = true; me.boundingSphere = S; me.boundingBox = b; me.userData = { bb: b, ok: false }; G.add(me); return me; }) }; T.push(t); }
}
export const objets = () => T;
