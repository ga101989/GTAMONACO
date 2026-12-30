import * as THREE from 'three';
import { FSTY, FVAR, DESSINS } from './dessins.js'; export { FSTY, FVAR };
/* ---------- dessins (dessins.js) : lancés dès l'ouverture dans deux Workers, pendant que la ville se télécharge. Un Worker absent, bloqué ou
   sans OffscreenCanvas : le dessin est fait ici, au moment où l'on en a besoin ---------- */
const recus = {}; for (const lot of [['matieres'], ['moulures', 'facades', 'vagues']]) {
  const att = {}; for (const n of lot) recus[n] = new Promise(r => att[n] = r); const rend = (n, v) => { att[n]?.(v); delete att[n]; if (!Object.keys(att).length) w?.terminate(); }; let w = null;
  const abandon = () => { for (const n of lot) rend(n, null); }; try { w = new Worker(new URL('./dessins.worker.js', import.meta.url), { type: 'module' }); w.onmessage = e => rend(e.data.n, e.data.r || null); w.onerror = e => { e.preventDefault(); abandon(); }; w.postMessage(lot); } catch { abandon(); }
}
/* tous les dessins prêts : { facades, matieres, vagues, moulures } */
export const dessins = async () => Object.fromEntries(await Promise.all(Object.keys(recus).map(async n => [n, await recus[n] || DESSINS[n]()])));
const nette = (t, aniso) => { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; return t; };
export const facadeArrays = ({ S, n, A, B }, aniso) => [A, B].map(d => { const t = new THREE.DataArrayTexture(d, S, S, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return nette(t, aniso); });
export const surfaces = (D, aniso) => Object.fromEntries(Object.entries(D).map(([k, { rep, S, M, N, Q }]) => {
  const fin = d => { const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / rep, 1 / rep); return nette(t, aniso); }, map = fin(M); map.colorSpace = THREE.SRGBColorSpace; return [k, { map, normalMap: fin(N), roughnessMap: fin(Q) }];
}));
export const waterNormals = ({ S, d }) => { const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; return nette(t, 8); };
export const moulures = ({ T, A, B }, aniso) => [A, B].map(d => { const t = new THREE.DataTexture(d, T, T); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; return nette(t, aniso); });

