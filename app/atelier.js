/* Atelier de construction des façades modélisées à la main (casino.js, hotels.js) : volumes, murs percés, moulures, colonnes. */
import * as THREE from 'three';
const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const CREME = lin('#e2bf74'), CLAIR = lin('#ecdab0'), OCRE = lin('#d9bd84'), PIERRE = lin('#d8ccb4'), OR = lin('#c79a3e'), VERT = lin('#5f8f7c'), BRONZE = lin('#3f7d68'), ARDOISE = lin('#a19f8a'), NOIR = lin('#14171a'), BOIS = lin('#5a3219'), BLEU = lin('#1d4f8f');
let s0 = 11; const rnd = () => (s0 = (s0 * 16807) % 2147483647) / 2147483647;

/* ---------- petit atelier : faces rangées par matière ---------- */
class Atelier {
  constructor() { this.m = {}; this.f = null; }
  /* place la suite dans un repère { x, y, z, c, s } : axe u = (c, s), axe d = (-s, c) ; dans() en ouvre un, relatif au repère courant, tourné de a vers d */
  dans(u, y, d, a, f) { const F = this.f || { x: 0, y: 0, z: 0, c: 1, s: 0 }, ca = Math.cos(a), sa = Math.sin(a), v = this.f; this.f = { x: F.x + u * F.c - d * F.s, y: F.y + y, z: F.z + u * F.s + d * F.c, c: ca * F.c - sa * F.s, s: ca * F.s + sa * F.c }; f(this); this.f = v; return this; }
  b(n) { return this.m[n] ??= { p: [], n: [], c: [], u: [] }; }
  tri(m, a, b, c, col, ua = [0, 0], ub = [0, 0], uc = [0, 0], na, nb, nc) {
    const B = this.b(m); if (!na) { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], X = c[0] - a[0], Y = c[1] - a[1], Z = c[2] - a[2], n = [y * Z - z * Y, z * X - x * Z, x * Y - y * X], l = Math.hypot(...n); if (l < 1e-9) return; na = nb = nc = n.map(v => v / l); }
    const F = this.f; if (F) { const p = q => [F.x + q[0] * F.c - q[2] * F.s, F.y + q[1], F.z + q[0] * F.s + q[2] * F.c], n = q => [q[0] * F.c - q[2] * F.s, q[1], q[0] * F.s + q[2] * F.c]; a = p(a); b = p(b); c = p(c); na = n(na); nb = n(nb); nc = n(nc); }
    B.p.push(...a, ...b, ...c); B.n.push(...na, ...nb, ...nc); B.c.push(...col, ...col, ...col); B.u.push(...ua, ...ub, ...uc);
  }
  quad(m, a, b, c, d, col, u = [[0, 0], [1, 0], [1, 1], [0, 1]]) { this.tri(m, a, b, c, col, u[0], u[1], u[2]); this.tri(m, a, c, d, col, u[0], u[2], u[3]); }
  boite(m, u0, u1, y0, y1, d0, d1, col, dessous = true) {
    const q = (a, b, c, d) => this.quad(m, a, b, c, d, col); q([u0, y0, d1], [u1, y0, d1], [u1, y1, d1], [u0, y1, d1]); q([u1, y0, d1], [u1, y0, d0], [u1, y1, d0], [u1, y1, d1]); q([u0, y0, d0], [u0, y0, d1], [u0, y1, d1], [u0, y1, d0]); q([u1, y0, d0], [u0, y0, d0], [u0, y1, d0], [u1, y1, d0]); q([u0, y1, d1], [u1, y1, d1], [u1, y1, d0], [u0, y1, d0]); if (dessous) q([u0, y0, d0], [u1, y0, d0], [u1, y0, d1], [u0, y0, d1]);
  }
  /* solide de révolution : profil [rayon, hauteur] de bas en haut ; col peut dépendre de la hauteur */
  tour(m, x, y, z, prof, n, col, k = 1, kz = 1) {
    const f = typeof col === 'function' ? col : () => col, T = [], pt = (r, h, a) => [x + r * k * Math.cos(a), y + h, z + r * k * kz * Math.sin(a)];
    for (let i = 1; i < prof.length; i++) { const [r0, h0] = prof[i - 1], [r1, h1] = prof[i], dr = (r1 - r0) * k, dh = h1 - h0, l = Math.hypot(dr, dh) || 1; T.push([dh / l, -dr / l]); }
    const nl = i => { const a = T[Math.max(0, i - 1)], b = T[Math.min(T.length - 1, i)], dot = a[0] * b[0] + a[1] * b[1]; return dot < .6 ? null : [a[0] + b[0], a[1] + b[1]]; };
    for (let i = 1; i < prof.length; i++) for (let j = 0; j < n; j++) {
      const a = j / n * 2 * Math.PI, b = (j + 1) / n * 2 * Math.PI, [r0, h0] = prof[i - 1], [r1, h1] = prof[i], q = (t, an) => { const s = Math.hypot(t[0], t[1]) || 1; return [Math.cos(an) * t[0] / s, t[1] / s, Math.sin(an) * t[0] / s]; }, n0 = nl(i - 1) || T[i - 1], n1 = nl(i) || T[i - 1], c = f((h0 + h1) / 2, j / n), A = pt(r0, h0, a), B = pt(r0, h0, b), Cc = pt(r1, h1, b), Dd = pt(r1, h1, a);
      if (r0 > 1e-4) this.tri(m, A, Cc, B, c, [j / n, h0], [(j + 1) / n, h1], [(j + 1) / n, h0], q(n0, a), q(n1, b), q(n0, b)); if (r1 > 1e-4) this.tri(m, A, Dd, Cc, c, [j / n, h0], [j / n, h1], [(j + 1) / n, h1], q(n0, a), q(n1, a), q(n1, b));
    }
  }
  /* moulure : profil [saillie, hauteur] poussé le long d'un tracé au sol (de gauche à droite, vide devant), angles en onglet */
  moulure(m, L, prof, col, ferme = false) {
    const n = L.length, N = []; for (let i = 0; i < n; i++) {
      const d = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [-y / l, x / l]; }, a = i || ferme ? d(L[(i + n - 1) % n], L[i]) : null, b = i < n - 1 || ferme ? d(L[i], L[(i + 1) % n]) : null, p = a || b, q = b || a, k = 1 / Math.max(.35, (1 + p[0] * q[0] + p[1] * q[1]) / 1); N.push([(p[0] + q[0]) * k, (p[1] + q[1]) * k]);
    }
    const f = (i, [e, h]) => [L[i][0] + N[i][0] * e, h, L[i][1] + N[i][1] * e]; let s = 0;
    for (let i = 0; i < n - (ferme ? 0 : 1); i++) { const j = (i + 1) % n, l = Math.hypot(L[j][0] - L[i][0], L[j][1] - L[i][1]); for (let k = 1; k < prof.length; k++) this.quad(m, f(i, prof[k - 1]), f(j, prof[k - 1]), f(j, prof[k]), f(i, prof[k]), col, [[s, prof[k - 1][1]], [s + l, prof[k - 1][1]], [s + l, prof[k][1]], [s, prof[k][1]]]); s += l; }
  }
  geometrie(n) { const b = this.m[n], g = new THREE.BufferGeometry(), a = (k, s) => new THREE.BufferAttribute(new Float32Array(b[k]), s); g.setAttribute('position', a('p', 3)); g.setAttribute('normal', a('n', 3)); g.setAttribute('color', a('c', 3)); g.setAttribute('uv', a('u', 2)); return g; }
}

