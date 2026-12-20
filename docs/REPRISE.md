# Reprendre Riviera — Monaco

**Prochaine session** · [Façades complètes et rez-de-chaussée avec des sous-agents](FACADES.md)

Depuis la racine du dépôt, exécuter `npm ci`, `npm test`, `npm run build` puis `npm run dev`. Ouvrir l’URL affichée avec `?survol` pour voir les quais ou `?missions` pour la campagne. Une nouvelle compilation est nécessaire après chaque modification.

## Galerie locale et joueurs séparés

Quand `avatars.local/` contient Axel.glb, Alexander.glb ou Akira.glb, [portable.mjs](../portable.mjs) les intègre aussi à `dist/index.html`. [avatars.js](../src/avatars.js) remplace alors chaque joueur procédural par son GLB via `installAvatar` ([personnages.js](../src/personnages.js)), avec les animations de [demarche.js](../src/demarche.js). Sans GLB, les personnages d’origine restent affichés. Attention : `dist/index.html`, versionné, contient alors les visages.

[portable.mjs](../portable.mjs) génère le jeu dans `dist/index.html`. Il construit aussi la galerie séparée `dist/axel.html` à partir des trois modèles versionnés dans [avatars.local](../avatars.local/). Chaque GLB contient ses textures de visage et de vêtements. Les photos sources, le générateur local, les sauvegardes et la page générée de la galerie restent hors Git. Sans les GLB, le jeu fonctionne et le bouton de la galerie reste masqué après compilation.

Avec `npm run dev`, Vite active **Personnages** au menu et en pause quand la galerie est disponible. Les liens `?axel`, `?alexander` et `?akira` ouvrent directement un aperçu. Une page intégrée charge son propre rendu WebGL seulement à l’ouverture. Retour ou Échap la ferme et restaure le menu précédent. Les lunettes sont réglables dans l’aperçu et mémorisées dans l’onglet. Tab continue de changer le joueur en partie.

## Population, circuit et revêtements

- [PNJ](PNJ.md) décrit le fichier optimisé, les 23 modèles, la marche et les tests. Les sources individuelles restent facultatives pour reconstruire le jeu.
- [Circuit](CIRCUIT.md) indique les voies OSM utilisées pour les deux portiques, le damier, les 14 places et les glissières. Les cartes des jeux de référence restent hors du dépôt.
- [Données](DONNEES.md) précise la provenance des deux revêtements CC0 et le fonctionnement du lien Street View depuis le survol.
- Contrôler le départ à pied au Casino puis en voiture, les deux modes, la vue de départ et les glissières du Fairmont. Le test Node ne compile pas les shaders WebGL.

## Garage et modèles des joueurs

Les quatre [GLB optimisés et leurs crédits](../assets/voitures/README.md) suffisent pour la compilation hors ligne une fois les dépendances installées. Le HTML embarque le décodeur Meshopt, les géométries et les textures WebP. Les originaux ne sont pas inclus. Pour refaire la conversion avec les mêmes fichiers source, lancer `node voitures.mjs "/chemin/vers/les GLB"`, puis les tests et la compilation. Les numéros de nœuds et de matériaux dans ce script dépendent de la version des fichiers fournis.

