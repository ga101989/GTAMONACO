/* Carte 2D : radar en bas à gauche (tourne avec le véhicule, incliné) et grande carte du menu Pause, avec itinéraire GPS.
   Emprises, côte et espaces verts : data/carte.json (pipeline/14_carte.py) ; rues : W.graph, donc les mêmes que sur la chaussée. */
import W, { TX, D } from './world.js';
const C = { mer: '#1c4a63', terre: '#30343a', vert: '#35503c', sable: '#8d7f5f', sport: '#4a6a4c', eau: '#3d8fae', bati: '#4a5059', rue: '#a9afb5', axe: '#e4e6e4', auto: '#e0b25a', tunnel: '#7f8891', rail: '#6d6277', gps: '#ff4fc3', bord: '#15181b' };
const T = 200, NI = 22, NJ = 24, PXM = 2.6, bin = (x, z) => (Math.floor((z + 2400) / T)) * NI + Math.floor((x - TX) / T), dedans = b => b >= 0 && b < NI * NJ;
let P = null, B = [], RU = [], RB = [], adj = {}, tuiles = new Map(), lieux = [], rues = [];
export const gps = { but: null, trajet: null, reste: 0, t: 0 };
const trace = (p, L) => { for (const g of L) for (const a of g) { p.moveTo(a[0] / 10, a[1] / 10); for (let i = 2; i < a.length; i += 2) p.lineTo(a[i] / 10, a[i + 1] / 10); p.closePath(); } };
export async function charger(noms) {
  const j = await (await fetch(D + 'carte.json')).json(); lieux = noms; P = {}; for (const k of ['terre', 'vert', 'sable', 'sport', 'eau']) trace(P[k] = new Path2D(), j[k]);
  P.rail = new Path2D(); for (const a of j.rail) { P.rail.moveTo(a[0] / 10, a[1] / 10); for (let i = 2; i < a.length; i += 2) P.rail.lineTo(a[i] / 10, a[i + 1] / 10); }
  const range = (x0, z0, x1, z1, f) => { for (let v = Math.floor((z0 + 2400) / T); v <= Math.floor((z1 + 2400) / T); v++) for (let u = Math.floor((x0 - TX) / T); u <= Math.floor((x1 - TX) / T); u++) if (u >= 0 && v >= 0 && u < NI && v < NJ) f(v * NI + u); };
  P.bati = new Path2D(); trace(P.bati, j.bati); for (const g of j.bati) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < g[0].length; i += 2) { a = Math.min(a, g[0][i]); c = Math.max(c, g[0][i]); b = Math.min(b, g[0][i + 1]); d = Math.max(d, g[0][i + 1]); } range(a / 10, b / 10, c / 10, d / 10, k => trace(B[k] ??= new Path2D(), [g])); }
  const st = new Map(); for (const e of W.graph) {
    (adj[e.a] ??= []).push([e, 1]); (adj[e.b] ??= []).push([e, -1]); const p = new Path2D(), X = e.q.map(q => q[0]), Z = e.q.map(q => q[2]); e.q.forEach((q, i) => i ? p.lineTo(q[0], q[2]) : p.moveTo(q[0], q[2])); const r = { p, w: Math.max(3, 2 * e.q.reduce((s, q) => s + q[3], 0) / e.q.length), c: e.c, t: e.t }; RU.push(r); range(Math.min(...X) - 9, Math.min(...Z) - 9, Math.max(...X) + 9, Math.max(...Z) + 9, k => (RB[k] ??= []).push(r));
    if (e.n && e.L > (st.get(e.n)?.L || 25)) st.set(e.n, e);
  }
  for (const [n, e] of st) { const i = Math.max(1, e.q.length >> 1), a = e.q[i - 1], b = e.q[i]; let h = Math.atan2(b[2] - a[2], b[0] - a[0]); if (Math.abs(h) > Math.PI / 2) h += Math.PI; rues.push({ n, x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, h, c: e.c, L: e.L, t: e.t }); } rues.sort((a, b) => a.c - b.c || b.L - a.L);
}
/* dessin en mètres ; k = pixels par mètre */
function peindre(g, R, bati, k) {
  const m = w => Math.max(w, 1.1 / k); g.lineCap = g.lineJoin = 'round'; for (const n of ['terre', 'sable', 'vert', 'sport', 'eau']) { g.fillStyle = C[n]; g.fill(P[n], 'evenodd'); }
  g.setLineDash([]); g.strokeStyle = C.rue; g.globalAlpha = .45; for (const r of R) if (r.c >= 8 && !r.t) { g.lineWidth = m(r.w); g.stroke(r.p); } g.globalAlpha = 1; if (bati) { g.fillStyle = C.bati; g.fill(bati, 'evenodd'); }
  g.strokeStyle = C.rail; g.lineWidth = m(2.2); g.setLineDash([7, 5]); g.stroke(P.rail); g.setLineDash([]);
  g.globalAlpha = .55; g.strokeStyle = C.tunnel; for (const r of R) if (r.t) { g.lineWidth = m(r.w); g.stroke(r.p); } g.globalAlpha = 1;
  g.strokeStyle = C.bord; for (const r of R) if (!r.t && r.c < 8) { g.lineWidth = m(r.w) + 2.4; g.stroke(r.p); } for (let c = 7; c >= 0; c--) { g.strokeStyle = c < 1 ? C.auto : c < 4 ? C.axe : C.rue; for (const r of R) if (!r.t && r.c === c) { g.lineWidth = m(r.w); g.stroke(r.p); } }
}
function tuile(b) {
  let t = tuiles.get(b); if (t) { tuiles.delete(b); tuiles.set(b, t); return t; } t = document.createElement('canvas'); t.width = t.height = T * PXM; const g = t.getContext('2d'), u = b % NI, v = b / NI | 0; g.fillStyle = C.mer; g.fillRect(0, 0, t.width, t.height); g.scale(PXM, PXM); g.translate(-(TX + u * T), 2400 - v * T); peindre(g, RB[b] || [], B[b], PXM);
  tuiles.set(b, t); if (tuiles.size > 48) tuiles.delete(tuiles.keys().next().value); return t;
}
const pastille = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = C.gps; g.fill(); g.lineWidth = r * .32; g.strokeStyle = '#fff'; g.stroke(); };
const fleche = (g, s) => { g.beginPath(); g.moveTo(0, -s); g.lineTo(s * .72, s * .8); g.lineTo(0, s * .38); g.lineTo(-s * .72, s * .8); g.closePath(); g.fillStyle = '#fff'; g.strokeStyle = '#101316'; g.lineWidth = s * .22; g.lineJoin = 'round'; g.stroke(); g.fill(); };
/* repère d'un radar automatique : appareil photo sur pastille jaune */
const picto = (g, r) => { g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = '#f0b21c'; g.fill(); g.lineWidth = r * .2; g.strokeStyle = '#101316'; g.stroke(); g.fillStyle = '#101316'; g.fillRect(-r * .6, -r * .34, r * 1.2, r * .8); g.fillRect(-r * .26, -r * .54, r * .52, r * .3); g.beginPath(); g.arc(0, r * .06, r * .25, 0, 7); g.fillStyle = '#f0b21c'; g.fill(); };
const radars = (g, a, k, r, x, z, R) => { if (!W.layers.radars?.visible) return; for (const o of W.radars) { if (Math.abs(o.x - x) > R || Math.abs(o.z - z) > R) continue; g.save(); g.translate(o.x, o.z); g.rotate(-a); g.scale(1 / k, 1 / k); picto(g, r); g.restore(); } };
/* police : zone à quitter (cercle) et fourgon, qui clignotent en rouge et bleu */
const zone = (g, k) => { const p = W.police; if (!p) return; const r = p.t % .9 < .45; g.beginPath(); g.arc(p.x, p.z, p.r, 0, 7); g.fillStyle = r ? 'rgba(230,40,55,.3)' : 'rgba(45,95,255,.34)'; g.fill(); g.lineWidth = 2.5 / k; g.strokeStyle = r ? '#ff4656' : '#5b8bff'; g.stroke(); };
const fourgon = (g, r) => { const a = W.police.t % .9 < .45; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = a ? '#e62837' : '#2d5fff'; g.fill(); g.lineWidth = r * .3; g.strokeStyle = '#fff'; g.stroke(); };
const police = (g, k, r) => { if (!W.police) return; zone(g, k); g.save(); g.translate(W.police.x, W.police.z); g.scale(1 / k, 1 / k); fourgon(g, r); g.restore(); };
const ligne = g => { const q = gps.trajet; g.beginPath(); q.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); };
/* ---------- radar ---------- */
const TH = 42 * Math.PI / 180, PE = 520, CT = 540, BAS = 46; let zr = 1.15, ctx, boite, dpr = 1;
export function radar(el, x, z, h, v, dt) {
  if (!P) return; if (!ctx) { boite = el; const c = el.querySelector('canvas'); dpr = Math.min(2, devicePixelRatio || 1); c.width = c.height = CT * dpr; c.style.cssText = `width:${CT}px;height:${CT}px;transform:translate(-50%,-50%) translateY(${BAS}px) perspective(${PE}px) rotateX(${TH}rad)`; ctx = c.getContext('2d', { alpha: false }); }
  zr += (Math.max(.6, 1.25 - Math.abs(v) * .015) - zr) * Math.min(1, dt * 1.5); const g = ctx, k = zr; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = C.mer; g.fillRect(0, 0, CT, CT); g.translate(CT / 2, CT / 2); g.rotate(h - Math.PI); g.scale(k, k); g.translate(-x, -z);
  const r = CT / 2 * 1.42 / k; let neuf = 2; for (let j = Math.floor((z - r + 2400) / T); j <= Math.floor((z + r + 2400) / T); j++) for (let i = Math.floor((x - r - TX) / T); i <= Math.floor((x + r - TX) / T); i++) { if (i < 0 || j < 0 || i >= NI || j >= NJ) continue; const b = j * NI + i; if (!tuiles.has(b) && neuf-- <= 0) continue; g.drawImage(tuile(b), TX + i * T, j * T - 2400, T + .4, T + .4); }
  if (gps.trajet) { g.lineCap = g.lineJoin = 'round'; ligne(g); g.lineWidth = 8.5; g.strokeStyle = '#5d1746'; g.stroke(); g.lineWidth = 6; g.strokeStyle = C.gps; g.stroke(); } radars(g, h - Math.PI, k, 11, x, z, r); police(g, k, 9);
  // repères tenus au bord du cadre quand ils en sortent
  const w = boite.clientWidth / 2 - 13, H = boite.clientHeight / 2 - 13, sn = Math.sin(h - Math.PI), cs = Math.cos(h - Math.PI), pose = (e, dx, dz) => { let a = (dx * cs - dz * sn) * k, b = (dx * sn + dz * cs) * k; const m = Math.max(1, Math.hypot(a, b) / 240); a /= m; b /= m; const s = PE / (PE - b * Math.sin(TH)); a *= s; b = b * Math.cos(TH) * s + BAS; const u = Math.min(1, w / Math.max(1e-3, Math.abs(a)), b < 0 ? H / -b : H / Math.max(1e-3, b)); if (u < 1) { a *= u; b = Math.max(-H, Math.min(H, b)); } e.style.transform = `translate(-50%,-50%) translate(${a.toFixed(1)}px,${b.toFixed(1)}px)`; };
  pose(boite.querySelector('.n'), 0, -1e4); const e = boite.querySelector('.b'); e.hidden = !gps.but; if (gps.but) pose(e, gps.but.x - x, gps.but.z - z); boite.querySelector('.f').style.transform = `translate(-50%,-50%) translateY(${BAS}px)`;
}
/* ---------- écran GPS de la voiture : carte orientée dans le sens de la marche, rue et distance restante ---------- */
let ze = 2.2;
export function ecran(g, w, h, p, dt, rue) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = C.mer; g.fillRect(0, 0, w, h); if (!P) return; const k = ze += (Math.max(1.5, 2.5 - Math.abs(p.v) * .04) - ze) * Math.min(1, dt * 1.5), cy = h * .66; g.translate(w / 2, cy); g.rotate(p.h - Math.PI); g.scale(k, k); g.translate(-p.x, -p.z);
  const r = Math.hypot(w / 2, cy) / k; let neuf = 2; for (let j = Math.floor((p.z - r + 2400) / T); j <= Math.floor((p.z + r + 2400) / T); j++) for (let i = Math.floor((p.x - r - TX) / T); i <= Math.floor((p.x + r - TX) / T); i++) { if (i < 0 || j < 0 || i >= NI || j >= NJ) continue; const b = j * NI + i; if (!tuiles.has(b) && neuf-- <= 0) continue; g.drawImage(tuile(b), TX + i * T, j * T - 2400, T + .4, T + .4); }
  if (gps.trajet) { g.lineCap = g.lineJoin = 'round'; ligne(g); g.lineWidth = 6.5; g.strokeStyle = '#5d1746'; g.stroke(); g.lineWidth = 4.5; g.strokeStyle = C.gps; g.stroke(); } if (gps.but) pastille(g, gps.but.x, gps.but.z, 9 / k); radars(g, p.h - Math.PI, k, 17, p.x, p.z, r); police(g, k, 14);
  g.setTransform(1, 0, 0, 1, w / 2, cy); fleche(g, 24); g.setTransform(1, 0, 0, 1, 0, 0); g.textBaseline = 'middle'; g.fillStyle = 'rgba(12,14,17,.86)'; g.fillRect(0, h - 62, w, 62); g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = '600 40px -apple-system,"Helvetica Neue",Arial,sans-serif'; const d = gps.trajet ? gps.reste < 950 ? Math.round(gps.reste / 10) * 10 + ' m' : (gps.reste / 1000).toFixed(1).replace('.', ',') + ' km' : ''; g.fillText(rue || '', 22, h - 30, w - (d ? 215 : 44)); if (d) { g.fillStyle = C.gps; g.textAlign = 'right'; g.fillText(d, w - 22, h - 30); }
}
/* ---------- itinéraire ---------- */
function proche(x, z, y) { let b = null; for (const e of W.graph) for (let i = 1; i < e.q.length; i++) { const p = e.q[i - 1], q = e.q[i], dx = q[0] - p[0], dz = q[2] - p[2], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[2]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(p[0] + dx * t - x, p[2] + dz * t - z) + (y === undefined ? e.t ? 15 : 0 : Math.abs(p[1] + (q[1] - p[1]) * t - y) * 4) + (e.c > 8 ? 60 : 0); if (!b || d < b.d) b = { d, e, i, x: p[0] + dx * t, z: p[2] + dz * t }; } return b; }
const cout = e => e.L / Math.max(4, Math.min(70, e.v || 30)) * (e.c === 8 ? 2.5 : e.c > 8 ? 9 : 1);
export function calcule(x, z, y) {
  if (!gps.but) return; const A = proche(x, z, y), Z = proche(gps.but.x, gps.but.z), D = new Map(), F = [], ajoute = (n, d, p) => { if (d < (D.get(n)?.d ?? 1e9)) { D.set(n, { d, p }); F.push([d, n]); let i = F.length - 1; while (i) { const j = (i - 1) >> 1; if (F[j][0] <= F[i][0]) break; [F[i], F[j]] = [F[j], F[i]]; i = j; } } };
  const haut = () => { const t = F[0], l = F.pop(); if (F.length) { F[0] = l; let i = 0; for (;;) { let m = i; for (const j of [2 * i + 1, 2 * i + 2]) if (j < F.length && F[j][0] < F[m][0]) m = j; if (m === i) break; [F[i], F[m]] = [F[m], F[i]]; i = m; } } return t; };
  const bout = (b, s) => s > 0 ? [[b.x, b.z], ...b.e.q.slice(b.i).map(q => [q[0], q[2]])] : [[b.x, b.z], ...b.e.q.slice(0, b.i).reverse().map(q => [q[0], q[2]])], lg = q => { let s = 0; for (let i = 1; i < q.length; i++) s += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); return s; };
  if (A.e === Z.e && (!A.e.o || Z.i > A.i || Z.i === A.i && Math.hypot(Z.x - A.e.q[A.i - 1][0], Z.z - A.e.q[A.i - 1][2]) >= Math.hypot(A.x - A.e.q[A.i - 1][0], A.z - A.e.q[A.i - 1][2]))) { const i = A.i, j = Z.i, m = j >= i ? A.e.q.slice(i, j) : A.e.q.slice(j, i).reverse(); gps.trajet = [[A.x, A.z], ...m.map(q => [q[0], q[2]]), [Z.x, Z.z]]; gps.reste = lg(gps.trajet); return; }
  const v = e => cout(e) / (e.L || 1); ajoute(A.e.b, lg(bout(A, 1)) * v(A.e), [A, 1]); if (!A.e.o) ajoute(A.e.a, lg(bout(A, -1)) * v(A.e), [A, -1]); const fin = [[Z.e.a, lg(bout(Z, -1)) * v(Z.e), -1]]; if (!Z.e.o) fin.push([Z.e.b, lg(bout(Z, 1)) * v(Z.e), 1]); const vu = new Set();
  while (F.length) { const [d, n] = haut(); if (vu.has(n)) continue; vu.add(n); if (fin.every(f => vu.has(f[0]))) break; for (const [e, s] of adj[n] || []) if (!(e.o && s < 0)) ajoute(s > 0 ? e.b : e.a, d + cout(e), [e, s, n]); }
  let f = null; for (const q of fin) if (D.has(q[0]) && (!f || D.get(q[0]).d + q[1] < f.d)) f = { d: D.get(q[0]).d + q[1], n: q[0], s: q[2] }; if (!f) { gps.trajet = null; gps.reste = 0; return; }
  const O = [bout(Z, f.s).reverse()]; let n = f.n; for (;;) { const p = D.get(n).p; if (p.length === 2) { O.push(bout(p[0], p[1])); break; } const q = p[0].q.map(a => [a[0], a[2]]); O.push(p[1] > 0 ? q : q.reverse()); n = p[2]; } gps.trajet = O.reverse().flat(); gps.reste = lg(gps.trajet);
}
export function viser(x, z, d) { gps.but = x === null ? null : { x, z }; gps.trajet = null; if (gps.but) calcule(d.x, d.z, d.y); }
/* suit la progression : raccourcit le tracé derrière le véhicule, recalcule s'il s'en écarte, efface à l'arrivée */
export function suivre(p, t) {
  if (!gps.but || t - gps.t < .25) return; gps.t = t; if (Math.hypot(p.x - gps.but.x, p.z - gps.but.z) < 22 || gps.trajet && gps.reste < 16) return viser(null); const q = gps.trajet; if (!q) { if (t - (gps.r || 0) > 15) { gps.r = t; calcule(p.x, p.z, p.y); } return; }
  let b = null; for (let i = 1; i < Math.min(q.length, 60); i++) { const dx = q[i][0] - q[i - 1][0], dz = q[i][1] - q[i - 1][1], u = Math.max(0, Math.min(1, ((p.x - q[i - 1][0]) * dx + (p.z - q[i - 1][1]) * dz) / (dx * dx + dz * dz || 1))), x = q[i - 1][0] + dx * u, z = q[i - 1][1] + dz * u, d = Math.hypot(x - p.x, z - p.z); if (!b || d < b.d - .01) b = { d, i, x, z }; }
  if (!b || b.d > 24) { if (t - (gps.r || 0) > 1.2) { gps.r = t; calcule(p.x, p.z, p.y); } return; } gps.trajet = [[b.x, b.z], ...q.slice(b.i)]; gps.reste = 0; for (let i = 1; i < gps.trajet.length; i++) gps.reste += Math.hypot(gps.trajet[i][0] - gps.trajet[i - 1][0], gps.trajet[i][1] - gps.trajet[i - 1][1]);
}
/* ---------- grande carte ---------- */
export function grande(cv, moi, change) {
  const g = cv.getContext('2d', { alpha: false }), V = { x: 0, z: 0, k: 1 }, pts = new Map(); let raf = 0, d0 = null;
  const dessine = () => {
    raf = 0; const r = cv.getBoundingClientRect(), q = Math.min(2, devicePixelRatio || 1); if (!r.width || !P) return; const w = Math.round(r.width * q), h = Math.round(r.height * q); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const k = V.k * q; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = C.mer; g.fillRect(0, 0, w, h); g.setTransform(k, 0, 0, k, w / 2 - V.x * k, h / 2 - V.z * k); peindre(g, RU, V.k > .3 ? P.bati : null, k);
    if (gps.trajet) { g.lineCap = g.lineJoin = 'round'; ligne(g); g.lineWidth = Math.max(6, 6 * q / k); g.strokeStyle = C.gps; g.stroke(); }
    zone(g, k / q); g.setTransform(q, 0, 0, q, 0, 0); const S = (x, z) => [(x - V.x) * V.k + r.width / 2, (z - V.z) * V.k + r.height / 2], pris = [], libre = (x, y, a, b) => { if (x < -a || y < -20 || x > r.width + a || y > r.height + 20) return false; for (const p of pris) if (Math.abs(p[0] - x) < (p[2] + a) / 2 && Math.abs(p[1] - y) < (p[3] + b) / 2) return false; pris.push([x, y, a, b]); return true; }; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    if (W.layers.radars?.visible) for (const o of W.radars) { const [x, y] = S(o.x, o.z), s = V.k > .5 ? 10 : 7; pris.push([x, y, s * 2, s * 2]); g.save(); g.translate(x, y); picto(g, s); g.restore(); }
    g.font = '600 13px -apple-system,"Helvetica Neue",Arial,sans-serif'; for (const l of lieux) { const [x, y] = S(l.x, l.z), a = g.measureText(l.n).width + 10; if (!libre(x, y, a, 20)) continue; g.lineWidth = 3.5; g.strokeStyle = '#101316'; g.strokeText(l.n, x, y); g.fillStyle = '#fff'; g.fillText(l.n, x, y); }
    if (V.k > .75) { g.font = '500 11.5px -apple-system,"Helvetica Neue",Arial,sans-serif'; for (const l of rues) { if (V.k < 1.5 && l.c > 4 || l.c > 8) continue; const [x, y] = S(l.x, l.z), a = g.measureText(l.n).width; if (l.L * V.k < a * .5 && V.k < 2.4 || !libre(x, y, a * Math.abs(Math.cos(l.h)) + 14, a * Math.abs(Math.sin(l.h)) + 14)) continue; g.save(); g.translate(x, y); g.rotate(l.h); g.lineWidth = 3; g.strokeStyle = l.t ? '#3a3f45' : '#22262a'; g.strokeText(l.n, 0, 0); g.fillStyle = '#e9ebea'; g.fillText(l.n, 0, 0); g.restore(); } }
    if (W.police) { g.save(); g.translate(...S(W.police.x, W.police.z)); fourgon(g, 8); g.restore(); } if (gps.but) pastille(g, ...S(gps.but.x, gps.but.z), 8); const m = moi(), [x, y] = S(m.x, m.z); g.save(); g.translate(x, y); g.rotate(Math.PI - m.h); fleche(g, 12); g.restore();
  };
  const demande = () => { raf ||= requestAnimationFrame(dessine); }, borne = () => { V.x = Math.max(-2200, Math.min(2200, V.x)); V.z = Math.max(-2400, Math.min(2400, V.z)); demande(); }, monde = (x, y) => { const r = cv.getBoundingClientRect(); return [V.x + (x - r.left - r.width / 2) / V.k, V.z + (y - r.top - r.height / 2) / V.k]; };
  const zoom = (f, x, y) => { const r = cv.getBoundingClientRect(); x ??= r.left + r.width / 2; y ??= r.top + r.height / 2; const a = monde(x, y); V.k = Math.max(.14, Math.min(5, V.k * f)); const b = monde(x, y); V.x += a[0] - b[0]; V.z += a[1] - b[1]; borne(); }, vise = (x, z) => { viser(x, z, moi()); demande(); change(); };
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .012 : .0022)), e.clientX, e.clientY); }, { passive: false });
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); d0 = { x: e.clientX, y: e.clientY, bouge: pts.size > 1 }; });
  cv.addEventListener('pointermove', e => { const a = pts.get(e.pointerId); if (!a) return; const n = [e.clientX, e.clientY]; if (pts.size === 2) { const o = [...pts].find(p => p[0] !== e.pointerId)[1]; zoom(Math.hypot(n[0] - o[0], n[1] - o[1]) / Math.max(1, Math.hypot(a[0] - o[0], a[1] - o[1])), (n[0] + o[0]) / 2, (n[1] + o[1]) / 2); } if (Math.hypot(n[0] - d0.x, n[1] - d0.y) > 5) d0.bouge = true; if (d0.bouge) { V.x -= (n[0] - a[0]) / V.k / pts.size; V.z -= (n[1] - a[1]) / V.k / pts.size; borne(); } pts.set(e.pointerId, n); });
  const fin = e => { if (pts.delete(e.pointerId) && e.type === 'pointerup' && !d0.bouge && e.button === 0) vise(...monde(e.clientX, e.clientY)); }; cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin);
  cv.addEventListener('keydown', e => { const p = 90 / V.k, a = { ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, -p], ArrowDown: [0, p] }[e.key]; if (a) { V.x += a[0]; V.z += a[1]; borne(); } else if (e.key === '+' || e.key === '=') zoom(1.3); else if (e.key === '-') zoom(1 / 1.3); else if (e.key === 'Enter') vise(V.x, V.z); else return; e.preventDefault(); }); new ResizeObserver(demande).observe(cv);
  return { V, demande, zoom, centre: k => { const m = moi(); V.x = m.x; V.z = m.z; if (k) V.k = k; borne(); } };
}
