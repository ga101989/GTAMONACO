/* Postes de douane entre Monaco et la France, boulevard du Général Leclerc, boulevard du Jardin Exotique, boulevard Charles III (le grand) et boulevard d'Italie : guérite, auvent, drapeaux, policiers et fourgon.
   Contour et altitude de la dalle : pipeline/place.py (douane.json à douane4.json). Tout est construit en code, sauf les policiers (modeles/policier.glb) et le fourgon (police.js).
   Repère local, en mètres : u le long du mur de soutènement, d vers la rue ; d = 0 au pied du mur. */
import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { groundH, clore, std, patch, U } from './world.js';
import { D } from './ville.js';
import { lin, Atelier, toile, rnd } from './atelier.js';
import { tube, face, bloc, dalle, lisiere, bateau } from './station.js';
import { construit } from './police.js';
const PI = Math.PI, W1 = [1, 1, 1], BLANC = lin('#eceeee'), MARINE = lin('#12264d'), ROUGE = lin('#c3202b'), GRIS = lin('#8d9498'), SOMBRE = lin('#23282c'), NOIR = lin('#101214'), BETON = lin('#b9b6ae'), PIERRE = lin('#cdbf9f'), ORANGE = lin('#ee5a1c'), BOIS = lin('#8a6a48'), CREME = lin('#d9d6cc');
/* repère local d'un poste : origine, puis direction (x, z) de l'axe u */
const repere = (O, cs, sn) => ({ O, cs, sn, ANG: Math.atan2(sn, cs), V: (u, d) => [O[0] + u * cs - d * sn, O[1] + u * sn + d * cs], loc: (x, z) => [(x - O[0]) * cs + (z - O[1]) * sn, -(x - O[0]) * sn + (z - O[1]) * cs], cap: (du, dd) => Math.atan2(du * cs - dd * sn, du * sn + dd * cs) });
const G = [.7, 1.95], LU = 3.8, LD = 2.45, HV = 2.42, HT = 2.62;      // guérite : place, largeur, profondeur, haut des vitres, sous-face du toit
/* les deux postes. sol : cadre du dessin au sol [u, d, largeur, profondeur] ; bord : clé le long du trottoir, ou null hors du bord ; bateau : trottoir abaissé, dans la même clé ;
   panneaux : [u, d, angle, face, taille] ('fin' : Monaco barré, on quitte le pays) ; policiers : place, direction du regard au repos, dedans (derrière le comptoir) */
