/* genre 4 : moteur enregistré (sons/<nom>.bin, pipeline/24_diesel.py et 26_moteurs.py) : des boucles à régime constant, toutes calées sur le même
   angle de vilebrequin, fondues entre deux régimes voisins et entre pied enfoncé et pied levé. Tant qu'elles ne sont pas arrivées : synthèse.
   genre 0 : diesel ; 1 : essence à turbo (sans claquement, plus ouverte dans le médium) ; 2 : électrique (sifflement qui monte avec la vitesse) ;
   3 : six cylindres à plat atmosphérique (trois explosions par tour, harmoniques qui s'ouvrent jusqu'à 9 000 tr/min).
   Quatre cylindres diesel synthétisé en temps réel : une combustion tous les 180° de vilebrequin excite des résonances fixes
   (échappement et bloc dans le grave, claquement d'injection dans l'aigu). Le régime change la cadence, la charge change le timbre. */
class Diesel extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'regime', defaultValue: 800, minValue: 0, maxValue: 20000, automationRate: 'k-rate' }, { name: 'genre', defaultValue: 0, minValue: 0, maxValue: 4, automationRate: 'k-rate' }, { name: 'charge', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }, { name: 'glisse', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }, { name: 'coupe', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }]; }
  constructor() {
    super(); this.B = null; this.E0 = {}; this.choix = ''; this.cy = 0; this.ir = 0; this.lr = 0; this.port.onmessage = ({ data }) => { if (data.choix) { this.choix = data.choix; this.B = this.E0[data.choix] || null; return; } const T = new Int16Array(data.b), F = new Float32Array(T.length); for (let i = 0; i < T.length; i++) F[i] = T[i] / 32767 * data.j.k; if (data.j.roule) { this.E0[data.nom] = { roule: F, sr: data.j.sr }; if (this.choix === data.nom) this.B = this.E0[data.nom]; return; } const L = data.j.L.map(l => ({ ...l, d: F.subarray(l.p, l.p + l.m * l.n), g: .34 * (l.v / .22) ** .55 })), de = c => L.filter(l => l.c === c || l.c === 'ralenti').sort((a, b) => a.r - b.r); this.E0[data.nom] = { charge: de('charge'), lache: de('lache') }; if (this.choix === data.nom) this.B = this.E0[data.nom]; }; this.ph = 0; this.ku = 0; this.cyl = 0; this.r = 800; this.c = 0; this.g = 0; this.env = 0; this.cla = 0; this.tb = 0; this.cr = 0; this.cr2 = 0; this.e = [0, 0, 0, 0]; this.lp = 0; this.vb = 0; this.gain = [1, .86, 1.07, .93];
    const res = (f, q, a) => { const w = 2 * Math.PI * f / sampleRate, R = Math.exp(-w / (2 * q)); return { b1: 2 * R * Math.cos(w), b2: -R * R, a: a * (1 - R * R) / 2, y1: 0, y2: 0, x1: 0, x2: 0 }; };
    this.G = [res(52, 1.2, 1.5), res(94, 1.6, 1.7), res(165, 1.8, 1.25), res(290, 2, .8)]; this.K = [res(620, 3, 1.3), res(1150, 4, 1.5), res(1950, 5, 1.5), res(3100, 5, 1.1)]; this.E = [res(118, 1.6, 1.2), res(236, 2.2, 1.3), res(455, 2.6, 1.05), res(830, 3, .6)]; this.S = [res(105, 1.1, 1.2), res(210, 1.4, 1.2), res(410, 1.8, 1), res(780, 2.2, .8), res(1500, 2.4, .55), res(2700, 2.6, .35)]; this.P = [res(870, 22, 1), res(1240, 26, .8)];
  }
  process(_, [out], p) {
    const o = out[0], K1 = p.coupe[0], R1 = p.regime[0], C1 = p.charge[0], G1 = p.glisse[0], Q = p.genre[0], f = (L, x) => { let s = 0; for (const r of L) { const y = r.a * (x - r.x2) + r.b1 * r.y1 + r.b2 * r.y2; r.x2 = r.x1; r.x1 = x; r.y2 = r.y1; r.y1 = y; s += y; } return s; };
    if (Q === 4 && this.B?.charge) {
      const lit = l => { const n = l.d.length, u = (this.cy % l.n) * l.m, i = u | 0, k = u - i, D = l.d, a = D[i ? i - 1 : n - 1], b = D[i], c = D[(i + 1) % n], d = D[(i + 2) % n]; return l.g * (b + .5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a)))); };
      const joue = (L, r) => { let j = 1; while (j < L.length - 1 && L[j].r < r) j++; const k = Math.max(0, Math.min(1, (r - L[j - 1].r) / (L[j].r - L[j - 1].r))); return (k < 1 ? lit(L[j - 1]) * Math.sqrt(1 - k) : 0) + (k > 0 ? lit(L[j]) * Math.sqrt(k) : 0); };
      for (let i = 0; i < o.length; i++) {
        this.r += (R1 - this.r) * .0012; this.c += (C1 - this.c) * .0006; this.g += (G1 - this.g) * .0008; this.ku += (K1 - this.ku) * .004; const c = Math.min(1, this.c * 1.15) * (1 - this.ku), n = this.g > .002 ? Math.random() * 2 - 1 : 0; this.cy += this.r / 120 / sampleRate; if (this.cy > 5e5) this.cy -= 5e5 - 5e5 % 1;
        o[i] = Math.tanh(((c > .001 ? joue(this.B.charge, this.r) * Math.sqrt(c) : 0) + (c < .999 ? joue(this.B.lache, this.r) * Math.sqrt(1 - c) * .85 : 0)) * 1.15 + (n ? f(this.P, n * 7) * this.g * .5 : 0)) * .9 * (1 - .45 * this.ku);
      }
      for (let k = 1; k < out.length; k++) out[k].set(o); return true;
    }
    const dG = Math.exp(-1 / (sampleRate * .011)), dK = Math.exp(-1 / (sampleRate * .0016));
    for (let i = 0; i < o.length; i++) {
      this.r += (R1 - this.r) * .0012; this.c += (C1 - this.c) * .001; this.g += (G1 - this.g) * .0008; this.ku += (K1 - this.ku) * .004; const c = this.c * (1 - this.ku);
      if (Q === 2) {      // moteur : ordre 8 ; réducteur : ordre 21 ; ronronnement d'approche au pas ; air et pneus avec la vitesse
        const h = this.r / 60, w = [h * 8, h * 21, 262 + h * .8, 393 + h * 1.2], v = Math.min(1, h / 12), pas = Math.min(1, h * 2) * Math.max(0, 1 - h / 42); let s = 0; for (let k = 0; k < 4; k++) { this.e[k] += w[k] / sampleRate; if (this.e[k] > 1) this.e[k] -= 1; s += Math.sin(this.e[k] * 6.2832) * [.05 * v * (.35 + c), .022 * v * (.25 + c), .03 * pas, .022 * pas][k]; }
        const n = Math.random() * 2 - 1; this.lp += (n - this.lp) * .05; let bruit = this.lp * .32 * Math.min(1, h / 130); const D = this.B?.roule;
        if (D) { this.ir += this.B.sr / sampleRate * (.8 + .2 * Math.min(1.5, h / 130)); if (this.ir >= D.length) this.ir -= D.length; const j = this.ir | 0, x = D[j] + (D[(j + 1) % D.length] - D[j]) * (this.ir - j); this.lr += (x - this.lr) * Math.min(1, .06 + h / 160); bruit = this.lr * .13 * Math.min(1.4, h / 110) ** 1.3; }      // roulement et air enregistrés dans une vraie électrique
        o[i] = Math.tanh(s + bruit + (this.g > .002 ? f(this.P, n * 7) * this.g * .5 : 0)) * .8; continue;
      }
      if (Q === 3) {      // ordres 1,5 à 12 du vilebrequin, filtrés par l'échappement ; explosions audibles au ralenti, hurlement lisse en haut ; admission au plein gaz
        const h = Math.min(1, this.r / 9000), n = Math.random() * 2 - 1; this.lp += (n - this.lp) * .2; this.vb += this.r / 120 / sampleRate; if (this.vb >= 1) { this.vb -= 1; this.cyl = (this.cyl + 1) & 3; }
        const a = this.vb * 6.2832, d = .6 + .4 * c; let s = Math.sin(a * 6) + d * .55 * Math.sin(a * 12 + .7) + .3 * (1 - h) * Math.sin(a * 3 + .3) + d * h * (.42 * Math.sin(a * 18 + 1.9) + .28 * Math.sin(a * 24 + .4)) + .16 * Math.sin(a * 9 + 2.2); const p = (a * 6 / 6.2832) % 1; s = Math.tanh(s * (.8 + 1.5 * c)) * (.75 + .25 * h) + (1 - h) * (Math.exp(-p * 5) - .2) * (1 + .5 * this.lp);
        const y = f(this.S, s * (.34 + .5 * c) * (1 + .12 * this.lp)) * (.7 + .5 * h) + this.lp * c * (.03 + .1 * h); o[i] = Math.tanh(y * (.42 + .6 * (1 - h) ** 4) + (this.g > .002 ? f(this.P, n * 7) * this.g * .5 : 0)) * .8 * (1 - .5 * this.ku); continue;
      }
      this.ph += this.r / 30 / sampleRate; if (this.ph >= 1) { this.ph -= 1; this.cyl = (this.cyl + 1) & 3; const v = this.gain[this.cyl] * (.92 + Math.random() * .16) * (1 - .85 * this.ku); /* injection coupée : ratés */ this.env = v * (.5 + .75 * c); this.cla = v * (.55 + .35 * c) * (1.15 - Math.min(.55, this.r / 7000)); }
      this.env *= dG; this.cla *= dK; const n = Math.random() * 2 - 1; this.lp += (n - this.lp) * .12;
      const grave = f(this.G, this.env * (1 + .35 * this.lp) - .02), claq = f(this.K, this.cla * (.45 + n * .8)), souffle = this.lp * (.02 + .3 * c * Math.min(1, this.r / 3000)) * (.4 + this.env);
      this.tb += (1900 + this.r * 1.35) / sampleRate; if (this.tb > 1) this.tb -= 1; const turbo = Math.sin(this.tb * 6.2832) * .012 * c * Math.min(1, Math.max(0, this.r - 1300) / 1500);
      const pneu = this.g > .002 ? f(this.P, n * 7) * this.g : 0;
      const x = Q === 1 ? grave * .5 + f(this.E, this.env * (1 + .5 * this.lp) - .02) * (.55 + .6 * c) + claq * .5 + souffle * .8 + turbo * 2.2 + pneu * .5 : grave * .8 + claq * (5.5 - 2.2 * c) + souffle + turbo + pneu * .5; o[i] = Math.tanh(x * 1.1) * .8;
    }
    for (let k = 1; k < out.length; k++) out[k].set(o); return true;
  }
}
registerProcessor('diesel', Diesel);
