/* Son de la voiture conduite : boîte automatique 8 rapports (régime d'après la vitesse et l'accélérateur), moteur joué
   par moteur.worklet.js, crissement des pneus en glisse, écho dans les tunnels. Démarre au premier geste de l'utilisateur. */
/* t : synthèse de secours (moteur.worklet.js) ; nom : enregistrement joué dès qu'il est chargé (sons/<nom>.bin, pipeline/24_diesel.py et 26_moteurs.py).
   motorisations : km/h pour 1 000 tr/min à chaque rapport, régimes de passage, ralenti ; rup : coupure du rupteur, mont : montée en régime à vide (tr/min par seconde) */
const MOTEURS = {
  diesel: { t: 0, KMH: [10, 16.4, 24, 32.5, 43, 54.6, 67.6, 83], haut: 3500, bas: 1900, retro: [1450, 1150], ral: 820, rup: 4600, mont: 3000 },
  v8: { t: 1, nom: 'mercedes', KMH: [10.7, 16.4, 24.4, 34.2, 46.8, 57, 64], haut: 5900, bas: 1900, retro: [2600, 1200], ral: 630, max: 6500, rup: 6500, mont: 7000 },      // Classe E : V8 essence, compte-tours gradué jusqu'à 8 000
  x1: { t: 0, nom: 'x1', KMH: [9.6, 15.8, 23.2, 31.5, 41.6, 52.8, 65.4, 80], haut: 2750, bas: 1750, retro: [1350, 1080], ral: 780, rup: 4300, mont: 2800 },      // enregistrement fourni (sons/x1.bin) : passages vers 2 300 à 2 700 tr/min
  abarth: { t: 1, nom: 'abarth', KMH: [8.4, 14.6, 21.5, 29, 37.5], haut: 4700, bas: 2300, retro: [2000, 1350], ral: 820, rup: 6600, mont: 5200 },
  polo: { t: 1, nom: 'polo', KMH: [8.4, 14.6, 21.5, 29, 37.5], haut: 4700, bas: 2300, retro: [2000, 1350], ral: 820, rup: 6200, mont: 5000 },
  flat6: { t: 3, nom: 'porsche', KMH: [8.9, 13.3, 18, 22.5, 27.2, 32, 37.5], haut: 8600, bas: 3100, retro: [4100, 1700], ral: 950, max: 9000, rup: 9000, mont: 9500 },      // six cylindres à plat atmosphérique, 9 000 tr/min
  electrique: { t: 2, nom: 'born', KMH: [13], haut: 1e9, bas: 1e9, retro: [0, 0], ral: 0 }      // un seul rapport, moteur à 16 000 tr/min
}; let mot = MOTEURS.diesel;
export function genre(g) { mot = MOTEURS[g] || MOTEURS.diesel; boite.n = 0; boite.unique = mot.KMH.length === 1; boite.regime = mot.ral; boite.max = mot.max || 4500; reel(); }
export const boite = { n: 0, regime: 800, charge: 0, t: 0, max: 4500, coupe: 0, pet: false };
/* à l'arrêt, frein à main serré et pied sur l'accélérateur : moteur à vide, il grimpe jusqu'au rupteur, qui coupe l'injection
   quelques centièmes de seconde (le régime retombe, puis remonte : rupteur qui claque). Pas de rupteur sur l'électrique */
