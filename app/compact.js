/* Calculs de quantifie.js et préparation d'un morceau de ville, sans three.js : ils tournent aussi bien dans zones.worker.js que dans la page. */
/* positions `s` (Float32Array, n sommets) : tableau de 4 entiers par sommet, rangé dans `a` s'il est donné, et q = origine et pas (attribut qPos) */
export function compactePositions(s, n, fin = 128, a = new Uint16Array(n * 4)) {
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let i = 0, k = 0; i < n; i++) { const x = s[k++], y = s[k++], z = s[k++]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  let p = fin; const e = Math.max(x1 - x0, y1 - y0, z1 - z0); while (e * p > 65533) p /= 2; const bx = Math.floor(x0 * p), by = Math.floor(y0 * p), bz = Math.floor(z0 * p), px = p * 32, py = p * 64, ox = bx * 32, oy = by * 64, oz = bz * 32;
  for (let i = 0, k = 0, j = 0; i < n; i++) { const X = Math.round(s[k++] * px) - ox, Y = Math.round(s[k++] * py) - oy, Z = Math.round(s[k++] * px) - oz; a[j++] = X >> 5; a[j++] = Y >> 6; a[j++] = Z >> 5; a[j++] = X & 31 | (Y & 63) << 5 | (Z & 31) << 11; }
  return { a, q: [bx / p, by / p, bz / p, 1 / p] };
}
/* coordonnées de texture ; null au-delà de 511 m d'étendue : le pas dépasserait 8 mm, elles restent en 32 bits */
export function compacteTextures(s, n, a = null) {
  let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9; for (let i = 0, k = 0; i < n; i++) { const u = s[k++], v = s[k++]; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
  if (!(Math.max(u1 - u0, v1 - v0) < 511)) return null; a ??= new Uint16Array(n * 2);
  const pas = e => { let p = 8192; while (e * p > 65533) p /= 2; return p; }, p = pas(u1 - u0), r = pas(v1 - v0), bu = Math.floor(u0 * p), bv = Math.floor(v0 * r); for (let i = 0; i < n * 2; i += 2) { a[i] = Math.round(s[i] * p) - bu; a[i + 1] = Math.round(s[i + 1] * r) - bv; }
  return { a, q: [bu / p, bv / r, 1 / r - 1 / p, 1 / p] };
}
/* Un morceau tel que lu dans son fichier (tampon b, départ d, entrée d'index o) → un seul tampon compact, prêt pour la carte graphique, et
   l'entrée d'index recalée dessus. `uv` : la matière lit-elle les coordonnées de texture ? Seuls les octets utiles sont gardés. */
const QUATRE = ['nr', 'a', 'c', 'mn'];
export function prepare(b, d, o, uv) {
  const n = o.n, r = { ...o }, L = o.l || [[o.ix, o.i]], t = (o.b ?? 1) ? 4 : 2, haut = v => v + 3 & ~3; let T = n * 8; const place = k => { const v = T; T = haut(T + k); return v; };
  r.p = 0; const u = uv && o.u !== undefined ? compacteTextures(new Float32Array(b, d + o.u, n * 2), n) : null; delete r.u; if (uv && o.u !== undefined) r.u = place(n * (u ? 4 : 8)); for (const k of QUATRE) if (o[k] !== undefined) r[k] = place(n * 4); const I = L.map(([, i]) => [place(i * t), i]); if (o.l) r.l = I; else r.ix = I[0][0];
  const s = new ArrayBuffer(T), S = new Uint8Array(s), copie = (de, vers, k) => S.set(new Uint8Array(b, d + de, k), vers); r.qp = compactePositions(new Float32Array(b, d + o.p, n * 3), n, 128, new Uint16Array(s, 0, n * 4)).q;
  if (u) { r.qu = u.q; new Uint16Array(s, r.u, n * 2).set(u.a); } else if (r.u !== undefined) copie(o.u, r.u, n * 8); for (const k of QUATRE) if (o[k] !== undefined) copie(o[k], r[k], n * 4); L.forEach(([ix, i], k) => copie(ix, I[k][0], i * t));
  return { b: s, r };
}
/* Extraits P = [[début, fin[, …] d'un fichier, en une seule requête. Rend pour chacun { b : tampon, d : où il y commence }.
   Un serveur qui refuse plusieurs extraits à la fois les donne un par un ; un serveur qui n'en envoie aucun donne le fichier entier, gardé alors pour la suite.
   { panne } à la place d'un extrait : celui-là seul est à redemander. */
const entier = {}; let groupes = true; const delai = s => !s ? AbortSignal.timeout(60000) : AbortSignal.any ? AbortSignal.any([s, AbortSignal.timeout(60000)]) : s;      // une ligne lente peut mettre longtemps à rendre 3 Mo
export async function lire(url, P, signal) {
  if (entier[url]) { const b = await entier[url]; return P.map(([s]) => ({ b, d: s })); } if (P.length > 1 && !groupes) { const L = []; for (const p of P) L.push(await lire(url, [p], signal).then(x => x[0], e => ({ panne: e.message }))); return L; }
  const r = await fetch(url, { headers: { Range: 'bytes=' + P.map(([s, e]) => `${s}-${e - 1}`).join(', ') }, signal: delai(signal) }); if (!r.ok) { if (P.length > 1 && r.status < 500) { r.body?.cancel(); groupes = false; return lire(url, P, signal); } /* au-delà : panne passagère, nouvel essai plus tard */ throw Error(url + ' : ' + r.status); }
  if (P.length > 1) { if (r.status === 206 && /^multipart/i.test(r.headers.get('content-type') || '')) return decoupe(await r.arrayBuffer(), P, url); r.body?.cancel(); groupes = false; return lire(url, P, signal); }
  if (r.status === 206) { const b = await r.arrayBuffer(); if (b.byteLength !== P[0][1] - P[0][0]) throw Error(url + ' : extrait incomplet'); return [{ b, d: 0 }]; }
  entier[url] ??= r.arrayBuffer(); entier[url].catch(() => delete entier[url]); console.warn(url + ' : le serveur n’envoie pas d’extraits, fichier gardé en entier'); return [{ b: await entier[url], d: P[0][0] }];
}
/* réponse à plusieurs extraits (multipart/byteranges) : chaque partie a son en-tête, une ligne vide, puis ses octets */
function decoupe(b, P, url) {
  const o = new Uint8Array(b), L = new Map(), txt = new TextDecoder('latin1'); let k = 0; while (L.size < P.length) { let f = k; while (f < o.length && !(o[f] === 13 && o[f + 1] === 10 && o[f + 2] === 13 && o[f + 3] === 10)) f++; const m = /content-range:\s*bytes (\d+)-(\d+)/i.exec(txt.decode(o.subarray(k, f))); if (!m) throw Error(url + ' : réponse illisible'); L.set(+m[1], { d: f + 4, n: m[2] - m[1] + 1 }); k = f + 4 + (m[2] - m[1] + 1); if (k > o.length) throw Error(url + ' : extrait incomplet'); }
  return P.map(([s, e]) => { const x = L.get(s); if (!x || x.n !== e - s) throw Error(url + ' : extrait manquant'); return { b, d: x.d }; });
}
/* une demande : les extraits P d'un fichier, et les morceaux L = [{ i, p, d, o, uv }] qu'ils contiennent (p : numéro d'extrait, d : départ dedans) */
export async function traite({ url, P, L }, signal) {
  const X = await lire(url, P, signal); return L.map(m => { if (X[m.p].panne) return { i: m.i, panne: X[m.p].panne }; try { let { b, d } = X[m.p]; d += m.d; if (d & 3) { b = b.slice(d, d + m.t); d = 0; } /* les nombres se lisent à une adresse multiple de 4 */ return { i: m.i, ...prepare(b, d, m.o, m.uv) }; } catch (x) { return { i: m.i, erreur: x.message }; } });
}
