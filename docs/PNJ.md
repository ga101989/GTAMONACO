# Personnages de rue

Le fichier `assets/pnj/pnj.glb` réunit 23 modèles statiques fournis pour Riviera. La collection source comptait 25 fichiers. Les copies numérotées « (1) » de `garbage-collector-worker` et de `office-worker-character` étaient identiques, octet pour octet, aux modèles déjà présents.

Le responsable du projet a confirmé disposer des droits nécessaires pour publier ces modèles dans Riviera, projet non commercial. Les GLB d’origine ne contiennent ni indication d’auteur ni licence de diffusion. La publication ne confère aucune licence générale de réutilisation des personnages.

## Reconstruction facultative

Les GLB individuels restent hors du dépôt. Pour régénérer le fichier groupé depuis les originaux après `npm ci`, lancer ces commandes depuis la racine du projet.

```sh
node npc-convert.mjs "/chemin/NPC caracters"
npm test
npm run build
```

Le [convertisseur](../npc-convert.mjs) ignore les doublons par empreinte SHA-256. La table `heights` précise la hauteur de chaque modèle, accessoires inclus. Les tailles de jeu s’échelonnent de 1,66 à 1,88 m debout et de 1,34 m pour le personnage assis avec son bureau. Ces hauteurs sont des choix de mise en scène.

La conversion applique un demi-tour autour de l’axe vertical pour passer de +Z à −Z, place le bas du modèle au niveau du sol et simplifie les maillages à environ 10 600 triangles chacun. La couleur de base est enregistrée en WebP à 512 × 512 pixels. Les normales et la carte combinée de rugosité et métallicité utilisent chacune 256 × 256 pixels. Meshopt compresse les données de géométrie.

## Chargement dans Three.js

Chaque enfant direct de la scène est un maillage dont le nom reprend le fichier source sans extension. `userData.height` donne sa hauteur en mètres. Utiliser `GLTFLoader` avec `MeshoptDecoder`. La quantification introduit une translation et une échelle sur chaque maillage. Conserver ces transformations et déplacer un groupe parent, ou les appliquer à une copie de la géométrie avant de déplacer le sujet.

Les fichiers ne contiennent aucun squelette ni clip d’animation. Les accessoires font partie du même maillage que les personnages, y compris le bureau, la valise et les outils. Les gestes et déplacements doivent donc être réalisés par le moteur.

## Vérification

La commande `node pnj-test.mjs` décode les maillages et les 69 textures, vérifie les dimensions et le contact au sol, puis simule les trajets des personnages sur les voies OSM. Cette simulation ignore les véhicules et le masque des bâtiments. Vérifier également les placements en jeu.

## Comportement et rendu

[population.js](../src/population.js) choisit les emplacements du personnel et les segments de marche. Les marcheurs font demi-tour devant les véhicules, le joueur et les autres passants. Les agents de sécurité regardent le joueur à proximité. Les personnages restent décoratifs et une voiture peut traverser un PNJ immobile. Le nombre de personnages placés varie selon le masque du terrain et les véhicules garés.

[pnj.js](../src/pnj.js) charge le GLB depuis le HTML et conserve une version simplifiée pendant le chargement ou au-delà de 54 m de la caméra. Au-delà de 100 m du joueur, la simulation des passants se met en veille. Le survol seul ne fait pas avancer la simulation.

[articulations.js](../src/articulations.js) applique des poids de peau et un squelette par instance. Cinq modèles ont un cycle de marche, les autres des mouvements discrets de tête et de buste. Les appuis se calculent à partir des semelles. Le manteau et les objets fusionnés avec les corps peuvent encore se déformer pendant un mouvement. Les paramètres des poses sont spécifiques aux modèles fournis.

[pnj-test.mjs](../pnj-test.mjs) vérifie les maillages, les 69 cartes de matériaux, les poids et le contact au sol sur douze phases de chaque marcheur. La simulation de placement du test omet le masque des bâtiments et les voitures. Refaire une vérification visuelle sur la place du Casino dans les deux modes après chaque changement des modèles.
