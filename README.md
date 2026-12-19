# Riviera — Monaco | Édition 3D

**[Version photo sans OSM](docs/PHOTO.md)** · Avec le serveur local, ouvrir [Riviera Photo](http://127.0.0.1:5173/riviera-photo.html). Essai de conduite en ligne avec la ressource ion 2275207.

Dans **Jouer à Monaco**, la partie commence place du Casino, devant l’Hôtel de Paris. À pied, ouvrir la carte avec **M** et choisir **Fairmont** pour rejoindre son entrée. Les deux hôtels et [27 autres ensembles](docs/IMMEUBLES.md) sont disponibles hors ligne. [Jouer avec les bâtiments Cesium](docs/CESIUM.md) charge les tuiles 3D pendant la conduite. La touche C restaure les bâtiments locaux.

Le jeu compilé s’ouvre dans [dist/index.html](dist/index.html). Dans le menu, **Survol 3D** lance une vue interactive du port Hercule. Le sélecteur permet de parcourir les vues, dont toute la ville. Ce mode demande WebGL 2.

- **B** ouvre le survol depuis le jeu et permet de revenir au personnage, sans perdre sa position. La simulation reste en pause pendant le survol.
- Glisser pour tourner, Maj + glisser pour déplacer le centre et molette pour zoomer. La graduation indique la distance horizontale approximative au centre de l’image.
- **N** change l’heure. **À la verticale** replace la caméra au-dessus du sujet.
- Ajouter `?survol` à l’adresse pour ouvrir directement le port.

La carte repose sur les données © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) sous ODbL 1.0 et sur [six références 3D](references/). Les bâtiments sont générés en 3D. En mode libre, des [photographies de Monaco](facades.html) habillent une partie des façades du Fairmont, de l’Hôtel de Paris et du Casino. Le relief et les hauteurs sont approximatifs. Les installations du circuit, la végétation et les mouillages sont approximatifs. Les glissières, les supports des portiques et les troncs font partie des obstacles. Aucune image Street View n’est intégrée. Les missions gardent leur carte compacte.

Voir [la note de reprise](docs/REPRISE.md), [l’index technique](INDEX.md) et [les données](docs/DONNEES.md).

## Personnages et circuit

Le projet est non commercial. [Les 23 modèles de PNJ](docs/PNJ.md) sont présents en exploration et dans les missions. Sur la place du Casino, approche-toi des gardes, des passants et du personnel du café. Les marcheurs changent de direction devant les obstacles. Les PNJ ne bloquent pas les véhicules.

Pour découvrir [les aménagements du circuit](docs/CIRCUIT.md), choisis **Survol 3D → Grille de départ** puis **Épingle du Fairmont**. Le lien **Street View ↗** ouvre Google Maps à proximité du centre de la vue si un panorama existe. Le jeu reste autonome hors ligne. Les textures d’asphalte et de pavage sont [des matériaux libres de Poly Haven](docs/DONNEES.md).

## Garage et rues

Ouvrir **Garage · G**, choisir une voiture puis **Prendre le volant**. Glisser sur la voiture pour la voir sous tous les angles. En jeu, appuyer sur **G** dans son véhicule à l’arrêt ou juste à côté, hors mission et hors recherche. Les flèches gauche et droite changent de modèle. Échap ferme le garage. WebGL 2 est nécessaire.

La 911 GT3 RS, la 911 Turbo 930, la Golf GTI Clubsport et l’AMR23 sont intégrées au HTML. Consulter les [crédits des quatre modèles](assets/voitures/README.md). La Golf est soumise à la licence [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.fr), réservée à l’usage non commercial.

En mode libre, les bordures, le mobilier, les passages piétons et la terrasse du Casino sont des interprétations décoratives générées à partir des axes de rues et des emprises de la carte. Leur emplacement est approximatif.

## Exécution locale

Utiliser Node.js 22 récent, 24 ou 26 avec npm. Cette version a été testée avec Node.js 26.0.0.

```sh
npm ci
npm test
npm run build
npm run dev
```

Ouvre l’adresse affichée par Vite. La racine charge **Jouer à Monaco**. Ajoute `?missions` à la fin de l’adresse pour accéder à la carte compacte. Le lien du menu change aussi de mode.

**Après une modification des sources, relance npm run build et recharge la page.** Le serveur de ce projet affiche le dossier dist. Le fichier dist/monaco.json est indispensable à la compilation. Conserve-le quand tu reconstruis le HTML.

La version compilée se trouve dans [dist/index.html](dist/index.html). Les dépendances installées, les identifiants de connexion et le dépôt Git local sont exclus de l’archive.

## Commandes du jeu

| Touche | Fonction |
| --- | --- |
| G | Garage à l’arrêt |
| ZQSD ou WASD | Marcher ou conduire |
| Maj, Espace | Courir, sauter ou utiliser le frein à main |
| Espace + direction + accélérateur | Amorcer et maintenir un drift en voiture |
| E | Monter ou descendre à faible vitesse |
| Tab, R | Changer de personnage, activer sa compétence |
| F, X | Commencer ou valider une mission, abandonner |
| M, N | Carte et voyage rapide, jour ou nuit |
| H, V | Klaxon, son |
| K | God Mode (désactiver ou réactiver la police) |
| Souris ou flèches | Caméra |
| I | Basculer entre la vue conducteur et la vue extérieure en véhicule (WebGL 2) |
| F3, P ou Échap | Performances, pause |

[Données géographiques](docs/DONNEES.md) · [Tests](docs/TESTS.md)
