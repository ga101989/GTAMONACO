/* Maillages compacts (mesh quantization). Les positions passent de 12 à 8 octets par sommet, les coordonnées de texture de 8 à 4, les
   normales et les couleurs des bâtiments modelés de 12 à 4 et 8. Chaque maillage porte son origine et son pas (attributs qPos et qUv, une
   seule valeur pour tout le maillage) ; les shaders de three.js les appliquent en lisant le sommet. Un maillage ordinaire n'a pas ces
   attributs : la carte graphique lit alors (0, 0, 0, 1), c'est-à-dire « rien à faire ».
   Positions : trois entiers de 16 bits, et dans le quatrième les bits de précision qui manquent (5 pour x, 6 pour y, 5 pour z). Le pas est
   une puissance de deux et la grille est commune à toute la ville (0,25 mm, 0,12 en hauteur) : deux morceaux voisins restent jointifs. */
import * as THREE from 'three';
const C = THREE.ShaderChunk, uneFois = 1e6;      // un élément pour 1e6 instances : la même valeur pour tout le maillage
C.uv_pars_vertex = `#define COMPACT
attribute vec4 qPos,qUv;attribute float qFin;\n#define uv (uv*vec2(qUv.w,qUv.w+qUv.z)+qUv.xy)\n` + C.uv_pars_vertex;
{ const a = 'vec3 transformed = vec3( position );'; if (!C.begin_vertex.includes(a)) throw Error('quantifie : gabarit inattendu'); C.begin_vertex = C.begin_vertex.replace(a, '#ifdef COMPACT\nvec3 qF=floor(qFin*vec3(1.,.03125,.00048828125));vec3 transformed=(position+vec3(qF.x-32.*qF.y,qF.y-64.*qF.z,qF.z)*vec3(.03125,.015625,.03125))*qPos.w+qPos.xyz;\n#else\n' + a + '\n#endif'); }
export const libere = a => { a.onUpload(function () { this.array = null; }); return a; };
export const commun = (x, y, z, w) => new THREE.InstancedBufferAttribute(new Float32Array([x, y, z, w]), 4, false, uneFois);
/* positions `s` (Float32Array, n sommets) dans la géométrie q ; `fin` : pas de départ, en fractions de mètre */
export function positions(q, s, n, fin = 128) {
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let i = 0, k = 0; i < n; i++) { const x = s[k++], y = s[k++], z = s[k++]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  let p = fin; const e = Math.max(x1 - x0, y1 - y0, z1 - z0); while (e * p > 65533) p /= 2; const bx = Math.floor(x0 * p), by = Math.floor(y0 * p), bz = Math.floor(z0 * p), a = new Uint16Array(n * 4), px = p * 32, py = p * 64, ox = bx * 32, oy = by * 64, oz = bz * 32;
  for (let i = 0, k = 0, j = 0; i < n; i++) { const X = Math.round(s[k++] * px) - ox, Y = Math.round(s[k++] * py) - oy, Z = Math.round(s[k++] * px) - oz; a[j++] = X >> 5; a[j++] = Y >> 6; a[j++] = Z >> 5; a[j++] = X & 31 | (Y & 63) << 5 | (Z & 31) << 11; }
  const b = libere(new THREE.InterleavedBuffer(a, 4)); q.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); q.setAttribute('qFin', new THREE.InterleavedBufferAttribute(b, 1, 3)); q.setAttribute('qPos', commun(bx / p, by / p, bz / p, 1 / p));
}
/* coordonnées de texture ; au-delà de 511 m d'étendue le pas dépasserait 8 mm : elles restent en 32 bits */
export function textures(q, s, n) {
  let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9; for (let i = 0, k = 0; i < n; i++) { const u = s[k++], v = s[k++]; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
  if (!(Math.max(u1 - u0, v1 - v0) < 511)) return void q.setAttribute('uv', libere(new THREE.BufferAttribute(s, 2)));
  const pas = e => { let p = 8192; while (e * p > 65533) p /= 2; return p; }, p = pas(u1 - u0), r = pas(v1 - v0), bu = Math.floor(u0 * p), bv = Math.floor(v0 * r), a = new Uint16Array(n * 2); for (let i = 0; i < n * 2; i += 2) { a[i] = Math.round(s[i] * p) - bu; a[i + 1] = Math.round(s[i + 1] * r) - bv; }
  q.setAttribute('uv', libere(new THREE.BufferAttribute(a, 2))); q.setAttribute('qUv', commun(bu / p, bv / r, 1 / r - 1 / p, 1 / p));
}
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
