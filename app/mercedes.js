/* Voiture conduite : Mercedes Classe E (W212), modèle de Peter_D, CC BY 4.0, préparé par pipeline/16_mercedes.py.
   Chaque nœud s'appelle « organe|matière ». Le tableau de bord est vivant : quatre aiguilles, afficheur central et carte GPS. */
import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { phare, placerPhare } from './voiture.js'; import { temoin } from './ecrans.js'; import { dessine } from './pannes.js';
import { plaque, majPlaque } from './plaque.js';
import { toile, lumineux, gps, panneau, POL } from './ecrans.js';
import { equipe } from './retros.js';
const AV = 1.4325, VOIE = .8018, RAYON = .3296, DEMULT = 8, RAD = Math.PI / 180;
const VC = new THREE.Vector3(.3586, .8247, .4381), VA = new THREE.Vector3(0, .3695, -.9292).normalize();
/* aiguilles : axe, angle au repos dans le modèle (degrés, sens trigonométrique vu du conducteur), graduation -> angle */
const AIG = {
  a_vit: { c: [.36127, .9495, .61143], a0: 206, f: v => 207 - .902 * Math.max(0, Math.min(265, v)) },
  a_reg: { c: [.21682, .92922, .6065], a0: 210, f: r => 210 - 30 * Math.max(0, Math.min(8, r / 1000)) },
  a_ess: { c: [.50065, .92922, .61058], a0: 210, f: q => 211 - 61 * q },
  a_tmp: { c: [.50065, .92922, .61058], a0: -29, f: t => -34 + .85 * (Math.max(40, Math.min(120, t)) - 40) }
};
const VERRE = { vitre: [0x07090a, .3, .03], verre_feu: [0xdfe6ea, .1, .03], verre_rouge: [0x8c0608, .42, .08], miroir: [0xdfe6ea, .1, .03] };
function matiere(m) {
  const n = m.name, c = { name: n, side: THREE.DoubleSide, map: m.map, normalMap: m.normalMap };
  if (n === 'body') return new THREE.MeshPhysicalMaterial({ name: n, side: THREE.DoubleSide, color: 0x9a9da0, roughness: .36, metalness: .45, clearcoat: 1, clearcoatRoughness: .03 });
  if (VERRE[n]) { const [k, o, r] = VERRE[n]; return new THREE.MeshStandardMaterial({ name: n, side: THREE.DoubleSide, color: k, roughness: r, metalness: 0, transparent: true, opacity: o, depthWrite: false }); }
  if (n === 'lampe') return new THREE.MeshStandardMaterial({ name: n, color: 0xc9ced2, roughness: .16, metalness: .35, transparent: true, opacity: .32, depthWrite: false, side: THREE.DoubleSide });
  if (/^(clig|jour|projo|feu|recul)/.test(n)) return new THREE.MeshStandardMaterial({ name: n, color: n === 'feu' || /^clig/.test(n) ? 0x4a0304 : 0xd4d9dc, roughness: .2, side: THREE.DoubleSide, emissive: n === 'feu' ? new THREE.Color(1, .012, .008) : /^clig/.test(n) ? new THREE.Color(1, .13, 0) : new THREE.Color(1, .96, .9), emissiveIntensity: 0 });
  const o = new THREE.MeshStandardMaterial({ ...c, roughness: { tires: .92, rubber: .85, leather: .6, salon: .85, bottom: .9, brakes: .5, inside_gauges: .5, cadrans: .7, aiguille: .5 }[n] ?? 1, metalness: { brakes: .6, chrome: .9, wheels: .75 }[n] ?? 0 });
  if (n === 'chrome' || n === 'wheels' || n === 'plastic' || n === 'inside_panel') { o.roughnessMap = m.roughnessMap; if (n === 'chrome') { o.roughnessMap = null; o.roughness = .12; } }
  if (n === 'cadrans') { o.emissiveMap = m.map; o.emissive.set(1, 1, 1); } if (n === 'aiguille') return new THREE.MeshBasicMaterial({ name: n, vertexColors: true, side: THREE.DoubleSide }); return o;
}
export async function charge() {
  const { scene } = await new GLTFLoader().loadAsync('./modeles/mercedes_w212.glb'), me = new THREE.Group(), R = [], mats = new Map(), O = { caisse: me };
  for (let i = 0; i < 4; i++) { const p = new THREE.Group(), r = new THREE.Group(); p.position.set((i & 1 ? 1 : -1) * VOIE, RAYON, i & 2 ? -AV : AV); p.add(r); me.add(p); R.push({ p, r }); O['r' + i] = r; O['e' + i] = p; }
  const volant = O.volant = new THREE.Group(); volant.position.copy(VC); volant.position.y += .03;      // colonne réglée un peu haut : la jante dégage les compteurs
  me.add(volant); for (const k in AIG) { O[k] = new THREE.Group(); O[k].position.fromArray(AIG[k].c); me.add(O[k]); }
  for (const o of [...scene.children]) {
    const [ou, n] = (o.userData.name || o.name).split('|'), m = mats.get(o.material.name) || mats.set(o.material.name, matiere(o.material)).get(o.material.name), a = new THREE.Mesh(o.geometry, m); a.name = ou + '|' + n;
    if (n === 'aiguille') { const p = o.geometry.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.set(Math.hypot(p.getX(i), p.getY(i)) < .0145 ? [.02, .02, .022] : [1, .09, .03], i * 3); o.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); }      // moyeu noir, aiguille rouge
    a.castShadow = /^(body|tires|bottom)$/.test(m.name); a.receiveShadow = !m.transparent; if (m.transparent) a.renderOrder = m.name === 'vitre' ? 4 : m.name === 'lampe' ? 2 : 3; (O[ou] || me).add(a);
  }
  // plaques : dans leur logement, à l'avant et à l'arrière
  const pv = plaque(), pr = plaque(); pv.position.set(0, .402, 2.2905); pr.position.set(0, .795, -2.4855); pr.rotation.set(-.07, Math.PI, 0, 'YXZ'); me.add(pv, pr);
  // écran GPS et afficheur central du compteur, posés un millimètre devant ceux du modèle
  const nav = gps(.1288, .0778, 640, 384), aff = toile(256, 256), eN = nav.me, eA = new THREE.Mesh(new THREE.CircleGeometry(.0415, 40), lumineux(aff.t, 'afficheur'));
  eN.rotation.y = eA.rotation.y = Math.PI; eN.position.set(.0121, .9549, .5917); eA.position.set(.36127, .9495, .6107); me.add(eN, eA);
  const M = n => mats.get(n), jour = [M('jourD'), M('jourG')], clig = [M('cligD'), M('cligG')], feu = M('feu'), projo = M('projo'), recul = M('recul'), cad = M('cadrans');
  let tour = 0, tourA = 0, reg = 800, tmp = 62, km = 0, cle = ''; const v = new THREE.Vector3();
  const maj = (car, dt, frein, croisement, G, D, sol, bloque) => {
    tour = (tour + car.v * dt / RAYON) % (Math.PI * 2); if (!bloque) tourA = (tourA + car.v * dt / RAYON) % (Math.PI * 2); volant.quaternion.setFromAxisAngle(VA, -car.st * DEMULT); me.updateMatrixWorld(true);
    R.forEach(({ p, r }, i) => { r.rotation.x = i & 2 ? tourA : tour; if (!(i & 2)) p.rotation.y = -car.st; if (sol) { v.set(p.position.x, 0, p.position.z); me.localToWorld(v); p.position.y = RAYON + Math.max(-.09, Math.min(.07, sol[i] - v.y)); } });
    projo.emissiveIntensity = croisement === 2 ? 24 : croisement ? 9 : 0; feu.emissiveIntensity = .03 + (croisement ? .5 : 0) + (frein ? 1.7 : 0); recul.emissiveIntensity = car.v < -.3 ? 1.6 : 0; cad.emissiveIntensity = croisement ? .55 : .1; pr.material.emissiveIntensity = croisement ? .16 : 0; eN.material.emissiveIntensity = eA.material.emissiveIntensity = croisement ? 1.1 : 2.3;
    [D, G].forEach((c, s) => { const j = jour[s]; if (c) j.emissive.set(1, .13, 0); else j.emissive.set(1, .96, .9); j.emissiveIntensity = c ? 2.4 : c === null ? 2.6 : 0; clig[s].emissiveIntensity = c ? 2.4 : 0; });
    placerPhare(me, croisement, .66, 2.15);
  };
  /* tableau de bord. dedans : vue conducteur, où l'afficheur et la carte sont redessinés */
  const tourne = (k, x) => { O[k].rotation.z = (AIG[k].a0 - AIG[k].f(x)) * RAD; };
  const bord = (car, boite, frein, dt, dedans, info) => {
    const k = Math.abs(car.v) * 3.6; km += Math.abs(car.v) * dt / 1000; reg += (boite.regime - reg) * Math.min(1, dt * 12); tmp += (88 - tmp) * Math.min(1, dt * .012); tourne('a_vit', k); tourne('a_reg', reg); tourne('a_ess', .72); tourne('a_tmp', tmp); nav.maj(car, dt, dedans, info.rue); if (!dedans) return;
    const r = frein ? 'P' : car.v < -.3 ? 'R' : k < .5 ? 'N' : 'D', on = car.ct % .7 < .37, G = on && (car.cl === -1 || car.cl === 2), D = on && (car.cl === 1 || car.cl === 2), n = [Math.round(k), r, boite.n, info.limite, G, D, info.feux, info.pannes.moteur, info.pannes.boite, km.toFixed(1)].join('|');
    if (n !== cle) {
      cle = n; const { g } = aff, t = (s, x, y, c, f) => { g.font = f + ' ' + POL; g.fillStyle = c; g.fillText(s, x, y); }; g.fillStyle = '#05070a'; g.fillRect(0, 0, 256, 256); g.textAlign = 'center'; g.textBaseline = 'middle';
      const trop = info.limite && Math.round(k) > info.limite; t(Math.round(k), 128, 104, trop ? '#ff5147' : '#fff', '700 84px'); t('km/h', 128, 154, '#aeb4b8', '600 18px'); [...'PRND'].forEach((c, i) => { const x = 74 + i * 32; if (c === r) { g.fillStyle = '#f2f1ee'; g.fillRect(x - 13, 170, 26, 28); } t(c, x, 185, c === r ? '#05070a' : '#8a9094', '700 22px'); }); if (r === 'D') t(boite.n + 1, 194, 186, '#ffb648', '700 22px'); t(km.toFixed(1) + ' km', 128, 222, '#aeb4b8', '600 17px');
      if (info.limite) panneau(g, info.limite, 128, 38, 24); if (info.feux) temoin(g, 62, 152, .4, info.feux); dessine(g, info.pannes, [196, 150], [222, 112], .8);
      const fl = (x, s) => { g.beginPath(); g.moveTo(x + s * 17, 62); g.lineTo(x, 48); g.lineTo(x, 56); g.lineTo(x - s * 13, 56); g.lineTo(x - s * 13, 68); g.lineTo(x, 68); g.lineTo(x, 76); g.fillStyle = '#35d06a'; g.fill(); }; if (G) fl(66, -1); if (D) fl(190, 1); aff.t.needsUpdate = true;
    }
  };
  const piece = n => me.children.find(o => o.name === 'caisse|' + n), retros = equipe(me, [{ src: piece('inside_panel'), b: [-.11, .15, 1.19, 1.28, .17, .28], i: .05, f: 13 }, { src: piece('chrome'), b: [.87, 1.07, .95, 1.08, .41, .5], l: .16, i: .05, f: 26 }, { src: piece('chrome'), b: [-1.07, -.87, .95, 1.08, .41, .5], l: .16, i: .05, f: 26 }], [piece('body')]);
  const setColor = h => { const c = mats.get('body'); if (c) c.color.set(h); }; const setPlaque = o => { majPlaque(pv, o); majPlaque(pr, o); };
  return { nom: 'Mercedes Classe E', son: 'v8', retros, me, volant, axe: VA, maj, bord, mats, phare, setColor, setPlaque, cote: { AV, VOIE, L: 2.43, l: .93, m: 1.8 }, vues: { capot: [0, 1.17, .95], conducteur: [.36, 1.112, -.27], i: -.1, f: 60 }, eteindre: () => { phare.intensity = 0; } };
}