export function regime(dt, v, gaz, frein) {
  const b = boite; if (frein && gaz && Math.abs(v) < 1.5 && mot.rup) {
    b.n = 0; b.t = .3; b.coupe -= dt;
    if (b.coupe > 0) { b.charge = 0; b.regime -= mot.rup * 1.6 * dt; }
    else { b.charge += (1 - b.charge) * Math.min(1, dt * 14); b.regime = Math.min(mot.rup, Math.max(b.regime, mot.ral) + mot.mont * dt * (1.15 - .5 * b.regime / mot.rup)); if (b.regime >= mot.rup) { b.coupe = .035 + Math.random() * .02; b.pet = true; } }
    return b;
  } b.coupe = 0; const k = Math.abs(v) * 3.6, cible = gaz ? 1 : 0; b.charge += (cible - b.charge) * Math.min(1, dt * (gaz ? 6 : 9)); b.t -= dt; const { KMH, haut: H, bas, retro, ral } = mot; let r = k / KMH[b.n] * 1000;
  if (b.t <= 0) { const haut = gaz ? H - b.n * 90 : bas; if (r > haut && b.n < KMH.length - 1) { b.n++; b.t = .45; } else if (b.n > 0 && (r < (gaz ? retro[0] : retro[1]))) { b.n--; b.t = .3; } r = k / KMH[b.n] * 1000; }
  const patine = ral && ral + (gaz && b.n === 0 ? 900 * b.charge : 0), but = Math.max(patine, r); b.regime += (but - b.regime) * Math.min(1, dt * (but > b.regime ? 5.5 : 7)); if (b.t > .2) b.charge *= .82; return b;
}
let lent = false, passe; export function ralenti(l) { if (l === lent || !ctx || !passe) return; lent = l; passe.frequency.setTargetAtTime(l ? 420 : 5200, ctx.currentTime, l ? .03 : .12); }
let ctx, noeud, volume, echo, sortie, bufs, dernier = 0, pret, muet = false; try { muet = localStorage.getItem('son') === 'non'; } catch { }
export const estMuet = () => muet;
export function couper(m) { muet = m; try { localStorage.setItem('son', m ? 'non' : 'oui'); } catch { } if (!m) demarrer(); }
export function demarrer() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return pret; } if (!window.AudioContext) return;
  ctx = new AudioContext(); return pret = ctx.audioWorklet.addModule('./moteur.worklet.js').then(() => {
    noeud = new AudioWorkletNode(ctx, 'diesel', { numberOfInputs: 0, outputChannelCount: [2] }); volume = ctx.createGain(); volume.gain.value = 0; const pb = ctx.createBiquadFilter(); pb.type = 'lowpass'; pb.frequency.value = 5200; passe = pb; const cp = ctx.createDynamicsCompressor(); noeud.connect(pb).connect(volume).connect(cp).connect(ctx.destination);
    const n = ctx.sampleRate * 1.3 | 0, B = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = B.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; } const cv = ctx.createConvolver(); cv.buffer = B; echo = ctx.createGain(); echo.gain.value = 0; volume.connect(cv).connect(echo).connect(cp); sortie = cp; reel(); avertisseur(cv); deuxTons(cv); bufs = bruits(); return ctx.resume();
  }).catch(e => { console.warn('Son indisponible :', e.message); });
}
export function joue(actif, glisse, tunnel) {
  if (!noeud) return; if (!actif) { klaxon(false, true); sirene(null); silence(); } const t = ctx.currentTime, on = actif && !muet && !document.hidden; noeud.parameters.get('regime').value = boite.regime * (lent ? .5 : 1); noeud.parameters.get('charge').value = boite.charge; noeud.parameters.get('genre').value = mot.t !== 2 && mot.nom && recus[mot.nom] === true ? 4 : mot.t; noeud.parameters.get('glisse').value = on ? glisse : 0; noeud.parameters.get('coupe').value = boite.coupe > 0 ? 1 : 0;
  if (boite.pet) { boite.pet = false; if (on && (mot.t === 1 || mot.t === 3) && Math.random() < .6) lance(bufs?.pet, .22 + Math.random() * .25, .75 + Math.random() * .5); }      // pétarade d'échappement à la coupure (essence)
  const al = t < finAl - .1 ? .38 : 1; volume.gain.setTargetAtTime(on ? (.34 + .3 * boite.charge) * al : 0, t, .08);      // le moteur s'efface pendant un carillon
  echo.gain.setTargetAtTime(tunnel ? .55 : 0, t, .25);
}
document.addEventListener('visibilitychange', () => { if (volume && document.hidden) { volume.gain.setTargetAtTime(0, ctx.currentTime, .05); klaxon(false, true); sirene(null); silence(); } });
export const etat = () => ({ ctx, noeud, volume, muet });
/* bruits brefs, calculés une fois : relais du clignotant (tic plus aigu que tac) et tôle froissée */
function bruits() {
  const f = ctx.sampleRate, fait = (d, g) => { const n = d * f | 0, b = ctx.createBuffer(1, n, f), x = b.getChannelData(0); let l = 0, m = 0; for (let i = 0; i < n; i++) { const r = Math.random() * 2 - 1; l += (r - l) * .16; x[i] = g(i / f, r, l); m = Math.max(m, Math.abs(x[i])); } for (let i = 0; i < n; i++) x[i] /= m; return b; }, S = (h, t) => Math.sin(6.2832 * h * t);
  const relais = (h, k) => fait(.07, (t, r) => r * Math.exp(-t * 1400) + .8 * S(h, t) * Math.exp(-t * 210) + .4 * S(h * 1.83, t) * Math.exp(-t * 330) + k * S(185, t) * Math.exp(-t * 95));
  return { bip: fait(.75, (t) => Math.min(1, t * 400) * (S(880, t) + .35 * S(1760, t)) * Math.exp(-t * 7)), flash: fait(1.1, (t, r) => 1.4 * r * Math.exp(-t * 90) + .9 * S(120, t) * Math.exp(-t * 45) + (t > .4 ? 1.1 * r * Math.exp(-(t - .4) * 90) : 0) + .1 * S(5200 + 900 * t, t) * Math.min(1, t * 6) * Math.exp(-t * 2.6)), pet: fait(.1, (t, r, l) => (1.7 * l + .45 * r) * Math.exp(-t * 52) + .9 * S(78, t) * Math.exp(-t * 38)), tic: relais(2350, .35), tac: relais(1650, .5), choc: fait(.9, (t, r, l) => 2.2 * l * Math.exp(-t * 11) + 1.5 * S(68 - 30 * t, t) * Math.exp(-t * 14) + .5 * r * Math.exp(-t * 30) + (.2 * S(420, t) + .15 * S(767, t) + .1 * S(1310, t)) * Math.exp(-t * 9)) };
}
function lance(b, v, vit = 1) { if (!bufs || muet || document.hidden) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = vit; g.gain.value = v; s.connect(g).connect(sortie); s.start(); }
/* klaxon à deux tons (la et do dièse graves), comme sur une berline ; tenu tant que la touche est enfoncée,
   et au moins 0,3 s : un appui bref peut commencer et finir entre deux images. Il a sa propre sortie, pour que le diesel ne le couvre pas,
   et sonne même quand le son du moteur est coupé. */