const POLICIERS = [{ u: 5.35, d: 6.7, du: -.25, dd: 1 }, { u: 3.0, d: 5.0, du: .5, dd: 1 }, { u: 9.4, d: 3.75, du: -.6, dd: .8 }, { u: 1.95, d: .55, du: .1, dd: 1, dedans: true }], FOURGON = { u: 8.0, d: 1.5, du: -1, dd: .07 };
const P_ = (u, d, du, dd) => ({ u, d, du, dd });
const SITES = [
  { nom: 'douane', ...repere([-64.5, -374], .539, -.842), sol: [-3, -2, 20, 20], mur: true, bord: (x, z, u, d) => d > 4.6 && u > 2.5 ? u : null, bateau: [7.2, 10.6], barriere: [2.35, 10.3, 0], halte: [1.75, 12, -.9], mats: [[.95, 5.3], [.95, 9.9]], cones: [[4.9, 3.6], [4.95, 5.0], [5.2, 2.2]], panneaux: [[10.75, 4.41, PI / 6, 'france'], [11.83, 5.03, PI / 6, 'fin']] },
  /* boulevard du Jardin Exotique, au pied de la montagne (place.MONT) */
  { nom: 'douane2', ...repere([-949.7, 749.8], -.784, -.62), sol: [-8, -7.5, 32, 32], bord: (x, z) => x > -944.5 && z < 757 ? -z : null, bateau: [-741.5, -736.5], barriere: [3.6, 11.4, 0], halte: [.6, 10.2, -.5], mats: [[-1.2, 2.2], [-1.2, 5.4]], cones: [[4.9, 3.6], [4.95, 5.0], [5.2, 2.2], [5.4, 18.1], [8.4, 18.5], [11.4, 18.2]], panneaux: [[-6.05, 6.35, -.55, 'france', 1.3], [-4.75, 5.55, -.55, 'fin', 1.3]],
    // entrée, patrouille, abords des fourgons, gardes du grillage, fourrière
renforts: [P_(-1.2, 11, .1, 1), P_(4.6, 13.2, -.2, 1), P_(5.4, 11.3, .5, 1), P_(5.7, 8.2, 1, .35), P_(6.9, 8.6, -1, -.3), P_(12, 4.2, -1, .4), P_(-3, .9, .2, 1), P_(20.2, 22.4, -.4, -1),
      // contrôle : à la vitre, à l'arrière, de l'autre côté et devant la deuxième voiture ; derrière la première
      P_(8.75, 14.35, .1, 1), P_(5.3, 16.6, 1, -.2), P_(8.1, 17.6, .2, -1), P_(12, 15.5, -1, .1), P_(-2.1, 7.5, 1, -.1)], agents0: [{ u: 5.1, d: 6.5, du: -1, dd: .05 }, { u: 1.85, d: 4.95, du: .1, dd: 1 }, POLICIERS[2], POLICIERS[3]],
    // voitures arrêtées au contrôle, feux allumés
    controle: [{ u: 1.5, d: 6.75, du: 1, dd: -.02, m: 1, c: '#15171a' }, { u: 8.5, d: 16, du: 1, dd: -.06, m: 2, c: '#a8adb1' }], fourgons: [{ u: 9.4, d: 9.6, du: .12, dd: 1 }],
    // grillages, en coordonnées de la carte : on ne sort du trottoir que sur le goudron du poste
    grilles: [[[-949.4, 703.2], [-944.8, 703.2], [-940.2, 703.3], [-938.6, 704.2], [-937.6, 707], [-937.6, 716.2], [-940.5, 719.2], [-941.6, 722], [-942.5, 726.2], [-947.2, 726.5], [-956.4, 735], [-964.4, 745.1], [-967.8, 748.2]], [[-954, 716.9], [-948.6, 703.8]], [[-943.4, 764.3], [-939.4, 764.8], [-936.2, 757.7], [-935.3, 761], [-931.2, 763.9], [-929.6, 767], [-929.6, 770], [-930.5, 773], [-932.4, 776], [-936, 778.8]]],
    pied: [[[-964.4, 745.1], [-943.4, 764.3]], [[-957.6, 716.9], [-964.4, 745.1]]],      // la roche ne se grimpe pas
    ecriteaux: [[-951.75, 730.68, .85], [-960.4, 740.2, .9], [-937.52, 711.5, PI / 2]],
    // voitures saisies : x, z, cap
    saisies: [...[1.6, 4.2, 6.7, 9.3, 11.8, 14.4, 16.9].map(s => [3.4, s]), ...[4.2, 6.7, 9.3, 11.8].map(s => [9, s])].map(([o, s], i) => [-947.2 - .675 * s - .738 * o, 726.7 + .738 * s - .675 * o, .83 + (i * 7 % 5 - 2) * .025 + (i % 4 === 2 ? PI : 0)]).concat([705.5, 708.1, 710.7, 713.3, 715.9, 718.5, 721.1].map((z, i) => [z > 715 ? -945.4 : -943.1, z, PI / 2 * (i % 3 === 1 ? -1 : 1) + (i * 3 % 5 - 2) * .02]), [[-950.6, 711.4, .05]]) },
  /* la grande douane, boulevard Charles III, avant les tunnels : deux voies sous un portique, au nord la fourrière ; u vers le sud, d vers le boulevard */
  { nom: 'douane3', ...repere([-950, 1040], -.296, .955), centre: [12, 9], sol: [-50, -4, 96, 26], dessin: 'grande', bord: (x, z, u, d) => d > 16.5 && u > -4.8 && u < 34 ? u : null, bateaux: [[-3.4, 3.2], [26, 32.4]],
    guerites: [[13.1, 3.6], [13.1, 12.1]], portique: [9.6, 20.6, .5, 18.6], barrieres: [[11.9, 6.05, PI / 2], [11.9, 14.6, PI / 2]], haltes: [[18.6, 5.85, -PI / 2], [18.6, 14.45, -PI / 2]], mats: [[22.6, 18.1], [24.1, 18.1]],
    cones: [[21.4, 9.6], [22.4, 9.9], [23.4, 10.2], [24.4, 10.5], [5.9, 8.9], [2.4, 9.1], [-1.1, 8.9], [21.2, 12.4]], panneaux: [[33.3, 16.9, -PI / 2, 'monaco', 1.3]], pancartes: [[-991.7, 1057.6, 2.84, 'france', 1.3], [-990.05, 1058.1, 2.84, 'fin', 1.3]], enseignes: [[12, -1.9, 0, 3.05, 6.4]],
    fourgon0: P_(26.4, 3.2, 0, 1), fourgons: [P_(29.4, 3.2, .02, 1), P_(32.3, 3.2, -.02, 1)],
    controle: [{ u: 16.2, d: 7.55, du: -1, dd: .01, m: 3, c: '#7a1519' }, { u: 23.3, d: 7.8, du: -1, dd: .03, m: 0, c: '#e8e9ea' }, { u: 2.6, d: 6.2, du: -1, dd: -.03, m: 4, c: '#15171a' }, { u: 37.4, d: 11.3, du: -1, dd: .02, m: 1, c: '#3b4a5c' }, { u: 37.5, d: 13.9, du: -1, dd: -.02, m: 2, c: '#8f9294' }, { u: 37.4, d: 16.5, du: 1, dd: .02, m: 4, c: '#f1f1ee' }],
    // aux guichets ; puis voie 1, voie 2, voiture fouillée, fourgons, entrée de l'immeuble, trottoir, fourrière
    agents0: [{ u: 14.35, d: 2.2, du: .1, dd: 1, dedans: true }, { u: 14.35, d: 10.7, du: .1, dd: 1, dedans: true, g: 1 }],
    renforts: [P_(15.9, 9.05, .1, -1), P_(12.9, 7.4, 1, .05), P_(20.4, 9.2, 1, -.1), P_(15.4, 13.7, .15, 1), P_(21.6, 14.3, 1, .25), P_(5.9, 6.7, -1, -.1), P_(2.2, 7.8, .1, -1), P_(1.6, 4.5, .2, 1), P_(-1.1, 5.7, 1, .1), P_(23.6, 2.6, .8, -1), P_(24.3, 1.3, -.6, 1), P_(9.4, -.7, .3, 1), P_(14.7, -.7, -.2, 1), P_(25.2, 14.4, 1, .5), P_(7.6, 12.7, .4, 1), P_(-4, 11.2, 1, .3), P_(-11, 10.2, -.6, 1), P_(-26, 11.4, 1, -.1)],
    grilles: [[[-965.26, 1030.14], [-963.67, 1026.03], [-961.2, 1018.73], [-959.52, 1012.97], [-957.13, 1002.2], [-953.87, 991.7], [-944.89, 991.76], [-944.2, 1030.3], [-947.31, 1035.39], [-965.26, 1030.14]], [[-947.31, 1035.39], [-949.15, 1043.61]], [[-954.36, 1060.42], [-960.1, 1072.25], [-980.82, 1076.61], [-980.5, 1072.21], [-978.58, 1067.04]]],
    ecriteaux: [[-962.24, 1021.55, -1.87], [-958.07, 1006.1, -1.87], [-955.24, 1033.27, -0.3]],
    saisies: [...Array(14).keys()].map(k => { const u = -43.4 + k * 2.6; return [-950 - .296 * u - .955 * 15.5, 1040 + .955 * u - .296 * 15.5, (k % 4 === 1 ? -1.87 : 1.271) + (k * 7 % 5 - 2) * .02]; }).concat([...Array(8).keys()].map(k => [-947.4, 1009.4 + k * 2.65, PI / 2 * (k % 3 === 1 ? 1 : -1) + (k * 3 % 5 - 2) * .02])) },
  /* petit poste du boulevard d'Italie, sur une terrasse au-dessus du vallon */
  { nom: 'douane4', ...repere([915.2, -1568.3], .505, .863), sol: [-2, -1.5, 17, 11.5], bord: (x, z, u, d) => d > 6.4 && u > -.6 && u < 13.2 ? u : null, bateau: [4.6, 9.1], socle: { hors: [[-1.7, 7.6], [-1.1, -1.7], [13.8, -1.7], [14.5, 7.4]], dans: [[-.5, 7.4], [.2, -.4], [12.4, -.4], [13.1, 7.2]] },
    grilles: [[[915.42, -1553.08], [918.2, -1551.0], [922.16, -1547.53]], [[908.42, -1565.03], [910.35, -1569.7]]], barriere: [2.5, 6.9, 0], halte: [1.1, 7.2, 0], mats: [[.45, 4.9], [.35, 6.3]], cones: [[4.9, 3.6], [4.95, 5.0], [5.2, 2.2]], panneaux: [], pancartes: [[929.1, -1537.3, .22, 'france', 1.2], [927.6, -1537, .22, 'fin', 1.2]], rampe: [[-.6, 7.5], [.02, -.6], [12.5, -.6], [13.25, 7.5]] }
];
/* ---------- textures dessinées ---------- */
const T = 1024, uv = (x, y, w, h) => [[x / T, 1 - (y + h) / T], [(x + w) / T, 1 - (y + h) / T], [(x + w) / T, 1 - y / T], [x / T, 1 - y / T]];
export const Z = { douane: uv(3, 3, 1018, 124), police: uv(3, 133, 506, 82), controle: uv(515, 133, 506, 82), france: uv(3, 223, 394, 514), monaco: uv(403, 223, 394, 514), halte: uv(803, 223, 218, 218), avis: uv(803, 447, 218, 290), ecran: uv(3, 743, 300, 180), fourriere: uv(311, 745, 480, 160) };
let image; export const atlas = () => image ??= toile(T, T, g => {
  const F = '"Helvetica Neue",Arial,sans-serif', R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, t = (s, x, y, f, c, a = 'center', m) => { g.font = `${f} ${F}`; g.fillStyle = c; g.textAlign = a; g.textBaseline = 'middle'; g.fillText(s, x, y, m); };
  R(0, 0, T, 130, '#12264d'); t('DOUANE', 40, 69, '700 104px', '#fff', 'left'); t('DOGANA · CUSTOMS · ZOLL', 984, 70, '400 40px', '#b9c8e8', 'right', 470); R(0, 130, 512, 88, '#12264d'); t('POLICE', 256, 177, '800 70px', '#fff'); R(512, 130, 512, 88, '#c3202b'); t('CONTRÔLE', 768, 177, '800 62px', '#fff');
  // France : drapeau européen ; Monaco : fuselé d'argent et de gueules, comme sur l'écu
  R(0, 220, 400, 520, '#1b3f94'); g.fillStyle = '#f7ce1b'; for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI, x = 200 + Math.sin(a) * 140, y = 470 - Math.cos(a) * 140; g.beginPath(); for (let k = 0; k < 10; k++) { const b = k / 10 * 2 * PI, r = k % 2 ? 9 : 23; g.lineTo(x + Math.sin(b) * r, y - Math.cos(b) * r); } g.fill(); } t('FRANCE', 200, 473, '700 60px', '#fff'); g.lineWidth = 8; g.strokeStyle = '#fff'; g.strokeRect(12, 232, 376, 496);
  R(400, 220, 400, 520, '#f4f4f2'); g.strokeStyle = '#c3202b'; g.strokeRect(412, 232, 376, 496); g.save(); g.beginPath(); g.moveTo(520, 268); g.lineTo(680, 268); g.lineTo(680, 380); g.quadraticCurveTo(676, 446, 600, 478); g.quadraticCurveTo(524, 446, 520, 380); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.clip(); g.fillStyle = '#c3202b'; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const x = 536 + i * 32, y = 292 + j * 46; g.beginPath(); g.moveTo(x, y - 23); g.lineTo(x + 16, y); g.lineTo(x, y + 23); g.lineTo(x - 16, y); g.fill(); } g.restore(); g.lineWidth = 6; g.strokeStyle = '#9c1a23'; g.beginPath(); g.moveTo(520, 268); g.lineTo(680, 268); g.lineTo(680, 380); g.quadraticCurveTo(676, 446, 600, 478); g.quadraticCurveTo(524, 446, 520, 380); g.closePath(); g.stroke();
  t('PRINCIPAUTÉ', 600, 550, '600 46px', '#23282c', 'center', 340); t('DE', 600, 596, '500 32px', '#23282c'); t('MONACO', 600, 656, '800 74px', '#c3202b', 'center', 340);
  // panneau « Halte, douane »
  R(800, 220, 224, 224, '#fff'); g.fillStyle = '#d3112b'; g.beginPath(); g.arc(912, 332, 108, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(912, 332, 80, 0, 7); g.fill(); R(840, 321, 144, 22, '#14171a'); t('DOUANE', 912, 296, '700 30px', '#14171a'); t('DOGANA', 912, 369, '700 28px', '#14171a');
  R(800, 444, 224, 296, '#f4f4f2'); R(800, 444, 224, 48, '#12264d'); t('AVIS', 912, 470, '700 30px', '#fff'); ['Arrêtez-vous au signal', 'Coupez le moteur', 'Pièce d’identité', 'Papiers du véhicule', 'Rien à déclarer ?'].forEach((s, k) => { R(818, 520 + k * 40, 10, 10, '#c3202b'); t(s, 836, 526 + k * 40, '500 18px', '#23282c', 'left', 176); });
  R(306, 740, 490, 170, '#f4f4f2'); R(306, 740, 490, 58, '#c3202b'); t('FOURRIÈRE DOUANIÈRE', 551, 772, '800 36px', '#fff'); t('VÉHICULES SAISIS', 551, 828, '800 40px', '#14171a'); t('Accès interdit', 551, 876, '600 30px', '#c3202b');
  R(0, 740, 306, 186, '#0b1a2c'); R(0, 740, 306, 26, '#1f4f9a'); for (let k = 0; k < 7; k++) { R(16, 784 + k * 19, 60 + rnd() * 120, 8, '#7fb6ff'); R(210, 784 + k * 19, 26 + rnd() * 60, 8, k === 3 ? '#ff6a5a' : '#53d08a'); }
}, false);
const drapeaux = () => toile(256, 512, g => { for (const [i, c] of ['#1d3f94', '#f6f6f4', '#d12531'].entries()) { g.fillStyle = c; g.fillRect(i * 256 / 3, 0, 86, 256); } g.fillStyle = '#d0202c'; g.fillRect(0, 256, 256, 128); g.fillStyle = '#f6f6f4'; g.fillRect(0, 384, 256, 128); }, false);
/* sol : enrobé, stationnement réservé, passage piéton vers le guichet */
const grandSol = (g, S) => {
  const BL = 'rgba(238,238,232,.92)', JA = 'rgba(236,196,40,.92)', tr = (q, l, c) => { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); q.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke(); }, texte = (s, u, d, t, a = 0) => { g.save(); g.translate(u, d); g.rotate(a); g.fillStyle = BL; g.font = `700 ${t}px "Helvetica Neue",Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 0, 0); g.restore(); };
  const haches = (u0, u1, d0, d1) => { g.save(); g.beginPath(); g.rect(u0, d0, u1 - u0, d1 - d0); g.clip(); for (let u = u0 - (d1 - d0); u < u1; u += .8) tr([[u, d0], [u + d1 - d0, d1]], .2, JA); g.restore(); tr([[u0, d0], [u1, d0], [u1, d1], [u0, d1], [u0, d0]], .12, JA); }, fleche = (u, d) => { tr([[u + 1.6, d], [u, d]], .16, BL); g.fillStyle = BL; g.beginPath(); g.moveTo(u - 1.3, d); g.lineTo(u + .1, d - .42); g.lineTo(u + .1, d + .42); g.fill(); };
  for (const [a, b] of S.guerites) { g.fillStyle = '#a5a49e'; g.fillRect(a - .6, b - LD - .3, LU + 1.2, LD + 2.8); } for (const d of [6.1, 9.4, 14.6, 17.9]) tr([[9.8, d], [21.2, d]], .12, BL); for (const [a, b] of [[6.1, 9.4], [14.6, 17.9]]) { tr([[18.9, a], [18.9, b]], .4, BL); for (const u of [22.2, 7.2]) if (a > 10 || u < 10) fleche(u, (a + b) / 2); }
  haches(17.9, 21, 9.7, 14.3); haches(9.9, 12.3, 9.7, 14.3); for (let u = 21.6; u < 31; u += 2.4) tr([[u, 11.6], [u + 1.3, 11.6]], .12, BL); fleche(28.6, 9.6); fleche(28.6, 14.2);
  for (let u = 24.9; u < 34; u += 3) tr([[u, .3], [u, 6]], .11, BL); tr([[24.9, .3], [33.9, .3]], .11, BL); for (const u of [26.4, 29.4, 32.4]) texte('POLICE', u, 6.45, .62); tr([[-1.4, 4.5], [6.6, 4.5], [6.6, 8], [-1.4, 8], [-1.4, 4.5]], .14, JA); texte('CONTRÔLE', 2.6, 9.8, .8);
  for (const d of [10, 12.6, 15.2, 17.8]) tr([[34.9, d], [40, d]], .1, BL); texte('PERSONNEL', 33.9, 13.9, .55, PI / 2);
  for (let k = 0; k <= 14; k++) { const u = -44.7 + k * 2.6; tr([[u, 12.9], [u, 18.2]], .1, BL); } for (let k = 0; k <= 8; k++) { const z = 1008.1 + k * 2.65; tr([S.loc(-944.8, z), S.loc(-950, z)], .1, BL); }
};
const dessinSol = S => toile(S.dessin ? 2400 : 1024, S.dessin ? 650 : 1024, (g, w, h) => {
  const [S0, N0, SW, NW] = S.sol; g.scale(w / SW, h / NW); g.translate(-S0, NW + N0); g.scale(1, -1); g.fillStyle = '#5b5c5e'; g.fillRect(S0, N0, SW, NW); for (let i = 0; i < SW * NW * .4; i++) { g.fillStyle = rnd() < .5 ? 'rgba(20,20,22,.06)' : 'rgba(200,198,190,.04)'; g.beginPath(); g.ellipse(S0 + rnd() * SW, N0 + rnd() * NW, .4 + rnd() * 2, .3 + rnd(), rnd() * 6, 0, 7); g.fill(); }
  if (S.dessin) { grandSol(g, S); return; }
  const [a, b] = G; g.fillStyle = '#a5a49e'; g.fillRect(a - .5, -1, LU + 1, 5.3); g.strokeStyle = 'rgba(70,70,68,.5)'; g.lineWidth = .025; for (let u = a - .5; u < a + LU + .6; u += .6) { g.beginPath(); g.moveTo(u, -1); g.lineTo(u, 4.3); g.stroke(); } for (let d = -.8; d < 4.3; d += .6) { g.beginPath(); g.moveTo(a - .5, d); g.lineTo(a + LU + .5, d); g.stroke(); }
  g.strokeStyle = 'rgba(238,238,232,.92)'; g.lineWidth = .11; g.strokeRect(5.45, .1, 5.2, 2.7); g.save(); g.beginPath(); g.rect(5.45, 2.95, 5.2, .75); g.clip(); g.strokeStyle = 'rgba(236,196,40,.9)'; g.lineWidth = .16; for (let u = 4.4; u < 11.6; u += .55) { g.beginPath(); g.moveTo(u, 2.95); g.lineTo(u + .75, 3.7); g.stroke(); } g.restore();
  g.save(); g.translate(8.05, 3.32); g.fillStyle = '#5b5c5e'; g.fillRect(-1.25, -.4, 2.5, .8); g.fillStyle = 'rgba(238,238,232,.95)'; g.font = '700 .62px "Helvetica Neue",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('POLICE', 0, .03); g.restore();
}, false);
/* ---------- guérite ; repère : u de 0 à LU, d de −LD (mur) à 0 (guichet) ---------- */
function guerite(A) {
  A.boite('sol2', -.08, LU + .08, -.5, .14, -LD - .05, .08, BETON);
  for (const [u0, u1, d0, d1] of [[0, LU, -.07, 0], [0, .07, -LD, -.07], [LU - .07, LU, -LD, -1.12]]) { A.boite('peint', u0, u1, .14, .34, d0, d1, MARINE); A.boite('peint', u0, u1, .34, .98, d0, d1, BLANC); A.boite('peint', u0 - (u1 - u0 < .1 ? .006 : 0), u1 + (u1 - u0 < .1 ? .006 : 0), .8, .86, d0, d1 + (d1 === 0 ? .006 : 0), ROUGE); A.boite('peint', u0 - .015, u1 + .015, .98, 1.03, d0 - .01, d1 + .02, MARINE); }
  A.boite('peint', 0, LU, .14, HT, -LD, -LD + .07, BLANC);
  for (const u of [.05, 1.28, 2.52, LU - .05]) A.boite('peint', u - .04, u + .04, 1.03, HV, -.075, .005, MARINE); for (const u of [.04, LU - .04]) for (const d of [-LD + .06, -1.1]) A.boite('peint', u - .045, u + .045, .14, HV, d - .04, d + .04, MARINE); A.boite('peint', -.01, LU + .01, HV, HT, -LD, .01, BLANC, false);
  // vitres ; guichet entrouvert au milieu
  for (const [a, b, y] of [[.09, 1.24, 1.03], [1.32, 2.48, 1.3], [2.56, LU - .09, 1.03]]) A.quad('glace', [a, y, -.035], [b, y, -.035], [b, HV, -.035], [a, HV, -.035], W1); A.boite('peint', 1.32, 2.48, 1.27, 1.31, -.06, -.01, MARINE); A.quad('glace', [.035, 1.03, -LD + .1], [.035, 1.03, -1.14], [.035, HV, -1.14], [.035, HV, -LD + .1], W1); A.quad('glace', [.035, 1.03, -1.06], [.035, 1.03, -.08], [.035, HV, -.08], [.035, HV, -1.06], W1); A.quad('glace', [LU - .035, 1.03, -1.14], [LU - .035, 1.03, -LD + .1], [LU - .035, HV, -LD + .1], [LU - .035, HV, -1.14], W1);
  // porte vitrée côté parking, tablette du guichet
  A.boite('peint', LU - .06, LU - .01, .14, 1.0, -1.05, -.09, MARINE); A.quad('glace', [LU - .035, 1.0, -.12], [LU - .035, 1.0, -1.02], [LU - .035, HV, -1.02], [LU - .035, HV, -.12], W1); A.boite('inox', LU, LU + .05, 1.0, 1.04, -.24, -.12, GRIS); A.boite('inox', LU + .035, LU + .05, .8, 1.25, -.2, -.17, GRIS); A.boite('inox', 1.2, 2.6, .99, 1.03, 0, .3, GRIS); for (const u of [1.3, 2.5]) A.boite('inox', u - .02, u + .02, .82, .99, .0, .22, GRIS);
  // intérieur : sol, comptoir, écran, armoire, plafonnier
  A.quad('dedans', [.07, .145, -.07], [LU - .07, .145, -.07], [LU - .07, .145, -LD + .07], [.07, .145, -LD + .07], BOIS); A.quad('dedans', [.07, .15, -LD + .075], [LU - .07, .15, -LD + .075], [LU - .07, HT, -LD + .075], [.07, HT, -LD + .075], CREME); A.boite('dedans', .12, 2.75, .9, .95, -.72, -.09, BOIS); A.boite('dedans', .12, .17, .14, .9, -.7, -.1, CREME); A.boite('dedans', 2.7, 2.75, .14, .9, -.7, -.1, CREME);
  A.dans(.62, .95, -.36, .5, A => { A.boite('dedans', -.03, .03, 0, .14, -.02, .02, NOIR); A.boite('dedans', -.26, .26, .1, .43, -.03, 0, NOIR); A.dans(0, 0, 0, PI, A => face(A, 'signe', -.24, .24, .12, .41, .035, Z.ecran)); }); A.boite('dedans', .95, 1.3, .95, .97, -.5, -.36, NOIR); A.boite('dedans', 2.95, 3.65, .14, 2.05, -LD + .1, -LD + .5, GRIS); for (const y of [.75, 1.35]) A.boite('dedans', 2.95, 3.65, y, y + .02, -LD + .5, -LD + .51, SOMBRE); face(A, 'signe', .5, .95, 1.35, 1.95, -LD + .085, Z.avis);
  A.quad('spot', [.8, HT - .012, -.9], [3, HT - .012, -.9], [3, HT - .012, -1.4], [.8, HT - .012, -1.4], W1); A.quad('dedans', [.07, HT - .008, -LD + .07], [LU - .07, HT - .008, -LD + .07], [LU - .07, HT - .008, -.07], [.07, HT - .008, -.07], BLANC);
  // auvent : sous-face, bandeau, filet lumineux, enseignes
  const C = [[-.4, 2.5], [LU + .4, 2.5], [LU + .4, -LD - .1], [-.4, -LD - .1]]; A.moulure('peint', C, [[-.35, HT], [0, HT], [.03, HT + .03], [.03, HT + .07]], BLANC, true); A.moulure('lum', C, [[.03, HT + .07], [.045, HT + .075], [.045, HT + .11], [.03, HT + .115]], W1, true); A.moulure('peint', C, [[.03, HT + .115], [.03, HT + .62], [0, HT + .65], [-.1, HT + .65], [-.1, HT + .55]], MARINE, true);
  A.quad('toit', [-.4, HT + .55, 2.5], [LU + .4, HT + .55, 2.5], [LU + .4, HT + .55, -LD - .1], [-.4, HT + .55, -LD - .1], GRIS); A.quad('peint', [-.4, HT + .005, -LD - .1], [LU + .4, HT + .005, -LD - .1], [LU + .4, HT + .005, 2.5], [-.4, HT + .005, 2.5], BLANC);
  face(A, 'signe', -.2, LU + .2, HT + .13, HT + .6, 2.538, Z.douane); for (const [s, z] of [[-1, Z.police], [1, Z.police]]) { const u = s > 0 ? LU + .438 : -.438, q = [[u, HT + .15, 2.3], [u, HT + .15, .1], [u, HT + .55, .1], [u, HT + .55, 2.3]]; A.quad('signe', ...(s > 0 ? q : [q[1], q[0], q[3], q[2]]), W1, z); }
  for (const u of [-.18, LU + .18]) { A.tour('inox', u, -.1, 2.25, [[.06, 0], [.06, HT + .1]], 12, GRIS); A.tour('peint', u, 0, 2.25, [[.11, 0], [.11, .05], [.065, .08]], 12, SOMBRE); } for (const u of [.7, LU - .7]) { A.boite('inox', u - .4, u + .4, HT - .04, HT + .004, 1.1, 1.3, GRIS); A.quad('spot', [u - .37, HT - .042, 1.13], [u + .37, HT - .042, 1.13], [u + .37, HT - .042, 1.27], [u - .37, HT - .042, 1.27], W1); }
  // climatiseur et antenne sur le toit, avis sous le guichet
  bloc(A, 'peint', .5, 1.4, HT + .55, HT + 1.0, -1.9, -1.3, .05, CREME); A.tour('inox', 3.3, HT + .55, -1.8, [[.018, 0], [.012, 1.7]], 6, GRIS); face(A, 'signe', .2, .62, .4, .96, .012, Z.avis); face(A, 'signe', 2.72, LU - .12, .42, .74, .012, Z.controle);
}
/* barrière de contrôle levée, au bord du trottoir ; bras le long de +u */
function barriere(A) { bloc(A, 'sol2', -.26, .26, -.3, .08, -.22, .22, .05, BETON); bloc(A, 'peint', -.17, .17, .08, 1.02, -.14, .14, .04, ORANGE); bloc(A, 'peint', -.18, .18, 1.02, 1.1, -.15, .15, .04, SOMBRE); const a = 1.36, n = 12, L = 4.1; for (let i = 0; i < n; i++) { const p = s => [Math.cos(a) * s, .95 + Math.sin(a) * s, .19]; tube(A, 'peint', [p(-.35 + i * (L + .35) / n), p(-.35 + (i + 1) * (L + .35) / n)], .042, i % 2 ? ROUGE : BLANC, 8); } A.tour('peint', 0, .95, .15, [[.09, -.04], [.09, .04]], 10, SOMBRE); }
/* panneaux de frontière, face aux voitures ; k : taille ; fin : barre rouge de fin de territoire */
const ROUGE_UV = [[528 / 1024, 1 - 140 / 1024], [530 / 1024, 1 - 140 / 1024], [530 / 1024, 1 - 138 / 1024], [528 / 1024, 1 - 138 / 1024]];
const frontiere = (n, k = 1) => A => {
  const z = n === 'fin' ? Z.monaco : Z[n]; {
    const l = .55 * k, b = 1.5, h = b + 1.42 * k; for (const u of [-.42 * k, .42 * k]) A.tour('inox', u, -.2, 0, [[.04, 0], [.04, h + .2], [0, h + .22]], 10, GRIS); A.boite('peint', -l - .012, l + .012, b - .012, h + .012, -.042, .042, GRIS); face(A, 'signe', -l, l, b, h, .046, z);
    if (n === 'fin') { const e = .075 * k, m = .035 * k; A.quad('signe', [-l + m, b + m, .05], [-l + m + e, b + m, .05], [l - m, h - m - e, .05], [l - m, h - m, .05], W1, ROUGE_UV); A.quad('signe', [-l + m, b + m, .05], [l - m, h - m, .05], [l - m - e, h - m, .05], [-l + m, b + m + e, .05], W1, ROUGE_UV); }
  }
};
/* panneau rond « douane », sur son mât */
function halte(A) { A.tour('inox', 0, -.2, -.03, [[.03, 0], [.03, 2.75]], 8, GRIS); const n = 28, r = .36, y = 2.35, c = (i, k) => [Math.cos(i / n * 2 * PI) * r * k, y + Math.sin(i / n * 2 * PI) * r * k], q = Z.halte, w = i => [(q[0][0] + q[1][0]) / 2 + Math.cos(i / n * 2 * PI) * (q[1][0] - q[0][0]) * .49, (q[0][1] + q[2][1]) / 2 + Math.sin(i / n * 2 * PI) * (q[2][1] - q[0][1]) * .49], m = [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[2][1]) / 2]; for (let i = 0; i < n; i++) { const a = c(i, 1), b = c(i + 1, 1); A.tri('signe', [0, y, .012], [...a, .012], [...b, .012], W1, m, w(i), w(i + 1)); A.tri('peint', [0, y, -.002], [...b, -.002], [...a, -.002], GRIS); } }
function cone(A) { bloc(A, 'peint', -.17, .17, 0, .035, -.17, .17, .03, NOIR); A.tour('peint', 0, .035, 0, [[.125, 0], [.098, .16], [.098, .161], [.068, .33], [.068, .331], [.03, .56], [0, .565]], 14, h => h > .19 && h < .36 ? BLANC : ORANGE); }
/* mât et drapeau : 10 lés, l'ondulation est faite par la carte graphique */
function mat(A, k) { A.tour('sol2', 0, -.3, 0, [[.24, 0], [.24, .38], [.2, .42], [0, .42]], 14, BETON); A.tour('inox', 0, .1, 0, [[.055, 0], [.03, 6.1], [0, 6.14]], 10, [.82, .82, .82]); const v0 = k ? .02 : .52, n = 14, L = 1.62; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; A.quad('drap', [.04 + a * L, 4.95, 0], [.04 + b * L, 4.95, 0], [.04 + b * L, 6.05, 0], [.04 + a * L, 6.05, 0], W1, [[a, v0], [b, v0], [b, v0 + .46], [a, v0 + .46]]); } }
/* mur de soutènement droit, devant le talus : couronnement plat jusqu'au trottoir de la rue haute */
function mur(A, { V }) {
  const n = 13, u0 = -.75, u1 = 11.75, h = (u, d) => groundH(...V(u, d)), P = Array.from({ length: n + 1 }, (_, i) => { const u = u0 + (u1 - u0) * i / n; return { u, b: Math.min(h(u, -.3), h(u, -.7)) - .5, m: Math.max(...[-1.4, -1.8, -2.2, -2.6, -3].map(d => h(u, d))) }; });
  // arase rectiligne, juste au-dessus du talus
  { const a = P[0].m, k = (P[n].m - a) / n, e = Math.max(...P.map((p, i) => p.m - a - k * i)) + .06; P.forEach((p, i) => p.h = a + k * i + e); }
  for (let i = 1; i <= n; i++) { const a = P[i - 1], b = P[i], p = (q, d, y) => { const [x, z] = V(q.u, d); return [x, y, z]; }; A.quad('mur', p(a, -.72, a.b), p(b, -.72, b.b), p(b, -.72, b.h - .1), p(a, -.72, a.h - .1), PIERRE); A.quad('sol2', p(a, -.64, a.h - .1), p(b, -.64, b.h - .1), p(b, -.64, b.h), p(a, -.64, a.h), BETON); A.quad('sol2', p(b, -.64, b.h - .1), p(a, -.64, a.h - .1), p(a, -.75, a.h - .1), p(b, -.75, b.h - .1), BETON); A.quad('sol2', p(a, -.64, a.h), p(b, -.64, b.h), p(b, -3.05, b.h), p(a, -3.05, a.h), BETON); }
  for (const [q, s] of [[P[0], 1], [P[n], -1]]) { const p = (d, y) => { const [x, z] = V(q.u, d); return [x, y, z]; }, f = [p(-.72, q.b), p(-3.05, q.b), p(-3.05, q.h), p(-.72, q.h)]; A.quad('mur', ...(s < 0 ? f : [f[1], f[0], f[3], f[2]]), PIERRE); }
}
const sol = groundH;
/* grillage de 2,2 m : poteaux, lisse haute et basse, mailles dessinées par la carte graphique ; arrête voiture et piéton */
const VERT = lin('#2b3a34'), JAUNE = lin('#f0b818');
function grillage(A, L, groundH = sol, entier = false) {
  const bute = L => { const [a, b] = L.slice(-2), l = Math.hypot(b[0] - a[0], b[1] - a[1]), y = groundH(...a); let k = 0; while (k < l && groundH(a[0] + (b[0] - a[0]) * k / l, a[1] + (b[1] - a[1]) * k / l) - y < .7) k += .1; k = Math.min(1, k / l); if (k < 1) clore(Array.from({ length: 12 }, (_, i) => { const q = k + (1 - k) * i / 11, x = a[0] + (b[0] - a[0]) * q, z = a[1] + (b[1] - a[1]) * q; return [x, z, groundH(x, z) + .8]; })); return [...L.slice(0, -1), [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]]; };
  if (!entier) L = bute(bute(L).reverse()).reverse();      // les deux bouts s'arrêtent au rocher
  const P = []; for (let i = 1; i < L.length; i++) { const [a, b] = [L[i - 1], L[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 2.4)); for (let k = i > 1 ? 1 : 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; P.push([x, groundH(x, z), z]); } }
  let s = 0; P.forEach((p, i) => { A.tour('peint', p[0], p[1] - .3, p[2], [[.035, 0], [.035, 2.55], [0, 2.57]], 8, VERT); if (!i) return; const q = P[i - 1], l = Math.hypot(p[0] - q[0], p[2] - q[2]); for (const h of [.09, 2.2]) tube(A, 'peint', [[q[0], q[1] + h, q[2]], [p[0], p[1] + h, p[2]]], .02, VERT, 5); A.quad('maille', [q[0], q[1] + .09, q[2]], [p[0], p[1] + .09, p[2]], [p[0], p[1] + 2.2, p[2]], [q[0], q[1] + 2.2, q[2]], W1, [[s, 0], [s + l, 0], [s + l, 2.11], [s, 2.11]]); s += l; });
  clore(P.map(([x, y, z]) => [x, z, y + .8]));
}
/* pied du rocher, de a à b : là où le sol commence à monter ; arrête le piéton, sans rien dessiner */
function pied([a, b]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], P = [[...a, groundH(...a) + .8]]; for (let s = 0; s <= l; s += 1) { const x = a[0] + t[0] * s, z = a[1] + t[1] * s; let e = -3, y = groundH(x + t[1] * 3, z - t[0] * 3); while (e < 8 && groundH(x - t[1] * e, z + t[0] * e) - y < .7) e += .1; P.push([x - t[1] * e, z + t[0] * e, y + .8]); } P.push([...b, groundH(...b) + .8]); clore(P); }
/* sabot jaune sur la roue avant d'une voiture saisie ; repère de la voiture, d vers l'avant */
function sabot(A) { for (const e of [1, -1]) { A.dans(e * .97, 0, 1.36, 0, A => { bloc(A, 'peint', -.05, .05, .08, .5, -.17, .17, .04, JAUNE); A.boite('peint', -.2, .06, .03, .1, -.36, -.3, JAUNE); A.boite('peint', -.2, .06, .03, .1, .3, .36, JAUNE); A.boite('peint', .01, .05, .05, .11, -.36, .36, JAUNE); }); if (e > 0) break; } }
/* grand portique au-dessus des voies : u0, u1, d0, d1 ; enseigne sur la rue et face aux voitures qui arrivent */
function portique(S, met, obst) {
  const [u0, u1, d0, d1] = S.portique, H = 4.85, L = u1 - u0, P = d1 - d0; for (const u of [.8, L - .8]) for (const d of [.5, 9, P - .5]) obst(u0 + u, d0 + d, .24);
  met(u0, d0, A => {
    for (const u of [.8, L - .8]) for (const d of [.5, 9, P - .5]) { A.tour('peint', u, -.4, d, [[.17, 0], [.17, H + .4]], 16, BLANC); A.tour('peint', u, 0, d, [[.26, 0], [.26, .8], [.18, .86]], 16, h => h > .55 && h < .7 ? BLANC : MARINE); }
    const C = [[0, P], [L, P], [L, 0], [0, 0]]; A.quad('peint', [0, H, 0], [L, H, 0], [L, H, P], [0, H, P], BLANC); A.moulure('lum', C, [[0, H], [.02, H + .01], [.02, H + .07], [0, H + .08]], W1, true); A.moulure('peint', C, [[0, H + .08], [0, H + 1.18], [-.06, H + 1.22], [-.3, H + 1.22], [-.3, H + 1.0]], MARINE, true); A.quad('toit', [0, H + 1.02, P], [L, H + 1.02, P], [L, H + 1.02, 0], [0, H + 1.02, 0], GRIS);
    const w = 7.4, h = w * 124 / 1018, en = (x, d, a, k, z = Z.douane, l = w) => A.dans(x, 0, d, a, A => face(A, 'signe', -l / 2, l / 2, H + .18, H + .18 + h, k, z)); en(L / 2, P, 0, .012); for (const s of [1, -1]) { en(s > 0 ? L : 0, P / 2, -s * PI / 2, .012); }
    for (const d of [7, 15.6]) for (let u = 1.6; u < L - 1; u += 2.6) { A.boite('inox', u - .65, u + .65, H - .07, H + .004, d - .16, d + .16, GRIS); A.quad('spot', [u - .6, H - .073, d - .12], [u + .6, H - .073, d - .12], [u + .6, H - .073, d + .12], [u - .6, H - .073, d + .12], W1); }
  });
}
/* terrasse bâtie : couronnement de béton entre la dalle et le mur de pierre, puis grillage */
function socle(S) {
  const { A, V, J, socle: { hors, dans } } = S, T = J.tri, y = (x, z) => { let b = 1e9, h = 0; T.forEach((p, i) => { const e = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (e < b) { b = e; h = J.y[i]; } }); return h; };
  const couper = L => L.slice(1).flatMap((b, i) => { const a = L[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.2)); return Array.from({ length: n + (i === L.length - 2 ? 1 : 0) }, (_, k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }), n = L => couper(L).length;
  for (let i = 1; i < hors.length; i++) {
    const N = 10, m = (L, k) => [L[i - 1][0] + (L[i][0] - L[i - 1][0]) * k / N, L[i - 1][1] + (L[i][1] - L[i - 1][1]) * k / N], du = hors[i][0] - hors[i - 1][0], dd = hors[i][1] - hors[i - 1][1], l = Math.hypot(du, dd), nu = [dd / l, -du / l];      // vers l'extérieur
    const Q = Array.from({ length: N + 1 }, (_, k) => { const h = m(hors, k), d = m(dans, k), [x, z] = V(...h), [X, Z_] = V(...d), t = y(X, Z_) + .035, b = Math.min(...[.3, 1, 1.8].map(e => groundH(...V(h[0] + nu[0] * e, h[1] + nu[1] * e)))) - .8; return { h: [x, z], d: [X, Z_], o: V(h[0] + nu[0] * .07, h[1] + nu[1] * .07), t, b: Math.min(b, t - .3) }; });
    for (let k = 1; k <= N; k++) { const a = Q[k - 1], b = Q[k], p = (q, h) => [q[0], h, q[1]]; A.quad('sol2', p(a.d, a.t), p(b.d, b.t), p(b.o, b.t), p(a.o, a.t), BETON); A.quad('sol2', p(a.o, a.t), p(b.o, b.t), p(b.o, b.t - .22), p(a.o, a.t - .22), BETON); A.quad('mur2', p(b.h, b.b), p(a.h, a.b), p(a.h, a.t - .1), p(b.h, b.t - .1), PIERRE); }
  }
  grillage(A, S.rampe.map(q => V(...q)), (x, z) => y(x, z) + .035);
  clore([[909.9, -1568.9], [910.35, -1569.7], [911.3, -1570.0], [912.3, -1570.35], [914.1, -1571.1]].map(([x, z]) => [x, z, groundH(x, z) + .8]));      // pied du garde-corps de la route basse
  clore([[-.6, 7.5], [.25, .1], [12.15, .1], [12.95, 7.5]].map(q => { const [x, z] = V(...q); return [x, z, y(x, z) + .8]; }));      // le relevé du sol plonge juste avant la clôture : on s'arrête sur le plat
}
/* ---------- assemblage ---------- */
export default async function douane({ ajoute, poteaux, pat }) {
  const L = (await Promise.all(SITES.map(S => fetch(D + S.nom + '.json').then(r => r.ok ? r.json() : null).catch(() => null)))).map((J, i) => J && { ...SITES[i], J, etat: SITES[i] }).filter(Boolean); if (!L.length) return [];
  for (const S of L) { S.A = new Atelier(); pose(S, poteaux); }
  const M = matieres(pat, L), sans = new Set(['glace', 'signe', 'spot', 'lum', 'dedans', 'maille']);
  for (const S of L) { const sol = dessinSol(S); sol.wrapS = sol.wrapT = THREE.ClampToEdgeWrapping; ajoute(dalle(S.J, S.loc, ...S.sol), M.sol(sol), { ombre: false }); for (const n in S.A.m) ajoute(S.A.geometrie(n), M[n], { far: n === 'dedans' || n === 'glace' ? 320 : undefined, ombre: !sans.has(n) }); }
  return L.flatMap(({ V, guerites }) => guerites.map(G => { const [x, z] = V(G[0] + LU / 2, G[1] + 1.4); return { x, y: groundH(x, z), z }; }));
}
/* un poste : guérite, mur, barrière, panneaux, mâts, trottoir abaissé */
function pose(S, poteaux) {
  const { A, V, J, ANG, loc } = S, GG = S.guerites ??= [G], F0 = S.fourgon0 || FOURGON, obst = (u, d, r) => { const [x, z] = V(u, d); poteaux.push([x, z, groundH(x, z), r]); }, met = (u, d, f, a = 0) => { const [x, z] = V(u, d); A.dans(x, groundH(x, z), z, ANG + a, f); };
  S.ys = GG.map(G => {
    const y0 = Math.max(...[[0, 0], [LU, 0], [0, -LD], [LU, -LD]].map(([a, b]) => groundH(...V(G[0] + a, G[1] + b)))); { const [x, z] = V(...G); A.dans(x, y0, z, ANG, guerite); }
    for (let u = 0; u <= LU; u += .42) obst(G[0] + u, G[1] - .1, .26); for (let d = .3; d < LD; d += .42) for (const u of [.1, LU - .1]) obst(G[0] + u, G[1] - d, .26); for (const u of [-.18, LU + .18]) obst(G[0] + u, G[1] + 2.25, .16); return y0;
  }); Object.assign(S.etat, { pret: true, ys: S.ys.map(y => y + .145) });
  if (S.portique) portique(S, met, obst); if (S.socle) socle(S, obst); for (const [u, d, a, y, w] of S.enseignes || []) met(u, d, A => { const h = w * 124 / 1018; A.boite('peint', -w / 2 - .06, w / 2 + .06, y - .06, y + h + .06, 0, .09, MARINE); face(A, 'signe', -w / 2, w / 2, y, y + h, .1, Z.douane); }, a);
  for (const [x, z, h, n, k] of S.pancartes || []) { const y = groundH(x, z); A.dans(x, y, z, -h, frontiere(n, k)); for (const e of [-.42 * k, .42 * k]) poteaux.push([x + e * Math.cos(h), z - e * Math.sin(h), y, .14]); }
  if (S.mur) { mur(A, S); for (let u = -.7; u <= 11.7; u += .5) obst(u, -.85, .3); }
  for (const [u, d, a] of S.barrieres || [S.barriere]) { met(u, d, barriere, a); obst(u, d, .3); } for (const [u, d, a] of S.haltes || [S.halte]) { met(u, d, halte, a); obst(u, d, .14); }
  for (const [u, d, a, z, k = 1] of S.panneaux) { met(u, d, frontiere(z, k), a); for (const e of [-.42 * k, .42 * k]) obst(u + e * Math.cos(a), d + e * Math.sin(a), .14); }
  for (const g of S.grilles || []) grillage(A, g, sol, !!S.socle); for (const p of S.pied || []) pied(p); for (const [x, z, h] of S.ecriteaux || []) A.dans(x, groundH(x, z), z, -h, A => { A.boite('peint', -.72, .72, 1.2, 1.7, .03, .045, GRIS); face(A, 'signe', -.7, .7, 1.215, 1.685, .05, Z.fourriere); });
  for (const [x, z, h] of S.saisies || []) A.dans(x, groundH(x + Math.sin(h) * 1.3, z + Math.cos(h) * 1.3), z, -h, sabot);
  S.mats.forEach(([u, d], k) => { met(u, d, A => mat(A, k), .2); obst(u, d, .25); }); for (const [u, d] of S.cones) { met(u, d, cone, u); obst(u, d, .16); }
  for (const a of [...S.agents0 || POLICIERS, ...S.renforts || []]) if (!a.dedans) obst(a.u, a.d, .3); for (const f of [F0, ...S.fourgons || [], ...S.controle || []]) { const l = Math.hypot(f.du, f.dd); for (let e = -1.8; e <= 1.81; e += .6) obst(f.u + e * f.du / l, f.d + e * f.dd / l, .95); } 
  // trottoir abaissé pour la sortie du fourgon
  const E = J.contour.map(([x, z]) => [x, z, S.bord(x, z, ...loc(x, z))]).filter(q => q[2] !== null).sort((a, b) => a[2] - b[2]); if (E.length > 3) for (const b of S.bateaux || [S.bateau]) bateau(A, lisiere(E), ...b);
}
function matieres(pat, L) {
  // lumière blanche de l'auvent, la nuit
  const sous = '(' + L.flatMap(({ V, ys, guerites }) => guerites.map((G, i) => { const y0 = ys[i], [x, z] = V(G[0] + LU / 2, G[1] - .5); return `exp(-pow(length((vW.xz-vec2(${x.toFixed(2)},${(z + .6).toFixed(2)}))/4.6),2.)*1.1)*smoothstep(${(y0 + 3.4).toFixed(2)},${(y0 + .2).toFixed(2)},vW.y)`; })).join('+') + ')', nuit = k => `if(uNight>.01)totalEmissiveRadiance+=diffuseColor.rgb*vec3(.9,.95,1.)*uNight*${k}*${sous};`, carte = atlas();
  const moellon = ({ cs, sn }, cle) => pat({ vertexColors: true, roughness: .95 }, { color: `vec2 mq=vec2(dot(vW.xz,vec2(${(cs - sn).toFixed(3)},${(sn + cs).toFixed(3)})),vW.y);mq.y/=.34;float ml=floor(mq.y);mq.x=mq.x/(.62+.2*h21(vec2(ml,3.)))+h21(vec2(ml,9.))*7.;vec2 mc=vec2(floor(mq.x),ml),mf=abs(fract(mq)-.5);float mj=max(smoothstep(.455,.49,mf.x),smoothstep(.43,.485,mf.y));mj*=min(1.,.25/max(fwidth(mq.x),fwidth(mq.y)));diffuseColor.rgb*=(.78+.36*h21(mc))*(.86+.28*vn(vW.xz*9.+vW.y*11.))*(1.-.42*mj);`, normal: 'normal=bosse(normal,.014*(1.-mj)+.006*vn(vW.xz*13.+vW.y*17.));', emis: nuit('.3') }, cle);
  return {
    peint: pat({ vertexColors: true, roughness: .42, metalness: .05 }, { emis: nuit('.34') }, 'douP'), inox: std({ vertexColors: true, roughness: .3, metalness: .8 }), toit: std({ vertexColors: true, roughness: .95 }), sol2: pat({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }, { color: 'diffuseColor.rgb*=.8+.26*vn(vW.xz*3.1+vW.y*2.)+.1*vn(vW.xz*41.+vW.y*37.);', emis: nuit('.34') }, 'douB'),
    /* moellons : assises de 34 cm, joints creux */
    mur: moellon(SITES[0], 'douM'), mur2: moellon(SITES[3], 'douM2'),
    lum: pat({ vertexColors: true, roughness: .4 }, { emis: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.55,.75,1.)*(.3+uNight*2.);' }, 'douL'), signe: pat({ map: carte, roughness: .4 }, { emis: 'totalEmissiveRadiance+=diffuseColor.rgb*(.06+uNight*.8);' }, 'douS'), spot: pat({ color: 0xf4f8ff, roughness: .4, side: THREE.DoubleSide }, { emis: 'totalEmissiveRadiance+=vec3(.95,.97,1.)*(.4+uNight*2.2);' }, 'douK'), dedans: pat({ vertexColors: true, roughness: .75, side: THREE.DoubleSide }, { emis: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.96,.88)*(.22+uNight*.5);' }, 'douI'), glace: std({ color: 0xbcd6da, roughness: .05, metalness: .1, transparent: true, opacity: .2, side: THREE.DoubleSide, depthWrite: false }),
    drap: pat({ map: drapeaux(), roughness: .85, side: THREE.DoubleSide }, { vbody: 'float da=uv.x,dt_=uTime*4.6+wq.x*.7;transformed+=normal*(sin(da*8.5-dt_)*.13+sin(da*15.-dt_*1.7+uv.y*5.)*.035)*da;transformed.y-=.16*da*da;', vhead: 'uniform float uTime;', emis: 'totalEmissiveRadiance+=diffuseColor.rgb*(.08+uNight*.12);' }, 'douD'),
    maille: pat({ color: 0x33443c, roughness: .5, metalness: .4, side: THREE.DoubleSide, transparent: true, depthWrite: false }, { vhead: 'varying vec2 vF;', vbody: 'vF=uv;', head: 'varying vec2 vF;float fil(float x,float w){float d=fwidth(x),f=.5-abs(fract(x)-.5);return mix(1.-smoothstep(w*.5-d*.5,w*.5+d*.5,f),w,smoothstep(.35,.9,d));}', color: 'diffuseColor.a=max(fil((vF.x+vF.y)*9.,.09),fil((vF.x-vF.y)*9.,.09));', emis: nuit('.3') }, 'douF'),
    sol: map => pat({ map, roughness: .92 }, { color: 'float sg=vn(vW.xz*58.)*.6+vn(vW.xz*23.)*.4,sl=length(cameraPosition-vW);diffuseColor.rgb*=1.+(sg-.5)*.42*smoothstep(38.,6.,sl);', normal: 'normal=bosse(normal,.004*sg*smoothstep(20.,4.,sl));', emis: nuit('.42') }, 'douG')
  };
}
/* ---------- policiers et fourgon : chargés à l'approche, animés de près ---------- */
for (const S of SITES) Object.assign(S, { pret: false, ys: [0], C0: S.V(...S.centre || [5.5, 3.5]), agents: [], vie: null, gyros: [], lots: [], essai: 0 }); let scene_, t = 0; export const groupe = (i = 0) => SITES[i].vie;
export function installe(scene) { scene_ = scene; }
const EP = .502, COU = [.2, 2.96, .02];      // le modèle fait 3,67 unités, casquette comprise ; pied du cou
async function charge(S, ombres, R, cam) {
  const { V, cap, agents } = S;
  const g = new THREE.Group(), [{ scene }, F] = await Promise.all([new GLTFLoader().loadAsync('./modeles/policier.glb'), construit()]); g.name = 'douane'; scene.updateMatrixWorld(true); const L = []; scene.traverse(o => { if (o.isMesh) L.push(o); });
  const mat = {}, geo = L.map(o => { const n = /head/.test(o.material.name) ? 'tete' : /gun/.test(o.material.name) ? 'arme' : 'corps', q = o.geometry.clone().applyMatrix4(o.matrixWorld), k = EP; if (n === 'tete') q.translate(-COU[0], -COU[1], -COU[2]); q.scale(k, k, k); o.material.map.anisotropy = 4;
    mat[n] = patch(std({ map: o.material.map, roughness: n === 'tete' ? .7 : .85, side: THREE.DoubleSide }), { vhead: 'uniform float uTime;', vbody: n === 'corps' ? 'transformed+=normal*.007*smoothstep(.95,1.25,position.y)*smoothstep(1.52,1.35,position.y)*sin(uTime*1.7+instanceMatrix[3].x*3.);' : '', emis: 'totalEmissiveRadiance+=diffuseColor.rgb*uNight*.16;' }, 'agent' + n); return { n, q }; });
  // une instance par policier : trois dessins pour toute l'équipe ; o et tete ne servent qu'à calculer les positions
  const T = [...S.agents0 || POLICIERS, ...S.renforts || []]; S.lots = geo.map(({ n, q }) => { const m = new THREE.InstancedMesh(q, mat[n], T.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.tete = n === 'tete'; g.add(m); return m; });
  T.forEach((a, i) => { const o = new THREE.Group(), tete = new THREE.Group(), [x, z] = V(a.u, a.d); tete.position.set(COU[0] * EP, COU[1] * EP, COU[2] * EP); o.add(tete); const h = cap(a.du, a.dd); o.position.set(x, a.dedans ? S.ys[a.g || 0] : groundH(x, z) + .015, z); o.rotation.y = h; o.scale.setScalar([1, .97, 1.02, .98, 1.03, .95, 1.01][i % 7]); agents.push({ o, tete, h, y: 0, x: 0, ph: i * 1.9, r: 0 }); }); range(S); for (const m of S.lots) { m.computeBoundingSphere(); m.boundingSphere.radius += 2; m.frustumCulled = true; }
  const gare = (F, p) => { const [x, z] = V(p.u, p.d), h = cap(p.du, p.dd), s = Math.sin(h), c = Math.cos(h), y = (f, l) => groundH(x + s * f + c * l, z + c * f - s * l), a = y(1.46, .8), b = y(1.46, -.8), e = y(-1.46, .8), f = y(-1.46, -.8); F.me.position.set(x, (a + b + e + f) / 4 + .015, z); F.me.rotation.set(-Math.atan2(a + b - e - f, 5.84), h, Math.atan2(a + e - b - f, 3.2), 'YXZ'); F.me.visible = true; F.R.forEach(({ p }, i) => { if (!(i & 2)) p.rotation.y = .22; }); g.add(F.me); return F; };
  S.gyros = [gare(F, S.fourgon0 || FOURGON)]; for (const p of S.fourgons || []) S.gyros.push(gare(await construit(), p));
  scene_.add(g); await R.compileAsync?.(g, cam, scene_).catch(() => { }); ombres.push(g); S.vie = g;
}
/* recopie les positions calculées dans les instances */
function range(S) { S.agents.forEach(({ o, tete }, i) => { o.updateMatrixWorld(true); for (const m of S.lots) m.setMatrixAt(i, (m.userData.tete ? tete : o).matrixWorld); }); for (const m of S.lots) m.instanceMatrix.needsUpdate = true; }
/* voitures saisies ou contrôlées, dessinées avec le trafic : n modèles */
export const saisies = n => SITES.flatMap(S => [...S.saisies || [], ...(S.controle || []).map(c => [...S.V(c.u, c.d), S.cap(c.du, c.dd), c])]).map(([x, z, h, q], i) => { const s = Math.sin(h) * 1.35, c = Math.cos(h) * 1.35, a = groundH(x + s, z + c), b = groundH(x - s, z - c); return { x, z, y: (a + b) / 2, h, p: -Math.atan2(a - b, 2.7), m: q ? q.m % n : (i * 3 + (i / n | 0)) % n, r: i, f: 0, loin: q ? 1 : 2.4, sig: q ? 0 : 3 /* 3 : feux éteints */, br: q ? 0 : (i % 3 - 1) * .3, couleur: new THREE.Color(q ? q.c : ['#e8e9ea', '#15171a', '#7a1519', '#6d7276', '#1e2d4a', '#c4bba6', '#a8adb1', '#2b3a33'][i * 5 % 8]) }; });
/* cible : { x, y, z } du joueur (voiture ou piéton), sinon null */
export function anime(dt, o) { t += dt; if (scene_) for (const S of SITES) if (S.pret) vivre(S, dt, o); }
function vivre(S, dt, { cam, R, cible, ombres }) {
  const { C0, vie, gyros, agents } = S, d = Math.hypot(cam.position.x - C0[0], cam.position.z - C0[1]); if (!vie) { if (d < 260 && S.essai <= 0) { S.essai = 20; charge(S, ombres, R, cam).then(() => S.essai = 0, e => console.warn('Policiers de la douane indisponibles :', e.message)); } else if (S.essai > 0 && d < 260) S.essai -= dt; return; }
  vie.visible = d < 170; if (!vie.visible) return; const nuit = U.night.value;
  // fourgon garé : gyrophares au ralenti, un côté puis l'autre
  gyros.forEach((gyro, n) => { const f = (t * .8 + n * .37) % 1, e = x => { const u = (x % 1 + 1) % 1; return u < .06 || u > .11 && u < .17 ? 1 : 0; }, g = e(f), D_ = e(f + .5), { M, H } = gyro; M.get('bleuG').emissiveIntensity = .05 + g * 11; M.get('bleuD').emissiveIntensity = .05 + D_ * 11; M.get('balise').emissiveIntensity = .1; H.forEach((s, i) => { const k = i === 4 ? 0 : s.userData.c > 0 ? g : D_; s.visible = k > .02; s.material.opacity = k * (.45 + .45 * nuit); s.scale.setScalar((i < 2 ? 1.3 : .7) * (1 + nuit)); }); M.get('feu').emissiveIntensity = .08 + nuit * .3; M.get('reflet').emissiveIntensity = .12 + nuit * .5; });
  if (d > 70) return; for (const a of agents) {      // le regard suit le joueur quand il est devant et proche, sinon il balaie la rue
    const p = a.o.position; let y = Math.sin(t * .37 + a.ph) * .45 + Math.sin(t * .13 + a.ph * 2) * .3, x = 0; if (cible) { const dx = cible.x - p.x, dz = cible.z - p.z, l = Math.hypot(dx, dz), q = Math.atan2(dx, dz) - a.h, w = Math.atan2(Math.sin(q), Math.cos(q)); if (l < 26 && Math.abs(w) < 1.9 && Math.abs(cible.y - p.y) < 5) { y = Math.max(-1.05, Math.min(1.05, w)); x = Math.max(-.25, Math.min(.35, Math.atan2(p.y + .55 - cible.y, l))); } }
    const k = 1 - Math.exp(-dt * 3.5); a.y += (y - a.y) * k; a.x += (x - a.x) * k; a.r += ((Math.abs(a.y) > .7 ? (a.y - Math.sign(a.y) * .7) * .5 : 0) - a.r) * k * .5; a.tete.rotation.set(a.x, a.y - a.r, 0, 'YXZ'); a.o.rotation.set(0, a.h + a.r, Math.sin(t * .6 + a.ph) * .006);
  } range(S);
}
