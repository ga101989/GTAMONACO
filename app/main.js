import * as parking from './parking_casino.js';
import * as recul from './recul.js'; import * as conducteur from './conducteur.js';
import * as THREE from 'three';
import { MapControls } from './vendor/MapControls.js';
import { Sky } from './vendor/Sky.js';
import W, { detail, load, U, lod, arbresProches, groundH, blocked, barrHit, grilleHit, poteauHit, caisseHit, setXray, tickFeux, tickLevantes } from './world.js';
import { charge as chargeBmw, phare } from './voiture.js'; import { charge as chargeMercedes } from './mercedes.js'; import { chargeAbarth, chargeBorn, chargePolo, chargePorsche } from './autos.js'; import * as retros from './retros.js';
import * as son from './son.js'; import * as pannes from './pannes.js';
import * as carte from './carte.js';
import * as cadran from './cadran.js';
import * as radio from './radio.js';
import * as radars from './radars.js';
import * as police from './police.js'; import * as heros from './personnage.js'; import { cree as creeGarage, vernis } from './garage.js';
import { indexRoads, ground, roadsAt, dansTunnel, Traffic, chargeModeles, carGeo, carMat, socle } from './traffic.js';
import { Rendu, ombresDouces, ombres } from './rendu.js';
import { preparer, trier, masque, voitMer, ordre } from './visible.js'; import { brancheOcclusion, conduite } from './champ.js'; import { regroupe, unePasse } from './lots.js'; import { compacte } from './quantifie.js'; import * as toits from './toits.js'; import * as herbe from './herbe.js'; import * as brume from './brume.js'; import * as zones from './zones.js'; import * as qualite from './qualite.js'; import * as casino from './casino.js'; import * as laveur from './laveur.js'; import * as douane from './douane.js';
ombresDouces();
const $ = s => document.querySelector(s), cvs = $('#c');
const R = new THREE.WebGLRenderer({ canvas: cvs, antialias: false, powerPreference: 'high-performance', reversedDepthBuffer: true });
R.setPixelRatio(Math.min(devicePixelRatio, 1.6)); R.toneMapping = THREE.ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, .5, 30000); scene.add(W.group);
const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xbfd4ea, 0x8b7f6c, .8); sun.castShadow = true; sun.shadow.mapSize.set(3072, 3072); sun.shadow.bias = -.0004; scene.add(sun, sun.target, hemi);
const rendu = new Rendu(R, scene, cam, sun), omb = ombres(R, sun, () => sf); brancheOcclusion(R, scene);
/* Shaders et textures prêts d'avance. three.js compile pour la cible en cours : à l'écran, il ferait d'autres programmes que ceux de l'image HDR,
   recompilés à la première apparition. Une fois compilé, un programme demande encore quelques millisecondes à sa première utilisation, et une
   texture à son premier envoi : c'est fait ici, un à la fois, entre deux images. */
{ const gl = R.getContext(), c0 = R.compileAsync, faits = new WeakSet(), pause = () => new Promise(f => setTimeout(f, 12)), neuf = x => x && !faits.has(x) && faits.add(x); R.compileAsync = async (o, c = cam, s = scene) => {
  const rt = R.getRenderTarget(); let p; if (!rt) R.setRenderTarget(rendu.A); try { p = c0.call(R, o, c, s); } finally { R.setRenderTarget(rt); } await p; const L = new Set(); o.traverse(m => { for (const a of m.material ? [].concat(m.material) : []) L.add(a); });
  for (const a of L) { for (const g of R.properties.get(a).programs?.values() || []) if (g.isReady() && neuf(g)) { await pause(); if (g.program && gl.getProgramParameter(g.program, gl.LINK_STATUS)) { g.getUniforms(); g.getAttributes(); } } const u = a.userData.uni || {}; for (const x of [...Object.values(a), ...Object.values(u).map(v => v?.value)]) if (x?.isTexture && !x.isRenderTargetTexture && x.version > 0 && x.image && neuf(x)) { await pause(); if (x.version > 0) R.initTexture(x); } } return o; }; }
