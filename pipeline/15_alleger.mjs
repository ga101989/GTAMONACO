// Allègement des maillages affichés : sommets identiques réunis, triangles inutiles supprimés (zones planes, bandes droites), et niveaux
// lointains qui partagent les mêmes sommets. Écrit app/data/{terrain,roads,buildings,balconies}_l.{bin,json} ; les fichiers d'origine,
// lus par les contrôles 09 à 12, ne changent pas.   node 15_alleger.mjs [noms]
import fs from 'node:fs'; import { fileURLToPath } from 'node:url'; import { MeshoptSimplifier as S } from './outils/meshopt_simplifier.module.js';
await S.ready; const D = fileURLToPath(new URL('../app/data/', import.meta.url)), J = n => JSON.parse(fs.readFileSync(D + n + '.json')), quoi = process.argv.slice(2);
class Sortie { constructor(n) { this.n = n; this.f = fs.openSync(D + n + '.tmp', 'w'); this.o = 0; } ajoute(a) { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), o = this.o; fs.writeSync(this.f, b); this.o += b.length; const r = (4 - this.o % 4) % 4; if (r) { fs.writeSync(this.f, Buffer.alloc(r)); this.o += r; } return o; } fin(j) { fs.closeSync(this.f); fs.renameSync(D + this.n + '.tmp', D + this.n + '.bin'); fs.writeFileSync(D + this.n + '.json', JSON.stringify(j)); console.log(this.n, (this.o / 1e6).toFixed(1), 'Mo'); } }
const lit = (B, o, n, k, T) => new T(B.buffer.slice(B.byteOffset + o, B.byteOffset + o + n * k * T.BYTES_PER_ELEMENT));
/* attributs : { nom: [tableau, composantes] } ; renvoie des sommets uniques et l'index correspondant */
function unir(A, n, I) {
  const mots = Object.values(A).map(([a, k]) => [new Uint32Array(a.buffer, 0, a.byteLength >> 2), a.byteLength / n >> 2]), nb = 1 << Math.ceil(Math.log2(n * 2 + 2)), T = new Int32Array(nb).fill(-1), R = new Uint32Array(n), g = []; 
  for (let i = 0; i < n; i++) { let h = 2166136261; for (const [m, k] of mots) for (let c = 0; c < k; c++) { h = Math.imul(h ^ m[i * k + c], 16777619); h ^= h >>> 13; } h = (h >>> 0) & (nb - 1); for (;;) { const j = T[h]; if (j < 0) { T[h] = i; R[i] = g.length; g.push(i); break; } let e = true; for (const [m, k] of mots) for (let c = 0; c < k && e; c++) if (m[i * k + c] !== m[j * k + c]) e = false; if (e) { R[i] = R[j]; break; } h = (h + 1) & (nb - 1); } }
  const Q = {}; for (const [c, [a, k]] of Object.entries(A)) { const b = new a.constructor(g.length * k); g.forEach((i, j) => { for (let q = 0; q < k; q++) b[j * k + q] = a[i * k + q]; }); Q[c] = [b, k]; } return { A: Q, n: g.length, I: I.map(i => R[i]) };
}
/* niveaux : écarts tolérés en mètres, du plus fin au plus grossier */
function niveaux(m, ecarts, poids, drap, ref = 'nr') {
  const P = m.A.p[0], cs = Object.entries(poids), w = cs.flatMap(([c, p]) => Array(c === 'nr' ? 3 : c === 'mn' ? 1 : m.A[c][1]).fill(p)), X = new Float32Array(m.n * w.length); for (let i = 0; i < m.n; i++) { let o = i * w.length; for (const [c] of cs) { const [a, k] = m.A[c], q = c === 'nr' ? 3 : c === 'mn' ? 1 : k, d = c === 'nr' ? 127 : c === 'mn' ? 255 : 1; for (let j = 0; j < q; j++) X[o++] = a[i * k + j] / d; } }
  let I = m.I; return ecarts.map((e, i) => { if (e > 0) I = S.simplifyWithAttributes(I, P, 3, X, w.length, w.map(v => i ? v * .5 : v), null, 0, e, ['ErrorAbsolute', ...drap, ...(i || ecarts.permis ? ['Permissive'] : [])])[0]; return I; });
}
function ecris(F, m, L) {
  const [R, n] = S.compactMesh(L[0].slice()), o = { n }; for (const [c, [a, k]] of Object.entries(m.A)) { const b = new a.constructor(n * k); for (let i = 0; i < m.n; i++) if (R[i] !== 0xffffffff) for (let q = 0; q < k; q++) b[R[i] * k + q] = a[i * k + q]; o[c] = F.ajoute(b); }
  o.b = n > 65535 ? 1 : 0; o.l = L.map(I => [F.ajoute((o.b ? Uint32Array : Uint16Array).from(I, i => R[i])), I.length]); return o;
}
const bilan = (n, a, L) => console.log('  ' + n.padEnd(12), a / 3e3 | 0, 'k ->', L.map(l => (l / 3e3).toFixed(0) + 'k').join(' / '));
const T0 = Date.now(), veut = n => !quoi.length || quoi.includes(n);
if (veut('terrain')) {
  const j = J('terrain'), B = fs.readFileSync(D + 'terrain.bin'), F = new Sortie('terrain_l'), s = [0, 0, 0, 0, 0], un = (o, e, dr) => { const m = unir({ p: [lit(B, o.p, o.n, 3, Float32Array), 3], nr: [lit(B, o.nr, o.n, 4, Int8Array), 4], mn: [lit(B, o.mn, o.n, 4, Uint8Array), 4] }, o.n, o.b ? lit(B, o.ix, o.i, 1, Uint32Array) : Uint32Array.from(lit(B, o.ix, o.i, 1, Uint16Array))); const cote = m.A.p[0].some((v, i) => i % 3 === 1 && v < 1); return [m, niveaux(m, cote ? e.map(v => Math.min(v, .05)) : e, { nr: .025, mn: .06 }, dr)]; };      // rivage : le trait de côte ne doit pas bouger
  for (const t of j.tiles) { let [m, L] = un(t.h, [.045, .13], ['LockBorder']); s[0] += t.h.i; s[1] += L[0].length; s[5] = (s[5] || 0) + L[1].length; t.h = ecris(F, m, L); s[2] += t.lo.i; [m, L] = un(t.lo, [.12, .8], ['LockBorder']); s[3] += L[0].length; s[4] += L[1].length; t.lo = ecris(F, m, L); }
  for (const t of j.far) { t.p = F.ajoute(lit(B, t.p, t.n, 3, Float32Array)); t.nr = F.ajoute(lit(B, t.nr, t.n, 4, Int8Array)); t.ix = F.ajoute(lit(B, t.ix, t.i, 1, Uint32Array)); } bilan('sol proche', s[0], [s[1], s[5]]); bilan('sol loin', s[2], [s[3], s[4]]); F.fin(j);
}
if (veut('roads')) {
  const F = new Sortie('roads_l'), B = fs.readFileSync(D + 'roads.bin'), s = {}, O = [];
  for (const o of J('roads')) { const m = unir({ p: [lit(B, o.p, o.n, 3, Float32Array), 3], u: [lit(B, o.u, o.n, 2, Float32Array), 2], nr: [lit(B, o.nr, o.n, 4, Int8Array), 4] }, o.n, lit(B, o.ix, o.i, 1, Uint32Array)), fin = o.m === 'mark' || /^tunnel/.test(o.m) ? .006 : .012; const L = niveaux(m, [fin, .07, .3], { nr: .03, u: .02 }, []); const a = s[o.m] ??= [0, 0, 0, 0]; a[0] += o.i; L.forEach((l, i) => a[i + 1] += l.length); O.push({ m: o.m, ...ecris(F, m, L) }); }
  for (const [k, a] of Object.entries(s)) bilan(k, a[0], a.slice(1)); F.fin(O);
}
if (veut('balconies')) {
  const F = new Sortie('balconies_l'), B = fs.readFileSync(D + 'balconies.bin'), O = []; let a = 0, b = [0, 0]; for (const o of J('balconies')) { const m = unir({ p: [lit(B, o.p, o.n, 3, Float32Array), 3], u: [lit(B, o.u, o.n, 2, Float32Array), 2], nr: [lit(B, o.nr, o.n, 4, Int8Array), 4] }, o.n, lit(B, o.ix, o.i, 1, Uint32Array)), L = niveaux(m, [.004, .25], { nr: .02 }, ['Prune']); a += o.i; L.forEach((l, i) => b[i] += l.length); O.push({ m: o.m, ...ecris(F, m, L) }); } bilan('balcons', a, b); F.fin(O);
}
if (veut('buildings')) {
  const F = new Sortie('buildings_l'), j = J('buildings'), B = fs.readFileSync(D + 'buildings.bin'), s = [0, 0, 0, 0]; const W = j.walls.map(o => { const m = unir({ p: [lit(B, o.p, o.n, 3, Float32Array), 3], nr: [lit(B, o.nr, o.n, 4, Int8Array), 4], u: [lit(B, o.u, o.n, 2, Float32Array), 2], a: [lit(B, o.a, o.n, 4, Uint8Array), 4], c: [lit(B, o.c, o.n, 4, Uint8Array), 4], d: [lit(B, o.d, o.n, 1, Float32Array), 1] }, o.n, lit(B, o.ix, o.i, 1, Uint32Array)); s[0] += o.i; s[1] += m.I.length; return ecris(F, m, [m.I]); });
  // les toits sont regroupés par carreaux de 200 m, comme le reste : moins d'appels de dessin
  const G = new Map(); for (const o of j.roofs) { const p = lit(B, o.p, o.n, 3, Float32Array); let x = 0, z = 0; for (let i = 0; i < o.n; i++) { x += p[i * 3]; z += p[i * 3 + 2]; } const k = Math.floor(x / o.n / 220) + '_' + Math.floor(z / o.n / 220); (G.get(k) || G.set(k, []).get(k)).push([o, p]); }
  const R = [...G.values()].map(L => { const n = L.reduce((a, [o]) => a + o.n, 0), c = (T, k, f) => { const r = new T(n * k); let q = 0; for (const [o, p] of L) { r.set(f(o, p), q); q += o.n * k; } return [r, k]; }, m = unir({ p: c(Float32Array, 3, (o, p) => p), nr: c(Int8Array, 4, o => lit(B, o.nr, o.n, 4, Int8Array)), u: c(Float32Array, 2, o => lit(B, o.u, o.n, 2, Float32Array)), c: c(Uint8Array, 4, o => lit(B, o.c, o.n, 4, Uint8Array)), d: c(Float32Array, 1, o => lit(B, o.d, o.n, 1, Float32Array)) }, n, Uint32Array.from({ length: n }, (_, i) => i)); s[2] += n; s[3] += m.n; return ecris(F, m, [m.I]); });
  console.log('  murs', s[0] / 3e3 | 0, 'k | toits', s[2] / 3e3 | 0, 'k triangles,', j.roofs.length, '->', R.length, 'objets, sommets', s[2], '->', s[3]); F.fin({ ...j, walls: W, roofs: R });
}
console.log(((Date.now() - T0) / 1e3).toFixed(0), 's');
