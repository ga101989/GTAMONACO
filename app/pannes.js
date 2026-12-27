/* Pannes de la voiture conduite : voyants moteur et transmission, à deux niveaux (1 orange, 2 rouge), un état par voiture.
   Deux causes par organe : les chocs s'accumulent et restent jusqu'au dépannage ; la chaleur monte quand on force et retombe quand on roule doucement. */
/* force : secondes à fond au-dessus de 120 km/h (moteur) ou frein à main tiré en accélérant (transmission) avant le voyant orange ;
   repos : secondes pour refroidir d'autant ; choc : m/s à encaisser en tout avant le voyant orange */
export const reglage = { moteur: { force: 9, repos: 24 }, boite: { force: 6, repos: 20 }, choc: 22 };
const neuve = () => ({ moteur: { chaud: 0, choc: 0, n: 0 }, boite: { chaud: 0, choc: 0, n: 0 } }), E = {}; let V = neuve(), id = '', repos = 0; const attente = { moteur: 0, boite: 0 };
/* v : violence en m/s ; arriere : choc par l'arrière ou par le côté, la transmission prend plus que le moteur */
export function choc(v, arriere) { if (v < 1.5 || repos > 0) return; repos = .35; const d = (v - 1) / reglage.choc, [a, b] = arriere ? ['boite', 'moteur'] : ['moteur', 'boite']; V[a].choc = Math.min(2.5, V[a].choc + d); V[b].choc = Math.min(2.5, V[b].choc + d * .4); }
/* un voyant de surchauffe ne s'éteint qu'une fois l'organe bien refroidi, pour ne pas clignoter autour du seuil */
const niveau = o => Math.max(o.choc >= 2 ? 2 : o.choc >= 1 ? 1 : 0, o.chaud >= (o.n > 1 ? 1.5 : 2) ? 2 : o.chaud >= (o.n ? .45 : 1) ? 1 : 0);
const TXT = {
  moteur: { chaud: ['Moteur en surchauffe · lève le pied', 'Surchauffe moteur grave · arrête-toi'], choc: ['Défaut moteur · touche R : dépannage', 'Panne moteur, arrête-toi · touche R : dépannage'] },
  boite: { chaud: ['Transmission en surchauffe · relâche le frein à main', 'Surchauffe transmission grave · arrête-toi'], choc: ['Défaut de transmission · touche R : dépannage', 'Panne de transmission, arrête-toi · touche R : dépannage'] }
};
/* e : v (m/s), gaz, frein (frein à main), libre (faux pendant un ralenti d'accident : l'alerte attend). Renvoie l'alerte à donner : { texte, grave } */
export function maj(dt, voiture, e) {
  if (voiture !== id) { id = voiture; V = E[id] ??= neuve(); attente.moteur = attente.boite = 0; } repos -= dt; const k = Math.abs(e.v) * 3.6, m = V.moteur, b = V.boite, R = reglage;
  const f = e.gaz ? Math.min(1, Math.max(0, (k - 50) / 70)) : 0; m.chaud = Math.max(0, Math.min(2.4, m.chaud + (f ? f / R.moteur.force : -1 / R.moteur.repos) * dt)); b.chaud = Math.max(0, Math.min(2.4, b.chaud + (e.frein && e.gaz && k > 14 ? 1 / R.boite.force : -1 / R.boite.repos) * dt));
  for (const o in attente) { const p = V[o], n = niveau(p); if (n > p.n) attente[o] = n; else if (n < attente[o]) attente[o] = 0; p.n = n; }
  if (!e.libre) return null; const o = attente.moteur >= attente.boite ? 'moteur' : 'boite', n = attente[o]; if (!n) return null; const p = V[o], c = p.choc >= n ? 'choc' : 'chaud'; attente.moteur = attente.boite = 0; return { texte: TXT[o][c][n - 1], grave: n > 1 };
}
/* rappel, un seul coup de carillon : limitation qu'on vient de dépasser. Il ne revient qu'après une seconde passée sous la limitation */
let trop = false, sous = 0;
export function rappel(dt, v, limite) {
  const k = Math.round(Math.abs(v) * 3.6); let b = false; if (limite && k > limite) { b = !trop; trop = true; sous = 0; } else if (trop && (sous += dt) > 1) trop = false; return b;
}
export const voyants = () => ({ moteur: V.moteur.n, boite: V.boite.n, electrique: id === 'born' });
export const abimee = () => V.moteur.choc >= 1 || V.boite.choc >= 1;
export function repare(voiture = id) { const n = neuve(); if (voiture === id) V = n; E[voiture] = n; attente.moteur = attente.boite = 0; }
export const etat = () => V;
/* dessins des voyants, 48 × 34, centrés sur (24, 17) : bloc moteur (avec un éclair sur l'électrique), roue dentée avec un point d'exclamation */
const dents = () => { let s = ''; for (let i = 0; i < 9; i++) for (const [a, r] of [[-.2, 12.5], [-.13, 16], [.13, 16], [.2, 12.5]]) { const t = (i + a * 1.25) / 9 * Math.PI * 2; s += (s ? 'L' : 'M') + (24 + Math.sin(t) * r).toFixed(2) + ' ' + (17 - Math.cos(t) * r).toFixed(2); } return s + 'Z'; };
export const DESSIN = { moteur: 'M15 9V5H9V1.500H28V5H22V9H30L36 15H40V11H45.500V29H40V25H36L32 32H16L11 26H6.500V31H2.500V13H6.500V18H10V9Z', eclair: 'M24.500 11 17 21.500H22.500L20.500 29 28.500 18.500H23Z', boite: dents(), point: 'M22.300 9.500H25.700L25 19H23ZM22.400 21.300H25.600V24.500H22.400Z' };
const TEINTE = ['', '#ffab1a', '#ff3528']; let P;
/* dans un tableau de bord : seuls les voyants allumés se dessinent. a et b : places du moteur et de la transmission ; k : échelle */
export function dessine(g, p, a, b, k) {
  if (!p || !p.moteur && !p.boite) return; P ||= Object.fromEntries(Object.entries(DESSIN).map(([n, d]) => [n, new Path2D(d)]));
  for (const [n, q, plein, [x, y]] of [[p.moteur, P.moteur, p.electrique && P.eclair, a], [p.boite, P.boite, P.point, b]]) { if (!n) continue; g.save(); g.translate(x - 24 * k, y - 17 * k); g.scale(k, k); g.lineJoin = 'round'; g.lineWidth = 2.8; g.strokeStyle = g.fillStyle = TEINTE[n]; g.stroke(q); if (plein) g.fill(plein); g.restore(); }
}
