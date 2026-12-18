import { MathUtils } from "three";

// [voie OSM, altitude initiale, altitude finale, exposant facultatif].
// Profil de jeu en mètres, du premier au dernier sommet de la voie.
// Le sens des voies varie. Les deux branches parallèles du Fairmont restent
// proches en altitude car elles ne sont séparées que de deux mailles.
const profils = [
  // Casino, descente vers l’épingle puis Portier
  [40, 42, 41.5], [1074, 41.5, 39], [578, 39, 24.5],
  [1265, 20.8, 24.5, 3], [41, 20.3, 20.8],
  [2580, 20.3, 18.7], [85, 18.7, 16.8], [3318, 16.2, 15.4],
  [86, 15.4, 14.6], [110, 14.7, 14.6],
  // Tunnel et chicane du port
  [68, 7.6, 14.7], [2757, 7.45, 7.6], [448, 5.95, 7.45],
  [33, 2.85, 5.95], [3284, 2.1, 2.85], [83, 1.6, 2.1],
  // Grille, Sainte-Dévote et montée
  [2274, 1.65, 2.1], [567, 2.1, 2.25], [3313, 2.25, 2.3],
  [505, 2.3, 2.6], [3157, 3.9, 2.6], [3159, 3.6, 3.9], [21, 1.8, 3.6],
  [132, 6.7, 3.9, 2],
  [350, 1.8, 2.4], [845, 2.4, 15.8, 1.4], [100, 36, 15.8],
];

// Projeter les profils sur la grille de 8 m une seule fois, à la création
// du terrain. Les contributions voisines se rejoignent dans les virages.
export function nivelerCircuit(heights, roads) {
  const rayon = 104;
  const marge = rayon / 8;
  const poids = new Float32Array(heights.length);
  const somme = new Float32Array(heights.length);
  const distance2 = new Float32Array(heights.length).fill(Infinity);
  const indices = [];
  function point(x, z, y, pas) {
    const col = Math.round((x + 2048) / 8), row = Math.round((z + 1024) / 8);
    for (let j = row - marge; j <= row + marge; j++) {
      for (let i = col - marge; i <= col + marge; i++) {
        const d2 = (i * 8 - 2048 - x) ** 2 + (j * 8 - 1024 - z) ** 2;
        if (d2 >= rayon ** 2) continue;
        const k = j * 513 + i;
        if (distance2[k] === Infinity) indices.push(k);
        distance2[k] = Math.min(distance2[k], d2);
        if (d2 > 40 ** 2) continue;
        const w = pas * Math.exp(-d2 / (2 * 7 ** 2));
        poids[k] += w;
        somme[k] += w * y;
      }
    }
  }
  for (const [id, debut, fin, exposant = 1] of profils) {
    const path = roads[id][1];
    const longueurs = path.map(([x, z], i) => i
      ? Math.hypot(x - path[i - 1][0], z - path[i - 1][1]) : 0);
    const total = longueurs.reduce((a, b) => a + b, 0);
    let s = 0;
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1], [u, v] = path[i];
      const n = Math.ceil(longueurs[i] / 4);
      if (!n) continue;
      const pas = longueurs[i] / n;
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n;
        point(x + (u - x) * t, z + (v - z) * t,
          MathUtils.lerp(debut, fin, ((s + t * longueurs[i]) / total) ** exposant), pas);
      }
      s += longueurs[i];
    }
  }
  // Entre la chaussée et le relief intact, raccorder les hauteurs par la
  // moyenne des quatre voisins. Réduire la zone de raccord aux abords des
  // quais et conserver le plateau du Casino. Réutiliser les deux tampons.
  for (const k of indices) {
    const d = Math.sqrt(distance2[k]);
    const x = (k % 513) * 8 - 2048, z = Math.floor(k / 513) * 8 - 1024;
    const bord = MathUtils.lerp(64, rayon, MathUtils.smoothstep(x, -320, -150));
    const casino = 1 - MathUtils.smoothstep(Math.hypot(x - 75, z + 105), 32, 42);
    const sol = Math.max(casino, MathUtils.smoothstep(d, bord - 28, bord));
    // Étendre le nivellement de part et d’autre du tunnel jusqu’au port.
    const largeur = 7 + 3 * MathUtils.smoothstep(z, -80, -20);
    const route = (1 - sol) * (1 - MathUtils.smoothstep(d, largeur, largeur + 8));
    somme[k] = (route ? route * somme[k] / poids[k] : 0) + sol * heights[k];
    poids[k] = (1 - sol - route) / 4;
  }
  // Relaxation de Gauss-Seidel sur la bande locale uniquement.
  for (let n = 0; n < 48; n++) {
    for (const k of indices) {
      heights[k] = somme[k] + poids[k] *
        (heights[k - 1] + heights[k + 1] + heights[k - 513] + heights[k + 513]);
    }
  }
}
