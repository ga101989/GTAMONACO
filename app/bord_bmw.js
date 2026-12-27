/* Combiné d'instruments de la BMW X1, redessiné par-dessus celui du modèle : mêmes cadrans au même endroit, aiguilles mobiles.
   Repère de dessin : 1620 × 700, soit le rectangle (245..650, 0..175) de la texture de la planche. */
import * as THREE from 'three';
import { toile, lumineux, gps, panneau, temoin, POL } from './ecrans.js';
import { dessine } from './pannes.js';
const U0 = 245, UL = 405, VH = 175, W = 1620, H = 700, K = 1000 / W, RAD = Math.PI / 180;
const VIT = [452, 316], REG = [1145, 318], ESS = [452, 440], aV = v => 210 - .92 * Math.max(0, Math.min(264, v)), aR = r => 210 - 34.3 * Math.max(0, Math.min(7, r / 1000)), aE = q => 205 - 230 * q;
const pt = (c, a, r) => [c[0] + Math.cos(a * RAD) * r, c[1] - Math.sin(a * RAD) * r];
/* face du combiné : triangles du modèle repérés par leur place dans la texture, avancés d'un millimètre */
function face(g) {
  const p = g.attributes.position, uv = g.attributes.uv, I = g.index.array, P = [], T = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), n0 = new THREE.Vector3(0, .449, -.8935);
  for (let i = 0; i < I.length; i += 3) { const k = [I[i], I[i + 1], I[i + 2]], u = k.reduce((s, j) => s + uv.getX(j), 0) / 3 * 1024, v = k.reduce((s, j) => s + uv.getY(j), 0) / 3 * 1024; if (u < U0 || u > U0 + UL || v < 0 || v > VH) continue; a.fromBufferAttribute(p, k[0]); b.fromBufferAttribute(p, k[1]).sub(a); c.fromBufferAttribute(p, k[2]).sub(a); n.crossVectors(b, c).normalize(); if (Math.abs(n.dot(n0)) < .9) continue; for (const j of k) { P.push(p.getX(j) + n0.x * .001, p.getY(j) + n0.y * .001, p.getZ(j) + n0.z * .001); T.push((uv.getX(j) * 1024 - U0) / UL, uv.getY(j) * 1024 / VH); } }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); o.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => [n0.x, n0.y, n0.z][i % 3]), 3)); return o;
}
function fond() {
  const c = document.createElement('canvas'); c.width = W * K; c.height = H * K; const g = c.getContext('2d'); g.scale(K, K); g.fillStyle = '#0b0d10'; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle';
  const cadran = (C, f, n, pas, sous, nom, txt) => {
    const d = g.createRadialGradient(...C, 60, ...C, 262); d.addColorStop(0, '#1a1e23'); d.addColorStop(1, '#07080a'); g.fillStyle = d; g.beginPath(); g.arc(...C, 262, 0, 7); g.fill(); g.lineWidth = 9; g.strokeStyle = '#c9ced2'; g.beginPath(); g.arc(...C, 266, 140 * RAD, 40 * RAD); g.stroke();
    for (let i = 0; i <= n * sous; i++) { const a = f(i * pas / sous), G = i % sous === 0; g.lineWidth = G ? 8 : 3.5; g.strokeStyle = G ? '#fff' : '#9aa1a6'; g.beginPath(); g.moveTo(...pt(C, a, 248)); g.lineTo(...pt(C, a, G ? 216 : 230)); g.stroke(); if (G && txt(i / sous) !== null) { g.font = `600 ${n > 9 ? 38 : 50}px ${POL}`; g.fillStyle = '#f0f1f0'; g.fillText(txt(i / sous), ...pt(C, a, n > 9 ? 178 : 176)); } } g.font = `500 28px ${POL}`; g.fillStyle = '#9aa1a6'; g.fillText(nom, C[0], C[1] - 92);
  };
  cadran(VIT, aV, 13, 20, 4, 'km/h', i => i * 20); cadran(REG, aR, 7, 1000, 5, '1/min × 1000', i => i);
  g.lineWidth = 12; g.strokeStyle = '#ff3b30'; g.beginPath(); g.arc(...REG, 240, -aR(5000) * RAD, -aR(7000) * RAD); g.stroke();
  g.fillStyle = '#0b0d10'; g.fillRect(630, 474, 800, 226); g.lineWidth = 5; g.strokeStyle = '#6f767b'; for (const q of [0, .5, 1]) { g.beginPath(); g.moveTo(...pt(ESS, aE(q), 100)); g.lineTo(...pt(ESS, aE(q), 82)); g.stroke(); } g.font = `600 26px ${POL}`; g.fillStyle = '#c9ced2'; g.fillText('0', ...pt(ESS, aE(0), 122)); g.fillText('1', ...pt(ESS, aE(1), 122)); return c;
}
export function tableau(me, planche) {
  const T = toile(W * K, H * K), F = fond(), cad = new THREE.Mesh(face(planche), lumineux(T.t, 'combine')), nav = gps(.2463, .0945, 832, 320), g = T.g; cad.material.side = THREE.DoubleSide; me.add(cad, nav.me);
  nav.me.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-.9897, -.0092, -.1431), new THREE.Vector3(-.0433, .9705, .2373), new THREE.Vector3(.137, .241, -.961))); nav.me.position.set(-.0159 + .0002, 1.0794 + .0005, .5877 - .0019);
  let reg = 800, km = 0, t = 9;
  const aig = (C, a, r, l) => { g.lineCap = 'round'; g.lineWidth = l; g.strokeStyle = '#ff4a26'; g.beginPath(); g.moveTo(...pt(C, a, r * .1)); g.lineTo(...pt(C, a, r)); g.stroke(); g.fillStyle = '#15181c'; g.beginPath(); g.arc(...C, r * .19 + 6, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = '#3a4046'; g.stroke(); };
  return (car, boite, frein, dt, dedans, info) => {
    const k = Math.abs(car.v) * 3.6; km += Math.abs(car.v) * dt / 1000; reg += (boite.regime - reg) * Math.min(1, dt * 12); nav.me.material.emissiveIntensity = cad.material.emissiveIntensity = info.feux ? 1.1 : 2.1; nav.maj(car, dt, dedans, info.rue); if (!dedans) { t = 9; return; } t += dt; if (t < .032) return; t = 0;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(F, 0, 0); g.scale(K, K); g.textAlign = 'center'; g.textBaseline = 'middle'; const e = (s, x, y, c, f, al = 'center') => { g.font = f + ' ' + POL; g.fillStyle = c; g.textAlign = al; g.fillText(s, x, y); };
    const n = Math.round(k), r = frein ? 'P' : car.v < -.3 ? 'R' : k < .5 ? 'N' : 'D' + (boite.n + 1), on = car.ct % .7 < .37;
    e(n, 799, 208, info.limite && n > info.limite ? '#ff5147' : '#fff', '700 92px'); if (info.limite) panneau(g, info.limite, 799, 330, 50); e(r, 1400, 528, '#ffb648', '700 78px', 'right'); e(km.toFixed(1).replace('.', ',') + ' km', 1400, 612, '#dfe2e3', '600 46px', 'right');
    for (const [s, x] of [[-1, 700], [1, 898]]) { g.fillStyle = on && (car.cl === s || car.cl === 2) ? '#35d06a' : '#24292e'; g.beginPath(); g.moveTo(x + s * 32, 84); g.lineTo(x, 54); g.lineTo(x, 72); g.lineTo(x - s * 26, 72); g.lineTo(x - s * 26, 96); g.lineTo(x, 96); g.lineTo(x, 114); g.fill(); }
    temoin(g, 803, 84, .8, info.feux); dessine(g, info.pannes, [750, 436], [848, 436], 1.75);
    aig(ESS, aE(.72), 96, 7); aig(VIT, aV(k), 226, 11); aig(REG, aR(reg), 226, 11); T.t.needsUpdate = true;
  };
}
