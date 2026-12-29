/* Écrans du tableau de bord, communs aux voitures : toile dessinée en 2D, lumineuse, et carte GPS. */
import * as THREE from 'three';
import { ecran } from './carte.js';
export const POL = '-apple-system,"Helvetica Neue",Arial,sans-serif';
export const toile = (w, h, definition = 1) => { const c = document.createElement('canvas'); c.width = w * definition; c.height = h * definition; const g = c.getContext('2d', { alpha: false }); g.scale(definition, definition); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { g, t, w, h }; };
export const lumineux = (t, n) => new THREE.MeshStandardMaterial({ name: n, color: 0x000000, emissive: 0xffffff, emissiveMap: t, roughness: .35, metalness: 0 });
/* carte GPS : L × H mètres, l × h pixels, redessinée quinze fois par seconde quand on la regarde */
export function gps(L, H, l, h) { const T = toile(l, h), me = new THREE.Mesh(new THREE.PlaneGeometry(L, H), lumineux(T.t, 'gps')); let t = 9; return { me, maj(car, dt, dedans, rue) { if (!dedans) { t = 9; return; } t += dt; if (t > .066) { ecran(T.g, l, h, car, t, rue); t = 0; T.t.needsUpdate = true; } } }; }
/* panneau de limitation */
export const panneau = (g, n, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = r * .25; g.strokeStyle = '#d3112b'; g.stroke(); g.font = `700 ${r * .92}px ${POL}`; g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, x, y + r * .04); };
/* témoin des phares, centré en (x, y) : gris éteint, vert en croisement (rayons inclinés), bleu en route (rayons droits) */
export function temoin(g, x, y, k, feux) { g.strokeStyle = feux === 2 ? '#3d8bff' : feux ? '#35d06a' : '#24292e'; g.lineWidth = 7 * k; g.beginPath(); g.arc(x + 9 * k, y, 30 * k, -Math.PI / 2, Math.PI / 2); g.closePath(); for (const d of [-20, 0, 20]) { g.moveTo(x - 7 * k, y + d * k); g.lineTo(x - 39 * k, y + (d + (feux === 2 ? 0 : 9)) * k); } g.stroke(); }
