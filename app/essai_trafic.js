/* Contrôle du trafic, sans affichage. Console : (await import('/essai_trafic.js')).default({ x, z, T })
   Le joueur est immobile en (x, z). T secondes simulées. Compte ce qui se voit : sauts, virages impossibles, sorties de route, voitures qui
   apparaissent ou s'effacent dans le champ, chevauchements, blocages. */
import * as THREE from 'three';
import { ground, roadsAt } from './traffic.js';
import { contact } from './choc.js';
const tour = a => Math.atan2(Math.sin(a), Math.cos(a));
export default async function ({ x = -300, z = 420, T = 60, R = 420, h = null } = {}) {
  const M = window.M, X = M.traffic, dt = 1 / 60, f = { x, y: ground(x, z).y, z }, cam = M.cam, o = { images: 0, km: 0, sauts: 0, sautMax: 0, laterale: 0, latMax: 0, pivots: 0, dehors: 0, mesures: 0, apparait: 0, efface: 0, chev: 0, arrete: 0, bloque: 0, vmax: 0, ms: 0, exemples: [] };
  const av = X.C.map(() => null), fr = new THREE.Frustum(), PM = new THREE.Matrix4(), sp = new THREE.Vector3(), st = X.C.map(() => 0); X.ego = null; X.police = null;
  if (h !== null) { cam.position.set(x - Math.sin(h) * 6, f.y + 2.4, z - Math.cos(h) * 6); cam.lookAt(x + Math.sin(h) * 20, f.y + 1, z + Math.cos(h) * 20); cam.updateMatrixWorld(); }
  fr.setFromProjectionMatrix(PM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth);
  const D = M.brume.portee(), vu = c => { sp.set(c.x, c.y + .8, c.z); return cam.position.distanceTo(sp) < D * .8 && fr.containsPoint(sp) && !M.masque?.(c.x, c.y + 1.4, c.z); }, note = (k, c, v) => { if (o.exemples.length < 14) o.exemples.push([k, Math.round(c.x), Math.round(c.z), +v.toFixed(2)]); };
  let t0 = U0(M); for (let k = 0; k < 8 * 60; k++) X.update(dt, t0 += dt, f, R);
  for (let k = 0; k < T * 60; k++) {
    const a = performance.now(); X.update(dt, t0 += dt, f, R); o.ms += performance.now() - a; o.images++;
    X.C.forEach((c, i) => {
      const p = av[i]; if (!c.e) { if (p && vu(p)) { o.efface++; note('efface', p, 0); } av[i] = null; return; }
      const n = { x: c.x, y: c.y, z: c.z, h: c.h, v: c.v, hit: !!c.hit }; if (!p) { av[i] = n; if (k && vu(n)) { o.apparait++; note('apparait', n, 0); } return; }
      const d = Math.hypot(n.x - p.x, n.z - p.z); if (d > 12) { if (vu(p)) { o.efface++; note('efface', p, d); } if (vu(n)) { o.apparait++; note('apparait', n, d); } av[i] = n; st[i] = 0; return; }
      av[i] = n; if (c.hit || p.hit) return; o.km += d / 1000; o.vmax = Math.max(o.vmax, d / dt * 3.6); const j = d - p.v * dt; if (j > .12) { o.sauts++; if (j > o.sautMax) { o.sautMax = j; } if (j > .5) note('saut', n, j); }
      const w = Math.abs(tour(n.h - p.h)) / dt, al = w * d / dt; if (d / dt > 2) { if (al > 7) o.laterale++; o.latMax = Math.max(o.latMax, al); if (al > 12) note('lateral', n, al); } if (w > .25 && d / dt < w * 3) { o.pivots++; const z = Math.round(n.x / 15) * 15 + '_' + Math.round(n.z / 15) * 15; (o.vire ??= {})[z] = (o.vire[z] || 0) + 1; if (w > 1.2) note('pivot', n, w); }
      if ((k + i) % 6 === 0) { o.mesures++; const b = X.boites[c.m], s = Math.sin(c.h), q = Math.cos(c.h); let hors = 0; for (const u of [1, -1]) for (const v of [1, -1]) { const px = c.x + s * u * b.L * .9 + q * v * b.l, pz = c.z + q * u * b.L * .9 - s * v * b.l; if (!roadsAt(px, pz, .3).some(r => Math.abs(r.y - c.y) < 2.5)) hors++; } if (hors) { o.dehors++; if (hors > 1 && (k % 120) < 6) note('dehors', c, hors); } }
      if (c.v < .3) { o.arrete++; st[i] += dt; if (st[i] > 25 && st[i] < 25 + dt * 1.5) { o.bloque++; note('bloque', c, st[i]); } } else st[i] = 0;
    });
    if (k % 10 === 0) for (let i = 0; i < X.C.length; i++) { const a = X.C[i]; if (!a.e) continue; for (let j = i + 1; j < X.C.length; j++) { const b = X.C[j]; if (!b.e || Math.abs(a.x - b.x) > 5 || Math.abs(a.z - b.z) > 5 || Math.abs(a.y - b.y) > 2) continue; const q = contact(X.corps(a), X.corps(b)); if (q && q.p > .1) { o.chev++; const z = Math.round(a.x / 15) * 15 + '_' + Math.round(a.z / 15) * 15; (o.ou ??= {})[z] = (o.ou[z] || 0) + 1; const paire = a.n + '_' + b.n; if (!(o.paires ??= new Set()).has(paire)) o.paires.add(paire); if (q.p > .5 && !o.paires.has(paire + 'x') && o.paires.add(paire + 'x') && (o.qui ??= []).length < 14) o.qui.push([a, b].map(c => `n${c.n} ${c.x.toFixed(1)},${c.z.toFixed(1)} h${c.h.toFixed(2)} v${c.v.toFixed(1)} e${c.e.i} ln${c.ln} lat${c.lat.toFixed(1)}>${c.latT.toFixed(1)} g${c.g.toFixed(1)} sl${c.sl.toFixed(1)} att${c.att.toFixed(0)} dh${c.dh.toFixed(2)}`).join(' // ') + ' p' + q.p.toFixed(2)); } } }
    if (k % 240 === 0) await new Promise(r => setTimeout(r, 0));
  }
  const nb = X.C.filter(c => c.e).length; o.ms = +(o.ms / o.images).toFixed(2); o.parKm = { sauts: +(o.sauts / o.km).toFixed(2), laterale: +(o.laterale / o.km).toFixed(2), pivots: +(o.pivots / o.km).toFixed(2) }; o.dehors = (o.dehors / o.mesures * 100).toFixed(1) + ' %'; o.arrete = (o.arrete / o.images / nb * 100).toFixed(1) + ' %'; for (const k of ['km', 'sautMax', 'latMax', 'vmax']) o[k] = +o[k].toFixed(1); o.voitures = nb; o.paires = o.paires?.size || 0; if (o.vire) o.vire = Object.entries(o.vire).sort((a, b) => b[1] - a[1]).slice(0, 12).join(' | '); o.vmoy = +(o.km * 3600 / T / nb).toFixed(1); return o;
}
const U0 = M => M.U.time.value;