const cabin = new THREE.PointLight(0xffe2b8, 0, 45, 1.4); scene.add(cabin);
/* plafonnier : lampe chaude sous le pavillon, à portée courte. Elle reste dans la scène même éteinte : le nombre de lumières ne change jamais */
const PLAFOND = { force: 1.5, portee: 2.1 }, plafonnier = new THREE.PointLight(0xffd9a8, 0, PLAFOND.portee, 1.6); scene.add(plafonnier);
function eclaireHabitacle(dt) { const on = car.plafond && x1 && ego.visible, p = x1?.vues.conducteur; plafonnier.intensity += ((on ? PLAFOND.force : 0) - plafonnier.intensity) * (1 - Math.exp(-dt * 7)); if (!on && plafonnier.intensity < .004) plafonnier.intensity = 0; if (p && plafonnier.intensity) { ego.updateMatrixWorld(); ego.localToWorld(plafonnier.position.set(0, p[1] + .12, p[2] + .22)); } }
const sky = new Sky(); sky.scale.setScalar(28000); scene.add(sky); scene.fog = new THREE.FogExp2(0xb8c8d6, .001); brume.voileCiel(sky, scene.fog); sky.userData.d = 1e9; R.setOpaqueSort(ordre);
const pm = new THREE.PMREMGenerator(R), envS = new THREE.Scene(), envSky = new Sky(); envSky.scale.setScalar(1000); envS.add(envSky); let envT;
/* ---------- soleil : position réelle à Monaco au 21 juin (heure d'été), corrigée de la convergence Lambert-93 ---------- */
const S = { hour: 20.25, dir: new THREE.Vector3(0, 1, 0) };
function setSun(h) {
  S.hour = h; const la = 43.735 * Math.PI / 180, dc = 23.44 * Math.PI / 180, ha = (h - 2 + 7.42 / 15 - .03 - 12) * 15 * Math.PI / 180, al = Math.asin(Math.sin(la) * Math.sin(dc) + Math.cos(la) * Math.cos(dc) * Math.cos(ha)); let az = Math.atan2(-Math.sin(ha) * Math.cos(dc), Math.sin(dc) * Math.cos(la) - Math.cos(dc) * Math.sin(la) * Math.cos(ha)); az -= 3.2 * Math.PI / 180;
  const d = S.dir.set(Math.sin(az) * Math.cos(al), Math.sin(al), -Math.cos(az) * Math.cos(al)), e = d.y, day = THREE.MathUtils.smoothstep(e, -.09, .22), gold = 1 - THREE.MathUtils.smoothstep(e, .03, .42);
  for (const s of [sky, envSky]) { const u = s.material.uniforms; u.turbidity.value = 3.2 + gold * 3; u.rayleigh.value = 1.1 + gold * 1.6; u.mieCoefficient.value = .004; u.mieDirectionalG.value = .82; u.sunPosition.value.copy(d); if (u.cloudCoverage) u.cloudCoverage.value = .22; }
  S.moon = e < -.04; sun.color.setRGB(1, .955 - gold * .25, .87 - gold * .5); sun.intensity = S.moon ? .5 : 4.3 * THREE.MathUtils.smoothstep(e, -.02, .16); if (S.moon) sun.color.set(0x9db4dc); hemi.intensity = .3 + day * .75; hemi.color.set(day > .3 ? 0xd3dde8 : 0x4a5f8a); hemi.groundColor.set(day > .3 ? 0xa8967a : 0x2a2622); U.night.value = 1 - THREE.MathUtils.smoothstep(e, -.06, .1); R.toneMappingExposure = .8 + U.night.value * .75; if (W.signMat) W.signMat.emissiveIntensity = .05 + U.night.value * .4;
  envT?.dispose(); envT = pm.fromScene(envS, .02, 1, 5000); scene.environment = envT.texture; scene.environmentIntensity = .05 + day * .045; const f = new THREE.Color(0xaec3d6).lerp(new THREE.Color(0xe2b48c), gold * day * .55).multiplyScalar(.022 + day * .78); scene.fog.color.copy(f).multiplyScalar(1 + .75 * day * (1 - gold)); /* plein jour : brume claire, pas grise */ U.vCol.value.copy(scene.fog.color); sky.material.uniforms.nuit.value = day > .02 ? 0 : 1; scene.background = new THREE.Color(0x070b14); U.soleil.value.copy(S.moon ? new THREE.Vector3(.4, .8, .3).normalize() : d); U.cSoleil.value.copy(sun.color).multiplyScalar(sun.intensity); U.cCiel.value.copy(f).multiplyScalar(.9); rendu.amb.copy(f).multiplyScalar(.7); rendu.sol.copy(sun.color).multiplyScalar(sun.intensity * .13); S.brume = 1 + gold * 1.4; shadowDirty = 3; sp.setScalar(9e9); /* le soleil a tourné : l'ombre se recalcule même à l'arrêt */ $('#ho').value = `${String(h % 24 | 0).padStart(2, '0')}:${String(Math.round(h % 1 * 60)).padStart(2, '0')}`;
}
let rayonOmbre = 130, shadowDirty = 3, decorNeuf = false; const sp = new THREE.Vector3(9e9), sf = new THREE.Vector3();
function shadow(focus, half, dyn) {
  if (sp.distanceTo(focus) > half * .06 || Math.abs(half - sun.shadow.camera.right) > half * .12) { const t = half * 2 / sun.shadow.mapSize.x; sf.set(Math.round(focus.x / t) * t, focus.y, Math.round(focus.z / t) * t); sp.copy(focus); const c = sun.shadow.camera; c.left = c.bottom = -half; c.right = c.top = half; c.near = 10; c.far = 4200; c.updateProjectionMatrix(); sun.shadow.normalBias = half * .00055 + .03; sun.shadow.radius = Math.max(3, Math.min(8, .45 / t)); sun.target.position.copy(sf); const d = S.moon ? new THREE.Vector3(.4, .8, .3).normalize() : S.dir; sun.position.copy(sf).addScaledVector(d.y < .04 ? new THREE.Vector3(d.x, .04, d.z).normalize() : d, 2000); shadowDirty = 1; }
  if (shadowDirty > 0) { omb.fixe = true; shadowDirty = 0; } if (omb.fixe || dyn) R.shadowMap.needsUpdate = true;
}
/* finesse de la carte d'ombre (pixels) et rayon couvert autour du joueur (m) */
function ombresQ(n, r) { rayonOmbre = r; if (sun.shadow.mapSize.x !== n) { sun.shadow.mapSize.set(n, n); const m = sun.shadow.map; if (m) { m.depthTexture?.dispose(); m.dispose(); sun.shadow.map = null; } omb.oublie(); } sp.setScalar(9e9); shadowDirty = 3; }
/* ---------- modes ---------- */
const ctl = new MapControls(cam, cvs); ctl.enableDamping = true; ctl.dampingFactor = .09; ctl.minDistance = 6; ctl.maxDistance = 7000; ctl.maxPolarAngle = 1.54; ctl.zoomToCursor = true;
const K = {}; let mode = 'fly', traffic, frame = 0, busy = null, voitureSortie = false; const car = { x: 0, y: 0, z: 0, h: 0, v: 0, p: 0, r: 0, st: 0, e: null, gy: 0, vy: 0, vl: 0, w: 0, ad: 1, fr: false, cl: 0, ct: 0, cv: 0, feux: null, auto: false }, wk = { x: 0, y: 0, z: 0, yaw: 0, pitch: -.05 }; let ego, x1 = null;
/* voitures au choix : chacune est chargée à la première demande, puis gardée en mémoire. AVT, VOI : demi-empattement et demi-voie */
const GARAGE = { bmw: chargeBmw, mercedes: chargeMercedes, abarth: chargeAbarth, born: chargeBorn, polo: chargePolo, porsche: chargePorsche }, pretes = {}; let auto = 'bmw', AVT = 1.33, VOI = .777; try { auto = localStorage.getItem('voiture') || auto; } catch { } if (!GARAGE[auto]) auto = 'bmw';
const amene = id => pretes[id] ??= GARAGE[id]().then(async x => { x.id = id; conducteur.mesure(x); regroupe(x.me, x.retros?.flanc); x.me.add(socle(0, x.cote.l, x.cote.L + .05)); x.me.visible = false; vernis(x.mats.get('CarPaint') || x.mats.get('body')); if (R.compileAsync && traffic) await R.compileAsync(x.me, cam, scene).catch(() => { }); return x; }).catch(e => { delete pretes[id]; throw e; });
function installe(x) {
  if (x === x1) return; const v = ego?.visible, L = omb.autos.children, i = L.indexOf(ego); if (ego) { scene.remove(ego); ego.visible = false; } x1 = x; ego = conduite.me = x.me; ego.visible = !!v; scene.add(ego); if (i >= 0) L[i] = ego; else L.push(ego); AVT = x.cote.AV; VOI = x.cote.VOIE; son.genre(x.son); Object.assign(car, { L: x.cote.L, l: x.cote.l, m: x.cote.m });
  VUES[2].p = x.vues.capot; VUES[3].p = x.vues.conducteur; VUES[3].i = x.vues.i; VUES[3].f = x.vues.f; if (perso.couleur) x.setColor?.(perso.couleur); x.setPlaque?.({ pays: perso.pays, numero: perso.numero }); if (window.M) window.M.x1 = x;
}
const COULEURS = [['#e9ebec', 'Blanc'], ['#1a1d20', 'Noir'], ['#7a8086', 'Argent'], ['#404649', 'Gris'], ['#8c1317', 'Rouge'], ['#1e2d4a', 'Bleu nuit'], ['#2b4433', 'Vert sapin'], ['#c5a155', 'Doré']];
const perso = { couleur: null, pays: 'MC', numero: 'AS98' }; try { Object.assign(perso, JSON.parse(localStorage.getItem('perso') || '{}')); } catch { }
const sauvePerso = () => { try { localStorage.setItem('perso', JSON.stringify(perso)); } catch { } };
const majPlaques = () => x1?.setPlaque?.({ pays: perso.pays, numero: perso.numero });
/* dans le garage, chaque changement se voit : vague de peinture, plaque qui se retourne, plaque qui réagit à la frappe */
function teinte(net) { const a = x1 && garage?.teinte(x1); if (perso.couleur) x1?.setColor?.(perso.couleur); if (a && !net) garage.vague(x1, a); }
async function prendre(id) {
  auto = id; document.querySelectorAll('#gar input').forEach(b => b.checked = b.value === id); const J = [$('#jouer'), $('#g-jouer')].filter(Boolean); titreGarage(NOMS[id]); garage?.choisit(id); try { localStorage.setItem('voiture', id); } catch { }
  J.forEach(b => b.disabled = true); try { const x = await amene(id); if (auto === id) { installe(x); garage?.presente(id, x); } } catch (e) { console.warn('Modèle de la voiture indisponible :', e.message); if (auto === id) $('#gm2').textContent = 'Cette voiture n’a pas pu être chargée. Choisis-la à nouveau pour réessayer.'; if (auto === id && !x1) return; } if (auto === id) J.forEach(b => b.disabled = false);
}
/* écran d'accueil : la ville vue du large au petit matin, la caméra tourne lentement autour du port */
let accueil = false, tA = 0; const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
const orbite = () => { const a = .95 + Math.sin(tA * .035) * .75; return { p: posO.set(-60 + Math.sin(a) * 900, 205 + Math.sin(tA * .05) * 40, 60 + Math.cos(a) * 900), l: cibO.set(-60, 45, 60) }; }, posO = new THREE.Vector3(), cibO = new THREE.Vector3();
function survolAccueil(dt) { if (!calme) tA += dt; const o = orbite(); ctl.target.copy(o.l); cam.position.copy(o.p); cam.lookAt(ctl.target); S.focus = ctl.target; }
/* garage : bouton de l'accueil -> vol jusqu'à la porte -> salle (garage.js). Construit en arrière-plan peu après la ville */
let garage = null, garagePret = null; const NOMS = { bmw: 'BMW X1', mercedes: 'Mercedes Classe E', abarth: 'Abarth 500', born: 'Cupra Born', polo: 'Volkswagen Polo', porsche: 'Porsche 911 GT3' };
function voile(o, ms) { const e = $('#voile'); e.style.transitionDuration = ms + 'ms'; e.style.opacity = o; }
function titreGarage(nom) { const e = $('#g-nom'); if (!e || e.textContent === nom) return; e.textContent = nom; e.classList.remove('vient'); void e.offsetWidth; e.classList.add('vient'); }
const creerGarage = () => garagePret ??= (async () => {
  const g = creeGarage({ R, cam, scene, rendu, ctl, noms: Object.keys(GARAGE), y: ground(-64, 86.3).y, calme, voile, clic: on => { if (!son.estMuet()) son.clic(on); } }); garage = rendu.garage = g; g.range2 = () => { if (x1) scene.add(x1.me); }; await Promise.all([g.prepare(), x1 && g.compile(x1)]); g.chauffe(); if (x1 && !g.actif) g.chauffe(x1);
  g.entree = () => { const G = $('#garage'); G.classList.remove('vol'); $('#g-pan').inert = false; mesureGarage(); $('#gar input:checked')?.focus({ preventScroll: true }); for (const id of Object.keys(GARAGE)) if (id !== auto) setTimeout(() => garage === g && amene(id).then(async x => { if (id !== auto) { if (perso.couleur) x.setColor?.(perso.couleur); x.setPlaque?.({ pays: perso.pays, numero: perso.numero }); } await g.compile(x); if (garage !== g || !g.actif) return; if (!g.stand(id).x) g.chauffe(x); g.presente(id, x); }).catch(() => { }), 2600); };
  return g;
})().catch(e => { garagePret = null; throw e; });
function mesureGarage() {
  if (!garage) return;
  // Mesurer le panneau sans la translation de son animation d'entrée.
  const panneau = $('#g-pan'), droite = panneau.offsetLeft + panneau.offsetWidth;
  const enBas = droite + panneau.offsetLeft >= innerWidth;
  garage.E.libre = enBas ? { g: 0, b: innerHeight - panneau.offsetTop } : { g: droite, b: 0 };
}
async function ouvreGarage() {
  const b = $('#b-garage'); if (b.disabled) return; b.disabled = true; son.demarrer(); try { await creerGarage(); } catch (e) { console.warn('Garage indisponible :', e.message); b.disabled = false; return; } b.disabled = false; if (!accueil || garage.actif && garage.E.phase !== 'sortie') return;
  $('#load').classList.add('part'); $('#load').inert = true; const G = $('#garage'); G.hidden = false; G.classList.add('vol'); $('#g-pan').inert = true; ongletGarage('vehicule'); traffic.degage(-62, 95, 48); garage.ouvre(auto); if (x1) garage.presente(auto, x1); else prendre(auto); if (!garage.seul) $('#g-passer').focus({ preventScroll: true });
}
function fermeGarage() { if (garage?.E.phase !== 'dedans') return; garage.sort(orbite); $('#garage').hidden = true; setTimeout(() => { $('#load')?.classList.remove('part'); if ($('#load')) { $('#load').inert = false; $('#b-garage').focus({ preventScroll: true }); } }, calme ? 300 : 1500); }
function ongletGarage(o) {
  document.querySelectorAll('#g-onglets button').forEach(b => b.setAttribute('aria-pressed', b.dataset.o === o));
  for (const [k, id] of [['vehicule', '#gar'], ['couleur', '#col'], ['plaque', '#pla'], ['personnage', '#g-personnage']]) $(id).hidden = k !== o;
  garage.onglet(o);
  if (o === 'personnage') {
    $('#g-zoom').textContent = 'Voir le visage';
    montrePersonnage();
  } else titreGarage(NOMS[auto]);
  mesureGarage();
}
let demandePersonnage = 0;
async function montrePersonnage(choix) {
  const demande = ++demandePersonnage, info = $('#g-info');
  titreGarage((choix ?? heros.personnage).nom);
  info.textContent = 'Chargement…';
  const me = await ameneHeros(choix);
  if (demande !== demandePersonnage || garage?.E.onglet !== 'personnage' || garage.E.phase !== 'dedans' || $('#garage').hidden) return;
  const actif = heros.personnage, apercu = heros.apercu();
  document.querySelectorAll('#g-portraits input').forEach(b => b.checked = !!apercu && b.value === actif.id);
  titreGarage(actif.nom);
  info.textContent = me ? '' : 'Échec du chargement. Réessaie.';
  garage.presentePersonnage(apercu);
  mesureGarage();
}
function partGarage() { if (garage?.E.phase !== 'dedans' || !x1) return; $('#garage').hidden = true; pannes.repare(x1.id); son.demarrer(); garage.part(() => $('#jouer').onclick()); }
/* garage pendant la partie : depuis le menu pause, on entre directement dans la salle, la ville reste figée derrière ;
   « Retour au jeu » rend la partie telle quelle, « Prendre la route » répare et repart en voiture de l'endroit où l'on était */
