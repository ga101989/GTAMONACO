/* Station-service de l'avenue Princesse Alice (enseigne inventée) : auvent, pompes, boutique, bornes électriques, totem des prix.
   Le contour de la dalle vient de pipeline/place.py (station.json). Tout est construit en code, sans photo.
   Deux repères, en mètres : F suit la façade de l'immeuble (u vers le nord, d vers la rue) ; S suit la rue (s vers le nord, n vers la rue). */
import * as THREE from 'three';
import { groundH, std } from './world.js';
import { D } from './ville.js';
import { ground } from './traffic.js';
import { lin, Atelier, toile, rnd } from './atelier.js';
const O = [-21.3, -133.5], AF = Math.atan2(-.936, .352), AS = Math.atan2(-.939, -.343), NI = 17, PI = Math.PI;      // NI : axe de l'îlot
const vers = a => (u, d) => [O[0] + u * Math.cos(a) - d * Math.sin(a), O[1] + u * Math.sin(a) + d * Math.cos(a)], F = vers(AF), S = vers(AS);
export const W1 = [1, 1, 1], BLANC = lin('#eef1f2'), NUIT = lin('#0f2f5c'), TURQ = lin('#19b5b0'), GRIS = lin('#8d9498'), SOMBRE = lin('#23282c'), NOIR = lin('#101214'), BETON = lin('#b9b6ae'), JAUNE = lin('#e9b61d'), ROUGE = lin('#c4242b'), VERT = lin('#2f9a4a'), BOIS = lin('#a97b4e');
/* ---------- textures dessinées ---------- */
export const TW = 2048, TH = 1024, uv = (x, y, w, h) => [[x / TW, 1 - (y + h) / TH], [(x + w) / TW, 1 - (y + h) / TH], [(x + w) / TW, 1 - y / TH], [x / TW, 1 - y / TH]];
export const Z = { auvent: uv(4, 4, 1016, 152), boutique: uv(4, 164, 1016, 152), affiche: k => uv(4 + k * 256, 324, 248, 248), borne: uv(4, 580, 248, 440), air: uv(260, 580, 248, 440), porte: uv(516, 580, 248, 248), frigo: uv(772, 580, 248, 440), totem: uv(1028, 4, 364, 1016), pompe: uv(1412, 4, 600, 1016), numero: k => uv(516 + k * 62, 840, 58, 80), sortie: uv(516, 930, 248, 86) };
export const PRIX = [['SP95-E10', '1,899', '#2f9a4a'], ['SP98', '1,989', '#1f7a3c'], ['GAZOLE', '1,819', '#c9a21a'], ['E85', '0,899', '#2a7fb8']];
const atlas = () => toile(TW, TH, g => {
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, T = (s, x, y, f, c, a = 'center', m) => { g.font = f; g.fillStyle = c; g.textAlign = a; g.textBaseline = 'middle'; g.fillText(s, x, y, m); }, H = '"Helvetica Neue",Arial,sans-serif';
  const logo = (x, y, r) => { g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#fff'; g.fill(); g.clip(); for (const [k, c] of [[.05, '#19b5b0'], [.42, '#0f2f5c']]) { g.beginPath(); g.moveTo(x - r, y + r); for (let i = 0; i <= 24; i++) g.lineTo(x - r + i / 12 * r, y + k * r + Math.sin(i / 24 * 9.4 + k * 6) * r * .16); g.lineTo(x + r, y + r); g.fill(); } g.beginPath(); g.arc(x + r * .3, y - r * .38, r * .24, 0, 7); g.fillStyle = '#f2b632'; g.fill(); g.restore(); };
  R(0, 0, TW, TH, '#0f2f5c');
  logo(70, 80, 52); T('LITTORA', 150, 84, `700 104px ${H}`, '#fff', 'left'); T('ÉNERGIES', 1000, 88, `300 62px ${H}`, '#9fe3e0', 'right');
  logo(70, 240, 46); T('Boutique', 146, 242, `600 88px ${H}`, '#fff', 'left'); T('café · presse · pain chaud', 1004, 250, `400 36px ${H}`, '#9fe3e0', 'right', 440);
  // affiches
  [['#7b3f22', '#f6e7d2', 'CAFÉ', 'grand crème', '1,80 €'], ['#0f2f5c', '#ffffff', 'GONFLAGE', 'air et eau', 'GRATUIT'], ['#f4c542', '#51280c', 'FORMULE', 'sandwich + boisson', '6,90 €'], ['#1c7fb0', '#ffffff', 'GLACES', 'au congélateur', '2,50 €']].forEach(([f, c, a, b, p], k) => { const x = k * 256; R(x, 320, 256, 256, f); g.globalAlpha = .18; g.fillStyle = c; g.beginPath(); g.arc(x + 190, 520, 110, 0, 7); g.fill(); g.globalAlpha = 1; T(a, x + 128, 372, `800 46px ${H}`, c, 'center', 226); T(b, x + 128, 420, `400 26px ${H}`, c, 'center', 226); T(p, x + 128, 500, `800 58px ${H}`, c, 'center', 226); });
  // borne de recharge
  R(0, 576, 256, 448, '#eef1f2'); R(0, 576, 256, 54, '#19b5b0'); T('RECHARGE', 128, 604, `700 34px ${H}`, '#fff'); R(38, 660, 180, 124, '#0b1a26'); T('150 kW', 128, 700, `600 36px ${H}`, '#7ff0c8'); T('Disponible', 128, 748, `400 24px ${H}`, '#fff'); g.fillStyle = '#19b5b0'; g.beginPath(); for (const [x, y] of [[140, 816], [92, 900], [124, 900], [112, 974], [168, 880], [134, 880]]) g.lineTo(x, y); g.fill();
  // air et eau
  R(256, 576, 256, 448, '#0f2f5c'); T('AIR', 384, 628, `800 60px ${H}`, '#fff'); T('EAU', 384, 684, `800 60px ${H}`, '#19b5b0'); R(304, 724, 160, 74, '#0b1a26'); T('2,4 bar', 384, 762, `600 36px ${H}`, '#ffce54'); for (const [x, s] of [[334, '–'], [434, '+']]) { g.fillStyle = '#eef1f2'; g.beginPath(); g.arc(x, 850, 32, 0, 7); g.fill(); T(s, x, 850, `700 44px ${H}`, '#0f2f5c'); } T('GRATUIT', 384, 950, `600 34px ${H}`, '#fff');
  // porte, frigo, numéros, sortie
  R(512, 576, 256, 256, '#ffffff'); T('OUVERT', 640, 640, `800 52px ${H}`, '#2f9a4a'); T('7 jours sur 7', 640, 700, `400 28px ${H}`, '#23282c'); T('6 h – 23 h', 640, 760, `700 42px ${H}`, '#23282c');
  R(768, 576, 256, 448, '#dfeef5'); const TE = ['#c4242b', '#2f9a4a', '#e07b1c', '#1f6fb5', '#f2d13a', '#7a3fa0', '#dfe6ea', '#23282c']; for (let l = 0; l < 6; l++) { for (let i = 0; i < 12; i++) { const x = 774 + i * 20.5, y = 588 + l * 73, c = TE[(i / 2 + l * 3 | 0) % 8]; R(x + 1, y + 16, 16, 44, c); R(x + 5, y + 4, 8, 14, c); R(x + 2, y + 30, 14, 12, 'rgba(255,255,255,.75)'); } R(768, 650 + l * 73, 256, 7, '#8d9498'); }
  for (let k = 0; k < 4; k++) { R(514 + k * 62, 836, 60, 86, '#19b5b0'); T(k + 1, 544 + k * 62, 881, `800 66px ${H}`, '#fff'); } R(512, 926, 256, 98, '#0f2f5c'); T('Merci et bonne route', 640, 974, `600 24px ${H}`, '#fff');
  // totem
  logo(1210, 118, 86); T('LITTORA', 1210, 246, `700 74px ${H}`, '#fff', 'center', 330); PRIX.forEach(([n, p, c], k) => { const y = 312 + k * 146; R(1046, y, 328, 132, '#0a0f14'); R(1046, y, 12, 132, c); T(n, 1074, y + 30, `600 32px ${H}`, '#fff', 'left'); T('€/L', 1360, y + 30, `400 24px ${H}`, '#9aa4aa', 'right'); T(p, 1364, y + 88, `700 80px "Courier New",monospace`, '#ffb52e', 'right'); }); T('24 h / 24 · carte bancaire', 1210, 950, `400 27px ${H}`, '#9fe3e0');
  // pompe
  R(1408, 0, 640, 1024, '#eef1f2'); R(1408, 0, 640, 120, '#0f2f5c'); logo(1478, 60, 42); T('LITTORA', 1540, 64, `700 64px ${H}`, '#fff', 'left'); R(1452, 150, 540, 250, '#0b1310'); [['€', '0,00'], ['LITRES', '0,00'], ['€ / L', '1,899']].forEach(([a, b], k) => { T(a, 1476, 192 + k * 82, `500 28px ${H}`, '#8fb9a4', 'left'); T(b, 1970, 192 + k * 82, '700 72px "Courier New",monospace', '#9dffcf', 'right'); });
  R(1452, 424, 250, 180, '#1b242b'); R(1470, 440, 214, 84, '#2d6f9c'); T('Carte bancaire', 1577, 482, `600 26px ${H}`, '#fff'); for (let i = 0; i < 12; i++) R(1722 + (i % 3) * 60, 424 + (i / 3 | 0) * 46, 50, 38, '#c5ccd0'); R(1470, 552, 214, 12, '#05080a');
  PRIX.slice(0, 3).forEach(([n, , c], k) => { const x = 1452 + k * 184; R(x, 630, 172, 210, c); T(n, x + 86, 672, `800 32px ${H}`, '#fff', 'center', 156); g.lineWidth = 5; g.strokeStyle = '#fff'; k === 2 ? g.strokeRect(x + 46, 708, 80, 80) : (g.beginPath(), g.arc(x + 86, 750, 42, 0, 7), g.stroke()); T(k === 2 ? 'B7' : k ? 'E5' : 'E10', x + 86, 752, `700 34px ${H}`, '#fff'); });
  R(1452, 866, 540, 130, '#d5dadd'); [['Défense de fumer', '#c4242b'], ['Coupez le moteur', '#23282c'], ['Téléphone interdit', '#23282c']].forEach(([s, c], k) => T(s, 1722, 890 + k * 40, `600 28px ${H}`, c));
}, false);
/* sol : enrobé, aire bétonnée, caniveau à grille, marquage, taches ; repère S, 1 px = 2 cm */
const S0 = -22, N0 = -2, SW = 42, NW = 38;
const dessinSol = () => toile(2048, 2048, (g, w, h) => {
  g.scale(w / SW, h / NW); g.translate(-S0, NW + N0); g.scale(1, -1); g.fillStyle = '#57585a'; g.fillRect(S0, N0, SW, NW);
  for (let i = 0; i < 260; i++) { g.fillStyle = rnd() < .5 ? 'rgba(20,20,22,.05)' : 'rgba(200,198,190,.035)'; g.beginPath(); g.ellipse(S0 + rnd() * SW, N0 + rnd() * NW, .4 + rnd() * 2.6, .3 + rnd() * 1.4, rnd() * 6, 0, 7); g.fill(); }
  const a = -6.9, b = 6.9, c = NI - 4.75, d = NI + 4.5; g.fillStyle = '#a5a29a'; g.fillRect(a, c, b - a, d - c); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { g.fillStyle = `rgba(${rnd() < .5 ? '255,250,240' : '60,58,54'},${.03 + rnd() * .05})`; g.fillRect(a + i * 4.6, c + j * 4.62, 4.6, 4.62); }
  g.strokeStyle = '#4c4a46'; g.lineWidth = .035; for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(a + i * 4.6, c); g.lineTo(a + i * 4.6, d); g.stroke(); }
  g.fillStyle = '#6d7072'; g.fillRect(a - .24, c - .24, b - a + .48, .24); g.fillRect(a - .24, d, b - a + .48, .24); g.fillRect(a - .24, c, .24, d - c); g.fillRect(b, c, .24, d - c); g.fillStyle = '#17181a'; for (let s = a - .2; s < b + .2; s += .075) for (const n of [c - .2, d + .04]) g.fillRect(s, n, .035, .16); for (let n = c; n < d; n += .075) for (const s of [a - .2, b + .04]) g.fillRect(s, n, .16, .035);
  // traces de pneus et taches d'huile
  for (const n of [NI - 3.35, NI - 1.75, NI + 1.7, NI + 3.3]) for (let k = 0; k < 5; k++) { g.strokeStyle = 'rgba(18,18,20,.022)'; g.lineWidth = .16 + rnd() * .12; g.beginPath(); g.moveTo(-13, n + 2.6 + (rnd() - .5) * 1.2); g.bezierCurveTo(-6, n + (rnd() - .5) * .25, 5, n + (rnd() - .5) * .25, 13, n + 1.8 + (rnd() - .5) * 1.2); g.stroke(); }
  for (let i = 0; i < 46; i++) { const s = (rnd() < .5 ? -2.4 : 2.4) + (rnd() - .5) * 4, n = NI + (rnd() < .5 ? -1 : 1) * (1.5 + rnd() * 2), r = .05 + rnd() * rnd() * .4, q = g.createRadialGradient(s, n, 0, s, n, r); q.addColorStop(0, `rgba(12,11,10,${.25 + rnd() * .35})`); q.addColorStop(1, 'rgba(12,11,10,0)'); g.fillStyle = q; g.beginPath(); g.arc(s, n, r, 0, 7); g.fill(); }
  // marquage : sens de circulation, places de recharge le long de l'immeuble
  g.fillStyle = 'rgba(236,236,230,.88)'; const fleche = (s, n, r) => { g.save(); g.translate(s, n); g.rotate(r); g.fillRect(-1.1, -.08, 1.35, .16); g.beginPath(); g.moveTo(.25, -.34); g.lineTo(1.15, 0); g.lineTo(.25, .34); g.fill(); g.restore(); }; fleche(-9, NI - 2.5, .1); fleche(-9.2, NI + 3.2, -.15); fleche(8.7, NI - 2.2, .35); fleche(8.7, NI + 2.6, .12);
  g.save(); g.transform(Math.cos(AF - AS), Math.sin(AF - AS), -Math.sin(AF - AS), Math.cos(AF - AS), 0, 0);      // repère F
  g.strokeStyle = 'rgba(236,236,230,.88)'; g.lineWidth = .1; for (const u of [12.9, 18.5]) { g.fillStyle = 'rgba(25,150,140,.42)'; g.fillRect(u, .35, 5.5, 2.3); g.strokeRect(u, .35, 5.5, 2.3); g.fillStyle = 'rgba(240,242,238,.9)'; g.beginPath(); for (const [x, y] of [[.1, .75], [-.35, -.1], [-.05, -.1], [-.15, -.75], [.35, .15], [.05, .15]]) g.lineTo(u + 2.75 + y * .9, 1.5 - x); g.fill(); }
  for (let u = 3.6; u < 11; u += .62) { g.fillStyle = 'rgba(236,236,230,.6)'; g.fillRect(u, 5.35, .32, 1.05); } g.restore();
  // regards des cuves
  for (const [s, n] of [[-11.4, 13.4], [-12.6, 14.2], [-10.3, 12.6], [10.6, 14.9]]) { g.fillStyle = '#3d4043'; g.beginPath(); g.arc(s, n, .38, 0, 7); g.fill(); g.strokeStyle = '#8b8f92'; g.lineWidth = .05; g.stroke(); g.fillStyle = [PRIX[0][2], PRIX[1][2], PRIX[2][2], '#8b8f92'][(s * 7 | 0) & 3]; g.beginPath(); g.arc(s, n, .1, 0, 7); g.fill(); }
}, false);
/* ---------- pièces ---------- */
export function tube(A, m, P, r, col, k = 6) {
  const n = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; return new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); }), X = new THREE.Vector3(), Y = new THREE.Vector3(), ref = Math.abs(n[0].y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const C = P.map((p, i) => { X.crossVectors(n[i], ref); if (X.lengthSq() < .02) X.crossVectors(n[i], new THREE.Vector3(0, 0, 1)); X.normalize(); Y.crossVectors(X, n[i]); ref.copy(Y); return Array.from({ length: k }, (_, j) => { const a = j / k * 2 * PI, c = Math.cos(a), s = Math.sin(a), v = [X.x * c + Y.x * s, X.y * c + Y.y * s, X.z * c + Y.z * s]; return [[p[0] + v[0] * r, p[1] + v[1] * r, p[2] + v[2] * r], v]; }); });
  for (let i = 1; i < P.length; i++) for (let j = 0; j < k; j++) { const [a, na] = C[i - 1][j], [b, nb] = C[i - 1][(j + 1) % k], [c, nc] = C[i][(j + 1) % k], [d, nd] = C[i][j], z = [0, 0]; A.tri(m, a, c, b, col, z, z, z, na, nc, nb); A.tri(m, a, d, c, col, z, z, z, na, nd, nc); }
}
export const courbe = (P, n = 14) => new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(...p))).getPoints(n).map(p => [p.x, p.y, p.z]);
export const face = (A, m, u0, u1, y0, y1, d, z, col = W1) => A.quad(m, [u0, y0, d], [u1, y0, d], [u1, y1, d], [u0, y1, d], col, z);
/* coins arrondis en plan : boîte à pans, dessus compris */
export function bloc(A, m, u0, u1, y0, y1, d0, d1, r, col, n = 4) { const T = []; for (const [cx, cz, a0] of [[u1 - r, d1 - r, 0], [u0 + r, d1 - r, PI / 2], [u0 + r, d0 + r, PI], [u1 - r, d0 + r, PI * 1.5]]) for (let i = 0; i <= n; i++) { const a = a0 + i / n * PI / 2; T.push([cx + r * Math.cos(a), cz + r * Math.sin(a), Math.cos(a), Math.sin(a)]); }
  const z = [0, 0], c = [(u0 + u1) / 2, (d0 + d1) / 2]; T.forEach((p, i) => { const q = T[(i + 1) % T.length], n0 = [p[2], 0, p[3]], n1 = [q[2], 0, q[3]], a = [p[0], y0, p[1]], b = [q[0], y0, q[1]], e = [q[0], y1, q[1]], f = [p[0], y1, p[1]]; A.tri(m, a, e, b, col, z, z, z, n0, n1, n1); A.tri(m, a, f, e, col, z, z, z, n0, n0, n1); A.tri(m, [c[0], y1, c[1]], e, f, col); }); }
