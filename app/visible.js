/* Ce que la caméra ne peut pas voir n'est pas dessiné. Autour de la caméra, 720 rayons parcourent la grille d'occultation (sol et
   immeubles pleins, mailles de 2 m, voir pipeline/14_carte.py) et retiennent la plus forte pente rencontrée à chaque distance : un objet
   dont le sommet reste sous cette ligne d'horizon est caché. Le test se trompe toujours du côté « visible ». */
import * as THREE from 'three';
import W, { TX, groundH, detail, reglage } from './world.js';
import { lg, lg3 } from './reserve.js';
const N = 720, D = (() => { const o = []; for (let d = 6; d < 2700; d += Math.max(2, d * .02)) o.push(d); return o; })(), K = D.length, H = new Float32Array(N * K).fill(-9), CO = new Float32Array(N), SI = new Float32Array(N);
for (let a = 0; a < N; a++) { CO[a] = Math.cos(a / N * 2 * Math.PI); SI[a] = Math.sin(a / N * 2 * Math.PI); }
const KD = new Uint16Array(2801); for (let d = 0, k = 0; d <= 2800; d++) { while (k < K - 1 && D[k + 1] <= d) k++; KD[d] = k; }
const o = { x: 1e9, y: 0, z: 0 }; let ia = 0, L = [], ic = 0;
function rayons(a0, n, R) {
  const c = W.occ, y = o.y + 1.5, KR = Math.min(K, KD[Math.min(2800, R + 60) | 0] + 2); // inutile de lancer les rayons plus loin que le brouillard
  for (let j = 0; j < n; j++) {
    const a = (a0 + j) % N, sx = SI[a], cz = CO[a]; let m = -9; for (let k = 0, i = a * K; k < KR; k++, i++) { const d = D[k], u = (o.x + sx * d - TX) >> 1, v = (o.z + cz * d + 2400) >> 1; if (u >= 0 && v >= 0 && u < 2200 && v < 2400) { const t = (c[v * 2200 + u] / 50 - 50 - y) / d; if (t > m) m = t; } H[i] = m; }
  }
}
function cache(b) {
  const x0 = b.min.x - o.x, x1 = b.max.x - o.x, z0 = b.min.z - o.z, z1 = b.max.z - o.z, dx = x0 > 0 ? x0 : x1 < 0 ? -x1 : 0, dz = z0 > 0 ? z0 : z1 < 0 ? -z1 : 0, dn = lg(dx, dz); if (dn < 30) return false;
  const k = KD[Math.min(2800, dn - 8) | 0], h = b.max.y - o.y, df = lg(Math.max(-x0, x1), Math.max(-z0, z1)), t = Math.max(h / dn, h / df); if (t > 4) return false;
  const ac = Math.atan2((x0 + x1) / 2, (z0 + z1) / 2); let lo = 9, hi = -9; for (const x of [x0, x1]) for (const z of [z0, z1]) { let a = Math.atan2(x, z) - ac; a = a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a; if (a < lo) lo = a; if (a > hi) hi = a; }
  const f = N / 2 / Math.PI, a0 = Math.floor((ac + lo) * f) - 1, a1 = Math.ceil((ac + hi) * f) + 1; for (let a = a0; a <= a1; a++) if (H[((a % N) + N) % N * K + k] < t) return false; return true;
}
/* un point est-il caché à la caméra par un immeuble ou une colline ? (rayons du dernier tri ; dans le doute : non) */
export function masque(x, y, z) { if (mode !== 'H') return false; const dx = x - o.x, dz = z - o.z, d = lg(dx, dz); if (d < 30) return false; return H[((Math.round(Math.atan2(dx, dz) / 2 / Math.PI * N) % N) + N) % N * K + KD[Math.min(2800, d - 8) | 0]] > (y - o.y) / d; }
/* tous les objets fixes, avec leur boîte ; ceux qui touchent à un tunnel restent dessinés à moins de 450 m (on les voit par l'entrée) */
export function preparer() {
  const add = (m, b, n) => { m.userData.b = b; m.userData.couche = n; m.userData.cache = false; L.push(m); }, B = m => m.userData.bb || m.geometry.boundingBox, tun = new Set(), cle = b => ((b.min.x + b.max.x) / 400 | 0) + '_' + ((b.min.z + b.max.z) / 400 | 0), V = W.layers.voirie.children;
  for (const m of V) if (/^tunnel/.test(m.userData.m)) tun.add(cle(B(m)));
  for (const t of W.ter) add(t.mesh, B(t.mesh), 'terrain'); for (const m of W.farMeshes) add(m, B(m), 'terrain');
  for (const n of ['batiments', 'balcons', 'divers', 'place']) for (const m of W.layers[n]?.children || []) add(m, B(m), n);
  for (const m of V) { add(m, B(m), 'voirie'); m.userData.tun = tun.has(cle(B(m))); }
  for (const T of W.treeT) for (const m of T.m) add(m, T.b, 'arbres');
  for (const m of W.lampG) { m.computeBoundingBox(); add(m, m.boundingBox, 'signalisation'); }
  for (const m of W.layers.bateaux?.children || []) { m.computeBoundingBox(); add(m, m.boundingBox, 'bateaux'); }
  W.group.updateMatrixWorld(true); for (const m of W.layers.extras.children) if (m.isMesh) { if (m.isInstancedMesh) m.computeBoundingBox(); else m.geometry.computeBoundingBox(); add(m, (m.isInstancedMesh ? m : m.geometry).boundingBox.clone().applyMatrix4(m.matrixWorld), 'extras'); }
  W.group.updateMatrixWorld = () => { };      // rien ne bouge dans le décor
}
/* à chaque image : un huitième des rayons et des objets, ou tout d'un coup après un saut de caméra */
let mode = '';
export function trier(cam, q, under, tout, R = 30000) {
  const p = cam.position, kf = Math.max(.35, Math.min(1, R / 1500)) * Math.max(.75, reglage.finesse), kd = q * detail(R), /* brouillard proche : petits détails et finesse s'arrêtent plus tôt, on ne les distingue plus */ md = under ? 'T' : U0(); let n = 90, c = Math.ceil(L.length / 8); if (tout || md !== mode || lg(p.x - o.x, p.z - o.z) > 14 || Math.abs(p.y - o.y) > 4) { n = N; c = L.length; ia = 0; } mode = md;
  if (n === N || ia === 0) { o.x = p.x; o.y = p.y; o.z = p.z; } if (md === 'H') rayons(ia, n, R); ia = (ia + n) % N;
  for (let i = 0; i < c; i++) { const m = L[ic]; ic = (ic + 1) % L.length; const u = m.userData, b = u.b, d = u.d = b.distanceToPoint(p); let v = u.ok !== false && d < R && (!u.far || d < u.far * q * (u.m === 'tunnellight' ? 1 : kf)); // au-delà de R, le brouillard cache tout
    if (v && md === 'T') v = d < (u.couche === 'voirie' ? 700 : 900); else if (v && md === 'H' && !(u.tun && d < 450)) v = !cache(b); if (u.couche === 'arbres' && u.cache === v) W.arbresNeufs = true; u.cache = !v; m.visible = v && !u.masque; if (v && u.G) { let k = 0; while (k < u.S.length && d > u.S[k] * kd) k++; if (m.geometry !== u.G[k]) m.geometry = u.G[k]; } }
}
/* dessin du plus proche au plus lointain : un pixel déjà couvert n'est pas recalculé (les maillages du décor ont tous la même origine, le tri d'origine ne les distingue pas) */
export const ordre = (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || (a.object.userData.d || 0) - (b.object.userData.d || 0) || a.material.id - b.material.id || a.z - b.z || a.id - b.id;
const U0 = () => W.xray || trier.non ? 'X' : 'H';
export const liste = () => L;
/* la mer est-elle visible dans le champ ? (sinon, pas de reflet à calculer) */
export function voitMer(cam, dir, R = 1e9) {
  const a = Math.atan2(dir.x, dir.z) / 2 / Math.PI * N, y = -o.y; for (let i = -84; i <= 84; i += 4) { const j = ((Math.round(a) + i) % N + N) % N; for (let k = 0; k < K; k += 3) { const d = D[k]; if (d > R * .8) break; if (y / d >= H[j * K + k] - .004 && groundH(o.x + SI[j] * d, o.z + CO[j] * d) < -.2) return true; } } return false;
}