let auGarage = null;
async function garageEnJeu() {
  const b = $('#pgar'); if (accueil || auGarage || !pause || !traffic || b.disabled || police.etat()) return; b.disabled = true; voile(1, 220); son.demarrer();
  auGarage = { p: cam.position.clone(), q: cam.quaternion.clone(), l: ctl.target.clone(), fov: cam.fov, x: x1 };
  const [g] = await Promise.all([creerGarage().catch(e => { console.warn('Garage indisponible :', e.message); return null; }), new Promise(f => setTimeout(f, 240))]); b.disabled = false;
  if (!g) { auGarage = null; voile(0, 300); return; }
  pause = false; $('#pause').hidden = true; $('#ui').hidden = true; $('#labels').hidden = true; son.joue(false, 0, false);
  const G = $('#garage'); G.hidden = false; G.classList.remove('vol'); $('#g-retour').lastChild.textContent = 'Retour au jeu'; $('#gm2').textContent = ''; ongletGarage('vehicule'); g.ouvre(auto, true); if (x1) g.presente(auto, x1); else prendre(auto); voile(0, 420);
}
function quitteGarageJeu(roule) {
  const g = garage, s = auGarage; if (!s || g?.E.phase !== 'dedans' || roule && !x1) return; $('#garage').hidden = true;
  const fin = () => {
    auGarage = null; cam.position.copy(s.p); cam.quaternion.copy(s.q); ctl.target.copy(s.l); cam.fov = s.fov; cam.updateProjectionMatrix(); $('#ui').inert = false; $('#ui').hidden = false; $('#labels').hidden = false; ctl.enabled = mode === 'fly';
    if (roule) setMode('drive', mode === 'drive' ? car : mode === 'walk' ? wk : ctl.target); else if (x1 !== s.x && mode === 'drive') poser(car.x, car.z);
    if (ego) { ego.visible = mode === 'drive' || voitureSortie; if (ego.visible) { ego.position.set(car.x, car.y + .02, car.z); ego.rotation.set(car.p, car.h, -car.r, 'YXZ'); } }
    if (mode === 'drive') son.demarrer(); camInit = coupe = true; shadowDirty = 3; document.activeElement?.blur?.();
  };
  if (roule) { pannes.repare(x1.id); son.demarrer(); g.part(fin); } else { voile(1, 260); setTimeout(() => { g.ferme(); fin(); voile(0, 420); }, 280); }
}
function quitteAccueil() { if (!accueil) return; accueil = false; if (garage) { if (garage.actif) garage.ferme(); garage.detruit(); garage = rendu.garage = null; garagePret = null; } $('#garage').hidden = true; const L = $('#load'); L.style.opacity = 0; L.inert = true; setTimeout(() => L.remove(), 520); $('#ui').hidden = false; $('#labels').hidden = false; setSun(20.25); cam.position.set(1150, 520, 900); ctl.target.set(80, 30, 60); ctl.enabled = true; ctl.update(); }
const HINT = { fly: 'Glisser : se déplacer · Clic droit : pivoter · Molette : zoomer · Échap : pause', drive: 'Flèches ou ZQSD · Espace : frein à main · H : klaxon · T : descendre · C : carte · V : caméra · N : morceau suivant · Échap : pause', walk: 'Flèches ou ZQSD · Maj : courir · Espace : sauter · Glisser : regarder · V : caméra · T près de la voiture : remonter · Échap : pause' };
let ht; const hint = s => { const e = $('#hint'); e.textContent = s; e.style.opacity = 1; clearTimeout(ht); ht = setTimeout(() => e.style.opacity = 0, 9000); };
const nearestRoad = (x, z, veh = 1) => { let b = null; for (const e of W.graph) if (!veh || e.c < 7 && !e.t) for (let i = 1; i < e.q.length; i++) { const q = e.q[i], d = (q[0] - x) ** 2 + (q[2] - z) ** 2; if (!b || d < b.d) b = { d, e, i }; } return b; };
function onRoad(x, z) { const n = nearestRoad(x, z), a = n.e.q[n.i - 1], b = n.e.q[n.i], h = Math.atan2(b[0] - a[0], b[2] - a[2]), o = n.e.o ? 0 : n.e.h * .5; return { x: b[0] - Math.cos(h) * o, y: b[1], z: b[2] + Math.sin(h) * o, h, e: n.e }; }
/* arrivée dans un quartier qui n'est pas encore en mémoire : écran voilé, voiture arrêtée, jusqu'à ce que les alentours soient là (9 s au plus) */
let arrivee = 0; const arrive = (x, y, z) => { if (accueil || arrivee || zones.enPlace(vA.set(x, y, z), 200)) return; arrivee = performance.now(); $('#voile p').hidden = false; voile(1, 0); };
const vA = new THREE.Vector3(), attend = loin => { if (!zones.enPlace(cam.position, 200) && performance.now() - arrivee < 9000) { zones.suivre(cam.position, loin, true); car.v = 0; return; } arrivee = 0; coupe = decorNeuf = true; voile(0, 350); setTimeout(() => arrivee || ($('#voile p').hidden = true), 360); };
const poser = (x, z) => { Object.assign(car, onRoad(x, z), { v: 0, st: 0, p: 0, r: 0, vy: 0, vl: 0, w: 0, ad: 1 }); car.gy = car.y; camInit = true; traffic?.degage(car.x, car.z); arrive(car.x, car.y, car.z); };
/* le personnage se charge en arrière-plan peu après la ville, ou dès qu'on veut marcher */
async function ameneHeros(choix) {
  try {
    const me = await heros.charge(choix);
    if (!me) return;
    const nouveau = !me.parent;
    if (nouveau) { scene.add(me); omb.autos.children.push(me); }
    if (nouveau || choix) {
      shadowDirty = 3;
      R.compileAsync?.(me, cam, scene).catch(e => console.warn('Préparation du personnage :', e.message));
    }
    return me;
  } catch (e) { console.warn('Personnage indisponible :', e.message); }
}
/* remonter : la voiture repart de l'endroit exact où elle est garée */
const presVoiture = () => mode === 'walk' && voitureSortie && Math.hypot(wk.x - car.x, wk.z - car.z) < 3.6 && Math.abs(wk.y - car.y) < 2;
function remonter() { const { x, y, z, h, e, gy } = car; setMode('drive', car); Object.assign(car, { x, y, z, h, e, gy }); camInit = true; }
/* où poser le personnage qui descend : côté conducteur, côté passager, derrière, devant ; le premier endroit où il tient en entier */
function placeSortie() { const cs = Math.cos(car.h), sn = Math.sin(car.h), DX = Math.sign(VUES[3].p?.[0] || 1) || 1, off = VOI + .9, lo = (car.L || 2.2) + .6, t = !!car.e?.t;
  for (const [x, z, h] of [[car.x + cs * DX * off, car.z - sn * DX * off, car.h + DX * Math.PI / 2], [car.x - cs * DX * off, car.z + sn * DX * off, car.h - DX * Math.PI / 2], [car.x - sn * lo, car.z - cs * lo, car.h + Math.PI], [car.x + sn * lo, car.z + cs * lo, car.h]]) { const g = heros.sortieLibre(x, z, car.y, t); if (g) return { x, y: g.y, z, h, e: g.e }; } return null; }
