/* Le conducteur des voitures du trafic. Trois étages :
   1. l'itinéraire : une ligne continue tracée d'avance dans la bonne voie, d'une rue à l'autre, sans jamais viser une impasse ;
   2. la trajectoire : cette ligne arrondie aux carrefours, avec en chaque point la vitesse que le virage permet ;
   3. la décision, dix fois par seconde : suivre la voiture de devant, s'arrêter au feu, laisser passer celui qui a la priorité, ne pas
      bloquer un carrefour, contourner un obstacle, changer de file.
   Une voiture ne quitte jamais sa trajectoire : pas de saut, pas de virage sur place. */
import { phase } from './world.js';
import { sol, surVoie } from './traffic.js';
import { Reserve, lg } from './reserve.js';
const PI = Math.PI, tour = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; }, borne = (x, a, b) => x < a ? a : x > b ? b : x, doux = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
/* sigma : arrondi de la ligne en rue droite et dans un angle droit (m) ; COUPE = recul maximal pour couper une boucle à un angle de rue ; FREIN = freinage prévu avant un virage (m/s²) */
export const REGLAGE = { sigma: [3, 5.4], frein: 2.6, garde: 2, vue: 110 };
const W = 17, COUPE = 18, ETAL = 18, LARGE = 9, MARGE = ETAL + COUPE + LARGE + 9, G = Array.from({ length: 21 }, (_, j) => { const s = REGLAGE.sigma[0] + (REGLAGE.sigma[1] - REGLAGE.sigma[0]) * doux(j / 12) + Math.max(0, j - 12) * .28; return Array.from({ length: W + 1 }, (_, i) => Math.exp(-i * i / (2 * s * s))); });
/* ---------- réseau ---------- */
let adj = []; const PISTES = []; let CUM = [], TOT = 0; const etat = (e, d) => e.i * 2 + (d > 0 ? 1 : 0), SUITE = new Map(), BORD = new Map();
const ROND = new Set(); const files = e => ROND.has(e) ? 1 : e.o ? Math.max(1, e.l) : Math.max(1, e.l >> 1), bout = (e, d) => d > 0 ? e.b : e.a, roulable = e => e.c < 8 && (e.o || e.h >= 1.9);
/* états (voie, sens) d'où l'on peut rouler indéfiniment ; ceux qui ne mènent qu'au bord de la carte retiennent où */
export const bilan = () => [ROND.size, SUITE.size, PISTES.length, TOT | 0];
export function reseau(E, A) {
  adj = A; for (const e of E) if (e.r) ROND.add(e);
  // petits îlots que l'on contourne par la droite sans être notés ronds-points : même conduite, une seule file à l'extérieur
  const sauf = (e, ch, L, tourne) => { if (L > 75 || ch.length > 8) return; for (const [f, g] of adj[e.b] || []) { if (g < 0 || !f.o || f.r || f.L < 1 || !roulable(f)) continue; const w = tourne + angle(dir(e, 1, 1), dir(f, 1)) + angle(dir(f, 1), dir(f, 1, 1)); if (f === ch[0]) { if (ch.length > 2 && w > 5) for (const k of ch) ROND.add(k); return; } if (!ch.includes(f)) sauf(f, [...ch, f], L + f.L, w); } };
  for (const e of E) if (e.o && !e.r && e.L > 1 && e.L < 30 && roulable(e)) sauf(e, [e], e.L, 0);
  const S = []; for (const e of E) if (roulable(e)) for (const d of e.o ? [1] : [1, -1]) S.push([e, d]);
  const X = E.flatMap(e => [e.q[0], e.q.at(-1)]), x0 = Math.min(...X.map(p => p[0])) + 70, x1 = Math.max(...X.map(p => p[0])) - 70, z0 = Math.min(...X.map(p => p[2])) + 70, z1 = Math.max(...X.map(p => p[2])) - 70;
  const V = new Set(S.map(([e, d]) => etat(e, d))); for (let ch = true; ch;) { ch = false; for (const [e, d] of S) { const k = etat(e, d); if (V.has(k) && !sorties(e, d).some(([f, g]) => V.has(etat(f, g)))) { V.delete(k); ch = true; } } } for (const k of V) SUITE.set(k, 2);
  const file = []; for (const [e, d] of S) { const p = d > 0 ? e.q.at(-1) : e.q[0]; if (!SUITE.has(etat(e, d)) && !sorties(e, d).length && (p[0] < x0 || p[0] > x1 || p[2] < z0 || p[2] > z1)) { SUITE.set(etat(e, d), 1); BORD.set(etat(e, d), p); file.push([e, d]); } }
  const inv = new Map(); for (const [e, d] of S) for (const [f, g] of sorties(e, d)) (inv.get(etat(f, g)) || inv.set(etat(f, g), []).get(etat(f, g))).push([e, d]);
  while (file.length) { const [f, g] = file.shift(); for (const [e, d] of inv.get(etat(f, g)) || []) if (!SUITE.has(etat(e, d))) { SUITE.set(etat(e, d), 1); BORD.set(etat(e, d), BORD.get(etat(f, g))); file.push([e, d]); } }
  for (const [e, d] of S) if (SUITE.has(etat(e, d)) && e.c < 7 && e.L > 6) { PISTES.push([e, d]); CUM.push(TOT += e.L * files(e)); }
}
/* on ne repart pas en arrière au bout d'une voie : les demi-tours autour d'un îlot sont interdits */
const SORT = new Map(); function sorties(e, d) { const k = etat(e, d); let S = SORT.get(k); if (!S) { const t = dir(e, d, 1); S = (adj[bout(e, d)] || []).filter(([f, g]) => f !== e && !(f.o && g < 0) && roulable(f) && (e.L < 3 || f.L < 3 || Math.abs(angle(t, dir(f, g))) < 1.9)); SORT.set(k, S); } return S; }
const ouvert = (e, d, foyer, R) => { const s = SUITE.get(etat(e, d)); if (s === 2) return true; if (!s) return false; const b = BORD.get(etat(e, d)); return lg(b[0] - foyer.x, b[2] - foyer.z) > R * 1.3; };
/* rues pleines : part de chaque rue occupée par des voitures presque arrêtées. Les conducteurs les évitent, on n'y ajoute personne */
let pleines = []; export function encombre(C) { for (const e of pleines) e.plein = 0; pleines = []; for (const c of C) if (c.e && c.v < 2) { const e = c.e; if (!e.plein) pleines.push(e); e.plein = Math.min(1, (e.plein || 0) + 7 / Math.max(14, e.L * files(e) * (e.o ? 1 : 2))); } }
/* une rue au hasard, à proportion de sa longueur */
export function hasard(foyer, R) { let a = 0, b = CUM.length - 1; const x = Math.random() * TOT; while (a < b) { const m = a + b >> 1; if (CUM[m] < x) a = m + 1; else b = m; } const [e, d] = PISTES[a]; return ouvert(e, d, foyer, R) && !(e.plein > .25) ? [e, d, Math.random() * e.L] : null; }
const dir = (e, d, fin) => { const n = e.q.length, q = e.q; let a, b; if (d > 0 === !!fin) { a = q[Math.max(0, n - 3)]; b = q[n - 1]; } else { a = q[0]; b = q[Math.min(n - 1, 2)]; } const l = lg(b[0] - a[0], b[2] - a[2]) || 1; return [(b[0] - a[0]) / l * d, (b[2] - a[2]) / l * d]; };
/* points des trajectoires : bruts (B) et arrondis (S), rendus dès que la voiture les a dépassés */
const PB = new Reserve(() => ({ x: .1, y: .1, z: .1, e: null, d: 1, s: .1, ln: 0, v: -1 })), PS = new Reserve(() => ({ x: .1, y: .1, z: .1, n: 0, e: .1, vu: false }));
const brut = (x, y, z, e, d, s, ln) => { const p = PB.prend(); p.x = x; p.y = y; p.z = z; p.e = e; p.d = d; p.s = s; p.ln = ln; p.v = -1; return p; };
/* la trajectoire P ne sert plus */
export function rend(P) { if (!P) return; PB.rendTout(P.B); PS.rendTout(P.S); P.B.length = P.S.length = 0; }
export const reserves = { PB, PS };
const angle4 = (ax, az, bx, bz) => Math.atan2(az * bx - ax * bz, ax * bx + az * bz);
const angle = (a, b) => Math.atan2(a[1] * b[0] - a[0] * b[1], a[0] * b[0] + a[1] * b[1]);     // positif : à gauche
/* prochaine rue : plutôt tout droit, sur la même rue ou un axe important ; jamais une impasse, demi-tour en dernier recours */
function choix(e, d, t0, foyer, R, t1, vus = []) {      // t1 : cap une vingtaine de mètres plus tôt, pour ne pas faire demi-tour en deux virages serrés
  const A = sorties(e, d); if (!A.length) return null; let P = A.filter(([f, g]) => ouvert(f, g, foyer, R)); if (!P.length) P = A; const an = P.map(([f, g]) => { if (f.L < .5) return 0; const v = dir(f, g), a = angle(t0, v), b = t1 && !(ROND.has(e) && ROND.has(f)) ? angle(t1, v) : a; return Math.abs(b) > Math.abs(a) ? b : a; }), doux_ = P.filter((_, i) => Math.abs(an[i]) < 1.8); const w = P.map(([f], i) => doux_.length && Math.abs(an[i]) >= 1.8 ? 0 : (Math.cos(an[i]) + 1.15) * (f.n && f.n === e.n ? 2 : 1) * (9 - f.c) * (vus.includes(f) ? .12 : 1) / (1 + 14 * (f.plein || 0)));
  let r = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < P.length; i++) if ((r -= w[i]) <= 0) return P[i]; return P[0];
}
/* ---------- trajectoire : B points bruts tous les mètres environ, X Y Z la ligne arrondie, V la vitesse permise, D l'écart entre points ---------- */
const decale = (e, ln, hw) => { const n = files(e), h = Math.min(e.h, hw); return ROND.has(e) ? h * .35 /* rond-point : une file, côté extérieur */ : e.o ? -h + 2 * h * (Math.min(ln, n - 1) + .5) / n : Math.max(.95, h * (Math.min(ln, n - 1) + .5) / n); };
function surAxe(e, d, s, o) {
  s = borne(s, 0, e.L); let k = o.k || 1; while (k < e.S.length - 1 && e.S[k] < s) k++; while (k > 1 && e.S[k - 1] > s) k--; o.k = k; const a = e.q[k - 1], b = e.q[k], l = e.S[k] - e.S[k - 1] || 1e-6, t = (s - e.S[k - 1]) / l, A = e.T[k - 1], Bt = e.T[k];
  o.x = a[0] + (b[0] - a[0]) * t; o.y = a[1] + (b[1] - a[1]) * t; o.z = a[2] + (b[2] - a[2]) * t; o.w = a[3] + (b[3] - a[3]) * t; let tx = A[0] + (Bt[0] - A[0]) * t, tz = A[1] + (Bt[1] - A[1]) * t; const m = lg(tx, tz) || 1; o.tx = tx / m * d; o.tz = tz / m * d; return o;
}
function pose(P, p) {
  const B = P.B, r = B.at(-1); if (r) { const l = lg(p.x - r.x, p.z - r.z), k = Math.round(l); if (l < .45) return void PB.rend(p); for (let i = 1; i < k; i++) { const t = i / k; B.push(brut(r.x + (p.x - r.x) * t, r.y + (p.y - r.y) * t, r.z + (p.z - r.z) * t, p.e, p.d, p.s, p.ln)); } } B.push(p);
}
/* angle de rue : où quitter la voie d'arrivée et où prendre la voie de départ pour que le raccord tourne d'un seul côté, sans boucle ni retour
   en arrière. Retire la fin de la première ; renvoie le nombre de points à sauter dans la seconde. */
