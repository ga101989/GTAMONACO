/* Qualité graphique : quatre niveaux, de la performance à la qualité, et le détail élément par élément (menu Pause, onglet Graphismes).
   Un élément = `n` nom affiché, `v` choix affichés, `p` choix retenu par chacun des quatre niveaux, `f` ce que le choix numéro i change.
   « High » est le réglage d'origine du jeu. `f` reçoit le contexte c monté par main.js ; il est rappelé une fois la ville chargée. */
import W, { U, reglage as decor, nettete } from './world.js';
import * as brume from './brume.js';
import * as retros from './retros.js';
import { active as lumiereActive } from './lumiere.js';
export const NIVEAUX = [
  { n: 'Low', d: 'Le plus fluide. Image plus simple et brouillard proche, pour un ordinateur modeste.' },
  { n: 'Mid', d: 'Un bon équilibre entre fluidité et détails.' },
  { n: 'High', d: 'Belle image et jeu fluide sur un ordinateur récent.' },
  { n: 'Excellent', d: 'La plus belle image : vue à 1 km et résolution maximale. Demande une carte graphique puissante.' }];
const dpr = () => window.devicePixelRatio || 1;
export const ELEMENTS = {
  resolution: { n: 'Résolution', v: ['Basse', 'Moyenne', 'Haute', 'Maximale'], p: [0, 1, 2, 3], f: (i, c) => { // cible, et plancher de l'ajustement automatique qui tient les 60 images par seconde
    c.G.cible = i === 3 ? Math.min(dpr(), 2) : Math.min(dpr(), 1.6) * [.65, .82, 1][i]; c.G.min = Math.min(c.G.cible, [.6, .72, .85, 1.3][i]); c.G.qmin = i === 3 ? .8 : .5; c.taille(); } },
  lissage: { n: 'Lissage des bords', v: ['Désactivé', '× 2', 'Automatique', '× 4'], p: [1, 1, 2, 3], f: (i, c) => { c.rendu.lissage = [0, 2, null, 4][i]; c.taille(); } },
  vue: { n: 'Distance de vue', v: ['350 m', '450 m', '600 m', '1 000 m'], p: [0, 1, 2, 3], f: i => { Object.assign(brume.REGLAGE, { sol: [350, 450, 600, 1000][i], tunnel: [500, 700, 900, 1200][i], volMin: [850, 1050, 1300, 2000][i], vol: [.65, .8, 1, 1.5][i] }); } },
  ombres: { n: 'Ombres', v: ['Simples', 'Moyennes', 'Nettes', 'Très nettes'], p: [0, 1, 2, 3], f: (i, c) => c.ombres([1024, 2048, 3072, 4096][i], [90, 110, 130, 170][i]) },
  effets: { n: 'Lumière ambiante et brume', v: ['Désactivées', 'Légères', 'Complètes', 'Maximum'], p: [0, 1, 2, 3], f: (i, c) => { c.rendu.on = i > 0; c.rendu.effets([5, 5, 9, 16][i], [6, 6, 12, 20][i], [.35, .35, .5, .5][i], i === 3 ? 1300 : 900); c.taille(); } },
  reflets: { n: 'Reflets sur la mer', v: ['Désactivés', 'Simples', 'Détaillés', 'Maximum'], p: [0, 1, 2, 3], f: (i, c) => { Object.assign(c.rendu, { refl: i > 0, pasMir: [8, 8, 4, 2][i], kMir: [.5, .5, .8, 1][i] }); c.taille(); } },
  decor: { n: 'Détail des immeubles et voitures', v: ['Faible', 'Moyen', 'Élevé', 'Très élevé'], p: [0, 1, 2, 3], f: (i, c) => { decor.finesse = [.55, .75, 1, 1.5][i]; if (c.trafic()) c.trafic().finesse = [.6, .8, 1, 1.5][i]; } },
  arbres: { n: 'Arbres', v: ['Masqués', 'Simples', 'Moyens', 'Détaillés', 'Très détaillés'], p: [1, 2, 3, 4], f: i => { decor.arbres = [1, .62, .8, 1, 1.35][i]; W.want = { ...W.want, arbres: i > 0 }; if (W.layers.arbres) W.layers.arbres.visible = i > 0 && !W.xray; } },
  herbe: { n: 'Pelouses', v: ['Unies', 'Clairsemées', 'Normales', 'Denses'], p: [0, 1, 2, 3], f: i => { decor.herbe = [0, .5, 1, 1.5][i]; } },
  trafic: { n: 'Densité du trafic', v: ['Faible', 'Moyenne', 'Normale', 'Dense'], p: [0, 1, 2, 3], f: (i, c) => c.trafic()?.densite([90, 160, 240, MAX_TRAFIC][i]) },
  retros: { n: 'Rétroviseurs', v: ['Simples', 'Moyens', 'Fluides', 'Maximum'], p: [0, 1, 2, 3], f: i => { retros.reglage.pas = [6, 3, 2, 1][i]; retros.reglage.loin = [250, 500, 900, 1200][i]; } },
  textures: { n: 'Netteté des textures au loin', v: ['× 2', '× 4', '× 8', '× 16'], p: [0, 1, 2, 3], f: (i, c) => nettete(c.R, [2, 4, 8, 16][i]) },
  lumiere: { n: 'Lumière indirecte précalculée', v: ['Désactivée', 'Activée'], p: [0, 1, 1, 1], f: i => lumiereActive(i > 0) },
  moulures: { n: 'Moulures et pierres des façades', v: ['Désactivées', 'Activées'], p: [0, 1, 1, 1], f: i => { U.mou.value = i; } },
  flou: { n: 'Flou de vitesse', v: ['Désactivé', 'Activé'], p: [0, 1, 1, 1], f: (i, c) => { c.rendu.flou = i > 0; } },
  couleurs: { n: 'Étalonnage des couleurs', v: ['Désactivé', 'Léger', 'Cinéma'], p: [2, 2, 2, 2], f: (i, c) => { c.rendu.mC.uniforms.etal.value = [0, .5, 1][i]; } }
};
export const MAX_TRAFIC = 320;
export const Q = {}; const pose = k => { for (const e in ELEMENTS) Q[e] = ELEMENTS[e].p[k]; }; pose(2);
try { const s = JSON.parse(localStorage.getItem('qualite') || '{}'); for (const e in ELEMENTS) if (Number.isInteger(s[e]) && ELEMENTS[e].v[s[e]]) Q[e] = s[e]; } catch { }
/* niveau dont tous les éléments sont ceux du jeu en cours, ou -1 : réglage personnel */
export const niveau = () => NIVEAUX.findIndex((_, k) => Object.keys(ELEMENTS).every(e => Q[e] === ELEMENTS[e].p[k]));
let ctx = null; export function applique(c = ctx, L = Object.keys(ELEMENTS)) { ctx = c; for (const e of L) ELEMENTS[e].f(Q[e], c); }
const garde = () => { try { localStorage.setItem('qualite', JSON.stringify(Q)); } catch { } };
export function choisit(k) { const a = { ...Q }; pose(k); applique(ctx, Object.keys(Q).filter(e => a[e] !== Q[e])); garde(); }
export function change(e, i) { Q[e] = i; applique(ctx, [e]); garde(); }
/* onglet Graphismes ; apres() est appelé à chaque changement */
export function menu(boite, liste, texte, apres) {
  const S = {}, maj = () => { const k = niveau(); boite.querySelectorAll('input').forEach((r, i) => r.checked = i === k); texte.textContent = k < 0 ? 'Réglage personnel : tu as modifié certains éléments.' : NIVEAUX[k].d; for (const e in S) S[e].value = Q[e]; };
  NIVEAUX.forEach(({ n }, k) => { const l = document.createElement('label'), r = document.createElement('input'), s = document.createElement('span'); r.type = 'radio'; r.name = 'qualite'; r.value = k; s.textContent = n; r.onchange = () => { choisit(k); maj(); apres(); }; l.append(r, s); boite.append(l); });
  for (const e in ELEMENTS) { const l = document.createElement('label'), t = document.createElement('span'), s = S[e] = document.createElement('select'); t.textContent = ELEMENTS[e].n; ELEMENTS[e].v.forEach((v, i) => s.add(new Option(v, i))); s.onchange = () => { change(e, +s.value); maj(); apres(); }; l.append(t, s); liste.append(l); }
  maj(); return maj;
}
