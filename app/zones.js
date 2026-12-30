/* La ville est découpée en morceaux (carreaux de 200 à 400 m, un par matière et par finesse du sol). Ceux qui entourent la caméra sont en mémoire :
   un morceau est lu dans son fichier (extrait, requête Range) avant de sortir du brouillard, d'autant plus tôt que la caméra va vite de ce
   côté. La lecture et la mise en forme se font dans zones.worker.js ; ici on choisit quoi lire, dans quel ordre, et on installe.
   Un morceau dont on s'éloigne n'est pas rendu tout de suite : il reste en réserve jusqu'à la limite de mémoire, et le plus lointain part le
   premier. Faire demi-tour ou longer une limite de zone ne relit donc rien.
   Les emprises viennent de pipeline/19_zones.py ; la distance utile vient de app/brume.js. */
import * as THREE from 'three'; import { D, perimee } from './ville.js'; import { traite } from './compact.js'; import { lg } from './reserve.js';
/* avance, garde : m ; voies : requêtes à la fois ; lot : octets par requête ; extraits : morceaux par requête, au plus ; trou : octets inutiles lus au plus pour réunir deux morceaux ;
   groupe : les morceaux à moins de cette distance (m) voyagent entre eux, sans attendre les plus lointains (une arrivée n'attend que ceux-là, voir enPlace) ; temps : ms d'installation par image, au plus ; horizon : s et portee : m, anticipation ; reserve : octets gardés en mémoire */
