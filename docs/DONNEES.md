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

## Revêtements et vues réelles

La carte d’exploration utilise deux textures de [Poly Haven sous CC0](https://polyhaven.com/license). Les fichiers JPEG 1K sont distribués avec le projet dans [assets/rue](../assets/rue/) et le HTML compilé.

- [Asphalt 02](https://polyhaven.com/a/asphalt_02) donne son grain à l’enrobé.
- [Pavement 01](https://polyhaven.com/a/pavement_01) dessine les dalles des places et trottoirs.

Ces matériaux génériques ne proviennent pas de prises de vue de Monaco. Pour les façades, privilégier les photographies d’origine avec droits d’adaptation et de diffusion. Conserver pour chaque prise de vue le lieu, l’orientation, l’auteur et les conditions de réutilisation.

Le lien **Street View ↗** du survol convertit le centre de la vue vers le repère latitude et longitude par la transformation inverse ci-dessus. Il utilise [Maps URLs](https://developers.google.com/maps/documentation/urls/get-started) sans clé. Le lien ne transmet que la position choisie sur la maquette quand on l’ouvre. Le panorama disponible peut être éloigné, notamment en mer ou sur une voie privée. Les [consignes de Google](https://about.google/brand-resource-center/products-and-services/geo-guidelines/) excluent la copie des panoramas comme textures par capture ou extraction.

Le [relief Cesium](CESIUM.md) est facultatif. Le moteur applique les corrections avant de construire la ville.

Les [immeubles supplémentaires](IMMEUBLES.md) et le [contour du Fairmont](../dist/fairmont.json) proviennent du même fournisseur de données OSM sous ODbL 1.0. Les modèles du [Fairmont](https://www.openstreetmap.org/relation/2093796) et de [l’Hôtel de Paris](https://www.openstreetmap.org/relation/8280869) conservent des hauteurs estimées. Les emprises au sol sont adaptées aux chaussées jouables.

## Photos des façades en mode libre

« Jouer à Monaco » utilise les photos locales de `assets/facades/` pour les balcons du Fairmont, les fenêtres de l’Hôtel de Paris et les détails du Casino. Les modèles réutilisent certains motifs sur plusieurs étages. Les coordonnées de texture dans les modules de chaque bâtiment déterminent les portions visibles. Les collisions restent indépendantes du rendu.

Pour ajouter une façade, choisir une vue dégagée du bâtiment, repérer les quatre coins de chaque baie et les associer au modèle avec [facadePhoto](../src/facades-photo.js). Inscrire la source, les modifications et la licence dans les [crédits](../facades.html). Ces photos sont intégrées à la version portable et ne sollicitent aucun service de tuiles.
