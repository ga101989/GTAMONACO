/* Le personnage choisi, assis au volant de la voiture conduite. Il a son propre squelette (celui du piéton reste libre) et il est accroché
   à la caisse : il la suit donc partout, y compris dans les ralentis. Le corps est posé une fois par voiture ; à chaque image, seuls
   la tête, les bras et les mains bougent. Les mains suivent la jante, puis la lâchent l'une après l'autre pour se replacer. */
import * as THREE from 'three';
import { clone } from './vendor/SkeletonUtils.js';
import { modele } from './personnage.js';
/* recul du buste, en radians ; bras : distance épaule-jante visée ; lache : angle au-delà duquel une main se replace ; duree : temps du geste ;
   vitre : opacité des vitres pendant un ralenti ; jour, jourDedans, nuit, nuitCine (ralenti de nuit), flash : lumière propre du personnage */
export const REGLAGE = { dos: .33, bras: .5, lache: 1.05, duree: .2, vitre: .16, jour: .3, jourDedans: .06, nuit: .015, nuitCine: .14, flash: .8 };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), X = V(1, 0, 0), DEMULT = 8;
const borne = (v, a, b) => Math.max(a, Math.min(b, v)), doux = t => t * t * (3 - 2 * t);

/* Jante du volant, mesurée sur ses sommets avant que lots.js ne regroupe les pièces : rayon et avancée du tube à chaque angle.
   Angle 0 = côté gauche du conducteur (+x), positif vers le haut. */
export function mesure(x) {
  const c = x.volant.position, n = x.axe, u = X, w = V().crossVectors(n, u).normalize(); if (w.y < 0) w.negate();
  const P = [], p = V(); let R = 0; x.volant.updateMatrixWorld(true);
  x.volant.traverse(o => { if (!o.isMesh) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i).applyMatrix4(o.matrix); const r = Math.hypot(p.dot(u), p.dot(w)); P.push([Math.atan2(p.dot(w), p.dot(u)), r, p.dot(n)]); if (r > R) R = r; } });
  const N = 24, tube = Array.from({ length: N }, (_, i) => {
    const a = i / N * 2 * Math.PI, L = P.filter(q => Math.abs(Math.atan2(Math.sin(q[0] - a), Math.cos(q[0] - a))) < .14); let m = 0; for (const q of L) m = Math.max(m, q[1]);
    const B = L.filter(q => q[1] > m - .035); let h0 = 9, h1 = -9; for (const q of B) { h0 = Math.min(h0, q[2]); h1 = Math.max(h1, q[2]); } return B.length ? { r: m - .016, h: (h0 + h1) / 2 } : { r: R - .016, h: 0 };
  });
  x.jante = { c, n, u, w, R, tube };
}
const surJante = (j, a, k) => { const N = j.tube.length, i = ((a / (2 * Math.PI)) % 1 + 1) % 1 * N, f = i % 1, A = j.tube[i | 0], B = j.tube[((i | 0) + 1) % N]; return A[k] + (B[k] - A[k]) * f; };

