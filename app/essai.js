/* Banc d'essai de conduite (non chargé par la page). Dans la console :  (await import('/essai.js')).default()
   Un pilote automatique parcourt chaque voie avec la vraie physique du véhicule et mesure les secousses verticales,
   les chocs, l'écart à la chaussée et les images où la caméra sort du tunnel. */
window.M.radars.reglage.on = false; window.M.police.reglage.on = false;      // pas de séquence au ralenti pendant les mesures
const M = window.M, G = M.W.graph, adj = {};
for (const e of G) { (adj[e.a] ??= []).push([e, 1]); (adj[e.b] ??= []).push([e, -1]); }
export function chaine(e, max = 180, tun = e.t) {
  let d = 1, L = 0; const P = [], vu = new Set();
  while (e && L < max) {
    vu.add(e); const q = d > 0 ? e.q : [...e.q].reverse(), off = e.o ? 0 : -.5;
    q.forEach((p, k) => { const a = q[Math.max(0, k - 1)], b = q[Math.min(q.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, u = off * p[3]; P.push([p[0] + (b[2] - a[2]) / l * u, p[1], p[2] - (b[0] - a[0]) / l * u, e.t]); });
    L += e.L; const t = [q.at(-1)[0] - q.at(-2)[0], q.at(-1)[2] - q.at(-2)[2]], tl = Math.hypot(...t) || 1; let B = null;
    for (const [f, g] of adj[d > 0 ? e.b : e.a] || []) { if (vu.has(f) || f.o && g < 0) continue; const r = g > 0 ? f.q : [...f.q].reverse(), v = [r[1][0] - r[0][0], r[1][2] - r[0][2]], c = (v[0] * t[0] + v[1] * t[1]) / (tl * (Math.hypot(...v) || 1)) + (f.n === e.n ? .3 : 0) + (tun && f.t ? .3 : 0); if (c > .3 && (!B || c > B[0])) B = [c, f, g]; }
    if (!B) break; [, e, d] = B;
  } return P;
}
export function roule(P, vmax = 13.5) {
  const c = M.car, K = M.key, a = P[0], b = P[Math.min(2, P.length - 1)], dt = 1 / 60; M.setMode('drive', { x: a[0], z: a[2] });
  Object.assign(c, { x: a[0], y: a[1], z: a[2], gy: a[1], h: Math.atan2(b[0] - a[0], b[2] - a[2]), v: 4, vy: 0, st: 0, e: { t: a[3] } }); M.camP.set(c.x - Math.sin(c.h) * 5, c.y + 1.9, c.z - Math.cos(c.h) * 5);
  let i = 1, n = 0, choc = 0, cam = 0, camN = 0, ec = 0, hors = 0, py = c.y, pv = null; const A = [], lieux = [];
  while (i < P.length - 1 && n < P.length * 60 + 600) {
    n++; while (i < P.length - 1 && Math.hypot(P[i][0] - c.x, P[i][2] - c.z) < 2.6 + c.v * .25) i++;
    const ecart = (x, z) => { const r = Math.atan2(x, z) - c.h; return Math.atan2(Math.sin(r), Math.cos(r)); }, T = P[i], F = P[Math.min(P.length - 1, i + 4)], da = ecart(T[0] - c.x, T[2] - c.z), tu = Math.abs(ecart(F[0] - T[0], F[2] - T[2])), vt = Math.max(2.2, vmax * (1 - Math.min(.85, tu * 1.4)));
    K.ArrowLeft = da > .03; K.ArrowRight = da < -.03; K.ArrowUp = c.v < vt; K.ArrowDown = c.v > vt + 1; const v0 = c.v; M.step(dt);
    if (v0 > 1 && c.v < 0) { choc++; lieux.push([Math.round(c.x), Math.round(c.z)]); } if (!c.e) hors++; const vy = (c.y - py) / dt; if (pv !== null && n > 30) A.push(Math.abs(vy - pv) / dt); pv = vy; py = c.y;
    ec = Math.max(ec, Math.min(...P.slice(Math.max(0, i - 4), i + 1).map(q => Math.abs(q[1] - c.y)))); if (c.e?.t) { camN++; const g = M.ground(M.cam.position.x, M.cam.position.z, c.gy); if (!g.e || g.d > g.h - .15) cam++; }
  }
  for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) K[k] = false; A.sort((x, y) => x - y); const q = f => +(A[Math.floor((A.length - 1) * f)] || 0).toFixed(2);
  return { fini: i >= P.length - 1, choc, lieux, hors, a50: q(.5), a99: q(.99), amax: q(1), ec: +ec.toFixed(2), cam, camN, n };
}
export default function (max = 40000) {
  const parVoie = new Map(); for (const e of G) if (!(parVoie.get(e.w)?.L >= e.L)) parVoie.set(e.w, e);
  const t0 = performance.now(), R = []; M.G.nu = true;
  try { for (const e of parVoie.values()) { if (e.L < 12) continue; const P = chaine(e); if (P.length < 6) continue; R.push({ nom: e.n || '-', t: e.t, x: Math.round(e.q[0][0]), z: Math.round(e.q[0][2]), ...roule(P) }); if (performance.now() - t0 > max) break; } } finally { M.G.nu = false; }
  const st = L => { const q = (k, f) => L.map(r => r[k]).sort((a, b) => a - b)[Math.floor((L.length - 1) * f)], s = k => L.reduce((t, r) => t + +r[k], 0); return { trajets: L.length, finis: s('fini'), chocs: L.filter(r => r.choc).length, images: s('n'), hors: s('hors'), a99med: q('a99', .5), a99p90: q('a99', .9), amaxp90: q('amax', .9), amax: q('amax', 1), camHors: s('cam'), camN: s('camN') }; };
  return { ms: Math.round(performance.now() - t0), surface: st(R.filter(r => !r.t)), tunnels: st(R.filter(r => r.t)), R };
}
/* Se placer quelque part pour regarder : pose(x, y, z, cap), entree('Tunnel Rocher Palais', 0) */
export function pose(x, y, z, h) { M.setMode('drive', { x, z }); Object.assign(M.car, { x, y, z, gy: y, h, v: 0, vy: 0, e: null }); M.camP.set(x - Math.sin(h) * 6.8, y + 2.5, z - Math.cos(h) * 6.8); for (let i = 0; i < 25; i++) M.step(1 / 30); }
export const bouches = Object.values(adj).flatMap(L => L.some(([e]) => !e.t) ? L.filter(([e]) => e.t).map(([e, d]) => { const q = d > 0 ? e.q : [...e.q].reverse(); return { n: e.n || '-', p: q[0], h: Math.atan2(q[1][0] - q[0][0], q[1][2] - q[0][2]) }; }) : []);
export function entree(n, k = 0, d = 12) { const b = typeof n === 'number' ? bouches[n] : bouches.filter(b => b.n === n)[k], x = b.p[0] - Math.sin(b.h) * d, z = b.p[2] - Math.cos(b.h) * d; pose(x, M.ground(x, z, b.p[1]).y, z, b.h); return b.n + ' ' + b.p.map(Math.round); }
/* l'élimination des objets cachés ne doit rien changer à l'image : compare n vues au hasard, avec et sans. Renvoie les vues qui diffèrent. */
export function occlusion(n = 120, w = 480, h = 300, graine = 1) {
  const { R, rendu, cam, scene, trier, W } = M, gl = R.getContext(), T = new Uint8Array(w * h * 4), V = new Uint8Array(w * h * 4), S = []; let r = graine; const rn = () => (r = r * 16807 % 2147483647) / 2147483647;
  const on = rendu.on; rendu.on = false; M.traffic.me.visible = false; R.setPixelRatio(1); R.setSize(w, h, false); rendu.size(w, h, 0); cam.aspect = w / h; cam.updateProjectionMatrix(); const E = G.filter(e => !e.t && e.c < 9), O = []; let tri = [0, 0]; const t0 = performance.now(); W.layers.mer.visible = false;
  for (let i = 0; i < n && performance.now() - t0 < 50000; i++) {
    const e = E[rn() * E.length | 0], k = rn() * (e.q.length - 1) | 0, q = e.q[k], p = e.q[k + 1], a = Math.atan2(p[0] - q[0], p[2] - q[2]) + (rn() < .6 ? 0 : rn() * 6.28); M.setMode('walk', { x: q[0], z: q[2] }); Object.assign(M.wk, { x: q[0], y: q[1], z: q[2], yaw: a, pitch: rn() * .3 - .05 });
    M.step(0); const f = o => { trier.non = !o; trier(cam, 1, false, true); R.setRenderTarget(null); R.info.autoReset = false; R.info.reset(); R.render(scene, cam); tri[+o] += R.info.render.triangles; gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, o ? V : T); }; f(true); f(false); let c = 0; for (let j = 0; j < T.length; j += 4) if (Math.abs(T[j] - V[j]) + Math.abs(T[j + 1] - V[j + 1]) + Math.abs(T[j + 2] - V[j + 2]) > 24) c++;
    S.push(c); if (c > 12) O.push([c, e.n, ...[q[0], q[1], q[2], a].map(v => +v.toFixed(1))]);
  }
  trier.non = false; rendu.on = on; W.layers.mer.visible = true; M.traffic.me.visible = true; R.info.autoReset = true; dispatchEvent(new Event('resize')); return { vues: S.length, differentes: O.length, pire: Math.max(...S), pixels: w * h, trianglesParVue: tri.map(t => Math.round(t / S.length / 1e3) + 'k'), O: O.sort((a, b) => b[0] - a[0]).slice(0, 14) };
}
/* itinéraires GPS : n départs et arrivées au hasard ; le tracé doit être continu, suivre les routes et respecter les sens uniques */
export async function itineraires(n = 250) {
  const C = M.carte, E = G.filter(e => e.c < 8 && e.L > 10), seg = new Map(), cle = (a, b) => a[0] + ',' + a[1] + '>' + b[0] + ',' + b[1]; for (const e of G) for (let i = 1; i < e.q.length; i++) { const a = [e.q[i - 1][0], e.q[i - 1][2]], b = [e.q[i][0], e.q[i][2]]; seg.set(cle(a, b), 1); if (!e.o) seg.set(cle(b, a), 1); }
  let sans = 0, saut = 0, faux = 0, ms = 0, det = []; for (let i = 0; i < n; i++) { const a = E[Math.random() * E.length | 0], b = E[Math.random() * E.length | 0], p = a.q[a.q.length >> 1], q = b.q[b.q.length >> 1], t = performance.now(); C.viser(q[0], q[2], { x: p[0], z: p[2], y: p[1] }); ms = Math.max(ms, performance.now() - t); await C.pret(); const T = C.gps.trajet; if (!T) { sans++; continue; } for (let k = 1; k < T.length; k++) { const d = Math.hypot(T[k][0] - T[k - 1][0], T[k][1] - T[k - 1][1]); if (d > 60) saut++; if (k > 2 && k < T.length - 2 && d > .01 && !seg.has(cle(T[k - 1], T[k]))) faux++; } const v = Math.hypot(p[0] - q[0], p[2] - q[2]); if (v > 100) det.push(C.gps.reste / v); }
  C.viser(null); det.sort((a, b) => a - b); return { n, sans, sautsPlusDe60m: saut, horsRouteOuSensInterdit: faux, msMax: +ms.toFixed(1), detourMedian: +det[det.length >> 1].toFixed(2), detourP95: +det[det.length * .95 | 0].toFixed(2) };
}
/* chocs : n percussions dans le trafic à la vitesse v (m/s), tous angles. La voiture ne doit ni traverser, ni s'envoler, ni entrer dans un mur,
   et les voitures percutées doivent reprendre la route. */
