/* Regroupement des ordres de dessin (draw call batching) d'un véhicule : les pièces mobiles de même matière (quatre pneus, quatre jantes…)
   passent dans un seul `BatchedMesh`, dessiné d'un coup ; chaque pièce y garde sa position, recopiée de son groupe d'origine. */
import * as THREE from 'three'; import { affine } from './quantifie.js';
/* Une vitre à deux faces est dessinée en deux passes par three.js, qui rebâtit sa matière deux fois par image pour cela. Une passe suffit :
   l'image est la même à quelques points près. Les logos, qui se recouvrent eux-mêmes, gardent les deux. */
export function unePasse(racine) { racine.traverse(o => { if (o.material) for (const m of [].concat(o.material)) if (m.transparent && m.side === THREE.DoubleSide && m.name !== 'badges') m.forceSinglePass = true; }); }
export function regroupe(me, garde = []) {
  unePasse(me); affine(me);
  const L = new Map(); me.updateMatrixWorld(true); me.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material)) (L.get(o.material) || L.set(o.material, []).get(o.material)).push(o); });
  for (const [mat, P] of L) {
    const a = P[0], cle = o => [!!o.geometry.index, o.castShadow, o.receiveShadow, o.renderOrder, Object.entries(o.geometry.attributes).map(([n, t]) => n + t.itemSize + t.normalized + t.array.constructor.name).sort()].join();
    if (P.length < 2 || mat.transparent || !P.some(o => o.parent !== me) || P.some(o => garde.includes(o) || !o.visible || o.children.length || cle(o) !== cle(a))) continue;
    const nv = P.reduce((s, o) => s + o.geometry.attributes.position.count, 0), ni = P.reduce((s, o) => s + (o.geometry.index?.count || 0), 0), b = new THREE.BatchedMesh(P.length, nv, ni, mat); b.name = 'lot|' + mat.name; b.perObjectFrustumCulled = b.sortObjects = b.frustumCulled = false; b.castShadow = a.castShadow; b.receiveShadow = a.receiveShadow; b.renderOrder = a.renderOrder;
    const T = P.map(o => { const i = b.addInstance(b.addGeometry(o.geometry)), t = { o: new THREE.Object3D(), i, p: o.parent }; t.o.applyMatrix4(o.matrix); o.removeFromParent(); return t; }), M = new THREE.Matrix4(), maj0 = b.updateMatrixWorld;
    /* ajouté en dernier dans la voiture : les groupes des roues sont déjà à jour quand on les lit */
    b.updateMatrixWorld = function (f) { maj0.call(this, f); for (const { o, i, p } of T) { M.copy(o.matrix); for (let g = p; g && g !== me; g = g.parent) M.premultiply(g.matrix); b.setMatrixAt(i, M); } }; me.add(b); b.updateMatrixWorld(true);
  }
}
