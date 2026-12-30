/* reçoit une liste de dessins à faire, les rend un par un ; les tableaux sont cédés à la page (transfert), jamais copiés */
import { DESSINS } from './dessins.js';
const tampons = (o, L = []) => { for (const v of Object.values(o)) if (ArrayBuffer.isView(v)) L.push(v.buffer); else if (v && typeof v === 'object') tampons(v, L); return L; };
onmessage = e => { for (const n of e.data) { try { const r = DESSINS[n](); postMessage({ n, r }, tampons(r)); } catch (x) { postMessage({ n, erreur: x.message }); } } };
