# Comment la map de Monaco est construite

La ville n'a pas été modélisée à la main. Des scripts téléchargent des données publiques, les transforment en 3D, puis contrôlent le résultat. Le jeu ne fait qu'afficher les fichiers obtenus.

## La map en chiffres

| Élément | Quantité |
|---|---|
| Zone détaillée | 4,4 × 4,8 km, à l'échelle 1 |
| Paysage lointain | 16 × 16 km |
| Relief | un point tous les 50 cm |
| Routes | environ 137 km, dont 13 km en tunnel |
| Bâtiments | environ 9 000 |
| Arbres | environ 87 500, collines comprises |
| Bateaux | 678 |
| Lampadaires | environ 3 600 |
| Panneaux, feux et mobilier de rue | environ 1 100 |

Ces chiffres couvrent Monaco et les communes françaises autour.

## Les étapes

### 1. Télécharger les données

Script : [01_download.py](pipeline/01_download.py)

| Source | Ce qu'elle apporte |
|---|---|
| IGN, LiDAR HD | hauteur du sol et de tout ce qui est posé dessus, mesurée au laser depuis un avion |
| IGN, BD TOPO | contour des bâtiments, largeur et altitude des routes |
| IGN, photo aérienne | reconnaissance de la végétation, du sable et des sols revêtus |
| OpenStreetMap | tracé des rues, sens de circulation, tunnels, passages piétons, feux, trait de côte |

Tout est placé dans le même repère, le Lambert-93, avec les altitudes officielles françaises. C'est ce qui permet aux sources de se superposer.

### 2. Séparer le relief, la terre et la mer

Script : [02_rasters.py](pipeline/02_rasters.py)

Le LiDAR donne deux surfaces : le sol nu, et le dessus des immeubles et des arbres. La différence entre les deux donne la hauteur de chaque objet. Le trait de côte d'OpenStreetMap sépare ensuite la terre de la mer.

### 3. Construire les routes

Scripts : [03_network.py](pipeline/03_network.py), [surface.py](pipeline/surface.py), [04_roads.py](pipeline/04_roads.py)

1. Le tracé et le sens viennent d'OpenStreetMap, la largeur et l'altitude de l'IGN.
2. L'altitude est lissée le long de chaque rue, pour éviter les bosses.
3. Aux carrefours, une seule surface continue réunit toutes les voies. Il n'y a donc pas de marche entre deux rues.
4. La largeur est doublée (`ELARGIR = 2` dans [config.py](pipeline/config.py)), sauf là où une façade ou une autre voie l'empêche.
5. Des murs de soutènement remplacent les talus trop raides.

La voiture roule sur cette même surface : le jeu utilise la même formule que le script.

**Trottoirs** ([trottoirs.py](pipeline/trottoirs.py)) : environ 180 km, construits d'un seul tenant et non plus rue par rue. Le script réunit les bandes qui longent toutes les rues d'un même niveau, retire la chaussée et les immeubles, comble les fentes, puis arrondit les angles. Chaque bord reçoit une bordure claire et un caniveau. Le revêtement est en brique rouge, ou en dalles claires vers le Larvotto. Un muret surmonté d'un grillage est ajouté là où le sol se dérobe derrière le trottoir.

**Raccords de largeur** ([raccords.py](pipeline/raccords.py)) : quand une route large devient plus étroite ou se sépare en deux, son bord rejoint l'autre en biais, à raison de 5 cm par mètre. Si une façade ou une autre rue l'empêche, c'est la route large qui se resserre avant.

**Deux rues à des hauteurs différentes** ([separations.py](pipeline/separations.py)) : quand deux rues se longent à moins de 7,50 m d'écart, le terrain entre elles est reconstruit. Il comprend une terrasse plate au niveau de la rue haute, un petit trottoir le long de la rue basse et un mur continu entre les deux. La hauteur du mur suit l'écart des deux rues et s'annule à la pointe.

