# Vérifications de reprise

Lancer `npm test` depuis la racine. Chaque fichier peut aussi être exécuté séparément, par exemple avec `node collisions-test.mjs`. Les tests Node simulent le Canvas lorsque nécessaire. La compilation des shaders, le rendu et le débit d’images restent à vérifier dans le navigateur.

| Test | Périmètre |
| --- | --- |
| [check.mjs](../check.mjs) | Points d’arrivée, dégagement du circuit, marche, course, saut et collision |
| [trafic.mjs](../trafic.mjs) | Simulation du trafic sur la carte compacte |
| [scenarios.mjs](../scenarios.mjs) | Compétences, relais, soldes, changements de véhicule, police et scooter, avec repositionnements contrôlés |
| [lap.mjs](../lap.mjs) | Conduite simulée sur les 32 portes et reprise du trafic |
| [routes.mjs](../routes.mjs) | Livraison et mission collective en déplacements simulés |
| [exploration.mjs](../exploration.mjs) | Géométries, échantillonnage des yachts, 18 emprises du circuit, niveaux du port et voyage rapide |
| [garage-test.mjs](../garage-test.mjs) | Dimensions et roues des quatre modèles, crédits, échanges, conduite et dégagements aux carrefours |
| [pnj-test.mjs](../pnj-test.mjs) | Modèles, appuis des marcheurs, placements, grille et portiques du circuit |
| [collisions-test.mjs](../collisions-test.mjs) | Contacts obliques et par les coins, déplacement rapide, poteau, mur, accès aux véhicules, patrouilles et reprise du trafic |
| [obstacles-test.mjs](../obstacles-test.mjs) | Emplacements des véhicules aux points de départ et dégagement des voies du circuit sur la carte OSM |
| [relief-test.mjs](../relief-test.mjs) | Échantillonnage des pentes, dévers et bosses du circuit, du tunnel et des quais |
| [perf-test.mjs](../perf-test.mjs) | Conservation des triangles et normales de quatre primitives, réutilisation des tracés et filtrage des segments de chaussée |
| [terrain-ion-test.mjs](../terrain-ion-test.mjs) | Altitudes Cesium simulées, couverture et préservation du circuit |

## Vérifications complémentaires à effectuer dans Chrome

1. À la racine, lancer Jouer à Monaco. Identifier le moteur réellement actif. Si le menu mentionne une vue aérienne, le navigateur n’a pas activé WebGL 2.
2. Au Casino, essayer les quatre modèles avec G. Vérifier avec E qu’une cloison empêche de monter ou descendre à travers elle. Utiliser M pour tester les dix destinations. Contrôler les glissières du Fairmont, la pente du tunnel et les quais à hauteur de voiture, de jour et de nuit avec N.
3. Sur /?missions, essayer Livraison express (650 €, 105 s), Grand tour (1 200 €, 165 s), puis Les trois clés (600 € par personnage, 300 s). Vérifier que Tab conserve les soldes et les véhicules.
4. Dans le relais, Akira rejoint le Palais à pied, Alexander traverse le tunnel vers le port, puis Axel intervient au Casino avec F.
5. Pour mesurer les performances, noter la résolution, le GPU, la version de Chrome, le mode de rendu, le lieu et la charge du trafic. Relever les FPS avec F3. Distinguer les résultats 3D et Canvas.

## Historique avant les modifications des collisions et du relief

Le 15 décembre 2026, l’installation avec `npm ci`, la suite `npm test`, la compilation avec `npm run build` et la comparaison binaire du HTML reconstruit avec celui du dépôt avaient réussi. Le [journal historique](tests.log) conserve le détail de la suite de l’époque.

Sur cette version antérieure, le navigateur intégré avait affiché les deux modes en WebGL 2. Les contrôles portaient sur le survol, le changement de point de vue, la nuit, l’entrée dans une supercar, le voyage rapide et le démarrage de Livraison express. Ils sont à refaire sur la version actuelle.