/* ---------- squelette ---------- */
function cree(m) {
  const objet = clone(m.scene), os = {}; objet.name = 'conducteur';
  objet.traverse(o => { if (o.isBone) os[o.name.replace(/^mixamorig:?/, '')] = o; else if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  // matières à lui : l'habitacle est très sombre, un peu de lumière propre (jour, puis éclair du radar) garde le visage lisible
  const mats = new Map(); objet.traverse(o => { if (!o.isMesh) return; let q = mats.get(o.material); if (!q) { mats.set(o.material, q = o.material.clone()); if (q.emissive) { q.emissive.copy(q.color); q.emissiveMap = q.map; q.emissiveIntensity = 0; } } o.material = q; });
  objet.traverse(o => { if (o.isSkinnedMesh) o.skeleton.pose(); });
  const racine = new THREE.Group(); racine.add(objet); racine.updateMatrixWorld(true);
  const repos = {}; for (const [n, o] of Object.entries(os)) repos[n] = { p: o.getWorldPosition(V()), q: o.getWorldQuaternion(Q()), l: o.quaternion.clone() };
  const d = { racine, objet, os, repos, mats: [...mats.values()].filter(q => q.emissive), tete: [], yeux: m.yeux, mains: null };
  objet.traverse(o => { if (o.isMesh && !/^(peau|tenue|chaussures)$/.test(o.name)) d.tete.push(o); });
  d.yeuxTete = V(0, m.yeux, .1).sub(repos.Head.p).applyQuaternion(repos.Head.q.clone().invert());
  return d;
}
const m4 = new THREE.Matrix4(), ba = V(), bb = V(), bc = V();
/* rotation qui a pour axes d (le long de l'os) et n (charnière) */
const base = (d, n, q) => { ba.copy(d).normalize(); bb.copy(n).addScaledVector(ba, -n.dot(ba)).normalize(); bc.crossVectors(ba, bb); return q.setFromRotationMatrix(m4.makeBasis(ba, bb, bc)); };
const qa = Q(), qb = Q(), qc = Q();
/* oriente un os dans le repère de la voiture, connaissant l'orientation de son parent */
const oriente = (os, monde, parent) => os.quaternion.copy(qc.copy(parent).invert()).multiply(monde);
/* deux os (bras ou jambe) : A épaule, B but, pole : côté du coude. Écrit les directions et la charnière ; renvoie la position du coude */
const dir = V(), plie = V(), coude = V(), charn = V(), d1 = V(), d2 = V();
function deuxOs(A, B, l1, l2, pole) {
  dir.subVectors(B, A); const D = borne(dir.length(), .05, (l1 + l2) * .995); dir.normalize(); plie.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  const a = (l1 * l1 + D * D - l2 * l2) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); coude.copy(A).addScaledVector(dir, a).addScaledVector(plie, h);
  d1.subVectors(coude, A).normalize(); d2.copy(A).addScaledVector(dir, D).sub(coude).normalize(); charn.crossVectors(d1, d2).normalize();
}
function membre(d, a, b, c, charniere) {
  const { repos: r } = d, da = V().subVectors(r[b].p, r[a].p), db = V().subVectors(r[c].p, r[b].p), n = charniere || V().crossVectors(da, db).normalize(), inv = (v, q) => base(v, n, Q()).invert().multiply(q);
  return { a, b, c, l1: da.length(), l2: db.length(), qa: inv(da, r[a].q), qb: inv(db, r[b].q) };
}
function main(d, s) {
  const r = d.repos, k = n => r[s + 'Hand' + n].p, F = V().subVectors(k('Middle1'), r[s + 'Hand'].p).normalize(), T = V().subVectors(k('Index1'), k('Pinky1')); T.addScaledVector(F, -T.dot(F)).normalize();
  const P = V().crossVectors(F, T), bout = V().subVectors(k('Middle4'), k('Middle1')); if (P.dot(bout) < 0) P.negate();
  const M = { cote: s === 'Left' ? 1 : -1, s, bras: membre(d, s + 'Arm', s + 'ForeArm', s + 'Hand'), paume: base(F, P, Q()).invert().multiply(r[s + 'Hand'].q), o: 0, de: 0, vers: 0, t: 1, p: V(), q: Q() };
  // doigts refermés sur la jante : rotation autour de l'axe qui amène les doigts vers la paume
  const axe = V().crossVectors(F, P).normalize(); for (const [doigt, A] of [['Index', [.62, 1, .7]], ['Middle', [.7, 1.05, .75]], ['Ring', [.75, 1.1, .75]], ['Pinky', [.8, 1.1, .75]], ['Thumb', [.12, .3, .35]]]) A.forEach((g, i) => {
    const n = s + 'Hand' + doigt + (i + 1), loc = axe.clone().applyQuaternion(r[n].q.clone().invert()); d.os[n].quaternion.copy(r[n].l).multiply(Q().setFromAxisAngle(loc, g));
  });
  return M;
}
/* assied le corps pour cette voiture */
function assied(d, x) {
  const { os, repos: r } = d, j = x.jante, [ex, ey, ez] = x.vues.conducteur, tourne = (n, a) => os[n].quaternion.copy(r[n].l).multiply(Q().setFromAxisAngle(X.clone().applyQuaternion(r[n].q.clone().invert()), a));
  for (const n of ['LeftShoulder', 'RightShoulder']) os[n].quaternion.copy(r[n].l); const D = REGLAGE.dos;
  os.Head.scale.setScalar(1);      // réduite en vue conducteur : elle fausserait la hauteur des yeux
  tourne('Hips', -D - .06); tourne('Spine', .03); tourne('Spine1', .03); tourne('Spine2', .05); tourne('Neck', .1); tourne('Head', D - .15);
  d.racine.position.set(0, 0, 0); d.racine.removeFromParent(); d.racine.updateMatrixWorld(true);
  const oeil = os.Head.localToWorld(d.yeuxTete.clone()), ep = os.LeftArm.getWorldPosition(V()), bout = j.c.z + j.n.z * surJante(j, 0, 'h');
  // les yeux à la hauteur prévue pour la caméra ; le buste avance s'il le faut pour que les bras atteignent la jante
  d.racine.position.set(ex - oeil.x, ey - oeil.y, Math.max(ez - oeil.z, bout - REGLAGE.bras - ep.z)); d.racine.position.z = Math.min(d.racine.position.z, ez - oeil.z + .16); d.racine.updateMatrixWorld(true);
  const bassin = os.Hips.getWorldQuaternion(Q()), sol = Math.max(.2, os.Hips.getWorldPosition(V()).y - .3);
  for (const s of ['Left', 'Right']) {
    const c = s === 'Left' ? 1 : -1, J = membre(d, s + 'UpLeg', s + 'Leg', s + 'Foot', X), A = os[J.a].getWorldPosition(V()), B = V(A.x + c * (c > 0 ? .06 : .02), sol + .02, A.z + .74); deuxOs(A, B, J.l1, J.l2, V(c * .22, 1, .1));
    const q1 = base(d1, charn, Q()).multiply(J.qa), q2 = base(d2, charn, Q()).multiply(J.qb); oriente(os[J.a], q1, bassin); oriente(os[J.b], q2, q1); oriente(os[J.c], Q().setFromAxisAngle(X, -.55).multiply(r[J.c].q), q2);
  }
  d.racine.updateMatrixWorld(true); d.epaule = {}; for (const s of ['Left', 'Right']) d.epaule[s] = { p: os[s + 'Arm'].getWorldPosition(V()), q: os[s + 'Shoulder'].getWorldQuaternion(Q()) };
  d.cou = { q: os.Head.quaternion.clone(), axe: V(0, 1, 0).applyQuaternion(os.Head.getWorldQuaternion(Q()).invert()) };
  d.mains = ['Left', 'Right'].map(s => main(d, s)); d.voiture = x; d.angle = null; d.calme = 0; d.regard = 0;
}

/* ---------- mains sur la jante ---------- */
const grip = V(), Fd = V(), Pd = V(), Td = V(), but = V(), pole = V(), qm = Q(), rad = V();
/* poignet pour une prise à l'angle a de la jante, main soulevée de `leve` (0 à 1) */
function prise(j, M, a, leve) {
  const r = surJante(j, a - M.volant, 'r'), h = surJante(j, a - M.volant, 'h'), c = Math.cos(a), s = Math.sin(a); rad.set(0, 0, 0).addScaledVector(j.u, c).addScaledVector(j.w, s);
  grip.copy(j.c).addScaledVector(rad, r + leve * .045).addScaledVector(j.n, h + leve * .035);
  Td.set(0, 0, 0).addScaledVector(j.u, -s * M.cote).addScaledVector(j.w, c * M.cote);      // pouce vers le haut de la jante
  Fd.copy(j.n).multiplyScalar(-1).addScaledVector(Td, .45).addScaledVector(rad, -.12).normalize(); Pd.copy(rad).negate();
  base(Fd, Pd, qm).multiply(M.paume); but.copy(grip).addScaledVector(Fd, -.088).addScaledVector(rad, .03);
}
function mains(d, dt, angle) {
  const j = d.voiture.jante, L = REGLAGE.lache; if (d.angle === null) d.angle = angle; const da = angle - d.angle; d.angle = angle; d.calme = Math.abs(da) < .02 * Math.max(dt, .004) * 60 ? d.calme + dt : 0;
  for (const M of d.mains) {
    const autre = d.mains[M.cote > 0 ? 1 : 0]; if (M.t < 1) { M.t = Math.min(1, M.t + dt / REGLAGE.duree); M.o = M.de + (M.vers - M.de) * doux(M.t); }
    else {
      M.o = borne(M.o + da, -L - .25, L + .25);      // la main tient la jante ; si tout va trop vite, elle glisse dessus
      const replace = Math.abs(M.o) > L ? -Math.sign(M.o) * .5 : d.calme > .35 && Math.abs(M.o) > .12 && Math.abs(angle) < .5 ? 0 : null; if (replace !== null && autre.t >= 1) { M.de = M.o; M.vers = replace; M.t = 0; }
    }
    M.volant = angle; prise(j, M, (M.cote > 0 ? .22 : Math.PI - .22) + M.o, M.t < 1 ? Math.sin(M.t * Math.PI) : 0);
    const e = d.epaule[M.s], b = M.bras; deuxOs(e.p, but, b.l1, b.l2, pole.set(M.cote * .55, -1, -.15)); base(d1, charn, qa).multiply(b.qa); base(d2, charn, qb).multiply(b.qb);
    oriente(d.os[b.a], qa, e.q); oriente(d.os[b.b], qb, qa); oriente(d.os[b.c], qm, qb);
  }
}

/* ---------- appel à chaque image ---------- */
const corps = new Map(); let vu = null;
export const actuel = () => vu;
/* pendant un ralenti, les vitres s'éclaircissent pour montrer qui conduit */
let clair = null; function vitres(x) {
  if (clair && clair.x !== x) { for (const [q, o] of clair.L) q.opacity = o; clair = null; } if (!x || clair) return;
  clair = { x, L: [] }; for (const q of new Set(x.mats.values())) if (q.transparent && /vitre|glass|panorama/i.test(q.name) && !/light|red/i.test(q.name)) { clair.L.push([q, q.opacity]); q.opacity = Math.min(q.opacity, REGLAGE.vitre); }
}
/* x : voiture ; car.st : braquage ; nuit : 0 à 1 ; flash : éclair du radar, 0 à 1 ; cine : ralenti en cours ; yeux : la caméra est dans sa tête, qui n'est alors pas dessinée */
export function maj(x, car, dt, present, yeux, nuit = 0, flash = 0, cine = false) {
  vitres(present && cine ? x : null);
  const m = present && x?.jante ? modele() : null; if (!m) { if (vu) vu.racine.visible = false; return; }
  let d = corps.get(m.id); if (!d) corps.set(m.id, d = cree(m)); if (vu !== d) { vu?.racine.removeFromParent(); vu = d; }
  if (d.voiture !== x) assied(d, x); if (d.racine.parent !== x.me) x.me.add(d.racine); d.racine.visible = true;
  mains(d, dt, car.st * DEMULT);
  d.regard += (borne(car.st * 1.1, -.45, .45) - d.regard) * (1 - Math.exp(-dt * 6)); d.os.Head.quaternion.copy(d.cou.q).multiply(qa.setFromAxisAngle(d.cou.axe, d.regard));
  for (const q of d.mats) q.emissiveIntensity = (yeux ? REGLAGE.jourDedans : REGLAGE.jour) * (1 - nuit) + (cine ? REGLAGE.nuitCine : REGLAGE.nuit) * nuit + REGLAGE.flash * flash;
  d.os.Head.scale.setScalar(yeux ? 1e-4 : 1); for (const o of d.tete) o.visible = !yeux;
}
