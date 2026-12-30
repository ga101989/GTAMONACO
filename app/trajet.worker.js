/* premier message : le réseau (trajet.js, emballe) ; les suivants : { id, x, z, y, but }. Réponse : { id, reste, T : x, z, x, z… (tampon cédé) ou null } */
import { deballe, voisins, itineraire } from './trajet.js';
let E = null, adj = null; onmessage = ({ data: d }) => {
  if (d instanceof Float64Array) { E = deballe(d); adj = voisins(E); return; } const r = itineraire(E, adj, d.x, d.z, d.y, d.but); if (!r) return postMessage({ id: d.id, T: null, reste: 0 });
  const T = new Float64Array(r.trajet.length * 2); r.trajet.forEach((p, i) => { T[i * 2] = p[0]; T[i * 2 + 1] = p[1]; }); postMessage({ id: d.id, T, reste: r.reste }, [T.buffer]);
};
