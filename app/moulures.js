/* Trim sheet : une seule feuille de 1024 × 1024 où chaque bande horizontale est un profil d'architecture, répété tous les 4 m en longueur.
   Façades, bordures de trottoir et murets lisent tous cette feuille ; tout est calculé ici à partir d'un relief en mètres, sans photo.
   Deux textures : couleur (rgb) et part de la teinte du mur (a) ; pente du relief (rg), rugosité (b), creux sombres (a). */
import * as THREE from 'three';
const T = 1024, LONG = 4, PX = T / LONG, GARDE = 14;
const lisse = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, entre = (a, b, x, e = .004) => lisse(a - e, a + e, x) * (1 - lisse(b - e, b + e, x)), mod = (x, p) => ((x % p) + p) % p;
const ha = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/* bruit lissé, sans couture en longueur : n mailles sur les 4 m */
const br = (u, y, n, s = 0) => { const x = mod(u / LONG, 1) * n, v = y / LONG * n, i = Math.floor(x), j = Math.floor(v), a = x - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), g = (k, l) => ha(mod(k, n) + s * 911, l + s * 77); return (g(i, j) * (1 - p) + g(i + 1, j) * p) * (1 - q) + (g(i, j + 1) * (1 - p) + g(i + 1, j + 1) * p) * q; };
const joint = (u, pas, l) => { const d = Math.abs(mod(u + pas / 2, pas) - pas / 2); return 1 - lisse(l * .5, l * .5 + .008, d); };
const PIERRE = [234, 226, 208], CALCAIRE = [203, 192, 170], BETON = [205, 203, 196], GRANIT = [176, 174, 168], TERRE = [184, 104, 70], MORTIER = [222, 208, 184];
const teinte = (c, k) => c.map(v => v * k);
/* une bande : h hauteur réelle (m), n lignes dans la feuille, f(u, y) -> [relief en m, couleur, part de teinte du mur, rugosité] ; y monte */
const BANDES = {
  corniche: { h: .5, n: 128, f(u, y) {
    const den = entre(.045, .155, mod(u, .2), .006) * entre(.075, .175, y); let z = .015 * entre(0, .05, y) + .03 * lisse(.05, .06, y) + .055 * den; if (y > .19) z = .09 + .075 * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, (y - .19) / .09)) ** 2)); if (y > .29) z = .22; if (y > .41) z = .225 + .06 * lisse(.41, .485, y);
    const g = br(u, y, 256, 1) * .5 + br(u, y, 40, 2) * .5, c = .93 + .1 * g - .22 * lisse(.44, .5, y) * br(u, 0, 64, 3) - .1 * (1 - den) * entre(.075, .175, y); return [z + g * .0015, teinte(PIERRE, c), .45, .86]; } },
  genoise: { h: .4, n: 102, f(u, y) {
    const r = y >= .2 ? 1 : 0, w = y - r * .2, x = mod(u + r * .08, .16) - .08, d = Math.hypot(x, w - .055), an = w >= .055 ? d : Math.abs(x), tuile = entre(.054, .073, an) * (w < .135 ? 1 : 0), dedans = an < .055, dalle = entre(.14, .19, w), i = Math.floor((u + r * .08) / .16), k = .82 + .34 * ha(mod(i, 25), r + 5);
    const z = .1 * (r + 1) - (dedans ? .05 : 0) + tuile * .012 + dalle * .02 - (tuile || dalle > .5 ? 0 : .018), n = br(u, y, 256, 4); return [z, tuile > .5 ? teinte(TERRE, k * (.85 + .3 * n)) : dalle > .5 ? teinte(TERRE, .95 + .2 * n) : teinte(MORTIER, (dedans ? .72 : .92) + .12 * n), tuile > .5 || dalle > .5 ? 0 : .35, .9]; } },
  bandeau: { h: .25, n: 64, f(u, y) {
    let z = .02 * lisse(0, .012, y); if (y > .045) z = .02 + .035 * lisse(.045, .1, y); if (y > .105) z = .06; if (y > .195) z = .085; const n = br(u, y, 256, 6) * .6 + br(u, y, 32, 7) * .4; return [z + n * .001, teinte(PIERRE, .92 + .12 * n - .16 * lisse(.2, .25, y) * br(u, 0, 80, 8)), .5, .86]; } },
  soubassement: { h: .8, n: 204, f(u, y) {
    const a = y >= .4 ? 1 : 0, w = y - a * .4, v = u + a * .4, i = mod(Math.floor(v / .8), 5), x = mod(v, .8), bord = Math.min(x, .8 - x, w, .4 - w), b = lisse(.006, .028, bord), n = br(u, y, 256, 9), g = br(u, y, 48, 10), t = ha(i + 3, a + 40);
    return [.03 * b + b * (g * .006 + n * .003), teinte(CALCAIRE, (.86 + .16 * t + .1 * g + .1 * (n - .5)) * (.66 + .34 * b)), .22, .9 - .08 * b]; } },
  acrotere: { h: .35, n: 90, f(u, y) {
    const j = joint(u, 2, .012), z = (y > .285 ? .05 : .02) - .02 * entre(.03, .05, y) - .012 * j, n = br(u, y, 256, 11), co = br(u, 0, 90, 12); return [z + n * .0008, teinte(BETON, (.95 + .08 * n) * (1 - .24 * lisse(.45, .9, co) * lisse(-.05, .3, y)) * (1 - .3 * j)), .6, .88]; } },
  bordure: { h: .21, n: 96, f(u, y) {
    const j = joint(u, 1, .01), i = mod(Math.floor(u), 4), n = ha(Math.floor(u * PX), Math.floor(y * 460)), g = br(u, y, 200, 13), t = ha(i, 71), z = -.022 * lisse(.175, .21, y) ** 2 - .014 * j + g * .0022, sale = 1 - .34 * (1 - lisse(.03, .12, y)) * (.6 + .6 * br(u, y, 30, 14));
    return [z, teinte(GRANIT, (.86 + .13 * t + .24 * (n - .5) + .14 * (g - .5)) * sale * (1 - .5 * j)), 0, .8 - .12 * n + .15 * j]; } },
  chaperon: { h: .3, n: 96, f(u, y) {
    const j = joint(u, 1, .012), i = mod(Math.floor(u), 4), e = Math.min(y, .3 - y), g = br(u, y, 200, 15), m = br(u, y, 24, 16), z = .02 * lisse(0, .03, e) - .014 * j + g * .002; return [z, teinte(PIERRE, (.74 + .1 * ha(i, 91) + .12 * g + .1 * (m - .5)) * (1 - .42 * j) * (.84 + .16 * lisse(0, .03, e))), 0, .84]; } },
};
{ let v = 0; for (const b of Object.values(BANDES)) { b.v = v + GARDE; v += b.n + 2 * GARDE; } if (v > T) throw Error('trim sheet : ' + v + ' lignes'); }
const GL = {}; for (const [k, b] of Object.entries(BANDES)) GL[k] = `vec3(${(b.v / T).toFixed(6)},${(b.n / T).toFixed(6)},${b.h.toFixed(3)})`;      // début, étendue dans la feuille, hauteur réelle
export const bande = k => GL[k];
export function feuille(aniso) {
  const A = new Uint8Array(T * T * 4), B = new Uint8Array(T * T * 4), Z = new Float32Array(T), av = new Float32Array(T);
  for (const b of Object.values(BANDES)) {
    const n = b.n, H = new Float32Array(T * n), K = new Array(T * n), py = b.h / n, px = LONG / T; for (let j = 0; j < n; j++) for (let i = 0; i < T; i++) { const q = b.f((i + .5) * px, (j + .5) * py); H[j * T + i] = q[0]; K[j * T + i] = q; }
    const at = (i, j) => H[Math.max(0, Math.min(n - 1, j)) * T + (i + T) % T], ry = Math.max(2, Math.round(.035 / py)), rx = Math.round(.035 / px);
    // creux : hauteur moyenne alentour moins hauteur du point (moyenne en deux passes)
    const M = new Float32Array(T * n), N = new Float32Array(T * n); for (let j = 0; j < n; j++) { let s = 0; for (let k = -rx; k <= rx; k++) s += at(k, j); for (let i = 0; i < T; i++) { M[j * T + i] = s / (2 * rx + 1); s += at(i + rx + 1, j) - at(i - rx, j); } }
    for (let i = 0; i < T; i++) for (let j = 0; j < n; j++) { let s = 0; for (let k = -ry; k <= ry; k++) s += M[Math.max(0, Math.min(n - 1, j + k)) * T + i]; N[j * T + i] = s / (2 * ry + 1); }
    for (let j = -GARDE; j < n + GARDE; j++) { const c = Math.max(0, Math.min(n - 1, j)); for (let i = 0; i < T; i++) {
      const q = K[c * T + i], o = ((b.v + j) * T + i) * 4, gx = (at(i + 1, c) - at(i - 1, c)) / (2 * px) * .7, gy = (at(i, c + 1) - at(i, c - 1)) / (2 * py) * .7, k = 1 / Math.hypot(gx, gy, 1), oc = Math.max(.45, 1 - Math.max(0, N[c * T + i] - H[c * T + i]) * 14);
      for (let e = 0; e < 3; e++) A[o + e] = Math.max(0, Math.min(255, q[1][e])); A[o + 3] = q[2] * 255; B[o] = (.5 - gx * k * .5) * 255; B[o + 1] = (.5 - gy * k * .5) * 255; B[o + 2] = q[3] * 255; B[o + 3] = oc * 255; } }
  }
  return [A, B].map(d => { const t = new THREE.DataTexture(d, T, T); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; return t; });
}
/* lecture : m = (longueur, hauteur depuis le bas de la bande) en mètres, dx et dy ses variations d'un pixel à l'autre. Au loin, la
   finesse est bornée pour que deux bandes voisines ne se mélangent jamais (marges de 14 lignes). */
