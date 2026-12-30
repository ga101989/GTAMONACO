# Monaco 3D

Maquette de Monaco et de ses abords (4,4 × 4,8 km) à l'échelle 1, en Lambert-93 et altitudes NGF-IGN69.

## Lancer

```bash
node serve.mjs
```

Puis ouvrir http://localhost:5178. Aucune installation : tout est servi depuis `app/`.

## Reconstruire les données

Il faut Python 3.9 et environ 4 Go libres. Les sources sont téléchargées dans `raw/`.

```bash
python3 -m venv venv && venv/bin/pip install -r pipeline/requirements.txt
```

```bash
cd pipeline && PY=../venv/bin/python; $PY 01_download.py && $PY 02_rasters.py && $PY 06a_ortho.py && PY=$PY sh build_all.sh
```

| Étape | Rôle |
|---|---|
| `01_download` | LiDAR HD, BD TOPO, photo aérienne (IGN) et OpenStreetMap |
| `02_rasters` | relief, surface, trait de côte |
| `03_network` | réseau routier, sens, largeurs, altitudes, tunnels |
| `03b_tetes` | recule chaque entrée de tunnel jusqu'au point où le LiDAR montre que la route est couverte |
| `surface` | surface de roulement commune à toutes les voies (évite les marches aux carrefours) |
| `trottoirs` | trottoirs, bordures, caniveaux et îlots, d'un seul tenant par niveau (appelé par `04_roads`) |
| `separations`, `grillage` | mur, terrasse et grillage entre deux rues à des hauteurs différentes (appelés par `04_roads`) |
| `04_roads`, `05_signs` | chaussées, tunnels, murs de soutènement, marquages, panneaux, barrières levantes, graphe de circulation |
| `06*` | bâtiments (toits ajustés au LiDAR), ouvertures au passage des voies |
| `07_terrain`, `08*` | terrain, arbres, bateaux, matières du sol |
| `degage` | découpe tout ce qui entre dans le gabarit d'un véhicule |
| `13_voitures` | voitures du trafic : faces invisibles retirées, cinq niveaux de détail (à part, à partir des GLB) |
| `14_carte` | plan 2D du radar et du menu Pause, grille d'occultation |
| `22_lumiere` | lumière précalculée : ciel visible et couleur renvoyée, en chaque point de la ville (après `14_carte`) |
| `23_toits` | équipements des toits, relevés au laser et sur la photo aérienne |
| `25_herbe` | où pousse l'herbe, et à quelle hauteur |
| `19_zones.py` | emprise de chaque morceau, lue par `app/zones.js` ; à relancer après `15_alleger.mjs` |
| `15_alleger.mjs` | maillages allégés et niveaux de détail (`*_l.bin`), les seuls que l'application charge ; à relancer après toute modification des données |
| `18_personnage` | personnage principal : corps MakeHuman, squelette et animations Mixamo (à part, données incluses dans `personnage/donnees`) |
| `09_check` … `12_tunnels` | contrôles automatiques (`rayons` : lancer de rayons) |

`10_gabarit` balaie le volume d'un véhicule sur chaque voie contre la géométrie réellement affichée. C'est lui qui signale un mur, un balcon, du terrain ou un panneau dans la chaussée. `08c_arbres --controle` compte les arbres qui traversent quelque chose. `10b_pietons` vérifie qu'aucune marche ni aucun dallage ne dépasse sur une chaussée. `11_roulement` mesure les secousses et l'étanchéité des tunnels, `12_tunnels` cherche tout objet étranger dans les tubes et les entrées qui dépassent du talus.

Pour essayer la conduite sur toutes les voies avec la vraie physique, dans la console du navigateur :

```js
(await import('/essai.js')).default()
```