- [parc.js](../src/parc.js) définit les longueurs de jeu, les catégories de conduite et la vérification de la place disponible avant l’échange. Les caractéristiques par voiture se trouvent dans [moteur.js](../src/moteur.js) et la dynamique dans [conduite.js](../src/conduite.js). Le compteur et le son utilisent la même simulation de boîte. Les choix restent en mémoire pendant la partie.
- [garage.js](../src/garage.js) utilise une scène de présentation, puis clone les modèles à moins de 55 m de la caméra. Au loin, la carrosserie procédurale prend le relais. Les moyeux sont nommés Roue1 à Roue4. L’avant est orienté vers −Z.
- Les cibles en ligne droite, sur sol plat, sont 3,2 s et 296 km/h pour la GT3 RS 992 à sept rapports ([Porsche](https://www.porsche.com/stories/mobility/how-fast-porsche-911-gt3-rs/), [démultiplications](https://newsroom.porsche.com/dam/jcr%3A1d390f77-93c3-49c0-89c7-634f5f02b26a/S22_3515_en.pdf)), 5,5 s et 250 km/h pour la 930 de 1975 à quatre rapports ([Porsche Museum](https://pnr-prd2-pub2.newsroom.porsche.com/dam/jcr%3A3c07547c-36bc-4e00-825c-5ac2bbe10805/Datenblatt%20911%20Turbo%203.0%20Coup%C3%A9.pdf), [boîte 930/30](https://www.gboxweb.com/930specs.html)), 5,9 s et 250 km/h pour la Golf Clubsport 2016 à six rapports ([Volkswagen](https://www.volkswagen-newsroom.com/en/the-new-golf-gti-edition-50-international-media-drive-20143/the-history-of-the-golf-gti-in-detail-20156), [catalogue](https://kurumacatalog.com/wp-content/uploads/2021/01/2016_VW_Golf_GTI_ClubSport_StreetEdition_catalog.pdf)). L’AMR23 utilise une approximation à huit rapports, 2,6 s et 351 km/h, cette dernière valeur s’appuyant sur la [mesure FIA à Monza 2023](https://www.fia.com/events/fia-formula-one-world-championship/season-2023/italian-grand-prix/race-classification). Les pneus, l'adhérence, la résistance aérodynamique, les passages automatiques et le rendement sont des paramètres calibrés pour le jeu. [conduite-test.mjs](../conduite-test.mjs) valide les chronos et les rapports à 30, 60 et 120 Hz.
- Le frein à main amorce un drift avec la direction en roulant, et l’accélérateur permet de maintenir la vitesse. Relâcher Espace et contre-braquer restaure l’adhérence. Le crissement CC0 de [therisingorder](https://freesound.org/people/therisingorder/sounds/271337/) est intégré dans [assets/sons](../assets/sons/).
- Le braquage bénéficie d’une assistance arcade progressive entre 50 et 100 km/h, plafonnée à 30 % de capacité latérale supplémentaire.
- En exploration, Axel commence avec la GT3 RS, Alexander avec la 930 et Akira avec la Golf. Le garage permet de choisir les quatre modèles. Akira garde son scooter au départ des missions.
- [rues.js](../src/rues.js) place le mobilier et réserve les dégagements aux carrefours. Les passages piétons restent décoratifs. Revoir les obstacles de la terrasse et des palmiers si les contours près du Casino changent.
- [garage-test.mjs](../garage-test.mjs) décode chaque GLB, vérifie les dimensions, les roues, les crédits, les échanges, la conduite et les carrefours. Dans le navigateur, contrôler aussi le sens des voitures depuis la caméra de poursuite, les ombres et la console WebGL.

## Caméra conducteur

La touche I bascule la caméra en véhicule entre la poursuite et le siège du conducteur. Les positions des yeux sont calibrées par modèle dans [camera-voiture.js](../src/camera-voiture.js). Les GLB utilisent leurs habitacles d’origine et la vue de secours utilise un tableau de bord 3D. La souris et les flèches permettent de regarder autour de soi.

En vue conducteur, [instruments.js](../src/instruments.js) affiche la vitesse, le rapport, le régime et les témoins de montée en régime dans le combiné derrière le volant, avec des cadrans à aiguilles pour les voitures routières et un écran compact pour l’AMR23. Sur les voitures fermées, le GPS de console reprend la carte du radar dès que le format de la fenêtre atteint 1,55 en largeur sur hauteur. La monoplace et les fenêtres plus étroites utilisent le radar à gauche.

Les affichages routiers sont intégrés aux modèles par [combine.js](../src/combine.js). Sur la Golf, les deux cadrans et l’écran central reprennent exactement les triangles des faces d’origine, en conservant leurs bagues et leur casquette. Sur la GT3 RS, les écrans latéraux suivent les surfaces courbes d’origine et le compte-tours est encastré dans sa bague centrale. Les affichages statiques du compte-tours sont masqués uniquement en vue conducteur. Les matériaux mats reçoivent l’éclairage de l’habitacle et les inscriptions s’éclairent la nuit. Le panneau plat reste utilisé pour l’AMR23 et les voitures de secours.

La 930 possède un combiné en volume avec une façade percée, une casquette, des bagues et cinq fonds de cadrans en retrait. La surface d’origine qui traversait les instruments est découpée seulement dans l’emprise du logement, avec interpolation des attributs des triangles conservés. Le GLB source reste intact. Le cadran d’huile est décoratif avec des tirets, ses capteurs n’étant pas simulés. L’horloge suit l’heure du jeu. Vitesse, régime et rapport suivent la simulation moteur. Le boost est relatif au maximum du profil moteur, gradué de 0 à 1 sur la 930 et en pourcentage sur l’AMR23. Les dessins sont dans [cadrans.js](../src/cadrans.js).

Les volants sont articulés par [volant.js](../src/volant.js), avec des pivots calibrés pour les quatre GLB. Leur rotation suit le braquage utilisé par la conduite. La sélection utilise les pièces connexes complètes pour éviter les découpes dans la jante. La Golf utilise un volant reconstruit à méplat avec un moyeu arrondi et un repère rouge. La 930 utilise une jante circulaire et trois branches reconstruites, son GLB fournissant une jante partielle. Les volants routiers retrouvent une position proche de leur colonne, avec le regard ajusté pour lire les combinés à travers la jante. L’AMR23 garde ses instruments, son volant et sa caméra.

Les positions des yeux et l’angle de retour `driverPitch` se règlent dans [camera-voiture.js](../src/camera-voiture.js). Les GPS de console conservent leurs ancrages indépendamment des yeux. Si un GLB est remplacé, recalibrer les sélections de triangles des instruments et du volant. [garage-test.mjs](../garage-test.mjs) vérifie les surfaces, les UV et l’absence de traversée du tableau de bord devant les cinq cadrans de la 930. Contrôler aussi dans Chrome, de jour, de nuit et en braquant.

Les rétroviseurs utilisent [retroviseurs.js](../src/retroviseurs.js). Les faces réfléchissantes sont extraites des GLB et reçoivent des vues arrière inversées horizontalement. En vue conducteur, seules les glaces visibles dans la caméra sont recalculées, au maximum à 20 Hz. Les trois cibles de rendu sont réutilisées entre les voitures. L’AMR23 utilise ses deux rétroviseurs latéraux.

La 930 contient ses sièges et garnitures dans le groupe GLB « Habitacle 930 ». Le script `node interieur-930.mjs` reconstruit cet intérieur noir à partir du GLB optimisé présent dans le dépôt. Les appuis-tête, la sellerie plissée, les coutures, les portes et la console sont intégrés au modèle. Le sous-plancher et le tablier avant ferment les repose-pieds. Les maillages des pneus avant ont été redressés de 18,6° autour de leurs moyeux pour aligner leur axe sur la rotation de roulement. Les surfaces des rétroviseurs conservent leurs repères.

## Dégâts et réparations

Les collisions du joueur à plus de 6 m/s enregistrent des dégâts visuels dans [degats.js](../src/degats.js), avec un délai de 0,8 s entre deux impacts. La direction du déplacement détermine la zone touchée. Les modèles proches reçoivent des rayures projetées, de légers enfoncements et, sur les voitures routières, des optiques assombries et fissurées. Les géométries partagées restent intactes. Les dégâts sont conservés par véhicule et par modèle pendant la session, y compris après un échange au garage.

À l’arrêt, ouvrir G puis « Réparer mon véhicule ». La réparation est gratuite et restaure exactement la géométrie et les optiques d’origine. Les restrictions habituelles du garage s’appliquent en mission et pendant une recherche. Les dégâts n’affectent pas les performances de conduite. [degats-test.mjs](../degats-test.mjs) vérifie l’isolation des modèles, l’accumulation et la restauration.

## God Mode

La touche K et le bouton du menu basculent la police pour les trois personnages, en exploration et en missions. L’activation supprime les étoiles et les patrouilles en cours. Les vols, les collisions et les missions ne déclenchent plus de poursuite tant que le mode est actif. La police est activée au chargement du jeu.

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
