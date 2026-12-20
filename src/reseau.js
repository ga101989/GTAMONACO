// Réseau routier pour l'itinéraire GPS : les sommets des polylignes deviennent
// des nœuds reliés le long de chaque voie, et A* fournit le plus court chemin.
// Les sommets proches (même carrefour OSM, à quelques décimètres près) sont
// fusionnés par une grille spatiale, sinon le graphe resterait morcelé.

const MERGE = 5; // distance de fusion des sommets (m) : soude les carrefours

// Simplification de Ramer–Douglas–Peucker : supprime les sommets quasi alignés
// pour que la détection de virage ne réagisse qu'aux vrais changements de cap.
function simplify(pts, tol = 3.5) {
  if (pts.length < 3) return pts;
  const keep = new Array(pts.length).fill(false);
  keep[0] = keep[pts.length - 1] = true;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, az] = pts[a], [bx, bz] = pts[b];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
    let idx = -1, max = tol;
    for (let i = a + 1; i < b; i++) {
      const [x, z] = pts[i];
      const d = Math.abs((x - ax) * dz - (z - az) * dx) / len;
      if (d > max) { max = d; idx = i; }
    }
    if (idx >= 0) { keep[idx] = true; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

export function network(polylines) {
  const nodes = [];
  const grid = new Map(); // "cx,cz" -> [index]
  const cell = (v) => Math.floor(v / MERGE);
  function node(x, z) {
    const cx = cell(x), cz = cell(z);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const bucket = grid.get(cx + i + "," + (cz + j));
        if (bucket)
          for (const idx of bucket)
            if ((nodes[idx].x - x) ** 2 + (nodes[idx].z - z) ** 2 <= MERGE * MERGE)
              return idx;
      }
    const idx = nodes.length;
    nodes.push({ x, z, adj: new Map() });
    const bk = cx + "," + cz;
    (grid.get(bk) || grid.set(bk, []).get(bk)).push(idx);
    return idx;
  }
  function link(a, b) {
    if (a === b) return;
    const d = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
    if ((nodes[a].adj.get(b) ?? Infinity) > d) {
      nodes[a].adj.set(b, d);
      nodes[b].adj.set(a, d);
    }
  }
  for (const p of polylines) {
    let prev = -1;
    for (const [x, z] of p) {
      const n = node(x, z);
      if (prev >= 0) link(prev, n);
      prev = n;
    }
  }
  // Plus grande composante connexe : on y rattache le départ et l'arrivée afin
  // qu'un itinéraire existe toujours, même si la route cliquée est sur un îlot.
  const comp = new Int32Array(nodes.length).fill(-1);
  let main = [];
  for (let s = 0; s < nodes.length; s++) {
    if (comp[s] >= 0) continue;
    const group = [], stack = [s];
    comp[s] = s;
    while (stack.length) {
      const u = stack.pop();
      group.push(u);
      for (const v of nodes[u].adj.keys())
        if (comp[v] < 0) { comp[v] = s; stack.push(v); }
    }
    if (group.length > main.length) main = group;
  }
  function nearest(x, z) {
    let best = Infinity, r = -1;
    for (const i of main) {
      const d = (nodes[i].x - x) ** 2 + (nodes[i].z - z) ** 2;
      if (d < best) { best = d; r = i; }
    }
    return r;
  }
  // A* entre les nœuds les plus proches du départ et de l'arrivée.
  function route(sx, sz, gx, gz) {
    const start = nearest(sx, sz), goal = nearest(gx, gz);
    if (start < 0 || goal < 0) return null;
    const gn = nodes[goal];
    const h = (i) => Math.hypot(nodes[i].x - gn.x, nodes[i].z - gn.z);
    const open = new Set([start]);
    const g = new Map([[start, 0]]);
    const f = new Map([[start, h(start)]]);
    const from = new Map();
    const done = new Set();
    let guard = 120000;
    while (open.size && guard-- > 0) {
      let cur = -1, cf = Infinity;
      for (const i of open) {
        const v = f.get(i);
        if (v < cf) { cf = v; cur = i; }
      }
      if (cur === goal) break;
      open.delete(cur);
      done.add(cur);
      const gc = g.get(cur);
      for (const [nb, cost] of nodes[cur].adj) {
        if (done.has(nb)) continue;
        const ng = gc + cost;
        if (ng < (g.get(nb) ?? Infinity)) {
          from.set(nb, cur);
          g.set(nb, ng);
          f.set(nb, ng + h(nb));
          open.add(nb);
        }
      }
    }
    if (goal !== start && !from.has(goal)) return null;
    const path = [];
    for (let i = goal; i !== undefined; i = from.get(i)) {
      path.push([nodes[i].x, nodes[i].z]);
      if (i === start) break;
    }
    path.reverse();
    const out = simplify(path);
    out.push([gx, gz]); // viser exactement le point demandé
    return out;
  }
  return { route, nearest, size: nodes.length };
}
