/* Champ de la caméra (frustum culling) : pendant le dessin de l'image principale, rien de ce qui est hors champ n'est envoyé à la carte
   graphique. Le décor est jugé sur sa boîte exacte, à chaque image, sans marge à prévoir puisque la caméra ne bouge plus. Les lots
   mobiles (trafic) sont rangés « visibles d'abord » : `userData.vus` dit combien en dessiner. Les ombres, les rétroviseurs et les reflets
   regardent ailleurs : pour eux, tout est remis en place, puis trié selon leur propre caméra (voir `secondaire`). */
import * as THREE from 'three';
import { liste, masque } from './visible.js';
const F = new THREE.Frustum(), M = new THREE.Matrix4(), S = new THREE.Sphere(), hors = [], lots = [];
export const champ = { on: true, morceaux: 0, F };
/* lots mobiles à compter à part ; un lot sans `vus` est dessiné en entier */
export const suivis = L => lots.push(...L);
export function vise(cam) { cam.updateMatrixWorld(); F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth); }
/* véhicule dans l'image ? Au-delà de 30 m, un immeuble ou une colline peut aussi le cacher : il faut que les cinq points le soient */
export function voitAuto(x, y, z, r = 3.4) {
  if (!champ.on) return true; S.center.set(x, y + .8, z); S.radius = r; if (!F.intersectsSphere(S)) return false; const h = y + 2.4;
  return !(masque(x, h, z) && masque(x + r, h, z) && masque(x - r, h, z) && masque(x, h, z + r) && masque(x, h, z - r));
}
const reduit = on => { for (const o of lots) { const u = o.userData; if (on) { u.tous = o.count; if (u.vus !== undefined) o.count = Math.min(u.vus, o.count); if (!o.count && o.visible) { o.visible = false; u.vide = true; } /* lot vide : aucun ordre de dessin */ } else { if (u.tous !== undefined) { o.count = u.tous; u.tous = undefined; } if (u.vide) { o.visible = true; u.vide = false; } } } };
let actif = false;
/* Occlusion : les rayons de visible.js ne connaissent que le sol et les immeubles, sur une grille de 2 m. Pour ce qu'ils laissent passer,
   la carte graphique répond elle-même : une fois le décor opaque dessiné, elle dit si la boîte de l'objet donnerait un seul pixel. La
   réponse arrive une à trois images plus tard ; d'où les précautions : boîte élargie selon le mouvement de la caméra, deux « non » de suite
   pour masquer, un seul « oui » pour remontrer, et tout objet qui entre dans le champ est d'abord dessiné. */
export const occlusion = { on: true, caches: 0, tests: 0, mini: 300 };
const boites = new THREE.Group(), cube = new THREE.BoxGeometry(), invisible = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, fog: false }), libres = [], attente = [], p0 = new THREE.Vector3(1e9, 0, 0), d0 = new THREE.Vector3(), d1 = new THREE.Vector3();
let gl = null, im = 0, nb = 0; boites.name = 'occlusion'; boites.visible = false; boites.updateMatrixWorld = () => { };
export function brancheOcclusion(R, scene) { gl = R.getContext(); scene.add(boites); }
const triangles = m => { const g = m.geometry; return (g.index ? g.index.count : g.attributes.position?.count || 0) / 3 * (m.isInstancedMesh ? m.count : 1); };
function boite(m, e) {
  let o = boites.children[nb]; if (!o) { o = new THREE.Mesh(cube, invisible); o.matrixAutoUpdate = o.frustumCulled = false; o.renderOrder = 1e6; /* après tout le décor opaque, avant les vitres */
    o.onBeforeRender = () => { const u = o.userData.m.userData; u.q = libres.pop() || gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, u.q); attente.push(o.userData.m); }; o.onAfterRender = () => gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); boites.add(o); }
  nb++; const b = m.userData.b; o.userData.m = m; o.visible = true; o.matrixWorld.makeScale(b.max.x - b.min.x + 2 * e, b.max.y - b.min.y + 2 * e, b.max.z - b.min.z + 2 * e).setPosition((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2);
}
function reponses() {
  let n = 0; for (const m of attente) { const u = m.userData; if (!gl.getQueryParameter(u.q, gl.QUERY_RESULT_AVAILABLE)) { attente[n++] = m; continue; } if (gl.getQueryParameter(u.q, gl.QUERY_RESULT)) { u.non = 0; u.oc = false; } else if (++u.non > 1) u.oc = true; libres.push(u.q); u.q = null; } attente.length = n;
}
/* dessine l'image principale : seul ce que `cam` voit est envoyé */
export function cadre(cam, dessine) {
  if (!champ.on) return dessine(); vise(cam); hors.length = 0; nb = 0; const occ = occlusion.on && gl, p = cam.position; let caches = 0;
  if (occ) { im++; reponses(); } cam.getWorldDirection(d1); const dp = p.distanceTo(p0), da = d0.distanceTo(d1), saut = dp > 6 || da > .014, /* virage très serré : rien n'est masqué */ marge = .01 + 3 * da + dp / 5; if (occ) { p0.copy(p); d0.copy(d1); }
  for (const m of liste()) {
    if (!m.visible) continue; const u = m.userData, b = u.b; if (!F.intersectsBox(b)) { m.visible = false; hors.push(m); continue; } if (!occ) continue;
    if (saut || u.vu !== im - 1) { u.oc = false; u.non = 0; } u.vu = im; const d = b.distanceToPoint(p), e = .5 + 3 * dp + d * marge; if (d < e + 1 || d < 8) { u.oc = false; u.non = 0; continue; }
    if (u.oc) { m.visible = false; hors.push(m); caches++; if (!u.q && ((im + m.id) % 2 === 0 || d < 60)) boite(m, e); } else if (!u.q && (u.non || (im + m.id) % 6 === 0) && triangles(m) > occlusion.mini) boite(m, e);
  }
  for (let i = nb; i < boites.children.length; i++) boites.children[i].visible = false; occlusion.caches = caches; occlusion.tests = nb; champ.morceaux = hors.length;
  boites.visible = nb > 0; reduit(true); actif = true; try { dessine(); } finally { actif = false; boites.visible = false; reduit(false); for (const m of hors) m.visible = true; }
}
/* Caméras secondaires (rétroviseurs, reflet de la mer, caméra de recul, sphère du Casino) : même tri par boîte exacte, pour leur propre champ.
   three.js ne juge que sur une sphère, bien plus large, et envoie toujours les lots de trafic en entier. `prete` : l'image principale vient
   d'être dessinée, rien n'a bougé depuis, les places dans la scène ne sont pas recalculées. L'effacement est fait par R.render (autoClear).
   Les ombres ne se calculent jamais ici : la demande en cours attend l'image principale. */