/* ---------- éléments d'architecture ---------- */
const arc = (u, w, y0, y1, n = 14, plat = false) => { const r = w / 2; if (plat) return [[u + r, y0], [u + r, y1], [u - r, y1], [u - r, y0]]; const L = [[u + r, y0]]; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; L.push([u + r * Math.cos(a), y1 - r + r * Math.sin(a)]); } L.push([u - r, y0]); return L; };
/* mur plan percé de baies { u, w, y0, y1, plat, fond } : la profondeur des embrasures donne le relief */
function mur(A, u0, u1, y0, y1, d, col, baies = [], X = p => p, m = 'pierre') {
  const s = new THREE.Shape([[u0, y0], [u1, y0], [u1, y1], [u0, y1]].map(p => new THREE.Vector2(...p))); for (const b of baies) s.holes.push(new THREE.Path(arc(b.u, b.w, b.y0, b.y1, 14, b.plat).map(p => new THREE.Vector2(...p)).reverse()));
  const g = new THREE.ShapeGeometry(s), p = g.attributes.position, i = g.index.array; for (let k = 0; k < i.length; k += 3) A.tri(m, ...[0, 1, 2].map(q => X([p.getX(i[k + q]), p.getY(i[k + q]), d])), col, ...[0, 1, 2].map(q => [p.getX(i[k + q]), p.getY(i[k + q])]));
  for (const b of baies) baie(A, b, d, X);
}
function baie(A, b, d, X = p => p) {
  const L = arc(b.u, b.w, b.y0, b.y1, 14, b.plat), e = b.prof ?? .38, f = d - e, B = b.bord ?? .2, sa = b.saillie ?? .1, cad = b.cadre || CLAIR;
  for (let i = 1; i < L.length; i++) A.quad('pierre', X([...L[i], f]), X([...L[i - 1], f]), X([...L[i - 1], d]), X([...L[i], d]), cad);      // embrasure
  if (!b.y0sol) A.quad('pierre', X([b.u - b.w / 2, b.y0, d]), X([b.u + b.w / 2, b.y0, d]), X([b.u + b.w / 2, b.y0, f]), X([b.u - b.w / 2, b.y0, f]), cad);
  // encadrement saillant
  const E = L.map(([u, y], i) => { const a = L[Math.max(0, i - 1)], c = L[Math.min(L.length - 1, i + 1)]; if (b.plat) return [u + Math.sign(u - b.u) * B, y + (i === 1 || i === 2 ? B : 0)]; const x = c[0] - a[0], z = c[1] - a[1], l = Math.hypot(x, z) || 1; return i === 0 ? [u + B, y] : i === L.length - 1 ? [u - B, y] : [u + z / l * B, y - x / l * B]; });
  for (let i = 1; i < L.length; i++) { A.quad('pierre', X([...L[i - 1], d + sa]), X([...E[i - 1], d + sa]), X([...E[i], d + sa]), X([...L[i], d + sa]), cad); A.quad('pierre', X([...E[i - 1], d + sa]), X([...E[i - 1], d]), X([...E[i], d]), X([...E[i], d + sa]), cad); A.quad('pierre', X([...L[i], d + sa]), X([...L[i], d]), X([...L[i - 1], d]), X([...L[i - 1], d + sa]), cad); }
  if (b.fond) { fond(A, b, L, f, X); return; }
  const cy = b.y1 - b.w / 2; for (let i = 1; i < L.length - 1; i++) A.tri('verre', X([L[0][0], L[0][1], f]), X([...L[i], f]), X([...L[i + 1], f]), [1, 1, 1], ...[L[0], L[i], L[i + 1]].map(p => [(p[0] - b.u) / b.w + .5, (p[1] - b.y0) / (b.y1 - b.y0)]));
  // menuiserie
  const c = b.bois || CLAIR, t = .05, bx = (u0, u1, y0, y1) => { const q = [[u0, y0], [u1, y0], [u1, y1], [u0, y1]].map(p => X([...p, f + .06])); A.quad('pierre', ...q, c); };
  bx(b.u - t, b.u + t, b.y0, b.y1); const yi = b.plat ? b.y0 + (b.y1 - b.y0) * .72 : cy; bx(b.u - b.w / 2, b.u + b.w / 2, yi - t, yi + t); bx(b.u - b.w / 2, b.u - b.w / 2 + .09, b.y0, b.plat ? b.y1 : cy); bx(b.u + b.w / 2 - .09, b.u + b.w / 2, b.y0, b.plat ? b.y1 : cy); bx(b.u - b.w / 2, b.u + b.w / 2, b.y0, b.y0 + .1);
  for (const k of [.36]) bx(b.u - b.w / 2, b.u + b.w / 2, b.y0 + (yi - b.y0) * k - .03, b.y0 + (yi - b.y0) * k + .03);
}
function fond(A, b, L, f, X) { for (let i = 1; i < L.length - 1; i++) A.tri(b.fond, X([L[0][0], L[0][1], f]), X([...L[i], f]), X([...L[i + 1], f]), b.teinte || [1, 1, 1], ...[L[0], L[i], L[i + 1]].map(p => [p[0] * .8, p[1] * .8])); }
const COL = [[.27, 0], [.27, .16], [.31, .2], [.25, .3], [.2, .36], [.21, 1.2], [.175, 3.2], [.19, 3.26], [.17, 3.32], [.29, 3.62], [.3, 3.7]];
function colonne(A, u, y, d, h, r = 1, col = CLAIR) { A.tour('pierre', u, y, d, COL.map(([a, b]) => [a, b < .4 ? b : b > 3.1 ? h - (3.7 - b) : .4 + (b - .4) / 2.7 * (h - 1)]), 12, col, r); A.boite('pierre', u - .32 * r, u + .32 * r, y + h, y + h + .1, d - .32 * r, d + .32 * r, col); }
const BAL = [[.05, 0], [.075, .06], [.045, .14], [.085, .3], [.05, .5], [.075, .56], [.05, .6]];
function balustrade(A, u0, u1, y, d, col = CLAIR, X = null) {
  const n = Math.max(2, Math.round((u1 - u0) / .3)); A.boite('pierre', u0, u1, y, y + .14, d - .15, d + .15, col); A.boite('pierre', u0, u1, y + .74, y + .9, d - .17, d + .17, col); for (let i = 0; i < n; i++) A.tour('pierre', u0 + (i + .5) * (u1 - u0) / n, y + .14, d, BAL, 6, col);
}
const VASE = [[.16, 0], [.2, .08], [.08, .18], [.1, .3], [.3, .62], [.34, .86], [.24, 1.], [.28, 1.08], [.12, 1.2], [.14, 1.34], [.03, 1.62], [0, 1.72]];
const vase = (A, u, y, d, k = 1, col = CLAIR) => A.tour('pierre', u, y, d, VASE.map(([r, h]) => [r, h * k]), 10, col, k);
function toile(w, h, f, rep = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
export { lin, CREME, Atelier, arc, mur, baie, fond, COL, colonne, BAL, balustrade, VASE, vase, CLAIR, OCRE, PIERRE, OR, VERT, BRONZE, ARDOISE, NOIR, BOIS, BLEU, toile, rnd };
