# Reprendre Riviera — Monaco

Depuis la racine du dépôt, exécuter `npm ci`, `npm test`, `npm run build` puis `npm run dev`. Ouvrir l’URL affichée avec `?survol` pour voir les quais ou `?missions` pour la campagne. Une nouvelle compilation est nécessaire après chaque modification.

## Population, circuit et revêtements

- [PNJ](PNJ.md) décrit le fichier optimisé, les 23 modèles, la marche et les tests. Les sources individuelles restent facultatives pour reconstruire le jeu.
- [Circuit](CIRCUIT.md) indique les voies OSM utilisées pour les deux portiques, le damier, les 14 places et les glissières. Les cartes des jeux de référence restent hors du dépôt.
- [Données](DONNEES.md) précise la provenance des deux revêtements CC0 et le fonctionnement du lien Street View depuis le survol. L’[édition Cesium](SOURCES-CESIUM.md) se lance avec `npm run cesium` sur le port 5174. Elle combine les orthophotos IGN et la carte OSM sans compte ion. Le serveur classique sur le port 5173 reste indépendant.
- Contrôler le départ à pied au Casino puis en voiture, les deux modes, la vue de départ et les glissières du Fairmont. Le test Node ne compile pas les shaders WebGL.

## Garage et modèles des joueurs

Les quatre [GLB optimisés et leurs crédits](../assets/voitures/README.md) suffisent pour la compilation hors ligne une fois les dépendances installées. Le HTML embarque le décodeur Meshopt, les géométries et les textures WebP. Les originaux ne sont pas inclus. Pour refaire la conversion avec les mêmes fichiers source, lancer `node voitures.mjs "/chemin/vers/les GLB"`, puis les tests et la compilation. Les numéros de nœuds et de matériaux dans ce script dépendent de la version des fichiers fournis.

- [parc.js](../src/parc.js) définit les longueurs de jeu, les catégories de conduite et la vérification de la place disponible avant l’échange. Les performances sont celles des catégories arcade. Les choix restent en mémoire pendant la partie.
- [garage.js](../src/garage.js) utilise une scène de présentation, puis clone les modèles à moins de 55 m de la caméra. Au loin, la carrosserie procédurale prend le relais. Les moyeux sont nommés Roue1 à Roue4. L’avant est orienté vers −Z.
- En exploration, Axel commence avec la GT3 RS, Alexander avec la 930 et Akira avec la Golf. Le garage permet de choisir les quatre modèles. Akira garde son scooter au départ des missions.
- [rues.js](../src/rues.js) détermine les dégagements aux carrefours et place le mobilier 3D. [chaussee.js](../src/chaussee.js) dessine les marquages sur la tuile locale. Les passages piétons et la terrasse sont décoratifs. Revoir la terrasse et les palmiers si les contours près du Casino changent.
- [garage-test.mjs](../garage-test.mjs) décode chaque GLB, vérifie les dimensions, les roues, les crédits, les échanges, la conduite et les carrefours. Dans le navigateur, contrôler aussi le sens des voitures depuis la caméra de poursuite, les ombres et la console WebGL.

## État de la carte

Le mode libre couvre l’extrait OSM de Monaco. Une unité horizontale correspond approximativement à un mètre. Les coordonnées sont détaillées dans [DONNEES.md](DONNEES.md). Le relief de la grille reste synthétique. Les fonctions de rendu et de conduite lisent la même correction locale des deux ports dans [quais.js](../src/quais.js). La base géographique livrée dans dist reste inchangée.

Les [six références visuelles](../references/) montrent une maquette stylisée. Le plan du port sert de référence pour les alignements, les trois vues des quais pour les yachts et les gradins, la vue en hauteur pour les terrasses et la planche d’objets pour les familles d’immeubles. Ces images ne sont pas géoréférencées. Ces six références ne sont pas utilisées comme textures. Seul un clic sur le lien du survol ouvre Google Maps.

Les 1 423 emprises partagent quatre familles de façades. Les proportions, couleurs et balcons varient. Les deux marinas utilisent huit pontons et deux familles de yachts. Les 280 bateaux comprennent 21 unités au large. Le long du circuit, sept tribunes, dix garages et une piscine sont intégrés au masque d’obstacles. Les vibreurs et le mobilier restent décoratifs.

## Points à contrôler lors de la prochaine passe

1. Vérifier les pentes et les niveaux superposés à hauteur de voiture, surtout près du tunnel et du Rocher. La grille ne modélise qu’un niveau par position.
2. Comparer les bâtiments remarquables à des références localisées avant de remplacer les façades générées. Vérifier les ouvertures de rue et les balcons proches des voies.
3. Après un changement des données, contrôler les points d’ancrage dans [ports.js](../src/ports.js) et les indices de voies dans [quais.js](../src/quais.js). Les tests automatiques emploient un canvas simulé. Contrôler aussi les collisions en jeu.
4. Mesurer les performances dans un trajet dense et en survol sur le matériel cible avec F3. Une mesure ponctuelle ne garantit pas 60 images par seconde sur tout le trajet.
5. Conserver les missions sur leur carte compacte tant que les trajets et chronos n’ont pas été recalés.

L’[index](../INDEX.md) indique les modules concernés. Les données cartographiques adaptées restent accessibles dans [monaco.json](../dist/monaco.json), © OpenStreetMap contributors sous ODbL 1.0.