**Grillage** ([grillage.py](pipeline/grillage.py)) : panneaux de 1,25 m entre des poteaux tous les 2 m, dès que le mur dépasse 50 cm. Il arrête la voiture et le piéton (`app/data/terrasses.json`).

**Largeur des rues** : elle varie en douceur, pour que les bordures n'ondulent plus.

**Ronds-points** : l'îlot central est un disque régulier, que les rues qui arrivent ne coupent plus.

**Trottoirs sans coupure** : un manque de moins de 160 m entre deux trottoirs est comblé, un changement de largeur se fait en biais, et le trottoir va jusqu'à la façade quand elle est à moins de 4,60 m.

**Ronds-points et îlots** : un vide entouré de chaussée devient un îlot. Les ronds-points sont plantés, les petits îlots pavés.

### 4. Creuser les tunnels

Scripts : [03b_tetes.py](pipeline/03b_tetes.py), [04_roads.py](pipeline/04_roads.py)

Les cartes placent souvent l'entrée d'un tunnel quelques mètres trop tôt. Le script la recule jusqu'au point où le LiDAR montre que la route est vraiment couverte. Il construit ensuite les parois et le plafond autour de la chaussée, puis perce le terrain.

À l'intérieur, l'altitude est calculée entre les deux entrées, car le laser ne voit pas sous terre.

[tunnels.py](pipeline/tunnels.py) règle l'intérieur des galeries :

