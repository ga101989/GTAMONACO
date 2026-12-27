import * as THREE from 'three';
const rng = s => () => ((s = Math.imul(s ^ (s >>> 15), 1 | s), s ^= s + Math.imul(s ^ (s >>> 7), 61 | s), (s ^ (s >>> 14)) >>> 0) / 4294967296);
const cv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/* ---------- Façades : une cellule = une travée x un étage. couleur(rgb)+masque mur(a) ; rugosité, métal, émission, relief ---------- */
export const FSTY = 7, FVAR = 6;
export function facadeArrays(aniso) {
  const S = 256, n = FSTY * FVAR + 1, A = new Uint8Array(S * S * 4 * n), B = new Uint8Array(S * S * 4 * n);
  const C = [cv(S), cv(S), cv(S), cv(S)].map(c => c.getContext('2d', { willReadFrequently: true }));
  const g = v => `rgb(${v * 255 | 0},${v * 255 | 0},${v * 255 | 0})`;
  // peint un rectangle sur les 4 plans. wall : teinte du bâtiment ; r rugosité ; m reflet ; e émission possible ; h relief
  const P = (x, y, w, h, c, { wall = 0, r = .8, m = 0, e = 0, z = .5 } = {}) => { [[c], [g(wall)], [`rgb(${r * 255 | 0},${m * 255 | 0},${e * 255 | 0})`], [g(z)]].forEach(([f], i) => { C[i].fillStyle = f; C[i].fillRect(x, y, w, h); }); };
  const W = { wall: 1, r: .92, z: .5 };
  const base = (R, c = '#fff') => { P(0, 0, S, S, c, W); for (let i = 0; i < 900; i++) { const v = 225 + R() * 30 | 0; C[0].fillStyle = `rgba(${v},${v},${v},.35)`; C[0].fillRect(R() * S, R() * S, 2 + R() * 10, 1 + R() * 5); } };
  const glass = (x, y, w, h, R, em = 1) => {
    P(x, y, w, h, '#4b5b64', { r: .1, m: .35, e: em, z: .22 }); const c = C[0], gr = c.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, 'rgba(150,175,190,.55)'); gr.addColorStop(.6, 'rgba(60,75,85,.1)'); c.fillStyle = gr; c.fillRect(x, y, w, h);
    const k = R(); if (k < .45) { c.fillStyle = 'rgba(238,232,220,.62)'; const q = w * (.16 + R() * .2); c.fillRect(x, y, q, h); c.fillRect(x + w - q, y, q, h); } else if (k < .62) { c.fillStyle = 'rgba(225,220,208,.8)'; c.fillRect(x, y, w, h * (.25 + R() * .5)); } };
  const frame = (x, y, w, h, t, c = '#f2efe8', o = {}) => { const q = { r: .6, z: .4, ...o }; P(x, y, w, t, c, q); P(x, y + h - t, w, t, c, q); P(x, y, t, h, c, q); P(x + w - t, y, t, h, c, q); };
  const shutter = (x, y, w, h, c) => { P(x, y, w, h, c, { r: .75, z: .66 }); C[0].fillStyle = 'rgba(0,0,0,.24)'; for (let i = y + 6; i < y + h - 5; i += 5) C[0].fillRect(x + 4, i, w - 8, 2); C[0].strokeStyle = 'rgba(0,0,0,.3)'; C[0].strokeRect(x + .5, y + .5, w - 1, h - 1); };
  const shade = (x, y, w, h, a) => { C[0].fillStyle = `rgba(20,20,25,${a})`; C[0].fillRect(x, y, w, h); };
  const rail = (x, y, w, h, c = '#2e3236') => { for (let i = 0; i <= w; i += 9) P(x + i, y, 2.4, h, c, { r: .5, z: .85 }); P(x, y, w, 4, c, { r: .5, z: .9 }); P(x, y + h - 4, w, 3, c, { r: .5, z: .9 }); };
  const sh = ['#7f9486', '#8a9ba3', '#5f7f6b', '#a9a89c', '#6f8b91', '#9a7a5e', '#4f7060', '#c9c2b2'];
  const draw = {
    0: (v, R) => { base(R); P(0, 0, S, 12, '#f4f4f2', { wall: .8, z: .75 }); shade(0, 12, S, 8, .22); const w = [240, 222, 240, 196][v], x = (S - w) / 2; glass(x, 34, w, 208, R); frame(x, 34, w, 208, 5, '#c9ccce'); P(S / 2 - 3, 34, 6, 208, '#c9ccce', { r: .5, z: .4 }); if (v === 1) { P(x, 34, w, 60 + R() * 60, '#e9e6de', { r: .85, z: .42 }); } P(0, 176, S, 62, '#fbfaf7', { wall: .75, r: .85, z: .9 }); shade(0, 238, S, 6, .3); shade(0, 170, S, 6, .16); },
    1: (v, R) => { base(R); P(0, 236, S, 9, '#fff', { wall: 1, z: .85 }); P(0, 245, S, 11, '#e9e6df', { wall: 1, z: .68 }); const w = 84, x = 86, y = 38; P(x - 14, y - 16, w + 28, 14, '#fffdf8', { wall: .55, z: .92 }); P(x - 10, y - 4, w + 20, 190, '#fbf8f0', { wall: .55, z: .7 }); glass(x, y, w, 178, R); frame(x, y, w, 178, 5); P(x + w / 2 - 3, y, 6, 178, '#f2efe8', { r: .6, z: .42 }); P(x, y + 50, w, 4, '#f2efe8', { r: .6, z: .42 }); if (v !== 3) { const c = sh[(R() * sh.length) | 0]; shutter(x - 46, y, 42, 178, c); shutter(x + w + 4, y, 42, 178, c); } if (v % 2 === 0) { rail(x - 16, y + 118, w + 32, 62); } else P(x - 12, y + 178, w + 24, 8, '#fffdf8', { wall: .5, z: .9 }); },
    2: (v, R) => { base(R); const w = [88, 88, 120, 70][v], x = (S - w) / 2, y = 66; P(x - 6, y + 128, w + 12, 8, '#e8dfd0', { wall: .4, z: .8 }); glass(x, y, w, 128, R); frame(x, y, w, 128, 5); P(S / 2 - 3, y, 6, 128, '#f2efe8', { r: .6, z: .42 }); if (v < 3) { const c = sh[(R() * sh.length) | 0]; shutter(x - w / 2 - 3, y, w / 2, 128, c); shutter(x + w + 3, y, w / 2, 128, c); } },
    3: (v, R) => { base(R); const w = 82, x = (S - w) / 2, y = 50, c = sh[[2, 6, 0, 3][v]]; P(x - 8, y - 8, w + 16, 158, '#fff', { wall: .85, z: .6 }); if (v === 1) { shutter(x, y, w / 2, 142, c); shutter(x + w / 2, y, w / 2, 142, c); } else { glass(x, y, w, 142, R); frame(x, y, w, 142, 5); P(S / 2 - 3, y, 6, 142, '#efe9dc', { r: .6, z: .42 }); shutter(x - 44, y, 41, 142, c); shutter(x + w + 3, y, 41, 142, c); } P(x - 8, y + 142, w + 16, 8, '#efe5d2', { wall: .5, z: .85 }); if (v === 2) { P(x, y + 128, w, 14, '#9b5a3c', { z: .9 }); for (let i = 0; i < 40; i++) { C[0].fillStyle = ['#4d7a3e', '#6b9950', '#c8415a', '#e58b9b'][R() * 4 | 0]; C[0].fillRect(x + R() * w, y + 112 + R() * 20, 6, 6); } } },
    4: (v, R) => { P(0, 0, S, S, '#aab3b7', { r: .35, m: .6, z: .6 }); for (let i = 0; i < 2; i++) glass(i * 128 + 4, 6, 120, 186, R, 1); P(0, 194, S, 62, '#7c8a91', { r: .15, m: .6, z: .45 }); P(0, 190, S, 5, '#cdd2d4', { r: .4, m: .5, z: .8 }); },
    5: (v, R) => { base(R, '#f1eee8'); if (v === 1) { const x = 78, y = 74; glass(x, y, 100, 70, R); frame(x, y, 100, 70, 5, '#b9bbb8'); } if (v === 2) { P(88, 96, 80, 26, '#777d80', { r: .6, z: .3 }); C[0].fillStyle = 'rgba(0,0,0,.4)'; for (let i = 98; i < 120; i += 5) C[0].fillRect(90, i, 76, 2); } },
    6: (v, R) => { base(R); C[0].strokeStyle = 'rgba(90,78,58,.28)'; C[0].lineWidth = 2; for (let y = 0; y < S; y += 32) { C[0].beginPath(); C[0].moveTo(0, y); C[0].lineTo(S, y); C[0].stroke(); for (let x = (y / 32 % 2) * 32; x < S; x += 64) { C[0].beginPath(); C[0].moveTo(x, y); C[0].lineTo(x, y + 32); C[0].stroke(); } } P(0, 0, 22, S, '#fff', { wall: 1, z: .9 }); P(S - 22, 0, 22, S, '#fff', { wall: 1, z: .9 }); shade(22, 0, 5, S, .15); const w = 74, x = 91, y = 88; const arc = (i, c, r) => { C[i].fillStyle = c; C[i].beginPath(); C[i].arc(128, y, r, Math.PI, 0); C[i].fill(); }; P(x - 12, y, w + 24, 140, '#fffaf0', { wall: .7, z: .8 }); arc(0, '#fff6e4', w / 2 + 12); arc(3, g(.8), w / 2 + 12); glass(x, y, w, 132, R); arc(0, '#33434c', w / 2); arc(1, g(0), w / 2); arc(2, 'rgb(20,140,255)', w / 2); arc(3, g(.2), w / 2); P(125, y - 34, 6, 166, '#8d8672', { z: .4 }); },
  };
  const ground = (s, v, R) => {
    if (s === 5) { base(R, '#efece6'); if (v) { P(28, 60, 200, 196, '#8d9397', { r: .55, m: .2, z: .3 }); C[0].fillStyle = 'rgba(0,0,0,.22)'; for (let y = 64; y < S; y += 12) C[0].fillRect(28, y, 200, 2); } return; }
    if (s === 4 || s === 0) { base(R); P(0, 0, S, 26, '#ecebe7', { wall: .6, z: .8 }); glass(10, 40, 236, 212, R); P(126, 40, 5, 212, '#80878b', { m: .5, r: .4 }); return; }
    if (s === 6) { draw[6](v, R); P(80, 96, 96, 160, '#e9dcc0', { wall: .4, z: .85 }); P(92, 108, 72, 148, ['#4a3626', '#3d4a44'][v], { r: .5, z: .3 }); P(126, 108, 4, 148, '#2a2018', { z: .2 }); return; }
    base(R, '#f3f0ea'); P(0, 236, S, 20, '#b9b3a7', { wall: .3, z: .7 });
    if (v === 0 && s !== 2) { glass(26, 70, 204, 176, R); frame(26, 70, 204, 176, 8, ['#26352f', '#3b2a22', '#1f2a3a', '#5a1f22'][R() * 4 | 0]); P(22, 34, 212, 30, ['#7c1f26', '#224034', '#263a56', '#c7b48a'][R() * 4 | 0], { r: .8, z: .95 }); }
    else { P(80, 62, 96, 194, '#efe7d8', { wall: .5, z: .8 }); P(90, 74, 76, 182, ['#4c3626', '#2f4a40', '#5b2a22'][R() * 3 | 0], { r: .55, z: .3 }); C[0].strokeStyle = 'rgba(0,0,0,.4)'; C[0].lineWidth = 3; C[0].strokeRect(98, 86, 26, 70); C[0].strokeRect(132, 86, 26, 70); C[0].strokeRect(98, 168, 26, 76); C[0].strokeRect(132, 168, 26, 76); }
  };
  for (let l = 0; l < n; l++) {
    const R = rng(l * 97 + 13), s = l / FVAR | 0, v = l % FVAR; if (l === n - 1) base(R); else if (v < 4) draw[s](v, R); else ground(s, v - 4, R);
    const [c, w, a, h] = C.map(x => x.getImageData(0, 0, S, S).data), o = l * S * S * 4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4, j = o + ((S - 1 - y) * S + x) * 4; A[j] = c[i]; A[j + 1] = c[i + 1]; A[j + 2] = c[i + 2]; A[j + 3] = w[i]; B[j] = a[i]; B[j + 1] = a[i + 1]; B[j + 2] = a[i + 2]; B[j + 3] = h[i]; }
  }
  return [A, B].map(d => { const t = new THREE.DataArrayTexture(d, S, S, n); t.format = THREE.RGBAFormat; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; });
}