export async function chocs(n = 60, v = 16) {
  const { contact } = await import('./choc.js'), T = M.traffic, c = M.car, o = { n: 0, touches: 0, traverse: 0, recouvreMax: 0, vMax: 0, nan: 0, enBloc: 0, repris: 0, epaves: 0, creux: [] }, dt = 1 / 60; let t = M.stats().t || 0; const P = E => E[Math.random() * E.length | 0];
  for (let i = 0; i < n; i++) {
    const V = T.C.filter(q => q.e && !q.hit && !q.new && q.e.c < 8); if (!V.length) { T.update(dt, t, c, 420); continue; } const q = P(V), a = q.h + [0, Math.PI, Math.PI / 2, -Math.PI / 2, .6][i % 5], s = Math.sin(a), k = Math.cos(a), D = 6; T.ego = c;
    Object.assign(c, { x: q.x - s * D, z: q.z - k * D, y: q.y, gy: q.y, h: a, v, vl: 0, w: 0, ad: 1, st: 0, e: q.e }); for (const r of T.C) if (r !== q && r.e && Math.hypot(r.x - c.x, r.z - c.z) < 7) r.e = null; o.n++; let touche = false, croise = false; const av = Math.sign((q.x - c.x) * s + (q.z - c.z) * k);
    for (let j = 0; j < 90; j++) { c.x += (Math.sin(c.h) * c.v - Math.cos(c.h) * c.vl) * dt; c.z += (Math.cos(c.h) * c.v + Math.sin(c.h) * c.vl) * dt; c.v *= .985; c.vl *= .9; c.h += (c.w *= .9) * dt; const f = T.percute(c, dt); if (f > .4) touche = true; T.update(dt, t += dt, c, 420);
      if (!isFinite(c.x + c.v + c.vl + q.x + q.h)) { o.nan++; break; } const b = T.corps(q), z = q.e && contact({ x: c.x, z: c.z, h: c.h, L: 2.2, l: .91 }, b); if (z) croise = true; if (z && j > 3) o.recouvreMax = Math.max(o.recouvreMax, z.p); if (q.hit) o.vMax = Math.max(o.vMax, Math.hypot(q.hit.vx, q.hit.vz)); }
    if (touche) o.touches++; if (Math.sign((q.x - c.x) * s + (q.z - c.z) * k) !== av && !touche && croise) o.traverse++; if (q.hit && M.bloque?.(q.x, q.z) && !q.tun) o.enBloc++; c.x += 60; c.z += 60; c.v = 0; const x0 = q.x, z0 = q.z; let m = 0; for (; m < 900 && (q.hit || q.retour) && q.e; m++) T.update(dt, t += dt, { x: x0, y: q.y, z: z0 }, 420); if (q.hit) o.epaves++; else o.repris++;
  } delete o.creux; o.recouvreMax = +o.recouvreMax.toFixed(2); o.vMax = +o.vMax.toFixed(1); return o;
}
/* recouvrements entre voitures du trafic après t secondes simulées, et part des voitures arrêtées */
export async function files(t = 60) {
  const { contact } = await import('./choc.js'), T = M.traffic, c = M.car, o = []; T.ego = null; let u = 0; for (let k = 0; k < t * 20; k++) { T.update(.05, u += .05, c, 420); if (k % 200 !== 199) continue; let n = 0, a = 0, N = 0; const L = T.C.filter(q => q.e); for (let i = 0; i < L.length; i++) { N++; if (L[i].v < .2) a++; for (let j = 0; j < i; j++) if (Math.abs(L[i].y - L[j].y) < 2) { const z = contact(T.corps(L[i]), T.corps(L[j])); if (z && z.p > .15) n++; } } o.push([n, a, N]); } return o;
}
