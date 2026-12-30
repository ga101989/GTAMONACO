/* Maillages compacts (mesh quantization). Les positions passent de 12 à 8 octets par sommet, les coordonnées de texture de 8 à 4, les
   normales et les couleurs des bâtiments modelés de 12 à 4 et 8. Chaque maillage porte son origine et son pas (attributs qPos et qUv, une
   seule valeur pour tout le maillage) ; les shaders de three.js les appliquent en lisant le sommet. Un maillage ordinaire n'a pas ces
   attributs : la carte graphique lit alors (0, 0, 0, 1), c'est-à-dire « rien à faire ».
   Positions : trois entiers de 16 bits, et dans le quatrième les bits de précision qui manquent (5 pour x, 6 pour y, 5 pour z). Le pas est
   une puissance de deux et la grille est commune à toute la ville (0,25 mm, 0,12 en hauteur) : deux morceaux voisins restent jointifs. */
import * as THREE from 'three'; import { compactePositions, compacteTextures } from './compact.js';
const C = THREE.ShaderChunk, uneFois = 1e6;      // un élément pour 1e6 instances : la même valeur pour tout le maillage
C.uv_pars_vertex = `#define COMPACT
attribute vec4 qPos,qUv;attribute float qFin;\n#define uv (uv*vec2(qUv.w,qUv.w+qUv.z)+qUv.xy)\n` + C.uv_pars_vertex;
{ const a = 'vec3 transformed = vec3( position );'; if (!C.begin_vertex.includes(a)) throw Error('quantifie : gabarit inattendu'); C.begin_vertex = C.begin_vertex.replace(a, '#ifdef COMPACT\nvec3 qF=floor(qFin*vec3(1.,.03125,.00048828125));vec3 transformed=(position+vec3(qF.x-32.*qF.y,qF.y-64.*qF.z,qF.z)*vec3(.03125,.015625,.03125))*qPos.w+qPos.xyz;\n#else\n' + a + '\n#endif'); }
export const libere = a => { a.onUpload(function () { this.array = null; }); return a; };
export const commun = (x, y, z, w) => new THREE.InstancedBufferAttribute(new Float32Array([x, y, z, w]), 4, false, uneFois);
/* positions `s` (Float32Array, n sommets) dans la géométrie q ; `fin` : pas de départ, en fractions de mètre */
export function positions(q, s, n, fin = 128) { const r = compactePositions(s, n, fin); posePositions(q, r.a, r.q); }
export function posePositions(q, a, o) { const b = libere(new THREE.InterleavedBuffer(a, 4)); q.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); q.setAttribute('qFin', new THREE.InterleavedBufferAttribute(b, 1, 3)); q.setAttribute('qPos', commun(...o)); }
/* coordonnées de texture */
export function textures(q, s, n) { const r = compacteTextures(s, n); poseTextures(q, r ? r.a : s, r?.q); }
export function poseTextures(q, a, o) { q.setAttribute('uv', libere(new THREE.BufferAttribute(a, 2))); if (o) q.setAttribute('qUv', commun(...o)); }
const entiers = (a, T, m, s) => { const o = new T(a.count * 4); for (let i = 0; i < a.count; i++) for (let k = 0; k < s; k++) o[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, a.array[i * s + k])) * m); return o; };
const brut = a => a && !a.isInterleavedBufferAttribute && a.array instanceof Float32Array, entre01 = a => { for (const v of a.array) if (!(v >= 0 && v <= 1)) return false; return true; };
/* bâtiments modelés (place du Casino, hôtels, stations) : tout est compacté. Les boîtes sont calculées avant, sur les vraies positions */
export function compacte(g) {
  const A = g.attributes, n = A.position.count; if (!brut(A.position) || g.morphAttributes.position) return; if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingSphere) g.computeBoundingSphere();
  if (brut(A.normal) && A.normal.itemSize === 3) g.setAttribute('normal', libere(new THREE.BufferAttribute(entiers(A.normal, Int8Array, 127, 3), 4, true)));
  if (brut(A.color) && A.color.itemSize === 3 && entre01(A.color)) g.setAttribute('color', new THREE.InterleavedBufferAttribute(libere(new THREE.InterleavedBuffer(entiers(A.color, Uint16Array, 65535, 3), 4)), 3, 0, true));
  if (brut(A.uv)) textures(g, A.uv.array, n); positions(g, A.position.array, n);
}
/* voitures et personnage : normales sur 16 bits (les reflets les veulent précises) et textures sur 16 bits. Les positions, relues par le
   lavage et les rétroviseurs, ne changent pas */
export function affine(racine) {
  const vus = new Set(); racine.traverse(o => { const g = o.geometry; if (!g || vus.has(g)) return; vus.add(g); const { normal: N, uv: T } = g.attributes; if (g.morphAttributes.normal) return;
    if (brut(N) && N.itemSize === 3) g.setAttribute('normal', new THREE.BufferAttribute(entiers(N, Int16Array, 32767, 3), 4, true));
    if (brut(T) && T.itemSize === 2 && entre01(T)) { const a = new Uint16Array(T.array.length); for (let i = 0; i < a.length; i++) a[i] = Math.round(T.array[i] * 65535); g.setAttribute('uv', new THREE.BufferAttribute(a, 2, true)); } });
}
