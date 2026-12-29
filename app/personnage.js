import { obstacle } from './parking_casino.js';
/* Personnage principal : corps MakeHuman habillé par pipeline/18_personnage (aucune photo), squelette Mixamo de 65 os, quatre animations.
   Le corps suit la direction du pas ; l'allure des animations est calée sur la vitesse réelle, les pieds ne glissent donc pas. */
import * as THREE from 'three';
import { clone } from './vendor/SkeletonUtils.js';
import { affine } from './quantifie.js';
import { unePasse } from './lots.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { ground, dansTunnel, socle } from './traffic.js';
import { blocked, groundH, grilleHit, poteauHit, piedHit, U } from './world.js';
export const PERSONNAGES = [
  { id: 'akira', nom: 'Akira', fichier: 'personnage.glb', yeux: 1.64 },
  { id: 'axel', nom: 'Axel', fichier: 'axel.glb', yeux: 1.680 },
];
const parId = id => PERSONNAGES.find(p => p.id === id);
let sauvegarde;
try { sauvegarde = localStorage.getItem('personnage'); } catch { }
export let personnage = parId(new URLSearchParams(location.search).get('perso')) ?? parId(sauvegarde) ?? PERSONNAGES[0];

function memorise() {
  try { localStorage.setItem('personnage', personnage.id); } catch { }
  const url = new URL(location.href);
  if (url.searchParams.has('perso')) {
    url.searchParams.set('perso', personnage.id);
    history.replaceState(history.state, '', url);
  }
}
export const V = { marche: 1.65, course: 5.6, saut: 4.3, g: 11.5 };      // m/s ; un saut monte à 0,80 m et dure 0,75 s
const RAYON = .32, ELAN = .13; let me = null, ombre, mx, A, attente = null;
const CYCLE = { marche: 1.65, course: 3.7 }; // mètres parcourus en un cycle, lus dans le modèle
const poids = { repos: 1, marche: 0, course: 0, saut: 0 };
export const etat = { vx: 0, vz: 0, vy: 0, h: 0, sol: true, elan: 0, pose: 1, t: 0, v: 0, phase: 0, choc: 0, pas: 0 };
/* la nuit, les lampadaires éclairent la ville par une carte de lumière : le personnage la lit aussi, plus fort sur ce qui regarde vers le haut */
function lampadaires(m) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uNight: U.night, tLamp: U.tLamp }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMonde;').replace('#include <project_vertex>', '#include <project_vertex>\nvMonde=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMonde;uniform float uNight;uniform sampler2D tLamp;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif(uNight>.01){vec2 lq=vec2((vMonde.x+2200.)/4400.,(vMonde.z+2400.)/4800.);vec3 nm=inverseTransformDirection(normal,viewMatrix);totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.74,.45)*(.10+1.5*texture2D(tLamp,lq).r)*uNight*(.62+.38*nm.y);}');
  }; m.customProgramCacheKey = () => 'personnage'; return m;
}
// Un téléchargement par personnage. L'aperçu a son propre squelette et reste au repos
// même si le joueur a ouvert le garage en pleine course.
const modeles = new Map();
let actif;
async function prepare(p) {
  const G = await new GLTFLoader().loadAsync('./modeles/' + p.fichier);
  unePasse(G.scene);
  affine(G.scene);
  G.scene.traverse(m => {
    if (!m.isMesh) return;
    m.castShadow = !/^(verres|yeux|monture|or|poils|cils|sourcils)$/.test(m.name);
    if (m.material.alphaTest > 0) m.material.alphaToCoverage = true;
    if (m.material.map) m.material.map.anisotropy = 8;
    m.receiveShadow = true;
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.5);
    lampadaires(m.material);
  });
  const mixer = new THREE.AnimationMixer(G.scene);
  const actions = Object.fromEntries(G.animations.map(a => [a.name, mixer.clipAction(a)]));
  const cycles = {};
  for (const a of G.parser.json.animations) if (a.extras?.cycle) cycles[a.name] = a.extras.cycle;
  return { scene: G.scene, mixer, actions, cycles };
}

