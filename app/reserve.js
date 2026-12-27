/* Réserve d'objets (object pooling). Ce qui naît et meurt sans cesse pendant la conduite (points des trajectoires, voies trouvées sous une
   roue, obstacles vus par un conducteur) est repris d'une réserve au lieu d'être recréé : la mémoire ne se remplit plus d'objets jetables,
   et le navigateur n'a plus à interrompre le jeu pour la vider. Qui prend un objet en réécrit tous les champs ; qui le rend ne le lit plus. */
export class Reserve {
  constructor(cree) { this.cree = cree; this.libres = []; this.crees = 0; }
  prend() { if (this.libres.length) return this.libres.pop(); this.crees++; return this.cree(); }
  rend(o) { this.libres.push(o); }
  /* rend les éléments de L à partir de `a` jusqu'à `b` exclu ; à l'appelant de les retirer de L */
  rendTout(L, a = 0, b = L.length) { for (let i = a; i < b; i++) this.libres.push(L[i]); }
}
/* longueur d'un vecteur : Math.hypot crée un objet à chaque appel, pas ceci */
export const lg = (x, y) => Math.sqrt(x * x + y * y), lg3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
