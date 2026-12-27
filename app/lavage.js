/* Deux stations de lavage (même enseigne inventée que station.js) : avenue Prince Rainier III et pointe de la place du Canton.
   Contour et altitude des dalles : pipeline/place.py (lavage0.json, lavage1.json). Tout est construit en code, sans photo.
   Repère local, en mètres : u vers la droite de celui qui regarde depuis la rue, d vers la rue ; d = 0 au bord du trottoir. */
import * as THREE from 'three';
import { groundH, std } from './world.js';
import { D } from './ville.js';
import { lin, Atelier, toile, rnd } from './atelier.js';
import { tube, courbe, face, bloc, poubelle, dalle, lisiere, bateau } from './station.js';
const PI = Math.PI, W1 = [1, 1, 1], BLANC = lin('#eef1f2'), NUIT = lin('#0f2f5c'), TURQ = lin('#19b5b0'), GRIS = lin('#8d9498'), SOMBRE = lin('#23282c'), NOIR = lin('#101214'), BETON = lin('#b9b6ae'), JAUNE = lin('#e9b61d'), ROUGE = lin('#c4242b'), VERT = lin('#2fae57'), CARREAU = lin('#d9e6e8'), ROSE = lin('#d9559a');
const L = 4.35, P = 6, H = 3.35;      // une baie : largeur, profondeur, hauteur libre
const SITES = [
  { o: [-1018.026, 213.529], a: Math.atan2(.777, .629), baies: ['hp', 'hp', 'auto'], u: 16.8, d: -3.9, places: [[2.4, 4.9], [5.9, 8.4], [12, 14.5]], asp: [[5.4, -3.4], [11.4, -3.4]], caisse: [10.1, -5.4, 0], bac: [8.9, -5.9], totem: [15.65, -1.25], rampes: [[.8, 9.2], [11.6, 29.4]], sol: [-3, -15, 38, 19], mur: [[-1019.3, 212], [-1012.6, 211.75], [-1007.8, 215.75], [-1004.6, 218.15], [-1000, 219.95], [-997.6, 222.35], [-992.6, 224.35], [-990.05, 227.55], [-989.25, 232.3]] },
  { o: [-601.66, 712.615], a: Math.atan2(-.53, .85), baies: ['hp', 'hp'], u: 8.6, d: -4, places: [[2.9, 5.4]], asp: [[6.3, -4]], caisse: [18.5, -3.4, -.32], bac: [19.3, -2.1], totem: [1.35, -2.1], rampes: [[2.6, 5.5], [7.3, 17.6]], sol: [-4, -17, 38, 19], sansFilet: [1, 2, 3, 4], mur: [[-604.2, 709.1], [-602.05, 705], [-601.45, 703.65], [-598.3, 695.45], [-597.3, 693.2], [-591.95, 695.35]] }
];
/* ---------- textures dessinées ---------- */
const TW = 2048, TH = 1024, uv = (x, y, w, h) => [[x / TW, 1 - (y + h) / TH], [(x + w) / TW, 1 - (y + h) / TH], [(x + w) / TW, 1 - y / TH], [x / TW, 1 - y / TH]];
const Z = { lavage: uv(4, 4, 1016, 152), marque: uv(4, 164, 1016, 152), hp: uv(4, 324, 504, 88), auto: uv(516, 324, 504, 88), prog: uv(4, 516, 376, 504), asp: uv(388, 516, 248, 504), caisse: uv(644, 516, 248, 504), feu: uv(900, 516, 120, 248), avance: uv(900, 772, 120, 248), totem: uv(1028, 4, 364, 1016), regle: uv(1404, 4, 640, 396), bulles: uv(1404, 412, 640, 608), numero: k => uv(516 + k * 88, 420, 80, 88) };
const atlas = () => toile(TW, TH, g => {
  const F = '"Helvetica Neue",Arial,sans-serif', R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, T = (s, x, y, f, c, a = 'center', m) => { g.font = `${f} ${F}`; g.fillStyle = c; g.textAlign = a; g.textBaseline = 'middle'; g.fillText(s, x, y, m); }, rond = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const logo = (x, y, r) => { g.save(); rond(x, y, r, '#fff'); g.clip(); for (const [k, c] of [[.05, '#19b5b0'], [.42, '#0f2f5c']]) { g.fillStyle = c; g.beginPath(); g.moveTo(x - r, y + r); for (let i = 0; i <= 24; i++) g.lineTo(x - r + i / 12 * r, y + k * r + Math.sin(i / 24 * 9.4 + k * 6) * r * .16); g.lineTo(x + r, y + r); g.fill(); } rond(x + r * .3, y - r * .38, r * .24, '#f2b632'); g.restore(); };
  const goutte = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y - r * 1.5); g.bezierCurveTo(x + r * .5, y - r * .7, x + r, y - r * .2, x + r, y + r * .3); g.arc(x, y + r * .3, r, 0, PI); g.bezierCurveTo(x - r, y - r * .2, x - r * .5, y - r * .7, x, y - r * 1.5); g.fill(); };
  R(0, 0, TW, TH, '#0f2f5c'); goutte(62, 84, 40, '#5fe0da'); T('LAVAGE', 128, 86, '700 108px', '#fff', 'left'); T('24 h / 24', 1000, 92, '400 62px', '#9fe3e0', 'right', 330); logo(70, 240, 50); T('LITTORA', 146, 244, '700 98px', '#fff', 'left'); T('AUTO CLEAN', 1000, 250, '300 56px', '#9fe3e0', 'right', 380);
  R(0, 320, 512, 96, '#19b5b0'); T('HAUTE PRESSION', 256, 371, '700 50px', '#fff'); R(512, 320, 512, 96, '#19b5b0'); T('PORTIQUE AUTO', 768, 371, '700 50px', '#fff'); for (let k = 0; k < 4; k++) { R(512 + k * 88, 416, 88, 96, '#fff'); T(k + 1, 556 + k * 88, 468, '800 78px', '#0f2f5c'); }
  // tableau des programmes
  R(0, 512, 384, 512, '#eef1f2'); R(0, 512, 384, 66, '#0f2f5c'); T('CHOISISSEZ', 192, 547, '700 40px', '#fff'); [['1  Prélavage mousse', '#d9559a'], ['2  Brosse', '#19b5b0'], ['3  Haute pression', '#1f6fb5'], ['4  Cire', '#e07b1c'], ['5  Rinçage osmosé', '#2f9a4a']].forEach(([s, c], k) => { rond(38, 612 + k * 50, 17, c); T(s, 70, 613 + k * 50, '600 27px', '#23282c', 'left', 300); }); R(22, 868, 206, 96, '#0b1310'); T('04:00', 125, 918, '700 66px', '#9dffcf'); R(262, 868, 92, 12, '#05080a'); R(262, 896, 92, 68, '#2d6f9c'); T('2 € les 4 min', 192, 996, '600 28px', '#23282c');
  // aspirateur, caisse
  R(384, 512, 256, 512, '#0f2f5c'); T('ASPIRATEUR', 512, 570, '800 36px', '#fff', 'center', 232); g.lineWidth = 20; g.strokeStyle = '#5fe0da'; g.beginPath(); g.moveTo(450, 640); g.bezierCurveTo(600, 620, 420, 760, 560, 740); g.stroke(); R(528, 716, 70, 46, '#5fe0da'); R(416, 806, 192, 78, '#0b1310'); T('1 €', 512, 846, '700 58px', '#ffb52e'); T('5 minutes', 512, 926, '600 34px', '#fff'); T('air comprimé inclus', 512, 976, '400 22px', '#9fe3e0');
  R(640, 512, 256, 512, '#eef1f2'); R(640, 512, 256, 60, '#19b5b0'); T('JETONS', 768, 544, '800 38px', '#fff'); R(668, 594, 200, 128, '#0b1a26'); T('Bienvenue', 768, 634, '600 30px', '#7ff0c8'); T('Carte ou pièces', 768, 682, '400 24px', '#fff'); for (let i = 0; i < 12; i++) R(672 + (i % 3) * 42, 748 + (i / 3 | 0) * 36, 34, 28, '#aab3b8'); R(812, 752, 56, 10, '#05080a'); R(812, 790, 56, 76, '#1b242b'); R(690, 920, 156, 62, '#1b242b');
  R(896, 512, 128, 256, '#14181b'); rond(960, 578, 42, '#4a1417'); rond(960, 694, 46, '#39e07a'); R(896, 768, 128, 256, '#0b1310'); T('AVANCEZ', 960, 822, '800 26px', '#9dffcf', 'center', 116); g.fillStyle = '#9dffcf'; g.beginPath(); for (const [x, y] of [[960, 860], [1006, 916], [976, 916], [976, 990], [944, 990], [944, 916], [914, 916]]) g.lineTo(x, y); g.fill();
  // totem
  logo(1210, 96, 72); T('LITTORA', 1210, 204, '700 70px', '#fff', 'center', 330); R(1028, 250, 364, 96, '#19b5b0'); goutte(1078, 304, 22, '#fff'); T('LAVAGE', 1112, 301, '800 62px', '#fff', 'left'); [['Haute pression', '2,00'], ['Brosse mousse', '2,00'], ['Portique', '9,00'], ['Aspirateur', '1,00']].forEach(([n, p], k) => { const y = 372 + k * 132; R(1046, y, 328, 118, '#0a0f14'); T(n, 1062, y + 28, '600 29px', '#fff', 'left'); T('€', 1360, y + 78, '600 44px', '#9aa4aa', 'right'); T(p, 1316, y + 80, '700 66px', '#ffb52e', 'right'); }); T('Ouvert 24 h / 24', 1210, 950, '500 32px', '#9fe3e0');
  // consignes, panneau aux bulles
  R(1400, 0, 648, 404, '#eef1f2'); R(1400, 0, 648, 70, '#0f2f5c'); T('Comment laver ?', 1722, 38, '700 40px', '#fff'); ['Garez-vous au centre de la baie', 'Payez à la caisse ou à la borne', 'Lance à 30 cm de la carrosserie', 'Rincez de haut en bas', 'Coupez le moteur · eau recyclée'].forEach((s, k) => { rond(1440, 118 + k * 58, 20, '#19b5b0'); T(k + 1, 1440, 120 + k * 58, '700 26px', '#fff'); T(s, 1478, 120 + k * 58, '500 31px', '#23282c', 'left', 550); });
  const f = g.createLinearGradient(0, 408, 0, 1024); f.addColorStop(0, '#0f2f5c'); f.addColorStop(1, '#19b5b0'); R(1400, 408, 648, 616, f); for (let i = 0; i < 60; i++) { const y = 420 + Math.pow(rnd(), .6) * 600, r = 6 + rnd() * 46 * (y - 380) / 640, x = 1400 + r + rnd() * (648 - 2 * r); g.globalAlpha = .16 + rnd() * .2; rond(x, Math.min(y, 1018 - r), r, '#dff8f7'); g.globalAlpha = .7; rond(x - r * .35, Math.min(y, 1018 - r) - r * .35, r * .16, '#fff'); } g.globalAlpha = 1;
}, false);
const filet = () => toile(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) g.fillRect(i * 32 + 13, 0, 6, h); g.fillRect(0, 8, w, 7); g.fillRect(0, 72, w, 7); });
const poils = () => toile(256, 256, (g, w, h) => { g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { const v = 90 + rnd() * 165 | 0; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1 + rnd() * 2.5; const x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - .5) * 14, y + 14 + rnd() * 26); g.stroke(); } });
/* sol : enrobé, dalle mouillée sous les baies, caniveau à grille, places d'aspiration */
const dessinSol = C => toile(2048, 1024, (g, w, h) => {
  const [S0, N0, SW, NW] = C.sol, n = C.baies.length, u1 = C.u + n * L; g.scale(w / SW, h / NW); g.translate(-S0, NW + N0); g.scale(1, -1); g.fillStyle = '#57585a'; g.fillRect(S0, N0, SW, NW);
  for (let i = 0; i < 240; i++) { g.fillStyle = rnd() < .5 ? 'rgba(20,20,22,.05)' : 'rgba(200,198,190,.035)'; g.beginPath(); g.ellipse(S0 + rnd() * SW, N0 + rnd() * NW, .4 + rnd() * 2.2, .3 + rnd() * 1.2, rnd() * 6, 0, 7); g.fill(); }
  g.fillStyle = '#8f938f'; g.fillRect(C.u - .1, C.d - P - .1, n * L + .2, P + 1.3); g.strokeStyle = '#4c4f4d'; g.lineWidth = .035; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(C.u + i * L, C.d - P); g.lineTo(C.u + i * L, C.d + 1.2); g.stroke(); }
  for (let i = 0; i < n; i++) { const c = C.u + (i + .5) * L; for (let k = 0; k < 16; k++) { g.fillStyle = `rgba(28,36,40,${.05 + rnd() * .09})`; g.beginPath(); g.ellipse(c + (rnd() - .5) * 2.6, C.d - rnd() * 5.6, .3 + rnd() * .9, .3 + rnd() * .8, rnd() * 6, 0, 7); g.fill(); } g.fillStyle = '#5b5f61'; g.fillRect(c - .16, C.d - P + .7, .32, P - 1.3); g.fillStyle = '#121416'; for (let d = C.d - P + .75; d < C.d - .65; d += .075) g.fillRect(c - .12, d, .24, .036); g.fillStyle = 'rgba(233,182,29,.85)'; for (const s of [-1, 1]) g.fillRect(c + s * 1.25 - .05, C.d - P + .6, .1, P - .9); }
  g.fillStyle = '#6d7072'; g.fillRect(C.u - .1, C.d + 1.2, n * L + .2, .24); g.fillStyle = '#17181a'; for (let u = C.u; u < u1; u += .075) g.fillRect(u, C.d + 1.24, .036, .16);
  g.strokeStyle = 'rgba(236,236,230,.88)'; g.lineWidth = .1; for (const [a, b] of C.places) { g.fillStyle = 'rgba(25,120,150,.3)'; g.fillRect(a, -5.6, b - a, 5); g.beginPath(); g.moveTo(a, -.6); g.lineTo(a, -5.6); g.lineTo(b, -5.6); g.lineTo(b, -.6); g.stroke(); }
  g.fillStyle = 'rgba(236,236,230,.88)'; for (let i = 0; i < n; i++) { const c = C.u + (i + .5) * L; g.fillRect(c - .08, -1.7, .16, 1.15); g.beginPath(); g.moveTo(c - .33, -1.65); g.lineTo(c, -2.5); g.lineTo(c + .33, -1.65); g.fill(); }
}, false);
/* ---------- pièces ---------- */
/* mousse du balai, lance et flexible pendus à la potence tournante */
function hautePression(A) {
  const g = L / 2, x = -g + .12;      // équipement sur la cloison de gauche
  bloc(A, 'peint', x, x + .34, .75, 2.05, -1.05, -.35, .05, BLANC); A.quad('signe', [x + .346, .8, -.4], [x + .346, .8, -1.0], [x + .346, 1.6, -1.0], [x + .346, 1.6, -.4], W1, Z.prog); A.boite('lum', x, x + .35, 2.05, 2.08, -1.05, -.35, TURQ);
  // potence
  A.tour('inox', 0, H - .22, -2.9, [[.09, 0], [.09, .2]], 10, GRIS); tube(A, 'inox', [[0, H - .24, -2.9], [-.7, H - .3, -2.5], [-1.45, H - .36, -2.05]], .025, GRIS); tube(A, 'peint', courbe([[-1.45, H - .36, -2.05], [-1.5, 2.3, -2.02], [-1.62, 1.2, -2.1], [-1.75, .55, -2.3], [-1.86, .75, -2.5], [-1.9, 1.35, -2.55]], 24), .016, NOIR, 5);
  // lance dans son fourreau, brosse à mousse dans son seau
  A.boite('inox', x, x + .12, .55, 1.0, -2.62, -2.48, GRIS); tube(A, 'inox', [[x + .1, .5, -2.55], [x + .12, 1.42, -2.55]], .014, GRIS); tube(A, 'peint', [[x + .12, 1.32, -2.55], [x + .14, 1.62, -2.5]], .028, ROUGE); A.tour('peint', x + .28, .02, -3.5, [[.14, 0], [.17, .36], [.15, .36], [.13, .06]], 12, SOMBRE); tube(A, 'peint', [[x + .28, .2, -3.5], [x + .16, 1.5, -3.55]], .016, JAUNE); A.boite('brosse', x + .12, x + .44, .12, .34, -3.6, -3.4, ROSE);
  // consignes au fond, extincteur, tapis pendus
  face(A, 'signe', -.95, .95, 1.1, 2.27, -P + .13, Z.regle); for (const u of [1.35, 1.75]) { A.boite('inox', u - .16, u + .16, 1.5, 1.53, -P + .12, -P + .2, GRIS); }
}
/* baie du portique : rails, feu, panneau du fond ; le chariot est à part, il roule (laveur.js) */
function portique(A) {
  for (const s of [-1, 1]) A.boite('inox', s * 1.82 - .05, s * 1.82 + .05, .02, .08, -P + .2, -.15, GRIS);
  A.boite('peint', 1.45, 1.75, 1.62, 2.24, -.03, .11, NOIR); face(A, 'feu', 1.47, 1.73, 1.65, 2.21, .115, Z.feu); face(A, 'feu', -1.72, -1.46, 1.65, 2.21, .115, Z.avance); A.boite('peint', -1.75, -1.43, 1.62, 2.24, -.03, .11, NOIR); for (const s of [-1, 1]) A.boite('peint', s * 1.6 - .03, s * 1.6 + .03, 2.24, H, .01, .07, SOMBRE); face(A, 'signe', -1.35, 1.35, .55, 2.6, -P + .13, Z.bulles);
}
/* pièces mobiles, centrées sur leur axe. Chariot : montants, traverse, buses, soufflerie */
function chariot(A) {
  for (const s of [-1, 1]) { bloc(A, 'peint', s * 1.82 - .2, s * 1.82 + .2, .1, 2.95, -.48, .48, .07, BLANC); bloc(A, 'peint', s * 1.82 - .21, s * 1.82 + .21, .1, .75, -.49, .49, .07, NUIT); A.boite('lum', s * 1.82 - .02, s * 1.82 + .02, .9, 2.7, .48, .5, TURQ); tube(A, 'inox', [[s * 1.58, .3, .3], [s * 1.58, 2.3, .3]], .022, GRIS); for (let k = 0; k < 9; k++) A.boite('peint', s * 1.555 - .02, s * 1.555 + .02, .38 + k * .22, .43 + k * .22, .28, .32, JAUNE); A.boite('peint', s * 1.6 - .03, s * 1.6 + .03, .5, 2.1, -.42, -.3, SOMBRE); }
  bloc(A, 'peint', -2.02, 2.02, 2.62, 3.1, -.48, .48, .08, NUIT); face(A, 'signe', -1.5, 1.5, 2.64, 3.06, .488, Z.marque); tube(A, 'inox', [[-1.4, 2.56, .3], [1.4, 2.56, .3]], .022, GRIS); for (let k = -5; k < 6; k++) A.boite('peint', k * .25 - .025, k * .25 + .025, 2.5, 2.55, .28, .32, JAUNE); A.boite('peint', -1.25, 1.25, 2.4, 2.62, -.46, -.3, SOMBRE);
}
const brosseV = (A, c) => { A.tour('brosse', 0, .22, 0, [[.1, 0], [.34, .06], [.37, .6], [.35, 1.2], [.37, 1.7], [.32, 1.95], [.08, 2.0]], 18, c); A.tour('inox', 0, 2.2, 0, [[.05, 0], [.05, .5]], 8, GRIS); };
const brosseH = A => { const n = 18, q = (t, u) => [u, .27 * Math.sin(t), .27 * Math.cos(t)], c = lin('#2a86c4'); for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI; A.quad('brosse', q(a, -1.0), q(a, 1.0), q(b, 1.0), q(b, -1.0), c, [[a / 6.28, 0], [a / 6.28, 2], [b / 6.28, 2], [b / 6.28, 0]]); for (const s of [-1, 1]) A.tri('brosse', [s, 0, 0], s > 0 ? q(b, s) : q(a, s), s > 0 ? q(a, s) : q(b, s), c, [.5, .5], [0, 0], [1, 0]); } };
const brasH = A => { for (const s of [-1, 1]) { A.boite('inox', s * 1.08 - .03, s * 1.08 + .03, -.05, 1.0, -.04, .04, GRIS); A.boite('inox', Math.min(s * 1.08, s * .95), Math.max(s * 1.08, s * .95), -.04, .04, -.04, .04, GRIS); } };
/* baies haute pression : arceau de buses suspendu à deux rails */
function arche(A) {
  tube(A, 'inox', [[-1.38, .4, 0], [-1.38, 2.62, 0], [-1.25, 2.75, 0], [1.25, 2.75, 0], [1.38, 2.62, 0], [1.38, .4, 0]], .028, GRIS); for (const s of [-1, 1]) { A.boite('peint', s * 1.05 - .1, s * 1.05 + .1, 2.7, 3.2, -.14, .14, NUIT); for (let k = 0; k < 9; k++) A.boite('peint', s * 1.35 - .025, s * 1.35 + .025, .46 + k * .23, .51 + k * .23, -.03, .03, JAUNE); } for (let k = -4; k < 5; k++) A.boite('peint', k * .27 - .025, k * .27 + .025, 2.68, 2.73, -.03, .03, JAUNE); A.boite('lum', -.9, .9, 2.8, 2.83, .02, .05, TURQ);
}
function baies(A, types) {
  const n = types.length, W = n * L;
  // cloisons carrelées en bas, translucides en haut ; poteaux
  for (let i = 0; i <= n; i++) { const u = i * L; A.boite('sol2', u - .1, u + .1, -.5, .16, -P, 0, BETON); A.boite('carreau', u - .07, u + .07, .16, 1.55, -P, -.12, CARREAU); A.boite('peint', u - .075, u + .075, 1.55, 1.63, -P, -.12, TURQ); A.boite('voile', u - .015, u + .015, 1.63, 2.75, -P + .1, -.16, W1); for (const d of [-P + .06, -P / 2, -.1]) bloc(A, 'peint', u - .1, u + .1, .1, H + .1, d - .1, d + .1, .03, NUIT); A.boite('peint', u - .05, u + .05, 2.75, 2.85, -P, -.1, NUIT); }
  A.boite('sol2', -.1, W + .1, -.5, .16, -P - .06, -P + .1, BETON); A.boite('carreau', 0, W, .16, 1.55, -P - .02, -P + .1, CARREAU); A.boite('peint', 0, W, 1.55, 1.63, -P - .03, -P + .11, TURQ); A.boite('voile', 0, W, 1.63, H, -P + .02, -P + .05, W1);
  // toiture : bandeau, filet lumineux, sous-face, encastrés
  const T = [[-.3, .55], [W + .3, .55], [W + .3, -P - .3], [-.3, -P - .3]]; A.moulure('peint', T, [[-.4, H], [0, H], [.04, H + .03], [.04, H + .13]], BLANC, true); A.moulure('lum', T, [[.04, H + .13], [.055, H + .135], [.055, H + .19], [.04, H + .2]], TURQ, true); A.moulure('peint', T, [[.04, H + .2], [.04, H + .92], [.01, H + .96], [-.12, H + .96], [-.12, H + .8]], NUIT, true);
  A.quad('toit', [-.3, H + .8, .55], [W + .3, H + .8, .55], [W + .3, H + .8, -P - .3], [-.3, H + .8, -P - .3], GRIS); A.quad('peint', [-.3, H + .02, -P - .3], [W + .3, H + .02, -P - .3], [W + .3, H + .02, .55], [-.3, H + .02, .55], BLANC); face(A, 'signe', .05, 4.45, H + .24, H + .9, .598, Z.lavage); if (n > 2) face(A, 'signe', W - 4.1, W, H + .25, H + .865, .598, Z.marque);
  for (const s of [-1, 1]) { const u = s > 0 ? W + .348 : -.348, d0 = -4.6, d1 = -.6, q = [[u, H + .26, d1], [u, H + .26, d0], [u, H + .86, d0], [u, H + .86, d1]]; A.quad('signe', ...(s > 0 ? q : [q[1], q[0], q[3], q[2]]), W1, Z.marque); }
  types.forEach((t, i) => A.dans((i + .5) * L, 0, 0, 0, A => {
    A.boite('peint', -L / 2 + .1, L / 2 - .1, 2.88, H, -.12, -.06, BLANC); face(A, 'signe', -1.25, 1.35, 2.9, 3.34, -.055, t === 'hp' ? Z.hp : Z.auto); face(A, 'signe', -1.72, -1.32, 2.9, 3.34, -.055, Z.numero(i));
    for (const d of [-1.6, -4.4]) for (const u of [-1.1, 1.1]) { A.boite('inox', u - .56, u + .56, H - .05, H + .01, d - .11, d + .11, GRIS); A.quad('spot', [u - .52, H - .052, d - .08], [u + .52, H - .052, d - .08], [u + .52, H - .052, d + .08], [u - .52, H - .052, d + .08], W1); }
    A.boite('peint', -1.05, 1.05, .16, .26, -5.36, -5.22, JAUNE); if (t === 'hp') { hautePression(A); for (const s of [-1, 1]) A.boite('inox', s * 1.05 - .04, s * 1.05 + .04, 3.2, 3.27, -5.8, -.3, GRIS); } else portique(A);
  }));
}
/* colonne d'aspiration double, bras souples de chaque côté */
function aspirateur(A) {
  bloc(A, 'sol2', -.42, .42, -.3, .12, -.42, .42, .1, BETON); A.tour('inox', 0, .12, 0, [[.29, 0], [.29, 1.0], [.31, 1.02], [.31, 1.08], [.27, 1.1], [.25, 1.24], [.13, 1.36], [0, 1.4]], 20, GRIS); A.tour('peint', 0, .3, 0, [[.297, 0], [.297, .1]], 20, TURQ); bloc(A, 'peint', -.24, .24, .2, 1.7, .2, .4, .05, NUIT); face(A, 'signe', -.215, .215, .78, 1.655, .406, Z.asp); bloc(A, 'peint', -.07, .07, 1.2, 2.75, -.07, .07, .02, NUIT);
  tube(A, 'inox', [[-1.0, 2.62, 0], [-.9, 2.72, 0], [.9, 2.72, 0], [1.0, 2.62, 0]], .035, GRIS); for (const s of [-1, 1]) { tube(A, 'peint', courbe([[s * .2, .55, -.24], [s * .5, .3, -.34], [s * .95, .9, -.2], [s * 1.02, 2.1, -.04], [s * 1.0, 2.62, 0], [s * .86, 2.2, .1], [s * .62, 1.1, .2], [s * .42, .85, .26], [s * .36, 1.2, .26]], 34), .032, SOMBRE, 7); A.boite('peint', s * .36 - .05, s * .36 + .05, 1.18, 1.5, .2, .32, JAUNE); }
}
const caisse = A => { bloc(A, 'sol2', -.42, .42, -.3, .1, -.3, .3, .06, BETON); bloc(A, 'peint', -.33, .33, .1, 1.95, -.2, .2, .06, NUIT); face(A, 'signe', -.29, .29, .68, 1.86, .206, Z.caisse); A.boite('peint', -.42, .42, 1.95, 2.02, -.26, .42, TURQ); };
/* chevalet pour battre les tapis */
const chevalet = A => { for (const u of [-.8, .8]) tube(A, 'inox', [[u, 0, .3], [u, 1.25, 0], [u, 0, -.3]], .024, GRIS); for (const y of [1.25, .8]) tube(A, 'inox', [[-.8, y, 0], [.8, y, 0]], .022, GRIS); A.boite('peint', -.35, .25, .62, 1.29, .02, .035, SOMBRE); };
function totem(A) { bloc(A, 'sol2', -.74, .74, -.3, .14, -.3, .3, .1, BETON); bloc(A, 'peint', -.68, .68, .14, 4.3, -.18, .18, .08, NUIT); for (const f of [0, PI]) A.dans(0, 0, 0, f, A => { face(A, 'signe', -.63, .63, .62, 4.14, .186, Z.totem); for (const u of [-.68, .655]) A.boite('lum', u, u + .025, .3, 4.2, .13, .19, TURQ); }); }
/* mur de soutènement ou parapet au bord de la dalle, grillage au-dessus quand le vide est derrière */
function enceinte(A, C, centre, obst) {
  const M = C.mur, dehors = (p, nx, nz) => groundH(p[0] + nx * 1.1, p[1] + nz * 1.1);
  for (let i = 1; i < M.length; i++) {
    const a = M[i - 1], b = M[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; let n = [-t[1], t[0]]; if ((centre[0] - a[0]) * n[0] + (centre[1] - a[1]) * n[1] < 0) n = [-n[0], -n[1]];      // n : vers l'intérieur
    const k = Math.max(1, Math.round(l / 2)), pt = j => { const s = -.06 + (l + .12) * j / k; return [a[0] + t[0] * s, a[1] + t[1] * s]; }, prof = p => { const y = groundH(p[0] + n[0] * .7, p[1] + n[1] * .7), o = dehors(p, -n[0], -n[1]); return [Math.min(y, o) - .5, Math.max(y + .32, o < y + 4 ? o + .16 : 0), y, o]; };
    for (let j = 0; j < k; j++) { const p = pt(j), q = pt(j + 1), [b0, h0, y0, o0] = prof(p), [b1, h1, y1, o1] = prof(q), e = .24, P0 = (r, h) => [p[0] + n[0] * r, h, p[1] + n[1] * r], P1 = (r, h) => [q[0] + n[0] * r, h, q[1] + n[1] * r]; for (const [A0, B0, C0, D0, c] of [[P0(e, b0), P1(e, b1), P1(e, h1 - .08), P0(e, h0 - .08), BETON], [P0(-.02, b0), P1(-.02, b1), P1(-.02, h1 - .08), P0(-.02, h0 - .08), BETON], [P0(-.06, h0), P1(-.06, h1), P1(e + .05, h1), P0(e + .05, h0), CARREAU], [P0(e + .05, h0 - .09), P1(e + .05, h1 - .09), P1(e + .05, h1), P0(e + .05, h0), CARREAU], [P0(-.06, h0 - .09), P1(-.06, h1 - .09), P1(-.06, h1), P0(-.06, h0), CARREAU]]) A.quad('sol2', A0, B0, C0, D0, c);
      // clôture : du côté du vide, ou en haut du mur quand la rue domine
      const g0 = h0, g1 = h1; if (!C.sansFilet?.includes(i)) { A.quad('filet', P0(.1, g0), P1(.1, g1), P1(.1, g1 + 1.1), P0(.1, g0 + 1.1), SOMBRE, [[0, 0], [l / k * 2, 0], [l / k * 2, 2], [0, 2]]); const x = P0(.1, g0); tube(A, 'peint', [[x[0], g0, x[2]], [x[0], g0 + 1.15, x[2]]], .03, SOMBRE, 5); if (j === k - 1) { const z = P1(.1, g1); tube(A, 'peint', [[z[0], g1, z[2]], [z[0], g1 + 1.15, z[2]]], .03, SOMBRE, 5); } } }
    for (let s = 0; s <= l; s += .5) { const x = a[0] + t[0] * s + n[0] * .1, z = a[1] + t[1] * s + n[1] * .1; obst(x, z, .28, groundH(x + n[0] * .7, z + n[1] * .7)); }
  }
}
/* ---------- assemblage ---------- */
/* pour laveur.js. mobiles : tout ce qui bouge ; postes : une entrée par baie (repère : u vers la droite, d vers la rue, origine au milieu de l'entrée) */
export const mobiles = new THREE.Group(), postes = [], occupe = { value: 0 }; mobiles.name = 'lavage';
function monte(C, V, yS, M) {
  const piece = (f, ...a) => { const A = new Atelier(), o = new THREE.Group(); f(A, ...a); for (const m in A.m) { const e = new THREE.Mesh(A.geometrie(m), M[m]); e.receiveShadow = true; o.add(e); } return o; };
  C.baies.forEach((t, i) => {
    const [x, z] = V(C.u + (i + .5) * L, C.d), g = new THREE.Group(), auto = t === 'auto', q = { auto, x, y: yS, z, cs: Math.cos(C.a), sn: Math.sin(C.a), g, repos: auto ? -4.5 : -5.3 }; g.position.set(x, yS, z); g.rotation.y = -C.a;
    g.add(q.ch = piece(auto ? chariot : arche)); q.ch.position.z = q.repos; if (auto) { q.bv = [-1, 1].map(s => { const b = piece(brosseV, s < 0 ? TURQ : lin('#2468b0')); b.position.set(s * 1.34, 0, -.12); q.ch.add(b); return b; }); q.bh = new THREE.Group(); q.bh.add(q.bt = piece(brosseH), piece(brasH)); q.bh.position.set(0, 2.2, .02); q.ch.add(q.bh); } mobiles.add(g); postes.push(q);
  });
}
export default async function lavage({ ajoute, poteaux, pat }) {
  const lampes = [], J = await Promise.all(SITES.map((_, k) => fetch(D + `lavage${k}.json`).then(r => r.ok ? r.json() : null).catch(() => null))); if (!J.some(Boolean)) return lampes;
  const carte = atlas(), fil = filet(), poil = poils(), sans = new Set(['voile', 'signe', 'spot', 'lum', 'feu']);
  SITES.forEach((C, k) => {
    if (!J[k]) return; const [ox, oz] = C.o, cs = Math.cos(C.a), sn = Math.sin(C.a), V = (u, d) => [ox + u * cs - d * sn, oz + u * sn + d * cs], loc = (x, z) => [(x - ox) * cs + (z - oz) * sn, -(x - ox) * sn + (z - oz) * cs], A = new Atelier(), n = C.baies.length, W = n * L;
    const obst = (x, z, r, y = groundH(x, z)) => poteaux.push([x, z, y, r]), ob = (u, d, r) => obst(...V(u, d), r), pose = (u, d, f, da = 0) => { const [x, z] = V(u, d); A.dans(x, groundH(x, z), z, C.a + da, f); }, cu = C.u + W / 2, cd = C.d - P / 2, [cx, cz] = V(cu, cd), yS = groundH(cx, cz);
    { const [x, z] = V(C.u, C.d); A.dans(x, yS, z, C.a, A => baies(A, C.baies)); }
    for (let i = 0; i <= n; i++) for (let d = -P; d <= .01; d += .45) ob(C.u + i * L, C.d + d - .08, .2); for (let u = 0; u <= W; u += .45) ob(C.u + u, C.d - P + .05, .25); C.baies.forEach((t, i) => { const c = C.u + (i + .5) * L; if (t === 'auto') { for (const s of [-1, 1]) for (let d = .4; d < 5.8; d += .4) ob(c + s * 1.84, C.d - d, .26); } else ob(c - L / 2 + .3, C.d - .7, .3); for (const s of [-.75, 0, .75]) ob(c + s, C.d - 5.6, .25); });
    for (const [u, d] of C.asp) { pose(u, d, aspirateur); ob(u, d, .42); } { const [u, d, a] = C.caisse; pose(u, d, caisse, a); ob(u, d, .4); } pose(...C.bac, poubelle); ob(...C.bac, .28); pose(...C.totem, totem, PI / 2); for (const e of [-.4, 0, .4]) ob(C.totem[0], C.totem[1] + e, .28);
    if (k === 0) { pose(3.65, -5.0, chevalet); ob(3.1, -5.0, .25); ob(4.2, -5.0, .25); }
    const e = J[k].contour.map(([x, z]) => [x, z, ...loc(x, z)]).filter(q => q[3] > -.75 && q[3] < 1.2).sort((a, b) => a[2] - b[2]), bord = lisiere(e); for (const [a, b] of C.rampes) bateau(A, bord, a, b, Math.max(8, Math.round((b - a) * 1.6)));
    enceinte(A, C, V(cu * .7, -4), obst);
    // matières
    const sous = `exp(-pow(length((vW.xz-vec2(${cx.toFixed(2)},${cz.toFixed(2)}))/${(W * .62).toFixed(1)}),2.)*1.2)*smoothstep(${(yS + 4.1).toFixed(2)},${(yS + .2).toFixed(2)},vW.y)`, nuit = q => `if(uNight>.01)totalEmissiveRadiance+=diffuseColor.rgb*vec3(.82,.94,1.)*uNight*${q}*${sous};`, sol = dessinSol(C), id = 'lav' + k; sol.wrapS = sol.wrapT = THREE.ClampToEdgeWrapping;
    const M = {
      peint: pat({ vertexColors: true, roughness: .36, metalness: .08 }, { emis: nuit('.32') }, id + 'P'), inox: std({ vertexColors: true, roughness: .26, metalness: .85 }), toit: std({ vertexColors: true, roughness: .95 }),
      sol2: pat({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }, { color: 'diffuseColor.rgb*=.78+.3*vn(vW.xz*3.1+vW.y*2.)+.1*vn(vW.xz*41.+vW.y*37.);', emis: nuit('.34') }, id + 'B'),
      /* carrelage 20 × 20, joints gris, mouillé vers le bas */
      carreau: pat({ vertexColors: true, roughness: .16 }, { color: `vec2 cq=vec2(dot(vW.xz,abs(vWN.x*${cs.toFixed(3)}+vWN.z*${sn.toFixed(3)})>.7?vec2(${(-sn).toFixed(3)},${cs.toFixed(3)}):vec2(${cs.toFixed(3)},${sn.toFixed(3)})),vW.y)*5.;vec2 cf=abs(fract(cq)-.5);float ck=min(1.,.35/max(fwidth(cq.x),fwidth(cq.y)));diffuseColor.rgb*=(1.+ck*.08*(h21(floor(cq))-.5))*(1.-ck*.38*max(smoothstep(.46,.49,cf.x),smoothstep(.46,.49,cf.y)));`, emis: nuit('.4') }, id + 'K'),
      lum: pat({ vertexColors: true, roughness: .4 }, { emis: 'totalEmissiveRadiance+=diffuseColor.rgb*(.35+uNight*2.2);' }, 'staL'), signe: pat({ map: carte, roughness: .35 }, { emis: 'totalEmissiveRadiance+=diffuseColor.rgb*(.1+uNight*.85)*smoothstep(.12,.45,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));' }, 'staS'), feu: pat({ map: carte, roughness: .3 }, { emis: 'if(uOcc>.5)diffuseColor.rgb=diffuseColor.r>diffuseColor.g*2.?vec3(1.,.06,.04):diffuseColor.rgb*.04;totalEmissiveRadiance+=diffuseColor.rgb*(uOcc>.5?1.-uNight*.3:1.1+uNight*1.4);', head: 'uniform float uOcc;' }, 'lavF', { uOcc: occupe }),
      spot: pat({ color: 0xf4f8ff, roughness: .4, side: THREE.DoubleSide }, { emis: 'totalEmissiveRadiance+=vec3(.92,.97,1.)*(.55+uNight*2.2);' }, 'lavS'), voile: std({ color: 0xcfe6e8, roughness: .35, transparent: true, opacity: .42, side: THREE.DoubleSide, depthWrite: false }), brosse: pat({ map: poil, vertexColors: true, roughness: 1 }, { emis: 'totalEmissiveRadiance+=diffuseColor.rgb*uNight*.6;' }, 'lavB'), filet: std({ map: fil, vertexColors: true, roughness: .6, alphaTest: .4, side: THREE.DoubleSide })
    };
    /* dalle mouillée et brillante sous les baies */
    const ms = pat({ map: sol, roughness: .9 }, { head: 'float mou=0.;', color: `{vec2 q=vW.xz-vec2(${cx.toFixed(2)},${cz.toFixed(2)});vec2 l=abs(vec2(dot(q,vec2(${cs.toFixed(4)},${sn.toFixed(4)})),dot(q,vec2(${(-sn).toFixed(4)},${cs.toFixed(4)})))-vec2(0.,.8));mou=smoothstep(.36,.62,vn(vW.xz*1.1)+.18)*smoothstep(1.5,0.,max(l.x-${(W / 2 - .6).toFixed(2)},l.y-3.4));}float sg=vn(vW.xz*58.)*.6+vn(vW.xz*23.)*.4,sl=length(cameraPosition-vW);diffuseColor.rgb*=(1.+(sg-.5)*.42*smoothstep(38.,6.,sl)*(1.-mou))*(1.-.45*mou);`, rough: 'roughnessFactor=mix(roughnessFactor,.07,mou);', normal: 'normal=bosse(normal,.004*sg*(1.-mou)*smoothstep(20.,4.,sl));', emis: nuit('.42') }, id + 'G');
    ajoute(dalle(J[k], loc, ...C.sol), ms, { ombre: false }); for (const m in A.m) ajoute(A.geometrie(m), M[m], { far: m === 'inox' || m === 'voile' || m === 'brosse' || m === 'feu' ? 160 : m === 'filet' ? 220 : undefined, ombre: !sans.has(m) });
    monte(C, V, yS, M); for (const u of [W * .25, W * .75]) { const [x, z] = V(C.u + u, C.d - 1.5); lampes.push({ x, y: groundH(x, z), z }); }
  }); return lampes;
}
