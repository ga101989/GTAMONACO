/* Voiture conduite : BMW X1 xDrive 18d (2020), modèle de Ddiaz Design, CC BY-NC-SA 4.0.
   Le modèle est ramené à la longueur réelle (4,447 m), regroupé par matière, et ses quatre roues sont séparées
   pour rouler, braquer et suivre la chaussée indépendamment de la caisse. Avant = +z, sol = 0, origine entre les essieux. */
import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { tableau } from './bord_bmw.js'; import { equipe } from './retros.js'; import { plaque, majPlaque } from './plaque.js';
export const S = { phare: 2400, route: 5200 };
const LONG = 4.447, AV = 1.33, AR = -1.33, VOIE = .777, RAYON = .34;
/* volant : centre et axe de la couronne (vers le conducteur), mesurés sur le modèle ; il tourne huit fois plus que les roues */
const VC = new THREE.Vector3(.353, .984, .359), VA = new THREE.Vector3(0, .453, -.8915).normalize(), DEMULT = 8;
const duVolant = (x, y, z) => { const a = x - VC.x, b = y - VC.y, c = z - VC.z, h = a * VA.x + b * VA.y + c * VA.z; return h > -.09 && h < .15 && a * a + b * b + c * c - h * h < .044; };
const TOURNE = /^(Koleso|tormoz|Tire)/, ETRIER = /^Box146/, MOYEU = /^Emblems/, VERRE = /glass|Panorama/i, FEU_AR = /^(red_glass|Back_lights_emisive|emiss_red_2|Back_lights_texture)$/, OMBRE = /^(CarPaint|black_Shine|Tire_texture|rim_black|Potolok)$/;
/* organes lumineux séparés à gauche (1) et à droite (0) : [nom du maillage, condition sur la hauteur, matière] */
const COTES = [[/^Front_lights_emmisive/, () => true, 'jour'], [/^Back_lights_glass_2/, () => true, 'clig'], [/^Front_bottom_lights_mat/, y => y > 1, 'retro']];
/* Faisceau de croisement européen : coupure horizontale à gauche, remontée de 15° à droite, plus intense près de la coupure.
   L'image est projetée par un seul projecteur dont l'axe est horizontal ; tout ce qui est au-dessus de la coupure reste noir. */
