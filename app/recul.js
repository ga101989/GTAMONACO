import { obstacle } from './parking_casino.js';
/* Caméra arrière sur les écrans intégrés. La caméra reste affichée une seconde après la sortie de marche arrière. */
import * as THREE from 'three';
import { blocked, barrHit, caisseHit } from './world.js';
import { ground } from './traffic.js';
import { heurte as cabine } from './radars.js';
const camera = new THREE.PerspectiveCamera(88, 2, .08, 180);
const cible = new THREE.Vector3();
const equipements = new WeakMap();
export function rendre(R, scene, voiture, active, dedans = true) {
  let e = equipements.get(voiture);
  if (!e) {
    const ecrans = [];
    // L'Abarth utilise un GPS portable, sans caméra embarquée.
    if (voiture.id !== 'abarth') voiture.me.traverse(o => {
      if (o.isMesh && o.material.name === 'gps') ecrans.push(o.material);
    });
    e = { ecrans, cartes: ecrans.map(m => m.emissiveMap), rt: null, actif: false, fin: 0 };
    equipements.set(voiture, e);
  }
  const maintenant = performance.now();
  if (!dedans) e.fin = 0;
  else if (active) e.fin = maintenant + 1000;
  active = dedans && (active || maintenant < e.fin) && e.ecrans.length > 0;
  if (!active) {
    if (e.actif) e.ecrans.forEach((m, i) => { m.emissiveMap = e.cartes[i]; m.needsUpdate = true; });
    e.actif = false;
    return;
  }
  e.rt ??= new THREE.WebGLRenderTarget(640, 320, { type: THREE.HalfFloatType });
  const me = voiture.me, z = -voiture.cote.L - .06;
  me.updateMatrixWorld(true);
  me.localToWorld(camera.position.set(0, .8, z));
  camera.up.set(0, 1, 0).applyQuaternion(me.quaternion);
  camera.lookAt(me.localToWorld(cible.set(0, -.2, z - 6)));
  camera.updateMatrixWorld();
  const rt = R.getRenderTarget(), visible = me.visible, ombres = R.shadowMap.autoUpdate;
  try {
    me.visible = false;
    R.shadowMap.autoUpdate = false;
    R.setRenderTarget(e.rt);
    R.clear();
    R.render(scene, camera);
  } finally {
    R.setRenderTarget(rt);
    R.shadowMap.autoUpdate = ombres;
    me.visible = visible;
  }
  e.ecrans.forEach(m => { m.emissiveMap = e.rt.texture; if (!e.actif) m.needsUpdate = true; });
  e.actif = true;
}

/* Radar de recul : distance libre derrière le pare-chocs, en mètres, ou null si rien n'est à moins de PORTEE.
   Mêmes obstacles que la conduite : immeubles, murs, parois de tunnel, barrières, poteaux, radars, et les véhicules. */
const PORTEE = 1.8, PAS = .1;
let finRadar = 0;
export function distance(car, vehicules) {
  const sn = Math.sin(car.h), cs = Math.cos(car.h), L = car.L || 2.2, l = (car.l || .9) - .08, tunnel = !!car.e?.t;
  const proches = vehicules.filter(b => Math.hypot(b.x - car.x, b.z - car.z) < L + PORTEE + Math.hypot(b.L, b.l));
  for (let d = 0; d <= PORTEE; d += PAS) {
    const D = L + d, cx = car.x - sn * D, cz = car.z - cs * D;
    if (caisseHit(cx, cz, car.h, car.y, .05, l) || cabine(car, car.x - sn * d, car.z - cs * d)) return d;
    for (let i = -2; i <= 2; i++) {
      const s = l * i / 2, x = cx - cs * s, z = cz + sn * s;
      if (obstacle(x,z,car.gy,.06) || barrHit(x, z, car.y)) return d;
      for (const b of proches) { const S = Math.sin(b.h), C = Math.cos(b.h), dx = x - b.x, dz = z - b.z; if (Math.abs(dx * S + dz * C) < b.L && Math.abs(dx * C - dz * S) < b.l) return d; }
      const g = ground(x, z, car.gy);
      if (tunnel ? !g.e || g.d > g.h + g.tr : !g.e && (blocked(x, z) || g.y - car.gy - D * Math.tan(car.p || 0) > .7)) return d;
    }
  }
  return null;
}
/* actif en marche arrière, et une seconde après l'arrêt comme la caméra ; repartir en avant le coupe aussitôt */
export function radar(car, conduit, trafic, police) {
  const t = performance.now(); if (!conduit || car.v > .3) finRadar = 0; else if (car.v < -.3) finRadar = t + 1000;
  if (t >= finRadar) return null;
  const V = []; if (trafic.me.visible) for (const L of [trafic.C, trafic.gares]) for (const c of L) if ((L === trafic.gares || c.e && !c.new) && Math.abs(c.x - car.x) < 12 && Math.abs(c.z - car.z) < 12 && Math.abs(c.y - car.y) < 2.2) V.push(trafic.corps(c));
  if (police && Math.abs(police.y - car.y) < 2.2) V.push(police);
  return distance(car, V);
}