let kl, klOn = false, klFin = 0; function avertisseur(cv) {
  const g = ctx.createGain(), p = ctx.createBiquadFilter(), O = []; g.gain.value = 0; p.type = 'peaking'; p.frequency.value = 2100; p.gain.value = 9; p.Q.value = .8; for (const f of [415, 522]) for (const d of [-3, 4]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(p); o.start(); O.push(o); }
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200; const li = ctx.createDynamicsCompressor(); li.threshold.value = -10; li.ratio.value = 12; p.connect(lp).connect(g).connect(li).connect(ctx.destination); g.connect(cv); kl = { g, O };
}
export function appuie() { demarrer()?.then(() => { if (!kl) return; klFin = ctx.currentTime + .3; klaxon(true); }); }
export function klaxon(on, net) { if (!kl) return; if (net) klFin = 0; on = (!!on || ctx.currentTime < klFin) && !document.hidden; if (on) for (const o of kl.O) o.detune.setTargetAtTime(lent ? -1100 : 0, ctx.currentTime, .04); if (on === klOn) return; klOn = on; kl.g.gain.cancelScheduledValues(ctx.currentTime); kl.g.gain.setTargetAtTime(on ? .15 : 0, ctx.currentTime, on ? .008 : .025); }
/* sirène à deux tons, avec distance, effet Doppler et côté */
let si; function deuxTons(cv) { const g = ctx.createGain(), p = ctx.createBiquadFilter(), n = ctx.createStereoPanner(), O = [0, 5].map(d => { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 435; o.detune.value = d; o.connect(p); o.start(); return o; }); p.type = 'lowpass'; p.frequency.value = 2600; g.gain.value = 0; p.connect(g).connect(n); n.connect(sortie); n.connect(cv); si = { g, p, n, O, ton: 0 }; }
export function sirene(e) { if (!si) return; const t = ctx.currentTime, on = e && !muet && !document.hidden; si.g.gain.setTargetAtTime(on ? .085 / (1 + (e.d / 26) ** 1.5) : 0, t, .06); if (!on) return; const f = (t % 1.1 < .55 ? 435 : 580) * 343 / (343 + Math.max(-60, Math.min(60, e.v))) * (lent ? .55 : 1); if (Math.abs(f - si.ton) > .5) { si.ton = f; for (const o of si.O) o.frequency.setTargetAtTime(f, t, .012); } si.p.frequency.setTargetAtTime(lent ? 700 : Math.max(700, 3200 - e.d * 18), t, .1); si.n.pan.setTargetAtTime(Math.max(-1, Math.min(1, e.cote)) * .7, t, .08); }
/* enregistrement de la voiture conduite : chargé une seule fois, puis transmis au moteur audio */
const recus = {}; function reel() {
  const n = mot.nom; if (!noeud || !n) return; noeud.port.postMessage({ choix: n }); if (recus[n]) return; recus[n] = 'attente';
  Promise.all([fetch(`./sons/${n}.bin`).then(r => r.ok ? r.arrayBuffer() : Promise.reject(Error(r.status))), fetch(`./sons/${n}.json`).then(r => r.ok ? r.json() : Promise.reject(Error(r.status)))]).then(([b, j]) => { noeud.port.postMessage({ nom: n, b, j }, [b]); recus[n] = true; }).catch(e => { delete recus[n]; console.warn('Moteur enregistré indisponible :', e.message); });
}
/* station de lavage (laveur.js) : jets, brosses, soufflerie, moteur du chariot. Le volume retombe tout seul si rien ne le rappelle (pause) */
let la; function laverie() {
  const f = ctx.sampleRate, B = ctx.createBuffer(1, f * 3, f), x = B.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; const s = ctx.createBufferSource(); s.buffer = B; s.loop = true; const G = v => { const g = ctx.createGain(); g.gain.value = v; return g; }, F = (t, h, q = .7) => { const p = ctx.createBiquadFilter(); p.type = t; p.frequency.value = h; p.Q.value = q; return p; }, O = (t, h) => { const o = ctx.createOscillator(); o.type = t; o.frequency.value = h; o.start(); return o; };
  const g = G(0), lp = F('lowpass', 8000), V = { eau: G(0), brosse: G(0), air: G(0), moteur: G(0) }, bat = G(.6), lfo = O('sine', 3.1), pr = G(.4); s.connect(F('highpass', 1700)).connect(V.eau); const c = F('bandpass', 620, 1.1), cg = G(.7); s.connect(c).connect(cg).connect(V.eau); lfo.connect(pr).connect(bat.gain); s.connect(F('bandpass', 950, .6)).connect(bat).connect(V.brosse);
  s.connect(F('lowpass', 1100)).connect(V.air); const h = G(.16); O('sawtooth', 173).connect(F('lowpass', 700)).connect(h).connect(V.air); const h2 = G(.5); O('triangle', 58).connect(V.moteur); O('triangle', 117).connect(h2).connect(V.moteur); for (const k in V) V[k].connect(g); s.start(); g.connect(lp).connect(sortie); la = { g, lp, V };
}
export function lavage(e) {
  if (!noeud || !e && !la) return; if (!la) laverie(); const t = ctx.currentTime, on = e && !muet && !document.hidden, g = la.g.gain; if (!on) { if (la.on) g.setTargetAtTime(0, t, .15); la.on = false; return; } la.on = true;
  g.cancelScheduledValues(t); g.setTargetAtTime(.5 / (1 + (Math.max(0, e.d - 4) / 9) ** 2), t, .08); g.setTargetAtTime(0, t + .3, .1); la.lp.frequency.setTargetAtTime(lent ? 420 : e.dedans ? 1300 : 8000, t, .1); for (const [k, v] of [['eau', .5], ['brosse', .75], ['air', .7], ['moteur', .16]]) la.V[k].gain.setTargetAtTime(e[k] * v, t, .18);
}
/* carillon d'alerte : enregistrement propre à la marque (dossier sons), sinon deux notes calculées. Une panne grave insiste.
   Il a sa propre sortie, pour que le moteur ne le couvre pas. Un simple rappel (frein à main, vitesse) ne coupe pas une alerte en cours.
   Trois niveaux : rappel, orange, rouge. coups : durée jouée ; fois : répétitions */
