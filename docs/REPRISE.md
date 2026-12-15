# Reprendre Riviera — Monaco

Depuis la racine du dépôt, exécuter `npm ci`, `npm test`, `npm run build` puis `npm run dev`. Ouvrir l’URL affichée avec `?survol` pour voir les quais ou `?missions` pour la campagne. Une nouvelle compilation est nécessaire après chaque modification.

## État de la carte

Le mode libre couvre l’extrait OSM de Monaco. Une unité horizontale correspond approximativement à un mètre. Les coordonnées sont détaillées dans [DONNEES.md](DONNEES.md). Le relief de la grille reste synthétique. Les fonctions de rendu et de conduite lisent la même correction locale des deux ports dans [quais.js](../src/quais.js). La base géographique livrée dans dist reste inchangée.

Les [six références visuelles](../references/) montrent une maquette stylisée. Le plan du port sert de référence pour les alignements, les trois vues des quais pour les yachts et les gradins, la vue en hauteur pour les terrasses et la planche d’objets pour les familles d’immeubles. Ces images ne sont pas géoréférencées. Le jeu n’envoie aucune requête à Street View et n’utilise pas les JPG comme textures.

Les 1 423 emprises partagent quatre familles de façades. Les proportions, couleurs et balcons varient. Les deux marinas utilisent huit pontons et deux familles de yachts. Les 280 bateaux comprennent 21 unités au large. Le long du circuit, sept tribunes, dix garages et une piscine sont intégrés au masque d’obstacles. Les vibreurs et le mobilier restent décoratifs.

## Points à contrôler lors de la prochaine passe

1. Vérifier les pentes et les niveaux superposés à hauteur de voiture, surtout près du tunnel et du Rocher. La grille ne modélise qu’un niveau par position.
2. Comparer les bâtiments remarquables à des références localisées avant de remplacer les façades générées. Vérifier les ouvertures de rue et les balcons proches des voies.
3. Après un changement des données, contrôler les points d’ancrage dans [ports.js](../src/ports.js) et les indices de voies dans [quais.js](../src/quais.js). Les tests automatiques emploient un canvas simulé. Contrôler aussi les collisions en jeu.
4. Mesurer les performances dans un trajet dense et en survol sur le matériel cible avec F3. Une mesure ponctuelle ne garantit pas 60 images par seconde sur tout le trajet.
5. Conserver les missions sur leur carte compacte tant que les trajets et chronos n’ont pas été recalés.

L’[index](../INDEX.md) indique les modules concernés. Les données cartographiques adaptées restent accessibles dans [monaco.json](../dist/monaco.json), © OpenStreetMap contributors sous ODbL 1.0.