Six voitures au choix dans le garage de l'accueil (`GARAGE` et `NOMS` dans `app/main.js` ; une voiture ajoutée là reçoit son plateau toute seule). La Mercedes Classe E est dans `app/mercedes.js` : aiguilles, afficheur central et GPS (`ecran` dans `app/carte.js`) animés, plaque dessinée par `app/plaque.js` (`NUMERO`). Les radars automatiques (`app/radars.js`) contrôlent les deux sens de circulation : six viennent d'OpenStreetMap, les autres sont placés pour le jeu (liste `JEU`). `reglage` y fixe la tolérance et la durée du ralenti, et `app/essai_radars.js` les teste tous. Les vitesses du joueur se règlent dans `drive()` (`app/main.js`), celle du trafic avec `allure.k` (`app/traffic.js`), celle de la police dans `reglage` (`app/police.js`) ; `app/essai_vitesse.js` les mesure. `accident()`, dans le même fichier, lance le ralenti des gros chocs. La poursuite est dans `app/police.js` : `reglage` y fixe la taille de la zone, le temps pour semer ou se faire arrêter, et la vitesse du fourgon ; `app/essai_police.js` la mesure. Le fourgon se refait avec `python 17_police.py <fichier.glb>`. Les rétroviseurs des six voitures sont dans `app/retros.js` (`reglage` pour les couper ou changer leur cadence). Le modèle allégé de la Mercedes se refait avec `python pipeline/16_mercedes.py mercedes_e_class_w212.glb`.

La BMW est dans `app/voiture.js` (modèle `app/modeles/bmw_x1.glb`), son combiné et son GPS dans `app/bord_bmw.js` : mise à l'échelle réelle, roues séparées, clignotants, feux de croisement.

L'Abarth 500, la Cupra Born, la Volkswagen Polo Plus et la Porsche 911 GT3 Touring sont dans `app/autos.js` : une fiche par voiture (cotes, couleurs, places des plaques, rétroviseurs, feux) et un tableau de bord vivant chacune. Leurs modèles se refont avec `python pipeline/21_autos.py abarth <fichier.glb>` et `python pipeline/21_autos.py born <fichier.glb>` (de même `polo` et `porsche`). Le bruit de chaque motorisation (V8, quatre cylindres turbo, six cylindres à plat, diesel, électrique) se règle dans `MOTEURS` (`app/son.js`) et `app/moteur.worklet.js`.

| Touche | Action |
|---|---|
| Flèches ou ZQSD | accélérer, freiner, tourner |
| Espace | frein à main : l'arrière décroche (drift). Le garder avec les gaz pour tenir la glisse ; tourner serre la courbe, lâcher la direction l'élargit, contre-braquer une seconde change de côté. Réglages : `DRIFT` dans `app/main.js` |
| A, E | clignotant gauche, droit (retour automatique) |
| X | feux de détresse |
| L | feux de croisement (automatiques la nuit et en tunnel) |
| M | son du moteur |
| C | carte et itinéraire GPS |
| V | changer de caméra : proche, éloignée, capot, conducteur |
| N | morceau suivant |
| B | allumer, couper la radio |
| Échap, P | menu Pause : carte, réglages, graphismes, radio, commandes, sources |
| R | revenir sur la route, voiture réparée |

À pied :

| Touche | Action |
|---|---|
| Flèches ou ZQSD | marcher |
| Maj | courir |
| Espace | sauter |
| Glisser | tourner la caméra |
| V | caméra proche, éloignée, ou à travers ses yeux |
| T | descendre de la voiture, y remonter |

Dans **Garage → Personnage**, choisir Akira ou Axel depuis l’accueil ou le menu pause. Faire glisser le modèle pour le tourner et cliquer sur **Voir le visage** pour le cadrer de près. Le choix s’applique dès le chargement du modèle et reste enregistré dans le navigateur. Akira est sélectionné à la première visite. En voiture, **T** permet de descendre. Pour un essai, `?perso=axel` ou `?perso=akira` dans l’adresse prime sur le choix enregistré au démarrage.

Le garage crée une carte par entrée de `PERSONNAGES`, avec le portrait `app/modeles/portraits/<identifiant>.webp`. La liste `PERSONNAGES` dans `app/personnage.js` associe à chaque identifiant un nom, un fichier et la hauteur des yeux utilisée par les caméras. Les deux personnages partagent le squelette Mixamo de 65 os et les animations `repos`, `marche`, `course` et `saut`. Les distances des cycles de marche et de course sont inscrites dans chaque GLB. Les vitesses et la hauteur du saut se règlent dans `V` et les distances de caméra dans `VUES_M`.

Depuis `pipeline/`, avec NumPy, SciPy, Pillow et Numba, `python 18_personnage.py` produit `app/modeles/personnage.glb` et `python 18_personnage.py --perso axel` produit `app/modeles/axel.glb`. Les corps exportés et les animations sont inclus dans `personnage/donnees/`. La course vient de Mixamo. Le repos, la marche et le saut utilisent les animations de secours. Pour remplacer la marche ou le repos, télécharger Walking ou Idle sur Mixamo (FBX, Without Skin, 30 fps), puis lancer par exemple `python 18_personnage.py ~/Downloads/Walking.fbx` avec Blender et régénérer les deux GLB.