export function setMode(m, at) {
  const descend = m === 'walk' && (at === car || !at && mode === 'drive'), sortie = descend ? placeSortie() : null; if (descend && !sortie) { hint('Pas assez de place pour descendre ici'); return; }
  quitteAccueil(); police.arrete(); noir = 0; $('#noir').style.opacity = 0; son.sirene(null);
  const p = at || (mode === 'fly' ? ctl.target : mode === 'drive' ? car : wk); const sort = m === 'walk' && mode === 'drive'; if (m === 'drive') voitureSortie = false; else if (sort) voitureSortie = true; mode = m; busy = null; document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); hint(HINT[m]); $('#hud').hidden = m !== 'drive'; radio.enVoiture(m === 'drive'); ctl.enabled = m === 'fly'; ego.visible = m === 'drive' || voitureSortie; heros.montre(false); if (m === 'drive') { son.boite.n = 0; son.demarrer(); } else { x1?.eteindre(); son.joue(false, 0, false); } objectif();
  if (m === 'drive') { poser(p.x, p.z); } else if (m === 'walk') {
    let r;
    if (p === car) r = sortie;
    else r = onRoad(p.x, p.z);
    Object.assign(wk, { x: r.x, y: r.y, z: r.z, yaw: p === car ? car.h : r.h, pitch: -.16, e: r.e, saut: 0 }); heros.place(wk, r.h); coupe = true; ameneHeros(); if (p !== car) arrive(wk.x, wk.y, wk.z);
  } else { ctl.target.set(p.x, ground(p.x, p.z).y, p.z); const d = p === ctl.target ? 0 : 1; if (d) cam.position.set(p.x + 60, ctl.target.y + 110, p.z + 130); }
  shadowDirty = 3;
}
addEventListener('keydown', e => { if (accueil) { if (e.key === 'Escape' && garage?.actif) { e.preventDefault(); garage.E.phase === 'vol' ? garage.passe() : fermeGarage(); } return; } if (auGarage) { if (e.key === 'Escape' && !pause) { e.preventDefault(); quitteGarageJeu(false); } return; } if (pause) { if (e.code === 'Escape' || (e.key === 'p' || e.key === 'c' && onglet === 'carte' && !e.repeat && !e.target.closest?.('input,select,textarea')) && !e.metaKey && !e.ctrlKey) { e.preventDefault(); reprendre(); } return; } if (!e.repeat && !e.metaKey && !e.ctrlKey && traffic) { if (e.code === 'Escape' || e.key === 'p') { e.preventDefault(); return ouvrir(); } if (e.key === 'c') return ouvrir('carte'); } K[e.code] = true; if (mode === 'walk' && !e.repeat && !e.metaKey && !e.ctrlKey) { if (e.code === 'Space') wk.saut = .15; if (e.key === 'v') hint('Caméra : ' + heros.changeVue()); if (e.key === 't') { if (presVoiture()) remonter(); else hint(voitureSortie ? 'Rapproche-toi de la voiture pour remonter' : 'Choisis « Conduire » pour prendre la voiture ici'); return; } } if (e.code === 'KeyR' && mode === 'drive') depanne(); if (mode === 'drive' && !e.repeat && !e.metaKey && !e.ctrlKey) { const k = { KeyQ: -1, KeyE: 1, KeyX: 2, KeyL: 'feux', KeyK: 'route', KeyI: 'plafond' }[e.code]; if (k) commande(k); if (e.code === 'KeyH') son.appuie(); if (e.key === 'v') changeVue(); if (e.key === 'n') radio.suivant(); if (e.key === 'b') radio.basculer(); if (e.key === 't' && Math.abs(car.v) < 2) { setMode('walk', car); return; } if (e.key === 'm') { son.couper(!son.estMuet()); voyants(); } son.demarrer(); } if (/Arrow|Space/.test(e.code) && !e.target.closest?.('button,input')) e.preventDefault(); }); addEventListener('keyup', e => K[e.code] = false); addEventListener('blur', () => { for (const k in K) K[k] = false; });
const ax = (a, b) => (a.some(k => K[k]) ? 1 : 0) - (b.some(k => K[k]) ? 1 : 0), fwd = () => ax(['ArrowUp', 'KeyW'], ['ArrowDown', 'KeyS']), lat = () => ax(['ArrowRight', 'KeyD'], ['ArrowLeft', 'KeyA']);
let camInit = true, haut = 0; const cp = new THREE.Vector3(), camP = new THREE.Vector3(), ct = new THREE.Vector3();
/* clignotants (cl : -1 gauche, 1 droite, 2 détresse) et feux de croisement (feux : null = automatiques la nuit et en tunnel) */
const croisement = () => car.feux ?? car.auto, route = () => !!car.route && croisement(); /* feux de route : allument aussi les croisements, et leur rendent leur état en s'éteignant */
function commande(k) {
  if (k === 'son') { son.couper(!son.estMuet()); return voyants(); }
  if (k === 'plafond') { car.plafond = !car.plafond; son.clic(car.plafond); hint(car.plafond ? 'Lumière intérieure allumée' : 'Lumière intérieure éteinte'); return voyants(); }
  if (k === 'feux') { car.feux = !croisement(); car.route = false; } else if (k === 'route') { if (route()) { car.route = false; car.feux = car.avant; } else { car.avant = car.feux; car.feux = car.route = true; } } else { car.cl = car.cl === k ? 0 : k; car.ct = 0; car.cv = 0; } voyants();
}
function voyants() { const on = car.cl && car.ct % .7 < .37; for (const b of document.querySelectorAll('#cmd button')) { const k = b.dataset.k, a = k === 'son' ? !son.estMuet() : k === 'feux' ? croisement() : k === 'route' ? route() : k === 'plafond' ? !!car.plafond : car.cl === +k; b.setAttribute('aria-pressed', a); b.classList.toggle('lit', k === 'feux' || k === 'route' || k === 'son' || k === 'plafond' ? a : k === '2' ? car.cl === 2 && !!on : !!on && (car.cl === 2 || car.cl === +k)); } }
document.querySelectorAll('#cmd button').forEach(b => b.onclick = () => { const k = b.dataset.k; commande(/^[a-z]/.test(k) ? k : +k); b.blur(); }); 
let vu = '';
function eclairage(dt, dh, tunnel) {
  const auto = tunnel || U.night.value > .12; if (auto !== car.auto) { car.auto = auto; car.avant = null; if (!car.route || !auto) { car.feux = null; car.route = false; } }
  if (car.cl) { car.ct += dt; if (car.cl !== 2) { car.cv += -dh * car.cl; if (car.cv > .5 && Math.abs(car.st) < .06) car.cl = 0; } }      // retour automatique une fois le virage pris
  const on = car.ct % .7 < .37; if (car.cl && on !== car.bat) son.clic(on); car.bat = car.cl ? on : false; const cle = [car.cl, on, croisement(), route()].join(); if (cle !== vu) { vu = cle; voyants(); }
  return [route() ? 2 : croisement(), car.cl === -1 || car.cl === 2 ? on : null, car.cl > 0 ? on : null];
}
/* traces de gomme : anneau de 400 segments posés sur la chaussée */
const TR = (() => { const n = 400, g = new THREE.BufferGeometry(), P = new Float32Array(n * 12), A = new Float32Array(n * 4), I = new Uint16Array(n * 6); for (let i = 0; i < n; i++) I.set([0, 1, 2, 0, 2, 3].map(k => k + i * 4), i * 6); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('al', new THREE.BufferAttribute(A, 1)); g.setIndex(new THREE.BufferAttribute(I, 1)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: 'attribute float al;varying float a;void main(){a=al;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float a;void main(){gl_FragColor=vec4(.012,.012,.013,a);}' }), o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; return { n, g, P, A, o, i: 0, d: [null, null] }; })();
function traces(k, sn, cs, yd, yg) {
  [[VOI, yd], [-VOI, yg]].forEach(([s, y], q) => {
    if (k < .04) { TR.d[q] = null; return; } const x = car.x - sn * AVT - cs * s, z = car.z - cs * AVT + sn * s, d = TR.d[q], h = y + .03; if (!d) { TR.d[q] = { x, z, h, k }; return; } const dx = x - d.x, dz = z - d.z, l = Math.hypot(dx, dz); if (l < .22) return; if (l > 3) { TR.d[q] = { x, z, h, k }; return; }
    const px = dz / l * .11, pz = -dx / l * .11, a = d.c || [d.x + px, d.z + pz, d.x - px, d.z - pz], c = [x + px, z + pz, x - px, z - pz], i = TR.i++ % TR.n; TR.P.set([a[0], d.h, a[1], a[2], d.h, a[3], c[2], h, c[3], c[0], h, c[1]], i * 12); TR.A.set([d.k, d.k, k, k].map(v => Math.min(.62, .2 + v)), i * 4); TR.d[q] = { x, z, h, k, c }; TR.o.visible = TR.g.attributes.position.needsUpdate = TR.g.attributes.al.needsUpdate = true;
  });
}
/* caméras de conduite. d, h : recul et hauteur derrière la voiture (dT, hT dans les tunnels) ; p : caméra fixée à la caisse (gauche, haut, avant), i : inclinaison */
const VUES = [{ n: 'Proche', d: 5.5, h: 2.1, dT: 4.6, hT: 1.75 }, { n: 'Éloignée', d: 8.6, h: 3.1, dT: 5.4, hT: 2 }, { n: 'Capot', p: [0, 1.24, 1.02], i: -.07, f: 68 }, { n: 'Conducteur', p: [.37, 1.2, -.22], i: -.06, f: 72 }];
let vue = 0; try { vue = +localStorage.getItem('vue') || 0; } catch { } if (!VUES[vue]) vue = 0; const qv = new THREE.Quaternion(), ev = new THREE.Euler(0, 0, 0, 'YXZ');
function objectif() { const ds = mode === 'drive' && VUES[vue].n === 'Conducteur', fv = Math.max(VUES[vue].f || 0, 2 * Math.atan(Math.tan(37 * Math.PI / 180) / cam.aspect) * 180 / Math.PI); /* fenêtre étroite : champ élargi pour garder le rétroviseur gauche */ cam.fov = ds ? Math.min(80, fv) : mode === 'fly' ? 50 : mode === 'drive' && VUES[vue].f || 62; cam.near = mode === 'fly' ? .5 : mode === 'drive' && VUES[vue].p ? .06 : .15; cam.updateProjectionMatrix(); $('#bv').hidden = mode !== 'drive'; const b = !!x1?.bord && mode === 'drive' && VUES[vue].n === 'Conducteur'; $('#hud').classList.toggle('bord', b); $('#radar').classList.toggle('bord', b); }
function changeVue(n = vue + 1) { vue = (n + VUES.length) % VUES.length; try { localStorage.setItem('vue', vue); } catch { } camInit = true; objectif(); hint('Caméra : ' + VUES[vue].n + (vue === 3 ? ' · F, G ou souris glissée : regarder à gauche, à droite' : '')); }
/* regard du conducteur (y : gauche +, droite − ; x : haut, bas) : F et G tenues, ou souris glissée. Il revient devant dès qu'on relâche */
const rg = { y: 0, x: 0, sy: 0, sx: 0 }, dedans = () => mode === 'drive' && VUES[vue].n === 'Conducteur';
function regard(dt) { const s = (K.KeyF ? 1 : 0) - (K.KeyG ? 1 : 0), k = 1 - Math.exp(-dt * 9); if (!dn) rg.sy = rg.sx = 0; const y = s > 0 ? .98 : s < 0 ? -1.02 : rg.sy; rg.y += (y - rg.y) * k; rg.x += ((s ? -.05 : rg.sx) - rg.x) * k; }
/* reculer sur quelques mètres dans une rue à sens unique n'est pas rouler à contresens : le bandeau n'apparaît qu'au-delà de 20 m */
let wrRecul = 0; const wrP = { x: 0, z: 0 };
/* drift au frein à main : le volant commande l'angle de la voiture et la courbe. Trois valeurs : volant dans le virage, volant lâché, contre-braquage.
   angle : dérive visée (rad) ; tire : force vers l'intérieur du virage (m/s²) ; tour : rotation maximale de la trajectoire (rad/s) ; rappel : vitesse à laquelle l'angle visé est rejoint ;
   bascule : durée de contre-braquage (s) au bout de laquelle la glisse change de côté ; plus bref, il ne fait qu'élargir la courbe ;
   mord : dérive à partir de laquelle l'avant tire à fond (rad) ; braque : vivacité du volant ; tenue : vitesse que les gaz entretiennent en glisse (m/s) */