const ANGLE = .62;
function faisceau(route) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), I = g.createImageData(N, N), t = Math.tan(ANGLE);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = ((i + .5) / N * 2 - 1) * t, y = (1 - (j + .5) / N * 2) * t, coupe = -.012 + Math.min(.03, Math.max(0, x) * .268), d = coupe - y, bord = Math.min(1, Math.max(0, d / .012));
    const lobe = u => Math.exp(-(((x - u) / .3) ** 2)), v = bord * (.1 + .9 * Math.exp(-Math.max(0, d) / .07)) * (.62 * lobe(-.09) + .62 * lobe(.13)), w = route ? .95 * Math.exp(-((x / .2) ** 2) - ((y - .012) / .075) ** 2) + .3 * Math.exp(-((x / .42) ** 2) - (y / .19) ** 2) + .45 * v : v, k = 255 * Math.min(1, w) ** (1 / 2.2), o = (j * N + i) * 4; I.data[o] = k; I.data[o + 1] = k; I.data[o + 2] = k; I.data[o + 3] = 255;
  }
  g.putImageData(I, 0, 0); const T = new THREE.CanvasTexture(c); T.colorSpace = THREE.SRGBColorSpace; T.generateMipmaps = false; T.minFilter = THREE.LinearFilter; return T;
}
/* un seul projecteur pour toutes les voitures : il reste dans la scène même éteint, donc le nombre de lumières ne change jamais */
export const phare = new THREE.SpotLight(0xfff3e0, 0, 75, ANGLE, .25, 1); const CROISE = phare.map = faisceau(), ROUTE = faisceau(true);
/* on : 0 éteint, 1 ou vrai croisement, 2 route (faisceau haut et droit, trois fois plus long) */
export function placerPhare(me, on, y, z) { const r = on === 2; phare.intensity = r ? S.route : on ? S.phare : 0; phare.map = r ? ROUTE : CROISE; phare.distance = r ? 230 : 75; me.updateMatrixWorld(true); me.localToWorld(phare.position.set(0, y, z)); me.localToWorld(phare.target.position.set(0, y, 12)); phare.updateMatrixWorld(); phare.target.updateMatrixWorld(); }
/* garde les triangles d'une géométrie dont le centre vérifie f */
function trie(g, f) {
  const p = g.attributes.position, I = g.index.array, o = []; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]], m = k => (p.getComponent(a, k) + p.getComponent(b, k) + p.getComponent(c, k)) / 3; if (f(m(0), m(1), m(2))) o.push(a, b, c); }
  if (!o.length) return null; const vu = new Map(), idx = o.map(v => { if (!vu.has(v)) vu.set(v, vu.size); return vu.get(v); }), r = new THREE.BufferGeometry();
  for (const [n, at] of Object.entries(g.attributes)) { const s = at.itemSize, A = new Float32Array(vu.size * s); for (const [v, k] of vu) for (let q = 0; q < s; q++) A[k * s + q] = at.getComponent(v, q); r.setAttribute(n, new THREE.BufferAttribute(A, s)); } r.setIndex(idx); return r;
}
function matiere(m) {
  const n = m.name, c = { name: n, color: m.color, map: m.map, roughness: Math.max(.06, m.roughness), metalness: m.map ? 0 : m.metalness, side: THREE.DoubleSide };
  if (n === 'CarPaint') return new THREE.MeshPhysicalMaterial({ ...c, roughness: .38, metalness: .08, clearcoat: 1, clearcoatRoughness: .04 });
  if (VERRE.test(n)) return new THREE.MeshStandardMaterial({ ...c, color: n === 'red_glass' ? 0x9c0a0a : 0x050708, roughness: .04, metalness: 0, transparent: true, opacity: /Lights/.test(n) ? .16 : n === 'red_glass' ? .55 : .5, depthWrite: false });
  if (m.transparent) Object.assign(c, { transparent: true, opacity: n === 'badges' ? 1 : Math.max(.5, m.opacity), depthWrite: false });
  if (n === 'Tire_texture') c.roughness = .9; else if (m.map && !/lights|Emblema/.test(n)) c.roughness = .75;
  return new THREE.MeshStandardMaterial(c);
}
export async function charge() {
  const { scene } = await new GLTFLoader().loadAsync('./modeles/bmw_x1.glb'); scene.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(scene, true), k = LONG / (b.max.z - b.min.z), T = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2 - .0368 / k));
  const mats = new Map(), lots = new Map(), ajoute = (ou, m, g) => { if (!g) return; const K = ou + '|' + m.name; (lots.get(K) || lots.set(K, []).get(K)).push(g); };
  scene.traverse(o => {
    if (!o.isMesh) return; const m = o.material; if (!mats.has(m.name)) mats.set(m.name, matiere(m));
    const g = o.geometry.clone(); for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal' && !(n === 'uv' && m.map)) g.deleteAttribute(n); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(T, o.matrixWorld));
    const cote = COTES.find(([e]) => e.test(o.name)); if (cote) {
      for (const s of [0, 1]) { const N = cote[2] + s; if (!mats.has(N)) mats.set(N, new THREE.MeshStandardMaterial({ name: N, color: cote[2] === 'retro' ? 0xc8c8c8 : 0x8d9194, roughness: .15, metalness: cote[2] === 'retro' ? .8 : 0, side: THREE.DoubleSide, transparent: cote[2] !== 'retro', opacity: .3, depthWrite: cote[2] === 'retro' })); ajoute('caisse', { name: N }, trie(g, (x, y) => (x > 0) === !!s && cote[1](y))); }
      return ajoute('caisse', m, trie(g, (x, y) => !cote[1](y)));
    }
    const n = o.name, tourne = TOURNE.test(n), et = ETRIER.test(n), moy = MOYEU.test(n); if (/^steering/i.test(n)) { const h = trie(g, duVolant); h?.translate(-VC.x, -VC.y, -VC.z); ajoute('volant', m, h); return ajoute('caisse', m, trie(g, (x, y, z) => !duVolant(x, y, z))); } if (!tourne && !et && !moy) return ajoute('caisse', m, g);
    const roue = (x, y, z) => !moy || Math.abs(x) > .6 && Math.hypot(y - RAYON, Math.abs(z) - AV) < .16; if (moy) { const h = trie(g, duVolant); h?.translate(-VC.x, -VC.y, -VC.z); ajoute('volant', m, h); ajoute('caisse', m, trie(g, (x, y, z) => !roue(x, y, z) && !duVolant(x, y, z))); }
    for (let i = 0; i < 4; i++) { const sx = i & 1 ? 1 : -1, sz = i & 2 ? -1 : 1, h = trie(g, (x, y, z) => x * sx > 0 && z * sz > 0 && roue(x, y, z)); if (h) { h.translate(-sx * VOIE, -RAYON, -(sz > 0 ? AV : AR)); ajoute((et ? 'e' : 'r') + i, m, h); } }
  });
  const me = new THREE.Group(), R = []; for (let i = 0; i < 4; i++) { const p = new THREE.Group(), r = new THREE.Group(); p.position.set((i & 1 ? 1 : -1) * VOIE, RAYON, i & 2 ? AR : AV); p.add(r); me.add(p); R.push({ p, r }); }
  const volant = new THREE.Group(); volant.position.copy(VC); me.add(volant);
  for (const [K, L] of lots) { const [ou, n] = K.split('|'), m = mats.get(n), g = L.length > 1 ? mergeGeometries(L) : L[0], o = new THREE.Mesh(g, m); o.name = K; o.castShadow = OMBRE.test(n); o.receiveShadow = !m.transparent; if (m.transparent) o.renderOrder = VERRE.test(n) ? 3 : 2; (ou === 'caisse' ? me : ou === 'volant' ? volant : ou[0] === 'r' ? R[+ou[1]].r : R[+ou[1]].p).add(o); }
  const lentille = mats.get('light'), jour = [0, 1].map(s => mats.get('jour' + s)), clig = [0, 1].map(s => [mats.get('clig' + s), mats.get('retro' + s)]), ar = [...mats].filter(([n]) => FEU_AR.test(n)).map(([, m]) => m); lentille.emissive.set(1, .97, .9); clig.flat().forEach(m => m.emissive.set(1, .13, 0)); ar.forEach(m => { if (m.map) { m.emissiveMap = m.map; m.emissive.set(1, .012, .008); } else m.emissive.set(1, .008, .004); });
  let tour = 0, tourA = 0; const v = new THREE.Vector3();
  /* sol(i) : altitude de la chaussée sous la roue i (0 avant droite, 1 avant gauche, 2 arrière droite, 3 arrière gauche) */
  const piece = n => me.children.find(o => o.name === 'caisse|' + n), bord = tableau(me, piece('Torpeda').geometry), M = piece('Mirrors'), pv = plaque(), pr = plaque(); pv.position.set(0, .5045, 2.1895); pr.position.set(0, .892, -2.1455); pr.rotation.set(-.2405, Math.PI, 0, 'YXZ'); me.add(pv, pr);
  const retros = equipe(me, [{ src: M, b: [-.12, .12, 1.3, 1.4, .3, .4], nz: .5, i: .05, f: 11 }, { src: M, b: [.8, 1.05, 1, 1.25, .4, .6], nz: .5, l: .16, i: .05, f: 25 }, { src: M, b: [-1.05, -.8, 1, 1.25, .4, .6], nz: .5, l: .16, i: .05, f: 25 }], [piece('CarPaint')]);
  const maj = (car, dt, frein, croisement, G, D, sol, bloque) => {
    tour = (tour + car.v * dt / RAYON) % (Math.PI * 2); if (!bloque) tourA = (tourA + car.v * dt / RAYON) % (Math.PI * 2); volant.quaternion.setFromAxisAngle(VA, -car.st * DEMULT); me.updateMatrixWorld(true);
    R.forEach(({ p, r }, i) => { r.rotation.x = i & 2 ? tourA : tour; if (!(i & 2)) p.rotation.y = -car.st; if (sol) { v.set(p.position.x, 0, p.position.z); me.localToWorld(v); p.position.y = RAYON + Math.max(-.09, Math.min(.07, sol[i] - v.y)); } });
    lentille.emissiveIntensity = croisement === 2 ? 24 : croisement ? 9 : 0; ar.forEach(m => m.emissiveIntensity = (m.map ? .15 : .04) + (croisement ? .45 : 0) + (frein ? 1.5 : 0));
    // G, D : null = clignotant coupé, sinon allumé / éteint. La signature de jour passe à l'orange du côté qui clignote.
    [D, G].forEach((c, s) => { const j = jour[s]; if (c) j.emissive.set(1, .13, 0); else j.emissive.set(1, .96, .9); j.emissiveIntensity = c ? 2.2 : c === null ? 3 : 0; j.opacity = c || c === null ? .95 : .3; for (const m of clig[s]) { m.emissiveIntensity = c ? 2 : 0; if (m.transparent) m.opacity = c ? .95 : .3; } });
    pr.material.emissiveIntensity = croisement ? .16 : 0; placerPhare(me, croisement, .72, 2.2);
  };
  const setColor = h => { const c = mats.get('CarPaint'); if (c) c.color.set(h); }; const setPlaque = o => { majPlaque(pv, o); majPlaque(pr, o); };
  return { nom: 'BMW X1', son: 'x1', retros, bord, me, volant, axe: VA, maj, mats, phare, setColor, setPlaque, cote: { AV, VOIE, L: 2.2, l: .91, m: 1.6 }, vues: { capot: [0, 1.24, 1.02], conducteur: [.37, 1.225, -.22], i: -.06, f: 72 }, eteindre: () => { phare.intensity = 0; } };
}
