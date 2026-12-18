# Monaco au niveau de la rue — audit Cesium ion du 17 décembre 2026

**Décision recommandée** — Garder les chaussées et les collisions locales. Pour les vraies façades, tester en priorité un modèle texturé géoréférencé du Fairmont fourni avec des droits pour le jeu. Aucune des onze ressources du compte ne donne aujourd’hui une solution vérifiée pour les façades de Monaco dans cette scène.

## Ce que montre la capture

Le bandeau « Cesium seul · 17 tuiles » confirme que le lecteur reçoit des données. Dans [le lecteur du jeu](../src/batiments-ion.js), cette option désactive le traitement des modèles. Elle masque aussi les hôtels créés localement. Les matériaux et altitudes des tuiles restent bruts, tandis que le sol, le tunnel et les collisions restent locaux. Le nombre de tuiles ne renseigne ni sur leurs textures, ni sur leur niveau de détail.

### Mesures au Fairmont

Contrôle en mémoire de la ressource 96188 depuis la position locale (250, 23, −79), caméra dirigée vers (218, 27, −11). Le test Node a chargé 6,41 Mo en 16 requêtes de données. Il ne reproduit pas exactement le cadrage de la capture.

- **9 maillages chargés, aucun avec une texture de couleur, des coordonnées UV ou des couleurs par sommet.** Le blanc est cohérent avec les données reçues. Changer la qualité graphique ne peut pas faire apparaître des fenêtres photographiées.
- Sur 19 groupes de sommets identifiés dans un rayon de 200 m, 13 avaient leur point le plus bas à plus de 2 m au-dessus du terrain local au centre de leur boîte englobante, 3 à plus de 2 m en dessous. Écart médian de +9,7 m. C’est un indicateur de décalage, pas une mesure topographique. Les cours, les pentes et les bâtiments sur dalle peuvent fausser cette comparaison.
- La conversion [ECEF](../src/geo-ion.js) fixe la mer à 50 m au-dessus de l’ellipsoïde. La [grille du jeu](DONNEES.md) a un pas de 8 m. Le [correctif World Terrain](../src/terrain-ion.js) échantillonne à 64 m et protège le centre, dont le Fairmont. Cocher la ressource 1 ne recale donc pas cette épingle.
- Les changements de visibilité dépendent de la caméra et de la sélection des tuiles. En mode mixte, une boîte englobante peut masquer une façade locale sans que le volume distant la remplace précisément. En mode isolé, ce mécanisme est désactivé. La capture fixe ne permet pas de trancher la cause d’une disparition en mouvement.

## Les 11 ressources présentes dans le compte

Inventaire en lecture seule via [l’API ion](https://cesium.com/learn/ion/rest-api/). Une entrée au catalogue ne garantit ni la couverture à Monaco, ni les droits de diffusion. Seule la couche 96188 a fait l’objet d’un téléchargement de géométries pour cet audit.

| ID | Ressource | Utilité pour Riviera |
|---|---|---|
| 1 | Cesium World Terrain | Altitude des coteaux. Ne distingue pas deux chaussées superposées. |
| 2 | Bing Maps Aerial | Vue aérienne du sol et des toits. Disponibilité à revérifier avec le retrait de Bing. |
| 3 | Bing Maps Aerial with Labels | Repérage aérien avec noms incrustés. |
| 4 | Bing Maps Road | Plan routier 2D. Aucun profil de tunnel. |
| 96188 | Cesium OSM Buildings | Volumes géoréférencés et attributs. Certaines [hauteurs sont estimées](https://cesium.com/platform/cesium-ion/content/cesium-osm-buildings/). |
| 2275207 | Google Photorealistic 3D Tiles | Seul photomaillage potentiel de la liste. Obstacles de couverture, de droits et de rendu détaillés ci-dessous. |
| 3830182 | Google Maps 2D Satellite | Imagerie verticale. Aucun détail de façade à hauteur de voiture. |
| 3830183 | Google Maps 2D Satellite with Labels | Même usage avec annotations. |
| 3830184 | Google Maps 2D Roadmap | Carte 2D, sans géométrie carrossable. |
| 3830185 | Google Maps 2D Labels Only | Libellés uniquement. |
| 3830186 | Google Maps 2D Contour | Couche cartographique de relief. Ne fournit pas le maillage de collision. |

### Pourquoi le numéro 2275207 ne suffit pas

1. La [table Google, ligne MC](https://developers.google.com/maps/coverage) ne confirme pas de couverture 3D exploitable à Monaco. Il reste impossible d’en déduire le niveau de détail des entrées des hôtels. Aucune tuile Google n’a été demandée.
2. Les [conditions Google via ion, §3.e](https://cesium.com/legal/terms-for-google/) interdisent l’usage avec une carte non Google ou à proximité de celle-ci. « Cesium seul » conserve le radar et le fond OSM. Cette option ne lève pas cette contrainte.
3. [Le formulaire](../src/cesium.js) attend un jeu de tuiles ion de bâtiments. Le flux externe Google comprend aussi le sol. Il demanderait une intégration distincte, des attributions adaptées et un alignement des surfaces. Un photomaillage aérien ne garantit pas la géométrie intérieure d’un tunnel.

## Autres ressources et services Cesium

D’après le [catalogue Cesium](https://cesium.com/platform/cesium-ion/content/) et le [guide des attributions](https://cesium.com/learn/ion/content-usage-and-attribution-guide/).

| Piste | Décision |
|---|---|
| [Vexcel 3D Cities](https://cesium.com/blog/2024/06/25/vexcel-cesium/) | Photomaillage proposé avec ion Self-Hosted. Demander un extrait au niveau de la rue et les droits de diffusion avant tout achat. Couverture de Monaco non confirmée. |
| [Import de bâtiments 3D](https://cesium.com/platform/cesium-ion/3d-tiling-pipeline/3d-buildings/) | Piste prioritaire si un propriétaire ou fournisseur livre des façades texturées. Le traitement ion prépare les données pour le streaming. Il faut fournir les photos et modèles sous licence. |
| [Sentinel-2](https://cesium.com/platform/cesium-ion/content/sentinel-2-imagery/) et autres fonds aériens | Contexte régional, pas de façades. |
| World Bathymetry et OSM Buildings for CWB | Fonds marins et bâtiments adaptés à ce relief. Utilité éventuelle pour la navigation dans les ports. |
| Japan 3D Buildings, terrains régionaux japonais, Lune et Mars | Hors zone. |
| Recherche d’adresses et itinéraires | Aide au repérage éventuel. N’apporte ni matériaux ni hauteurs de voirie. |

## Validation avant extension à tout Monaco

1. Sur un seul secteur, demander les images d’origine, les droits d’adaptation et de diffusion dans un jeu, le référentiel vertical, la précision et la date. La maquette administrative de Monaco n’est pas présumée réutilisable.
2. Vérifier trois repères indépendants au Fairmont, au Portier et à la sortie du tunnel. Comparer les seuils de porte et les bords de chaussée. Éviter une translation verticale unique d’après la médiane.
3. Garder les niveaux de route, dalle, voûte et piliers distincts. Contrôler à pied et en voiture les intersections, puis filmer le même demi-tour de caméra à froid et à chaud. Mesurer les images par seconde et le trafic réseau avant d’étendre le modèle.
4. Vérifier le [forfait et les crédits](https://cesium.com/learn/ion/content-usage-and-attribution-guide/) avant diffusion commerciale. La capture affiche « Upgrade for commercial use ». Le test ne valide aucune licence commerciale.