const cv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
/* ---------- Panneaux (dessin d'après l'instruction interministérielle sur la signalisation) ---------- */
export const SIGN_NAMES = { AB4: 'Arrêt obligatoire (stop)', AB3a: 'Cédez le passage', B1: 'Sens interdit', C12: 'Circulation à sens unique', B14: 'Limitation de vitesse', AB25: 'Carrefour à sens giratoire', B2a: 'Interdiction de tourner à gauche', B2b: 'Interdiction de tourner à droite', B2c: 'Demi-tour interdit', FEU: 'Feu tricolore', BUS: "Arrêt d'autobus", D21: 'Panneau directionnel', TUNNEL: 'Entrée de tunnel', EB10: "Entrée d'agglomération", RADAR: 'Radar automatique', B21: 'Obligation de tourner à droite', B21e: 'Contournement par la gauche ou la droite', B21g: 'Contournement par la gauche', B21d: 'Contournement par la droite', J5: "Balise de tête d'îlot" };
export class SignAtlas {
  constructor(aniso) { this.c = cv(4096); this.x = this.c.getContext('2d'); this.m = new Map(); this.px = 0; this.py = 0; this.rh = 0; this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = aniso; }
  get(k, text = '', ref = '') {
    const id = k + '|' + text + '|' + ref; if (this.m.has(id)) return this.m.get(id);
    const wide = { D21: [448, 140], TUNNEL: [768, 128], EB10: [512, 160], BUS: [128, 170], K8: [396, 180], J5: [192, 256] }[k] || [192, 192], [w, h] = wide;
    if (this.px + w > 4096) { this.px = 0; this.py += this.rh + 4; this.rh = 0; } if (this.py + h > 4096) return this.m.get('B1||') || null;
    const x = this.x; x.save(); x.translate(this.px, this.py); x.beginPath(); x.rect(0, 0, w, h); x.clip(); this.draw(x, k, w, h, text, ref); x.restore();
    const q = { u0: (this.px + 1) / 4096, u1: (this.px + w - 1) / 4096, v1: 1 - (this.py + 1) / 4096, v0: 1 - (this.py + h - 1) / 4096 }; this.px += w + 4; this.rh = Math.max(this.rh, h); this.m.set(id, q); this.t.needsUpdate = true; return q;
  }
  draw(x, k, w, h, t, ref) {
    const F = (s, b = 700) => x.font = `${b} ${s}px "DIN Alternate","Helvetica Neue",Arial,sans-serif`, red = '#c8102e', blue = '#0b4ea2', m = h / 2; let c = w / 2; x.textAlign = 'center'; x.textBaseline = 'middle';
    const disc = (r, f) => { x.fillStyle = f; x.beginPath(); x.arc(c, m, r, 0, 7); x.fill(); }, fit = (s, mw, p) => { let q = p; do F(q); while (x.measureText(s).width > mw && (q -= 2) > 9); return q; };
    const tri = (r, inv, f) => { x.fillStyle = f; x.beginPath(); for (let i = 0; i < 3; i++) { const a = (inv ? 1 : -1) * Math.PI / 2 + i * 2.0944; x.lineTo(c + r * Math.cos(a), m + (inv ? -r * .18 : r * .18) + r * Math.sin(a)); } x.closePath(); x.fill(); };
    if (k === 'B1') { disc(94, '#fff'); disc(91, red); x.fillStyle = '#fff'; x.fillRect(c - 62, m - 14, 124, 28); }
    else if (k === 'B14') { disc(94, '#fff'); disc(92, red); disc(70, '#fff'); x.fillStyle = '#111'; F(t.length > 2 ? 66 : 88); x.fillText(t, c, m + 5); }
    else if (!k.startsWith('B21') && k[1] === '2' && k[0] === 'B') { disc(94, red); disc(70, '#fff'); x.strokeStyle = x.fillStyle = '#111'; x.lineWidth = 13; x.beginPath(); const s = k === 'B2b' ? 1 : -1; if (k === 'B2c') { x.moveTo(c + 24, m + 46); x.lineTo(c + 24, m - 8); x.arc(c, m - 8, 24, 0, Math.PI, true); x.lineTo(c - 24, m + 14); x.stroke(); x.beginPath(); x.moveTo(c - 48, m + 10); x.lineTo(c, m + 10); x.lineTo(c - 24, m + 40); x.fill(); } else { x.moveTo(c - s * 14, m + 46); x.lineTo(c - s * 14, m - 10); x.lineTo(c + s * 22, m - 10); x.stroke(); x.beginPath(); x.moveTo(c + s * 18, m - 34); x.lineTo(c + s * 18, m + 14); x.lineTo(c + s * 48, m - 10); x.fill(); } x.strokeStyle = red; x.lineWidth = 14; x.beginPath(); x.moveTo(c - 54, m - 54); x.lineTo(c + 54, m + 54); x.stroke(); }
    else if (k === 'AB4') { const o = (r, f) => { x.fillStyle = f; x.beginPath(); for (let i = 0; i < 8; i++) x.lineTo(c + r * Math.cos(.3927 + i * .7854), m + r * Math.sin(.3927 + i * .7854)); x.fill(); }; o(95, '#fff'); o(90, red); x.fillStyle = '#fff'; F(60); x.fillText('STOP', c, m + 4); }
    else if (k === 'AB3a') { tri(100, 1, red); tri(66, 1, '#fff'); }
    else if (k === 'AB25') { tri(100, 0, red); tri(66, 0, '#fff'); x.strokeStyle = '#111'; x.lineWidth = 8; for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(c, m + 20, 21, i * 2.094 + .3, i * 2.094 + 1.7); x.stroke(); } }
    else if (k === 'A3' || k === 'A3a') { tri(100, 0, red); tri(66, 0, '#fff'); x.strokeStyle = '#111'; x.lineWidth = 9; x.beginPath(); if (k === 'A3') { x.moveTo(c - 26, m + 44); x.lineTo(c - 26, m + 28); x.lineTo(c - 9, m + 10); x.lineTo(c - 9, m - 12); } else { x.moveTo(c - 14, m + 44); x.lineTo(c - 14, m - 12); } x.moveTo(c + 26, m + 44); x.lineTo(c + 26, m + 28); x.lineTo(c + 9, m + 10); x.lineTo(c + 9, m - 12); x.stroke(); }
    else if (k === 'K8') { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = red; for (let i = -1; i < 4; i++) { const a = i * 130 + 20; x.beginPath(); x.moveTo(a + 90, 0); x.lineTo(a + 155, 0); x.lineTo(a + 65, m); x.lineTo(a + 155, h); x.lineTo(a + 90, h); x.lineTo(a, m); x.fill(); } }
    else if (k === 'C12') { x.fillStyle = '#fff'; x.fillRect(4, 4, 184, 184); x.fillStyle = blue; x.fillRect(9, 9, 174, 174); x.fillStyle = '#fff'; x.fillRect(c - 13, 76, 26, 88); x.beginPath(); x.moveTo(c - 44, 86); x.lineTo(c, 28); x.lineTo(c + 44, 86); x.fill(); }
    else if (k === 'B21e' || k === 'B21g' || k === 'B21d') {      // contournement par la gauche, par la droite, ou des deux côtés
      disc(94, '#fff'); disc(89, blue); x.fillStyle = '#fff'; for (const s of k === 'B21e' ? [-1, 1] : k === 'B21g' ? [-1] : [1]) { x.save(); x.translate(c, m); x.scale(s, 1); if (k === 'B21e') { x.translate(9, -36); x.rotate(Math.PI / 4); x.fillRect(0, -9, 46, 18); x.beginPath(); x.moveTo(42, -28); x.lineTo(84, 0); x.lineTo(42, 28); x.fill(); x.restore(); continue; } x.translate(-34, -34); x.rotate(Math.PI / 4); x.fillRect(-14, -13, 62, 26); x.beginPath(); x.moveTo(40, -44); x.lineTo(96, 0); x.lineTo(40, 44); x.fill(); x.restore(); }
    }
    else if (k === 'B21' || k === 'J5') { if (k === 'J5') { x.fillStyle = blue; x.fillRect(0, 0, w, h); x.strokeStyle = '#fff'; x.lineWidth = 7; x.strokeRect(6, 6, w - 12, h - 12); } else { disc(94, '#fff'); disc(89, blue); } x.save(); x.translate(c, m); if (k === 'J5') x.rotate(Math.PI / 4); x.fillStyle = '#fff'; x.fillRect(-62, -14, 74, 28); x.beginPath(); x.moveTo(4, -50); x.lineTo(68, 0); x.lineTo(4, 50); x.fill(); x.restore(); }
    else if (k === 'D21' && ref === '>') { const v = /A ?8|Nice|Menton|Autoroute/i.test(t), f = v ? '#0a7a3c' : '#fff', e = v ? '#fff' : '#111'; x.fillStyle = e; x.fillRect(0, 0, w, h); x.fillStyle = f; x.fillRect(5, 5, w - 10, h - 10); x.fillStyle = e; fit(t, w - 130, 58); x.textAlign = 'left'; x.fillText(t, 28, m + 3); x.fillRect(w - 92, m - 8, 40, 16); x.beginPath(); x.moveTo(w - 58, m - 30); x.lineTo(w - 22, m); x.lineTo(w - 58, m + 30); x.fill(); }
    else if (k === 'D21') { x.fillStyle = '#1d1d1d'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(4, 4, w - 8, h - 8); const l = t.split('\n').slice(0, 3); x.fillStyle = '#111'; l.forEach((s, i) => { fit(s, w - (ref ? 150 : 50), 48 - l.length * 5); x.fillText(s, c - (ref ? 45 : 0), h * (i + 1) / (l.length + 1)); }); if (ref) { x.fillStyle = red; x.fillRect(w - 112, m - 26, 96, 52); x.fillStyle = '#fff'; fit(ref, 88, 32); x.fillText(ref, w - 64, m + 2); } }
    else if (k === 'EB10') { x.fillStyle = red; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(12, 12, w - 24, h - 24); x.fillStyle = '#111'; fit(t.toUpperCase(), w - 60, 70); x.fillText(t.toUpperCase(), c, m + 3); }
    else if (k === 'TUNNEL') { x.fillStyle = blue; x.fillRect(0, 0, w, h); x.strokeStyle = '#fff'; x.lineWidth = 5; x.strokeRect(8, 8, w - 16, h - 16); x.fillStyle = '#fff'; fit(t, w - 60, 58); x.fillText(t, c, m + 3); }
    else if (k === 'BUS') { x.scale(w / 192, h / 256); w = 192; h = 256; c = 96; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = red; x.fillRect(0, 0, w, 120); x.fillStyle = '#fff'; F(58); x.fillText('BUS', c, 62); x.fillStyle = '#222'; const W = t.split(' '), L = ['']; F(26); W.forEach(s => { if (x.measureText(L.at(-1) + ' ' + s).width > w - 20) L.push(s); else L[L.length - 1] += (L.at(-1) ? ' ' : '') + s; }); L.slice(0, 4).forEach((s, i) => { fit(s, w - 16, 26); x.fillText(s, c, 148 + i * 28); }); }
    else if (k === 'RADAR') { x.fillStyle = '#7f868a'; x.fillRect(0, 0, w, h); disc(50, '#111'); disc(26, '#334'); }
    else if (k === 'BLANC') { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }
    else { x.fillStyle = '#8b9094'; x.fillRect(0, 0, w, h); }
  }
}
