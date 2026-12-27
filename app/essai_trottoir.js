// Banc : la voiture quitte la chaussée de biais, un peu partout, d'un côté puis de l'autre. On compte les chutes (sol qui se dérobe d'un coup)
// et la hauteur de bordure franchie. Dans la console : (await import('./essai_trottoir.js')).default(1500)
import { blocked as bloque, barrHit as obstacle } from './world.js';
export default function (n = 1500, v = 11, angle = .6, graine = 1) {
  const M = window.M, c = M.car, G = M.G, nu = G.nu, vis = M.traffic.me.visible; let s = graine; const rn = () => (s = (s * 16807) % 2147483647) / 2147483647, E = M.W.graph.filter(e => e.c < 8 && !e.t && e.L > 10), o = { essais: 0, chutes: 0, arrets: 0, trottoir: 0, monte: 0, lieux: [], causes: { vide: 0, mur: 0, ilot: 0, talus: 0, autre: 0 } };
  G.nu = true; M.traffic.me.visible = false; const t0 = performance.now();
  for (let i = 0; i < n && performance.now() - t0 < 38000; i++) {
    const e = E[Math.floor(rn() * E.length)], k = 1 + Math.floor(rn() * (e.q.length - 1)), a = e.q[k - 1], b = e.q[k], cote = rn() < .5 ? 1 : -1, h = Math.atan2(b[0] - a[0], b[2] - a[2]) + cote * angle;
    Object.assign(c, { x: a[0], z: a[2], y: a[1], gy: a[1], vy: 0, h, v, vl: 0, st: 0, w: 0, ad: 1, e: M.ground(a[0], a[2], a[1]).e }); let gy = a[1], chute = 0, stop = 0, tr = 0;
    for (let j = 0; j < 110; j++) { c.v = Math.max(c.v, stop ? -9 : 9); M.step(1 / 60); const d = gy - c.gy; if (d > chute) chute = d; if (d < -.05 && d > -.4) tr = 1; gy = c.gy; if (c.v < 0) { stop = 1; const S = Math.sin(c.h), C = Math.cos(c.h), g = M.ground(c.x + S * .4, c.z + C * .4, c.gy), q = M.ground(c.x + S * 2.4, c.z + C * 2.4, c.gy); o.causes[c.gy - g.y > .75 || !q.e && c.gy - q.y > 1.6 ? 'vide' : bloque(c.x + S * 2.4, c.z + C * 2.4) ? 'mur' : obstacle(c.x + S * 1.8, c.z + C * 1.8, c.y) ? 'ilot' : g.y - c.gy > .85 || q.y - c.gy > 1.6 ? 'talus' : 'autre']++; break; } }
    o.essais++; o.arrets += stop; o.monte += tr; if (chute > .6) { o.chutes++; if (o.lieux.length < 25) o.lieux.push([Math.round(a[0]), Math.round(a[2]), +chute.toFixed(1), e.n]); }
  }
  G.nu = nu; M.traffic.me.visible = vis; o.ms = Math.round(performance.now() - t0); return o;
}
