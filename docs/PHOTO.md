# Riviera · Essai sans OSM

Lancer `npm run dev`, puis ouvrir [la version photo](http://127.0.0.1:5173/riviera-photo.html). L’entrée [riviera-photo.html](../riviera-photo.html) charge son propre bundle. La compilation échoue si celui-ci importe le dossier des données locales ou le générateur de Monaco. Le mode mixte et le mode « Cesium seul » conservent leurs comportements précédents.

Utiliser un jeton public ion en lecture sur la ressource **2275207**. Limiter l’origine à celle du serveur de jeu. Aucun jeton dans le code ou les URL du jeu. La consultation du flux consomme le quota du compte. Le [lecteur officiel CesiumJS](https://cesium.com/learn/cesiumjs-learn/cesiumjs-photorealistic-3d-tiles/) assure le chargement du décor et les crédits dynamiques. La page n’affiche ni autre carte ni radar. Respecter les [conditions du fournisseur](https://cesium.com/legal/terms-for-google/) avant diffusion.

## Conduite

- ZQSD ou WASD pour conduire, espace pour freiner, P pour la pause.
- 1 pour la place du Casino, 2 pour le Fairmont, R pour replacer la voiture. Les départs sont approximatifs. Ils ne constituent pas des positions routières vérifiées.
- La GT3 RS et la dynamique de conduite sont communes au jeu principal. L’essai utilise le rendu natif de CesiumJS pour la voiture et les tuiles. La voiture suit visuellement la surface affichée. Le jeu ne sauvegarde aucune hauteur du photomaillage.
- Sans réseau de voirie, aucune garantie de rester sur la chaussée. Une toiture, une voiture photographiée ou une dalle peut masquer le sol. Les collisions urbaines, le trafic, les missions et les tunnels à plusieurs niveaux restent à construire sur des données indépendantes.

## Ce qui a été vérifié

Test WebGL du 17 décembre 2026 avec le flux réel Google via ion. La scène a affiché le Casino et le Fairmont. La GT3 RS a atteint 42 km/h sur la place et 45 km/h à l’approche du virage. Les détails des bâtiments, des arbres et de la chaussée peuvent rester flous ou déformés de près.

Pendant le chargement, une tuile provisoire a donné une hauteur de −35 518 m. Les altitudes incompatibles avec la zone de jeu sont désormais ignorées. La conduite commence après réception du sol et le calage visuel continue en pause. Le [test de régression](../hauteur-photo-test.mjs) couvre les hauteurs aberrantes observées.

## Données à obtenir pour une version jouable complète

| Besoin | Piste | Vérification avant achat |
|---|---|---|
| Façades, relief et toitures | [Monaco Scan City, 3DModels](https://3dmodels.org/3d-models/monaco-scan-city/) et [Monaco 3D Scan City, ArtStation](https://www.artstation.com/marketplace/p/d8dbk/monaco-3d-scan-city) | Deux annonces potentiellement liées au même modèle. Demander la provenance, un extrait 3D et une vue non retouchée au niveau des portes. Une texture 16K répartie sur une ville ne garantit pas de fenêtres lisibles. |
| Photomaillage géoréférencé | [Vexcel 3D Cities](https://cesium.com/blog/2024/06/25/vexcel-cesium/) | Faire confirmer la couverture exacte de Monaco, la date, la précision verticale et les conditions du service auto-hébergé. |
| Chaussées et galeries | Relevé indépendant de voirie, nuage de points mobile ou plans de génie civil autorisés | Obtenir les axes et bords en XYZ, la pente transversale, les deux niveaux du Fairmont, les piliers et la hauteur libre du tunnel. Un modèle de surface vu du ciel ne suffit pas. |

Exiger pour chaque source une origine documentée sans OSM, les droits de modification, de diffusion en jeu et de streaming, le système de coordonnées et la référence verticale. Refuser tout produit extrait d’un service cartographique sans licence adéquate. Aucun produit acheté ou importé. Tester d’abord l’épingle du Fairmont et la galerie avant d’étendre le chantier à toute la ville.