Les réglages morphologiques sont dans `personnage/profils.py`. Le script commun `personnage/4_habille.py` calcule le teint, la coiffure, la tenue et les accessoires sans texture photographique personnelle. Pour Axel, `personnage/cheveux.py` place les cheveux et les sourcils, et `personnage/visage.py` contient les retouches de forme (oreilles, bouche, crâne) et les grains de beauté. Axel mesure 1,79 m pieds nus. Son T-shirt et son pantalon proviennent de `male_casualsuit06`, ses baskets de `shoes05` et ses yeux de `blue_eye.png`, issus du [pack système MakeHuman sous licence CC0](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html).

Pour refaire la morphologie d’Axel uniquement, activer MPFB dans Blender, installer le pack système et définir `MAKEHUMAN` sur le dossier contenant `data/`. Depuis `pipeline/`, exécuter les commandes suivantes avec le chemin local de Blender. Les deux premières créent `base_axel.blend` et `personnage/donnees/corps_axel.npz` séparément des fichiers d’Akira.

```sh
blender -b --python-exit-code 1 -P personnage/1_corps.py -- --perso axel
blender -b "$MAKEHUMAN/base_axel.blend" --python-exit-code 1 -P personnage/2_export.py -- --perso axel
python 18_personnage.py --perso axel
```

Les moteurs sont des enregistrements découpés en boucles (`app/sons`), joués par `app/moteur.worklet.js` ; `app/son.js` calcule la boîte et le régime. Une synthèse prend le relais tant qu'un fichier n'est pas chargé. `python pipeline/26_moteurs.py dossier` refait ceux des autres voitures que la X1 ; la Polo utilise le moteur de Volkswagen Golf 7 et 8, et le sifflement de la Cupra Born reste calculé. Le diesel de la X1 vient d'un enregistrement fourni : `python pipeline/24_diesel.py enregistrement.wav` y suit le régime, en tire douze boucles à régime constant (ralenti, accélération, lâcher) et écrit `app/sons/x1.bin` et `x1.json`, que `moteur.worklet.js` fond entre elles selon le régime et l'accélérateur. Les carillons d'alerte sont des enregistrements (`app/sons` : `vw.mp3` pour la Polo et la Cupra Born, `bmw.mp3`, `porsche.mp3`) ; l'Abarth et la Mercedes ont un bip calculé.

Pannes (`app/pannes.js`) : les chocs s'accumulent, et rouler longtemps à fond ou accélérer avec le frein à main fait chauffer le moteur ou la transmission. Le même carillon sonne tant que le frein à main est tiré, et une fois quand on dépasse la limitation (`rappel`). Le voyant passe à l'orange, puis au rouge, avec le carillon de la marque. Une surchauffe s'éteint en roulant doucement ; un choc se répare avec R ou en repassant par le garage. Seuils dans `reglage`.

Postes de douane (`app/douane.js`), boulevard du Général Leclerc, boulevard du Jardin Exotique, boulevard Charles III (le grand, avec fourrière) et boulevard d'Italie : `SITES` fixe leur place, `POLICIERS` et `FOURGON` ce qui s'y trouve. Panneaux « Principauté de Monaco » aux entrées : `ENTREES` dans `app/frontiere.js`.

Le trafic utilise cinq modèles. À moins de 42 m, ils gardent leurs textures (`app/modeles/trafic_*.webp`), leur habitacle et des vitres transparentes ; plus loin, une version plus simple prend le relais (`app/modeles/trafic.bin`). Pour les refaire depuis les GLB d'origine :

```bash
cd pipeline && ../venv/bin/python 13_voitures.py ~/Downloads && node 13_voitures.mjs
```

La largeur des chaussées est multipliée par `ELARGIR` (fin de `pipeline/config.py`, 2 par défaut, 1 pour la largeur estimée). Une façade, une voie voisine ou un virage serré limite l'élargissement. Après un changement, relancer `build_all.sh`.

Accueil : le titre et les boutons sont dans `app/index.html` (`#load`), le survol du port dans `survolAccueil` (`app/main.js`). Les caméras de conduite sont réglées dans `VUES` (`app/main.js`).

