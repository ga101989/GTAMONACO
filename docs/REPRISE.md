# Reprendre Riviera — Monaco

**Prochaine session** · [Façades complètes et rez-de-chaussée avec des sous-agents](FACADES.md)

Depuis la racine du dépôt, exécuter `npm ci`, `npm test`, `npm run build` puis `npm run dev`. Ouvrir l’URL affichée avec `?survol` pour voir les quais ou `?missions` pour la campagne. Une nouvelle compilation est nécessaire après chaque modification.

## Personnages personnalisés en local

Le fichier [portable.mjs](../portable.mjs) recherche `Axel.glb`, `Alexander.glb` et `Akira.glb` dans `avatars.local/`. En présence d’au moins un modèle, il génère aussi `dist/axel.html`. Ce fichier contient les visages. Le dossier local et cette page restent hors Git. Ne pas diffuser le dossier dist en entier. La page publique `dist/index.html` conserve les personnages d’origine.

Après compilation, `npm run dev` utilise automatiquement la version personnalisée lorsqu’elle existe. Dans le menu **Personnages**, le glisser et les flèches permettent de tourner. La molette et le bouton de cadrage permettent de zoomer. Les paramètres `?axel`, `?alexander` ou `?akira` ouvrent les portraits directement. Le choix du portrait ne change pas le joueur. Utiliser Tab en jeu.

Les modèles dotés du nœud `Solaires` permettent de changer de lunettes depuis **Personnages**, y compris en pause. Axel et Alexander ont un bouton **Lunettes**. Akira a deux boutons, **Solaires** et **Claires**. Un deuxième clic sur le bouton actif retire la monture. Chaque choix s’applique aussi en jeu et reste indépendant jusqu’au rechargement de la page.

La galerie [portrait.js](../src/portrait.js) charge les GLB en mémoire avec WebGL 2. La fonction `installAvatar` de [personnages.js](../src/personnages.js) vérifie les quatre paires d’articulations avant remplacement. Pour chaque côté D et G, les nœuds Jambe et AvantBras sont enfants de Cuisse et Bras. Le corps regarde vers −Z. Les modèles récents ont aussi un nœud Pied sous chaque Jambe. [demarche.js](../src/demarche.js) calcule la phase à partir de la distance parcourue et résout les angles des jambes à partir des trajectoires des chevilles. Les anciens GLB restent compatibles avec des chaussures fixes. [avatar-test.mjs](../avatar-test.mjs) vérifie les poses même sans GLB, et contrôle les fichiers locaux quand ils sont présents.

## Population, circuit et revêtements

- [PNJ](PNJ.md) décrit le fichier optimisé, les 23 modèles, la marche et les tests. Les sources individuelles restent facultatives pour reconstruire le jeu.
- [Circuit](CIRCUIT.md) indique les voies OSM utilisées pour les deux portiques, le damier, les 14 places et les glissières. Les cartes des jeux de référence restent hors du dépôt.
- [Données](DONNEES.md) précise la provenance des deux revêtements CC0 et le fonctionnement du lien Street View depuis le survol.
- Contrôler le départ à pied au Casino puis en voiture, les deux modes, la vue de départ et les glissières du Fairmont. Le test Node ne compile pas les shaders WebGL.

## Garage et modèles des joueurs

Les quatre [GLB optimisés et leurs crédits](../assets/voitures/README.md) suffisent pour la compilation hors ligne une fois les dépendances installées. Le HTML embarque le décodeur Meshopt, les géométries et les textures WebP. Les originaux ne sont pas inclus. Pour refaire la conversion avec les mêmes fichiers source, lancer `node voitures.mjs "/chemin/vers/les GLB"`, puis les tests et la compilation. Les numéros de nœuds et de matériaux dans ce script dépendent de la version des fichiers fournis.

