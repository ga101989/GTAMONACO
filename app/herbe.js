import { dansPorche } from './parking_casino.js';
/* Pelouses procédurales : autour de la caméra, chaque mètre carré classé « végétation » (pipeline/25_herbe.py) reçoit ses touffes. Place, taille,
   teinte et fleurs dépendent seulement des coordonnées : on retrouve la même pelouse en repassant. Rien n'est lu ni gardé au-delà de 45 m. */
import * as THREE from 'three';
import W, { patch, std, groundH, TX, reglage } from './world.js'; import { D } from './ville.js';
const PAS = 6, RAYON = 42, MAX = 7000, FLEURS = 900, NB = 4400 * 4800 / 8, h = (x, z, k) => { let n = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(k, 1274126177); n = Math.imul(n ^ n >>> 13, 1103515245); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
let bits = null, ecart = null, rang = null, L4 = null, fleurs = null, cx = 1e9, cz = 1e9, ck = 0; export const etat = { touffes: 0, ms: 0 };
const vert = (c, r) => c >= 0 && r >= 0 && c < 4400 && r < 4800 && bits[(r * 4400 + c) >> 3] >> (7 - (r * 4400 + c & 7)) & 1;
/* écart entre le sol affiché et groundH dans cette case : les octets suivent l'ordre des cases vertes, `rang` compte celles d'avant par paquets de 32 */
const UN = Uint8Array.from({ length: 256 }, (_, i) => { let n = 0; for (; i; i &= i - 1) n++; return n; }), relief = (c, r) => { const i = r * 4400 + c, o = i >> 3; let n = rang[i >> 5]; for (let k = o & ~3; k < o; k++) n += UN[bits[k]]; return ecart[n + UN[bits[o] >> (8 - (i & 7))]] / 50; };
/* une touffe : sept brins d'un triangle, courbés vers l'extérieur, ou cinq corolles (kind = 2) à poser sur une touffe */
function touffe(fleur) {
  const P = [], K = []; if (!fleur) for (let i = 0; i < 7; i++) { const a = i * 2.4, d = .02 + (i % 3) * .05, x = Math.cos(a) * d, z = Math.sin(a) * d, p = [-Math.sin(a) * .011, Math.cos(a) * .011], e = .05 + (i % 4) * .035, t = .75 + (i * 7 % 5) * .08; P.push(x - p[0], 0, z - p[1], x + p[0], 0, z + p[1], x + Math.cos(a) * e, t, z + Math.sin(a) * e); K.push(0, 0, 1); }
  else for (let i = 0; i < 5; i++) { const a = i * 2.4 + .6, d = .06 + (i % 3) * .06, x = Math.cos(a) * d, z = Math.sin(a) * d, t = .8 + (i * 3 % 5) * .09, s = .009; for (const [u, v] of [[-s, -s], [s, -s], [s, s], [-s, -s], [s, s], [-s, s]]) { P.push(x + u, t, z + v); K.push(2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => +(i % 3 === 1)), 3)); g.setAttribute('kind', new THREE.Float32BufferAttribute(K, 1)); return g;
}
export async function charge() {
  const r = await fetch(D + 'herbe.bin'); if (!r.ok) throw Error('herbe.bin : ' + r.status); { const b = await r.arrayBuffer(); bits = new Uint8Array(b, 0, NB); ecart = new Int8Array(b, NB); rang = new Uint32Array(NB >> 2); let n = 0; for (let i = 0; i < NB; i++) { if (!(i & 3)) rang[i >> 2] = n; n += UN[bits[i]]; } if (n !== ecart.length) throw Error('herbe.bin incomplet'); }
  const m = patch(std({ roughness: 1, side: THREE.DoubleSide }), { vhead: 'attribute float kind;varying float vK;', head: 'varying float vK;', color: 'if(vK<1.5)diffuseColor.rgb*=.5+.75*vK;', normal: 'normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);',
    vbody: 'vK=kind;{vec3 c=instanceMatrix[3].xyz;float dH=length(cameraPosition-c),k=1.-smoothstep(26.,41.,dH),v=sin(uTime*1.7+c.x*.35+c.z*.22)*.6+sin(uTime*3.1+c.x*1.3)*.25;transformed.y*=k;transformed.xz+=vec2(v,v*.6)*min(kind,1.)*.09;vW=(instanceMatrix*vec4(transformed,1.)).xyz;}' }, 'herbe');
  const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.vertexShader = s.vertexShader.replace('attribute float kind;', 'attribute float kind;uniform float uTime;'); };
  const G = W.layers.herbe = new THREE.Group(), lot = (geo, n) => { const me = new THREE.InstancedMesh(geo, m, n); me.setColorAt(0, new THREE.Color()); me.count = 0; me.receiveShadow = true; me.boundingSphere = new THREE.Sphere(); for (const a of [me.instanceMatrix, me.instanceColor]) a.setUsage(THREE.DynamicDrawUsage); G.add(me); return me; };
  const t = touffe(); L4 = [0, 1, 2, 3].map(() => lot(t, MAX)); fleurs = lot(touffe(true), FLEURS); fleurs.frustumCulled = false; G.name = 'herbe'; W.group.add(G);      // quatre quartiers : ceux qui sont derrière la caméra ne sont pas dessinés
}
/* sème autour de p ; ne refait le travail que tous les six mètres. Les plus proches d'abord : si le lot est plein, il manque du lointain */
export function suivre(p, actif) {
  if (!L4) return; const G = W.layers.herbe; const y0 = actif ? groundH(p.x, p.z) : 0; if (!actif || p.y > y0 + 40 || p.y < y0 - 3 || reglage.herbe === 0) { G.visible = false; cx = 1e9; return; } G.visible = true;
  const i = Math.round(p.x / PAS), j = Math.round(p.z / PAS), dens = reglage.herbe ?? 1; if (i === cx && j === cz && ck === dens) return; cx = i; cz = j; ck = dens; const t0 = performance.now(), X = i * PAS, Z = j * PAS; let n = 0; for (const o of [...L4, fleurs]) o.count = 0;
  for (let R = 0; R <= RAYON; R++) for (let c = -R; c <= R; c++) for (let r = -R; r <= R; r += Math.abs(c) === R ? 1 : 2 * R || 1) {
    const d2 = c * c + r * r; if (d2 > RAYON * RAYON) continue; const x0 = Math.floor(X + c), z0 = Math.floor(Z + r), C = x0 - TX, L = z0 + 2400; if (!vert(C, L) || dansPorche(x0+.5,z0+.5)) continue; const N = (d2 < 225 ? 12 : d2 < 700 ? 6 : 2.5) * dens, y = groundH(x0 + .5, z0 + .5), sx = groundH(x0 + 1.5, z0 + .5) - y, sz = groundH(x0 + .5, z0 + 1.5) - y; if (sx * sx + sz * sz > 1) continue; const ec = relief(C, L) - .015;
    const sec = .5 + .5 * Math.sin(x0 * .11 + Math.sin(z0 * .07) * 2), fl = Math.sin(x0 * .23 + 1.7) * Math.sin(z0 * .19 + .4) > .55;      // plaques d'herbe sèche, coins fleuris
    const me = L4[(c < 0 ? 0 : 1) + (r < 0 ? 0 : 2)]; for (let k = 0; k < N && me.count < MAX; k++, n++) { const u = h(x0, z0, k * 3), v = h(x0, z0, k * 3 + 1), w = h(x0, z0, k * 3 + 2), a = w * 6.283, ha = (.1 + .13 * u * (1.3 - v * .6)) * (d2 < 700 ? 1 : 1.25), e = d2 < 700 ? 1.3 : 2.2, ca = Math.cos(a) * e, sa = Math.sin(a) * e, b = .75 + .5 * v, hy = groundH(x0 + u, z0 + v) + ec, met = (o, R, V, B) => { const q = o.count++ * 16, M = o.instanceMatrix.array, K = o.instanceColor.array, p = q / 16 * 3; M[q] = ca; M[q + 2] = -sa; M[q + 5] = ha; M[q + 8] = sa; M[q + 10] = ca; M[q + 15] = 1; M[q + 12] = x0 + u; M[q + 13] = hy; M[q + 14] = z0 + v; K[p] = R; K[p + 1] = V; K[p + 2] = B; };
      met(me, (.115 + .1 * sec) * b, (.175 + .04 * sec) * b, .05 * b); if (fl && w > .8 && d2 < 700 && fleurs.count < FLEURS) met(fleurs, .75, v < .5 ? .72 : .5, v < .5 ? .62 : .06); }
  }
  L4.forEach((o, i) => { o.boundingSphere.center.set(X + (i & 1 ? .5 : -.5) * RAYON, y0, Z + (i & 2 ? .5 : -.5) * RAYON); o.boundingSphere.radius = RAYON * .72 + 14; }); for (const o of [...L4, fleurs]) { o.visible = o.count > 0; for (const [a, s] of [[o.instanceMatrix, 16], [o.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, o.count * s); a.needsUpdate = true; } } etat.touffes = n; etat.ms = performance.now() - t0;
}