export const LECTURE = `uniform sampler2D tMa,tMb;vec4 mA,mB;
void moulure(vec3 b,vec2 m,vec2 dx,vec2 dy){vec2 e=vec2(${(1 / LONG).toFixed(4)},b.y/b.z);dx*=e;dy*=e;float g=max(max(length(dx),length(dy))*${T}.,1e-6),k=min(1.,14./g);vec2 q=vec2(m.x*e.x,b.x+clamp(m.y*e.y,0.,b.y));mA=textureGrad(tMa,q,dx*k,dy*k);mA.rgb=pow(mA.rgb,vec3(2.2));mB=textureGrad(tMb,q,dx*k,dy*k);mA.rgb*=mB.a;}
vec3 mRelief(vec3 N,vec2 dx,vec2 dy,float f){vec3 a=dFdx(vW),b=dFdy(vW);float s=sign(dx.x*dy.y-dx.y*dy.x);vec3 X=(a*dy.y-b*dx.y)*s,Y=(b*dx.x-a*dy.x)*s;X-=N*dot(N,X);Y-=N*dot(N,Y);vec2 n=(mB.rg*2.-1.)*f;return normalize(N*sqrt(max(.05,1.-dot(n,n)))+normalize(X+1e-7)*n.x+normalize(Y+1e-7)*n.y);}`;
