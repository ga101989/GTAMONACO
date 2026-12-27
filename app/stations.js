/* Quatre stations-service inventées (enseigne de station.js) : place des Moulins, rue Grimaldi, boulevard Charles III, avenue du 3 Septembre.
   Le contour et l'altitude des dalles viennent de pipeline/place.py (essence0.json à essence3.json). Tout est construit en code, sans photo.
   Repère de chaque site, en mètres : origine O, u le long de la rue, d vers la rue (mêmes repères que dans place.py). */
import { groundH } from './world.js';
import { D } from './ville.js';
import * as THREE from 'three';
import { Atelier, toile, rnd, lin } from './atelier.js';
import { BLANC, NUIT, TURQ, GRIS, SOMBRE, NOIR, BETON, JAUNE, PRIX, W1, Z, tube, face, bloc, arceau, potelet, poubelle, dalle, lisiere, bateau, pompe, auvent, boutique, totem, recharge, gonflage, matieres } from './station.js';
const PI = Math.PI, repere = (O, cs, sn) => ({ O, cs, sn, ANG: Math.atan2(sn, cs), V: (u, d) => [O[0] + u * cs - d * sn, O[1] + u * sn + d * cs], loc: (x, z) => [(x - O[0]) * cs + (z - O[1]) * sn, -(x - O[0]) * sn + (z - O[1]) * cs] });
/* sol : cadre du dessin [u, d, largeur, profondeur] ; ilot : { u, d, l demi-longueur, pompes } ; toit : { u, d, L, P } ; boutique : [u, d, angle] ; bord : trottoir côté rue ;
   bateaux : entrée et sortie (u) ; bornes : potelets entre les deux ; places : recharge [u, d, angle] du milieu de la place ; murs : [u0, d0, u1, d1, bas, haut, grille] */
