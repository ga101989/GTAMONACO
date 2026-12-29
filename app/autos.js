/* Voitures conduites : Abarth 500 (2014), Volkswagen Polo Plus (2021) et Porsche 911 GT3 Touring (992, 2022) de Ddiaz Design, CC BY-NC-SA 4.0 ; Cupra Born (2022) de BloxBloger, CC BY-NC 4.0,
   préparées par pipeline/21_autos.py. Chaque nœud s'appelle « organe|matière » ; avant = +z, gauche = +x, sol = 0, origine entre les essieux.
   Tableaux de bord vivants : compteur rond, manomètre de turbo et GPS posé pour l'Abarth ; combiné numérique et grand écran pour la Born ;
   deux cadrans et écran tactile pour la Polo ; compte-tours central à 10 000 tr/min pour la Porsche, dont les roues arrière sont plus grandes que les roues avant. */
import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { phare, placerPhare } from './voiture.js';
import { ecran } from './carte.js';
import { plaque, majPlaque } from './plaque.js';
import { toile, lumineux, gps, panneau, temoin, POL } from './ecrans.js';
import { dessine } from './pannes.js';
import { habitaclePolo } from './habitacle_polo.js';
import { equipe } from './retros.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), RAD = Math.PI / 180, DEMULT = 8, BLANC = new THREE.Color(1, .96, .9), AMBRE = new THREE.Color(1, .13, 0), ROUGE = new THREE.Color(1, .012, .008);
const std = o => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .8, metalness: 0, ...o });
/* couleur, rugosité, métal ; dans la fiche d'une voiture, en plus : éclaircissement de la texture, lueur des pictogrammes la nuit */
const MAT = {
  bande: [0x8e0508, .35, .1], chromes: [0xc9ced1, .14, .9], etrier: [0x9c0506, .4, .1], fond: [0x050606, .95, 0], bol: [0xd9dee1, .12, .85], miroir: [0xb9c0c4, .06, .9], metal: [0x8b9094, .35, .9],
  cuir_rouge: [0x8c0a0c, .55, 0], surpique_rouge: [0xb30d10, .7, 0], salon: [0x2c2e32, .78, 0], siege: [0x41454c, .9, 0], plastique: [0x111214, .7, 0], laque: [0x08090a, .16, .1], pneu: [0x0c0c0d, .92, 0], jante: [0x17181a, .3, .55], disque: [0x6d7175, .38, .85], cuivre: [0xa35f38, .3, .85], reflecteur: [0x5c0505, .3, 0],
  optique: [0xffffff, .25, .3], calandre: [0xffffff, .6, .1], garniture: [0xffffff, .5, .1], carbone: [0xffffff, .32, .2], jante_alu: [0xb4b8bc, .25, .85], logo: [0xc9ced1, .14, .9], logo_noir: [0x0b0c0d, .25, 0], logo_roue: [0xffffff, .4, 0], tapis: [0xffffff, .95, 0], porte: [0xffffff, .75, 0], porte_ar: [0xffffff, .75, 0]
};
const VERRE = { vitre: [0x07090a, .34, .03], toit: [0x050607, .86, .03], verre_feu: [0xdfe6ea, .1, .03], verre_rouge: [0x8c0608, .45, .08], verre_orange: [0xb04a05, .5, .08] };
function matiere(m, teinte, propre) {
  const n = m.name, p = propre[n] || propre[n.replace(/[GD]$/, '')], c = p || MAT[n];
  if (n === 'body') return new THREE.MeshPhysicalMaterial({ name: n, side: THREE.DoubleSide, ...teinte, clearcoat: 1, clearcoatRoughness: .03 });
  if (VERRE[n]) { const [k, o, r] = VERRE[n]; return std({ name: n, color: k, roughness: r, transparent: true, opacity: o, depthWrite: false }); }
  if (n === 'lampe') return std({ name: n, color: 0xc9ced2, roughness: .16, metalness: .4 });
  if (/^(clig|jour|projo|feu|recul)/.test(n)) { const cl = /^clig/.test(n), f = n === 'feu'; return std({ name: n, color: p?.[0] ?? (f ? 0x4a0304 : cl ? 0x6a2a08 : 0xd4d9dc), roughness: .2, ...(m.map ? { map: m.map, emissiveMap: m.map } : {}), emissive: f ? ROUGE : cl ? AMBRE : BLANC, emissiveIntensity: 0 }); }
  if (n === 'decal') return std({ name: n, map: m.map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: .6, emissive: 0xffffff, emissiveMap: m.map, emissiveIntensity: 0 });
  const o = std({ name: n, roughness: c?.[1] ?? .8, metalness: c?.[2] ?? 0 }); if (m.map) { o.map = m.map; if (p) o.color.set(p[0]).multiplyScalar(p[3] || 1); if (p?.[4]) { o.emissive.set(0xffffff); o.emissiveMap = m.map; o.emissiveIntensity = 0; } if (n === 'badges') { o.alphaTest = .5; o.roughness = .3; } } else o.color.set(c?.[0] ?? 0x222426); if (m.normalMap) o.normalMap = m.normalMap; if (n === 'bol') { o.emissive.copy(BLANC); o.emissiveMap = m.map; o.emissiveIntensity = 0; } return o;
}
async function monte(D) {
  const { scene } = await new GLTFLoader().loadAsync('./modeles/' + D.fichier), me = new THREE.Group(), R = [], mats = new Map(), O = { caisse: me }, { AV, VOIE } = D.cote, RY = [D.rayon].flat(), rv = i => RY[i >> 1] ?? RY[0], VX = D.voies || [VOIE, VOIE];
  for (let i = 0; i < 4; i++) { const p = new THREE.Group(), r = new THREE.Group(); p.position.set((i & 1 ? 1 : -1) * VX[i >> 1], rv(i), i & 2 ? -AV : AV); p.add(r); me.add(p); R.push({ p, r }); O['r' + i] = r; O['e' + i] = p; }
  // Les textures proches de la caméra conducteur doivent rester lisibles en biais.
  if (D.texturesHabitacle) scene.traverse(o => {
    if (!o.isMesh || !D.texturesHabitacle.includes(o.material.name)) return;
    for (const t of [o.material.map, o.material.normalMap]) if (t) {
      t.anisotropy = 16; t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    }
  });
  const volant = O.volant = new THREE.Group(); volant.position.copy(D.vc); me.add(volant);
  for (const o of [...scene.children]) {
    const [ou, n] = (o.userData.name || o.name).split('|'), m = mats.get(o.material.name) || mats.set(o.material.name, matiere(o.material, D.teinte, D.mat || {})).get(o.material.name), a = new THREE.Mesh(o.geometry, m); a.name = ou + '|' + n;
    a.castShadow = /^(body|pneu|fond|jante)$/.test(n); a.receiveShadow = !m.transparent; if (m.transparent) a.renderOrder = n === 'vitre' ? 4 : n === 'decal' ? 1 : 3; (O[ou] || me).add(a);
  }
  const pv = plaque(), pr = plaque(); pv.position.fromArray(D.pv.p); pv.rotation.x = D.pv.i; pr.position.fromArray(D.pr.p); pr.rotation.set(D.pr.i, Math.PI, 0, 'YXZ'); me.add(pv, pr);
  const M = n => mats.get(n), jour = [M('jourD'), M('jourG')], clig = [M('cligD'), M('cligG')], feu = M('feu'), projo = M('projo'), recul = M('recul'), decal = M('decal'), bol = M('bol'), icones = Object.keys(D.mat || {}).filter(n => D.mat[n][4]).map(n => [M(n), D.mat[n][4]]), v = V(0, 0, 0), T = D.bord(me); let tour = 0, tourA = 0;
  const maj = (car, dt, frein, croisement, G, Dr, sol, bloque) => {
    tour = (tour + car.v * dt / rv(0)) % (Math.PI * 2); if (!bloque) tourA = (tourA + car.v * dt / rv(2)) % (Math.PI * 2); volant.quaternion.setFromAxisAngle(D.va, -car.st * DEMULT); me.updateMatrixWorld(true);
    R.forEach(({ p, r }, i) => { r.rotation.x = i & 2 ? tourA : tour; if (!(i & 2)) p.rotation.y = -car.st; if (sol) { v.set(p.position.x, 0, p.position.z); me.localToWorld(v); p.position.y = rv(i) + Math.max(-.09, Math.min(.07, sol[i] - v.y)); } });
    projo.emissiveIntensity = croisement === 2 ? 24 : croisement ? D.projo : 0; feu.emissiveIntensity = .03 + ((croisement ? .5 : 0) + (frein ? 1.7 : 0)) * D.feu; if (bol) bol.emissiveIntensity = croisement === 2 ? 2.6 : croisement ? 1.2 : 0; if (recul) recul.emissiveIntensity = car.v < -.3 ? 1.6 : 0; if (decal) decal.emissiveIntensity = croisement ? .7 : .12; for (const [m, i] of icones) m.emissiveIntensity = croisement ? i : 0; pr.material.emissiveIntensity = croisement ? .16 : 0; T.nuit(croisement);
    /* Born : la signature blanche avant devient orange quand elle clignote ; l'Abarth a ses propres clignotants sous la paupière du phare */
    [Dr, G].forEach((c, s) => { const j = jour[s]; j.emissive.copy(D.mue && c ? AMBRE : BLANC); j.emissiveIntensity = D.mue && c !== null ? c ? 2.4 : 0 : D.jour; clig[s].emissiveIntensity = c ? D.cligno || 2.4 : 0; }); placerPhare(me, croisement, D.phare[0], D.phare[1]);
  };
  const piece = n => me.children.find(o => o.name === 'caisse|' + n), retros = equipe(me, D.retros.map(({ de, ...r }) => ({ ...r, src: piece(de) })), [piece('body')]);
  return { nom: D.nom, son: D.son, sec: true, retros, me, volant, axe: D.va, maj, bord: T.maj, mats, phare, cote: D.cote, vues: D.vues, setColor: h => mats.get('body').color.set(h), setPlaque: o => { majPlaque(pv, o); majPlaque(pr, o); }, eteindre: () => { phare.intensity = 0; } };
}
/* pose un écran : centre, normale vers le conducteur */
function pose(me, o, c, n) { const z = V(...n).normalize(), x = V(0, 1, 0).cross(z).normalize(); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z)); o.position.fromArray(c); me.add(o); return o; }
const pt = (a, r) => [512 + Math.cos(a * RAD) * r, 512 - Math.sin(a * RAD) * r], etat = (car, k, frein) => frein ? 'P' : car.v < -.3 ? 'R' : k < .5 ? 'N' : 'D', bat = (car, s) => car.ct % .7 < .37 && (car.cl === s || car.cl === 2);
const fleche = (g, x, y, s, k, on) => { g.fillStyle = on ? '#35d06a' : '#24292e'; g.beginPath(); for (const [a, b] of [[32, 0], [0, -30], [0, -12], [-26, -12], [-26, 12], [0, 12], [0, 30]]) g.lineTo(x + s * a * k, y + b * k); g.fill(); };
/* ---------- Abarth : vitesse sur la couronne, régime à l'intérieur, afficheur au centre ; manomètre de turbo à gauche */
const aV = v => 225 - 270 / 260 * Math.max(0, Math.min(260, v)), aR = r => 225 - 270 / 8 * Math.max(0, Math.min(8, r / 1000)), aT = p => 215 - 250 / 2 * Math.max(0, Math.min(2, p));
function bordAbarth(me) {
  const fond = (n, f) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.scale(n / 1024, n / 1024); g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, 1024, 1024); g.textAlign = 'center'; g.textBaseline = 'middle'; f(g); return c; };
  const grad = (g, f, max, pas, sous, r, l, taille, rt, txt, rouge = 1e9) => { for (let i = 0; i <= max / pas * sous; i++) { const x = i * pas / sous, G = i % sous === 0, a = f(x); g.strokeStyle = x >= rouge ? '#ff3b30' : G ? '#fff' : '#9aa1a6'; g.lineWidth = G ? 8 : 4; g.beginPath(); g.moveTo(...pt(a, r)); g.lineTo(...pt(a, r - (G ? l : l * .55))); g.stroke(); if (G) { g.fillStyle = x >= rouge ? '#ff3b30' : '#f1f2f1'; g.font = `600 ${taille}px ${POL}`; g.fillText(txt(x), ...pt(a, rt)); } } };
  const F = fond(1024, g => { g.lineWidth = 7; g.strokeStyle = '#8d9397'; g.beginPath(); g.arc(512, 512, 505, 0, 7); g.stroke(); grad(g, aV, 260, 20, 4, 492, 40, 46, 412, x => x); g.fillStyle = '#121417'; g.beginPath(); g.arc(512, 512, 362, 0, 7); g.fill(); g.lineWidth = 5; g.stroke(); grad(g, x => aR(x * 1000), 8, 1, 4, 350, 32, 50, 280, x => x, 6.5); g.fillStyle = '#9aa1a6'; g.font = `500 24px ${POL}`; g.fillText('km/h', 512, 936); g.fillText('tr/min × 1000', 512, 800); });
  const FT = fond(256, g => { g.lineWidth = 40; g.strokeStyle = '#a9afb3'; g.beginPath(); g.arc(512, 512, 488, 0, 7); g.stroke(); grad(g, aT, 2, .5, 5, 440, 80, 110, 290, x => x, 1.5); g.fillStyle = '#cfd3d5'; g.font = `700 90px ${POL}`; g.fillText('TURBO', 512, 760); g.font = `500 70px ${POL}`; g.fillText('bar', 512, 850); });
  const T = toile(1024, 1024), U = toile(256, 256), eC = pose(me, new THREE.Mesh(new THREE.CircleGeometry(.093, 64), lumineux(T.t, 'compteur')), [.335, .9114, .6438], [0, .46, -.888]), eT = pose(me, new THREE.Mesh(new THREE.CircleGeometry(.0355, 40), lumineux(U.t, 'turbo')), [.4662, .9063, .5437], [-.15, .36, -.92]);
  // GPS portable sur son socle, au milieu de la planche, comme l'option « Blue&Me TomTom »
  const nav = gps(.105, .063, 640, 384), n = [.12, .16, -.98], noir = std({ name: 'gps_boitier', color: 0x0d0e10, roughness: .4 }), bo = pose(me, new THREE.Mesh(new THREE.BoxGeometry(.121, .078, .014), noir), [.012, 1.066, .69], n), pied = new THREE.Mesh(new THREE.CylinderGeometry(.013, .024, .07, 20), noir); pied.position.set(.01, 1.0, .705); me.add(pied); pose(me, nav.me, bo.position.clone().addScaledVector(V(...n).normalize(), .0078).toArray(), n);
  let reg = 850, km = 0, t = 9, pr = 0; const aig = (g, a, r0, r1, l) => { g.lineCap = 'round'; g.lineWidth = l; g.strokeStyle = '#ff3a22'; g.beginPath(); g.moveTo(...pt(a, r0)); g.lineTo(...pt(a, r1)); g.stroke(); };
  return {
    nuit: on => { eC.material.emissiveIntensity = eT.material.emissiveIntensity = nav.me.material.emissiveIntensity = on ? 1 : 1.9; },
    maj(car, boite, frein, dt, dedans, info) {
      const k = Math.abs(car.v) * 3.6; km += Math.abs(car.v) * dt / 1000; reg += (boite.regime - reg) * Math.min(1, dt * 12); const p = 1.35 * boite.charge * Math.min(1, Math.max(0, (boite.regime - 1300) / 1500)); pr += (p - pr) * Math.min(1, dt * (p > pr ? 5 : 9)); nav.maj(car, dt, dedans, info.rue); if (!dedans) { t = 9; return; } t += dt; if (t < .032) return; t = 0;
      const g = T.g, e = (s, x, y, c, f) => { g.font = f + ' ' + POL; g.fillStyle = c; g.fillText(s, x, y); }; g.drawImage(F, 0, 0); g.textAlign = 'center'; g.textBaseline = 'middle'; aig(g, aV(k), 366, 480, 13); aig(g, aR(reg), 214, 342, 13); g.fillStyle = '#05070a'; g.beginPath(); g.arc(512, 512, 212, 0, 7); g.fill(); g.lineWidth = 6; g.strokeStyle = '#777d82'; g.stroke();
      const n = Math.round(k), r = etat(car, k, frein); e(n, 512, 492, info.limite && n > info.limite ? '#ff5147' : '#fff', '700 132px'); e('km/h', 512, 572, '#aeb4b8', '600 30px'); e(r === 'D' ? 'D' + (boite.n + 1) : r, 512, 632, '#ffb648', '700 52px'); if (info.limite) panneau(g, info.limite, 512, 376, 42); fleche(g, 412, 392, -1, .95, bat(car, -1)); fleche(g, 612, 392, 1, .95, bat(car, 1)); temoin(g, 372, 600, .62, info.feux); dessine(g, info.pannes, [650, 598], [672, 522], 1.35); e(km.toFixed(1).replace('.', ',') + ' km', 512, 682, '#aeb4b8', '600 26px'); T.t.needsUpdate = true;
      U.g.setTransform(1, 0, 0, 1, 0, 0); U.g.drawImage(FT, 0, 0); U.g.scale(.25, .25); aig(U.g, aT(pr), 0, 400, 34); U.g.fillStyle = '#17191c'; U.g.beginPath(); U.g.arc(512, 512, 80, 0, 7); U.g.fill(); U.t.needsUpdate = true;
    }
  };
}
/* Cupra Born. Les deux cadres sont intégrés au modèle. */
function bordBorn(me) {
  const T = toile(960, 456), N = toile(1024, 584), carte = document.createElement('canvas');
  carte.width = 700; carte.height = 530;
  const plan = carte.getContext('2d');
  const combine = pose(me, new THREE.Mesh(new THREE.PlaneGeometry(.207, .089), lumineux(T.t, 'combine')), [.3205, 1.046, .473], [0, .2, -.98]);
  const nav = pose(me, new THREE.Mesh(new THREE.PlaneGeometry(.273, .153), lumineux(N.t, 'gps')), [-.0224, 1.009, .546], [.16, .2, -.97]);
  let km = 0, t = 9, tn = 9, pu = 0;
  const cuivre = '#ffae73', turquoise = '#27e7d5';
  function navigation(car, rue, q, heure) {
    ecran(plan, carte.width, carte.height, car, tn, rue);
    const g = N.g;
    g.fillStyle = '#090c12'; g.fillRect(0, 0, N.w, N.h);
    g.drawImage(carte, 324, 0);
    g.textBaseline = 'middle'; g.textAlign = 'left';
    const texte = (s, x, y, taille, couleur = '#fff') => {
      g.fillStyle = couleur; g.font = '500 ' + taille + 'px ' + POL; g.fillText(s, x, y);
    };
    for (const [y, a, b] of [[54, '#623696', '#301556'], [296, '#009e87', '#014944']]) {
      const fond = g.createLinearGradient(0, y, 360, y + 230);
      fond.addColorStop(0, a); fond.addColorStop(1, b);
      g.fillStyle = fond; g.strokeStyle = cuivre; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, y); g.lineTo(382, y); g.lineTo(322, y + 225); g.lineTo(0, y + 225); g.fill(); g.stroke();
    }
    texte('C U P R A', 24, 28, 22, cuivre); texte(heure, 234, 28, 23);
    texte('Trajet', 28, 100, 30); texte(km.toFixed(1).replace('.', ',') + ' km', 28, 177, 52);
    texte('Autonomie', 28, 340, 30); texte(Math.round(q * 420) + ' km', 28, 411, 52);
    g.fillStyle = '#133b42'; g.fillRect(29, 472, 252, 9); g.fillStyle = turquoise; g.fillRect(29, 472, 252 * q, 9);
    texte('AUTO', 24, 558, 22); texte('21.5 °C', 150, 558, 26); texte('−    CLIMA    +', 412, 558, 24, cuivre);
    texte('ECO', 755, 558, 22); texte('21.5 °C', 899, 558, 26);
    N.t.needsUpdate = true;
  }
  return {
    nuit: on => { combine.material.emissiveIntensity = nav.material.emissiveIntensity = on ? .9 : 1.9; },
    maj(car, boite, frein, dt, dedans, info) {
      const k = Math.abs(car.v) * 3.6;
      km += Math.abs(car.v) * dt / 1000;
      const but = k < .5 ? 0 : frein ? -.6 : boite.charge > .05 ? boite.charge * Math.min(1, .35 + k / 90) : -.18;
      pu += (but - pu) * Math.min(1, dt * 5);
      if (!dedans) { t = tn = 9; return; }
      t += dt; tn += dt; if (t < .032) return; t = 0;
      const q = Math.max(0, .81 - km * .0024), heure = new Date().toTimeString().slice(0, 5);
      if (tn > .066) { navigation(car, info.rue, q, heure); tn = 0; }
      const g = T.g, n = Math.round(k);
      const texte = (s, x, y, taille, couleur = '#fff') => {
        g.font = '600 ' + taille + 'px ' + POL; g.fillStyle = couleur; g.fillText(s, x, y);
      };
      g.textBaseline = 'middle'; g.textAlign = 'center';
      const ciel = g.createLinearGradient(0, 0, 0, 456);
      for (const [i, c] of [[0, '#050911'], [.13, '#062248'], [.33, '#137ac0'], [.36, '#09192b'], [.68, '#191528'], [1, '#04060b']]) ciel.addColorStop(i, c);
      g.fillStyle = ciel; g.fillRect(0, 0, 960, 456);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 32; i++) {
          const y = 60 + i * 11, x = 480 + s * (162 + .39 * Math.min(y - 60, (400 - y) * 1.6));
          g.strokeStyle = '#96d9ff70'; g.lineWidth = 2; g.beginPath();
          g.moveTo(480 + s * 87, 164 + (y - 164) * .32); g.lineTo(x + s * 20, y); g.stroke();
          g.fillStyle = i >= 32 * (1 - Math.abs(pu)) ? pu < 0 ? turquoise : cuivre : '#ffcda2';
          g.fillRect(x, y, i >= 32 * (1 - Math.abs(pu)) ? 14 : 4, 10);
        }
      }
      function jauge(y, valeur, libelle, fraction, couleur) {
        g.fillStyle = '#07101ee0'; g.beginPath(); g.arc(134, y, 74, 0, Math.PI * 2); g.fill();
        for (const [f, c] of [[1, '#465361'], [fraction, couleur]]) {
          g.strokeStyle = c; g.lineWidth = 6; g.beginPath(); g.arc(134, y, 70, .76 * Math.PI, (.76 + f * 1.48) * Math.PI); g.stroke();
        }
        texte(valeur, 134, y - 4, 38); texte(libelle, 134, y + 37, 22, couleur);
      }
      jauge(149, Math.round(q * 420), 'km', q, '#c5e1ff');
      jauge(325, Math.round(q * 100) + ' %', 'BAT', q, turquoise);
      texte(heure, 361, 46, 26); texte('VITESSE', 480, 115, 24);
      texte(n, 480, 213, 144, info.limite && n > info.limite ? '#ff5147' : '#fff');
      texte('km/h', 480, 298, 32); texte(etat(car, k, frein), 820, 293, 64, cuivre);
      texte(km.toFixed(1).replace('.', ',') + ' km', 820, 353, 28);
      if (info.limite) panneau(g, info.limite, 820, 149, 56);
      fleche(g, 266, 58, -1, 1, bat(car, -1)); fleche(g, 694, 58, 1, 1, bat(car, 1));
      temoin(g, 607, 46, .8, info.feux); dessine(g, info.pannes, [423, 43], [537, 43], 1.7);
      T.t.needsUpdate = true;
    }
  };
}
/* ---------- Polo Plus : deux cadrans à aiguilles rouges et écran d'information entre les deux ; écran tactile au centre de la planche */
const cadran = (g, x, y, r, max, pas, sous, txt, rouge = 1e9) => { g.lineWidth = 5; g.strokeStyle = '#7d8388'; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); for (let i = 0; i <= max / pas * sous; i++) { const v = i * pas / sous, G = i % sous === 0, a = (225 - 270 * v / max) * RAD, c = Math.cos(a), s = -Math.sin(a); g.strokeStyle = v >= rouge ? '#ff3b30' : G ? '#fff' : '#9aa1a6'; g.lineWidth = G ? 5 : 3; g.beginPath(); g.moveTo(x + c * (r - 9), y + s * (r - 9)); g.lineTo(x + c * (r - (G ? 30 : 21)), y + s * (r - (G ? 30 : 21))); g.stroke(); if (G) { g.fillStyle = v >= rouge ? '#ff3b30' : '#f1f2f1'; g.font = `600 ${r * .135}px ${POL}`; g.fillText(txt(v), x + c * (r - 54), y + s * (r - 54)); } } };
const aiguille = (g, x, y, r0, r1, f, l, c) => { const a = (225 - 270 * Math.max(0, Math.min(1, f))) * RAD, q = Math.cos(a), s = -Math.sin(a); g.lineCap = 'round'; g.lineWidth = l; g.strokeStyle = c; g.beginPath(); g.moveTo(x + q * r0, y + s * r0); g.lineTo(x + q * r1, y + s * r1); g.stroke(); };
const image = (l, h, f) => { const c = document.createElement('canvas'); c.width = l; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#07080a'; g.fillRect(0, 0, l, h); g.textAlign = 'center'; g.textBaseline = 'middle'; f(g); return c; };
function bordPolo(me) {
  habitaclePolo(me);
  const F = image(1200, 496, g => { cadran(g, 232, 248, 222, 8, 1, 4, v => v, 6.5); cadran(g, 968, 248, 222, 240, 20, 2, v => v); g.fillStyle = '#9aa1a6'; g.font = `500 22px ${POL}`; g.fillText('tr/min × 1000', 232, 380); g.fillText('km/h', 968, 380); }), T = toile(1200, 496, 2), n = [0, .655, -.755], e1 = pose(me, new THREE.Mesh(new THREE.PlaneGeometry(.262, .1083), lumineux(T.t, 'combine')), [.336, .9195, .6055], n), nav = gps(.212, .108, 1024, 499); pose(me, nav.me, [-.014, .907, .5254], [.097, .3, -.949]);
  let km = 0, t = 9, reg = 850;
  return {
    nuit: on => { e1.material.emissiveIntensity = nav.me.material.emissiveIntensity = on ? .95 : 1.9; },
    maj(car, boite, frein, dt, dedans, info) {
      const k = Math.abs(car.v) * 3.6; km += Math.abs(car.v) * dt / 1000; reg += (boite.regime - reg) * Math.min(1, dt * 12); nav.maj(car, dt, dedans, info.rue); if (!dedans) { t = 9; return; } t += dt; if (t < .032) return; t = 0;
      const g = T.g, e = (s, x, y, c, f) => { g.font = f + ' ' + POL; g.fillStyle = c; g.fillText(s, x, y); }; g.drawImage(F, 0, 0); g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [x, f] of [[232, reg / 8000], [968, k / 240]]) { aiguille(g, x, 248, 0, 186, f, 9, '#ff2d1f'); g.fillStyle = '#15181b'; g.beginPath(); g.arc(x, 248, 44, 0, 7); g.fill(); }
      const v = Math.round(k), r = etat(car, k, frein); e(v, 600, 196, info.limite && v > info.limite ? '#ff5147' : '#fff', '700 118px'); e('km/h', 600, 270, '#aeb4b8', '600 28px'); e(r === 'D' ? 'D' + (boite.n + 1) : r, 540, 344, '#fff', '700 60px'); if (info.limite) panneau(g, info.limite, 662, 344, 40); fleche(g, 508, 66, -1, 1, bat(car, -1)); fleche(g, 692, 66, 1, 1, bat(car, 1)); temoin(g, 600, 66, .75, info.feux); dessine(g, info.pannes, [494, 434], [706, 434], 1.75); e(km.toFixed(1).replace('.', ',') + ' km', 600, 430, '#aeb4b8', '600 28px'); T.t.needsUpdate = true;
    }
  };
}
/* ---------- 911 GT3 : compte-tours central jusqu'à 10 000 tr/min (zone rouge à 9 000), deux écrans de part et d'autre, écran de 10,9 pouces au centre */
function bordPorsche(me) {
  const F = image(512, 512, g => { cadran(g, 256, 256, 250, 10, 1, 5, v => v, 9); g.fillStyle = '#f1f2f1'; g.font = `italic 800 34px ${POL}`; g.fillText('GT3', 256, 178); g.fillStyle = '#9aa1a6'; g.font = `500 19px ${POL}`; g.fillText('tr/min × 1000', 256, 138); g.fillText('km/h', 256, 424); }), T = toile(512, 512), U = toile(1024, 400), mU = lumineux(U.t, 'ecrans');
  const eC = pose(me, new THREE.Mesh(new THREE.CircleGeometry(.0495, 64), lumineux(T.t, 'compte-tours')), [.3403, .8218, .4685], [0, .11, -.994]), cote = (u0, x, nx) => { const o = new THREE.PlaneGeometry(.098, .0766), uv = o.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, u0 + uv.getX(i) * .5); return pose(me, new THREE.Mesh(o, mU), [x, .8235, .4492], [nx, .11, -.94]); }; cote(0, .4718, -.32); cote(.5, .2088, .32);
  const nav = gps(.262, .098, 1152, 431); pose(me, nav.me, [-.008, .7795, .4343], [0, .08, -.997]); let km = 0, t = 9, reg = 850, alt = 0;
  return {
    nuit: on => { eC.material.emissiveIntensity = mU.emissiveIntensity = nav.me.material.emissiveIntensity = on ? .95 : 1.9; },
    maj(car, boite, frein, dt, dedans, info) {
      const k = Math.abs(car.v) * 3.6; km += Math.abs(car.v) * dt / 1000; reg += (boite.regime - reg) * Math.min(1, dt * 14); nav.maj(car, dt, dedans, info.rue); if (!dedans) { t = 9; return; } t += dt; if (t < .032) return; t = 0;
      const v = Math.round(k), r = etat(car, k, frein), rap = r === 'D' ? String(boite.n + 1) : r; let g = T.g; const e = (s, x, y, c, f) => { g.font = f + ' ' + POL; g.fillStyle = c; g.fillText(s, x, y); }; g.drawImage(F, 0, 0); g.textAlign = 'center'; g.textBaseline = 'middle'; aiguille(g, 256, 256, 0, 208, reg / 10000, 9, '#ffd21f'); g.fillStyle = '#8d9397'; g.beginPath(); g.arc(256, 256, 27, 0, 7); g.fill(); dessine(g, info.pannes, [180, 306], [332, 306], 1.5); e(v, 256, 372, info.limite && v > info.limite ? '#ff5147' : '#fff', '700 84px'); T.t.needsUpdate = true;
      if (alt++ % 2) return; g = U.g; g.fillStyle = '#07080a'; g.fillRect(0, 0, 1024, 400); g.textAlign = 'center'; g.textBaseline = 'middle';      // à gauche : limitation et phares ; à droite : rapport engagé et trajet
      fleche(g, 200, 74, -1, 1.5, bat(car, -1)); temoin(g, 380, 74, 1.1, info.feux); if (info.limite) panneau(g, info.limite, 290, 232, 84); fleche(g, 824, 74, 1, 1.5, bat(car, 1)); e(rap, 734, 226, '#ffd21f', '800 190px'); e(km.toFixed(1).replace('.', ',') + ' km', 734, 352, '#aeb4b8', '600 38px'); U.t.needsUpdate = true;
    }
  };
}
export const chargeAbarth = () => monte({
  nom: 'Abarth 500', son: 'abarth', fichier: 'abarth_500.glb', rayon: .2965, teinte: { color: 0xe9ebec, roughness: .3, metalness: .05 }, vc: V(.3354, .9119, .374), va: V(0, .478, -.878).normalize(), bord: bordAbarth, projo: 9, jour: .95, feu: 1.5, mue: false, phare: [.67, 1.75],
  mat: { jante: [0xffffff, .38, .45] }, cote: { AV: 1.15, VOIE: .695, L: 1.86, l: .81, m: 1.1 }, vues: { capot: [0, 1.13, .72], conducteur: [.335, 1.165, -.2], i: -.12, f: 62 },
  pv: { p: [0, .372, 1.909], i: -.02 }, pr: { p: [0, .757, -1.584], i: -.48 },
  retros: [{ de: 'miroir', b: [-.12, .12, 1.25, 1.32, .38, .5], i: .05, f: 13 }, { de: 'miroir', b: [.72, .93, .95, 1.1, .4, .6], nz: .4, l: .16, i: .05, f: 26 }, { de: 'miroir', b: [-.93, -.72, .95, 1.1, .4, .6], nz: .4, l: .16, i: .05, f: 26 }]
});
export const chargeBorn = () => monte({
  nom: 'Cupra Born', son: 'electrique', fichier: 'cupra_born.glb', rayon: .3645, teinte: { color: 0x15282c, roughness: .34, metalness: .5 }, vc: V(.3201, .982, .4313), va: V(0, .2817, -.9595).normalize(), bord: bordBorn, projo: 7, jour: 2.4, feu: 2.2, mue: true, phare: [.8, 1.92],
  mat: { etrier: [0x9a5a34, .4, .4], bronze: [0xdf9363, .32, .56], satin: [0x75787d, .32, .55], alerte: [0xfc222a, .35, 0], froid: [0x0098ff, .4, 0], facettes: [0xffffff, .54, .22] }, cote: { AV: 1.38, VOIE: .75, L: 2.16, l: .89, m: 1.8 }, vues: { capot: [0, 1.22, .9], conducteur: [.335, 1.215, -.17], i: -.12, f: 62 },
  pv: { p: [0, .494, 2.137], i: 0 }, pr: { p: [0, .574, -2.113], i: -.19 },
  retros: [{ de: 'salon', b: [-.13, .13, 1.33, 1.43, .47, .55], i: .05, f: 13 }, { de: 'miroir', b: [.8, 1.07, 1, 1.16, .48, .56], nz: .4, l: .16, i: .05, f: 26 }, { de: 'miroir', b: [-1.07, -.8, 1, 1.16, .48, .56], nz: .4, l: .16, i: .05, f: 26 }]
});
export const chargePolo = () => monte({
  nom: 'Volkswagen Polo', son: 'polo', fichier: 'polo_plus.glb', texturesHabitacle: ['salon', 'porte', 'porte_ar', 'siege', 'tapis'], rayon: .305, teinte: { color: 0xc9ab04, roughness: .32, metalness: .3 }, vc: V(.3349, .8947, .345), va: V(0, .3948, -.9188).normalize(), bord: bordPolo, projo: 7, jour: 2.6, feu: 2, cligno: 6, mue: false, phare: [.68, 2.1],
  mat: { feu: [0xffffff], clig: [0xffffff], recul: [0xffffff], salon: [0xffffff, .7, 0, 1.25, .1], porte: [0xffffff, .75, 0, 1.25] }, cote: { AV: 1.28, VOIE: .745, L: 2.07, l: .88, m: 1.2 }, vues: { capot: [0, 1.17, .85], conducteur: [.335, 1.14, -.13], i: -.12, f: 62 },
  pv: { p: [0, .434, 2.086], i: 0 }, pr: { p: [0, .4995, -1.951], i: -.245 },
  retros: [{ de: 'miroir', b: [-.13, .13, 1.17, 1.27, .36, .4], i: .05, f: 13 }, { de: 'miroir', b: [.8, .99, .93, 1.07, .53, .62], nz: .4, l: .16, i: .05, f: 26 }, { de: 'miroir', b: [-.99, -.8, .93, 1.07, .53, .62], nz: .4, l: .16, i: .05, f: 26 }]
});
export const chargePorsche = () => monte({
  nom: 'Porsche 911 GT3', son: 'flat6', fichier: 'porsche_992.glb', rayon: [.348, .3655], voies: [.79, .7725], teinte: { color: 0x0b0c0e, roughness: .24, metalness: .2 }, vc: V(.3403, .7742, .245), va: V(0, .2569, -.9664).normalize(), bord: bordPorsche, projo: 30, jour: 3, feu: 2, cligno: 4.5, mue: false, phare: [.7, 2.3],
  mat: { clig: [0xd8dcde], jante: [0xffffff, .4, .35, 1.7], salon: [0xffffff, .72, 0, 1.9, .16], garniture: [0xffffff, .5, .1, 1.3], siege: [0xffffff, .9, 0, 1.6] }, cote: { AV: 1.227, VOIE: .781, L: 2.31, l: .95, m: 1.43 }, vues: { capot: [0, 1.06, .85], conducteur: [.34, 1.03, -.27], i: -.11, f: 62 },
  pv: { p: [0, .43, 2.27], i: .02 }, pr: { p: [0, .4965, -2.25], i: -.17 },
  retros: [{ de: 'garniture', b: [-.13, .14, 1.07, 1.15, .18, .33], i: .04, f: 13 }, { de: 'miroir', b: [.8, 1.03, .84, .99, .2, .32], nz: .4, l: .16, i: .04, f: 26 }, { de: 'miroir', b: [-1.03, -.8, .84, .99, .2, .32], nz: .4, l: .16, i: .04, f: 26 }]
});
