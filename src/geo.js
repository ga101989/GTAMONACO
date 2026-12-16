// Repère métrique de l'extrait OSM de Riviera, décrit dans docs/DONNEES.md.
// La matrice qui transforme (x,z) en (est,nord) est sa propre inverse.
const lon0 = 7.425, lat0 = 43.735;
const eastScale = 80500, northScale = 111100;
const x0 = -400, z0 = 150;

export function toGeo(x, z) {
  const u = x - x0, v = z - z0;
  return {
    lon: lon0 + (.8 * u + .6 * v) / eastScale,
    lat: lat0 + (.6 * u - .8 * v) / northScale,
  };
}

export function fromGeo(lon, lat) {
  const east = (lon - lon0) * eastScale;
  const north = (lat - lat0) * northScale;
  return {
    x: x0 + .8 * east + .6 * north,
    z: z0 + .6 * east - .8 * north,
  };
}

// Lacet Three.js en radians, avant vers −Z. Cap horaire depuis le nord,
// en degrés dans [0, 360[. Cesium.Camera attend ensuite des radians.
export function heading(yaw) {
  const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
  const east = .8 * dx + .6 * dz, north = .6 * dx - .8 * dz;
  return (Math.atan2(east, north) * 180 / Math.PI + 360) % 360;
}