Garage (`app/garage.js`) : le bouton de l'accueil lance un vol jusqu'à une porte posée sur une façade du quai des États-Unis (`PORTE`, visible seulement pendant cette séquence), le rideau se lève et l'on entre dans une salle 3D. Les passages de la caméra sont dans `ouvre` (`cles`), les cadrages Véhicule, Couleur, Plaque et Personnage dans `vue`. Peinture : vague dans `vernis` ; plaque : `retourne` et `frappe`. Échap passe le vol, puis revient à l'accueil.

Radio : les morceaux sont dans `app/musique`. Pour en ajouter un, y copier le fichier et le déclarer dans `app/musique/liste.json` (fichier, titre, artiste, `gain` facultatif). Le lecteur est dans `app/radio.js`, le compteur de vitesse dans `app/cadran.js`.

Chocs : `app/choc.js` calcule le rebond entre deux véhicules, `app/traffic.js` gère les voitures percutées et leur retour dans la circulation. Dans la console, `(await import('/essai.js')).chocs()` et `.files()` les contrôlent.

Trafic : `app/ia.js` est le conducteur. Il trace d'avance une ligne continue de rue en rue, l'arrondit, puis décide dix fois par seconde (distance, feux, priorités, dépassement). Il évite les rues déjà pleines. `allure.k` dans `app/traffic.js` règle la vitesse générale. Contrôles, dans la console : `(await import('/essai_trafic.js')).default({ T: 60 })` pour les sauts, apparitions et bouchons, `(await import('/essai_rencontres.js')).feux()` pour les feux.

Trottoirs : matériau par rue dans `pipeline/trottoirs.py` (`CLAIR` : dalles claires, `ROUGE` : bordures rouges et blanches). `(await import('/essai_trottoir.js')).default()` lance la voiture hors de la chaussée à 1 500 endroits et compte les chutes. Barrières levantes : `tickLevantes` dans `app/world.js`.

Fluidité : `app/visible.js` écarte ce que les immeubles et le relief cachent, les arbres choisissent leur détail un par un, les ombres du décor sont gardées en mémoire et la définition de l'image s'ajuste pour viser 60 images par seconde. Le compteur est dans Pause, Réglages. Dans la console, `(await import('/essai.js')).occlusion()` vérifie que rien de visible ne disparaît et `.itineraires()` contrôle le GPS. La carte est dans `app/carte.js`.

Tri de l'image (`app/champ.js`), dans cet ordre : 1. hors champ (frustum culling), chaque morceau est jugé sur sa boîte à chaque image, et les voitures visibles sont rangées en tête de leur lot ; 2. caché (occlusion culling), la carte graphique dit si la boîte d'un morceau donnerait un seul pixel. Un morceau n'est masqué qu'après deux « non », revient au premier « oui », et rien n'est masqué pendant un virage très serré. Les ombres ne sont pas concernées. Rétroviseurs, reflet de la mer, caméra de recul et sphère du Casino passent par `secondaire` (même fichier) : même tri hors champ, mais selon leur propre caméra, sans occlusion, et chaque lot de trafic s'arrête à son dernier véhicule visible. Ils ne recalculent jamais les ombres. Regroupement (draw call batching) : roues des voitures (`app/lots.js`), massifs d'arbres lointains (`arbresProches` dans `app/world.js`), lots de trafic vides ignorés. Pour comparer, dans la console : `(await import('/champ.js')).champ.on = false` coupe tout le tri, `.occlusion.on = false` seulement le point 2.

Brouillard et distance de vue (`app/brume.js`) : `REGLAGE.sol` est la distance, en mètres, où le décor se fond dans le ciel en voiture et à pied ; au-delà, rien n'est dessiné (`trier` dans `app/visible.js`). Plus petit = plus de brouillard et moins de calcul. En survol, la portée suit le recul de la caméra. 

Lumière précalculée (`pipeline/22_lumiere.py`, `app/lumiere.js`) : pour 1,3 million de mailles de 4 m et quatre hauteurs, 32 rayons mesurent la part de ciel visible dans quatre directions ; une seconde grille garde la couleur des façades et du sol voisins. Toutes les matières éclairées par le soleil de la ville, voitures et personnage compris, la lisent : l'ambiance baisse au fond des rues et le soleil y rebondit avec la couleur des murs. Rien n'est figé pour l'heure. `REGLAGE` règle les deux forces. Les arbres ne sont pas comptés dans le calcul.

