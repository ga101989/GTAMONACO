/* Poursuite : après un flash, un fourgon de police part derrière le joueur. Il calcule son chemin dans les rues, double le trafic, et arrête
   le joueur s'il se laisse rattraper. La zone est un cercle autour du fourgon : en sortir quelques secondes suffit à le semer. Caché
   dans la zone, le joueur est aussi oublié au bout d'un moment. Modèle de Mickael Boitte, CC BY-NC 4.0 (pipeline/17_police.py). */
import { regroupe } from './lots.js'; import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import W, { U, blocked } from './world.js';
import { roadsAt, ground, dansTunnel, socle } from './traffic.js';
import { heurte } from './choc.js';
/* zone, vue : mètres ; seme, cache, arret : secondes ; vmax : m/s ; adh : accélération latérale acceptée en virage, m/s² */
export const reglage = { on: true, zone: 170, vue: 110, seme: 4, cache: 18, arret: 2.2, vmax: 47, acc: 6.5, adh: 10 };
const AV = 1.4645, VOIE = .82, RAYON = .3755, L = 2.34, l = .97, $ = s => document.querySelector(s), borne = (v, a, b) => Math.max(a, Math.min(b, v)), tour = a => Math.atan2(Math.sin(a), Math.cos(a));
/* ---------- le fourgon ---------- */
let F = null, attente = null, halo;
const lueur = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), d = g.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, 'rgba(190,215,255,1)'); d.addColorStop(.18, 'rgba(60,110,255,.75)'); d.addColorStop(1, 'rgba(0,40,255,0)'); g.fillStyle = d; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
function matiere(m) {
  const n = m.name, d = { name: n, side: THREE.DoubleSide, map: m.map, roughnessMap: m.roughnessMap, metalness: 0 };
  if (n === 'vitre' || n === 'verre') return new THREE.MeshStandardMaterial({ name: n, side: THREE.DoubleSide, color: n === 'vitre' ? 0x0a0e10 : 0xdfe6ea, roughness: .04, transparent: true, opacity: n === 'vitre' ? .62 : .14, depthWrite: false });
  if (/^bleu|balise/.test(n)) return new THREE.MeshStandardMaterial({ name: n, side: THREE.DoubleSide, color: 0x0a2a9c, roughness: .12, emissive: new THREE.Color(.03, .16, 1), emissiveIntensity: 0 });
  if (n === 'caisse') return new THREE.MeshPhysicalMaterial({ ...d, roughnessMap: null, roughness: .38, clearcoat: 1, clearcoatRoughness: .05 });
  if (n === 'feu') return new THREE.MeshStandardMaterial({ ...d, roughness: .2, emissive: new THREE.Color(1, .05, .04), emissiveMap: m.map, emissiveIntensity: .1 });
  if (n === 'reflet') return new THREE.MeshStandardMaterial({ ...d, color: 0xcfd4d8, roughness: .12, metalness: .9, emissive: new THREE.Color(1, .95, .86), emissiveIntensity: 0 });
  return new THREE.MeshStandardMaterial({ ...d, color: n === 'interieur' ? 0x15171a : n === 'noir' ? 0x0b0c0d : 0xffffff, roughness: n === 'roue' || n === 'parechoc' ? 1 : .7 });
}
let modele = null; export const construit = () => (modele ??= new GLTFLoader().loadAsync('./modeles/police.glb').catch(e => { modele = null; throw e; })).then(({ scene }) => {
    const me = new THREE.Group(), R = [], M = new Map(); me.name = 'police'; for (let i = 0; i < 4; i++) { const p = new THREE.Group(), r = new THREE.Group(); p.position.set((i & 1 ? 1 : -1) * VOIE, RAYON, i & 2 ? -AV : AV); p.add(r); me.add(p); R.push({ p, r }); }
    for (const o of [...scene.children]) { const [ou, n] = (o.userData.name || o.name).split('|'), m = M.get(n) || M.set(n, matiere(o.material)).get(n), a = new THREE.Mesh(o.geometry, m); a.castShadow = /caisse|roue|dessous/.test(n); a.receiveShadow = !m.transparent; if (m.transparent) a.renderOrder = 3; (ou[0] === 'r' ? R[+ou[1]].r : me).add(a); }
    regroupe(me); halo ??= lueur(); const H = [[.46, 2.12, .2, 1], [-.46, 2.12, .2, -1], [.4, .66, 2.3, 1], [-.4, .66, 2.3, -1], [-.44, 2.3, .13, 1]].map(([x, y, z, c]) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); s.position.set(x, y, z); s.userData.c = c; me.add(s); return s; });
    me.add(socle(0, .95, 2.35)); me.visible = false; return { me, R, M, H };
  });
