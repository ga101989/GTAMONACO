# Circuit en mode exploration

Depuis **Survol 3D**, choisir **Grille de départ**. Sur la carte à pied, rejoindre **Port Hercule** et remonter le boulevard vers le nord-est. Le damier et les 14 emplacements décalés précèdent le portique Riviera, à proximité des garages. Les deux chaussées passent entre les piliers. Un second portique surplombe la route à la sortie de la place du Casino. Des glissières métalliques et des blocs bicolores encadrent une partie du tracé, notamment l’épingle.

## Références fournies

L’inspection a porté sur les nœuds, les matériaux et les dimensions des deux GLB transmis dans le dossier Circuit. Leurs métadonnées indiquent le même compte Sketchfab, amogusstrikesback2.

- [GT Racing Motor Academy – Monaco](https://sketchfab.com/3d-models/gt-racing-motor-academy-monaco-be2b0fc454a74464975ce4504d5bbf43) regroupe la scène en 14 maillages. Les coordonnées mondiales du fichier couvrent environ 15 × 11 unités au sol. Les groupes numérotés ne permettent pas d’isoler directement un portique ou de caler les rues sur la grille métrique de Riviera.
- [Real Racing 3 Monaco](https://sketchfab.com/3d-models/real-racing-3-monaco-53cb4b6e735145529677e7ab70ee2714) contient 2 209 maillages. Les six éléments du groupe de départ distinguent les feux, l’ossature, les panneaux et le boîtier. Les familles de glissières comprennent des sections métalliques, blanches et orange. Ces observations guident les nouvelles constructions du jeu. Les grues et les écrans géants constituent d’autres pistes pour de futurs décors.

Le code de Riviera génère les géométries, les damiers et les enseignes. Les cartes des jeux sources, leurs textures, leurs logos et leurs maillages restent hors du dépôt. Les indications de licence des GLB ne suffisent pas à établir l’origine de chaque élément graphique.

## Repères techniques

[src/circuit.js](../src/circuit.js) travaille dans le même repère que [src/quais.js](../src/quais.js). Les numéros ci-dessous sont les indices de voies dans la version livrée de [monaco.json](../dist/monaco.json). Les distances sont comptées depuis le premier sommet de chaque ligne.

| Voie | Emplacement | Décor |
| --- | --- | --- |
| 2274 | 92 m, vers (−690, 72) | Portique, cinq doubles feux, grille et glissière côté stands |
| 567 | De 6 à 104 m | Prolongement des glissières |
| 40 | 20 m, vers (81, −164) | Portique Monte-Carlo |
| 41 et 1265 | Environs de l’épingle | Glissières, sections orange et blocs rouge et blanc |

Les pieds des portiques et les glissières utilisent les emprises au sol et l’index des routes carrossables. Un point occupé interrompt le décor pour garder les accès ouverts. Le damier et la grille suivent les hauteurs du terrain dans une seule géométrie. Les emplacements et les proportions restent approximatifs. Les pieds des portiques et les glissières bloquent le passage en exploration. Les marquages restent décoratifs. Le circuit compact des missions garde son tracé et ses chronos.