Génération procédurale : la ville reste celle des relevés, seuls les détails absents des données sont générés, toujours pareils d'une partie à l'autre.
- Toits (`pipeline/23_toits.py`, `app/toits.js`) : le LiDAR donne la place, la taille et le cap de ce qui dépasse des toits (environ 41 000 objets), des règles choisissent le genre et dessinent les pièces. Les petits appareils que le laser ne voit pas (environ 7 700) sont tirés au sort sur les toits plats restés nus. Pour ajouter un genre : une règle de plus dans `REGLES`.
- Pelouses (`pipeline/25_herbe.py`, `app/herbe.js`) : touffes et fleurs semées à moins de 42 m de la caméra. Réglage « Pelouses » du menu Graphismes.
- Les deux scripts se lancent après 07_terrain, 08b_sol et 15_alleger, puis il faut publier avec 20_publier.

Maillages compacts (`app/quantifie.js`) : à l'installation d'un morceau de ville, les positions passent de 12 à 8 octets par sommet et les coordonnées de texture de 8 à 4, ou disparaissent si la matière ne s'en sert pas. La grille est commune à toute la ville (0,25 mm), donc sans fissure entre deux morceaux. La mémoire des sommets baisse d'un quart (134 → 99 Mo). Les fichiers de `app/data` ne changent pas. Dans un shader branché sur ces maillages, lire `transformed` et `uv`, jamais `position` ; en JavaScript, `geometry.attributes.position` contient des entiers.

Réserve d'objets (`app/reserve.js`) : les points des trajectoires du trafic, les voies trouvées sous une roue et les obstacles vus par chaque conducteur sont réutilisés au lieu d'être recréés. La mémoire jetable passe de 1,4 Mo à 0,45 Mo par image, et le navigateur la vide quatre fois moins souvent. Dans une fonction appelée à chaque image : `sol(x, z, y, o)` plutôt que `ground`, `surVoie` plutôt que `roadsAt`, `lg` plutôt que `Math.hypot`. Toute trajectoire remplacée doit être rendue par `ia.rend(P)`.

Trim sheet (`app/moulures.js`) : une feuille de 1024 × 1024 calculée au chargement, en sept bandes répétées tous les 4 m : corniche, génoise, bandeau d'étage, soubassement, acrotère, bordure, chaperon. Les façades choisissent leur bande dans le shader selon leur style et la hauteur (`buildings` dans `app/world.js`) ; bordures et dessus de murets lisent la même feuille (`bordure`). Pour ajouter un profil : une entrée dans `BANDES`, puis `bande('nom')` dans le shader.

Qualité graphique (`app/qualite.js`, menu Pause, onglet Graphismes) : quatre niveaux, Low, Mid, High (par défaut) et Excellent, qui règlent ensemble quinze éléments ; chacun peut aussi être changé seul. Le choix est gardé par le navigateur. Les valeurs de chaque niveau sont dans `ELEMENTS`. La résolution continue de s'ajuster pour tenir 60 images par seconde, entre la cible du niveau et un plancher.

L'étalonnage des couleurs est la dernière étape de l'image (`app/rendu.js`, `etal`) : contraste doux, ombres un peu bleutées, lumières chaudes. La teinte suit l'heure : plus dorée au soleil bas, plus bleue la nuit.

Calculs en arrière-plan (Web Workers) : les dessins des façades, revêtements, vagues et moulures (`app/dessins.js`) sont calculés pendant le téléchargement de la ville, et l'itinéraire GPS (`app/trajet.js`) pendant la conduite. Ces deux modules n'importent pas three.js : un Worker ne connaît pas l'import map. Sans Worker, les mêmes fonctions tournent dans la page. Le trafic et l'installation des morceaux de ville restent dans la page : mesurés, ils coûtent moins que ce qu'un Worker imposerait (une image de retard sur les chocs, et une copie des hauteurs du sol).

Bateaux : seuls ceux de moins de 10 m sont dessinés (`LONG_MAX` dans `app/world.js`).