/* ---------- Revêtements ---------- */
export function surfaces(aniso) {
  /* une matière = couleur, carte de normales et carte de rugosité tirées du même relief (creux = joints et grains sombres).
     k : profondeur du relief ; r0, r1 : rugosité des creux et des bosses */
  const mk = (rep, f, S = 512, k = 2, r0 = 1, r1 = .8) => {
    const c = cv(S), x = c.getContext('2d', { willReadFrequently: true }); f(x, S, rng(S + rep * 31 | 0)); const d = x.getImageData(0, 0, S, S).data, H = new Float32Array(S * S), N = new Uint8Array(S * S * 4), Q = new Uint8Array(S * S * 4); let lo = 1, hi = 0;
    for (let i = 0; i < S * S; i++) { const h = (d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11) / 255; H[i] = h; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    const at = (i, j) => H[((j + S) % S) * S + (i + S) % S];
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const gx = (at(i + 1, j) - at(i - 1, j)) * k, gy = (at(i, j + 1) - at(i, j - 1)) * k, n = 1 / Math.hypot(gx, gy, 1), o = ((S - 1 - j) * S + i) * 4, u = (H[j * S + i] - lo) / (hi - lo || 1); N[o] = (-gx * n * .5 + .5) * 255; N[o + 1] = (gy * n * .5 + .5) * 255; N[o + 2] = (n * .5 + .5) * 255; N[o + 3] = 255; Q[o] = 255; Q[o + 1] = (r0 + (r1 - r0) * u) * 255; Q[o + 2] = 0; Q[o + 3] = 255; }
    const fin = t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / rep, 1 / rep); t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }, map = fin(new THREE.CanvasTexture(c)); map.colorSpace = THREE.SRGBColorSpace;
    return { map, normalMap: fin(new THREE.DataTexture(N, S, S)), roughnessMap: fin(new THREE.DataTexture(Q, S, S)) };
  };
  const noise = (x, S, R, b, a, n, s = 2) => { x.fillStyle = `rgb(${b})`; x.fillRect(0, 0, S, S); for (let i = 0; i < n; i++) { const d = (R() - .5) * a; x.fillStyle = `rgba(${b.map(v => Math.max(0, Math.min(255, v + d)) | 0)},.7)`; x.fillRect(R() * S, R() * S, 1 + R() * s, 1 + R() * s); } };
  const joints = (x, S, nx, ny, c, off, w = 2) => { x.strokeStyle = c; x.lineWidth = w; for (let j = 0; j < ny; j++) { const y = j * S / ny; x.beginPath(); x.moveTo(0, y); x.lineTo(S, y); x.stroke(); for (let i = 0; i < nx; i++) { const u = (i + (off && j % 2 ? .5 : 0)) * S / nx; x.beginPath(); x.moveTo(u, y); x.lineTo(u, y + S / ny); x.stroke(); } } };
  const blocks = (x, S, R, nx, ny, a) => { for (let j = 0; j < ny; j++) for (let i = -1; i < nx; i++) { x.fillStyle = `rgba(${R() < .5 ? '0,0,0' : '255,245,225'},${R() * a})`; x.fillRect((i + (j % 2 ? .5 : 0)) * S / nx, j * S / ny, S / nx, S / ny); } };
  return {
    asphalt: mk(4, (x, S, R) => { noise(x, S, R, [74, 75, 78], 70, 52000, 1.6); }, 512, 2.6, 1, .7),
    concrete: mk(4, (x, S, R) => { noise(x, S, R, [178, 173, 163], 34, 9000, 5); }, 512, 2.2, 1, .82),
sidewalk: mk(2.4, (x, S, R) => { noise(x, S, R, [189, 179, 162], 24, 9000, 3); blocks(x, S, R, 4, 6, .09); joints(x, S, 4, 6, 'rgba(92,82,70,.5)', 1); }, 512, 3, 1, .68),
    brique: mk(1.6, (x, S, R) => { noise(x, S, R, [150, 97, 82], 32, 12000, 3); blocks(x, S, R, 8, 16, .2); joints(x, S, 8, 16, 'rgba(74,48,40,.62)', 1, 2); }, 512, 3.2, 1, .74),
    kerb: mk(2, (x, S, R) => { noise(x, S, R, [186, 183, 176], 46, 20000, 2); joints(x, S, 2, 1, 'rgba(60,60,60,.5)', 0, 3); }, 512, 2.4, 1, .7),
    paving: mk(2, (x, S, R) => { noise(x, S, R, [184, 160, 140], 30, 9000, 3); blocks(x, S, R, 8, 8, .12); joints(x, S, 8, 8, 'rgba(80,64,52,.45)', 1); }, 512, 3.6, 1, .66),
    stone: mk(3.2, (x, S, R) => { noise(x, S, R, [176, 163, 142], 36, 12000, 4); blocks(x, S, R, 5, 8, .22); joints(x, S, 5, 8, 'rgba(84,74,60,.7)', 1, 4); }, 512, 4.5, 1, .78),
    deck: mk(1.6, (x, S, R) => { noise(x, S, R, [158, 134, 106], 30, 9000, 6); x.fillStyle = 'rgba(50,38,26,.6)'; for (let i = 0; i < S; i += 40) x.fillRect(0, i, S, 3); }, 512, 3, 1, .6),
    dalle: mk(4.8, (x, S, R) => { noise(x, S, R, [170, 170, 170], 22, 9000, 3); joints(x, S, 4, 4, 'rgba(60,60,60,.75)', 0, 3); }, 512, 2.6),
    grain: mk(3, (x, S, R) => { x.fillStyle = '#808080'; x.fillRect(0, 0, S, S); for (let i = 0; i < 5200; i++) { const r = 3 + R() * 15, a = R() * S, b = R() * S, v = R() < .5 ? 0 : 255; for (const u of [0, -S, S]) for (const w of [0, -S, S]) { if (a + u < -r || a + u > S + r || b + w < -r || b + w > S + r) continue; const g = x.createRadialGradient(a + u, b + w, 0, a + u, b + w, r); g.addColorStop(0, `rgba(${v},${v},${v},.17)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); x.fillStyle = g; x.fillRect(a + u - r, b + w - r, 2 * r, 2 * r); } } }, 512, 5),
    rock: mk(14, (x, S, R) => { noise(x, S, R, [168, 160, 146], 40, 16000, 6); for (let i = 0; i < 520; i++) { x.strokeStyle = `rgba(${R() < .55 ? '70,64,54' : '222,216,202'},${.08 + R() * .22})`; x.lineWidth = 1 + R() * 5; x.beginPath(); let a = R() * S, b = R() * S; x.moveTo(a, b); for (let k = 0; k < 5; k++) x.lineTo(a += (R() - .5) * 60, b += R() * 34); x.stroke(); } }, 1024, 5, 1, .8),
  };
}
export function waterNormals() {
  const S = 256, d = new Uint8Array(S * S * 4), R = rng(5), W = Array.from({ length: 38 }, () => { const k = [1 + (R() * 18 | 0) * (R() < .5 ? -1 : 1), (R() * 18 | 0) - 9]; return [k[0], k[1], R() * 6.28, .9 / (2 + Math.hypot(...k))]; });
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let a = 0, b = 0; for (const [i, j, p, m] of W) { const c = Math.cos((i * x + j * y) / S * 6.28318 + p) * m; a += c * i; b += c * j; } const n = 1 / Math.hypot(a * .16, b * .16, 1), o = (y * S + x) * 4; d[o] = (a * .16 * n * .5 + .5) * 255; d[o + 1] = (b * .16 * n * .5 + .5) * 255; d[o + 2] = (n * .5 + .5) * 255; d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}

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
