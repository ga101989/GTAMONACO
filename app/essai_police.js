/* Banc d'essai de la poursuite (non chargé par la page). Un pilote suit des trajets au hasard à vitesse donnée ; on relève l'issue,
   la distance au fourgon, le temps passé coincé et les passages dans un mur. */
import * as pol from './police.js';
const M = window.M, tour = a => Math.atan2(Math.sin(a), Math.cos(a)); M.radars.reglage.on = false;
let gr = 7; const alea = () => (gr = gr * 16807 % 2147483647) / 2147483647;
export function un(kmh, depart, T = 60) {
  const c = M.car, E = M.W.graph.filter(e => e.c < 6 && !e.t && e.L > 20), but = () => { const e = E[alea() * E.length | 0], q = e.q[e.q.length >> 1]; return { x: q[0], y: q[1], z: q[2] }; }; M.setMode('drive', depart); let P = null; for (let k = 0; k < 20 && !(P?.at(-1).m > 900); k++) P = pol.chemin(c, c.h, but(), true); if (!P) return null; let i = 0;
  const avance = () => { while (i < P.length - 1 && Math.hypot(P[i].x - c.x, P[i].z - c.z) < 3 + Math.abs(c.v) * .35) i++; const p = P[i], a = tour(Math.atan2(p.x - c.x, p.z - c.z) - c.h); c.h += Math.max(-2.2 / 60, Math.min(2.2 / 60, a * .18)); const vise = Math.min(kmh / 3.6, Math.abs(a) > .5 ? 7 : 99, 5 + 60 / (1 + Math.abs(a) * 60)); c.v += Math.max(-.16, Math.min(.085, vise - c.v)); };
  c.v = 8; for (let k = 0; k < 30; k++) { avance(); M.step(1 / 60); } pol.alerte(c); const o = { kmh, issue: 'poursuite', t: 0, min: 999, moy: 0, coince: 0, mur: 0, hors: 0, n: 0, vP: 0, choc: 0 }; let parti = false;
  for (let k = 0; k < T * 60; k++) { if (i >= P.length - 2) { P = pol.chemin(c, c.h, but(), true) || P; i = 0; } avance(); M.step(1 / 60); const p = pol.etat(); if (!p) { if (parti) { o.issue = 'seme'; break; } if (k > 200) { o.issue = 'pas parti'; break; } continue; } if (!parti) o.d0 = Math.round(p.dist); parti = true; if (p.etat === 'arret') { o.issue = 'arrete'; break; } o.n++; o.t = +p.t.toFixed(1); o.min = Math.min(o.min, p.dist); o.moy += p.dist; if (Math.abs(p.v) < .7) o.coince++; if (M.bloque(p.x, p.z) && !p.e?.t) o.mur++; if (!p.e) o.hors++; o.vP = Math.max(o.vP, p.v * 3.6); }
  for (const k of ['coince', 'mur', 'hors']) o[k] = +(o[k] / Math.max(1, o.n)).toFixed(2); o.moy = Math.round(o.moy / Math.max(1, o.n)); o.min = +o.min.toFixed(1); o.vP = Math.round(o.vP); pol.arrete(); return o;
}