const CARILLONS = { vw: { g: 4, coups: [.97, 2.95, 9.8], fois: [1, 1, 1] }, bmw: { g: 2.8, perce: 1, coups: [1.9, 1.9, 1.9], fois: [1, 1, 2] }, porsche: { g: 2.5, coups: [1.48, 1.48, 1.48], fois: [1, 1, 3] } }, enr = {}; let alerte = [], finAl = 0;
const charge = n => enr[n] ??= fetch(`./sons/${n}.mp3`).then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }).then(b => ctx.decodeAudioData(b)).catch(e => { delete enr[n]; console.warn('Carillon indisponible :', e.message); return null; });
export function silence() { for (const s of alerte) try { s.stop(); } catch { } alerte = []; finAl = 0; }
export const libre = () => !!ctx && !muet && ctx.currentTime >= finAl;
export async function carillon(nom, i) {
  await demarrer(); if (!bufs || muet || document.hidden) return; const c = CARILLONS[nom], b = c && await charge(nom) || bufs.bip; if (muet || document.hidden || !i && ctx.currentTime < finAl) return; silence(); const d = c && b !== bufs.bip ? c.coups[i] : .75, n = c && b !== bufs.bip ? c.fois[i] : [1, 2, 5][i], g = ctx.createGain(); g.gain.value = b === bufs.bip ? .28 : c.g; const li = ctx.createDynamicsCompressor(); li.threshold.value = -3.5; li.knee.value = 2; li.ratio.value = 18; li.attack.value = .001; li.release.value = .09; g.connect(li).connect(ctx.destination);
  // perce : deux notes pures à 440 et 593 Hz, en plein dans le diesel ; un étage saturé leur ajoute des harmoniques au-dessus de 900 Hz
  if (c?.perce && b !== bufs.bip) { const ws = ctx.createWaveShaper(), hp = ctx.createBiquadFilter(), q = ctx.createGain(); ws.curve = Float32Array.from({ length: 1025 }, (_, i) => { const x = i / 512 - 1; return .5 * Math.tanh(4 * x) + .55 * (2 * x * x - 1) * Math.min(1, Math.abs(x) * 6); }); ws.oversample = '4x'; hp.type = 'highpass'; hp.frequency.value = 850; q.gain.value = c.perce * .45; g.connect(ws).connect(hp).connect(q).connect(li); }
  finAl = ctx.currentTime + n * d; for (let k = 0; k < n; k++) { const s = ctx.createBufferSource(); s.buffer = b; s.connect(g); s.start(ctx.currentTime + .02 + k * d, 0, d); alerte.push(s); }
}
/* radar de recul : d = distance de l'obstacle en mètres, null pour le silence. Les bips se resserrent, puis le son devient continu sous 30 cm.
   Le volume est programmé pour retomber tout seul : rien ne reste bloqué si le jeu se met en pause. */
