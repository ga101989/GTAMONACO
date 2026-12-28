/* Caméra arrière sur les écrans intégrés. La caméra reste affichée une seconde après la sortie de marche arrière. */
import * as THREE from 'three';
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
