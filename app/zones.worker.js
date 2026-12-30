/* lit et prépare les morceaux de ville hors du fil principal ; les tampons sont cédés à la page (transfert), jamais copiés */
import { traite } from './compact.js';
const cours = new Map();
onmessage = async ({ data: q }) => {
  if (q.stop) return void cours.get(q.id)?.abort(); const c = new AbortController(); cours.set(q.id, c);
  try { const M = await traite(q, c.signal); postMessage({ id: q.id, M }, M.filter(m => m.b).map(m => m.b)); } catch (e) { postMessage({ id: q.id, erreur: e.message }); } finally { cours.delete(q.id); }
};
