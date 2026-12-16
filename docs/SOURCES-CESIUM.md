# Cesium et les rues de Monaco

Vérification documentaire du 16 décembre 2026 pour Riviera, projet personnel non commercial.

## Jouer avec Cesium

Après `npm ci`, lancer `npm run cesium` puis ouvrir [Riviera Cesium](http://127.0.0.1:5174/). La commande génère un dossier indépendant `dist-cesium` servi en HTTP statique. La version portable reste accessible avec `npm run dev`. Pour déployer l’édition Cesium sur un serveur statique, lancer `npm run build:cesium` et servir le dossier entier, y compris les workers, ressources et licences du moteur.

- **Conduire au port** installe Axel au volant de la GT3 RS sur le boulevard Albert-Ier. **ZQSD** ou **WASD** permettent de circuler librement. Le jeu vérifie la place disponible avant d’y installer la voiture.
- **C** alterne entre Mixte, Photo et Locale. En mode mixte, les photos sont visibles à travers le sol des rues et des places. Les marquages et le revêtement local dominent près de la caméra. En mode photo, la caméra suit le joueur en hauteur, matérialisé par un repère rouge. Les collisions et le trafic restent actifs, même si les objets du jeu ne sont plus dessinés. La vue locale suspend le rendu du globe.
- **B** ouvre le survol en pause. **Visite du port** suit un parcours de 879 m vers Sainte-Dévote. Une manipulation de la caméra ou un changement de point de vue arrête la visite. La touche **B** rend la main au joueur.
- L’édition Cesium demande WebGL 2 et une connexion pour les photos. À défaut de photo chargée, le jeu présente le sol local. Le menu Missions conserve la carte compacte.

## Source réellement utilisée

CesiumJS 1.148.1 charge les [photographies aériennes de l’IGN diffusées par la Géoplateforme](https://cartes.gouv.fr/aide/fr/partenaires/ign/generalites-ign/actualites/2026-09-mises-a-jour/) en WMTS, couche `ORTHOIMAGERY.ORTHOPHOTOS`, matrice `PM`. Voir les [conditions de diffusion](https://cartes.gouv.fr/cgu/). Les photographies sont demandées au service public pendant la partie, sans jeton ion. Aucune tuile n’est archivée dans le dépôt. Le navigateur communique l’emprise visualisée au service. L’attribution apparaît dans le jeu.

Le test dans le navigateur a confirmé la présence de photos sur le port Hercule et le boulevard Albert-Ier. La couverture, l’actualité et la précision de l’ensemble des rues restent à vérifier. Les photos sont plaquées sur le relief synthétique existant. Les bâtiments, façades et tunnels en 3D proviennent de Riviera. Il peut exister des décalages entre l’image, la chaussée et les silhouettes des bâtiments. Une voiture visible sur une photo est sans interaction.

[cesium.js](../src/cesium.js) synchronise la caméra Three.js avec le repère terrestre de CesiumJS, à partir de [geo.js](../src/geo.js). Les deux moteurs lisent le même relief de Riviera. Le [parcours de visite](../src/route-cesium.js) est interpolé sur les axes OSM. La compilation Cesium est séparée pour préserver l’autonomie de l’édition portable et éviter le coût d’un second rendu WebGL pendant une partie classique.

## Conduite et rendu

Riviera peut utiliser [CesiumJS](https://cesium.com/platform/cesiumjs/) sous licence Apache 2.0 avec ses propres données géographiques. Le rendu de données locales ne demande aucun compte ion. Pour la conduite, conserver les chaussées, les hauteurs et les collisions du jeu dans le repère décrit dans [DONNEES.md](DONNEES.md). Cela permet de conduire même si une tuile distante tarde à arriver. Les données adaptées d’[OpenStreetMap](https://www.openstreetmap.org/copyright) gardent leur attribution et leur licence ODbL.

Sur les routes superposées, il faut une surface de roulement et une altitude distinctes pour chaque niveau. Un modèle de relief qui ne donne qu’une altitude par position ne peut pas représenter simultanément le tunnel et la voie située au-dessus. Avant d’utiliser de nouveaux décors, vérifier à hauteur de voiture la grille de départ, l’épingle, les entrées du tunnel et les quais. Tester la même trajectoire avec une connexion lente et hors ligne.

## Couverture et accès

| Source | Ce que l’on peut vérifier pour Monaco | Conséquence pour Riviera |
| --- | --- | --- |
| [Cesium World Terrain et Cesium OSM Buildings](https://cesium.com/platform/cesium-ion/content/) | Cesium annonce une couverture mondiale du relief et des bâtiments. La précision locale et la qualité des façades à Monaco restent à vérifier. | Sources candidates pour le relief lointain et les volumes urbains en ligne. Éviter les doublons avec les bâtiments déjà modélisés. |
| [Tuiles photoréalistes Google](https://developers.google.com/maps/documentation/tile/3d-tiles-overview) | Le [tableau officiel, ligne MC](https://developers.google.com/maps/coverage) signale une disponibilité dans la catégorie combinée « Map Tiles 2D / 3D ». La colonne distincte « Maps 3D » pour JavaScript, Android et iOS indique un tiret. | Ces indications ne confirment pas une couverture photogrammétrique détaillée de toutes les rues via ion. La [carte de couverture 3D](https://developers.google.com/maps/documentation/javascript/3d/coverage) permet de contrôler des zones particulières. |
| Photographies et relevés locaux avec droits d’adaptation et de diffusion | La couverture dépend des prises de vue fournies. | Pour les façades et la chaussée, privilégier les relevés géolocalisés, documenter leur licence puis contrôler l’alignement avec les routes. |

Cette vérification repose sur les sources publiques. Aucun flux privé ion ou Google n’a été utilisé pour certifier la qualité des rues.

## Conditions à vérifier avant de connecter un fournisseur

- **Cesium ion.** Le [forfait Community](https://cesium.com/platform/cesium-ion/pricing/) prévoit les projets personnels non commerciaux dans les limites du forfait. Pour le rendu en ligne, employer un [jeton de lecture](https://cesium.com/learn/ion/cesium-ion-access-tokens/) limité aux ressources et aux origines nécessaires. Garder les attributions visibles et respecter les durées de cache du fournisseur. Ne pas publier de jeton de compte ni d’archives de tuiles dans Git.
- **Google et Bing via ion.** Le [guide d’attribution et d’usage de Cesium](https://cesium.com/learn/ion/content-usage-and-attribution-guide/) restreint les combinaisons de ces fonds avec d’autres cartes. Les [conditions Google via Cesium, section 3](https://cesium.com/legal/terms-for-google/) interdisent notamment l’extraction, le stockage hors exceptions et l’utilisation avec ou à proximité d’une carte tierce. La prudence commande d’écarter ces fonds du mode de conduite avec carte et radar OSM, même sans monétisation.
- **API Google Map Tiles en direct.** Pour les [projets soumis aux règles de l’Espace économique européen](https://developers.google.com/maps/comms/eea/map-tiles), les tuiles photoréalistes ne sont pas disponibles. La restriction concerne notamment les projets créés après le 8 juillet 2025 avec une adresse de facturation dans l’EEE. L’adresse de facturation compte, indépendamment de la ville visualisée. Cette restriction d’accès direct est distincte des conditions contractuelles de Cesium ion.