let rr, rrSuite = 0, rrFin = 0; export function aideRecul(d) {
  if (!sortie) return; const t = ctx.currentTime;
  if (d === null || muet || document.hidden) { if (rrFin > t) { rr.gain.cancelScheduledValues(t); rr.gain.setTargetAtTime(0, t, .008); } rrFin = rrSuite = 0; return; }
  if (!rr) { const o = ctx.createOscillator(); rr = ctx.createGain(); rr.gain.value = 0; o.type = 'triangle'; o.frequency.value = 1150; o.connect(rr).connect(ctx.destination); o.start(); }
  const continu = d < .3; if (!continu && t < rrSuite) return; const n = continu ? .15 : .07;
  rr.gain.cancelScheduledValues(t); rr.gain.setTargetAtTime(.13, t, .004); rr.gain.setTargetAtTime(0, t + n, .008); rrFin = t + n + .05; rrSuite = continu ? 0 : t + .14 + (d - .3) * .32;
}
export const klaxonne = () => klOn;
export const flash = () => lance(bufs?.flash, .8);
export const clic = on => lance(bufs?.[on ? 'tic' : 'tac'], on ? .85 : .7);
/* v : violence du choc en m/s */
export function choc(v, grave) { if (v < .5 || !ctx || ctx.currentTime - dernier < .09) return; dernier = ctx.currentTime; lance(bufs?.choc, Math.min(1, .12 + v / 13), (1.25 - Math.min(.45, v / 40) + Math.random() * .1) * (grave ? .55 : 1)); }