- [parc.js](../src/parc.js) définit les longueurs de jeu, les catégories de conduite et la vérification de la place disponible avant l’échange. Les performances sont celles des catégories arcade. Les choix restent en mémoire pendant la partie.
- [garage.js](../src/garage.js) utilise une scène de présentation, puis clone les modèles à moins de 55 m de la caméra. Au loin, la carrosserie procédurale prend le relais. Les moyeux sont nommés Roue1 à Roue4. L’avant est orienté vers −Z.
- En exploration, Axel commence avec la GT3 RS, Alexander avec la 930 et Akira avec la Golf. Le garage permet de choisir les quatre modèles. Akira garde son scooter au départ des missions.
- [rues.js](../src/rues.js) place le mobilier et réserve les dégagements aux carrefours. Les passages piétons restent décoratifs. Revoir les obstacles de la terrasse et des palmiers si les contours près du Casino changent.
- [garage-test.mjs](../garage-test.mjs) décode chaque GLB, vérifie les dimensions, les roues, les crédits, les échanges, la conduite et les carrefours. Dans le navigateur, contrôler aussi le sens des voitures depuis la caméra de poursuite, les ombres et la console WebGL.

## État de la carte

En mode libre, une unité horizontale correspond approximativement à un mètre. Les coordonnées sont détaillées dans [DONNEES.md](DONNEES.md). Sur la grille locale de 8 m, [quais.js](../src/quais.js) ajuste les deux ports et [relief.js](../src/relief.js) raccorde les profils du circuit au relief environnant, notamment à l’épingle du Fairmont et dans le tunnel. Le rendu et la conduite utilisent les mêmes hauteurs. Ces corrections de jeu conservent les données source de `dist/monaco.json`.

Les [six références visuelles](../references/) montrent une maquette stylisée. Le plan du port sert de référence pour les alignements, les trois vues des quais pour les yachts et les gradins, la vue en hauteur pour les terrasses et la planche d’objets pour les familles d’immeubles. Ces images ne sont pas géoréférencées. Ces six références ne sont pas utilisées comme textures. Seul un clic sur le lien du survol ouvre Google Maps.

Les bâtiments partagent quatre familles de façades. Les deux marinas utilisent huit pontons et deux familles de yachts. Les 280 bateaux comprennent 21 unités au large.

## Collisions et performances

- En exploration, [emprises.js](../src/emprises.js) découpe les bâtiments le long des voies à la compilation. Les façades, le plan et les collisions utilisent les mêmes contours. [obstacles.js](../src/obstacles.js) indexe les obstacles par cellules de 16 m, indépendamment du Canvas. La fonction `city.clear` tient compte du littoral, du bâti, des glissières et du mobilier. Le plafond du tunnel possède sa propre plage de hauteurs.
- Sur les deux cartes, [vehicules.js](../src/vehicules.js) teste les contacts entre véhicules avec des rectangles orientés et les obstacles fixes avec trois rangées de disques. Les déplacements à pied et en véhicule sont subdivisés en pas de 25 cm maximum. [jeu.js](../src/jeu.js) contrôle aussi les autres héros, les patrouilles et le passage entre le joueur et le véhicule lors d’une entrée ou d’une sortie. Les passants conservent leur logique d’évitement.
- [chaussee.js](../src/chaussee.js) réutilise les tracés de routes et limite le dessin aux environs de la caméra. [riviera.js](../src/riviera.js) mutualise les sommets de plusieurs décors. [pnj.js](../src/pnj.js) détache les squelettes hors de vue ou à plus de 54 m de la caméra et les garde en cache.

## Points à contrôler lors de la prochaine passe

1. Vérifier les pentes et les niveaux superposés à hauteur de voiture, surtout près du tunnel et du Rocher. La grille ne modélise qu’un niveau par position.
2. Comparer les bâtiments remarquables à des références localisées avant de remplacer les façades générées. Vérifier les ouvertures de rue et les balcons proches des voies.
3. Après un changement des données, contrôler les points d’ancrage dans [ports.js](../src/ports.js) et les indices de voies dans [quais.js](../src/quais.js) et [relief.js](../src/relief.js). Contrôler aussi les collisions en jeu.
4. Mesurer les performances dans un trajet dense et en survol sur le matériel cible avec F3. Une mesure ponctuelle ne garantit pas 60 images par seconde sur tout le trajet.
5. Conserver les missions sur leur carte compacte tant que les trajets et chronos n’ont pas été recalés.

L’[index](../INDEX.md) indique les modules concernés. Les données cartographiques adaptées restent accessibles dans [monaco.json](../dist/monaco.json), © OpenStreetMap contributors sous ODbL 1.0.