const DRIFT = { angle: [.72, .42, .17], tire: [20, 9, 3], tour: [1.4, .7, .2], bascule: 1, rappel: 3.2, mord: .18, braque: 9, tenue: 7.5 };
function drive(dt) {
  const f = noir > 0 ? 0 : fwd(), s = lat(), v = car.v; let a = f > 0 ? (v < 0 ? 14 : 6.5 * (1 - Math.min(1, v / 58))) : f < 0 ? (v > .3 ? -14 : -4 * (1 - Math.min(1, -v / 9))) : -Math.sign(v) * Math.min(Math.abs(v) / dt, 1.4); car.fr = f < 0 && v > .3;
  // frein à main : roues arrière bloquées. Il ralentit peu, mais l'arrière perd son adhérence (ad) et la voiture part en glisse
  const fm = !!K.Space, gl = Math.abs(car.vl); if (fm) a = Math.abs(v) < 4 && f <= 0 || Math.abs(v) < 1.5 ? -Math.sign(v) * Math.min(Math.abs(v) / dt, 9) : a * .35 - Math.sign(v) * 3.2 * (f > 0 && v > 0 ? 1 - Math.min(1, gl / 2.5) * (1 - Math.max(0, Math.min(1, (Math.hypot(v, gl) - DRIFT.tenue) / 6))) : 1); car.v += a * dt; if (fm && v > 4) car.dr = true; else if (car.ad >= 1 || v < 1) car.dr = false; if (car.dr) car.cm = .8; else if (car.co && (car.cm -= dt) <= 0) car.co = 0;      // le côté de la glisse reste en mémoire un instant : tirer le frein à main par à-coups ne la renverse pas
  car.ad = fm && Math.abs(v) > 4 ? Math.max(0, car.ad - dt * 7) : Math.min(1, car.ad + dt * (gl > 1.5 ? f > 0 ? .55 : 1.1 : 2.6)); if (car.ad >= 1 && gl < .12) car.vl = 0; const lim = .68 / (1 + Math.abs(v) * .115 + v * v * .0006); car.st += (s * lim - car.st) * Math.min(1, dt * (car.ad < 1 ? DRIFT.braque : 5)); const glisse = car.ad < 1 || car.vl !== 0, beta = glisse ? Math.atan2(car.vl, Math.max(2, Math.abs(car.v))) : 0; let dh = -car.v * Math.tan(car.st) / (2 * AVT) * dt;
  if (glisse) {
    const V = Math.hypot(car.v, car.vl), ad = 3.4 + 22 * car.ad * car.ad, d = car.dr && car.v > 1 && V > 2; let cible = dh / dt * (1 + 1.1 * (1 - car.ad)) - Math.sin(beta) * (1.5 + 5 * car.ad + 3.2 * Math.max(0, Math.abs(beta) - .75)), t = 0;      // lacet après un choc : l'arrière libre pivote, le rappel vers la trajectoire le retient
    if (d) {      // drift : car.co = côté de la glisse, gardé en mémoire, u = volant (1 dans le virage, 0 lâché, −1 contre-braqué). Le nez suit la trajectoire, décalé de l'angle voulu ; au relâchement il revient dessus
      if (!car.co) { car.co = s ? -s : Math.abs(beta) > .07 ? Math.sign(beta) : 0; car.cb = 0; } car.cb = s && s === car.co ? car.cb + dt : 0; if (car.cb > DRIFT.bascule) { car.co = -s; car.cb = 0; }
      const cote = car.co, u = Math.max(-1, Math.min(1, -car.st / lim * cote)), D = L => u > 0 ? L[1] + (L[0] - L[1]) * u : L[1] + (L[1] - L[2]) * u;
      t = Math.min(D(DRIFT.tour), D(DRIFT.tire) * (f > 0 ? 1 : f < 0 ? .15 : .55) / V) * (1 - car.ad) * Math.min(1, Math.abs(beta) / DRIFT.mord);
      const w = Math.sign(beta) * (t + Math.min(ad, 8) * Math.cos(beta) / V * Math.min(1, Math.abs(beta) / DRIFT.mord)) + DRIFT.rappel * (cote * D(DRIFT.angle) * (fm ? 1 : f > 0 && u > 0 ? .6 * u : 0) - beta); cible = w + (cible - w) * car.ad;
    }
    car.w += (Math.max(-2.6, Math.min(2.6, cible)) - car.w) * Math.min(1, dt * ((d ? 8 : 3.5) + 9 * car.ad)); dh = car.w * dt; const c = Math.cos(dh), q = Math.sin(dh), v0 = car.v, l0 = car.vl; car.v = v0 * c - l0 * q; car.vl = l0 * c + v0 * q;
    if (t) { const b = Math.atan2(car.vl, car.v), n = b - Math.sign(b) * Math.min(Math.abs(b), t * dt); car.v = V * Math.cos(n); car.vl = V * Math.sin(n); }      // l'avant et les gaz tirent la voiture vers l'intérieur : la trajectoire suit le virage
    const fl = Math.min(Math.abs(car.vl), ad * dt); car.vl -= Math.sign(car.vl) * fl; car.v += Math.sign(car.v) * fl * Math.abs(Math.sin(beta)) * (f > 0 ? .8 : .3);
  } else car.w = dh / dt; car.h += dh;
  const sn = Math.sin(car.h), cs = Math.cos(car.h), sg = Math.sign(car.v) || 1, on = car.e; let nx = car.x + (sn * car.v - cs * car.vl) * dt, nz = car.z + (cs * car.v + sn * car.vl) * dt, pied = false;
  // panneau, lampadaire, borne ou balise : de face il arrête la voiture ; sur le flanc il la repousse et la freine
  for (let i = 0; i < 3 && !pied; i++) { const q = caisseHit(nx, nz, car.h, car.y); if (!q) break; const cote = Math.sign(q.v) || 1, u0 = (q.p[0] - car.x) * sn + (q.p[1] - car.z) * cs, face = 2.15 + q.p[3] - Math.abs(u0) <= .001 && q.pv > .15; if (face || -car.vl * cote > 1.5) { pied = true; break; } const e = Math.min(q.pv + .002, .3), X = nx - cs * cote * e, Z = nz + sn * cote * e; if (!on && blocked(X, Z)) break; nx = X; nz = Z; car.v *= 1 - Math.min(.5, dt * 1.5); if (-car.vl * cote > 0) car.vl = 0; }
  let g = ground(nx, nz, car.gy); const tip = ground(nx + sn * 2 * sg, nz + cs * 2 * sg, car.gy);
  const cab = radars.heurte(car, nx, nz), coin = s => { const X = nx + sn * 1.7 * sg - cs * s, Z = nz + cs * 1.7 * sg + sn * s; return grilleHit(X, Z, car.y, .2) || poteauHit(X, Z, car.y, .15); }, bh = barrHit(nx + sn * 1.6 * sg, nz + cs * 1.6 * sg, car.y) || coin(.75) || coin(-.75), wall = parking.heurte(nx,nz,car.h,car.gy,on) || pied || cab || bh || !g.e && (on?.t || blocked(nx + sn * 2.2 * sg, nz + cs * 2.2 * sg) && !tip.e || Math.abs(car.vl) > .8 && blocked(nx - cs * 1.1 * Math.sign(car.vl), nz + sn * 1.1 * Math.sign(car.vl))), st = !g.e && (g.y - car.gy > .9 || tip.y - car.gy > 1.7 || car.gy - g.y > .6 || !tip.e && car.gy - tip.y > 1.7);      // dernier cas : bord d'un trottoir ou d'un mur au-dessus du vide, on ne tombe pas sur la route d'en dessous
 
  if (wall || st) { const c = Math.hypot(car.v, car.vl); pannes.choc(c, car.v < 0 || Math.abs(car.vl) > Math.abs(car.v)); gros(c, null) || son.choc(c * .8); car.v *= -.15; car.vl *= -.2; car.w = 0; g = ground(car.x, car.z, car.gy); }
  else { car.x = nx; car.z = nz; if (g.e?.t && g.d > g.h + g.tr - 1) { dansTunnel(car, car.gy, 1); car.v *= 1 - .6 * dt; } car.e = g.e; }
  // quatre roues sur la chaussée, caisse portée par une suspension amortie
  const sol = Math.abs(g.y - car.gy) < .6 ? car.gy : g.y;      // une roue au-dessus du vide reste à la hauteur de la voiture
  const wh = (f, s) => { const x = car.x + sn * f - cs * s, z = car.z + cs * f + sn * s, w = ground(x, z, car.gy); return Math.abs(w.y - sol) < .6 ? w.y : sol; }, a1 = wh(AVT, VOI), a2 = wh(AVT, -VOI), b1 = wh(-AVT, VOI), b2 = wh(-AVT, -VOI), ty = (a1 + a2 + b1 + b2) / 4, dp = Math.max(-.45, Math.min(.45, -Math.atan2(a1 + a2 - b1 - b2, 4 * AVT))), dr = Math.max(-.3, Math.min(.3, Math.atan2(a1 + b1 - a2 - b2, 4 * VOI)));
  car.gy = ty; if (camInit || Math.abs(ty - car.y) > 1.5) { car.y = ty; car.vy = 0; car.p = dp; car.r = dr; } const n = Math.max(1, Math.ceil(dt / .012)), q = dt / n, vt = -Math.tan(dp) * car.v; for (let i = 0; i < n; i++) { car.vy += ((ty - car.y) * 110 + (vt - car.vy) * 19) * q; car.y += car.vy * q; } car.y = Math.max(ty - .07, Math.min(ty + .16, car.y)); car.p += (dp - car.p) * (1 - Math.exp(-dt * 8)); car.r += (dr + Math.max(-.05, Math.min(.05, car.w * car.v * .006)) - car.r) * (1 - Math.exp(-dt * 8));
  ego.position.set(car.x, car.y + .02, car.z); ego.rotation.set(car.p, car.h, -car.r, 'YXZ'); if (fm && Math.abs(car.v) < 1.5) ego.rotation.z -= son.boite.charge * Math.min(1, son.boite.regime / 6000) * .014; /* moteur qui monte dans les tours : la caisse se couche un peu sous le couple, et tressaute au rupteur */ x1?.maj(car, dt, car.fr, ...eclairage(dt, dh, !!g.e?.t), [a1 + .012, a2 + .012, b1 + .012, b2 + .012], fm && Math.abs(car.v) > .5);
  const gliss = Math.min(1, Math.max(0, Math.hypot(car.vl, fm && Math.abs(car.v) > 4 ? 2.5 : 0) - 1.2) / 5); traces(gliss, sn, cs, b1, b2); son.regime(dt, car.v, f !== 0 && !(f < 0 && car.v > .3), fm); son.joue(true, gliss * .8, !!g.e?.t); son.klaxon(K.KeyH);
  // caméra : derrière la voiture ; en tunnel elle reste entre les parois et sous le plafond
  const hc = car.h - beta * .55, sC = Math.sin(hc), cC = Math.cos(hc), T = !!g.e?.t; const vu_ = VUES[vue].p ? VUES[0] : VUES[vue]; let D = T ? vu_.dT : vu_.d; { const p = police.etat(), d = p ? Math.hypot(p.x - car.x + sC * D, p.z - car.z + cC * D) : 99, k = T ? 0 : Math.max(0, Math.min(1, (6 - d) / 2.5)); haut += (k * Math.max(0, 3.9 - vu_.h) - haut) * (1 - Math.exp(-dt * 4)); } /* fourgon juste derrière : la caméra passe au-dessus */ const up = (T ? vu_.hT : vu_.h) + haut; if (T && !g.e?.parking) for (; D > 2.4; D -= .7) { const m = { x: car.x - sC * D * .55, z: car.z - cC * D * .55 }, x0 = m.x, z0 = m.z; dansTunnel(m, car.gy, .3); if (Math.hypot(m.x - x0, m.z - z0) < .05) break; }
  cp.set(car.x - sC * D, car.y + up + Math.tan(car.p) * D * .7, car.z - cC * D); if (camInit) camP.copy(cp); else { const k = 1 - Math.exp(-dt * Math.max(9, Math.abs(car.v) / 4.7)); /* au-delà de 150 km/h, la caméra ne se laisse plus distancer */ camP.x += (cp.x - camP.x) * k; camP.z += (cp.z - camP.z) * k; camP.y += (cp.y - camP.y) * (1 - Math.exp(-dt * 5)); } camInit = false;
  if (g.e?.parking) parking.camera(car,camP); else { const b = dansTunnel(camP, car.gy, .75), y = b ? b.y : groundH(camP.x, camP.z); if (b?.e.t) camP.y = Math.min(Math.max(camP.y, y + 1.1), y + 3.7); else if (b || !T && y < car.y + 6) camP.y = Math.max(camP.y, y + 1); } cam.position.copy(camP); ct.set(car.x + sC * 5, car.y + 1.1 - Math.tan(car.p) * 5, car.z + cC * 5); cam.lookAt(ct); if (VUES[vue].p) { const u = VUES[vue]; if (vue === 3) regard(dt); cam.position.fromArray(u.p).applyQuaternion(ego.quaternion).add(ego.position); cam.quaternion.copy(ego.quaternion).multiply(qv.setFromEuler(ev.set(u.i + (vue === 3 ? rg.x : 0), Math.PI - car.st * .3 + (vue === 3 ? rg.y : 0), 0))); } under = T; S.focus = ego.position;
  cadran.maj(car.v, g.e?.v, son.boite, fm, dt); if (radars.controle(car, cadran.limite(), traffic.me.visible ? traffic.C : [])) { son.flash(); coupe = true; police.alerte(car); } son.ralenti(radars.cine()); const al = x1 && pannes.maj(dt, x1.id, { v: car.v, gaz: f !== 0 && !(f < 0 && car.v > .3), frein: fm, libre: !radars.cine() && noir <= 0 }), V = pannes.voyants(); /* frein à main tiré : le carillon reprend dès qu'il a fini */ if ((pannes.rappel(dt, car.v, cadran.limite()) || fm) && !al && son.libre()) son.carillon(CARILLON[x1?.id], 0); if (al) { hint(al.texte); son.carillon(CARILLON[x1.id], al.grave ? 2 : 1); } cadran.voyants(V, pannes.abimee()); x1?.bord?.(car, son.boite, fm, dt, VUES[vue].n === 'Conducteur', { limite: cadran.limite(), rue: $('#st').textContent, feux: route() ? 2 : croisement(), pannes: V }); if (frame % 6 === 0) { const e = g.e; $('#st').textContent = e ? e.n || (e.t ? 'Tunnel' : 'Voie sans nom') : 'Hors chaussée'; if (e) { const d = g.tx * Math.sin(car.h) + g.tz * Math.cos(car.h), contre = e.o && d * Math.sign(car.v || 1) < -.5 && Math.abs(car.v) > 1.5; wrRecul = contre && car.v < 0 ? wrRecul + Math.min(5, Math.hypot(car.x - wrP.x, car.z - wrP.z)) : 0; $('#wr').hidden = !(contre && (car.v > 0 || wrRecul > 20)); } else { $('#wr').hidden = true; wrRecul = 0; } wrP.x = car.x; wrP.z = car.z; }
}
/* à grande vitesse, l'image est découpée en pas d'un mètre environ : la voiture ne peut pas sauter par-dessus un mur */
function roule(dt) { const n = Math.max(1, Math.min(6, Math.ceil(Math.hypot(car.v, car.vl) * dt / 1.1))); for (let i = 0; i < n; i++) drive(dt / n); }
let under = false, coupe = false;
/* choc violent : lance le ralenti (radars.js) avec un bruit de tôle plus grave */
/* poursuite : chocs avec le fourgon, sirène, arrestation (écran noir, puis la voiture repart à l'arrêt) */
let noir = 0; function poursuite(dt, reel) {
  if (police.chargee() && !omb.autos.children.includes(police.chargee())) { const m = police.chargee(); scene.add(m); omb.autos.children.push(m); }
  const r = police.maj(dt, reel, car, traffic, cam); if (r?.choc > .5) { heurt(r.choc, police.etat()); r.choc > 1 && gros(r.choc, police.etat()) || son.choc(r.choc); } if (r) { ego.position.x = car.x; ego.position.z = car.z; } if (r?.arret) { noir = 3.4; if (radars.accident(car, 0, police.etat(), traffic.me.visible ? traffic.C : [], camP, true)) { coupe = true; radars.filme(cam, car); } }
  if (noir > 0) { noir -= reel; car.v *= Math.exp(-reel * 6); $('#noir').style.opacity = noir > 1.6 ? 0 : noir > .7 ? Math.min(1, (1.6 - noir) / .5) : Math.max(0, noir / .5); if (noir < .8 && police.enCours()) { police.arrete(); poser(car.x, car.z); } if (noir <= 0) $('#noir').style.opacity = 0; }
  son.sirene(police.ecoute(cam, car));
}
/* pannes (pannes.js) : choc contre un autre véhicule, par l'avant s'il est devant nous ; dépannage : la voiture repart réparée, au milieu de sa voie */
const heurt = (v, o) => pannes.choc(v, !o || (o.x - car.x) * Math.sin(car.h) + (o.z - car.z) * Math.cos(car.h) < car.L * .7);
function depanne() { const a = pannes.abimee(); poser(car.x, car.z); pannes.repare(); son.silence(); if (a) hint('Voiture réparée'); } $('#pannes').onclick = e => { e.currentTarget.blur(); if (mode === 'drive' && !pause && pannes.abimee()) depanne(); };
const CARILLON = { bmw: 'bmw', born: 'vw', polo: 'vw', porsche: 'porsche' };
function gros(v, o) { if (!radars.accident(car, v, o, traffic.me.visible ? traffic.C : [], camP)) return false; coupe = true; son.choc(v, true); radars.filme(cam, car); return true; }
const fo = new THREE.Vector3(); function walk(dt) {
  // appui gardé un court instant : un saut demandé juste avant de toucher le sol part quand même
  wk.saut = Math.max(0, (wk.saut || 0) - dt); const L = traffic.me.visible ? traffic.C : [], n = L.length ? L.concat(voitureSortie ? car : []) : voitureSortie ? [car] : [], avant = wk.saut > 0, dq = Math.min(dt, .05), g = heros.maj(wk, dq, fwd(), lat(), !!(K.ShiftLeft || K.ShiftRight), avant, n, traffic.boites); if (heros.etat.elan || !heros.etat.sol) wk.saut = 0;
  heros.camera(cam, wk, dq, coupe); parking.camera(wk,cam.position); under = !!g.e?.t; S.focus = fo.set(wk.x, wk.y + 1, wk.z);
}
function fly(dt) { const f = fwd(), s = lat(); if (f || s) { busy = null; const d = new THREE.Vector3(); cam.getWorldDirection(d); d.y = 0; d.normalize(); const k = Math.max(20, cam.position.distanceTo(ctl.target)) * .8 * dt, r = new THREE.Vector3(-d.z, 0, d.x), m = d.multiplyScalar(f * k).addScaledVector(r, s * k); cam.position.add(m); ctl.target.add(m); } if (busy) { busy.t = Math.min(1, busy.t + dt / busy.d); const e = busy.t < .5 ? 4 * busy.t ** 3 : 1 - (-2 * busy.t + 2) ** 3 / 2; cam.position.lerpVectors(busy.a, busy.b, e); cam.position.y += Math.sin(e * Math.PI) * busy.arc; ctl.target.lerpVectors(busy.c, busy.e, e); if (busy.t >= 1) busy = null; } ctl.update(); const m = groundH(cam.position.x, cam.position.z) + 1.5; if (U.xray.value < .5 && cam.position.y < m) cam.position.y = m; under = false; S.focus = ctl.target; }
export function goto(p, t, d = 2.4) { if (mode !== 'fly') setMode('fly'); const b = new THREE.Vector3(...p), e = new THREE.Vector3(...t), L = cam.position.distanceTo(b); if (matchMedia('(prefers-reduced-motion:reduce)').matches || d === 0) { cam.position.copy(b); ctl.target.copy(e); ctl.update(); return; } busy = { a: cam.position.clone(), b, c: ctl.target.clone(), e, t: 0, d, arc: Math.min(400, L * .12) }; }
const see = (x, y, z, r = 160) => goto([x + r * .55, y + r * .62, z + r * .85], [x, y, z]);
let dn = false; cvs.addEventListener('pointerdown', e => { dn = true; busy = null; if (mode === 'walk' || dedans() || garage?.actif) cvs.setPointerCapture(e.pointerId); document.activeElement?.blur?.(); }); cvs.addEventListener('pointermove', e => { if (accueil || auGarage) { if (dn && e.buttons) garage?.tourne(e.movementX * .009); return; } if (dedans() && dn && e.buttons) { rg.sy = Math.max(-1.9, Math.min(1.9, rg.sy - e.movementX * .004)); rg.sx = Math.max(-.6, Math.min(.5, rg.sx - e.movementY * .003)); } if (mode === 'walk' && dn && e.buttons) { wk.yaw -= e.movementX * .004; wk.pitch = Math.max(-1.2, Math.min(.75, wk.pitch - e.movementY * .004)); } }); for (const n of ['pointerup', 'pointercancel']) cvs.addEventListener(n, () => { dn = false; });
/* ---------- noms ---------- */
let LAB = [];
const FAM = [['Palais Princier', 7.42036, 43.73143], ['Cathédrale', 7.42263, 43.73033], ['Musée océanographique', 7.42543, 43.73087], ['Casino de Monte-Carlo', 7.42802, 43.73916], ['Hôtel de Paris', 7.42720, 43.73905], ['Port Hercule', 7.42560, 43.73490], ['Port de Fontvieille', 7.42050, 43.72930], ['Stade Louis II', 7.41547, 43.72755], ['Épingle du Fairmont', 7.42990, 43.74050], ['Grimaldi Forum', 7.43185, 43.74396], ['Mareterra', 7.43330, 43.74190], ['Plage du Larvotto', 7.43427, 43.74593], ['Tour Odéon', 7.43022, 43.74795], ['Jardin exotique', 7.41382, 43.73131], ['Gare de Monaco', 7.41960, 43.73850], ['Sainte-Dévote', 7.42092, 43.73752], ['Beausoleil', 7.4236, 43.7427], ['Cap-d’Ail', 7.4055, 43.7235], ['Monte-Carlo Country Club', 7.44151, 43.75217], ['La Turbie', 7.4010, 43.7455]];
/* approximation affine lon/lat -> Lambert-93 local, calée sur trois points */
const ll = (lo, la) => { const u = lo - 7.424, v = la - 43.738; const E = 1056276.88 + u * 80448.2 - v * 6223, N = 6303202.56 + u * 4517.1 + v * 110955.3; return [E - 1056400, 6303200 - N]; };
function placeNoms() {
  LAB.push({ n: 'Parking du Casino', ...parking.acces, y: 43.1 }); for (const [n, a, b] of FAM) { const [x, z] = ll(a, b); LAB.push({ n, x, z, y: groundH(x, z) }); }
  const box = $('#labels'); LAB.forEach(l => { let top = l.y; for (const m of W.meta) if (Math.hypot(m.x - l.x, m.y - l.z) < 45) top = Math.max(top, m.z + m.h); l.y = Math.min(top, l.y + 60) + 14; l.el = document.createElement('span'); l.el.textContent = l.n; l.el.hidden = true; box.append(l.el); });
}
let noms = true; const lv = new THREE.Vector3(), fw = new THREE.Vector3(); function labels() { cam.getWorldDirection(fw); const w = innerWidth, h = innerHeight, used = []; const O = LAB.map(l => { lv.set(l.x, l.y, l.z); l.d = lv.distanceTo(cam.position); l.fr = lv.clone().sub(cam.position).dot(fw) > 1; lv.project(cam); l.sx = (lv.x + 1) / 2 * w; l.sy = (1 - lv.y) / 2 * h; l.ok = noms && mode === 'fly' && !U.xray.value && l.fr && l.d > 70 && l.d < 3800 && l.sx > -60 && l.sx < w + 60 && l.sy > 0 && l.sy < h; return l; }).sort((a, b) => a.d - b.d); for (const l of O) { const W2 = l.n.length * 7.5 + 12; if (l.ok) for (const u of used) if (Math.abs(u.x - l.sx) < (u.w + W2) / 2 && Math.abs(u.y - l.sy) < 20) { l.ok = false; break; } if (l.ok) { used.push({ x: l.sx, y: l.sy, w: W2 }); l.el.style.transform = `translate(${l.sx}px,${l.sy}px) translate(-50%,-100%)`; l.el.style.opacity = Math.min(1, (3800 - l.d) / 700); } l.el.hidden = !l.ok; } }
/* ---------- menu Pause : carte, réglages, commandes, sources. Le jeu est figé tant qu'il est ouvert ---------- */
let pause = false, onglet = 'carte', retour = null, GC = null, ips = false; const T0 = [...document.querySelectorAll('.tabs button')];
const moi = () => mode === 'drive' ? { x: car.x, y: car.y, z: car.z, h: car.h } : mode === 'walk' ? { x: wk.x, y: wk.y, z: wk.z, h: wk.yaw } : (cam.getWorldDirection(fw), { x: ctl.target.x, y: undefined, z: ctl.target.z, h: Math.atan2(fw.x, fw.z) });
const image = () => { if (pause) { step(1e-4); son.joue(false, 0, false); } };
function itineraire() { const b = carte.gps.but, t = carte.gps.trajet; $('#gt').hidden = $('#ge').hidden = !b; $('#gi').textContent = !b ? 'Clique sur la carte pour tracer un itinéraire.' : carte.gps.attente ? 'Calcul de l’itinéraire…' : t ? 'Itinéraire : ' + (carte.gps.reste < 950 ? Math.round(carte.gps.reste / 10) * 10 + ' m' : (carte.gps.reste / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' km') : 'Aucune route ne mène à cet endroit.'; }
function montre(n) {
  onglet = n; for (const b of T0) { const o = b.id === 't-' + n; b.setAttribute('aria-selected', o); b.tabIndex = o ? 0 : -1; $('#' + b.getAttribute('aria-controls')).hidden = !o; } $('#pause').classList.toggle('clair', n === 'reglages' || n === 'graphismes' || n === 'radio'); $('#labels').hidden = n !== 'reglages' && n !== 'graphismes' && pause;
  if (n === 'carte') { GC ??= carte.grande($('#gc'), moi, itineraire); itineraire(); GC.centre(); } if (n === 'sources' && !$('#v-sources').firstChild) fetch('sources.html').then(r => { if (!r.ok) throw Error(r.status); return r.text(); }).then(t => $('#v-sources').innerHTML = t).catch(() => $('#v-sources').textContent = 'Les sources n’ont pas pu être chargées. Recharge la page pour réessayer.');
}
function ouvrir(n = onglet) { if (pause) return; retour = document.activeElement; pause = true; for (const k in K) K[k] = false; busy = null; ctl.enabled = false; son.joue(false, 0, false); $('#sn').checked = !son.estMuet(); { const c = !!police.etat(); $('#pgar').disabled = c; $('#pgar').title = c ? 'Garage fermé pendant une poursuite' : 'Changer de personnage, de voiture, de couleur ou de plaque'; } $('#ui').inert = true; $('#pause').hidden = false; montre(n); $('#t-' + n).focus({ preventScroll: true }); }
function reprendre() { if (!pause || auGarage) return; pause = false; $('#pause').hidden = true; $('#labels').hidden = false; $('#ui').inert = false; ctl.enabled = mode === 'fly'; G.t = []; if (retour?.id === 'bp') retour.focus({ preventScroll: true }); else document.activeElement?.blur?.(); }
T0.forEach((b, i) => { b.onclick = () => montre(b.id.slice(2)); b.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const c = T0[(i + d + T0.length) % T0.length]; montre(c.id.slice(2)); c.focus(); }; });
for (const p of heros.PERSONNAGES) {
  const label = document.createElement('label'), radio = document.createElement('input');
  radio.type = 'radio'; radio.name = 'personnage'; radio.value = p.id; radio.checked = p === heros.personnage;
  radio.onclick = () => montrePersonnage(p);
  const portrait = new Image(), nom = document.createElement('span');
  portrait.alt = ''; portrait.src = './modeles/portraits/' + p.id + '.webp'; nom.textContent = p.nom;
  label.append(radio, portrait, nom);
  $('#g-portraits').append(label);
}
$('#g-zoom').onclick = () => {
  garage.E.visage = !garage.E.visage;
  $('#g-zoom').textContent = garage.E.visage ? 'Voir en entier' : 'Voir le visage';
};
document.querySelectorAll('#gar input').forEach(b => { b.checked = b.value === auto; b.onchange = () => { $('#gm2').textContent = ''; prendre(b.value); }; });
{ const C = $('#cols'); COULEURS.forEach(([hex, nom]) => { const b = document.createElement('button'); b.type = 'button'; b.title = nom; b.setAttribute('aria-label', 'Couleur ' + nom); b.style.background = hex; b.dataset.hex = hex; b.setAttribute('aria-pressed', hex === perso.couleur); b.onclick = () => { if (hex === perso.couleur) return; perso.couleur = hex; $('#colp').value = hex; document.querySelectorAll('#cols button').forEach(o => o.setAttribute('aria-pressed', o.dataset.hex === hex)); teinte(); sauvePerso(); }; C.append(b); }); $('#colp').value = perso.couleur || '#9a9da0'; $('#colp').oninput = e => { perso.couleur = e.target.value; document.querySelectorAll('#cols button').forEach(o => o.setAttribute('aria-pressed', false)); teinte(true); sauvePerso(); }; }
{ const H = { MC: 'ex. AS98 — 2 lettres puis 2 chiffres', F: 'ex. FN-235-VJ — 2 lettres · 3 chiffres · 2 lettres' }, DEF = { MC: 'AS98', F: 'FN-235-VJ' }, N = $('#plan'), B = $('#plah b'); const maj = () => { document.querySelectorAll('input[name=pays]').forEach(r => r.checked = r.value === perso.pays); N.value = perso.numero || DEF[perso.pays]; B.textContent = H[perso.pays]; N.maxLength = perso.pays === 'F' ? 11 : 6; }; maj(); document.querySelectorAll('input[name=pays]').forEach(r => r.onchange = () => { perso.pays = r.value; perso.numero = DEF[r.value]; maj(); garage?.actif ? garage.retourne(majPlaques) : majPlaques(); sauvePerso(); }); N.oninput = () => { perso.numero = N.value.toUpperCase().slice(0, N.maxLength); N.value = perso.numero; majPlaques(); garage?.frappe(); sauvePerso(); }; }
$('#b-garage').onclick = ouvreGarage; $('#g-retour').onclick = () => auGarage ? quitteGarageJeu(false) : fermeGarage(); $('#pgar').onclick = garageEnJeu; $('#g-passer').onclick = () => garage?.passe(); $('#g-jouer').onclick = () => auGarage ? quitteGarageJeu(true) : partGarage(); document.querySelectorAll('#g-onglets button').forEach(b => b.onclick = () => ongletGarage(b.dataset.o)); titreGarage(NOMS[auto]);
 $('#jouer').onclick = () => { setMode('drive', { x: -300, z: 420 }); document.activeElement?.blur(); }; $('#visiter').onclick = () => setMode('fly', ctl.target); $('#bp').onclick = () => ouvrir(); $('#bv').onclick = () => { changeVue(); $('#bv').blur(); }; $('#radar').onclick = () => ouvrir('carte'); $('#rep').onclick = reprendre; $('#ge').onclick = () => { carte.viser(null); itineraire(); GC.demande(); }; $('#gm').onclick = () => GC.centre(Math.max(GC.V.k, 1)); $('#g1').onclick = () => GC.zoom(1.5); $('#g0').onclick = () => GC.zoom(1 / 1.5);