function raccorde(P, N) {
  const B = P.B, bas = Math.max(P.X.length + 3, B.length - COUPE), n = Math.min(N.length - 3, 20); let mieux = 1e9, K = -1, S = 0; const v = (a, b) => { const x = b.x - a.x, z = b.z - a.z, l = lg(x, z) || 1; return [x / l, z / l]; };
  for (let k = B.length - 1; k > bas; k--) { const a = B.length - 1 - k; if (a > mieux) break; const t0 = v(B[k - 3], B[k]); for (let s = 0; s <= n && a + s < mieux; s++) { const t1 = v(N[s], N[s + 2]), q = N[s], th = angle(t0, t1), sg = Math.sign(th), l = lg(q.x - B[k].x, q.z - B[k].z); if (l > .5) { const u = v(B[k], q), i = angle(t0, u) * sg, o = angle(u, t1) * sg; if (i < -.1 || o < -.1 || i + o > Math.abs(th) + .5) continue; } const co = a + s + l * .2; if (co < mieux) { mieux = co; K = k; S = s; } } }
  if (K >= 0) { PB.rendTout(B, K + 1); B.length = K + 1; } return S;
}
/* prolonge la ligne d'une rue */
const oR = { k: 1, x: .1, y: .1, z: .1, w: .1, tx: .1, tz: .1 }, NR = [];
function rue(c, foyer, R, depart) {
  const P = c.P, [e, d] = P.apres, o = oR, n = files(e), L = e.L; o.k = 1; let fin = null; if (L > .5) P.t = dir(e, d, 1); { const B = P.B, m = B.length; let t1 = null; if (L >= 18) { surAxe(e, d, d > 0 ? L - 18 : 18, o); t1 = [o.tx, o.tz]; } else if (m > 24 - L) { const k = m - 19 + (L | 0), a = B[k - 3], b = B[k], l = lg(b.x - a.x, b.z - a.z) || 1; t1 = [(b.x - a.x) / l, (b.z - a.z) / l]; } if (P.vus.push(e) > 14) P.vus.shift(); fin = choix(e, d, P.t, foyer, R, t1, P.vus); }
  const an = fin && fin[0].L > .5 ? angle(P.t, dir(...fin)) : 0; let ln0 = Math.min(P.ln, n - 1); if (P.nl && n > P.nl && !depart) ln0 = n - P.nl + ln0; const ln1 = n > 1 && Math.abs(an) > .6 ? (an > 0 ? 0 : n - 1) : ln0;
  if (L > .5) {
    const s0 = depart ?? 0, t = dir(e, d), q = P.B.at(-1); surAxe(e, d, d > 0 ? s0 : L - s0, o); let vieux = null, La = 1, coin = false;
    if (q && P.B.length > 5) { const b = P.B[P.B.length - 5], l = lg(q.x - b.x, q.z - b.z) || 1, vire = angle([(q.x - b.x) / l, (q.z - b.z) / l], t); coin = Math.abs(vire) > .3; if (!coin) { vieux = (q.x - o.x) * -o.tz + (q.z - o.z) * o.tx; La = borne(Math.abs(vieux - decale(e, ln0, o.w)) * 9, 5, L); } }
    const glisse = L > 34 ? L * .2 : 0, Lg = L > 34 ? borne(L * .45, 14, 40) : L || 1;
    const N = NR; N.length = 0; for (let s = s0; ; s = Math.min(L, s + 1)) { surAxe(e, d, d > 0 ? s : L - s, o); let k = decale(e, ln0, o.w); if (ln1 !== ln0) k += (decale(e, ln1, o.w) - k) * doux((s - glisse) / Lg); if (vieux !== null) k = vieux + (k - vieux) * doux((s - s0) / La); N.push(brut(o.x - o.tz * k, o.y, o.z + o.tx * k, e, d, d > 0 ? s : L - s, s > glisse + Lg / 2 ? ln1 : ln0)); if (s >= L) break; }
    const i0 = coin && N.length > 3 ? raccorde(P, N) : 0; PB.rendTout(N, 0, i0); for (let i = i0; i < N.length; i++) pose(P, N[i]); N.length = 0;
  }
  P.ln = ln1; P.nl = n; P.apres = fin; if (!fin) P.fin = true;
}
const vRue = (e, c) => { let v = Math.min(e.v, 50) / 3.6 * c.allure(); if (ROND.has(e)) v = Math.min(v, 11); if (!e.o && e.h < 2.6) v = Math.min(v, 11); return v * c.k; };
/* force de l'arrondi en i : monte et redescend en douceur autour de chaque angle, sinon la ligne se plisserait */
function arrondi(B, i) {
  const max = ROND.has(B[i].e) ? 5 : 20; let m = 0; for (let k = -ETAL; k <= ETAL; k++) { const j = i + k, b = B[j]; if (!b || j < 5 || j > B.length - 6) continue; if (b.v < 0) b.v = Math.abs(angle4(b.x - B[j - 5].x, b.z - B[j - 5].z, B[j + 5].x - b.x, B[j + 5].z - b.z)); const f = (b.v - .2) * (.5 + .5 * Math.cos(k / ETAL * PI)); if (f > m) m = f; } return m < 1.5 ? Math.min(12, max, Math.round(m * 13)) : Math.min(max, 12 + Math.round((m - 1.5) * 13));
}
/* point arrondi i, et de combien l'écarter pour que les roues ne mordent pas le trottoir dans un virage (e, positif à droite) */
function lisse(P, i) {
  const S = P.S, B = P.B; for (let q = S.length; q <= Math.min(B.length - 1, i); q++) { const w = Math.min(W, q, B.length - 1 - q), n = arrondi(B, q), Gi = G[n]; let x = B[q].x, y = B[q].y, z = B[q].z, s = 1; for (let k = 1; k <= w; k++) { const g = Gi[k], a = B[q - k], b = B[q + k]; x += (a.x + b.x) * g; y += (a.y + b.y) * g; z += (a.z + b.z) * g; s += 2 * g; } const p = PS.prend(); p.x = x / s; p.y = y / s; p.z = z / s; p.n = n; p.e = 0; p.vu = false; S.push(p); } return S[i];
}
function bord(P, i) {
  const c = P.S[i], a = P.S[i - 1], b = P.S[i + 1]; if (c.vu || !a || !b) return c.e; c.vu = true; if (c.n < 3 || P.B[i].e.t) return 0; const l = lg(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l, ok = u => surVoie(c.x + nx * u, c.z + nz * u, .05, c.y), D = ok(1), Ga = ok(-1);
  if (D === Ga) return 0; const s = D ? 1 : -1; for (let u = .3; u < 2.2; u += .3) if (ok(s * (u - 1))) { c.e = ok(s * (u + 1)) ? s * u : s * u * .5; break; } return c.e;
}
/* arrondit la suite de la ligne et y note virages, carrefours et feux */
function arrondit(c) {
  const P = c.P, B = P.B, { X, Y, Z, V, D } = P, n0 = X.length, n1 = P.fin ? B.length : B.length - MARGE; if (n1 <= n0) return;
  for (let i = n0; i < n1; i++) {
    lisse(P, i + LARGE + 1); const p = P.S[i]; let dr = 0, ga = 0; for (let k = -LARGE; k <= LARGE; k++) if (P.S[i + k]) { const e = bord(P, i + k) * (.5 + .5 * Math.cos(k / LARGE * PI)); if (e > dr) dr = e; else if (e < ga) ga = e; }
    let x = p.x, z = p.z; if (dr || ga) { const a = P.S[Math.max(0, i - 1)], b = P.S[Math.min(P.S.length - 1, i + 1)], l = lg(b.x - a.x, b.z - a.z) || 1; x -= (b.z - a.z) / l * (dr + ga); z += (b.x - a.x) / l * (dr + ga); } X.push(x); Y.push(p.y); Z.push(z); if (i) D[i - 1] = Math.max(.05, lg(X[i] - X[i - 1], Z[i] - Z[i - 1])); D.push(1);
    const a = B[i - 1], b = B[i]; V.push(vRue(b.e, c)); if (!a) continue; const F = a.e.feu; if (F) for (const f of F) if (f.d === a.d) { const r = (f.s - a.s) * a.d; if (r >= 0 && (a.e !== b.e || (f.s - b.s) * a.d < 0)) P.F.push({ u: i - 1, f: f.f }); }
    if (a.e !== b.e) { const m = B[Math.max(0, i - 9)], q = B[Math.min(B.length - 1, i + 9)], g = B[Math.max(0, i - 5)], h = B[Math.min(B.length - 1, i + 5)], an = angle([g.x - m.x, g.z - m.z], [q.x - h.x, q.z - h.z]), deg = (adj[bout(a.e, a.d)] || []).filter(([e]) => e.c < 8).length; P.J.push({ u: i, an, deg }); if (deg > 2 && !a.e.t) V[i] = Math.min(V[i], a.e.c > 4 ? 12 : 17); }
  }
  for (let i = Math.max(2, n0 - 3); i < n1 - 2; i++) { const a = Math.atan2(X[i] - X[i - 2], Z[i] - Z[i - 2]), b = Math.atan2(X[i + 2] - X[i], Z[i + 2] - Z[i]), k = Math.abs(tour(b - a)) / Math.max(.4, (D[i - 2] + D[i - 1] + D[i] + D[i + 1]) / 2); if (k > .004) V[i] = Math.min(V[i], Math.max(1.6, Math.sqrt(c.lateral / k))); }
  if (P.fin) V[n1 - 1] = 0; for (let i = n1 - 2; i >= 0; i--) { const m = Math.sqrt(V[i + 1] ** 2 + 2 * REGLAGE.frein * D[i]); if (V[i] > m) V[i] = m; else if (i < n0 - 6) break; }
}
/* ligne neuve à partir d'une voie. Le véhicule reste où il est : son écart à la ligne (lat) se résorbe en roulant */
export function trace(c, e, d, s, ln, foyer, R) {
  const s0 = d > 0 ? s : e.L - s, av = Math.min(12, s0); c.P = { B: [], S: [], X: [], Y: [], Z: [], V: [], D: [], J: [], F: [], apres: [e, d], ln, nl: 0, t: dir(e, d), vus: [], fin: false }; rue(c, foyer, R, s0 - av); c.u = av; allonge(c, foyer, R); c.u = Math.min(c.u, c.P.X.length - 1.01); c.lat = c.latT = c.latV = c.dh = 0; c.g = c.sl = 1e3; c.vg = 0; c.sig = 0; ici(c);
}
const recule = (a, k) => { a.copyWithin(0, k); a.length = Math.max(0, a.length - k); };      // retire les k premiers, sans copie
function allonge(c, foyer, R) {
  const P = c.P, besoin = c.u + Math.max(60, c.v * c.v / (2 * REGLAGE.frein) + 34); let g = 0; while (!P.fin && P.X.length < besoin && g++ < 60) { if (P.B.length - MARGE < besoin) rue(c, foyer, R); arrondit(c); } if (P.fin && P.X.length < P.B.length) arrondit(c);
  if (c.u > 90) { const k = 70; PB.rendTout(P.B, 0, Math.min(k, P.B.length)); PS.rendTout(P.S, 0, Math.min(k, P.S.length)); recule(P.B, k); recule(P.S, k); recule(P.X, k); recule(P.Y, k); recule(P.Z, k); recule(P.V, k); recule(P.D, k); c.u -= k; for (const a of ['J', 'F']) P[a] = P[a].filter(o => (o.u -= k) > -20); }
}
const ici = c => { const b = c.P.B[Math.round(c.u)]; if (b) { c.e = b.e; c.d = b.d; c.s = b.s; c.ln = b.ln; c.tun = !!b.e.t; } };
const pt = () => new Float64Array(3), p0 = pt(), p1 = pt(), p2 = pt(), ca = pt(), cb = pt();
const ptx = (P, u, o) => { u = borne(u, 0, P.X.length - 1.001); const i = u | 0, t = u - i; o[0] = P.X[i] + (P.X[i + 1] - P.X[i]) * t; o[1] = P.Y[i] + (P.Y[i + 1] - P.Y[i]) * t; o[2] = P.Z[i] + (P.Z[i + 1] - P.Z[i]) * t; return o; };
const cap = (P, u) => { const a = ptx(P, u - 1.35, ca), b = ptx(P, u + 1.35, cb); return Math.atan2(b[0] - a[0], b[2] - a[2]); };
/* ---------- caractère : du plus calme au plus pressé ---------- */
export function caractere(c, i) { const p = (i * .618034) % 1; Object.assign(c, { nerf: p, k: .84 + p * .26, T: 1.55 - p * .65, acc: 2 + p * 1.2, lateral: 2.8 + p * 1.5, att: 0, sig: 0, a: 0, lat: 0, latT: 0, latV: 0, dh: 0, g: 1e3, sl: 1e3, vg: 0, u: 0, P: null, retour: 0, force: null, qui: null, tf: 0 }); }
/* ---------- décision ---------- */
/* obstacle o rapporté à la trajectoire de c, décalée de lat puis latT : { a : distance le long, l : écart, … } au premier endroit où il gêne, sinon null */
const gen = () => ({ a: .1, gap: .1, l: .1, el: .1, eg: .1, co: .1, i: 0 }), gA = gen(), gB = gen(), gC = gen();      // réponses de gene : deux pour decide (la meilleure et l'essai), une pour contourne
function gene(c, me, o, loin, lat, latT, marge, arriere, r) {
  const P = c.P, X = P.X, Z = P.Z, i0 = Math.max(1, Math.floor(c.u - arriere)), i1 = Math.min(X.length - 2, Math.ceil(c.u + loin)), rr = (me.l + lg(o.L, o.l) + marge + Math.max(Math.abs(lat), Math.abs(latT))) ** 2; let prec = 1e9;
  for (let i = i0; i <= i1; i += 2) {
    let d = (o.x - X[i]) ** 2 + (o.z - Z[i]) ** 2; if (d > rr) { prec = d; const m = Math.sqrt(d) - Math.sqrt(rr); if (m > 5) i += Math.floor((m - 1) / 2.4) * 2; continue; }
    let j = i; for (let k = i + 1; k <= Math.min(i1, i + 9); k++) { const q = (o.x - X[k]) ** 2 + (o.z - Z[k]) ** 2; if (q < d) { d = q; j = k; } else if (k > j + 2) break; }
    if (Math.abs(P.Y[j] - o.y) > 2.6) { i = j + 8; continue; } const h = Math.atan2(X[j + 1] - X[j - 1], Z[j + 1] - Z[j - 1]), s = Math.sin(h), q = Math.cos(h), dx = o.x - X[j], dz = o.z - Z[j], along = j - c.u + dx * s + dz * q, l = -dx * q + dz * s /* droite + */, co = Math.cos(o.h - h), si = Math.abs(Math.sin(o.h - h)), el = si * o.L + Math.abs(co) * o.l, eg = Math.abs(co) * o.L + si * o.l;
    const gap = co > .3 && along > 0 ? Math.min(along, lg(o.x - c.x, o.z - c.z) + .3) - me.L - eg : along - me.L - eg, la = lat + borne(latT - lat, -.6 * Math.max(0, gap), .6 * Math.max(0, gap)); if (Math.abs(l - la) < me.l + el + marge - (co < -.7 ? .3 : 0)) { r.a = along; r.gap = gap; r.l = l; r.el = el; r.eg = eg; r.co = co; r.i = j; return r; } i = j + 5;
  } return null;
}
const priorite = c => (9 - c.e.c) * 4 + (ROND.has(c.e) ? 34 : 0) - (c.sig ? 7 : 0) + Math.min(60, Math.max(0, c.att - 1.5) * 5) + (c.dansX ? 70 : 0);
/* la chaussée est-elle assez large si l'on roule décalé de lat, sur n mètres ? */
function tient(c, me, lat, n) { const P = c.P; for (let k = 2; k <= n; k += 3) { const i = Math.min(P.X.length - 2, Math.round(c.u + k)), h = Math.atan2(P.X[i + 1] - P.X[i - 1], P.Z[i + 1] - P.Z[i - 1]), q = Math.cos(h), s = Math.sin(h); for (let b = -me.l, n = 0; n < 2; n++, b = me.l) if (!surVoie(P.X[i] - q * (lat + b), P.Z[i] + s * (lat + b), .1, P.Y[i])) return false; } return true; }
const proches = [];
/* O : obstacles { x, y, z, h, v, L, l, c (voiture du trafic) | genre } */
export function decide(c, me, O, t, foyer, R) {
  allonge(c, foyer, R); const P = c.P, v = c.v, loin = Math.min(REGLAGE.vue, 16 + v * 1.8 + v * v / 5); c.g = c.sl = 1e3; c.vg = 0; c.rouge = false; let qui = null, gq = null, essai = gA; const pres = proches; pres.length = 0;
  for (const o of O) {
    if (o.c === c) continue; const dx = o.x - c.x, dz = o.z - c.z; if (Math.abs(dx) > loin + 8 || Math.abs(dz) > loin + 8 || Math.abs(o.y - c.y) > 14) continue; if (Math.abs(dx) < 60 && Math.abs(dz) < 60) pres.push(o);
    const r = gene(c, me, o, loin, c.lat, c.latT, o.genre === 'pieton' ? .55 : .2, 0, essai); if (r && r.a > me.L * .4 && r.gap < c.g && !(o.c && o.c === c.force)) { c.g = r.gap; c.vg = o.v * Math.max(0, r.co); qui = o; gq = r; essai = r === gA ? gB : gA; }
  }
  if (qui && !c.latT && (!qui.c || qui.c.hit) && c.vg < .5) c.g = Math.max(.05, c.g - 3.6);      // obstacle à l'arrêt : garder la place de déboîter
  if (c.force && (c.tf -= .1) < 0) c.force = null;
  if (qui?.c && gq.co < -.5 && c.g < 30) { const s = gq.l + gq.el + me.l + .3; if (!c.latT && v > 1 && s > .05 && s < 1.1 && gq.l < c.lat && tient(c, me, s, Math.min(24, gq.a + 6))) c.latT = s; }      // croisement étroit : on serre à droite
  if (qui?.c && gq.co < .5 && c.att > 3 && c.g < 1.5 && !c.rouge && qui.c.att > 2 && (qui.c.qui === c && c.n < qui.c.n || c.att > 7 && c.g < 0)) { c.force = qui.c; c.tf = 5; c.g = 1e3; qui = gq = null; } c.qui = qui?.c || null;
  // feux : au rouge on s'arrête à la ligne ; à l'orange aussi, si l'on peut encore
  for (const f of P.F) { const d = f.u - c.u - me.L - .6; if (d < -.8 || d > loin) continue; const p = phase(f.f.ph, t); if (p === 0 && d > -.8 && d > v * v / 18 - 1 || p === 1 && d > v * v / 7) { if (d < c.sl) c.sl = Math.max(.01, d); c.rouge = true; } }
  // carrefours
  c.dansX = false; c.sig = 0; let croise = false; for (const j of P.J) { const d = j.u - c.u; if (j.deg < 3 || d < -12) continue; if (d > 46) break; if (Math.abs(d) < 6 && v > .8) c.dansX = true; if (d > -8) croise = true; if (Math.abs(j.an) > .5 && d < Math.max(26, v * 2.4) && d > -7 && !c.sig) c.sig = j.an > 0 ? 1 : 2;
    const b = j.u - 5 - c.u - me.L; if (b > .5 && qui && c.vg < 1.2 && c.g - b < 2 * me.L + 7) c.sl = Math.min(c.sl, b); }      // file arrêtée juste après : ne pas bloquer le carrefour
  if (Math.abs(c.latT - c.lat) > .5) c.sig = c.latT < c.lat ? 1 : 2;
  for (const o of pres) if (o.c && o !== qui && (croise || o.c.e === c.e && o.c.d === c.d && (o.c.ln !== c.ln || o.c.lat || c.lat))) { const d = cede(c, me, o, t, croise); if (d < c.sl) { c.sl = d; c.cede = o.c; } }
  contourne(c, me, O, pres, qui, gq, foyer, R);
}
/* premier endroit où les lignes de deux voitures se touchent (toujours calculé dans le même ordre : les deux conducteurs voient la même chose) */
const cf = { ia: 0, ib: 0, co: .1 };
function conflit(a, b, La, Lb) {
  const A = a.P, Q = b.P, n = Math.min(A.X.length - 2, a.u + 46 | 0), m = Math.min(Q.X.length - 2, b.u + 46 | 0);
  for (let i = Math.max(1, a.u - La | 0); i <= n; i += 2) for (let j = Math.max(1, b.u - Lb | 0); j <= m; j += 2) {
    const dx = A.X[i] - Q.X[j], dz = A.Z[i] - Q.Z[j], q = dx * dx + dz * dz; if (q > 6) { if (q > 100) j += Math.floor((Math.sqrt(q) - 6) / 2.6) * 2; continue; } if (Math.abs(A.Y[i] - Q.Y[j]) > 2.4) continue;
    const co = Math.cos(Math.atan2(A.X[i + 1] - A.X[i - 1], A.Z[i + 1] - A.Z[i - 1]) - Math.atan2(Q.X[j + 1] - Q.X[j - 1], Q.Z[j + 1] - Q.Z[j - 1])); if (co < -.93 || co > .9 && q > 3.6) continue; cf.ia = i; cf.ib = j; cf.co = co; return cf;
  } return null;
}
/* distance à laquelle s'arrêter pour laisser passer o, ou 1000 si rien n'oblige à céder. Deux files qui se rejoignent : l'une suit l'autre
   (fermeture éclair) */
function cede(c, me, o, t, croise) {
  const b = o.c; if (!b.P || b.hit || b.retour || b === c.force) return 1e3; const ordre = c.n < b.n, k = ordre ? conflit(c, b, me.L, o.L) : conflit(b, c, o.L, me.L); if (!k) return 1e3;
  const ic = ordre ? k.ia : k.ib, ib = ordre ? k.ib : k.ia, xa = ic - c.u, xb = ib - b.u, da = xa - me.L - .4, db = xb - o.L - .4, stop = da - .9, meme = b.e === c.e && b.d === c.d;
  if (k.co > .8) {
    const pr = meme ? 0 : borne((priorite(c) - priorite(b)) * .4, -9, 9), ea = da < .3, eb = db < .3, devant = ea !== eb ? ea : ea ? xa - xb < (ordre ? .01 : -.01) : xa - xb - pr < (ordre ? .01 : -.01); if (devant) return 1e3;
    if (xb > xa - 1 && !meme && da > 1) return stop < c.v * c.v / 13 - .6 || db / Math.max(b.v, 2.6) > (da + 6) / Math.max(c.v, 4) + 1 ? 1e3 : Math.max(.01, stop);
    const gap = Math.max(xa - xb - me.L - o.L, (da - .8) * .6, .05); if (gap < c.g) { c.g = gap; c.vg = b.v; } return 1e3;
  }
  if (!croise || da < .4) return 1e3;       // déjà engagé
  if (stop < c.v * c.v / 13 - .6) return 1e3; const dedans = db < .3 && xb + o.L + 3 > 0; if (dedans && c.att < 12) return Math.max(.01, stop);
  if (b.rouge && b.sl < db + 4) return 1e3; const pa = priorite(c), pb = priorite(b); if (pa > pb || pa === pb && ordre) return 1e3; if (b.v < .4 && b.g < 3.5 && b.att > 1) return 1e3;
  const va = Math.max(c.v, 3), vb = Math.max(b.v, 2.6), ta = da / va, tb = db / vb, sa = (da + 2 * me.L + 4) / Math.max(c.v, 4), sb = (db + 2 * o.L + 4) / vb; return sb + .4 < ta || tb > sa + 1.1 ? 1e3 : Math.max(.01, stop);
}
/* obstacle arrêté (voiture du joueur, accident) ou voiture lente : passer à côté si la place est libre */
function contourne(c, me, O, pres, qui, gq, foyer, R) {
  const libre = (lat, av, ar) => !pres.some(o => { if (o.c === c) return false; const dx = o.x - c.x, dz = o.z - c.z; if (dx * dx + dz * dz > 3600) return false; const rec = ar + Math.max(0, o.v - c.v) * 2.6, r = gene(c, me, o, 48, lat, lat, .3, rec + 4, gC); return r && r.a > -rec && r.a < (r.co < -.4 ? 46 : av); });
  if (c.latT) { if (libre(0, 13, 7)) c.latT = 0; return; } if (!qui || c.rouge || Math.abs(c.lat) > .4) return; const e = c.e, fixe = o => !o.c || o.c.hit;
  if (fixe(qui) && c.vg < .4 && c.att > (qui.genre === 'joueur' ? 3.5 : 2) && c.g < 14) { const L = gq.a + gq.eg + 7; for (const s of [gq.l - gq.el - me.l - .45, gq.l + gq.el + me.l + .45].sort((a, b) => Math.abs(a) - Math.abs(b))) if (Math.abs(s) < 4.6 && tient(c, me, s, L) && libre(s, L + 4, 6)) { c.latT = s; return; } return; }
  const n = files(e); if (n > 1 && qui.c && c.g < 34 && c.vg < .72 * Math.min(c.P.V[c.u | 0], 15) && !c.dansX) { const j = c.P.J.find(j => j.u > c.u); if (j && j.u - c.u < 38 || (c.d > 0 ? c.s : e.L - c.s) < 18) return; const w = e.h * (e.o ? 2 : 1) / n; for (const s of [-1, 1]) { const ln = c.ln + s; if (ln < 0 || ln >= n || !tient(c, me, s * w, 20) || !libre(s * w, Math.max(16, c.g + 5), 9 + v0(c))) continue; const x = c.x, z = c.z, h = c.h; const { P, u, lat, latT, latV, dh, g, sl, vg } = c; trace(c, e, c.d, c.s, ln, foyer, R); recale(c, x, z, h); if (Math.abs(c.dh) > .3 || Math.abs(c.latV) > .3) { rend(c.P); Object.assign(c, { P, u, lat, latT, latV, dh, g, sl, vg }); ici(c); return; } rend(P); c.g = Math.min(g, 1e3); c.vg = vg; c.sig = s < 0 ? 1 : 2; return; } }
}
const v0 = c => c.v * .5;
/* la voiture est en (x, z), tournée vers h : place et écart correspondants sur sa ligne */
export function recale(c, x, z, h) { const P = c.P; let b = 1e9, i = 1; const a = Math.max(1, c.u - 14 | 0); for (let k = a; k < Math.min(P.X.length - 1, c.u + 14); k++) { const d = (P.X[k] - x) ** 2 + (P.Z[k] - z) ** 2; if (d < b) { b = d; i = k; } } const t = Math.atan2(P.X[i + 1] - P.X[i - 1], P.Z[i + 1] - P.Z[i - 1]), s = Math.sin(t), q = Math.cos(t), dx = x - P.X[i], dz = z - P.Z[i]; c.u = borne(i + dx * s + dz * q, 1, P.X.length - 2); c.lat = -dx * q + dz * s; c.dh = tour(h - cap(P, c.u)); c.latV = 0; if (Math.abs(c.dh) < .7) { c.latV = -Math.tan(c.dh); c.dh = 0; } }
/* ---------- conduite, à chaque image ---------- */
const SR = { y: .1, e: null };
export function roule(c, me, dt, t, rayon) {
  const P = c.P, i = borne(c.u | 0, 0, P.V.length - 2), f = c.u - i, humeur = 1 + Math.sin(t * .13 + c.ph) * .05, vm = Math.max(.1, (P.V[i] + (P.V[i + 1] - P.V[i]) * f) * (P.V[i] > 6 ? humeur : 1)), v = c.v, A = c.acc, rac = 2 * Math.sqrt(A * 2.6);
  // modèle du conducteur intelligent (IDM) : allure voulue, distance de sécurité, freinage d'autant plus fort que l'on se rapproche vite
  let a = v > vm ? -Math.min(4.5, (v - vm) * 3) : A * (1 - (v / vm) ** 4); if (c.g < 200) { const s = REGLAGE.garde + Math.max(0, v * c.T + v * (v - c.vg) / rac); a = Math.min(a, A * (1 - (s / Math.max(.12, c.g)) ** 2)); if (c.g < .6) a = -9; } if (c.sl < 200) { const s = .5 + v * .55 + v * v / rac; a = Math.min(a, A * (1 - (s / Math.max(.05, c.sl)) ** 2)); }
  a = borne(a, -8, A); c.a += borne(a - c.a, -30 * dt, 7 * dt); c.v = Math.max(0, v + c.a * dt); if (c.v < .04 && a <= 0) { c.v = 0; c.a = 0; } const pas = c.v * dt; c.g -= pas - c.vg * dt; c.sl -= pas; c.bou = borne((c.bou || 0) + (c.v < 1.5 ? dt : -dt), 0, 40); c.att = c.v < .5 ? c.att + dt : Math.max(0, c.att - dt * 2);
  const frein = c.a < -.6 || c.v < .15 ? 1 : 0; c.f += (frein - c.f) * Math.min(1, dt * 10); c.r = (c.r + pas / rayon) % (PI * 2);
  c.u = Math.min(c.u + pas / P.D[i], P.X.length - 1.01); const de = c.latT - c.lat, deb = c.latT && v < 5, li = deb ? .24 : Math.min(.17, 2.4 / Math.max(1, v * v)), cible = Math.sign(de) * Math.min(deb ? .6 : .42, Math.abs(de) * .35, Math.sqrt(Math.abs(de) * li)), dl = borne(cible - c.latV, -li * pas, li * pas); c.latV += dl; c.lat += c.latV * pas;      // latV : pente de l'écart, par mètre roulé
  { const w = Math.min(c.v * .22, 3.2 / Math.max(c.v, 1)) * dt; c.dh -= borne(c.dh, -w, w); } ici(c);
  const p = ptx(P, c.u, p0), h = cap(P, c.u), l = c.lat + Math.sin(c.u * .045 + c.ph) * .05; c.x = p[0] - Math.cos(h) * l; c.z = p[2] + Math.sin(h) * l; const g = sol(c.x, c.z, p[1], SR).y; c.y = Math.abs(g - c.y) > 2 ? g : c.y + (g - c.y) * Math.min(1, dt * 14); c.h = tour(h - Math.atan(c.latV) + c.dh);
  const q1 = ptx(P, c.u + 2, p1), q0 = ptx(P, c.u - 2, p2), pe = -Math.atan2(q1[1] - q0[1], 4) + borne(c.a, -5, 3) * -.0035; c.p += (pe - c.p) * Math.min(1, dt * 7); const br = Math.atan(2.7 * tour(cap(P, c.u + 1.5) - cap(P, c.u - .5)) / 2 - 2.7 * (pas > 1e-4 ? dl / pas : 0)); c.br = (c.br || 0) + (borne(br, -.6, .6) - (c.br || 0)) * Math.min(1, dt * 9); c.px = c.x; c.pz = c.z;
}
/* après un choc : la voiture rejoint sa ligne en roulant au pas, braquage limité */
export function rejoint(c, dt, pousse, rayon) {
  const P = c.P; let b = 1e9, i = c.u | 0; for (let k = Math.max(1, i - 6); k < Math.min(P.X.length - 1, i + 16); k++) { const d = (P.X[k] - c.x) ** 2 + (P.Z[k] - c.z) ** 2; if (d < b) { b = d; i = k; } } c.u = i; ici(c); const j = Math.min(P.X.length - 1, i + 7), e = tour(Math.atan2(P.X[j] - c.x, P.Z[j] - c.z) - c.h), but = c.g < 3 ? 0 : 3.6; c.v += borne(but - c.v, -7 * dt, 2 * dt); c.v = Math.max(0, c.v); c.g -= (c.v - c.vg) * dt;
  c.h = tour(c.h + borne(e, -c.v * .3 * dt, c.v * .3 * dt)); const pas = c.v * dt, ok = pousse(c, Math.sin(c.h) * pas, Math.cos(c.h) * pas); c.r = (c.r + pas / rayon) % (PI * 2); c.f += ((but ? 0 : 1) - c.f) * Math.min(1, dt * 9); c.y += (sol(c.x, c.z, P.Y[i], SR).y - c.y) * Math.min(1, dt * 12); c.br = borne(e, -.55, .55); c.sig = 0; c.retour += dt;
  if (Math.sqrt(b) < .8 && Math.abs(tour(c.h - cap(P, c.u))) < .3 || !ok && pas > .001 || c.retour > 16) { const x = c.x, z = c.z, h = c.h; recale(c, x, z, h); c.retour = 0; c.px = c.x; c.pz = c.z; }
}