export const SITES = [
  { nom: 'essence0', ...repere([252.5, -840], -.217, .976), sol: [-30, -10, 60, 18], ilot: { u: 0, d: -.35, l: 4.7, pompes: [-1.95, 1.95], col: 3.7 }, toit: { u: 0, d: -.35, L: 5.9, P: 4.3 }, boutique: [-24.4, 1.2, -PI / 2],
    bord: (u, d) => d > 2.4 && u > -22 && u < 25 ? u : null, bateaux: [[-16.5, -9], [9.5, 16.5]], bornes: [[-7.6, 8.4], [18, 23.6]], murs: [[-19.2, -7.35, -7.1, -6.2, -.3, .16, 1], [-7.1, -6.2, 9.1, -4.85, -.3, .16, 1], [9.1, -4.85, 21.5, -4.55, -.3, .16, 1], [21.5, -4.55, 29.1, -3.95, -.3, .16, 1]], places: [[12.3, -2.95, 0], [18.2, -2.85, 0]], air: [22.6, -3.9, 0], totem: [25.6, -.6, PI / 2], bacs: [[-18.6, 1.9], [6.6, -4.4]], fleches: [[-11.5, 2.6, -.35], [-9, -2.6, 0], [8.4, 2.3, .2], [8.2, -1.9, .3]] },
  { nom: 'essence1', ...repere([-360, 178.7], -.622, .783), sol: [-2, -22, 30, 26], ilot: { u: 14.3, d: -4.7, l: 3.7, pompes: [-1.45, 1.45], col: 2.95 }, toit: { u: 14.3, d: -4.7, L: 4.8, P: 3.6 }, monde: [-353.17, 187.31, Math.atan2(.974, -.228)],
    bord: (u, d) => d > -1.1 && u > .5 && u < 25 ? u : null, bateaux: [[2.6, 8.6], [19.6, 24.2]], bornes: [[9.8, 18.6]], places: [[16.4, -11.6, -.447]], air: [22.3, -8.9, .75], totem: [.55, -1.15, PI / 2], bacs: [[12.9, -10.6]], murs: [[1.05, -14.05, 7.75, -19.35, -2.4, 1.05, 1]], fleches: [[6.6, -2.4, -.2], [7.2, -4.6, -.35], [20.6, -2.6, .3], [20.4, -6.6, .4]] },
  { nom: 'essence2', ...repere([-1025.6, 1094.4], .449, -.893), sol: [-1, -1, 22, 12], ilot: { u: 9.4, d: 1.15, l: 4.3, pompes: [-1.9, 1.9], col: 3.5 }, toit: { u: 9.4, d: 3.35, L: 5.1, P: 3.2 }, cabine: [14.95, .15],
    bord: (u, d) => d > 6.2 ? u : null, bateaux: [[1.2, 6], [14.2, 18.6]], bornes: [[7.2, 12.6]], places: [], air: [2.6, .45, 0], totem: [.75, 3.2, PI / 2], bacs: [[14.45, .8]], murs: [[-.1, -.12, 19.2, -.12, -.4, 1.75, 1], [19.2, -.12, 19.2, 3.4, -.4, 2.7], [19.2, 3.4, 19.2, 6.3, -.4, 1.1]], fleches: [[15.2, 4.4, PI], [3.2, 4.6, PI - .25]] },
  { nom: 'essence3', ...repere([-1897, 1846.5], .994, -.11), sol: [-2, -3, 32, 16], ilot: { u: 8.6, d: 5.1, l: 4, pompes: [-1.6, 1.6], col: 3.2 }, toit: { u: 8.6, d: 5.1, L: 5.1, P: 4.1 }, boutique: [19.7, -.05, 0],
    bord: (u, d) => d > 9 && u > -1.2 && u < 28.5 ? u : null, bateaux: [[-.6, 4], [13.6, 19.4]], bornes: [[5.2, 12.4], [20.6, 27.6]], places: [[15.6, 1.4, 0]], air: [.9, .5, 0], totem: [27.3, 8.4, PI / 2], bacs: [[19.1, 4.2]], murs: [[-1, -.15, 19.3, -.15, -.4, .55, 1], [19.3, -.15, 28.5, -1.6, -.4, .55, 1]], fleches: [[14.4, 7.4, PI], [14.2, 3.9, PI - .2], [2.6, 7.2, PI - .3], [2.4, 3.6, PI - .3]] }
];
/* ---------- sol dessiné : enrobé, aire bétonnée, caniveaux à grille, traces, flèches, places de recharge, regards des cuves ---------- */
const dessin = S => { const [S0, N0, SW, NW] = S.sol, w = 2048, h = Math.min(2048, 2 ** Math.round(Math.log2(w * NW / SW))), { ilot: I, toit: T } = S; return toile(w, h, g => {
  g.scale(w / SW, h / NW); g.translate(-S0, NW + N0); g.scale(1, -1); g.fillStyle = '#57585a'; g.fillRect(S0, N0, SW, NW);
  for (let i = 0; i < 180; i++) { g.fillStyle = rnd() < .5 ? 'rgba(20,20,22,.05)' : 'rgba(200,198,190,.035)'; g.beginPath(); g.ellipse(S0 + rnd() * SW, N0 + rnd() * NW, .4 + rnd() * 2.2, .3 + rnd() * 1.2, rnd() * 6, 0, 7); g.fill(); }
  const a = T.u - T.L, b = T.u + T.L, c = Math.max(T.d - T.P, I.d - T.P), d = T.d + T.P, n = Math.round((b - a) / 3.6), p = (b - a) / n, m = (c + d) / 2; g.fillStyle = '#a5a29a'; g.fillRect(a, c, b - a, d - c);
  for (let i = 0; i < n; i++) for (const y of [c, m]) { g.fillStyle = `rgba(${rnd() < .5 ? '255,250,240' : '60,58,54'},${.03 + rnd() * .05})`; g.fillRect(a + i * p, y, p, (d - c) / 2); } g.strokeStyle = '#4c4a46'; g.lineWidth = .035; for (let i = 1; i < n; i++) { g.beginPath(); g.moveTo(a + i * p, c); g.lineTo(a + i * p, d); g.stroke(); }
  g.fillStyle = '#6d7072'; for (const r of [[a - .24, c - .24, b - a + .48, .24], [a - .24, d, b - a + .48, .24], [a - .24, c, .24, d - c], [b, c, .24, d - c]]) g.fillRect(...r); g.fillStyle = '#17181a'; for (let s = a - .2; s < b + .2; s += .075) for (const y of [c - .2, d + .04]) g.fillRect(s, y, .035, .16); for (let y = c; y < d; y += .075) for (const s of [a - .2, b + .04]) g.fillRect(s, y, .16, .035);
  const V = S.cabine ? [I.d + 1.9, I.d + 3.5] : [I.d - 3.1, I.d - 1.55, I.d + 1.55, I.d + 3.1]; for (const y of V) for (let k = 0; k < 5; k++) { g.strokeStyle = 'rgba(18,18,20,.022)'; g.lineWidth = .16 + rnd() * .12; g.beginPath(); g.moveTo(a - 4, y + (rnd() - .5)); g.bezierCurveTo(a, y + (rnd() - .5) * .25, b, y + (rnd() - .5) * .25, b + 4, y + (rnd() - .5)); g.stroke(); }
  for (let i = 0; i < 34; i++) { const s = I.u + I.pompes[i & 1] + (rnd() - .5) * 3.6, y = I.d + (S.cabine || rnd() < .5 ? 1 : -1) * (1.4 + rnd() * 1.9), r = .05 + rnd() * rnd() * .4, q = g.createRadialGradient(s, y, 0, s, y, r); q.addColorStop(0, `rgba(12,11,10,${.25 + rnd() * .35})`); q.addColorStop(1, 'rgba(12,11,10,0)'); g.fillStyle = q; g.beginPath(); g.arc(s, y, r, 0, 7); g.fill(); }
  for (const [s, y, r] of S.fleches) { g.fillStyle = 'rgba(236,236,230,.88)'; g.save(); g.translate(s, y); g.rotate(r); g.fillRect(-1.1, -.08, 1.35, .16); g.beginPath(); g.moveTo(.25, -.34); g.lineTo(1.15, 0); g.lineTo(.25, .34); g.fill(); g.restore(); }
  for (const [s, y, r] of S.places) { g.save(); g.translate(s, y); g.rotate(r); g.fillStyle = 'rgba(25,150,140,.42)'; g.strokeStyle = 'rgba(236,236,230,.88)'; g.lineWidth = .1; g.fillRect(-2.7, -1.15, 5.4, 2.3); g.strokeRect(-2.7, -1.15, 5.4, 2.3); g.fillStyle = 'rgba(240,242,238,.9)'; g.beginPath(); for (const [X, Y] of [[.1, .75], [-.35, -.1], [-.05, -.1], [-.15, -.75], [.35, .15], [.05, .15]]) g.lineTo(Y * .9, -X); g.fill(); g.restore(); }
  const cu = S.cabine ? [b - 1, I.d + 4.7] : [a - 1.6, I.d - .1]; for (let k = 0; k < 4; k++) { const s = cu[0] - (k & 1) * 1.05, y = cu[1] + (k >> 1) * 1.05; g.fillStyle = '#3d4043'; g.beginPath(); g.arc(s, y, .36, 0, 7); g.fill(); g.strokeStyle = '#8b8f92'; g.lineWidth = .05; g.stroke(); g.fillStyle = PRIX[k][2]; g.beginPath(); g.arc(s, y, .1, 0, 7); g.fill(); }
}, false); };
/* cabine de paiement automatique (4 × 1,9 m), façade vers la rue */
function cabine(A) {
  bloc(A, 'sol2', -.1, 4.1, -.5, .08, 0, 2.05, .05, BETON); bloc(A, 'peint', 0, 4, .08, 2.75, .05, 1.9, .06, BLANC); A.boite('peint', -.12, 4.12, 2.75, 3.4, 0, 2.25, NUIT); A.boite('lum', -.13, 4.13, 2.72, 2.77, .0, 2.26, TURQ); face(A, 'signe', .15, 3.85, 2.8, 3.353, 2.256, Z.auvent);
  bloc(A, 'peint', .25, 1.15, .5, 2.05, 1.85, 2.0, .04, SOMBRE); face(A, 'signe', .3, 1.1, .95, 1.95, 2.006, [[1452 / 2048, 1 - 604 / 1024], [1992 / 2048, 1 - 604 / 1024], [1992 / 2048, 1 - 150 / 1024], [1452 / 2048, 1 - 150 / 1024]]); face(A, 'signe', 1.4, 2.3, 1.0, 1.9, 1.91, Z.affiche(1)); A.boite('peint', 2.75, 3.65, .1, 2.2, 1.9, 1.93, GRIS); A.boite('inox', 2.84, 2.9, .95, 1.25, 1.93, 1.99, SOMBRE);
  for (const e of [[0, PI / 2, 0], [4, -PI / 2, 1]]) A.dans(e[0], 0, 0, e[1], A => face(A, 'signe', e[2] ? -1.45 : .55, e[2] ? -.55 : 1.45, 1.0, 1.9, .012, Z.affiche(3 - e[2] * 3)));
}
/* bac planté */
const bac = A => { bloc(A, 'sol2', -.55, .55, -.15, .55, -.32, .32, .06, BETON); for (let i = 0; i < 6; i++) A.tour('peint', -.4 + i * .16, .5, (i % 2 - .5) * .16, [[.1, 0], [.2, .16], [.18, .4], [0, .56]], 7, lin(i % 3 ? '#356228' : '#4d7a35')); };
/* muret de soutènement, couvertine, et grille */
function mur(A, V, [u0, d0, u1, d1, bas, haut, grille], obst) {
  const L = Math.hypot(u1 - u0, d1 - d0), n = Math.max(1, Math.round(L / 2.4)), [ax, az] = V(u0, d0), [bx, bz] = V(u1, d1), an = Math.atan2(bz - az, bx - ax);
  for (let i = 0; i < n; i++) { const m = (i + .5) / n, x = ax + (bx - ax) * m, z = az + (bz - az) * m, y = groundH(x + (V(0, 1)[0] - V(0, 0)[0]) * .4, z + (V(0, 1)[1] - V(0, 0)[1]) * .4), l = L / n / 2 + .01; A.dans(x, y, z, an, A => {
    A.boite('sol2', -l, l, bas, haut, -.12, .12, BETON); A.boite('sol2', -l, l, haut, haut + .07, -.17, .17, lin('#cfccc3')); if (!grille) return; const h = haut + .07; A.boite('peint', -l, l, h + .98, h + 1.03, -.02, .02, SOMBRE); A.boite('peint', -l, l, h + .08, h + .12, -.02, .02, SOMBRE); A.boite('peint', -l - .02, -l + .03, h, h + 1.05, -.025, .025, SOMBRE); for (let u = -l + .13; u < l; u += .13) A.boite('peint', u - .008, u + .008, h + .1, h + 1, -.008, .008, SOMBRE, false); }); }
  for (let k = 0; k <= L; k += .5) obst(u0 + (u1 - u0) * k / L, d0 + (d1 - d0) * k / L, .28);
}
function construit(S, A, J, poteaux) {
  const { V, ANG, loc, ilot: I, toit: T } = S, obst = (u, d, r, e = 0) => { const [x, z] = V(u, d); poteaux.push([x, z, groundH(x, z) + e, r]); }, pose = (u, d, f, a = 0, dy = 0) => { const [x, z] = V(u, d); A.dans(x, groundH(x, z) + dy, z, ANG + a, f); };
  // îlot : bordure de béton qui suit la pente, bouts arrondis et rayés
  const w = .62, li = I.l, B = []; for (let i = 0; i <= 8; i++) { const a = PI / 2 + i / 8 * PI; B.push([-li + w * Math.cos(a), w * Math.sin(a)]); } for (let i = 1; i < 12; i++) B.push([-li + i * li / 6, -w]); for (let i = 0; i <= 8; i++) { const a = -PI / 2 + i / 8 * PI; B.push([li + w * Math.cos(a), w * Math.sin(a)]); } for (let i = 1; i < 12; i++) B.push([li - i * li / 6, w]);
  const pt = (s, n, h) => { const [x, z] = V(I.u + s, I.d + n); return [x, groundH(x, z) + h, z]; }; B.forEach((p, i) => { const q = B[(i + 1) % B.length], bout = Math.abs(p[0]) >= li - .01 && Math.abs(q[0]) >= li - .01, c = bout ? (i % 2 ? JAUNE : NOIR) : BETON; A.quad('sol2', pt(...p, -.2), pt(...q, -.2), pt(...q, .15), pt(...p, .15), c); A.quad('sol2', pt(...p, .15), pt(...q, .15), pt(q[0] * .97, q[1] * .75, .155), pt(p[0] * .97, p[1] * .75, .155), c); A.quad('sol2', pt(p[0] * .97, p[1] * .75, .155), pt(q[0] * .97, q[1] * .75, .155), pt(q[0] * .97, 0, .155), pt(p[0] * .97, 0, .155), BETON); });
  for (let s = -li + .2; s < li; s += .6) for (const e of [-1, 1]) obst(I.u + s, I.d + e * .32, .3);
  I.pompes.forEach((s, k) => pose(I.u + s, I.d, A => pompe(A, k), 0, .15)); for (const s of [-I.col, I.col]) pose(I.u + s, I.d, A => { bloc(A, 'peint', -.2, .2, 0, 5, -.2, .2, .06, BLANC); bloc(A, 'peint', -.23, .23, 0, 1.1, -.23, .23, .07, NUIT); A.boite('peint', -.21, .21, 1.1, 1.16, -.21, .21, TURQ); });
  for (const s of [-li - .02, li + .02]) pose(I.u + s, I.d, A => arceau(A, .4, .75, GRIS), PI / 2, .15); pose(I.u, I.d, A => { poubelle(A); A.dans(.5, 0, 0, 0, A => { A.tour('peint', 0, 0, 0, [[.13, 0], [.16, .34], [.14, .34], [.12, .05]], 10, NUIT); tube(A, 'peint', [[.02, .1, 0], [.09, .7, .02]], .012, JAUNE, 5); }); }, 0, .15);
  const c = V(T.u, T.d), yA = groundH(...V(I.u, I.d)); A.dans(c[0], yA, c[1], ANG, A => auvent(A, T.L, T.P)); S.lampe = [c[0], c[1], yA];
  // boutique ou cabine, au niveau du sol le plus haut devant elle
  const Q = S.monde || (S.boutique && [...V(S.boutique[0], S.boutique[1]), ANG + S.boutique[2]]); if (Q) {
    const [x, z, a] = Q, F = (u, d) => [x + u * Math.cos(a) - d * Math.sin(a), z + u * Math.sin(a) + d * Math.cos(a)], ob = (u, d, r) => { const p = F(u, d); poteaux.push([...p, groundH(...p), r]); }; let y = -99; for (let u = 0; u <= 8.4; u += .7) y = Math.max(y, groundH(...F(u, 5)));
    A.dans(x, y, z, a, A => { boutique(A); if (!S.monde) A.dans(0, 0, 0, PI / 2, A => { face(A, 'signe', .7, 1.8, 1.0, 2.1, .012, Z.affiche(3)); face(A, 'signe', 2.2, 3.3, 1.0, 2.1, .012, Z.affiche(0)); }); }); for (let u = 0; u <= 8.4; u += .5) ob(u, 4.35, .3); for (let d = .3; d < 4.4; d += .5) for (const u of [.25, 8.15]) ob(u, d, .32); if (!S.monde) for (const u of [-.4, .2]) ob(8.8, 1.7 + u, .3);
  }
  if (S.cabine) { pose(...S.cabine, cabine); for (let u = 0; u <= 4; u += .5) obst(S.cabine[0] + u, S.cabine[1] + 1.75, .3); for (const u of [.2, 3.8]) for (const d of [.4, 1]) obst(S.cabine[0] + u, S.cabine[1] + d, .3); }
  // recharge, gonflage, totem, bacs, murs
  for (const [u, d, a] of S.places) { const p = d => [u - (d) * Math.sin(a), d * Math.cos(a)], [du, dd] = p(-1.5); pose(du, d + dd, recharge, a); obst(du, d + dd, .42); }
  pose(S.air[0], S.air[1], gonflage, S.air[2]); obst(S.air[0], S.air[1], .38); pose(S.totem[0], S.totem[1], totem, S.totem[2]); for (const e of [-.4, 0, .4]) obst(S.totem[0], S.totem[1] + e, .3);
  for (const [u, d] of S.bacs) { pose(u, d, bac, S.boutique || S.monde ? 0 : PI / 2); obst(u, d, .45); } for (const m of S.murs || []) mur(A, V, m, obst);
  // trottoir : bateaux et potelets
  const trie = f => J.contour.map(([x, z]) => [x, z, f(...loc(x, z))]).filter(q => q[2] !== null).sort((a, b) => a[2] - b[2]), plante = (B, u) => { const [x, z, nx, nz] = B(u), X = x - nx * .3, Y = z - nz * .3; A.dans(X, groundH(X, Y), Y, 0, potelet); poteaux.push([X, Y, groundH(X, Y), .14]); }, bord = lisiere(trie(S.bord));
  for (const b of S.bateaux) bateau(A, bord, ...b, 16, 4); for (const [a, b] of S.bornes) { const n = Math.round((b - a) / 1.6); for (let i = 0; i <= n; i++) plante(bord, a + (b - a) * i / n); }
}
/* ---------- assemblage ---------- */
export default async function stations({ ajoute, poteaux, pat }) {
  const L = (await Promise.all(SITES.map(S => fetch(D + S.nom + '.json').then(r => r.ok ? r.json() : null).catch(() => null)))).map((J, i) => J && { S: SITES[i], J, A: new Atelier() }).filter(Boolean); if (!L.length) return [];
  for (const { S, A, J } of L) construit(S, A, J, poteaux);
  const { M, sol } = matieres(pat, L.map(l => l.S.lampe), 'stn'), sans = new Set(['glace', 'signe', 'froid', 'spot', 'lum', 'dedans']);
  for (const { S, A, J } of L) { const t = dessin(S); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; ajoute(dalle(J, S.loc, ...S.sol), sol(t), { ombre: false }); for (const n in A.m) ajoute(A.geometrie(n), M[n], { far: n === 'dedans' || n === 'glace' || n === 'froid' || n === 'inox' ? 160 : 520, ombre: !sans.has(n) }); }
  return L.map(({ S: { lampe: [x, z, y] } }) => ({ x, y, z }));
}