export const conduite = { me: null };      // voiture du joueur, à écarter elle aussi quand elle est hors champ
const F2 = new THREE.Frustum(), otes = [], coupes = [];
const dedans = (E, i, r) => { S.center.set(E[i], E[i + 1], E[i + 2]); S.radius = r; return F2.intersectsSphere(S); };
/* rayon autour du point de pose, quelle que soit l'orientation du véhicule */
const rayon = g => { if (!g.boundingSphere) g.computeBoundingSphere(); return g.boundingSphere.center.length() + g.boundingSphere.radius + .3; };
/* nombre de véhicules à dessiner dans ce lot : jusqu'au dernier qui est dans le champ */
function utiles(o) { const A = o.instanceMatrix.array, r = rayon(o.geometry); let i = o.count; while (i > 0 && !dedans(A, i * 16 - 4, r)) i--; return i; }
export function secondaire(R, scene, cam, cible, { face = 0, prete = false } = {}) {
  const ombre = R.shadowMap.needsUpdate, auto = scene.matrixWorldAutoUpdate; let n = 0, nc = 0;
  try {
    if (champ.on) {
      if (!cam.parent) cam.updateMatrixWorld(); F2.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth);
      const L = liste(); for (let i = 0; i < L.length; i++) { const m = L[i]; if (m.visible && !F2.intersectsBox(m.userData.b)) { m.visible = false; otes[n++] = m; } }
      for (const o of lots) { if (!o.visible) continue; const k = o.ombre ? 0 : utiles(o); if (!k) { o.visible = false; otes[n++] = o; } else if (k < o.count) { o.userData.entier = o.count; o.count = k; coupes[nc++] = o; } }
      const me = conduite.me; if (me?.visible && !dedans(me.matrixWorld.elements, 12, 5)) { me.visible = false; otes[n++] = me; }
    }
    R.shadowMap.needsUpdate = false; if (prete) scene.matrixWorldAutoUpdate = false; R.setRenderTarget(cible, face); R.render(scene, cam);
  } finally {
    for (let i = 0; i < n; i++) otes[i].visible = true; for (let i = 0; i < nc; i++) coupes[i].count = coupes[i].userData.entier; otes.length = coupes.length = 0;
    scene.matrixWorldAutoUpdate = auto; R.shadowMap.needsUpdate = ombre;
  }
}
/* passe d'ombre, appelée au milieu de `cadre` : une voiture hors champ peut projeter une ombre dans l'image */
export function entier(dessine) { if (!actif) return dessine(); reduit(false); try { dessine(); } finally { reduit(true); } }