Ville par zones (`app/zones.js`) : sol, routes, immeubles et balcons sont découpés en 2 264 morceaux de 200 à 400 m. Un morceau est lu 200 m avant de sortir du brouillard (`REGLAGE.avance`), et plus tôt encore là où la vitesse et le virage mènent la caméra (`horizon`, `portee`). `app/zones.worker.js` le lit et le met en forme hors du fil principal (calculs dans `app/compact.js`) ; la page l'installe en 3 ms par image au plus (`temps`). Une requête réunit jusqu'à 32 extraits du même fichier (Range multiple, que `serve.mjs` accepte ; sinon ils sont lus un par un), les plus proches d'abord, et elle est abandonnée si plus rien n'en a besoin. Ce qu'on quitte reste en réserve jusqu'à 108 Mo (`reserve`, 80 sur un appareil de 4 Go) : au-delà, le plus lointain part le premier, jamais à moins de 500 m du brouillard. Le plan, les hauteurs du sol, les arbres et les panneaux restent chargés en entier : la conduite et le trafic en ont besoin partout. `M.zones.etat` dans la console donne les octets présents, lus et rendus.

Le rendu (ombres douces, occlusion ambiante, brume, reflets, eau) est dans `app/rendu.js`, `app/world.js` et `app/textures.js`. La case « Effets de lumière » coupe les passes les plus coûteuses.

Le parking du Casino (`app/parking_casino.js`) est accessible depuis l’avenue de Monte-Carlo, côté Boulingrins, en face de la place du Casino. Sur la carte de pause, viser « Parking du Casino » (x = 125, z = −193). Entrer à droite sous le porche. Les barrières se lèvent automatiquement. Au niveau A, tourner à gauche pour descendre. Pour remonter depuis B, C ou D, prendre la rampe au fond. T permet de descendre de la voiture et d’y remonter. Les ascenseurs, la recharge et les caisses sont décoratifs.

