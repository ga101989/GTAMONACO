import { delta } from "./conduite.js";

// Aide à la conduite à partir d'un itinéraire (polyligne monde, dans le sens du
// trajet). On projette le joueur sur la route, on cherche le prochain virage
// marqué et sa distance, et on mesure l'écart à la route pour le recalcul.

// Cap d'une direction : 0 vers l'avant du joueur (−z), positif vers la droite.
// Même convention que le radar, dont la carte tourne de yaw pour mettre l'avant
// en haut ; un angle rendu tel quel oriente donc correctement la flèche.
const bearing = (dx, dz) => Math.atan2(dx, -dz);

export function guide(route, px, pz, yaw = 0, turnAngle = 0.34) {
  if (!route || route.length < 2) return null;
  // 1) Segment le plus proche et point projeté.
  let best = Infinity, si = 0, qx = route[0][0], qz = route[0][1];
  for (let i = 0; i < route.length - 1; i++) {
    const [ax, az] = route[i], [bx, bz] = route[i + 1];
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
    const x = ax + t * dx, z = az + t * dz, d = Math.hypot(px - x, pz - z);
    if (d < best) { best = d; si = i; qx = x; qz = z; }
  }
  // 2) Avancer sur la route jusqu'au premier changement de cap marqué.
  let arc = Math.hypot(route[si + 1][0] - qx, route[si + 1][1] - qz);
  let turn = null, distance = arc;
  for (let k = si + 1; k < route.length - 1; k++) {
    const [ax, az] = route[k - 1], [bx, bz] = route[k], [cx, cz] = route[k + 1];
    const a = delta(bearing(cx - bx, cz - bz) - bearing(bx - ax, bz - az));
    if (Math.abs(a) >= turnAngle) { turn = a; distance = arc; break; }
    arc += Math.hypot(route[k + 1][0] - bx, route[k + 1][1] - bz);
  }
  if (turn === null) distance = arc; // plus de virage : tout droit jusqu'à l'arrivée
  // 3) Direction pour rejoindre la route et cap vers la destination finale,
  //    tous deux relatifs au cap du joueur (0 = tout droit, + = droite).
  const rejoin = delta(bearing(qx - px, qz - pz) + yaw);
  const [gx, gz] = route[route.length - 1];
  const goal = delta(bearing(gx - px, gz - pz) + yaw);
  const goalDist = Math.hypot(gx - px, gz - pz);
  return { off: best, distance, turn: turn ?? 0, arrival: turn === null, rejoin, goal, goalDist };
}
