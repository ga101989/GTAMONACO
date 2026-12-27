/* Chocs entre véhicules, dans le plan : boîtes orientées et impulsion au point de contact (rebond, frottement, rotation).
   Un corps : { x, z, h (cap), vx, vz, w (rotation), L, l (demi-longueur, demi-largeur), m (masse en tonnes) }. */
const coins = b => { const s = Math.sin(b.h), c = Math.cos(b.h); return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [b.x + s * b.L * i + c * b.l * j, b.z + c * b.L * i - s * b.l * j]); };
const dedans = (b, [x, z], e = .02) => { const s = Math.sin(b.h), c = Math.cos(b.h), dx = x - b.x, dz = z - b.z; return Math.abs(dx * s + dz * c) < b.L + e && Math.abs(dx * c - dz * s) < b.l + e; };
/* axe de moindre pénétration, dirigé de a vers b ; null si les boîtes ne se touchent pas */
export function contact(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, R = Math.hypot(a.L, a.l) + Math.hypot(b.L, b.l); if (dx * dx + dz * dz > R * R) return null; let best = null;
  for (const q of [a, b]) for (const [ux, uz] of [[Math.sin(q.h), Math.cos(q.h)], [Math.cos(q.h), -Math.sin(q.h)]]) {
    const r = k => Math.abs(Math.sin(k.h) * ux + Math.cos(k.h) * uz) * k.L + Math.abs(Math.cos(k.h) * ux - Math.sin(k.h) * uz) * k.l, d = dx * ux + dz * uz, p = r(a) + r(b) - Math.abs(d); if (p <= 0) return null; if (!best || p < best.p - 1e-6) best = { p, nx: d < 0 ? -ux : ux, nz: d < 0 ? -uz : uz };
  } return best;
}
/* Cherche le premier instant de contact des dt dernières secondes (à grande vitesse, la pénétration finale tromperait sur la face touchée),
   modifie les vitesses de a et b et renvoie { nx, nz, p (recouvrement restant), dv (violence en m/s) }. */
export function heurte(a, b, dt) {
  const fin = contact(a, b), rx = b.vx - a.vx, rz = b.vz - a.vz, n = Math.min(24, Math.ceil(Math.hypot(rx, rz) * dt / .25)); let c = null, A = a, B = b;
  for (let k = n; k >= 1 && !c; k--) { const t = dt * k / n, a1 = { ...a, x: a.x - a.vx * t, z: a.z - a.vz * t }, b1 = { ...b, x: b.x - b.vx * t, z: b.z - b.vz * t }; c = contact(a1, b1); if (c) { A = a1; B = b1; } }
  c ??= fin; if (!c) return null; const { nx, nz } = c, P = [...coins(A).filter(p => dedans(B, p)), ...coins(B).filter(p => dedans(A, p))]; if (!P.length) P.push([(A.x + B.x) / 2, (A.z + B.z) / 2]);
  const px = P.reduce((s, p) => s + p[0], 0) / P.length, pz = P.reduce((s, p) => s + p[1], 0) / P.length, ax = px - A.x, az = pz - A.z, bx = px - B.x, bz = pz - B.z, I = q => q.m * (q.L * q.L + q.l * q.l) / 3, Ia = I(a), Ib = I(b);
  const vit = () => [b.vx + b.w * bz - a.vx - a.w * az, b.vz - b.w * bx - a.vz + a.w * ax], K = (ux, uz) => { const s = az * ux - ax * uz, t = bz * ux - bx * uz; return 1 / a.m + 1 / b.m + s * s / Ia + t * t / Ib; };
  const pousse = (jx, jz) => { a.vx -= jx / a.m; a.vz -= jz / a.m; a.w -= (az * jx - ax * jz) / Ia; b.vx += jx / b.m; b.vz += jz / b.m; b.w += (bz * jx - bx * jz) / Ib; };
  let [vx, vz] = vit(), vn = vx * nx + vz * nz, dv = 0;
  if (vn < 0) { dv = -vn; const j = (1 + (dv > 1.5 ? .22 : 0)) * dv / K(nx, nz); pousse(nx * j, nz * j);[vx, vz] = vit(); const tx = -nz, tz = nx, vt = vx * tx + vz * tz, f = Math.max(-.35 * j, Math.min(.35 * j, -vt / K(tx, tz))); pousse(tx * f, tz * f); }
  return { nx: fin?.nx ?? nx, nz: fin?.nz ?? nz, p: fin?.p ?? 0, dv };
}
