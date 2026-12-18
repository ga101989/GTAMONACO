// À Monaco, la mer est à environ 50 m au-dessus de l’ellipsoïde.
// Les premières tuiles mondiales peuvent donner des hauteurs de plusieurs km sous terre.
export function solValide(h) {
  return Number.isFinite(h) && h>=35 && h<=300;
}

export function hauteurPhoto(level,surface,dt) {
  if(!solValide(surface)) return level;
  // Monter immédiatement avec le sol, amortir la descente entre deux niveaux de détail.
  return surface>level ? surface : level+(surface-level)*(1-Math.exp(-dt*9));
}