$('#gt').onclick = () => { const b = carte.gps.but; carte.viser(null); if (mode === 'fly') { const y = groundH(b.x, b.z); goto([b.x + 72, y + 80, b.z + 110], [b.x, y, b.z], 0); } else setMode(mode, b); GC.demande(); reprendre(); };
$('#pause').addEventListener('keydown', e => { if (e.key !== 'Tab') return; const L = [...$('#pause').querySelectorAll('button,input,select,canvas[tabindex],[tabindex="0"]')].filter(x => x.offsetParent && x.tabIndex >= 0), a = L[0], z = L.at(-1); if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } });
document.querySelectorAll('#modes button').forEach(b => b.onclick = () => { setMode(b.dataset.m); b.blur(); }); $('#hr').oninput = e => { setSun(+e.target.value); image(); }; $('#sn').onchange = e => { son.couper(!e.target.checked); voyants(); }; W.want = {};
document.querySelectorAll('[data-l]').forEach(c => c.onchange = () => { const l = c.dataset.l, v = c.checked; W.want[l] = v; if (l === 'ips') { ips = v; $('#ips').hidden = !v; } else if (l === 'trafic') traffic.me.visible = v; else if (l === 'noms') noms = v; else if (l === 'police') { police.reglage.on = v; if (!v) police.arrete(); } else if (l === 'ralenti') radars.reglage.accidents = v; else if (l === 'xray') { setXray(v); traffic.me.visible = W.want.trafic !== false; } else W.layers[l].visible = v; shadowDirty = 3; image(); });
const vb = new THREE.Vector2(); function size() { const w = innerWidth, h = innerHeight; R.setSize(w, h, false); cam.aspect = w / h; if (ego) objectif(); else cam.updateProjectionMatrix(); const b = R.getDrawingBufferSize(vb); rendu.size(b.x, b.y, rendu.lissage ?? (pr >= 1.35 ? 2 : 4)); }
let pr = 0; const ratio = v => { v = Math.min(devicePixelRatio, v); if (Math.abs(v - pr) > .01) { pr = v; R.setPixelRatio(v); size(); } };
let mer = true; addEventListener('resize', () => { size(); mesureGarage(); image(); });
/* ---------- boucle ---------- */
/* fluidité : la définition de l'image s'ajuste pour tenir 60 images par seconde. Elle remonte par essais espacés, de plus en plus rares s'ils échouent. */
const dirA = new THREE.Vector3(), posA = new THREE.Vector3(9e9), G = { t: [], cible: 1.6, min: .85, qmin: .5, essai: 0, attente: 8, avant: 0, bride: false, doute: null };
function regule(ms, t) {
  if (ms > 70) return void (G.t = []);      // onglet en arrière-plan ou chargement : mesure sans valeur
  G.t.push(ms); if (G.t.length < 50) return; const T = G.t.sort((a, b) => a - b), m = T.slice(5, 45).reduce((a, b) => a + b) / 40; G.t = []; ema = m;
  /* Sur batterie faible, le navigateur bride l'affichage à 30 images par seconde : baisser la définition n'y change rien.
     Si la cadence reste collée à 33,3 ms après deux baisses, on rend sa netteté à l'image et on vise 30. */
  if (G.bride && m < 25) G.bride = false;
  const cale = !G.bride && Math.abs(m - 33.3) < .8 && T[44] - T[5] < 4;
  if (!cale) G.doute = null;
  else if (!G.essai) {
    G.doute ??= { pr, q, n: 0 };
    if (G.doute.n >= 2 || G.doute.n && pr <= G.min + .01) { const d = G.doute; G.bride = true; G.doute = null; q = d.q; ratio(d.pr); G.dernier = t; return; }
    G.doute.n++;
  }
  if (m > (G.bride ? 36 : 18)) { if (G.essai) { G.attente = Math.min(120, G.attente * 2.5); G.essai = 0; ratio(G.avant); } else if (pr > G.min + .01) ratio(Math.max(G.min, pr * Math.max(.75, Math.min(.92, (G.bride ? 32 : 16) / m)))); else q = Math.max(G.qmin, q - .15); G.dernier = t; }
  else { if (G.essai) { G.essai = 0; G.dernier = t; } if (t - (G.dernier || 0) > G.attente * 1000) { if (q < 1) q = Math.min(1, q + .15); else if (pr < Math.min(devicePixelRatio, G.cible) - .02) { G.avant = pr; G.essai = 1; ratio(pr * 1.12); } G.dernier = t; } }
}
/* tout ce qui roule, dans un tableau gardé d'une image à l'autre */
const RL = [], roulants = () => { if (mode === 'fly') return traffic.C; RL.length = 0; RL.push(car); const C = traffic.C, p = police.etat(); for (let i = 0; i < C.length; i++) RL.push(C[i]); if (p) RL.push(p); return RL; };
let nI = 0, tI = 0, last = 0, ema = 16, q = 1; export function step(reel) {
  const dt = radars.temps(reel, mode === 'drive'); if (radars.finie()) { camInit = coupe = true; objectif(); } U.time.value += dt; frame++; tickLevantes(dt, roulants()); auGarage && garage?.actif ? (garage.anime(dt), S.focus = ctl.target) : mode === 'drive' ? roule(dt) : mode === 'walk' ? walk(dt) : accueil ? garage?.actif ? (tA += calme ? 0 : dt, garage.anime(dt), S.focus = ctl.target) : survolAccueil(dt) : fly(dt); if (garage?.seul) { cam.updateMatrixWorld(); coupe = true; rendu.portee = 130; rendu.rho = 0; rendu.ray = .5; rendu.render(false); return; } radars.filme(cam, car); if (G.nu) return; const f = S.focus, dist = mode === 'fly' ? cam.position.distanceTo(ctl.target) : 0; if (traffic.me.visible) { traffic.ego = mode === 'drive' ? car : mode === 'walk' ? wk : null; const pas = Math.min(dt, .06); if (mode === 'drive') { const c = traffic.percute(car, pas), b = traffic.bruit || 0; traffic.bruit = 0; if (c) heurt(c, traffic.heurtee); if (c || b) c && gros(c, traffic.heurtee) || son.choc(Math.max(c, b * .5)); if (c) { ego.position.x = car.x; ego.position.z = car.z; } } traffic.police = mode === 'walk' && voitureSortie ? car : police.etat(); /* à pied : le trafic freine devant le personnage et derrière la voiture garée */ traffic.update(Math.min(dt, .06), U.time.value, f, mode === 'fly' ? Math.min(1500, Math.max(420, dist * 1.3)) : 420); } if (mode === 'drive') poursuite(dt, reel); laveur.anime(dt, { car, x1, present: !accueil && !!ego?.visible, conduit: mode === 'drive', dedans: mode === 'drive' && VUES[vue].n === 'Conducteur', cam, R, dit: hint }); douane.anime(dt, { cam, R, cible: accueil ? null : mode === 'drive' ? car : mode === 'walk' ? wk : null, ombres: omb.autos.children }); tickFeux(U.time.value);
  parking.anime(dt, mode === 'walk' ? wk : car, cam.position); cam.updateMatrixWorld(); const loin = brume.regle(sky, scene.fog, { mode, dist, y: cam.position.y, under, xray: W.xray, dt, net: frame < 4 || coupe }); U.vInv.value = 1 / loin; { const d = zones.suivre(cam.position, loin, false, busy && mode === 'fly' ? { p: busy.b, R: brume.enVol(busy.b.distanceTo(busy.e), busy.b.y) } : null, (13 - charge) * .5); if (d < rendu.portee * 1.4) decorNeuf = true; if (arrivee) attend(loin); if (zones.etat.perimee) { zones.etat.perimee = false; hint('La carte a été mise à jour : recharge la page.'); } if (decorNeuf && frame % 12 === 0) { decorNeuf = false; shadowDirty = 1; } } /* décor arrivé dans la zone d'ombre */ if (frame % 8 === 0 || frame < 4) lod(cam, q * detail(loin)); if (frame % 4 === 0 || coupe) toits.suivre(cam.position, loin, frame < 4 || coupe, q); herbe.suivre(cam.position, !under && !W.xray); trier(cam, q, under, frame < 4 || coupe, loin); coupe = false; cam.getWorldDirection(fw); if (frame % 6 === 0 || frame < 4 || W.arbresNeufs || fw.dot(dirA) < .985 || cam.position.distanceToSquared(posA) > 100) { dirA.copy(fw); posA.copy(cam.position); arbresProches(cam, q, masque); } cabin.intensity = under ? 26 : 0; if (under) cabin.position.set(f.x, f.y + (mode === 'drive' ? 3.6 : 1.5), f.z); radars.eclaire(cabin, U.night.value); police.eclaire(cabin, under); const half = mode === 'fly' ? Math.min(1500, Math.max(110, dist * .85)) : rayonOmbre; shadow(f, half, frame % 2 === 0 && dist < 500); if (frame % 15 === 1) mer = mode === 'fly' || !under && voitMer(cam, fw, loin); rendu.portee = half; rendu.rho = (S.brume || 1) * (mode === 'fly' ? .13 : .3) / half * (under ? .5 : 1); rendu.ray = mode === 'fly' ? Math.min(9, Math.max(1.3, dist * .012)) : mode === 'walk' ? .45 : 1.3; { const spd = mode === 'drive' && rendu.flou ? Math.abs(car.v) : 0, f = mode === 'drive' ? fwd() : 0, base = Math.max(0, (spd - 16) / 50), fac = f > 0 ? 1.55 : f < 0 ? .25 : .8, mbT = Math.min(.045, base * fac * .08), u = rendu.mC.uniforms.mblur; u.value += (mbT - u.value) * (1 - Math.exp(-dt * (mbT > u.value ? 4.5 : 6.5))); } if (traffic.me.visible) traffic.range(cam); casino.reflet(R, scene, cam, [0, 0, 5, 2][qualite.Q.reflets]); { const e = S.dir.y, H = THREE.MathUtils.smoothstep; rendu.mC.uniforms.heure.value.set((1 - H(e, .03, .42)) * H(e, -.09, .06), U.night.value); } /* étalonnage : part de soleil bas, part de nuit */ eclaireHabitacle(dt); conducteur.maj(x1, car, dt, mode === 'drive' && !(auGarage && garage?.actif), dedans() && !radars.cine(), U.night.value, radars.lueur(), radars.cine()); son.aideRecul(recul.radar(car, mode === 'drive' && !radars.cine(), traffic, police.etat())); if (x1) recul.rendre(R, scene, x1, car.v < -.3, mode === 'drive' && VUES[vue].n === 'Conducteur'); rendu.render(mer); radars.cliche(cvs); if (mode === 'drive' && VUES[vue].n === 'Conducteur' && x1?.retros && !radars.cine()) retros.rendre(R, scene, ego, cam, x1.retros); if (frame % 2 === 0 || pause) labels(); const m = moi(); if (mode !== 'fly') carte.suivre(m, U.time.value); carte.radar($('#radar'), m.x, m.z, m.h, mode === 'drive' ? car.v : 0, dt);
}
let charge = 5;      // ms de calcul par image, en moyenne : ce qui reste sert à installer la ville (zones.js)
function loop(t) { requestAnimationFrame(loop); const dt = Math.min(.1, (t - last) / 1000 || .016); last = t; if (document.hidden || pause) return; if (ips) { nI++; if (t - tI > 500) { $('#ips').textContent = Math.round(nI * 1000 / (t - tI)) + ' fps'; nI = 0; tI = t; } } if (frame > 200) regule(dt * 1000, t); const t0 = performance.now(); step(dt); charge += (performance.now() - t0 - charge) * .1; }
/* qualité graphique (qualite.js) : appliquée avant le chargement, puis une fois la ville et le trafic en place */
const QC = { R, rendu, G, ombres: ombresQ, trafic: () => traffic, taille: () => { if (!QC.pret) return; Object.assign(G, { t: [], essai: 0, attente: 8, doute: null }); q = 1; const v = Math.min(devicePixelRatio, G.cible); if (Math.abs(v - pr) > .01) ratio(v); else size(); } };
/* menu ouvert : le jeu est figé, mais l'image derrière montre le réglage choisi, le temps que les morceaux de ville manquants arrivent */
let fin = 0, tour = 0; function apercu() { coupe = true; image(); fin = performance.now() + 8000; tour ||= requestAnimationFrame(suite); }
let vus = 0; function suite() { tour = 0; if (!pause || performance.now() > fin) return void (vus = 0); if (frame % 2) decorNeuf = true; image(); if (zones.manque(cam.position, brume.portee()).length) vus = 0; else if (++vus > 24) return void (vus = 0); tour = requestAnimationFrame(suite); }
qualite.applique(QC); QC.pret = true; ratio(G.cible); qualite.menu($('#qn'), $('#ql'), $('#qd'), apercu); try {
  const pTr = chargeModeles().catch(e => { console.warn('Modèles du trafic indisponibles :', e.message); return null; }), pX1 = amene(auto).catch(e => { console.warn('Modèle de la voiture indisponible :', e.message); return null; });
  await load(R, p => { $('#lb').style.width = Math.min(100, p * 100) + '%'; if (p > .97) $('#lt').textContent = 'Construction de la scène…'; }, (o => ({ p: o.p.clone(), R: brume.enVol(o.p.distanceTo(o.l), o.p.y) }))(orbite())); indexRoads(); radars.poser(); traffic = new Traffic(qualite.MAX_TRAFIC, U, await pTr); traffic.cam = cam; traffic.gares = douane.saisies(traffic.G.length); parking.installe(scene,traffic); scene.add(traffic.me, TR.o); qualite.applique(); voyants(); scene.add(phare, phare.target); omb.autos.children.push(traffic.me); { const x = await pX1; if (x) installe(x); else { ego = new THREE.Mesh(carGeo(), carMat(U)); ego.material.color.set(0xb5121b); ego.castShadow = true; ego.add(socle(0)); ego.visible = false; scene.add(ego); omb.autos.children.push(ego); } } await casino.charge().catch(e => console.warn('Place du Casino indisponible :', e.message)); await toits.charge().catch(e => console.warn('Équipement des toits indisponible :', e.message)); await herbe.charge().catch(e => console.warn('Pelouses indisponibles :', e.message)); laveur.installe(scene); douane.installe(scene); W.layers.place?.traverse(o => { if (o.geometry && !o.isInstancedMesh) compacte(o.geometry); }); preparer(); unePasse(scene); W.layers.mer.children.forEach(m => m.userData.d = 3000); placeNoms(); radio.charger().catch(e => console.warn('Radio indisponible :', e.message)); carte.charger(LAB).catch(e => console.warn('Carte indisponible :', e.message)); setSun(6.9); accueil = true; ctl.enabled = false; $('#labels').hidden = true; step(.016); $('#load').classList.add('pret'); $('#aj').hidden = false; $('#jouer').focus({ preventScroll: true }); window.M = { W, x1, conducteur, son, laveur, cam, ctl, goto, see, setMode, setSun, step, car, wk, R, scene, U, traffic, carte, radio, changeVue, VUES, prendre, retros, radars, police, heros, bloque: blocked, ouvrir, reprendre, ll, ground, key: K, rendu, poser, camP, omb, trier, masque, brume, zones, toits, herbe, qualite, G, get garage() { return garage; }, stats: () => ({ ema, q, pr, tri: R.info.render.triangles, calls: R.info.render.calls }) }; requestAnimationFrame(loop); setTimeout(() => police.charge().then(f => R.compileAsync?.(f.me, cam, scene)).catch(e => console.warn('Police indisponible :', e.message)), 2500); setTimeout(async () => { for (const o of [ego, traffic.me, ...scene.children]) { if (o) await R.compileAsync(o).catch(() => { }); await new Promise(f => setTimeout(f, 30)); } }, 300); /* toutes les matières prêtes d'avance : un quartier qui arrive ne fait pas de pause */ setTimeout(ameneHeros, 1200); setTimeout(() => accueil && creerGarage().catch(e => console.warn('Garage indisponible :', e.message)), 600);
} catch (e) { console.error(e); $('#lt').textContent = 'Le chargement a échoué : ' + e.message; }
