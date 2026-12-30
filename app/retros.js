/* Rétroviseurs : pour chaque miroir, une petite caméra tournée vers l'arrière filme la rue. Un seul miroir est redessiné à la fois, une image
   sur deux, et seulement s'il est dans le champ. La voiture est retirée de l'image, sauf son flanc dans les miroirs extérieurs. */
import * as THREE from 'three';
import W, { U } from './world.js'; import { secondaire } from './champ.js';
export const reglage = { on: true, pas: 2, loin: 900, clarte: 1.1 };      // clarte : 1 = aussi lumineux que la rue vue directement
const vc = new THREE.PerspectiveCamera(), fr = new THREE.Frustum(), M = new THREE.Matrix4(), s = new THREE.Sphere(), c = new THREE.Vector3(), vus = [], cache = [], montre = [], ote = o => { if (o?.visible) { o.visible = false; cache.push(o); } }; let n = 0, tour = 0;
/* d : { src : maillage qui contient la glace, b : boîte [x0,x1,y0,y1,z0,z1], nz : orientation minimale, p : caméra, l : écart vers l'extérieur, i : plongée, f : champ vertical } */
export function equipe(me, D, flanc) {
  const L = []; for (const d of D) {
    const g = d.src.geometry, p = g.attributes.position, I = g.index.array, V = [], a = new THREE.Vector3(), b = new THREE.Vector3(), e = new THREE.Vector3(), N = new THREE.Vector3(), nm = new THREE.Vector3(), [x0, x1, y0, y1, z0, z1] = d.b;
    for (let i = 0; i < I.length; i += 3) { a.fromBufferAttribute(p, I[i]); b.fromBufferAttribute(p, I[i + 1]); e.fromBufferAttribute(p, I[i + 2]); const x = (a.x + b.x + e.x) / 3, y = (a.y + b.y + e.y) / 3, z = (a.z + b.z + e.z) / 3; if (x < x0 || x > x1 || y < y0 || y > y1 || z < z0 || z > z1) continue; const q = [a.x, a.y, a.z, b.x, b.y, b.z, e.x, e.y, e.z]; b.sub(a); e.sub(a); N.crossVectors(b, e); const A = N.length(); N.normalize(); if (Math.abs(N.z) < (d.nz || .75)) continue; if (N.z > 0) N.negate(); nm.addScaledVector(N, A); V.push(...q); }
    if (!V.length) { console.warn('Rétroviseur introuvable dans le modèle'); continue; } nm.normalize(); let X0 = 9, X1 = -9, Y0 = 9, Y1 = -9; for (let i = 0; i < V.length; i += 3) { X0 = Math.min(X0, V[i]); X1 = Math.max(X1, V[i]); Y0 = Math.min(Y0, V[i + 1]); Y1 = Math.max(Y1, V[i + 1]); } const T = [], P = V.map((v, i) => v + nm.getComponent(i % 3) * .0015); for (let i = 0; i < V.length; i += 3) T.push((V[i] - X0) / (X1 - X0), (V[i + 1] - Y0) / (Y1 - Y0));
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); o.computeBoundingSphere(); const asp = (X1 - X0) / (Y1 - Y0), h = asp > 2 ? 144 : 192, rt = new THREE.WebGLRenderTarget(Math.round(h * asp), h, { type: THREE.HalfFloatType, samples: 2, resolveDepthBuffer: false });
    const m = new THREE.Mesh(o, new THREE.MeshBasicMaterial({ name: 'glace', map: rt.texture, color: new THREE.Color().setScalar(reglage.clarte), side: THREE.DoubleSide, fog: false })); m.name = 'glace'; me.add(m); L.push({ ...d, m, rt, asp, c: [(X0 + X1) / 2, (Y0 + Y1) / 2, nm.z ? (d.b[4] + d.b[5]) / 2 : 0], neuf: true });
  } return { L, flanc };
}
export function rendre(R, scene, me, cam, X) {
  if (!reglage.on || n++ % reglage.pas) return; fr.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth); /* la voiture est à jour : l'image principale vient d'être dessinée */
  vus.length = 0; for (const r of X.L) if (fr.intersectsSphere(s.copy(r.m.geometry.boundingSphere).applyMatrix4(r.m.matrixWorld))) vus.push(r); if (!vus.length) return; const r = vus[tour++ % vus.length], cote = Math.sign(r.c[0]) * (r.l ? 1 : 0);
  vc.fov = r.f; vc.aspect = r.asp; vc.near = .1; vc.far = reglage.loin; vc.updateProjectionMatrix(); const p = [r.c[0] + cote * .06, r.c[1], r.c[2]]; me.localToWorld(vc.position.fromArray(p)); vc.up.set(0, 1, 0).applyQuaternion(me.quaternion); vc.lookAt(me.localToWorld(c.set(p[0] + cote * Math.sin(r.l || 0) * 10, p[1] - Math.sin(r.i) * 10, p[2] - 10))); vc.updateMatrixWorld();
  // le décor vu derrière : sans les arbres détaillés (choisis pour la vue avant), remplacés par leurs massifs, ni petits détails
  cache.length = montre.length = 0; for (const o of me.children) if (!(cote && X.flanc.includes(o))) ote(o); ote(W.layers.balcons); ote(W.layers.divers); ote(W.layers.herbe); for (const l of W.lots) for (const o of l) ote(o); for (const t of W.treeT) for (const m of t.m) if (m.userData.masque && !m.userData.cache) { m.visible = true; montre.push(m); }
  const re = U.uRefl.value, rt = R.getRenderTarget(); U.uRefl.value = 0; secondaire(R, scene, vc, r.rt, { prete: true }); R.setRenderTarget(rt); U.uRefl.value = re; for (const o of cache) o.visible = true; for (const o of montre) o.visible = false;
}
