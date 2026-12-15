# Données de Riviera — Monaco

## Carte

La base [monaco.json](../dist/monaco.json) est une adaptation de données © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), sous [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), à partir de [l’extrait Monaco de Geofabrik](https://download.geofabrik.de/europe/monaco.html). Elle reste disponible depuis le menu du jeu. Le moteur génère les maillages et matériaux au lancement.

| Champ | Éléments | Usage |
| --- | ---: | --- |
| shore | 643 | Points du trait de côte |
| buildings | 1 423 | Hauteur et contour de chaque bâtiment retenu |
| roads | 3 423 | Largeur et polyligne des voies, chemins inclus |
| parks | 176 | Parcs, plages et autres espaces au sol |
| trees | 948 | Positions de végétation générées dans les zones retenues |
| tunnel | 26 | Points de la galerie du littoral |
| heights | 131 841 | Grille de 513 × 257 valeurs au pas de 8 unités |

Le repère local est tourné le long du littoral. La conversion historique approchait les mètres par `E = (longitude − 7.425) × 80500` et `N = (latitude − 43.735) × 111100`, puis utilisait `x = 0.8E + 0.6N − 400` et `z = 0.6E − 0.8N + 150`. L’axe y représente la hauteur.

Le relief est synthétique et certaines hauteurs ont été estimées. La place du Casino a été nivelée et son monument modélisé à la main. Le fichier PBF brut et le convertisseur temporaire ne figuraient pas dans le dépôt. La carte intégrée suffit pour compiler et jouer. Pour actualiser les données, conserver une sauvegarde et vérifier le schéma, les accès, les zones piétonnes, les quais et l’altitude avant de remplacer le JSON.

Le mode Missions emploie la carte dessinée à la main de [monde.js](../src/monde.js). Les itinéraires d’aide sont fixes. Les deux modes utilisent des repères distincts.