export function apercu() {
  if (!actif) return null;
  if (!actif.apercu) {
    const objet = clone(actif.scene);
    // Le garage possède son propre éclairage, sans la carte des lampadaires.
    objet.traverse(m => { if (m.isMesh) m.material = m.material.clone(); });
    objet.add(socle(0, .3, .3));
    const mixer = new THREE.AnimationMixer(objet);
    mixer.clipAction(actif.actions.repos.getClip()).play();
    mixer.update(0);
    actif.apercu = { objet, mixer, yeux: personnage.yeux };
  }
  return actif.apercu;
}

export function charge(choix) {
  if (!choix && attente) return attente;
  const p = choix ?? personnage;
  if (!modeles.has(p.id)) modeles.set(p.id, prepare(p).catch(e => { modeles.delete(p.id); throw e; }));
  // Un chargement lent ne doit pas annuler un choix plus récent.
  const requete = modeles.get(p.id).then(modele => {
    if (attente !== requete) return null;
    // Le groupe dans la ville et la liste des ombres restent stables lors de l'échange.
    if (!me) {
      me = new THREE.Group();
      me.visible = false;
      ombre = socle(0, .3, .3);
      ombre.material.polygonOffset = false;
      me.add(ombre);
    }
    if (actif !== modele) {
      actif?.scene.removeFromParent();
      actif = modele;
      personnage = p;
      me.add(actif.scene);
      mx = actif.mixer;
      A = actif.actions;
      Object.assign(CYCLE, actif.cycles);
      for (const [nom, action] of Object.entries(A)) {
        action.play().setEffectiveWeight(poids[nom]);
        if (nom !== 'repos') action.timeScale = 0;
      }
      mx.update(0);
    }
    if (choix) memorise();
    return me;
  }).catch(e => {
    if (attente !== requete) return null;
    attente = null;
    throw e;
  });
  attente = requete;
  return requete;
}
/* modèle choisi, pour en asseoir une copie au volant (conducteur.js) */
export const modele = () => actif && { id: personnage.id, scene: actif.scene, yeux: personnage.yeux };
export const corps = () => me, montre = b => { if (me) me.visible = b; };
export function place(w, h = w.yaw) { Object.assign(etat, { vx: 0, vz: 0, vy: 0, h, sol: true, elan: 0, pose: 1, t: 0, v: 0, choc: 0 }); }
/* un point est libre s'il est sur une chaussée, ou hors des bâtiments ; on ne sort pas d'un tunnel à travers sa paroi */
function libre(w, x, z) { if (obstacle(x,z,w.y)) return null; const g = ground(x, z, w.y); return !grilleHit(x, z, w.y) && !poteauHit(x, z, w.y) && !piedHit(x, z, w.y, w) && !(!g.e && (blocked(x, z) || w.e?.t)) && g.y - w.y < (etat.sol ? .62 : .45) ? g : null; }
/* place où descendre de la voiture : le personnage entier (son rayon) doit tenir hors des murs, grilles et poteaux, presque à la hauteur de la voiture */
export function sortieLibre(x, z, y, tunnel) { const loin = { x: 1e9, z: 1e9 }; for (const [a, b] of [[0, 0], [RAYON, 0], [-RAYON, 0], [0, RAYON], [0, -RAYON]]) { const px = x + a, pz = z + b, g = ground(px, pz, y); if (obstacle(px,pz,y) || g.y == null || grilleHit(px, pz, y) || poteauHit(px, pz, y) || piedHit(px, pz, y, loin) || !g.e && (blocked(px, pz) || tunnel) || Math.abs(g.y - y) > .62) return null; } return ground(x, z, y); }
const ecart = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
/* w : position ; f, s : touches avant et côté (yaw de la caméra) ; court, saute : touches ; autos : voitures à contourner */
export function maj(w, dt, f, s, court, saute, autos = [], boites = []) {
  const E = etat, n = Math.hypot(f, s), sy = Math.sin(w.yaw), cy = Math.cos(w.yaw), but = n ? (court ? V.course : V.marche) : 0, dx = n ? (sy * f - cy * s) / n : 0, dz = n ? (cy * f + sy * s) / n : 0;
  const k = 1 - Math.exp(-dt * (E.sol ? n ? 7 : 11 : 1.6)); E.vx += (dx * but - E.vx) * k; E.vz += (dz * but - E.vz) * k; if (n) { const e = ecart(Math.atan2(dx, dz), E.h); E.h += e * (1 - Math.exp(-dt * (E.sol ? 10 : 3))); E.tour = e; } else E.tour = 0;
  // saut : une courte flexion à l'arrêt, un départ presque immédiat en course
  if (saute && E.sol && !E.elan && E.pose > .16) E.elan = Math.hypot(E.vx, E.vz) > 1 ? .05 : ELAN;
  if (E.elan) { E.elan -= dt; if (E.elan <= 0) { E.elan = 0; E.sol = false; E.vy = V.saut; E.t = 0; E.haut0 = w.y; } }
  // déplacement : le corps a une épaisseur, et il glisse le long des murs au lieu de s'y arrêter
  const pris = !libre(w, w.x, w.z), l = Math.hypot(E.vx, E.vz), m = Math.max(1, Math.ceil(l * dt / .25)); let g = ground(w.x, w.z, w.y);
  for (let i = 0; i < m && l > .01; i++) {
    const q = dt / m, essai = (ax, az) => { const d = Math.hypot(ax, az); if (d < 1e-6) return false; const G = libre(w, w.x + ax, w.z + az); if (pris) { w.x += ax; w.z += az; g = G || ground(w.x, w.z, w.y); return true; } if (!G || !libre(w, w.x + ax + ax / d * RAYON, w.z + az + az / d * RAYON)) return false; w.x += ax; w.z += az; g = G; return true; };
    if (!essai(E.vx * q, E.vz * q)) { if (essai(E.vx * q, 0)) E.vz *= .5; else if (essai(0, E.vz * q)) E.vx *= .5; else { E.vx = E.vz = 0; break; } }
  }
  for (const c of autos) { // boîte orientée de chaque voiture proche (L, l : demi-longueur et demi-largeur)
    const X = w.x - c.x, Z = w.z - c.z; if (X * X + Z * Z > 25 || Math.abs((c.y ?? w.y) - w.y) > 2) continue; const sn = Math.sin(c.h), cs = Math.cos(c.h), a = X * sn + Z * cs, b = X * cs - Z * sn, q = c.L ? c : boites[c.m] || { L: 2.2, l: .9 }, La = q.L + .28, Lb = q.l + .28, pa = La - Math.abs(a), pb = Lb - Math.abs(b); if (pa <= 0 || pb <= 0) continue;
    const ux = pa < pb ? sn * Math.sign(a || 1) * pa : cs * Math.sign(b || 1) * pb, uz = pa < pb ? cs * Math.sign(a || 1) * pa : -sn * Math.sign(b || 1) * pb, G = libre(w, w.x + ux, w.z + uz); if (G) { w.x += ux; w.z += uz; g = G; }
  }
  w.e = g.e; const sol = g.y; E.choc = 0;
  if (E.sol) { if (w.y - sol > .55) { E.sol = false; E.vy = 0; E.t = .3; } else w.y += (sol - w.y) * (1 - Math.exp(-dt * 16)); E.pose += dt; }
  else { E.t += dt; E.vy -= V.g * dt; w.y += E.vy * dt; if (E.vy <= 0 && w.y <= sol) { w.y = sol; E.choc = -E.vy; E.sol = true; E.pose = 0; E.vy = 0; } }
  E.v = Math.hypot(E.vx, E.vz); if (me) { anime(w, dt); ombre.position.y = sol - w.y; ombre.visible = w.y - sol < .5; } return g;
}
function anime(w, dt) {
  const E = etat, v = E.v, air = !E.sol || E.elan > 0 || E.pose < .22 && v < 1.2; let c = Math.max(0, Math.min(1, (v - 2.1) / 2.2)), a = Math.min(1, v / .9); const but = air ? { repos: 0, marche: 0, course: 0, saut: 1 } : { repos: 1 - a, marche: a * (1 - c), course: a * c, saut: 0 };
  let S = 0; for (const n in poids) { poids[n] += (but[n] - poids[n]) * (1 - Math.exp(-dt * (n === 'saut' || air ? 20 : 11))); S += poids[n]; }
  // marche et course partagent la même phase : le pied gauche se pose au même instant dans les deux
  const L = CYCLE.marche + (CYCLE.course - CYCLE.marche) * c, avant = E.phase; E.phase = (E.phase + (v > .05 ? Math.max(.45, v / L) : 0) * dt) % 1; E.pas = E.sol && v > .4 && (E.phase < avant || avant < .5 && E.phase >= .5) ? v : 0;
  A.marche.time = E.phase * A.marche.getClip().duration; A.course.time = E.phase * A.course.getClip().duration;
  // le clip du saut suit la physique : flexion, montée, vol, réception
  A.saut.time = E.elan > 0 ? .10 * (1 - E.elan / ELAN) + .02 : !E.sol ? E.vy > 0 ? .13 + .25 * (1 - E.vy / V.saut) : Math.min(.80, .38 + .42 * -E.vy / V.saut) : Math.min(1.04, .82 + E.pose);
  for (const n in poids) A[n].setEffectiveWeight(poids[n] / S); mx.update(dt); me.position.set(w.x, w.y, w.z); const pen = E.sol ? Math.max(-.16, Math.min(.16, (E.tour || 0) * v * .035)) : 0; E.pen = (E.pen || 0) + (pen - (E.pen || 0)) * (1 - Math.exp(-dt * 8)); me.rotation.set(0, E.h, -E.pen, 'YXZ');
}
/* caméra à l'épaule : elle recule derrière le personnage, et se rapproche quand un mur ou une paroi la gêne */
const cv = { d: 3.7, y: null, c: .42 }, P = new THREE.Vector3(), B = new THREE.Vector3(); export const VUES_M = [3.7, 5.6, 0]; export let vueM = 0; export const changeVue = () => (vueM = (vueM + 1) % 3, cv.y = null, ['Proche', 'Éloignée', 'Ses yeux'][vueM]);
export function camera(cam, w, dt, coupe) {
  const T = !!w.e?.t, sy = Math.sin(w.yaw), cy = Math.cos(w.yaw), p = w.pitch, D = VUES_M[vueM]; if (cv.y === null || coupe) cv.y = w.y; cv.y += (w.y - cv.y) * (1 - Math.exp(-dt * (etat.sol ? 12 : 7))); montre(D > 0);
  if (!D) { cam.position.set(w.x, cv.y + personnage.yeux, w.z); cam.lookAt(w.x + sy * Math.cos(p), cv.y + personnage.yeux + Math.sin(p), w.z + cy * Math.cos(p)); return; }
  B.set(w.x, cv.y + personnage.yeux - .12, w.z); const cp = Math.cos(p), sp = Math.sin(p), max = T ? Math.min(D, 3.2) : D;
  // recul possible pour un décalage donné ; l'épaule choisie est celle qui laisse le plus de place, sinon la caméra se centre
  const recul = c => { for (let r = .25; r <= max; r += .25) { const x = B.x - cy * c - sy * cp * r, z = B.z + sy * c - cy * cp * r, y = B.y + .18 - sp * r, g = ground(x, z, w.y); if (obstacle(x,z,w.y) || !g.e && (T || blocked(x, z)) || y < g.y + .22 && g.y - w.y < 4) return Math.max(.3, r - .3); } return max; };
  let c = .42, d = recul(.42); if (d < max - .2) for (const k of [0, -.42]) { const q = recul(k); if (q > d + .4) { d = q; c = k; } } cv.c += (c - cv.c) * (coupe ? 1 : 1 - Math.exp(-dt * 9)); const ox = -cy * cv.c, oz = sy * cv.c;
  cv.d = d < cv.d || coupe ? d + (cv.d - d) * (coupe ? 0 : Math.exp(-dt * 22)) : cv.d + (d - cv.d) * (1 - Math.exp(-dt * 4)); const e = Math.min(1, cv.d / 1.6);
  P.set(B.x + ox * e - sy * cp * cv.d, B.y + .18 - sp * cv.d, B.z + oz * e - cy * cp * cv.d); if (!T) P.y = Math.max(P.y, (ground(P.x, P.z, w.y).y ?? groundH(P.x, P.z)) + .2); cam.position.copy(P); cam.lookAt(P.x + sy * cp * 10, P.y + sp * 10, P.z + cy * cp * 10); if (cv.d < .6) montre(false);
}