export function charge() { return attente ??= construit().then(f => F = f).catch(e => { attente = null; throw e; }); }
/* ---------- chemin le plus rapide dans le graphe des rues ; les sens interdits sont permis, mais coûtent cher ---------- */
let adj = null; const vit = e => borne((e.v || 30) / 3.6 * 1.5, 7, 28) * (e.c === 8 ? .5 : e.c > 8 ? .15 : 1), prix = (e, d) => e.L / vit(e) * (e.o && d < 0 ? 3 : 1);
function projette(x, z, y) {
  let b = null; for (const r of roadsAt(x, z, 6)) { const c = Math.max(0, r.d - r.h) + Math.abs(r.y - y) * 3 + (r.e.c > 7 ? 4 : 0) + r.d * .1; if (!b || c < b.c) b = { c, e: r.e, s: r.s }; } if (b) return b;
  for (const e of W.graph) if (e.c < 9) for (let i = 1; i < e.q.length; i++) { const q = e.q[i], c = Math.hypot(q[0] - x, q[2] - z) + Math.abs(q[1] - y) * 3; if (!b || c < b.c) b = { c, e, s: e.S[i] }; } return b;
}
/* points d'une voie parcourue de s0 à s1, à droite de l'axe si elle est à double sens */
function troncon(P, e, s0, s1) { const d = s1 >= s0 ? 1 : -1, n = e.q.length; for (let k = 0; k < n; k++) { const i = d > 0 ? k : n - 1 - k, s = e.S[i]; if ((s - s0) * d < .5 || (s1 - s) * d < 0) continue; const q = e.q[i], t = e.T[i], o = e.o ? 0 : Math.max(.6, q[3] * .5); P.push({ x: q[0] - t[1] * d * o, z: q[2] + t[0] * d * o, y: q[1], h: q[3], o, tx: t[0] * d, tz: t[1] * d }); } }
export function chemin(a, h, b, vite) {
  if (!adj) { adj = new Map(); for (const e of W.graph) { if (e.c > 9) continue; for (const [n, d] of [[e.a, 1], [e.b, -1]]) (adj.get(n) || adj.set(n, []).get(n)).push([e, d]); } }
  const A = projette(a.x, a.z, a.y), B = projette(b.x, b.z, b.y); if (!A || !B) return null; let k = 1; while (k < A.e.S.length - 1 && A.e.S[k] < A.s) k++; const t = A.e.T[k], sens = t[0] * Math.sin(h) + t[1] * Math.cos(h) >= 0 ? 1 : -1, demi = d => d === sens ? 0 : vite ? 7 : 2, C = new Map(), T = [], P = [];
  const pousse = (n, c, de) => { const o = C.get(n); if (o && o.c <= c) return; C.set(n, { c, de }); let i = T.length; T.push([c, n]); while (i) { const p = i - 1 >> 1; if (T[p][0] <= T[i][0]) break; [T[p], T[i]] = [T[i], T[p]]; i = p; } }, tire = () => { const r = T[0], f = T.pop(); if (T.length) { T[0] = f; let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < T.length && T[c][0] < T[m][0]) m = c; if (m === i) break; [T[m], T[i]] = [T[i], T[m]]; i = m; } } return r; };
  const direct = A.e === B.e ? Math.abs(A.s - B.s) / vit(A.e) + demi(B.s >= A.s ? 1 : -1) : 1e9; pousse(A.e.b, (A.e.L - A.s) / vit(A.e) + demi(1), null); pousse(A.e.a, A.s / vit(A.e) * (A.e.o ? 3 : 1) + demi(-1), null);
  let fin = null, best = direct; while (T.length) { const [c, n] = tire(); if (c >= best) break; if (c > C.get(n).c) continue; if (n === B.e.a) { const v = c + B.s / vit(B.e); if (v < best) { best = v; fin = [n, 1]; } } if (n === B.e.b) { const v = c + (B.e.L - B.s) / vit(B.e) * (B.e.o ? 3 : 1); if (v < best) { best = v; fin = [n, -1]; } } for (const [e, d] of adj.get(n) || []) pousse(d > 0 ? e.b : e.a, c + prix(e, d), [e, d, n]); }
  if (!fin) { if (direct > 1e8) return null; troncon(P, A.e, A.s, B.s); } else { const E = []; let n = fin[0]; for (let o; (o = C.get(n).de);) { E.unshift(o); n = o[2]; } troncon(P, A.e, A.s, n === A.e.b && !(n === A.e.a && A.s < A.e.L / 2) ? A.e.L : 0); for (const [e, d] of E) troncon(P, e, d > 0 ? 0 : e.L, d > 0 ? e.L : 0); troncon(P, B.e, fin[1] > 0 ? 0 : B.e.L, B.s); }
  P.push({ x: b.x, z: b.z, y: b.y, h: 3, o: 0, tx: 0, tz: 0, fin: true }); let m = 0, x = a.x, z = a.z; for (const p of P) { m += Math.hypot(p.x - x, p.z - z); p.m = m; x = p.x; z = p.z; } P.duree = best; return P;
}
/* ---------- état de la poursuite ---------- */
let P = null, demande = false; export const enCours = () => !!P;
export const etat = () => P;
export const chargee = () => F?.me;
/* lance la poursuite, ou la relance si elle est déjà là */
export function alerte(car) { if (!reglage.on) return; if (P) { P.dehors = P.perdu = 0; P.but = { x: car.x, y: car.gy, z: car.z }; return; } demande = true; charge().catch(e => { demande = false; console.warn('Police indisponible :', e.message); }); }
/* départ : dans une rue, derrière le joueur, à 45-95 m, d'où l'on rejoint vite sa position */
function depart(car, C) {
  const s = Math.sin(car.h), c = Math.cos(car.h), L = []; for (const e of W.graph) { if (e.c > 7 || e.L < 12) continue; const i = e.q.length >> 1, q = e.q[i], dx = q[0] - car.x, dz = q[2] - car.z, d = Math.hypot(dx, dz); if (d < 45 || d > 95 || Math.abs(q[1] - car.y) > 22 || (dx * s + dz * c) / d > -.25) continue; L.push({ e, i, q, k: Math.abs(d - 62) + Math.abs(q[1] - car.y) * 2 }); }
  let b = null; for (const o of L.sort((a, b) => a.k - b.k).slice(0, 14)) for (const d of o.e.o ? [1] : [1, -1]) { const t = o.e.T[o.i], h = Math.atan2(t[0] * d, t[1] * d), of = o.e.o ? 0 : o.q[3] * .5, a = { x: o.q[0] - t[1] * d * of, z: o.q[2] + t[0] * d * of, y: o.q[1] }, T = chemin(a, h, { x: car.x, y: car.gy, z: car.z }, true); if (!T || C.some(c => c.e && Math.hypot(c.x - a.x, c.z - a.z) < 7 && Math.abs(c.y - a.y) < 3)) continue; const m = T.at(-1).m; if (m < 260 && (!b || m < b.m)) b = { ...a, h, m, T }; } return b;
}
export function debute(car, C = []) {
  const d = depart(car, C); if (!d || !F) return false; demande = false; const y = ground(d.x, d.z, d.y).y;
  P = { x: d.x, z: d.z, y, gy: y, h: d.h, v: 18, vl: 0, w: 0, st: 0, p: 0, r: 0, ad: 1, e: { t: 0 }, L, l, m: 2.3, T: d.T, i: 0, tP: 0, off: 0, t: 0, dehors: 0, perdu: 0, pris: 0, coince: 0, recul: 0, roue: 0, frein: false, but: { x: car.x, y: car.gy, z: car.z }, vu: true, dist: 99, etat: 'chasse', fin: 0 };
  F.me.visible = true; W.police = { x: P.x, z: P.z, r: reglage.zone, t: 0, dehors: false }; $('#ui').classList.add('poursuite'); $('#pol').hidden = false; dit('La police te poursuit', 'Sors de sa zone pour la semer'); return true;
}
export function arrete() { demande = false; if (!P) return; P = null; W.police = null; if (F) F.me.visible = false; $('#ui').classList.remove('poursuite'); $('#pol').hidden = true; }
let texte = ''; const dit = (a, b, n = '') => { const k = a + b + n; if (k === texte) return; texte = k; $('#pot').textContent = a; $('#pos').textContent = b; $('#pol').className = n; };
let tG = 0; const grand = (t, n) => { const e = $('#grand'); e.textContent = t; e.className = 'vu ' + n; tG = 2.6; };
/* le fourgon voit-il le joueur ? */
function voit(car) { const dx = car.x - P.x, dz = car.z - P.z, d = Math.hypot(dx, dz); if (d < 30 && Math.abs(car.y - P.y) < 6) return true; if (d > reglage.vue || Math.abs(car.y - P.y) > 7 + d * .1 || !!car.e?.t !== !!P.e?.t) return false; for (let k = 4; k < d; k += 3) if (blocked(P.x + dx * k / d, P.z + dz * k / d)) return !!car.e?.t; return true; }
/* ---------- conduite ---------- */
function conduit(dt, car, C) {
  P.tP -= dt; const proche = P.dist < 28 && P.vu && Math.abs(car.y - P.y) < 3; if (P.tP <= 0 || !P.T) { P.tP = P.dist < 60 ? .45 : .9; const T = chemin(P, P.h, P.but, P.v > 3); if (T) { P.T = T; P.i = 0; } } const T = P.T; if (!T) return;
  const s = Math.sin(P.h), c = Math.cos(P.h); while (P.i < T.length - 1 && ((T[P.i].x - P.x) * s + (T[P.i].z - P.z) * c < 1.5 && Math.hypot(T[P.i].x - P.x, T[P.i].z - P.z) < 9 || Math.hypot(T[P.i].x - P.x, T[P.i].z - P.z) < 2.5)) P.i++;
  // trafic devant : le fourgon se décale à gauche ou à droite ; s'il ne peut pas passer, il ralentit
  const av = 9 + P.v * 1.1, D = []; for (const o of C) { if (!o.e || Math.abs(o.y - P.y) > 3) continue; const dx = o.x - P.x, dz = o.z - P.z, f = dx * s + dz * c; if (f < 1 || f > av) continue; const a = dx * c - dz * s; if (Math.abs(a) < 6) D.push({ f, a, v: o.v * Math.cos(o.h - P.h) }); }
  const q = T[P.i]; let libre = 1e3, mieux = 0, prixM = 1e9; if (!proche) for (const o of [0, 2.6, -2.6, 1.4, -1.4, 3.8]) { const lim = q.h - 1.05, pos = q.o - o; let k = Math.abs(o) * .5 + Math.abs(o - P.off) * .7 + (Math.abs(pos) > lim ? 7 + 4 * (Math.abs(pos) - lim) : 0), g = 1e3; for (const d of D) if (Math.abs(d.a - (o - P.off)) < 2.05) { k += 34 / Math.max(3, d.f - 4) * (d.v < P.v - 1 ? 2 : .7); g = Math.min(g, Math.sqrt(Math.max(0, d.v) ** 2 + 2 * 12 * Math.max(0, d.f - L - 3.2))); } if (k < prixM) { prixM = k; mieux = o; libre = g; } } P.off += borne(mieux - P.off, -5 * dt, 5 * dt);
  // point visé, à une distance qui croît avec la vitesse
  const Ld = 4.5 + Math.abs(P.v) * .42; let j = P.i; while (j < T.length - 1 && Math.hypot(T[j].x - P.x, T[j].z - P.z) < Ld) j++; const b = T[j]; let tx = b.x + b.tz * P.off, tz = b.z - b.tx * P.off; if (proche) { const m = Math.min(.8, P.dist / 30); tx = car.x + Math.sin(car.h) * car.v * m; tz = car.z + Math.cos(car.h) * car.v * m; }
  const al = tour(Math.atan2(tx - P.x, tz - P.z) - P.h), dv = Math.max(3.5, Math.hypot(tx - P.x, tz - P.z)); let but = borne(Math.atan(2 * 2 * AV * Math.sin(al) / dv) * (Math.abs(al) > 1.5 ? 3 : 1), -.62, .62);
  // vitesse : limitée par les virages à venir, le trafic et la distance au joueur
  let v = Math.min(reglage.vmax, libre); const horizon = 12 + P.v * P.v / 13; for (let k = Math.max(P.i, 2); k < T.length - 2; k++) { const m = T[k].m - T[P.i].m; if (m > horizon) break; const a = T[k - 2], e = T[k], f = T[k + 2], g = Math.abs(tour(Math.atan2(f.x - e.x, f.z - e.z) - Math.atan2(e.x - a.x, e.z - a.z))), r = g / Math.max(2, (f.m - a.m) / 2); if (r > .008) v = Math.min(v, Math.sqrt(Math.max(4, reglage.adh / r) ** 1 + 2 * 8 * Math.max(0, m - 3))); }
  if (Math.abs(al) > 1) v = Math.min(v, 6); else if (Math.abs(al) > .5) v = Math.min(v, 13); const devant = (car.x - P.x) * s + (car.z - P.z) * c, vj = Math.max(0, car.v * Math.cos(car.h - P.h)); if (P.vu && devant > 0 && P.dist < 45) v = Math.min(v, Math.sqrt(vj * vj + 2 * 9 * Math.max(0, P.dist - 6.2)) + .4); if (!P.vu && T.at(-1).m - T[P.i].m < 7) v = 0; if (P.etat !== 'chasse') v = 0;
  if (P.recul > 0) { P.recul -= dt; v = -4.5; but = -but; } else if (v > 2.5 && Math.abs(P.v) < .7) { P.coince += dt; if (P.coince > 1.1) { P.coince = 0; P.recul = 1.3; P.tP = 0; } } else P.coince = Math.max(0, P.coince - dt);
  P.st += (but - P.st) * Math.min(1, dt * 7); const a = v > P.v ? reglage.acc * (1 - Math.max(0, P.v) / 72) : -14; P.frein = v < P.v - 1.2; P.v = v > P.v ? Math.min(v, P.v + a * dt) : Math.max(v, P.v + a * dt);
}
function avance(dt) {
  P.vl *= Math.exp(-dt * 5); P.w *= Math.exp(-dt * 4); P.h += (P.v * Math.tan(P.st) / (2 * AV) + P.w) * dt; const s = Math.sin(P.h), c = Math.cos(P.h), nx = P.x + (s * P.v - c * P.vl) * dt, nz = P.z + (c * P.v + s * P.vl) * dt, sg = Math.sign(P.v) || 1, g = ground(nx, nz, P.gy);
  if (!g.e && (P.e?.t || blocked(nx + s * 2.2 * sg, nz + c * 2.2 * sg) || Math.abs(g.y - P.gy) > .9)) { P.v *= -.1; P.vl = 0; if (P.recul <= 0) { P.recul = 1.1; P.tP = 0; } } else { P.x = nx; P.z = nz; if (g.e?.t && g.d > g.h - 1.1) dansTunnel(P, P.gy, 1.1); P.e = g.e; }
  const wh = (f, a) => { const w = ground(P.x + s * f + c * a, P.z + c * f - s * a, P.gy); return Math.abs(w.y - P.gy) < .7 ? w.y : P.gy; }, a1 = wh(AV, VOIE), a2 = wh(AV, -VOIE), b1 = wh(-AV, VOIE), b2 = wh(-AV, -VOIE), y = (a1 + a2 + b1 + b2) / 4, k = 1 - Math.exp(-dt * 9); P.gy = ground(P.x, P.z, P.gy).y; P.y += (y - P.y) * (Math.abs(y - P.y) > 1.5 ? 1 : 1 - Math.exp(-dt * 16)); P.p += (-Math.atan2(a1 + a2 - b1 - b2, 4 * AV) - P.p) * k; P.r += (Math.atan2(a1 + b1 - a2 - b2, 4 * VOIE) + borne(P.v * P.v * Math.tan(P.st) / (2 * AV) * .006, -.06, .06) - P.r) * k; P.roue = (P.roue + P.v * dt / RAYON) % (Math.PI * 2);
}
/* choc entre le fourgon et la voiture du joueur ; renvoie sa violence */
function touche(car, dt) {
  if (Math.abs(car.y - P.y) > 2.2 || Math.hypot(car.x - P.x, car.z - P.z) > 8) return 0; const co = o => { const s = Math.sin(o.h), k = Math.cos(o.h); return { x: o.x, z: o.z, h: o.h, vx: s * o.v - k * o.vl, vz: k * o.v + s * o.vl, w: o.w || 0, L: o.L, l: o.l, m: o.m }; }, a = co(car), b = co(P), q = heurte(a, b, dt); if (!q) return 0;
  if (q.dv > .05) for (const [o, n] of [[car, a], [P, b]]) { const s = Math.sin(o.h), k = Math.cos(o.h); o.v = s * n.vx + k * n.vz; const t = -k * n.vx + s * n.vz; if (Math.abs(t) > .5 || Math.abs(n.w) > .5) { o.vl = t; o.w = borne(n.w, -2.2, 2.2); o.ad = Math.min(o.ad, Math.max(.2, 1 - q.dv / 9)); } }
  if (q.p > .01) { const e = q.p - .005, x = P.x + q.nx * e, z = P.z + q.nz * e, g = ground(x, z, P.gy); if (g.e || !blocked(x, z)) { P.x = x; P.z = z; } else { car.x -= q.nx * e; car.z -= q.nz * e; } } return q.dv;
}
/* à chaque image. Renvoie { choc, arret } */
export function maj(dt, reel, car, trafic, cam) {
  if (tG > 0 && (tG -= reel) <= 0) $('#grand').className = ''; const C = trafic.me.visible ? trafic.C : []; if (demande && F && !debute(car, C)) { if ((demande = (demande === true ? 0 : demande) + reel || 1e-3) > 8) demande = false; } if (!P) return null;
  P.t += dt; P.dist = Math.hypot(car.x - P.x, car.z - P.z); let choc = 0, arret = false;
  if (P.etat === 'chasse') {
    P.vu = voit(car); if (P.vu) { P.but = { x: car.x, y: car.gy, z: car.z }; P.perdu = P.guet = 0; } else { P.perdu += dt; if (Math.abs(P.v) < 1 && (P.guet = (P.guet || 0) + dt) > 1.8) { P.guet = 0; P.tP = 0; P.but = { x: car.x, y: car.gy, z: car.z }; } /* arrivé là où il t'a vu en dernier : la radio lui redonne ta position */ } const hors = P.dist > reglage.zone; P.dehors = hors ? P.dehors + dt : Math.max(0, P.dehors - dt * 2);
    const lent = Math.hypot(car.v, car.vl) < 2.2 && P.dist < 9 && Math.abs(car.y - P.y) < 3; P.pris = lent ? P.pris + dt : Math.max(0, P.pris - dt * 2);
    if (P.dehors > reglage.seme || P.perdu > reglage.cache) { arrete(); grand('Semé !', 'gagne'); return null; } if (P.pris > reglage.arret) { P.etat = 'arret'; arret = true; dit('Arrêté', 'Tu t’es fait rattraper', 'pris'); grand('Arrêté', 'perdu'); }
    else if (P.pris > .25) dit('Repars vite !', 'La police est en train de t’arrêter', 'pris'); else if (hors) dit('Hors de la zone', `Semé dans ${Math.max(1, Math.ceil(reglage.seme - P.dehors))} s`, 'hors'); else if (P.perdu > 2.5) dit('La police t’a perdu de vue', 'Reste caché ou sors de la zone', 'hors'); else dit('La police te poursuit', 'Sors de sa zone pour la semer');
  }
  const n = Math.max(1, Math.ceil(dt / .02)); for (let i = 0; i < n; i++) { conduit(dt / n, car, C); avance(dt / n); } choc = touche(car, dt); if (C.length) { const b = trafic.percute(P, Math.min(dt, .06)); if (b > 1) P.bruit = b; }
  Object.assign(W.police, { x: P.x, z: P.z, t: P.t, dehors: P.dehors > 0 }); pose(cam); return { choc, arret };
}
function pose(cam) {
  const { me, R, M, H } = F, nuit = U.night.value; me.position.set(P.x, P.y + .02, P.z); me.rotation.set(P.p, P.h, -P.r, 'YXZ'); R.forEach(({ p, r }, i) => { r.rotation.x = P.roue; if (!(i & 2)) p.rotation.y = P.st; });
  // gyrophares : double éclat à gauche, puis à droite ; balise arrière tournante
  const f = P.t * 1.6 % 1, e = x => { const u = ((x % 1) + 1) % 1; return u < .09 || u > .16 && u < .25 ? 1 : 0; }, g = e(f), d = e(f + .5), b = Math.max(0, Math.cos(P.t * 9)) ** 6; P.g = g; P.d = d; M.get('bleuG').emissiveIntensity = .05 + g * 14; M.get('bleuD').emissiveIntensity = .05 + d * 14; M.get('balise').emissiveIntensity = .1 + b * 10; H.forEach((s, i) => { const k = i === 4 ? b * .7 : s.userData.c > 0 ? g : d; s.visible = k > .02; s.material.opacity = k * (.55 + .45 * nuit); s.scale.setScalar((i < 2 ? 1.5 : .8) * (1 + nuit * 1.1)); });
  M.get('feu').emissiveIntensity = .08 + nuit * .4 + (P.frein ? 1.6 : 0); M.get('reflet').emissiveIntensity = .12 + nuit * 1.1;
}
/* éclat bleu des gyrophares sur la rue : emprunte la lampe des tunnels quand elle est éteinte */
export function eclaire(lampe, tunnel) { if (!P || tunnel || lampe.intensity > 0 || P.dist > 90) return; const k = P.g || P.d; if (!k) return; lampe.color.setRGB(.05, .2, 1); lampe.intensity = 24 + 90 * U.night.value; const c = P.g ? 1 : -1; lampe.position.set(P.x + Math.cos(P.h) * c * 1.4, P.y + 2.7, P.z - Math.sin(P.h) * c * 1.4); }
/* pour la sirène : distance, vitesse d'éloignement et côté, vus de la caméra */
export function ecoute(cam, car) { if (!P || P.etat !== 'chasse') return null; const e = cam.matrixWorld.elements, dx = P.x - e[12], dz = P.z - e[14], d = Math.hypot(dx, dz) || 1, s = Math.sin(P.h) * P.v - Math.sin(car.h) * car.v, c = Math.cos(P.h) * P.v - Math.cos(car.h) * car.v; return { d, v: (s * dx + c * dz) / d, cote: (dx * e[0] + dz * e[2]) / d }; }
