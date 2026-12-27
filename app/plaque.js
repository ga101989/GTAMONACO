/* Plaque d'immatriculation : monégasque (liseré bleu, fuselé rouge, cartouche MC) ou française (bande UE à gauche, région PACA à droite).
   4 000 points de toile par mètre : monégasque 360 × 110 mm, française 520 × 110 mm (elle remplit le support de la voiture). */
import * as THREE from 'three';
const L = 1440, LF = 2080, H = 440, FORME = { MC: new THREE.PlaneGeometry(L / 4000, .11), F: new THREE.PlaneGeometry(LF / 4000, .11) };
const DIN = '"DIN Alternate","DIN Condensed","Bahnschrift","Arial Narrow",Arial,sans-serif';
export const DEFAUT = { MC: 'AS98', F: 'FN-235-VJ' };
function loge(g, t, x, y, w, h, police, gras = 700) {
  g.font = `${gras} 200px ${police}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  const m = g.measureText(t), a = m.actualBoundingBoxLeft, W = a + m.actualBoundingBoxRight, h1 = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  g.save(); g.translate(x, y); g.scale(w / W, h / h1); g.fillText(t, a, m.actualBoundingBoxAscent); g.restore();
}
function etoile(g, cx, cy, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i & 1 ? r * .4 : r; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.closePath(); g.fill(); }
function monegasque(g, numero, relief) {
  const BLEU = '#123a80', ROUGE = '#c8181f', B = relief ? '#fff' : BLEU, boite = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  if (relief) { g.fillStyle = '#000'; g.fillRect(0, 0, L, H); g.filter = 'blur(3px)'; } else { boite(0, 0, L, H, 46); g.fillStyle = '#e9ebec'; g.fill(); g.clip(); }
  g.strokeStyle = B; g.lineWidth = 20; boite(18, 18, L - 36, H - 36, 34); g.stroke(); g.lineWidth = 13; boite(66, 46, 262, H - 92, 30); g.stroke();
  if (!relief) {
    const x0 = 90, y0 = 72, w = 42.8, h = 49; g.fillStyle = ROUGE;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) { const x = x0 + (i + .5) * w, y = y0 + (j + .5) * h; g.beginPath(); g.moveTo(x, y - h / 2); g.lineTo(x + w / 2, y); g.lineTo(x, y + h / 2); g.lineTo(x - w / 2, y); g.fill(); }
    boite(72, 286, 250, 102, [0, 0, 24, 24]); g.fillStyle = BLEU; g.fill(); g.fillStyle = '#eef0f1'; loge(g, 'MC', 128, 304, 138, 66, DIN);
  }
  g.fillStyle = B; const n = [...numero], x = 420, w = 940 / n.length; n.forEach((t, i) => loge(g, t, x + i * w + w * .13, 60, t === '1' ? w * .4 : w * .74, 246, DIN));
  if (!relief) { g.fillStyle = '#1d4f9e'; loge(g, 'PRINCIPAUTE  DE  MONACO', 452, 338, 876, 44, 'Arial,sans-serif'); }
}
/* vignette de droite « Région PACA 06 », dessinée dans un repère de 244 × 530 (45 × 98 mm) puis posée dans la bande */
function vignette(g, D) {
  const ROUGE = '#d9264a', OR = '#fbb900', NUIT = '#1d2a4d', trace = (c, d) => { g.fillStyle = c; g.fill(new Path2D(d)); };
  g.save(); g.beginPath(); g.roundRect(D, 0, 180, H, [0, 46, 46, 0]); g.fillStyle = '#3c70b5'; g.fill(); g.translate(D, 24); g.scale(180 / 244, 180 / 244);
  g.fillStyle = '#fff'; loge(g, 'Région', 38, 25, 160, 48, '"Gill Sans","Gill Sans MT",Calibri,sans-serif', 400); loge(g, 'PACA', 38, 76, 167, 43, 'Optima,"Gill Sans",Candara,sans-serif', 400); loge(g, '06', 16, 340, 213, 164, 'Arial,Helvetica,sans-serif');
  const ecu = new Path2D('M52 131H193V247C193 262 170 262 146 267Q130 270 122.5 278Q115 270 99 267C75 262 52 262 52 247Z'); g.save(); g.clip(ecu);
  g.fillStyle = OR; g.fillRect(52, 131, 141, 150); g.fillStyle = ROUGE; for (let i = 0; i < 4; i++) g.fillRect(59.8 + i * 15.7, 131, 7.9, 150); g.fillStyle = '#fff'; g.fillRect(122.5, 198, 71, 82);
  // dauphin : nageoires et queue rouges, corps bleu nuit arqué, tête en bas à gauche
  trace(ROUGE, 'M150 143C156 134 168 134 175 139L172 143C180 143 184 149 185 155L179 154C183 161 182 169 178 174L175 168C175 176 171 181 166 184L166 178C163 184 160 187 156 188C160 180 163 172 163 163Z M168 180C176 181 180 185 182 191C175 189 170 190 166 195C167 189 165 186 160 185Z M152 163C146 163 142 166 139 171C146 169 151 171 154 174Z M142 151C137 151 134 153 132 157C138 156 143 158 147 161Z');
  trace(NUIT, 'M137 153C138 143 148 137 158 139C171 141 177 152 175 163C173 175 165 183 155 188C162 178 165 168 161 161C158 156 152 156 148 160C143 163 137 160 137 153Z'); trace('#fff', 'M145 147a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0Z'); trace(ROUGE, 'M136 155C140 158 144 159 148 158L143 164C139 162 136 159 136 155Z');
  // aigle couronné aux ailes ouvertes, posé sur trois monts au-dessus des vagues
  trace(ROUGE, 'M153 210L152 203L155.5 206L158 202L160.5 206L164 203L163 210Z M158 210C162 210 164 213 163.5 217L167 218.5L163 220.5C164 222 165 223 166 224C169 220 171 214 172 208C178 211 183 218 185 226L181 225L183 233L178.5 231L179 239L174 236L173 243L168 239L166 242C167 246 169 249 172 250L168 252L169 256H147L148 252L144 250C147 249 149 246 150 242L148 239L143 243L142 236L137 239L137.5 231L133 233L135 225L131 226C133 218 138 211 144 208C145 214 147 220 150 224C152 222 153 220 153 217C152.5 213 154 210 158 210Z');
  trace('#fff', 'M157 213.5a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0Z'); trace('#16161a', 'M127 263C129 255 135 251 140 252C143 247 149 247 152 251C155 246 162 246 165 251C168 247 174 247 177 252C182 251 187 255 189 263L190 272H126Z'); g.strokeStyle = '#fff'; g.lineWidth = 1.3; for (const y of [258, 262.5]) { g.beginPath(); for (let x = 128; x <= 190; x += 2) g.lineTo(x, y + Math.sin(x * .8) * 1.1); g.stroke(); }
  g.restore(); g.strokeStyle = '#1a1a1c'; g.lineWidth = 1.6; g.stroke(ecu); g.beginPath(); g.moveTo(122.5, 131); g.lineTo(122.5, 278); g.moveTo(122.5, 198); g.lineTo(193, 198); g.stroke(); g.restore();
}
function francaise(g, numero, relief) {
  const L = LF, D = L - 180; // D : début de la vignette de droite
  const BLEU = '#0d3a85', boite = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  if (relief) { g.fillStyle = '#000'; g.fillRect(0, 0, L, H); g.filter = 'blur(2px)'; } else { boite(0, 0, L, H, 46); g.fillStyle = '#eef0f2'; g.fill(); g.clip(); }
  if (!relief) {
    g.save(); g.fillStyle = 'rgba(196,200,205,.55)'; g.beginPath(); g.moveTo(240, -10); g.bezierCurveTo(600, 180, 1100, 260, 1560, 110); g.quadraticCurveTo(1780, 40, 1880, -10); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(170, H + 10); g.bezierCurveTo(540, H - 140, 1120, H - 60, 1660, H - 200); g.quadraticCurveTo(1900, H - 260, L, H - 200); g.lineTo(L, H + 10); g.closePath(); g.fill(); g.restore();
    boite(0, 0, 180, H, [46, 0, 0, 46]); g.fillStyle = BLEU; g.fill();
    g.fillStyle = '#ffdc00'; const cx = 90, cy = 150, rr = 60; for (let k = 0; k < 12; k++) { const a = k * Math.PI * 2 / 12 - Math.PI / 2; etoile(g, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 9); }
    g.fillStyle = '#fff'; loge(g, 'F', 62, 290, 56, 88, DIN);
    vignette(g, D);
  }
  g.fillStyle = relief ? '#fff' : '#101010'; const n = numero.replace(/\s+/g, ''), tw = Math.min(1600, n.length * 180), th = 310; /* un numéro court reste centré, sans être étiré */ loge(g, n, L / 2 - tw / 2, (H - th) / 2, tw, th, DIN);
}
function dessin(relief, pays, numero) {
  const c = document.createElement('canvas'); const fin = pays === 'F' && !relief ? 1.5 : 1; /* le blason demande plus de finesse */ c.width = (pays === 'F' ? LF : L) * fin; c.height = H * fin; const g = c.getContext('2d'); g.scale(fin, fin);
  (pays === 'F' ? francaise : monegasque)(g, numero, relief);
  const T = new THREE.CanvasTexture(c); if (!relief) T.colorSpace = THREE.SRGBColorSpace; T.anisotropy = 8; return T;
}
export function plaque(opts = {}) {
  const pays = opts.pays || 'MC', numero = opts.numero || DEFAUT[pays] || DEFAUT.MC;
  const map = dessin(false, pays, numero), bumpMap = dessin(true, pays, numero);
  const mat = new THREE.MeshStandardMaterial({ name: 'plaque', map, bumpMap, bumpScale: 2.2, roughness: .42, metalness: 0, alphaTest: .5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0 });
  mat.emissiveMap = mat.map;
  const m = new THREE.Mesh(FORME[pays] || FORME.MC, mat); m.receiveShadow = true; m.name = 'plaque'; m.userData.pays = pays; m.userData.numero = numero;
  return m;
}
export function majPlaque(mesh, opts = {}) {
  const pays = opts.pays || mesh.userData.pays || 'MC', numero = opts.numero || DEFAUT[pays] || DEFAUT.MC;
  const mat = mesh.material; mat.map?.dispose(); mat.bumpMap?.dispose();
  mat.map = dessin(false, pays, numero); mat.bumpMap = dessin(true, pays, numero); mat.emissiveMap = mat.map; mat.needsUpdate = true; mesh.geometry = FORME[pays] || FORME.MC;
  mesh.userData.pays = pays; mesh.userData.numero = numero;
}
