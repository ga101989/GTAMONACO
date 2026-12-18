# Index du projet Riviera

**Prochaine session** · [Façades complètes et rez-de-chaussée avec des sous-agents](docs/FACADES.md)

**Entrée Codex** · [Note de reprise](docs/REPRISE.md) · [Instructions du dépôt](AGENTS.md) · [Installation](README.md) · [Références](references/) · [Données](docs/DONNEES.md) · [Validation](docs/TESTS.md)

## Carte et collisions

- [Essai sans OSM et sources 3D](docs/PHOTO.md) · [entrée](src/riviera-photo.js)

- [Audit des ressources Cesium](docs/AUDIT-CESIUM.md) et [Mode Cesium](docs/CESIUM.md), [accueil](index.html) et [chargement](src/cesium.js)
- [Découpe des façades](src/emprises.js), [obstacles](src/obstacles.js) et [profils routiers](src/relief.js)

## Ajouts de l’édition locale 3D

- [PNJ](docs/PNJ.md), [placement](src/population.js), [articulations](src/articulations.js), [chargement](src/pnj.js) et [tests](pnj-test.mjs)
- [Grille et portiques du circuit](src/circuit.js) et [repères](docs/CIRCUIT.md)

- [Survol](src/survol.js) et [intégration de la caméra](src/main.js)
- [Façades et terrasses](src/architecture.js), [chaussées de proximité](src/chaussee.js) et [coteaux et digues](src/littoral.js)
- [Niveaux des quais et circuit](src/quais.js), [mouillages](src/ports.js) et [géométrie des yachts](src/riviera.js)
- [Carrosseries](src/carrosseries.js) et [personnages articulés](src/personnages.js)
- [Tests d’exploration](exploration.mjs) inclus dans `npm test`

Les indices des voies et du trait de côte dans les modules des quais et des ports se rapportent à la version de monaco.json fournie. Si cette base change, recalibrer les points d’ancrage et vérifier les emprises avant de reconstruire le jeu.

## Repères techniques

| Fichier | Responsabilité | Repères |
| --- | --- | --- |
| [main.js](src/main.js) | Boucle, caméra, entrées et bascule WebGL/Canvas | frame, follow, toggleMap |
| [jeu.js](src/jeu.js) | État, économie, choix des personnages, pouvoirs et conduite | game, change, skill, step |
| [monaco.js](src/monaco.js) | Exploration OSM, altitude, bâtiments, obstacles, destinations | real, spots, altitude, monaco |
| [monde.js](src/monde.js) | Carte compacte, circuit, hauteur et obstacles | world, circuit, roads, height |
| [riviera.js](src/riviera.js) | Mer, façades, végétation, yachts et Casino | coast, facades, garden, casino |
| [atlas3d.js](src/atlas3d.js) | Vue de secours sans WebGL 2 | atlas3d |
| [personnages.js](src/personnages.js) | Trois modèles et animation à pied | axel avec les identifiants 0, 1, 2 |
| [vehicules.js](src/vehicules.js) | Géométrie, mouvement et contacts | vehicle, drive, pose, valid, touches |
| [ia.js](src/ia.js) | Voitures et piétons | traffic pour les missions, localTraffic pour OSM |
| [police.js](src/police.js) | Recherche, visibilité et patrouilles | police, sight |
| [missions.js](src/missions.js) | Déclencheurs, itinéraires et gains | jobs, gates, missions |
| [ui.js](src/ui.js) | HUD, carte et radar | ui, pins, atlas, draw |
| [sons.js](src/sons.js) | Synthèse audio | sounds |
| [style.css](src/style.css) et [index.html](index.html) | Interface et modèle HTML | menu, hud, atlas |
| [package.json](package.json) et [package-lock.json](package-lock.json) | Commandes et versions des dépendances | npm ci |
| [portable.mjs](portable.mjs) | Assemblage esbuild | npm run build |
| [dist/index.html](dist/index.html) | Jeu compilé | Vite sert ce fichier |
| [dist/monaco.json](dist/monaco.json) | Données géographiques, également nécessaires à la compilation | ODbL |

[Journal de test](docs/tests.log)
