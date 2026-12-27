/* Panneaux « Principauté de Monaco » à chaque route qui entre dans Monaco, face aux voitures qui viennent de France.
   Les entrées sont les croisements entre les routes du jeu et la limite des communes françaises (IGN BD TOPO) ; chaque place a été choisie
   hors chaussée, loin des murs et des arbres, et visible de 10 à 45 m avant. [x, z, orientation de la face, taille, rue] */
import { groundH } from './world.js';
import { lin, Atelier } from './atelier.js';
import { atlas, Z } from './douane.js';
export const ENTREES = [
  [-1156.23, 831.83, -1.253, 1.3, 'Boulevard du Jardin Exotique'],
  [971.64, -1391.94, 2.252, 1.45, 'Boulevard du Larvotto'],
  [904.95, -1551.13, -2.58, 1.45, 'Avenue de France'],
  [-1000.77, 1145.51, .601, .8, 'Boulevard Charles III, venant de Cap-d’Ail'],
  [-89.32, -354.06, 2.654, 1.45, 'au-dessus de la douane'],
  [-66.27, -413.55, -2.224, 1.3, 'Avenue Camille Blanc, vers la douane'],
  [993.44, -1341.51, 2.315, 1.45, 'Avenue Princesse Grace'],
  [-516.87, -47.66, -2.408, 1.45, 'près de l’avenue d’Alsace'],
  [-888.42, 1247.71, -1.814, 1.45, 'Rue du Gabian'],
  [819.46, -1446, -1.327, 1.45, 'Avenue Saint-Romain'],
  [-834.25, 233.7, -2.26, 1.45, 'Rue Honoré Labande'],
  [-1195.39, 1071.02, -.666, 1.45, 'au-dessus de Fontvieille'],
  [-495.58, -108.57, -2.043, 1.45, 'Rue Bel Respiro'],
  [206.55, -885.49, .013, 1.45, 'Boulevard du Général Leclerc'],
  [-757.4, 211.53, -2.691, 1.45, 'Rue Malbousquet'],
  [-731.1, 1334.96, -1.387, 1.3, 'port de Cap-d’Ail'],
  [-1236.31, 1010.96, -.439, 1.45, 'Route de l’Hôpital'],
  [-403.07, -217.01, 2.986, .8, 'Place de la Source'],
  [-641.57, 39.86, -2.363, .8, 'Chemin de la Turbie'],
  [-817.18, 213.27, -2.276, 1.45, 'Rue Pierre Curie'],
  [193.68, -974.62, -1.932, 1.45, 'Rue Orchidées Prolongée'],
  [-1200.34, 862.45, -.869, .8, 'près du Jardin Exotique'],
  [-980.24, 583.03, .43, 1.45, 'Avenue Hector Otto'],
  [556.07, -1312.81, 2.349, 1.45, 'Boulevard du Ténao, est'],
  [-170.74, -372.32, .93, 1.45, 'Avenue Sainte-Cécile'],
  [329.62, -1205.83, 2.988, 1.45, 'Boulevard du Ténao, ouest'],
];
const W1 = [1, 1, 1], GRIS = lin('#8d9498'), BLANC = [460 / 1024, 1 - 330 / 1024];      // point blanc de l'image, pour les pièces unies
function panneau(A, k) {
  const l = .62 * k, b = 1.75, h = b + 1.62 * k; for (const u of [-l * .7, l * .7]) A.tour('gris', u, -.3, -.05, [[.032, 0], [.032, h + .22], [0, h + .24]], 8, GRIS);
  A.boite('gris', -l - .012, l + .012, b - .012, h + .012, -.02, .014, GRIS); A.quad('face', [-l, b, .017], [l, b, .017], [l, h, .017], [-l, h, .017], W1, Z.monaco);
}
export default function frontiere({ ajoute, poteaux, pat }) {
  const m = pat({ map: atlas(), vertexColors: true, roughness: .45 }, { emis: 'totalEmissiveRadiance+=diffuseColor.rgb*step(.9,vColor.r)*(.06+uNight*.7);' }, 'frontiere');
  for (const [x, z, h, k] of ENTREES) { const A = new Atelier(), y = groundH(x, z), a = -h; A.dans(x, y, z, a, A => panneau(A, k)); const G = A.m.gris; for (let i = 0; i < G.u.length; i += 2) [G.u[i], G.u[i + 1]] = BLANC; for (const c of 'pncu') for (const v of A.m.face[c]) G[c].push(v);
    ajoute(A.geometrie('gris'), m, { far: 700 }); for (const e of [-1, 1]) poteaux.push([x + Math.cos(a) * .43 * k * e, z + Math.sin(a) * .43 * k * e, y, .1]); }
}
