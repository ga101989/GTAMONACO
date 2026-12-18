import { MathUtils } from "three";

// La grille locale de 513 × 257 sommets a un pas de 8 m. Demander un
// sommet sur huit dans chaque direction, en incluant les quatre bords.
const width = 65, rows = 33;

function point(C, x, z) {
  const east = .8 * (x + 400) + .6 * (z - 150);
  const north = .6 * (x + 400) - .8 * (z - 150);
  return C.Cartographic.fromDegrees(7.425 + east / 80500, 43.735 + north / 111100);
}

function seaLevel(samples) {
  // La Méditerranée au large des deux ports est notre référence verticale.
  // La médiane résiste à quelques tuiles absentes ou à des valeurs aberrantes.
  const sea = [];
  for (let j = 29; j < rows; j++) {
    for (let i = 24; i <= 44; i++) {
      const h = samples[j * width + i]?.height;
      if (Number.isFinite(h)) sea.push(h);
    }
  }
  sea.sort((a, b) => a - b);
  const level = sea[Math.floor(sea.length / 2)];
  return sea.length >= 8 && level >= 30 && level <= 70 ? level : 50;
}

function influence(shore, x, z) {
  // Épargner les deux ports, le Rocher, le circuit, le Casino et ses hôtels.
  // Les marges couvrent aussi le raccord de src/relief.js.
  const centre = Math.hypot(Math.max(-900 - x, 0, x - 490), Math.max(-400 - z, 0, z - 540));
  const fontvieille = Math.hypot(Math.max(-1690 - x, 0, x + 820), Math.max(50 - z, 0, z - 700));
  let d2 = Math.min(centre, fontvieille, 210) ** 2;
  for (let i = 1; i < shore.length && d2 > 106 ** 2; i++) {
    const [a, b] = shore[i - 1], [u, v] = shore[i];
    const dx = u - a, dz = v - b;
    const t = MathUtils.clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    d2 = Math.min(d2, (x - a - t * dx) ** 2 + (z - b - t * dz) ** 2);
  }
  // Une cellule de 64 m mesure 91 m en diagonale. Même la dernière
  // interpolation près des digues doit laisser les deux rives intactes.
  return MathUtils.smoothstep(Math.sqrt(d2), 106, 210);
}

// Limiter les bosses entre deux échantillons, en atténuant seulement la
// correction la plus forte. Les secteurs protégés restent strictement à zéro.
function smooth(correction) {
  for (const step of [1, -1]) {
    let k = step === 1 ? 0 : correction.length - 1;
    for (let n = 0; n < correction.length; n++, k += step) {
      const sign = Math.sign(correction[k]);
      if (!sign) continue;
      const x = k % width;
      let limit = Math.abs(correction[k]);
      for (const stride of [step, step * width]) {
        if (stride === step && (x - step < 0 || x - step >= width)) continue;
        const neighbor = correction[k - stride];
        if (neighbor !== undefined) limit = Math.min(limit, Math.max(0, sign * neighbor) + 6);
      }
      correction[k] = sign * limit;
    }
  }
}

export async function terrainIon(C, data, credit) {
  const provider = await C.createWorldTerrainAsync();
  if (provider.credit) credit?.(provider.credit);
  const points = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < width; i++)
      points.push(point(C, i * 64 - 2048, j * 64 - 1024));
  const samples = await C.sampleTerrainMostDetailed(provider, points);
  const sea = seaLevel(samples);
  const heights = Float32Array.from(data.heights);
  const correction = new Float32Array(points.length);
  let covered = 0, needed = 0;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < width; i++) {
      const k = j * width + i, local = heights[8 * (j * 513 + i)];
      if (local < 3) continue;
      const weight = influence(data.shore, 64 * i - 2048, 64 * j - 1024);
      if (!weight) continue;
      needed++;
      const h = samples[k]?.height - sea;
      if (!Number.isFinite(h) || h < -5 || h > 800) continue;
      covered++;
      // Correction modeste en ville, plus sensible sur les coteaux.
      const hill = MathUtils.smoothstep(local, 45, 145);
      const limit = 3 + 25 * hill;
      correction[k] = weight * MathUtils.clamp((h - local) * (.16 + .62 * hill), -limit, limit);
    }
  }
  if (!covered || covered < needed / 2) throw new Error("Couverture du terrain insuffisante.");
  smooth(correction);

  // Interpoler les écarts plutôt que les altitudes afin de garder les
  // détails à 8 m et de rejoindre en douceur les secteurs sans données.
  for (let z = 0; z < 257; z++) {
    const j = Math.min(rows - 2, Math.floor(z / 8)), v = z / 8 - j;
    for (let x = 0; x < 513; x++) {
      const i = Math.min(width - 2, Math.floor(x / 8)), u = x / 8 - i;
      const k = j * width + i;
      const a = MathUtils.lerp(correction[k], correction[k + 1], u);
      const b = MathUtils.lerp(correction[k + width], correction[k + width + 1], u);
      const index = z * 513 + x;
      const local = heights[index];
      const limit = 3 + 25 * MathUtils.smoothstep(local, 45, 145);
      heights[index] += MathUtils.smoothstep(local, 3, 16) *
        MathUtils.clamp(MathUtils.lerp(a, b, v), -limit, limit);
    }
  }
  return heights;
}