export const REGLAGE = { avance: 200, garde: 300, voies: 6, lot: 3e6, extraits: 32, trou: 4e3, groupe: 200, temps: 3, horizon: 3.5, portee: 500, reserve: navigator.deviceMemory <= 4 ? 80e6 : 108e6 };
export const VIDE = new THREE.BufferGeometry(); VIDE.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)); VIDE.boundingBox = new THREE.Box3(new THREE.Vector3(1e7, 1e7, 1e7), new THREE.Vector3(1e7, 1e7, 1e7)); VIDE.boundingSphere = new THREE.Sphere(new THREE.Vector3(1e7, 1e7, 1e7), 0);
const P = [], pret = [], F = {}, cours = new Map(); let ids = 0, file = [], rangF = 0; export const etat = { octets: 0, max: 0, memoire: 0, memoireMax: 0, lus: 0, rendus: 0, annules: 0, requetes: 0, erreurs: 0 };
const CLES = ['p', 'nr', 'u', 'a', 'c', 'd', 'mn'];
/* o : entrée d'index ; rayon(R) : distance utile ; monte(tampon, o recalé) ; demonte() ; uv : la matière lit-elle les coordonnées de texture ? */
export function morceau(f, o, rayon, monte, demonte, uv = false) {
  if (!o.bb) throw Error(f + ' : emprises absentes, lancer pipeline/19_zones.py'); let s = Infinity, e = 0; for (const k of CLES) if (o[k] !== undefined) s = Math.min(s, o[k]); const t = (o.b ?? 1) ? 4 : 2; for (const [ix, i] of o.l || [[o.ix, o.i]]) { s = Math.min(s, ix); e = Math.max(e, ix + i * t); }
  const r = { ...o }; for (const k of [...CLES, 'ix']) if (r[k] !== undefined) r[k] -= s; if (o.l) r.l = o.l.map(([ix, i]) => [ix - s, i]);
  const m = { f, s, e, r, bb: o.bb, b: new THREE.Box3(new THREE.Vector3(...o.bb.slice(0, 3)), new THREE.Vector3(...o.bb.slice(3))), rayon, monte, demonte, uv, x: 0, d: 0, k: 0, voulu: false, apres: 0, o: 0, ko: 0 }; P.push(m); (F[f] ??= []).push(m); return m;     // x : 0 absent, 1 demandé, 2 en mémoire ; d : distance à la caméra ; k : ordre d'arrivée ; o : octets en mémoire ; ko : lectures abîmées
}
/* Où sera la caméra : vitesse et virage tirés de ses dernières positions. Un saut (téléportation, changement de vue) remet tout à zéro. */
const vit = { x: 0, y: 0, z: 0, w: 0, t: 0, p: new THREE.Vector3(1e9, 0, 0) }, futur = new THREE.Vector3(), mi = new THREE.Vector3(); let bouge = false;
function devine(p, t) {
  const dt = (t - vit.t) / 1000; if (dt < .004) return; const dx = p.x - vit.p.x, dy = p.y - vit.p.y, dz = p.z - vit.p.z, saut = dt > .5 || dx * dx + dz * dz > 80 * 80; vit.t = t; vit.p.copy(p); if (saut) { vit.x = vit.y = vit.z = vit.w = 0; bouge = false; return; }
  const k = 1 - Math.exp(-dt * 6), c0 = Math.atan2(vit.x, vit.z), v0 = lg(vit.x, vit.z); vit.x += (dx / dt - vit.x) * k; vit.y += (dy / dt - vit.y) * k; vit.z += (dz / dt - vit.z) * k; const v = lg(vit.x, vit.z), c = Math.atan2(vit.x, vit.z);
  const w = v > 3 && v0 > 3 ? Math.atan2(Math.sin(c - c0), Math.cos(c - c0)) / dt : 0; vit.w += (Math.max(-.6, Math.min(.6, w)) - vit.w) * k; bouge = v > 3; if (!bouge) return;
  /* arc de cercle ; le virage s'use en une seconde environ, une rue ne tourne pas sans fin */
  const T = Math.min(REGLAGE.horizon, REGLAGE.portee / v), va = (T, o) => { const a = c + vit.w * (1 - Math.exp(-T)), m = (c + a) / 2; return o.set(p.x + Math.sin(m) * v * T, p.y + Math.max(-60, Math.min(60, vit.y * T)), p.z + Math.cos(m) * v * T); }; va(T, futur); va(T / 2, mi);
}
let vers = null;      // destination d'un vol de caméra : { p, R }, chargée en même temps que les alentours
const loinDe = (b, p) => { const x = p.x < b[0] ? b[0] - p.x : p.x > b[3] ? p.x - b[3] : 0, y = p.y < b[1] ? b[1] - p.y : p.y > b[4] ? p.y - b[4] : 0, z = p.z < b[2] ? b[2] - p.z : p.z > b[5] ? p.z - b[5] : 0; return Math.sqrt(x * x + y * y + z * z); };
const vise = (m, p, R, plus) => { const r = m.rayon(R); m.k = m.d = loinDe(m.bb, p); let v = m.d < r + plus; if (bouge && plus) { const a = loinDe(m.bb, mi), b = loinDe(m.bb, futur); if (a < r || b < r) v = true; if (v) m.k = Math.min(m.d, a + 60, b + 120); } if (!v && vers) { const d = loinDe(m.bb, vers.p); if (d <= vers.R && d <= m.rayon(vers.R)) { m.k = d; v = true; } } return v; };
/* le Worker, ou le même calcul ici s'il n'est pas disponible */
let ouvrier = null;
/* ligne ou serveur en panne : ces morceaux seront redemandés, autant de fois qu'il le faut */
const panne = (L, quoi) => { if (!etat.erreurs++) { console.warn('Morceau de ville illisible, nouvel essai :', quoi); perimee().then(o => { if (o) etat.perimee = true; }); } const t = performance.now() + 2000; for (const m of L) { m.x = 0; m.apres = t; } };
const recu = (q, M, erreur) => {
  if (!cours.delete(q.id)) return; if (q.arret) for (const m of q.V) m.x = 0; else if (erreur) panne(q.V, erreur); else { const L = []; for (const r of M) if (r.panne) { L.push(q.V[r.i]); erreur = r.panne; } else pret.push([q.V[r.i], r]); if (L.length) panne(L, erreur); }
  rangF = 0; reveil?.();
};
const ici = q => traite(q.d, (q.c = new AbortController()).signal).then(M => recu(q, M), e => recu(q, null, e.message));
try { ouvrier = new Worker(new URL('./zones.worker.js', import.meta.url), { type: 'module' }); ouvrier.onmessage = ({ data: r }) => { const q = cours.get(r.id); if (q) recu(q, r.M, r.erreur); }; ouvrier.onerror = e => { e.preventDefault?.(); if (!ouvrier) return; ouvrier.terminate(); ouvrier = null; console.warn('Chargement de la ville sans Worker'); for (const q of [...cours.values()]) ici(q); }; } catch { ouvrier = null; }
/* une requête prend aussi les suivants de la file qui sont dans le même fichier, s'ils sont à peu près aussi pressés ; ceux qui se touchent n'y font qu'un extrait */
function demande(m, t) {
  const L = [], lim = m.k < REGLAGE.groupe ? REGLAGE.groupe : Infinity; let n = 0; for (let i = rangF - 1; i < file.length && n < REGLAGE.lot && L.length < REGLAGE.extraits; i++) { const q = file[i]; if (q.k > lim) break; if (q.f === m.f && q.voulu && q.x === 0 && q.apres < t) { q.x = 1; n += q.e - q.s; L.push(q); } }
  L.sort((a, b) => a.s - b.s); const Q = []; const l = L.map((q, i) => { const p = Q.at(-1); if (p && q.s - p[1] <= REGLAGE.trou) p[1] = Math.max(p[1], q.e); else Q.push([q.s, q.e]); return { i, p: Q.length - 1, d: q.s - Q.at(-1)[0], t: q.e - q.s, o: q.r, uv: q.uv }; });
  const id = ++ids, q = { id, V: L, arret: false, d: { id, url: new URL(D + m.f, document.baseURI).href, P: Q, L: l } }; cours.set(id, q); etat.requetes++; if (ouvrier) ouvrier.postMessage(q.d); else ici(q);
}
/* plus personne n'attend cette requête (téléportation, demi-tour) : elle laisse la place aux autres */
const perdu = (m, R) => !m.voulu && m.d > m.rayon(R) + REGLAGE.avance + REGLAGE.garde;
function annule(R) { for (const q of cours.values()) if (!q.arret && q.V.every(m => perdu(m, R))) { q.arret = true; etat.annules++; if (ouvrier) ouvrier.postMessage({ id: q.id, stop: true }); else q.c.abort(); } }
const libere = m => { m.demonte(); m.x = 0; etat.octets -= m.e - m.s; etat.memoire -= m.o; etat.rendus++; };
/* réserve pleine : les morceaux les plus loin de la caméra s'en vont, jamais ceux qui servent ou qui pourraient resservir aussitôt */
function menage(R) { if (etat.memoire <= REGLAGE.reserve) return; const L = P.filter(m => m.x === 2 && perdu(m, R)).sort((a, b) => b.d - a.d); for (const m of L) { if (etat.memoire <= REGLAGE.reserve * .9) return; libere(m); } }
/* à appeler à chaque image ; `libre` : ms encore disponibles dans l'image ; renvoie la distance du plus proche morceau installé (Infinity sinon) */
let n = 0; export function suivre(p, R, tout, but = null, libre = REGLAGE.temps) {
  vers = but; const t = performance.now(); devine(p, t); let pres = Infinity;
  if (n++ % 8 === 0 || tout) { file.length = rangF = 0; for (const m of P) { m.voulu = vise(m, p, R, REGLAGE.avance); if (m.voulu && m.x === 0 && m.apres < t) file.push(m); } file.sort((a, b) => a.k - b.k); if (cours.size) annule(R); menage(R); }
  if (pret.length) { if (pret.length > 1) pret.sort((a, b) => a[0].k - b[0].k); const fin = t + Math.max(.5, Math.min(REGLAGE.temps, libre)); let i = 0; do { const [m, r] = pret[i++]; if (perdu(m, R)) { m.x = 0; continue; }
    try { if (r.erreur) throw Error(r.erreur); m.monte(r.b, r.r); } catch (e) { console.warn('Morceau abîmé, relu :', m.f, e.message); m.demonte(); m.x = 0; etat.erreurs++; m.apres = ++m.ko > 8 ? Infinity : t + 1500; continue; }
    m.x = 2; m.o = r.b.byteLength; etat.octets += m.e - m.s; etat.memoire += m.o; etat.lus++; pres = Math.min(pres, m.d); } while (i < pret.length && (tout || performance.now() < fin)); pret.splice(0, i); etat.max = Math.max(etat.max, etat.octets); etat.memoireMax = Math.max(etat.memoireMax, etat.memoire); }
  while (cours.size < REGLAGE.voies && rangF < file.length) { const m = file[rangF++]; if (m.voulu && m.x === 0 && m.apres < t) demande(m, t); } return pres;
}
/* premier chargement : attend tout ce qui est utile autour de p ; onp reçoit les octets, `total` les annonce */
export const range = () => { for (const f in F) { F[f].sort((a, b) => a.s - b.s); F[f].forEach((m, i) => m.rang = i); } };
export const total = (p, R) => P.reduce((a, m) => a + (vise(m, p, R, REGLAGE.avance) ? m.e - m.s : 0), 0);
let reveil = null; const reponse = () => new Promise(r => { const t = setTimeout(r, 30); reveil = () => { clearTimeout(t); reveil = null; r(); }; });      // dès qu'une requête aboutit, au plus tard dans 30 ms : la file de requêtes ne reste jamais vide
export async function premier(p, R, onp) { let v = 0; for (;;) { suivre(p, R, true); onp?.(etat.octets - v); v = etat.octets; if (!P.some(m => m.voulu && m.x !== 2)) return; if (etat.erreurs > 40) throw Error('données de la ville illisibles'); await reponse(); } }
/* le voisinage de p est-il en place ? (les morceaux définitivement illisibles ne comptent pas) */
export const enPlace = (p, r) => !P.some(m => m.x !== 2 && m.apres !== Infinity && m.b.distanceToPoint(p) < Math.min(r, m.rayon(r)));
/* contrôle : morceaux qui devraient être là, à moins de r de p, et n'y sont pas encore */
export const manque = (p, R) => P.filter(m => m.x !== 2 && vise(m, p, R, 0)).map(m => [m.f, m.r.m || '', Math.round(m.d)]);
