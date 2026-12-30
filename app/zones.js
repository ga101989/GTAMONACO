/* La ville est découpée en morceaux (carreaux de 200 à 400 m, un par matière et par finesse du sol). Seuls ceux qui entourent la caméra sont en
   mémoire : un morceau est lu dans son fichier (extrait, requête Range) quand il approche du brouillard, et rendu quand il s'en éloigne.
   Les emprises viennent de pipeline/19_zones.py ; la distance utile vient de app/brume.js. */
import * as THREE from 'three'; import { D, perimee } from './ville.js';
export const REGLAGE = { avance: 200, garde: 300, voies: 6, lot: 3e6, parImage: 2.5e6 };   // m, m, requêtes à la fois, octets par requête, octets installés par image
export const VIDE = new THREE.BufferGeometry(); VIDE.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)); VIDE.boundingBox = new THREE.Box3(new THREE.Vector3(1e7, 1e7, 1e7), new THREE.Vector3(1e7, 1e7, 1e7)); VIDE.boundingSphere = new THREE.Sphere(new THREE.Vector3(1e7, 1e7, 1e7), 0);
const P = [], pret = [], entier = {}, F = {}; let actives = 0; export const etat = { octets: 0, max: 0, lus: 0, rendus: 0, erreurs: 0 };
const CLES = ['p', 'nr', 'u', 'a', 'c', 'd', 'mn'];
/* o : entrée d'index ; rayon(R) : distance utile ; monte(tampon, o recalé) ; demonte() */
export function morceau(f, o, rayon, monte, demonte) {
  if (!o.bb) throw Error(f + ' : emprises absentes, lancer pipeline/19_zones.py'); let s = Infinity, e = 0; for (const k of CLES) if (o[k] !== undefined) s = Math.min(s, o[k]); const t = (o.b ?? 1) ? 4 : 2; for (const [ix, i] of o.l || [[o.ix, o.i]]) { s = Math.min(s, ix); e = Math.max(e, ix + i * t); }
  const r = { ...o }; for (const k of [...CLES, 'ix']) if (r[k] !== undefined) r[k] -= s; if (o.l) r.l = o.l.map(([ix, i]) => [ix - s, i]);
  const m = { f, s, e, r, b: new THREE.Box3(new THREE.Vector3(...o.bb.slice(0, 3)), new THREE.Vector3(...o.bb.slice(3))), rayon, monte, demonte, x: 0, d: 0, apres: 0 }; P.push(m); (F[f] ??= []).push(m); return m;     // x : 0 absent, 1 demandé, 2 en mémoire
}
let vers = null;      // destination d'un vol de caméra : { p, R }, chargée en même temps que les alentours
const vise = (m, p, R, plus) => { m.d = m.b.distanceToPoint(p); if (m.d < m.rayon(R) + plus) return true; if (!vers) return false; const d = m.b.distanceToPoint(vers.p); if (d > vers.R || d > m.rayon(vers.R)) return false; m.d = d; return true; };
async function lit(f, s, e) {
  if (entier[f]) return (await entier[f]).slice(s, e); const r = await fetch(D + f, { headers: { Range: `bytes=${s}-${e - 1}` }, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw Error(f + ' : ' + r.status);
  if (r.status === 206) return r.arrayBuffer(); entier[f] = r.arrayBuffer(); console.warn(f + ' : le serveur n’envoie pas d’extraits, fichier gardé en entier'); return (await entier[f]).slice(s, e);
}
/* une requête prend aussi les voisins de fichier voulus en même temps */
function demande(m, t) {
  const V = F[m.f]; let i = m.rang, j = i, n = m.e - m.s; const ok = k => V[k] && V[k].voulu && V[k].x === 0; for (let g = true; g && n < REGLAGE.lot;) { g = false; if (ok(j + 1) && V[j + 1].s - V[j].e < 8) { j++; n += V[j].e - V[j].s; g = true; } if (ok(i - 1) && V[i].s - V[i - 1].e < 8) { i--; n += V[i].e - V[i].s; g = true; } }
  const L = V.slice(i, j + 1), s = V[i].s; L.forEach(q => q.x = 1); actives++;
  lit(m.f, s, V[j].e).then(b => { for (const q of L) pret.push([q, L.length > 1 ? b.slice(q.s - s, q.e - s) : b]); }, e => { if (!etat.erreurs++) { console.warn('Morceau de ville illisible, nouvel essai :', e.message); perimee().then(o => { if (o) etat.perimee = true; }); } L.forEach(q => { q.x = 0; q.apres = t + 2000; }); }).finally(() => { actives--; reveil?.(); });
}
/* à appeler à chaque image ; renvoie la distance du plus proche morceau installé (Infinity sinon) */
let n = 0; export function suivre(p, R, tout, but = null) {
  vers = but;
  const t = performance.now(); let pres = Infinity, o = 0;
  while (pret.length && (tout || o < REGLAGE.parImage)) { const [m, b] = pret.shift(); if (!vise(m, p, R, REGLAGE.avance + REGLAGE.garde)) { m.x = 0; continue; } try { m.monte(b, m.r); } catch (e) { console.warn('Morceau abîmé, relu :', m.f, e.message); m.demonte(); m.x = 0; m.apres = t + 1500; if (++etat.erreurs > 60) m.apres = Infinity; continue; } m.x = 2; o += m.e - m.s; etat.octets += m.e - m.s; etat.lus++; pres = Math.min(pres, m.d); } etat.max = Math.max(etat.max, etat.octets);
  if (n++ % 8 === 0 || tout) { for (const m of P) { m.voulu = vise(m, p, R, REGLAGE.avance); if (m.x === 2 && !m.voulu && m.d > m.rayon(R) + REGLAGE.avance + REGLAGE.garde) { m.demonte(); m.x = 0; etat.octets -= m.e - m.s; etat.rendus++; } } }
  if (actives < REGLAGE.voies) { const L = P.filter(m => m.voulu && m.x === 0 && m.apres < t).sort((a, b) => a.d - b.d); for (const m of L) { if (actives >= REGLAGE.voies) break; if (m.x === 0) demande(m, t); } } return pres;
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