/* distributeur à deux faces, trois pistolets de chaque côté */
export function pompe(A, k) {
  bloc(A, 'peint', -.62, .62, 0, .14, -.34, .34, .1, SOMBRE); bloc(A, 'peint', -.52, .52, .14, 1.86, -.27, .27, .07, BLANC); bloc(A, 'peint', -.56, .56, 1.86, 2.12, -.31, .31, .09, NUIT); bloc(A, 'lum', -.565, .565, 1.84, 1.872, -.315, .315, .09, TURQ);
  for (const f of [0, 1]) A.dans(0, 0, 0, f * PI, A => {
    face(A, 'signe', -.44, .44, .3, 1.8, .276, Z.pompe); face(A, 'signe', .32, .5, 1.875, 2.105, .316, Z.numero(k * 2 + f));
  });
  // berceaux sur les flancs, un tuyau par pistolet
  for (const e of [-1, 1]) { bloc(A, 'peint', e < 0 ? -.66 : .5, e < 0 ? -.5 : .66, .72, 1.42, -.26, .26, .04, SOMBRE); for (let i = 0; i < 3; i++) { const d = -.17 + i * .17, c = [VERT, NOIR, JAUNE][i], x = e * .7;
    tube(A, 'peint', [[x, 1.33, d], [x + e * .03, 1.2, d], [x + e * .02, 1.0, d]], .03, c); tube(A, 'inox', [[x + e * .01, 1.02, d], [x - e * .02, .9, d], [x - e * .06, .8, d]], .013, GRIS); tube(A, 'peint', [[x + e * .05, 1.28, d], [x + e * .1, 1.18, d], [x + e * .05, 1.06, d]], .009, NOIR, 4);
    tube(A, 'peint', courbe([[e * .5, 1.98, d], [e * .74, 1.96, d * 1.1], [e * .86, 1.4, d * 1.35], [e * .85, .62, d * 1.4], [e * .8, .42, d * 1.2], [e * .76, .75, d], [x, 1.35, d]], 20), .016, NOIR, 5); } }
}
export const arceau = (A, l, h, c) => tube(A, 'inox', [[-l, 0, 0], [-l, h - .16, 0], [-l + .05, h - .05, 0], [-l + .16, h, 0], [l - .16, h, 0], [l - .05, h - .05, 0], [l, h - .16, 0], [l, 0, 0]], .038, c, 8);
export const potelet = A => { A.tour('inox', 0, -.1, 0, [[.065, 0], [.065, 1.0], [.05, 1.04], [0, 1.05]], 10, GRIS); A.tour('peint', 0, .72, 0, [[.068, 0], [.068, .12]], 10, TURQ); };
export function auvent(A, L = 6.8, P = 4.45) {
  const y = 4.7, nl = Math.round(L * 2 / .8), pl = L * 2 / nl, w0 = Math.min(4.2, L * 2 - .9), w1 = Math.min(3.6, P * 2 - .9), LU = L > 6 ? [-5.2, -1.75, 1.75, 5.2] : [1.6 - L, 0, L - 1.6], LD = P * .584, T = [[-L, P], [L, P], [L, -P], [-L, -P]];
  A.moulure('peint', T, [[-.5, y], [0, y], [.05, y + .03], [.05, y + .16]], BLANC, true); A.moulure('lum', T, [[.05, y + .16], [.065, y + .165], [.065, y + .225], [.05, y + .23]], TURQ, true); A.moulure('peint', T, [[.05, y + .23], [.05, y + .98], [.02, y + 1.02], [-.12, y + 1.02], [-.12, y + .86]], NUIT, true);
  A.quad('toit', [-L, y + .86, P], [L, y + .86, P], [L, y + .86, -P], [-L, y + .86, -P], GRIS);
  // sous-face en lames, encastrés carrés
  for (let i = 0; i < nl; i++) { const a = -L + i * pl, b = a + pl - .01; A.quad('peint', [a, y + .01, -P], [b, y + .01, -P], [b, y + .01, P], [a, y + .01, P], i % 2 ? BLANC : lin('#e6eaec')); } A.quad('peint', [-L, y + .03, -P], [L, y + .03, -P], [L, y + .03, P], [-L, y + .03, P], GRIS);
  for (const u of LU) for (const d of [-LD, LD]) { A.boite('inox', u - .42, u + .42, y - .05, y + .01, d - .42, d + .42, GRIS); A.quad('spot', [u - .37, y - .052, d - .37], [u + .37, y - .052, d - .37], [u + .37, y - .052, d + .37], [u - .37, y - .052, d + .37], W1); }
  // enseignes : deux longs côtés, deux pignons
  for (const [a, l, p, w] of [[0, L, P, w0], [PI, L, P, w0], [PI / 2, P, L, w1], [-PI / 2, P, L, w1]]) A.dans(0, 0, 0, a, A => face(A, 'signe', -l + .45, -l + .45 + w, y + .29, y + .29 + w * .1496, p + .056, Z.auvent));
}
/* boutique : L = 8,4 m de façade ; origine au coin sud, d = 0 contre l'immeuble */
export function boutique(A) {
  const L = 8.4, P = 4.5, H = 3.25, V = .12, Q = 'dedans';
  A.boite('sol2', 0, L, -.6, .04, 0, P + .35, BETON);
  A.boite('peint', 0, .16, .04, H, 0, P, BLANC); A.boite('peint', L - .16, L, .04, H, 0, P, BLANC); A.quad(Q, [.16, .04, .06], [L - .16, .04, .06], [L - .16, H, .06], [.16, H, .06], lin('#e8e4dc')); for (const [u, s] of [[.17, 1], [L - .17, -1]]) { const q = [[u, .04, 0], [u, .04, P], [u, H, P], [u, H, 0]]; A.quad(Q, ...(s > 0 ? [q[1], q[0], q[3], q[2]] : q), lin('#e8e4dc')); }
  A.quad(Q, [.1, .05, P], [L - .1, .05, P], [L - .1, .05, 0], [.1, .05, 0], lin('#b9b3a6')); A.quad(Q, [.1, 2.95, 0], [L - .1, 2.95, 0], [L - .1, 2.95, P], [.1, 2.95, P], BLANC); for (const u of [1.5, 4.2, 6.9]) for (const d of [1.3, 3.2]) A.quad('spot', [u - .5, 2.94, d - .12], [u + .5, 2.94, d - .12], [u + .5, 2.94, d + .12], [u - .5, 2.94, d + .12], W1);
  // bandeau et toiture
  const T = [[-.12, 0], [-.12, P + .55], [L + .12, P + .55], [L + .12, 0]]; A.moulure('peint', T, [[-.7, 2.95], [0, 2.95], [.03, 2.98], [.03, 3.08]], BLANC); A.moulure('lum', T, [[.03, 3.08], [.045, 3.085], [.045, 3.135], [.03, 3.14]], TURQ); A.moulure('peint', T, [[.03, 3.14], [.03, 3.78], [0, 3.82], [-.14, 3.82], [-.14, 3.6]], NUIT); A.quad('toit', [-.1, 3.6, P + .5], [L + .1, 3.6, P + .5], [L + .1, 3.6, 0], [-.1, 3.6, 0], GRIS);
  face(A, 'signe', .3, 4.2, 3.17, 3.755, P + .586, Z.boutique); A.boite('peint', 5.6, 6.9, 3.6, 4.35, 1.2, 2.1, lin('#c9ced1')); for (let i = 0; i < 7; i++) A.boite('peint', 5.68, 6.82, 3.68 + i * .09, 3.72 + i * .09, 2.1, 2.12, SOMBRE); A.tour('peint', 6.25, 4.35, 1.65, [[.36, 0], [.36, .05], [0, .06]], 14, SOMBRE);
  // vitrage : soubassement, montants, portes coulissantes
  const M = [.16, 1.75, 3.3, 4.85, 6.75, L - .16]; for (let i = 0; i < 5; i++) { const a = M[i], b = M[i + 1], p = i === 3; if (!p) { A.boite('peint', a, b, .04, .34, P - .12, P, NUIT); } A.quad('glace', [a, p ? .05 : .34, P - .05], [b, p ? .05 : .34, P - .05], [b, 2.95, P - .05], [a, 2.95, P - .05], W1); A.boite('peint', a - .04, a + .04, .04, 2.95, P - .1, P + .02, SOMBRE); }
  A.boite('peint', L - .2, L - .12, .04, 2.95, P - .1, P + .02, SOMBRE); A.boite('peint', .16, L - .16, 2.4, 2.47, P - .09, P + .01, SOMBRE); for (const u of [5.74, 5.82]) A.boite('peint', u - .025, u + .025, .05, 2.4, P - .06, P + .015, SOMBRE); for (const u of [5.66, 5.9]) tube(A, 'inox', [[u, .85, P + .04], [u, 1.35, P + .04]], .016, GRIS); face(A, 'signe', 5.0, 5.42, 1.35, 1.77, P - .03, Z.porte); A.boite('peint', 5.2, 6.4, 2.5, 2.62, P, P + .12, SOMBRE);
  for (const [k, u] of [[0, .3], [2, 2.05], [3, 7.1]]) face(A, 'signe', u, u + .95, 1.0, 1.95, P - .04, Z.affiche(k));
  A.boite('sol2', 4.75, 6.85, .02, .06, P + .02, P + .9, SOMBRE);
  // intérieur : armoires froides au fond, gondoles, comptoir avec machine à café
  for (let i = 0; i < 4; i++) { const u = .5 + i * 1.12; A.boite('peint', u - .05, u + 1.07, .05, 2.25, .1, .72, SOMBRE); face(A, 'froid', u, u + 1.02, .22, 2.1, .725, Z.frigo); }
  const TE = ['#c4242b', '#2f9a4a', '#e07b1c', '#1f6fb5', '#f2d13a', '#7a3fa0', '#efe9dc', '#8a4b2a'].map(lin); for (const [u0, u1, d] of [[.9, 3.9, 1.95], [.9, 3.9, 3.1]]) { A.boite(Q, u0, u1, .05, .2, d - .35, d + .35, SOMBRE); A.boite(Q, u0, u1, .2, 1.45, d - .02, d + .02, GRIS); for (let l = 0; l < 3; l++) { const y = .22 + l * .42; A.boite(Q, u0, u1, y, y + .03, d - .33, d + .33, BLANC); for (const s of [-1, 1]) for (let u = u0 + .04; u < u1 - .15;) { const w = .1 + rnd() * .1, h = .16 + rnd() * .16, c = TE[rnd() * 8 | 0]; A.boite(Q, u, u + w - .012, y + .03, y + .03 + h, d + (s < 0 ? -.32 : .1), d + (s < 0 ? -.1 : .32), c, false); u += w; } } }
  A.boite(Q, 6.95, 7.6, .05, 1.0, 1.1, 3.7, BOIS); A.boite(Q, 6.9, 7.65, 1.0, 1.05, 1.05, 3.75, NUIT); A.boite(Q, 7.0, 7.45, 1.05, 1.5, 3.1, 3.55, SOMBRE); A.boite(Q, 7.05, 7.35, 1.05, 1.32, 1.9, 2.25, NOIR); A.boite(Q, 7.95, 8.22, .9, 2.3, 1.1, 3.7, BOIS); for (let l = 0; l < 3; l++) for (let i = 0; i < 14; i++) A.boite(Q, 7.88, 7.95, 1.1 + l * .4, 1.36 + l * .4, 1.2 + i * .175, 1.33 + i * .175, TE[(i * 3 + l) % 8], false);
  // pignon côté pompes : affiches, distributeur de glace et bouteilles de gaz
  A.dans(L, 0, 0, -PI / 2, A => { face(A, 'signe', -4.1, -3.0, 1.1, 2.2, .02, Z.affiche(1)); const u = -2.5; for (const b of [[0, 1.7, .04, .1, .02, .62], [0, 1.7, .86, .9, .02, .62], [0, 1.7, 1.7, 1.76, .02, .64], [0, 1.7, .1, 1.7, .02, .05], [0, .04, .1, 1.7, .02, .62], [1.66, 1.7, .1, 1.7, .02, .62]]) A.boite('peint', u + b[0], u + b[1], ...b.slice(2), lin('#5d666c')); for (let l = 0; l < 2; l++) for (let i = 0; i < 4; i++) A.tour('peint', u + .23 + i * .41, .1 + l * .8, .36, [[.15, 0], [.165, .05], [.165, .45], [.09, .56], [.09, .66], [0, .67]], 10, [TURQ, ROUGE][l]); for (let i = 0; i <= 17; i++) A.boite('inox', u + i * .1 - .008, u + i * .1 + .008, .06, 1.73, .6, .62, GRIS); });
}
export function totem(A) { bloc(A, 'sol2', -.74, .74, -.3, .14, -.3, .3, .1, BETON); bloc(A, 'peint', -.68, .68, .14, 4.3, -.18, .18, .08, NUIT); for (const f of [0, PI]) A.dans(0, 0, 0, f, A => { face(A, 'signe', -.63, .63, .62, 4.14, .186, Z.totem); for (const u of [-.68, .655]) A.boite('lum', u, u + .025, .3, 4.2, .13, .19, TURQ); }); }
export function recharge(A) { bloc(A, 'sol2', -.5, .5, -.3, .1, -.3, .3, .06, BETON); bloc(A, 'peint', -.36, .36, .1, 1.95, -.19, .19, .07, BLANC); face(A, 'signe', -.33, .33, .7, 1.88, .196, Z.borne); bloc(A, 'lum', -.365, .365, 1.95, 1.985, -.195, .195, .07, TURQ); tube(A, 'peint', courbe([[.36, 1.45, 0], [.56, 1.3, .06], [.58, .5, .1], [.5, .3, .1], [.42, .7, .05], [.4, 1.05, .02]], 18), .02, NOIR, 6); tube(A, 'peint', [[.4, 1.0, .02], [.42, 1.18, .05]], .04, SOMBRE); }
export function gonflage(A) { bloc(A, 'peint', -.33, .33, 0, 1.55, -.2, .2, .06, NUIT); face(A, 'signe', -.29, .29, .48, 1.5, .206, Z.air); tube(A, 'peint', Array.from({ length: 60 }, (_, i) => { const a = i / 59 * 6 * PI; return [.4 + .02 * i / 59, .9 + .2 * Math.cos(a), .2 * Math.sin(a) * .8]; }), .012, ROUGE, 4); }
export function poubelle(A) { bloc(A, 'peint', -.2, .2, 0, .85, -.2, .2, .05, SOMBRE); bloc(A, 'peint', -.22, .22, .85, .98, -.22, .22, .06, TURQ); A.boite('peint', -.13, .13, .62, .76, .2, .205, NOIR); }
/* ---------- sol, commun avec lavage.js ---------- */
/* maillage de la dalle : J.tri (x, z) et J.y si l'altitude est imposée ; uv dans le repère local */
export function dalle(J, loc, S0, N0, SW, NW) {
  const T = J.tri, p = new Float32Array(T.length * 3), t = new Float32Array(T.length * 2), N = new Float32Array(p.length), v = new THREE.Vector3(), ech = (A, k, a, b) => { for (let i = 0; i < k; i++) [A[a + i], A[b + i]] = [A[b + i], A[a + i]]; };
  for (let i = 0; i < T.length; i++) { const [x, z] = T[i], [s, n] = loc(x, z); p.set([x, (J.y ? J.y[i] : groundH(x, z)) + .015, z], i * 3); t.set([(s - S0) / SW, (n - N0) / NW], i * 2); if (J.y) v.set(0, 1, 0); else v.set(groundH(x - 1, z) - groundH(x + 1, z), 2, groundH(x, z - 1) - groundH(x, z + 1)).normalize(); N.set([v.x, v.y, v.z], i * 3); }
  for (let i = 0; i < p.length; i += 9) if ((p[i + 3] - p[i]) * (p[i + 8] - p[i + 2]) - (p[i + 5] - p[i + 2]) * (p[i + 6] - p[i]) > 0) { ech(p, 3, i + 3, i + 6); ech(N, 3, i + 3, i + 6); const j = i / 3 * 2; ech(t, 2, j + 2, j + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(t, 2)); return g;
}
/* bord du trottoir : E = [x, z, s, n] trié par s ; donne le point d'abscisse s et la normale vers la rue */
export const lisiere = E => s => { let i = 1; while (i < E.length - 1 && E[i][2] < s) i++; const a = E[i - 1], b = E[i], k = Math.max(0, Math.min(1, (s - a[2]) / (b[2] - a[2]))), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, -(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
const quai = (x, z, nx, nz) => { for (let c = .6; c < 4.5; c += .05) { const g = ground(x + nx * c, z + nz * c); if (g.e && g.d <= g.h + .05) return c; } return 2; };
/* trottoir abaissé en rampe de béton entre s0 et s1 */
export function bateau(A, bord, s0, s1, n = 16, lisse = 0) {
  let C = Array.from({ length: n + 1 }, (_, i) => quai(...bord(s0 + (s1 - s0) * i / n))); for (let k = 0; k < lisse; k++) C = C.map((c, i) => (C[Math.max(0, i - 1)] + c + C[Math.min(n, i + 1)]) / 3);      // lisse : bord de rue courbe
  const G = []; for (let i = 0; i <= n; i++) { const [x, z, nx, nz] = bord(s0 + (s1 - s0) * i / n), o = Math.max(0, 1 - Math.min(i, n - i) / 1.5), c0 = C[i], h = ground(x + nx * c0 * .6, z + nz * c0 * .6).y, r = ground(x + nx * (c0 + .5), z + nz * (c0 + .5)).y; G.push([-.05, c0 * .35, c0 * .7, c0 - .06, c0 + .22, c0 + .5].map((c, k) => { if (k > 3) c -= (c - c0) * .96 * o; return [x + nx * c, k < 4 ? h + .03 - .012 * o : k < 5 ? (h + (r - h) * .5 * (1 - o)) + .03 : r + .012 + (h - r) * o, z + nz * c]; })); }
  for (let i = 1; i <= n; i++) for (let k = 1; k < 6; k++) A.quad('sol2', G[i - 1][k - 1], G[i - 1][k], G[i][k], G[i][k - 1], k > 3 ? lin('#8b8982') : lin('#96938c'));
}
/* ---------- matières, communes avec stations.js ; C : [x, z, y] de chaque auvent, dont la lumière éclaire le sol la nuit ---------- */
let carte_; export function matieres(pat, C, cle) {
  const sous = '(' + C.map(([x, z, y]) => `exp(-pow(length((vW.xz-vec2(${x.toFixed(2)},${z.toFixed(2)}))/8.),2.)*1.1)*smoothstep(${(y + 5.4).toFixed(2)},${y.toFixed(2)},vW.y)`).join('+') + ')', nuit = k => `if(uNight>.01)totalEmissiveRadiance+=diffuseColor.rgb*vec3(.86,.95,1.)*uNight*${k}*${sous};`, carte = carte_ ??= atlas();
  const M = {
    peint: pat({ vertexColors: true, roughness: .38, metalness: .08 }, { rough: 'roughnessFactor+=.15*vn(vW.xz*9.+vW.y*7.);', emis: nuit('.3') }, cle + 'P'), inox: std({ vertexColors: true, roughness: .3, metalness: .8 }), toit: std({ vertexColors: true, roughness: .95 }),
    sol2: pat({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }, { color: 'diffuseColor.rgb*=.78+.3*vn(vW.xz*3.1)+.1*vn(vW.xz*41.);', emis: nuit('.34') }, cle + 'B'), lum: pat({ vertexColors: true, roughness: .4 }, { emis: 'totalEmissiveRadiance+=diffuseColor.rgb*(.35+uNight*2.2);' }, cle + 'L'), signe: pat({ map: carte, roughness: .35 }, { emis: 'totalEmissiveRadiance+=diffuseColor.rgb*(.1+uNight*.85)*smoothstep(.12,.45,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));' }, cle + 'S'), froid: pat({ map: carte, roughness: .3 }, { emis: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.9,.97,1.)*(.55+uNight*.5);' }, cle + 'C'),
    spot: pat({ color: 0xf4f8ff, roughness: .4, side: THREE.DoubleSide }, { emis: 'totalEmissiveRadiance+=vec3(.92,.97,1.)*(.55+uNight*2.2);' }, cle + 'K'), dedans: pat({ vertexColors: true, roughness: .7, side: THREE.DoubleSide }, { emis: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.96,.88)*(.42+uNight*.45);' }, cle + 'I'), glace: std({ color: 0xbcd6da, roughness: .05, metalness: .1, transparent: true, opacity: .2, side: THREE.DoubleSide, depthWrite: false })
  };
  const sol = map => pat({ map, roughness: .9 }, { color: 'float sg=vn(vW.xz*58.)*.6+vn(vW.xz*23.)*.4,sl=length(cameraPosition-vW);diffuseColor.rgb*=1.+(sg-.5)*.42*smoothstep(38.,6.,sl);', normal: 'normal=bosse(normal,.004*sg*smoothstep(20.,4.,sl));', emis: nuit('.42') }, cle + 'G'); return { M, sol };
}
/* ---------- assemblage ---------- */
export default async function station({ ajoute, poteaux, pat }) {
  const J = await fetch(D + 'station.json').then(r => r.ok ? r.json() : null).catch(() => null); if (!J) return [];
  const A = new Atelier(), obst = (P, r, s, n, e = 0) => { const [x, z] = P(s, n); poteaux.push([x, z, groundH(x, z) + e, r]); }, pose = (P, a, s, n, f, da = 0, dy = 0) => { const [x, z] = P(s, n); A.dans(x, groundH(x, z) + dy, z, a + da, f); };
  // îlot : bordure de béton qui suit la pente, bouts arrondis
  const B = [], li = 5.7, w = .62; for (let i = 0; i <= 8; i++) { const a = PI / 2 + i / 8 * PI; B.push([-li + w * Math.cos(a), w * Math.sin(a)]); } for (let i = 1; i < 12; i++) B.push([-li + i * li / 6, -w]); for (let i = 0; i <= 8; i++) { const a = -PI / 2 + i / 8 * PI; B.push([li + w * Math.cos(a), w * Math.sin(a)]); } for (let i = 1; i < 12; i++) B.push([li - i * li / 6, w]);
  const pt = (s, n, h) => { const [x, z] = S(s, NI + n); return [x, groundH(x, z) + h, z]; }, mil = (a, b) => [(a[0] + b[0]) / 2, 0]; B.forEach((p, i) => { const q = B[(i + 1) % B.length], c = i % 2 ? JAUNE : BETON, bout = Math.abs(p[0]) >= li - .01 && Math.abs(q[0]) >= li - .01, k = bout ? c : BETON; A.quad('sol2', pt(...q, -.2), pt(...p, -.2), pt(...p, .15), pt(...q, .15), k); A.tri('sol2', pt(...q, .15), pt(...p, .15), pt(...(bout ? [Math.sign(p[0]) * li, 0] : mil(p, [p[0], 0])), .15), k); if (!bout) A.tri('sol2', pt(...q, .15), pt(p[0], 0, .15), pt(q[0], 0, .15), BETON); });
  for (let s = -5.4; s < 5.6; s += .6) for (const e of [-1, 1]) obst(S, .3, s, NI + e * .32);
  [-2.35, 2.35].forEach((s, k) => pose(S, AS, s, NI, A => pompe(A, k), 0, .15));
  const yA = groundH(...S(0, NI)); for (const s of [-4.5, 4.5]) pose(S, AS, s, NI, A => { bloc(A, 'peint', -.2, .2, 0, 5, -.2, .2, .06, BLANC); bloc(A, 'peint', -.23, .23, 0, 1.1, -.23, .23, .07, NUIT); A.boite('peint', -.21, .21, 1.1, 1.16, -.21, .21, TURQ); }, 0, .12);
  for (const s of [-5.55, 5.55]) pose(S, AS, s, NI, A => arceau(A, .42, .75, GRIS), PI / 2, .15);
  { const [x, z] = S(0, NI); A.dans(x, yA, z, AS, auvent); }
  pose(S, AS, 0, NI, A => { poubelle(A); A.dans(.5, 0, 0, 0, A => { A.tour('peint', 0, 0, 0, [[.13, 0], [.16, .34], [.14, .34], [.12, .05]], 10, NUIT); tube(A, 'peint', [[.02, .1, 0], [.09, .7, .02]], .012, JAUNE, 5); }); A.dans(-.45, 0, 0, 0, A => { A.tour('peint', 0, .1, 0, [[.08, 0], [.08, .5], [.03, .56], [.03, .64], [0, .65]], 10, ROUGE); bloc(A, 'peint', -.12, .12, 0, .1, -.12, .12, .03, SOMBRE); }); }, 0, .15);
  // boutique, au niveau du sol le plus haut devant elle
  const US = 3.1; let yB = -99; for (let u = 0; u <= 8.4; u += .7) yB = Math.max(yB, groundH(...F(US + u, 5))); { const [x, z] = F(US, .08); A.dans(x, yB, z, AF, boutique); }
  for (let u = 0; u <= 8.4; u += .5) obst(F, .3, US + u, 4.35); for (let d = .3; d < 4.4; d += .5) for (const u of [.25, 8.15]) obst(F, .32, US + u, d); for (const u of [-.4, .2]) obst(F, .3, US + 8.8, 1.7 + u);
  for (const u of [15.65, 21.25]) { pose(F, AF, u, .32, recharge); obst(F, .45, u, .32); } pose(F, AF, 12.15, .4, gonflage); obst(F, .4, 12.15, .4); pose(F, AF, 11.85, 5.4, poubelle); obst(F, .28, 11.85, 5.4);
  pose(S, AS, -7.1, 22.05, totem, PI / 2); for (const n of [21.68, 22.05, 22.42]) obst(S, .3, -7.1, n);
  // dalle, et potelets sur le bord du trottoir entre l'entrée et la sortie
  const cs = Math.cos(AS), sn = Math.sin(AS), loc = (x, z) => [(x - O[0]) * cs + (z - O[1]) * sn, -(x - O[0]) * sn + (z - O[1]) * cs], gs = dalle(J, loc, S0, N0, SW, NW);
  const E = J.contour.map(([x, z]) => [x, z, ...loc(x, z)]).filter(q => q[3] > 20.5 && q[2] > -21 && q[2] < 17).sort((a, b) => a[2] - b[2]), bord = lisiere(E);
  for (let s = -6.2; s <= 8.2; s += 1.6) { const [x, z, nx, nz] = bord(s), X = x - nx * .3, Z_ = z - nz * .3; A.dans(X, groundH(X, Z_), Z_, 0, potelet); poteaux.push([X, Z_, groundH(X, Z_), .14]); }
  // bateaux : le trottoir devient une rampe de béton devant l'entrée et la sortie
  for (const [s0, s1] of [[-17.5, -9], [9.4, 16]]) bateau(A, bord, s0, s1);
  // matières
  const { M, sol: ms } = matieres(pat, [[...S(0, NI), yA]], 'sta'), sol = dessinSol(); sol.wrapS = sol.wrapT = THREE.ClampToEdgeWrapping; ajoute(gs, ms(sol), { ombre: false });
  const sans = new Set(['glace', 'signe', 'froid', 'spot', 'lum', 'dedans']); for (const n in A.m) ajoute(A.geometrie(n), M[n], { far: n === 'dedans' || n === 'glace' || n === 'froid' || n === 'inox' ? 160 : undefined, ombre: !sans.has(n) });
  return [[-3, NI], [3, NI]].map(([s, n]) => { const [x, z] = S(s, n); return { x, y: groundH(x, z), z }; });
}
