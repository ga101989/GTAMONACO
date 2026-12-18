# Immeubles à cour intérieure de Monaco

[immeubles.json](../dist/immeubles.json) complète la carte du mode libre. Il contient 56 polygones simples issus de 27 relations OpenStreetMap, notamment le Palais princier, le Yacht Club et les six blocs A à F près de l’Hôtel de Paris. Les polygones couvrent environ 38 797 m² avant la découpe des rues par [emprises.js](../src/emprises.js).

## Source et licence

Données adaptées © [contributeurs d’OpenStreetMap](https://www.openstreetmap.org/copyright), sous [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). L’[extrait Monaco de Geofabrik](https://download.geofabrik.de/europe/monaco.html) utilisé porte le numéro de réplication 4999 et la date du 15 décembre 2026 à 21 h 21 min 14 s UTC. Son empreinte SHA-256 est `65f3ee31d0be493eeec53f50ffa546bef7cac814ea1047601ebade7288e01f43`.

## Traitement des emprises

1. Retenir les relations `type=multipolygon` avec une balise `building`. Sur les 31 relations de l’extrait, quatre sont écartées. Le Fairmont (2093796) et l’Hôtel de Paris (8280869) sont réservés au traitement des hôtels. La relation 5197022, en bordure de carte, est incomplète. La relation 11384697 représente un jardin surélevé. Le Casino conserve son modèle dédié.
2. Joindre les chemins extérieurs par leurs nœuds communs et soustraire les anneaux intérieurs. Utiliser le [repère local](DONNEES.md) avec un arrondi initial au décimètre. Soustraire les emprises déjà présentes dans [monaco.json](../dist/monaco.json) pour éviter les doubles façades.
3. Séparer chaque polygone percé en ailes jointives par une coupe horizontale ou verticale au centre de la boîte englobante de sa cour. Privilégier la coupe qui maximise la surface du plus petit morceau divisée par le nombre de morceaux. Répéter pour les autres cours. Écarter les fragments de moins de 25 m².
4. Enregistrer chaque aile sous la forme `[hauteur, [[x, z], …]]`, sans répéter le premier sommet. Les 56 contours ont été contrôlés contre les voies du circuit de [obstacles-test.mjs](../obstacles-test.mjs), la voie 132, la galerie du tunnel et les deux emprises des hôtels. Ils laissent ces espaces libres.

Les limites entre ailes peuvent se voir sur les toits. Chaque morceau reçoit son propre décor procédural. Les cours restent ouvertes.

## Hauteurs

La hauteur en mètres vient de `height` si la balise est renseignée. À défaut, un étage déclaré par `building:levels` représente 3,1 m. Les dix relations sans ces deux balises utilisent les estimations de jeu suivantes.

| Relations OSM | Hauteur retenue |
| --- | ---: |
| 1484217, 19530400 | 6,2 m |
| 393481, 2236035, 8269572 | 12,4 m |
| 393226 | 15 m |
| 11546879 | 15,5 m |
| 1369632, 11484092 | 18,6 m |
| 1369631 | 31 m |

Les relations sont classées par identifiant croissant. Le nombre d’ailes par relation permet de retrouver les contours dans le JSON.

| Nombre d’ailes | Relations OSM |
| --- | --- |
| 1 | 11546879 |
| 2 | 393226, 393481, 1369191, 1369192, 1369194, 1369195, 1369631, 1369632, 1484190, 1484217, 2236035, 6040851, 8269572, 11484093, 11484094, 11485520, 11538023, 16248281 à 16248286, 19530400 |
| 3 | 1369193 |
| 4 | 11484092 |
