/* Radars automatiques et ralentis : cabines au bord des routes, contrôle de la vitesse, flash, puis séquence au ralenti (la caméra se fige devant la
   voiture, zoome et s'incline) et cliché. Les six radars « relevés » viennent d'OpenStreetMap ; les autres sont placés pour le jeu. */
import * as THREE from 'three';
import W, { groundH, blocked } from './world.js';
import { roadsAt, ground } from './traffic.js';
const JEU = [['Boulevard Albert 1er', -334, 252], ['Boulevard Albert 1er', -287, 480], ["Avenue d'Ostende", -166, 87], ['Boulevard des Moulins', 3, -315], ['Boulevard Princesse Charlotte', -315, -125], ['Boulevard du Larvotto', 637, -1139], ['Avenue Princesse Grace', 1153, -1486], ['Boulevard du Jardin Exotique', -932, 640], ['Boulevard Rainier III', -658, 395], ['Avenue de Fontvieille', -824, 1054], ["Boulevard d'Italie", 903, -1461]];
/* violent : force du choc, en m/s, qui déclenche le ralenti d'accident ; repos : secondes avant le suivant.
   marge : km/h tolérés au-dessus de la limite ; duree : séquence, en secondes réelles ; recul : distance caméra-voiture au départ */
export const reglage = { on: true, marge: 5, duree: 2.6, recul: 10.5, accidents: true, violent: 10, repos: 9 };
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches, $ = s => document.querySelector(s), borne = (v, a, b) => Math.max(a, Math.min(b, v));
/* ---------- pose : sur le trottoir, hors de toute chaussée, à l'écart des murs, des arbres et des poteaux ---------- */
function place(nom, X, Z, gene) {
  gene = gene.filter(g => Math.abs(g[0] - X) < 110 && Math.abs(g[1] - Z) < 110);      // un emplacement est à moins de 70 m du lieu, plus la largeur de la rue
  let b = null; for (const e of W.graph) {
    if (e.t || e.n !== nom) continue; for (let i = 1; i < e.q.length; i++) {
      const p = e.q[i - 1], q = e.q[i], D = Math.hypot(q[0] - X, q[2] - Z); if (D > 70) continue; const l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1, dx = (q[0] - p[0]) / l, dz = (q[2] - p[2]) / l;
      for (const s of [1, -1]) for (const m of [.75, 1.1, 1.5]) { const x = q[0] - dz * s * (q[3] + m), z = q[2] + dx * s * (q[3] + m), y = groundH(x, z), c = D + m * 6 + (s < 0 ? 6 : 0); if (b && c >= b.c || Math.abs(y - q[1]) > .5 || blocked(x, z) || blocked(x + .6, z) || blocked(x - .6, z) || blocked(x, z + .6) || blocked(x, z - .6) || roadsAt(x, z, .55).some(r => Math.abs(r.y - y) < 4) || gene.some(g => Math.hypot(g[0] - x, g[1] - z) < 1.3)) continue; b = { c, x, y, z, dx, dz, h: q[3], nom }; }
    }
  } return b;
}
function cabine() {
  const P = [], N = [], C = [], c = new THREE.Color(), met = (g, h) => { g = g.index ? g.toNonIndexed() : g; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); c.set(h); for (let i = 0; i < g.attributes.position.count; i++) C.push(c.r, c.g, c.b); }, bx = (w, h, d, y, z = 0) => new THREE.BoxGeometry(w, h, d).translate(0, y + h / 2, z);
  met(bx(.74, .22, .74, 0), 0x9b9a94); met(bx(.46, 1.4, .46, .2), 0x8b9195); met(bx(.475, .13, .475, 1.12), 0xf0b21c); met(bx(.475, .13, .475, 1.36), 0xf0b21c); met(bx(.56, .86, .56, 1.6), 0x14171a); met(bx(.62, .07, .62, 2.46), 0x8b9195);
  for (const s of [0, Math.PI]) { met(bx(.36, .2, .02, 2.18, .285).rotateY(s), 0xdfe6ea); met(new THREE.RingGeometry(.1, .14, 24).translate(0, 1.9, .286).rotateY(s), 0x9aa1a6); met(new THREE.CircleGeometry(.1, 24).translate(0, 1.9, .285).rotateY(s), 0x243447); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
export function poser() {
  const gene = W.signs.filter(s => s.k !== 'RADAR' && s.k !== 'TUNNEL').map(s => [s.p[0], s.p[2]]); for (const T of W.treeT) { for (const m of T.m) { const n = m.instanceMatrix; for (let i = 0; i < n.count; i++) gene.push([n.array[i * 16 + 12], n.array[i * 16 + 14]]); } }
  const L = []; for (const s of W.signs) if (s.k === 'RADAR') { const [x, y, z] = s.p, r = roadsAt(x, z, 9).filter(r => !r.e.t && Math.abs(r.y - y) < 4).sort((a, b) => (a.e.c > 5) - (b.e.c > 5) || a.d - a.h - b.d + b.h)[0]; if (r) L.push({ x, y, z, dx: r.tx, dz: r.tz, h: r.h, nom: r.e.n, vrai: true }); }
  for (const [n, x, z] of JEU) { const r = place(n, x, z, gene); if (r) L.push(r); else console.warn('Radar sans emplacement :', n); }
  const g = new THREE.Group(); g.name = 'radars'; W.layers.radars = g; W.group.add(g); const m = new THREE.InstancedMesh(cabine(), new THREE.MeshStandardMaterial({ name: 'radar', vertexColors: true, roughness: .42, metalness: .1 }), L.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), H = new THREE.Vector3(0, 1, 0), un = new THREE.Vector3(1, 1, 1);
  L.forEach((r, i) => { r.pret = true; m.setMatrixAt(i, M.compose(new THREE.Vector3(r.x, r.y - .05, r.z), q.setFromAxisAngle(H, Math.atan2(r.dx, r.dz)), un)); }); m.computeBoundingSphere(); m.castShadow = m.receiveShadow = true; g.add(m); W.radars = L; return L;
}
const actifs = () => reglage.on && W.layers.radars?.visible ? W.radars : [];
/* la cabine arrête la voiture : vrai si la caisse, déplacée en (x, z), la touche en s'en approchant */
export function heurte(car, x, z) { for (const r of actifs()) { const a = r.x - x, b = r.z - z; if (Math.abs(a) > 5 || Math.abs(b) > 5 || Math.abs(r.y - car.y) > 3) continue; const s = Math.sin(car.h), c = Math.cos(car.h); if (Math.abs(a * s + b * c) < (car.L || 2.2) + .25 && Math.abs(a * c - b * s) < (car.l || .9) + .25 && Math.hypot(a, b) < Math.hypot(r.x - car.x, r.z - car.z)) return true; } return false; }
/* ---------- contrôle, à chaque image de conduite ---------- */
let S = null, fin = false, reprise = 1, billet = 0, repos = 0; const F = { t: 9 };
export const cine = () => !!S;
/* éclair en cours, de 0 à 1 */ export const lueur = () => S?.r ? eclat() : 0;
export function controle(car, limite, C = []) {
  const k = Math.round(Math.abs(car.v) * 3.6), sg = Math.sign(car.v) || 1, vx = Math.sin(car.h) * sg, vz = Math.cos(car.h) * sg; let pris = null;
  for (const r of actifs()) {
    const a = car.x - r.x, b = car.z - r.z, d = Math.hypot(a, b); if (d > 70) { r.pret = true; continue; } if (!r.pret || S || car.e?.t || Math.abs(car.y - r.y) > 5.5) continue;
    const c = vx * r.dx + vz * r.dz, s = (a * r.dx + b * r.dz) * Math.sign(c), l = Math.abs(a * r.dz - b * r.dx); if (Math.abs(c) < .6 || s < -17 || s > -8 || l > r.h * 2 + 3) continue; if (k > limite + reglage.marge) { r.pret = false; pris = r; }
  } if (!pris) return false;
  S = { t: 0, r: pris, duree: reglage.duree, k, limite, cap: Math.atan2(vx, vz), lent: borne(4 / (Math.abs(car.v) * reglage.duree), .025, .16), p: point(car, vx, vz, pris, C), photo: false, nom: $('#st').textContent || pris.nom }; F.t = 0; $('#ui').classList.add('cine'); $('#pv').hidden = true; return true;
}
/* où figer la caméra : devant la voiture, d'abord du côté du radar, sans mur ni véhicule entre les deux */
function point(car, vx, vz, r, C) {
  const cote = Math.sign((r.x - car.x) * -vz + (r.z - car.z) * vx) || 1; let secours = null; for (const D of [reglage.recul, 8.5, 7]) for (const l of [2.7 * cote, 3.6 * cote, -2.7 * cote, 1.6 * cote, -1.6 * cote]) {
    const x = car.x + vx * D - vz * l, z = car.z + vz * D + vx * l, g = ground(x, z, car.y).y, p = new THREE.Vector3(x, Math.max(g + .75, car.y + .55), z); secours ??= p.clone().setY(p.y + 1.6); let ok = ![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => blocked(x + a, z + b)) && Math.abs(g - car.y) < 1.6 && Math.hypot(r.x - x, r.z - z) > 1.3;
    for (let t = .35; t < 1 && ok; t += .13) { const u = car.x + (x - car.x) * t, w = car.z + (z - car.z) * t; if (blocked(u, w) || C.some(c => c.e && Math.abs(c.y - car.y) < 3 && Math.hypot(c.x - u, c.z - w) < 2.3)) ok = false; } if (ok && !C.some(c => c.e && Math.abs(c.y - car.y) < 3 && Math.hypot(c.x - x, c.z - z) < 2.9)) return p;
  } return secours;
}
/* gros accident : même ralenti, filmé de côté. v : violence en m/s ; o : véhicule percuté, s'il y en a un ; libre : caméra de conduite,
   gardée telle quelle si rien n'est dégagé autour ; arret : même plan pour une arrestation, sans secousse */
export function accident(car, v, o, C, libre, arret) {
  if (S || !arret && (repos > 0 || !reglage.on || !reglage.accidents || v < reglage.violent)) return false; const tun = !!car.e?.t, ox = o ? (car.x + o.x) / 2 : car.x, oz = o ? (car.z + o.z) / 2 : car.z; let p = null;
  for (const D of [8, 6.5, 9.5]) for (const a of [1.15, -1.15, 1.9, -1.9, .7, -.7, 2.6, -2.6]) {
    if (p) break; const h = car.h + a, x = ox + Math.sin(h) * D, z = oz + Math.cos(h) * D, g = ground(x, z, car.y); if (tun !== !!g.e?.t || Math.abs(g.y - car.y) > 1.8) continue; let ok = ![[0, 0], [.8, 0], [-.8, 0], [0, .8], [0, -.8]].some(([a, b]) => blocked(x + a, z + b));
    for (let t = .25; t < 1 && ok; t += .15) { const u = ox + (x - ox) * t, w = oz + (z - oz) * t; if (blocked(u, w) && !tun || tun && !ground(u, w, car.y).e?.t) ok = false; } if (ok && !C.some(c => c.e && c !== o && Math.abs(c.y - car.y) < 3 && Math.hypot(c.x - x, c.z - z) < 3.4)) p = new THREE.Vector3(x, Math.max(g.y + 1.05, car.y + .8), z);
  }
  S = { t: 0, choc: !arret, duree: 2.3, lent: borne(8 / (Math.hypot(car.v, car.vl) * 2.3), .05, .2), p: p || libre.clone(), o }; repos = S.duree + reglage.repos; $('#ui').classList.add('cine'); return true;
}
/* temps du jeu pour dt secondes réelles : presque arrêté pendant la séquence, puis relancé en un tiers de seconde */
export function temps(dt, conduite) {
  F.t += dt; repos -= dt; if (billet > 0 && (billet -= dt) <= 0) $('#pv').classList.remove('vu'); if (S && !conduite) { arret(); billet = 0; $('#pv').classList.remove('vu'); }
  const e = F.t < 2 ? eclat() : 0; $('#flash').style.opacity = (e * (calme ? .3 : .8)).toFixed(3); if (!S) { reprise = Math.min(1, reprise + dt * 3); return dt * reprise; } S.t += dt; if (S.t > S.duree) { reprise = .2; arret(); fin = true; } return dt * (S ? S.lent : .2);
}
const eclat = () => { const c = t => t < 0 ? 0 : Math.exp(-t * 9); return calme ? c(F.t) : Math.max(c(F.t), c(F.t - .4) * .75); };
function arret() { S = null; $('#ui').classList.remove('cine'); }
/* vrai une seule fois, quand la caméra de conduite doit reprendre la main */
export const finie = () => fin && !(fin = false);
const but = new THREE.Vector3(), vise = new THREE.Vector3(), rou = new THREE.Quaternion(), Zz = new THREE.Vector3(0, 0, 1);
export function filme(cam, car) {
  if (!S) return; const u = borne(S.t / S.duree, 0, 1), z = calme ? .5 : 1 - (1 - u) ** 2.2; cam.position.copy(S.p); but.set(car.x, car.y + .72, car.z); if (S.o) but.lerp(vise.set(S.o.x, S.o.y + .7, S.o.z), .4); if (S.choc && !calme) { const a = .07 * Math.exp(-S.t * 5); cam.position.x += Math.sin(S.t * 71) * a; cam.position.y += Math.sin(S.t * 93) * a; } cam.lookAt(but); cam.quaternion.multiply(rou.setFromAxisAngle(Zz, calme ? 0 : .11 * z)); cam.near = .15; cam.fov = Math.min(74, (54 - 21 * z) * Math.max(1, 1.25 / cam.aspect)); cam.updateProjectionMatrix();
}
/* éclair du radar sur la rue : emprunte la lampe des tunnels, éteinte le reste du temps */
const BL = new THREE.Color(0xf4f8ff), TU = new THREE.Color(0xffe2b8); export function eclaire(l, nuit) { const e = S?.r ? eclat() : 0; if (e < .01) { l.color.copy(TU); return; } l.color.copy(BL); l.intensity = e * (900 - 650 * nuit); l.position.set((S.r.x + S.p.x) / 2, Math.max(S.r.y, S.p.y) + 2.2, (S.r.z + S.p.z) / 2); }
/* cliché : l'image affichée, recadrée sur la voiture, à prendre juste après le rendu */
export function cliche(cv) {
  if (!S?.r || S.photo || S.t < .85) return; S.photo = true; const c = $('#pv canvas'), g = c.getContext('2d'), w = Math.min(cv.width * .8, cv.height * .52 * 1.6), h = w / 1.6; g.filter = 'grayscale(1) contrast(1.25) brightness(1.15)'; g.drawImage(cv, (cv.width - w) / 2, (cv.height - h) / 2, w, h, 0, 0, c.width, c.height);
  $('#pvv').textContent = `Flashé à ${S.k} km/h`; $('#pvl').textContent = `Limite : ${S.limite} km/h`; $('#pvr').textContent = S.nom; $('#pv').hidden = false; void c.offsetWidth; $('#pv').classList.add('vu'); billet = 6;
}