- **Largeur :** au moins 5,20 m de chaussée pour une voie et 7,20 m pour deux, et jamais moins que la route à l'entrée. Une galerie n'est plus étroite que si une autre passe juste à côté, à un autre niveau. Elle garde alors 3,50 m.
- **Embranchements :** deux galeries qui se touchent au même niveau (moins de 50 cm d'écart) partagent le même plafond. Au-delà, une cloison continue de 30 cm les sépare. La pointe du mur est arrondie et porte un panneau bleu qui indique le ou les côtés permis.
- **Trottoirs :** 90 cm de chaque côté, avec une bordure, partout où la place existe.
- **Murs et plafond :** le plafond est à 4,90 m. Il ne descend, en pente douce, que sous une rue qui passe au-dessus, et il est plus haut là où deux galeries se rejoignent en pente. Les murs suivent une courbe lissée et portent des panneaux clairs, un soubassement sombre et un liseré rouge.
- **Tunnel Louis II :** ouvert sur la mer sur environ 200 m, avec un muret et des poteaux ([merlouis.py](pipeline/merlouis.py)). Le terrain et le bas des façades sont retirés devant l'ouverture.
- **Entrées :** une façade enduite avec une arche bordée de pierre par galerie, un pilier entre deux arches, une balustrade et de la verdure ([portails.py](pipeline/portails.py)). Le modèle est l'entrée du tunnel du Rocher, avenue Albert II. Sous un immeuble ou une rue, seule l'arche est posée.
- **Double sens :** des balises rigides séparent les deux sens et arrêtent la voiture. Elles manquent là où deux tunnels jumeaux se rejoignent et ne laisseraient pas la largeur d'une voiture.

### 5. Élever les bâtiments

Scripts : [06_buildings.py](pipeline/06_buildings.py), [06c_openings.py](pipeline/06c_openings.py)

1. Le contour au sol vient de l'IGN pour environ 8 000 bâtiments, d'OpenStreetMap pour les 1 000 autres.
2. Le toit est découpé en plans ajustés aux mesures du LiDAR, ce qui redonne les pentes et les terrasses.
3. Les fenêtres, balcons, volets et couleurs sont générés selon le type d'immeuble.
4. Quand une rue passe sous un immeuble, une ouverture est découpée dans le mur.

### 6. Poser le terrain, les arbres et les bateaux

Scripts : [07_terrain.py](pipeline/07_terrain.py), [08_details.py](pipeline/08_details.py), [08c_arbres.py](pipeline/08c_arbres.py), [08b_sol.py](pipeline/08b_sol.py)

- **Terrain :** il est découpé en dalles de 200 m, plus détaillées là où le relief est complexe.
- **Arbres et bateaux :** ils sont repérés un par un dans le LiDAR, avec leur position et leur hauteur. Dans le jeu, seuls les bateaux de moins de 10 m sont affichés.
- **Arbres gênants :** un arbre qui traverse un mur, un immeuble, un trottoir ou une route est réduit, décalé, remplacé par un arbre à tronc nu ou retiré.
- **Sol :** la photo aérienne sert à classer chaque mètre carré en végétation, revêtement, sable ou terre. La photo elle-même n'est pas affichée.

**Abords des trottoirs** ([abords.py](pipeline/abords.py)) : jusqu'à 18 m du trottoir, les bosses du relevé sont remplacées.

- **Sol pavé :** une place plate prolonge le trottoir. Le terrain plus haut est tenu par un mur, avec un grillage au-dessus de 1,20 m.
- **Végétation ou pente forte :** un jardin, avec une bordure basse, une haie, des arbustes et des fleurs.

**Place du Casino** ([place.py](pipeline/place.py), [casino.js](app/casino.js), [hotels.js](app/hotels.js)) : c'est le seul endroit réel modélisé à la main, d'après des photos. Le Casino, l'Hôtel de Paris et le Café de Paris sont construits en code avec les outils communs de [atelier.js](app/atelier.js) (murs percés, moulures, colonnes, balustres, repères emboîtés). `place.MODELES` donne, pour chaque bâtiment BD TOPO, la bande de façade que `06_buildings.py` laisse au modèle ; le reste de l'emprise garde le bâti générique. Le dallage (`place.PAVE` = l'esplanade `ZONE` + `PLUS`, devant l'aile gauche du Café et tout le long de l'Hôtel) est posé par `place.amenager` : il prend la hauteur de la chaussée qu'il touche, reçoit une bordure de 14 cm et des potelets tous les 2,3 m des deux côtés de la rue. Pour le régler sans refaire la voirie : `DUMP_PL=fichier python 04_roads.py`. Après une retouche de ces bandes : 06, 06c, 08, `15_alleger.mjs buildings balconies`, 19, puis 20.

- **Sol :** une esplanade plate en dalles claires, bordée de potelets d'acier. La voie d'accès réservée qui la traverse dans OpenStreetMap est retirée.
- **Casino :** le corps d'entrée (46 × 11 m) est construit en code. Il comprend deux tours à dôme, l'horloge, la marquise, les baies en arc et les toits de tuiles émaillées. Le reste du bâtiment vient de la chaîne habituelle.
- **Décor :** le bassin noir et sa sphère miroir, qui reflète vraiment les alentours, les palmiers, les candélabres et la terrasse du café. La voiture et le piéton s'y arrêtent.

**Station-service** ([station.js](app/station.js)) : elle comble l'esplanade vide de l'avenue Princesse Alice (x ≈ −5, z ≈ −140). Elle n'existe pas dans la réalité ; l'enseigne « Littora » et les prix sont inventés. `place.station()` découpe la dalle entre les immeubles et le trottoir déjà construit, puis écrit `station.json` ; `07_terrain.py` l'appelle et abaisse le terrain dessous. L'auvent, les pompes, la boutique, les bornes et le totem sont construits en code au chargement. Pour déplacer un élément, modifier `station.js` suffit. Pour changer le contour (`place.STATION`) : 07, `10_gabarit.py --perce`, `15_alleger.mjs terrain`, 19, puis 20.

**Quatre autres stations-service** ([stations.js](app/stations.js)) : place des Moulins (x ≈ 252, z ≈ −840), rue Grimaldi (x ≈ −366, z ≈ 193), boulevard Charles III, côté sortie (x ≈ −1018, z ≈ 1088), avenue du 3 Septembre à Cap-d'Ail (x ≈ −1885, z ≈ 1851). Inventées elles aussi, même enseigne ; elles reprennent les pièces de `station.js`. Les dalles sont les entrées `essence0` à `essence3` de `place.LAVAGES` ; les déplacer demande 07, 08, 08c, `10_gabarit.py --perce`, 15, 19, puis 20. Tout le reste (îlot, auvent, boutique, bornes, murs, entrées et sorties) se modifie dans `SITES` (`stations.js`) sans recalcul. Rue Grimaldi, l'ancien passage vers la rue du bas est fermé par la boutique et un jardin.

**Stations de lavage** ([lavage.js](app/lavage.js)) : deux, même enseigne inventée. Avenue Prince Rainier III (x ≈ −1005, z ≈ 225) : deux baies haute pression et un portique à brosses ; pointe de la place du Canton (x ≈ −595, z ≈ 703) : deux baies haute pression. Elles n'existent pas dans la réalité. `place.LAVAGES` donne pour chacune la zone, la plage d'altitude et l'ouverture dans la barrière ; `place.lavages(g)`, appelée par `07_terrain.py`, aplanit le sol au niveau du trottoir et écrit `lavage0.json` et `lavage1.json` (contour, triangles, altitudes). `place.degage()` retire arbres et massifs (`abords.py`, `08_details.py`), `place.acces()` ouvre la barrière rouge et blanche (`05_signs.py`). Déplacer une dalle demande un recalcul complet puis `20_publier.py`, avec `07_terrain.py` après `05_signs.py` ; l'aménagement (`SITES` dans `lavage.js`) se modifie sans recalcul. L'animation est dans [laveur.js](app/laveur.js) : quand la voiture s'arrête dans la baie, le cycle démarre (`CYCLE` : mousse, brossage, rinçage, séchage au portique ; mousse, rinçage, eau osmosée en haute pression). La mousse et les gouttes sont une seconde peau posée sur la carrosserie (`HABIT` : noms des matières couvertes), les brosses suivent le profil de la voiture, le bruit vient de `lavage` dans [son.js](app/son.js).

**Postes de douane** ([douane.js](app/douane.js)) : quatre. Boulevard du Général Leclerc (x ≈ −58, z ≈ −375) ; boulevard du Jardin Exotique, au pied de la montagne (x ≈ −955, z ≈ 742) ; boulevard Charles III, avant les tunnels, le plus grand (x ≈ −965, z ≈ 1045) ; boulevard d'Italie (x ≈ 914, z ≈ −1560). Ils n'existent pas dans la réalité : on passe de France à Monaco sans contrôle. Les dalles sont les entrées `douane` à `douane4` de `place.LAVAGES` ; les déplacer demande `07_terrain.py`, `10_gabarit.py --perce`, `15_alleger.mjs terrain`, `19_zones.py` puis `20_publier.py`. Tout le reste se modifie dans `SITES` (`douane.js`) sans recalcul, dans un repère local (u vers la droite vu de la rue, d vers la rue). `POLICIERS` place les policiers, `FOURGON` le véhicule garé. Les policiers (`modeles/policier.glb`) et le fourgon (`construit()` de [police.js](app/police.js), une copie distincte de celui qui poursuit) ne sont chargés qu'à moins de 260 m ; leur tête suit le joueur à moins de 26 m. Au Jardin Exotique, `SITES` porte aussi `renforts` (policiers en plus), `fourgons`, `controle` (voitures arrêtées), `saisies` (fourrière, 19 voitures dessinées par `traffic.gares`, moins détaillées via `loin`), `grilles` (grillages, collision par `clore()` de [world.js](app/world.js)) et `pied` (bas de la roche, fermé au piéton). Panneaux `france` et `fin` (Monaco barré) côte à côte, face aux voitures qui sortent.

Boulevard Charles III, `SITES` porte en plus `guerites` (deux), `portique` (toit au-dessus des deux voies), `barrieres`, `bateaux`, `pancartes` (panneaux placés en coordonnées de la carte) et `dessin: 'grande'` (marquage au sol, `grandSol`). La voie 1 est occupée par deux voitures contrôlées, la voie 2 reste libre pour le joueur. La fourrière compte 22 voitures. Autour, quatre immeubles **inventés** comblent le terrain : contour, hauteur et couleur dans `place.NEUFS`, massifs et arbres dans `place.JARDINS`. Pour les changer sans tout recalculer : `06_buildings.py neufs`, `07_terrain.py`, `10_gabarit.py --perce`, `08_details.py`, `08c_arbres.py`, `14_carte.py`, `15_alleger.mjs`, `19_zones.py`, `20_publier.py`.

Boulevard d'Italie, le trottoir longe un vallon de 9 m : le poste est sur une terrasse bâtie, `socle` dessine son mur de pierre et `place.nettoie()` retire le massif qui s'y trouvait.

**Panneaux « Principauté de Monaco »** ([frontiere.js](app/frontiere.js)) : un à chaque route qui entre dans Monaco, face aux voitures qui viennent de France. Les entrées sont les croisements entre `graph.json` et la limite des communes françaises (IGN BD TOPO, `commune.json`) ; les places de `ENTREES` ont été choisies hors chaussée, loin des murs, et visibles de 10 à 45 m avant.

**Montagne prolongée** : boulevard du Jardin Exotique, l'IGN indique un immeuble qui n'apparaît ni dans le relevé LiDAR ni dans le jeu, d'où une esplanade vide. À la demande du projet, la falaise y continue jusqu'au boulevard : `place.MONT` (contour), `place.montagne()` (relief, appelée par `07_terrain.py`), `place.mont()` (sol naturel dans `08b_sol.py`) et `place.arbres_mont()` (végétation, `08_details.py`). Ce relief est inventé.

### 7. Ajouter les marquages et les panneaux

Script : [05_signs.py](pipeline/05_signs.py)

Les stops, feux et passages piétons relevés dans OpenStreetMap sont repris. D'autres panneaux sont déduits du sens ou de la limitation de la rue. Un panneau qui tombe sur la chaussée est décalé vers le bord, ou retiré.

- **Ronds-points :** flèche bleue sur l'îlot face à chaque entrée, panneau de rue à chaque sortie.
- **Rétrécissements :** panneau de danger en amont et, si une voie disparaît, flèches de rabattement au sol et chevrons rouges. Des barrières rouges et blanches longent le biais quand le trottoir est assez large.
- **Barrières levantes :** celles d'OpenStreetMap, plus celles déduites à l'entrée des quais. Elles s'ouvrent à l'approche d'une voiture.

Ce script produit aussi le graphe des rues. Il sert au trafic, au GPS et à la police.

Pour finir, [20_publier.py](pipeline/20_publier.py) copie la carte dans un dossier daté (`app/ville/`). Le jeu lit toujours une seule version, même si la carte est recalculée pendant une partie.

### 8. Contrôler automatiquement

| Script | Ce qu'il vérifie |
|---|---|
| [10_gabarit.py](pipeline/10_gabarit.py) | aucun mur, balcon ou panneau dans le passage d'un véhicule |
| [10b_pietons.py](pipeline/10b_pietons.py) | aucun escalier ni trottoir qui déborde sur la route |
| [11_roulement.py](pipeline/11_roulement.py) | pas de secousse, et des tunnels sans trou |
| [12_tunnels.py](pipeline/12_tunnels.py) | aucun objet étranger dans les tunnels |

Ces contrôles ont été ajoutés après tes retours sur les bâtiments qui coupaient la route, les bosses et les escaliers. [degage.py](pipeline/degage.py) découpe ce qui entre dans le passage des véhicules.

### 9. Alléger pour le jeu

Scripts : [14_carte.py](pipeline/14_carte.py), [15_alleger.mjs](pipeline/15_alleger.mjs)

- Les triangles inutiles sont supprimés, et chaque zone reçoit des versions simplifiées pour l'affichage de loin.
- Le plan 2D de la mini-carte et du menu Pause est généré à partir des mêmes données.
- Une grille indique ce que les immeubles et les collines cachent.

## Dans le jeu

| Fichier | Rôle |
|---|---|
| [world.js](app/world.js) | charge la ville et ses matières |
| [textures.js](app/textures.js) | dessine les textures par calcul : bitume, façades, toits |
| [lumiere.js](app/lumiere.js) | lumière indirecte précalculée : rues étroites plus sombres, couleur renvoyée par les façades |
| [toits.js](app/toits.js) | génération procédurale : cheminées, climatiseurs, antennes, piscines et panneaux solaires des toits |
| [herbe.js](app/herbe.js) | génération procédurale : herbe et fleurs des pelouses autour du joueur |
| [quantifie.js](app/quantifie.js) | maillages compacts (mesh quantization) : positions, textures, normales et couleurs sur 8 ou 16 bits |
| [reserve.js](app/reserve.js) | réserve d'objets (object pooling) : points des trajectoires, voies et obstacles réutilisés |
| [moulures.js](app/moulures.js) | trim sheet : corniches, génoises, soubassements, bordures et murets dans une seule feuille |
| [visible.js](app/visible.js) | évite de dessiner ce que les immeubles et le relief cachent, ou que le brouillard efface |
| [champ.js](app/champ.js) | n'envoie que ce qui est dans le champ de la caméra, puis demande à la carte graphique ce qui reste caché |
| [lots.js](app/lots.js) | regroupe les pièces mobiles d'une voiture (roues, jantes, étriers) en un seul ordre de dessin par matière |
| [rendu.js](app/rendu.js) | ombres, brume, reflets et eau |
| [zones.js](app/zones.js) | charge les morceaux de ville proches, libère ceux qui s'éloignent |
| [brume.js](app/brume.js) | brouillard et distance de vue |
| [qualite.js](app/qualite.js) | réglage de qualité : Low, Mid, High, Excellent |
| [carte.js](app/carte.js) | mini-carte, GPS et grande carte |
| [traffic.js](app/traffic.js) | place et affiche les voitures du trafic |
| [ia.js](app/ia.js) | conducteur des voitures du trafic : itinéraire, trajectoire, priorités |

## Ce qui est réel, ce qui ne l'est pas

| Fiable | Estimé ou inventé |
|---|---|
| Relief et hauteur des bâtiments | Fenêtres, balcons et couleurs des façades |
| Contour des bâtiments | Largeur des routes, doublée à ta demande |
| Tracé et sens des rues | Altitude à l'intérieur des tunnels |
| Position des arbres et des bateaux, à la date du vol | Emplacement d'une partie des lampadaires, des panneaux et des barrières de quai |
| | Largeur et revêtement des trottoirs, plantes des ronds-points, grillages |

- **Mareterra :** le quartier était en chantier lors du vol. Ses volumes viennent d'OpenStreetMap et son sol est reconstitué.
- **Parkings et voies privées :** ils sont absents volontairement.

## Défauts connus

- L'avenue Delphine et une voie sans nom ne sont pas parcourues jusqu'au bout par le pilote de test.
- Il reste une borne en bord de voie.
- Au-dessus du vide, quelques bords de route n'ont pas de parapet visible : la voiture est arrêtée par un mur invisible.
- Une marche de 60 à 90 cm subsiste au bord de quelques routes.
- Quelques plafonds de tunnel sont bas, et cinq entrées laissent voir le tube.

## Refaire la map

Les commandes sont dans le [README](README.md#reconstruire-les-données). Il faut environ 4 Go libres, car les données d'origine seront téléchargées à nouveau : elles ne sont pas gardées dans le projet.

## Licences

Données IGN sous licence ouverte Etalab 2.0. Données OpenStreetMap sous licence ODbL, avec mention obligatoire des contributeurs.