La disposition intérieure est estimée. Les 411 places reprennent le chiffre de [Luxe Pack Monaco](https://www.luxepackmonaco.com/fr/venir-en-voiture), différent des [537 indiquées par ParkMe](https://www.parkme.com/fr/lot/196026/casino-monaco-monaco). L’[agence du niveau B](https://chambrepatronalebatiment.mc/wp-content/uploads/2025/02/CPDB_Agenda2025_BD_v2.pdf#page=26) sert de repère. Le modèle se superpose au terrain existant sous les jardins, hors graphe du trafic et du GPS. Les autres parkings et les voies privées sont omis.

## Ce qui est mesuré, ce qui est interprété

Le détail est dans l'application, bouton « Sources et précision ».

Sources : IGN (licence ouverte Etalab 2.0), contributeurs OpenStreetMap (ODbL).

Voiture : « [2020 BMW X1 xDrive 18d](https://sketchfab.com/3d-models/2020-bmw-x1-xdrive-18d-4ca3a2247af44e51919074565ed93486) » de Ddiaz Design, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), usage non commercial, modifiée (échelle, matières, roues séparées).

Voiture : « [Mercedes E Class W212](https://sketchfab.com/3d-models/mercedes-e-class-w212-119c5e10733142b197aa53b86f6aeb04) » de Peter_D, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), modifiée (matières, textures réduites, feux séparés, plaque, écrans).

Voiture : « [2014 Abarth 500 1.4 16v](https://sketchfab.com/3d-models/2014-abarth-500-14-16v-a7fe3d6fa0a44c83a62f21853256d166) » de Ddiaz Design, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), usage non commercial, modifiée (échelle, organes séparés, plaques, compteurs, GPS).

Voiture : « [2021 Volkswagen Polo Plus](https://sketchfab.com/3d-models/2021-volkswagen-polo-plus-7e0130019e1b4feea72f2daa2c0cfd78) » de [Ddiaz Design](https://sketchfab.com/ddiaz-design), sous licence [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) (usage non commercial).

Voiture : « [2022 Porsche 911 GT3 Touring (992)](https://sketchfab.com/3d-models/2022-porsche-911-gt3-touring-992-a76364a3d50c4d78912a28250cb57be5) » de [Ddiaz Design](https://sketchfab.com/ddiaz-design), sous licence [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) (usage non commercial).

Voiture : « [2022-2024 Cupra Born](https://sketchfab.com/3d-models/2022-2024-cupra-born-c41e05dde4244592898e62fae766e8a8) » de BloxBloger, [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), usage non commercial, modifiée (échelle, triangles réduits de 961 000 à 246 000, organes séparés, plaques, écrans).

Bruits de moteur, modifiés (découpés en boucles à régime constant), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) ; Wikimedia Commons n'a pas encore vérifié ces licences :

- Porsche : [Porsche 911 GT3 (991), échappement Armytrix](https://commons.wikimedia.org/wiki/File:Porsche_911_GT3_%28991%29_with_Armytrix_exhaust_-_engine_and_exhaust_sound_%28YouTube_aDPmym_3HB0%29.opus) de CARSMANIA
- Mercedes : [Mercedes E 500 (W212)](https://commons.wikimedia.org/wiki/File:Mercedes-Benz_E_500_%28W212%29_-_engine_and_exhaust_sound_%28YouTube_Wc_M6LxSbgo%29.opus) de MEC DESIGN
- Mercedes : [Mercedes E 63 AMG (W212), échappement Fi](https://commons.wikimedia.org/wiki/File:Mercedes-Benz_E_63_AMG_%28W212%29_with_Fi_Exhaust_system_-_engine_and_exhaust_sound_%28YouTube_pk3EPrMkGRQ%29.opus) de FiExhaust
- Abarth : [Abarth 500](https://commons.wikimedia.org/wiki/File:Abarth_500_-_engine_and_exhaust_sound_%28YouTube_pU-hrpp625w%29.opus) de Calvin MotorSport
- Polo : [Volkswagen Golf 8, échappement Armytrix](https://commons.wikimedia.org/wiki/File:Volkswagen_Golf_Mk8_with_Armytrix_exhaust_-_engine_and_exhaust_sound_%28YouTube_RX2MS23ui1A%29.opus) de ARMYTRIX OFFICIAL SECOND CHANNEL
- Polo : [Volkswagen Golf 7, échappement Armytrix](https://commons.wikimedia.org/wiki/File:Volkswagen_Golf_Mk7_with_Armytrix_exhaust_-_engine_and_exhaust_sound_%28YouTube_bmz77UUEUqc%29.opus) de ARMYTRIX OFFICIAL SECOND CHANNEL
- Cupra Born (roulement) : [Electric car start-up and drive away](https://freesound.org/s/324119/) de evsecrets, CC0

Trafic (modèles simplifiés, textures remplacées par des couleurs) :

- [2021 Tata Safari](https://sketchfab.com/3d-models/2021-tata-safari-3051714dba91468f9d3f4f15305c2541) de BHP3D, CC-BY-4.0
- [Mersedes-Benz S-class W221](https://sketchfab.com/3d-models/mersedes-benz-s-class-w221-6b1c0ad55406406a8cf8177dc0a4f2b9) de Black Snow, CC-BY-4.0
- [2023 Audi Q5 quattro S line Premium Plus 45 TFSI](https://sketchfab.com/3d-models/2023-audi-q5-quattro-s-line-premium-plus-45-tfsi-60fea790b21c48bcb379be2a6d2c1f81) de Ddiaz Design, CC-BY-NC-SA-4.0
- [2016 Volkswagen Polo](https://sketchfab.com/3d-models/2016-volkswagen-polo-bab77902c638427bb85e68b6762a481f) de BHP3D, CC-BY-4.0
- [2019 Skoda Karoq](https://sketchfab.com/3d-models/2019-skoda-karoq-7e359874ebe744158eddc37c9da8f487) de BHP3D, CC-BY-4.0

Les écrans GPS intégrés affichent la caméra de recul en vue conducteur dès que la voiture recule. La caméra reste active une seconde après la sortie de marche arrière, puis la carte revient automatiquement. Le GPS portable de l’Abarth conserve sa carte. Le rendu est partagé dans `app/recul.js`.

Conducteur (`app/conducteur.js`) : le personnage choisi est assis au volant, dans les six voitures et toutes les vues. Ses mains suivent la jante, mesurée sur chaque modèle, et se replacent l'une après l'autre dans les grands braquages. En vue Conducteur, sa tête n'est pas dessinée. Pendant un ralenti (radar, accident), les vitres s'éclaircissent pour qu'on le voie. Posture, gestes et lumière : `REGLAGE`.

Lumière intérieure : touche **I** ou bouton du compteur, dans toutes les voitures. Force et portée : `PLAFOND` dans `app/main.js`.

Radar de recul : en marche arrière, dans toutes les voitures et toutes les vues, des bips signalent un mur, un poteau, une barrière ou un véhicule à moins de 1,80 m derrière. Ils se resserrent à l'approche et deviennent continus sous 30 cm. La touche M les coupe avec le son du moteur. Portée : `PORTEE` dans `app/recul.js` ; son : `aideRecul` dans `app/son.js`.
