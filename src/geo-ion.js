import { Matrix4, Vector3 } from "three";

// Repère tangent WGS 84 à l'origine géographique de docs/DONNEES.md.
// La mer est exprimée en mètres au-dessus de l'ellipsoïde.
export function ecefToGame(seaLevel = 50) {
  const lon = 7.425 * Math.PI / 180, lat = 43.735 * Math.PI / 180;
  const f = 1 / 298.257223563, e2 = f * (2 - f);
  const radius = 6378137 / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
  const east = new Vector3(-Math.sin(lon), Math.cos(lon), 0);
  const up = new Vector3(Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat));
  const north = new Vector3().crossVectors(up, east);
  const origin = up.clone().multiplyScalar(radius + seaLevel);
  origin.z -= radius * e2 * up.z;

  // Rotation du littoral identique à la carte OSM. Les lignes projettent
  // les points ECEF sur les axes du jeu, sans redimensionner les tuiles.
  const x = east.clone().multiplyScalar(.8).addScaledVector(north, .6);
  const z = east.clone().multiplyScalar(.6).addScaledVector(north, -.8);
  return new Matrix4().set(
    x.x, x.y, x.z, -400 - x.dot(origin),
    up.x, up.y, up.z, -up.dot(origin),
    z.x, z.y, z.z, 150 - z.dot(origin),
    0, 0, 0, 1,
  );
}
