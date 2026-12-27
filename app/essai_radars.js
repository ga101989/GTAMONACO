/* Banc d'essai des radars (non chargé par la page) : (await import('/essai_radars.js')).default() → tableau et planche-contact. */
const M = window.M;
export function lance(r, sens, kmh, D = 34) {
  const c = M.car; let b = null; for (const g of M.W.graph) { if (g.t) continue; for (const q of g.q) { const x = r.x - r.dx * D * sens, z = r.z - r.dz * D * sens, d = Math.hypot(q[0] - x, q[2] - z) + Math.abs(q[1] - r.y) * .5 + (g.n === r.nom ? 0 : 12) + (g.c > 5 ? 20 : 0); if (!b || d < b.d) b = { d, g, q }; } }
  const { g, q } = b, i = g.q.indexOf(q), a = g.q[Math.max(0, i - 1)], e = g.q[Math.min(g.q.length - 1, i + 1)]; let tx = e[0] - a[0], tz = e[2] - a[2]; const l = Math.hypot(tx, tz), s = tx * r.dx + tz * r.dz > 0 ? sens : -sens; tx *= s / l; tz *= s / l; if (g.o && s < 0) return null; const o = g.o ? 0 : q[3] * .5, x = q[0] - tz * o, z = q[2] + tx * o;
  M.setMode('drive', { x, z }); Object.assign(c, { x, z, y: q[1], gy: q[1], h: Math.atan2(tx, tz), v: kmh / 3.6, e: g, st: 0, vl: 0, w: 0, p: 0, r: 0 }); M.traffic.degage(x, z, 20); return g;
}
/* roule tout droit vers le radar en suivant l'axe de la rue ; s'arrête au flash */
export function va(r, sens, kmh) { const g = lance(r, sens, kmh); if (!g) return null; const c = M.car; for (let i = 0; i < 400; i++) { c.v = kmh / 3.6; M.step(1 / 60); if (M.radars.cine()) return { i, k: kmh }; const p = (c.x - r.x) * r.dx * sens + (c.z - r.z) * r.dz * sens; if (p > 12) return { rate: true }; } return { rate: true }; }
export default async function (kmh = 90, seuls = null) {
  const cv = document.createElement('canvas'), W = 300, H = 190, o = []; cv.width = W * 6; cv.height = H * 6; const g = cv.getContext('2d'); let n = 0; M.radars.reglage.on = true; M.changeVue(0);
  for (const [i, r] of M.W.radars.entries()) for (const s of [1, -1]) {
    if (seuls && !seuls.includes(i)) continue;     r.pret = true; const sage = va(r, s, 44); if (!sage) continue; const faux = !!M.radars.cine(); r.pret = true; const f = va(r, s, kmh), t = [i, s, faux ? 'FAUX' : 'ok', f?.rate ? 'RATE' : 'flash']; if (M.radars.cine()) { for (let j = 0; j < 75; j++) M.step(1 / 60); const c = M.cam.position, S = document.querySelector('#c'), w = Math.min(S.width, S.height * W / H), h = w * H / W; g.drawImage(S, (S.width - w) / 2, (S.height - h) / 2, w, h, n % 6 * W, (n / 6 | 0) * H, W, H); g.fillStyle = '#ff0'; g.font = '700 22px Arial'; g.fillText(i + (s > 0 ? '+' : '−'), n % 6 * W + 6, (n / 6 | 0) * H + 24); n++; t.push(+Math.hypot(c.x - M.car.x, c.z - M.car.z).toFixed(1), M.bloque(c.x, c.z) ? 'MUR' : 'libre'); for (let j = 0; j < 100; j++) M.step(1 / 60); if (M.radars.cine()) t.push('BLOQUE'); } o.push(t); await new Promise(r => setTimeout(r));
  } return { o, cv };
}
