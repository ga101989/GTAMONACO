/* Cadran du véhicule : vitesse à aiguille et en chiffres, zone au-delà de la limitation en rouge, compte-tours, rapport engagé, frein à main.
   Le panneau de limitation rebondit tant que la vitesse affichée la dépasse. */
import { DESSIN } from './pannes.js';
const VM = 240, C = 120, NS = 'http://www.w3.org/2000/svg', angle = v => -135 + Math.min(1, Math.max(0, v) / VM) * 270, pt = (a, r) => [C + Math.sin(a * Math.PI / 180) * r, C - Math.cos(a * Math.PI / 180) * r];
const arc = (r, a, b) => { const [x, y] = pt(a, r), [u, v] = pt(b, r); return `M${x.toFixed(2)} ${y.toFixed(2)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${u.toFixed(2)} ${v.toFixed(2)}`; };
const el = (n, o, p) => { const e = document.createElementNS(NS, n); for (const k in o) e.setAttribute(k, o[k]); p.append(e); return e; }, $ = s => document.querySelector(s);
const svg = $('#cad'), lim = $('#lim'), sp = $('#sp'), ra = $('#ra');
el('circle', { cx: C, cy: C, r: 116, class: 'fond' }, svg); el('path', { d: arc(109, -135, 135), class: 'piste' }, svg);
for (let v = 0; v <= VM; v += 10) { const a = angle(v), g = v % 40 === 0, [x, y] = pt(a, 103), [u, w] = pt(a, g ? 91 : v % 20 ? 99 : 96); el('path', { d: `M${x} ${y}L${u} ${w}`, class: g ? 'gd' : 'pt' }, svg); if (v % 80 === 0) { const [i, j] = pt(a, 79); el('text', { x: i, y: j }, svg).textContent = v; } }
const vit = el('path', { d: arc(109, -135, 135), class: 'vit', pathLength: 270 }, svg), exc = el('path', { class: 'exc' }, svg), rep = el('path', { class: 'rep' }, svg);
el('path', { d: arc(62, -120, -60), class: 'piste fin' }, svg); const tr = el('path', { d: arc(62, -120, -60), class: 'tr', pathLength: 100 }, svg);
const aig = el('path', { d: `M${C - 3.4} ${C - 68}L${C} ${C - 107}L${C + 3.4} ${C - 68}Z`, class: 'aig' }, svg);
let L = 50, kv = -1, trop = null, rap = '', lv = 0;
export function maj(v, limite, boite, frein, dt) {
  const k = Math.abs(v) * 3.6, n = Math.round(k); lv += (k - lv) * Math.min(1, dt * 14); if (limite) { if (limite !== L || rep.dataset.l !== String(limite)) { L = limite; lim.textContent = L; lim.setAttribute('aria-label', 'Limitation : ' + L + ' km/h'); rep.dataset.l = L; const a = angle(L), [x, y] = pt(a, 114), [u, w] = pt(a, 88); rep.setAttribute('d', `M${x} ${y}L${u} ${w}`); } }
  if (n !== kv) { kv = n; sp.textContent = n; } const a = angle(lv), b = angle(L); aig.style.transform = `rotate(${a.toFixed(2)}deg)`; vit.style.strokeDasharray = `${(Math.min(a, b) + 135).toFixed(1)} 400`; exc.setAttribute('d', a > b + .3 ? arc(109, b, a) : ''); tr.style.strokeDasharray = `${Math.min(100, boite.regime / (boite.unique ? 125 : boite.max / 100)).toFixed(1)} 200`; tr.classList.toggle('haut', !boite.unique && boite.regime > boite.max * .73);
  const t = n > L; if (t !== trop) { trop = t; lim.classList.toggle('trop', t); $('#hud').classList.toggle('trop', t); } const r = frein ? 'P' : v < -.3 ? 'R' : n === 0 ? 'N' : boite.unique ? 'D' : 'D' + (boite.n + 1); if (r !== rap) { rap = r; ra.textContent = r; ra.classList.toggle('frein', !!frein); }
}
/* voyants de panne, à droite du cadran ; un appui dépanne la voiture quand elle est abîmée */
const pa = $('#pannes'); let vp = ''; for (const n of ['moteur', 'boite']) { const s = el('svg', { viewBox: '-2 -1 52 36', class: n }, pa); el('path', { d: DESSIN[n], class: 'trait' }, s); el('path', { d: n === 'boite' ? DESSIN.point : DESSIN.eclair, class: 'plein' }, s); }
export function voyants(p, abimee) {
  const c = [p.moteur, p.boite, p.electrique, abimee].join(); if (c === vp) return; vp = c; pa.hidden = !p.moteur && !p.boite; pa.classList.toggle('electrique', p.electrique); [p.moteur, p.boite].forEach((n, i) => { const s = pa.children[i]; s.style.display = n ? '' : 'none'; s.classList.toggle('grave', n > 1); });
  const t = [p.moteur && 'défaut moteur', p.boite && 'défaut de transmission'].filter(Boolean).join(', '); pa.setAttribute('aria-label', 'Voyants : ' + t + (abimee ? '. Dépanner la voiture' : '')); pa.title = abimee ? 'Dépanner la voiture (R)' : t; pa.disabled = !abimee;
}
export const limite = () => L;
