# Prochaine session — façades photographiques de Monaco

## Consigne à reprendre

Dans le mode libre « Jouer à Monaco », appliquer les photographies réelles de chaque immeuble sur nos modèles Three.js, du seuil à la corniche. Couvrir le plus de bâtiments possible, en commençant par les façades visibles à pied et en voiture. Chaque étage et chaque travée doivent conserver leurs propres détails. Préserver les volumes, les collisions, les routes et les missions. Le prototype Google 3D de `riviera-photo.html` reste séparé.

Lire [REPRISE](REPRISE.md) et [DONNEES](DONNEES.md). **Utiliser des sous-agents économiques en parallèle** pour rechercher, vérifier puis intégrer les vues. Commencer par le premier lot et poursuivre par quartier tant que des sources exploitables existent. Livrer les textures en jeu et mettre à jour le suivi à chaque lot.

## Point de départ et suivi

Les trois [photos déjà créditées](../facades.html) sont des extraits. Les variantes actuelles se répètent. Aucun des trois bâtiments ne compte encore comme façade complète.

| Priorité | Bâtiment et vue | Existant | À rechercher en premier |
| --- | --- | --- | --- |
| 1 | Fairmont, épingle | Balcons des étages | Entrée, vitrines, enseigne, ailes en angle et étages entiers |
| 1 | Hôtel de Paris, place du Casino | Fenêtres et balcons | Arcades, commerces, entrée, pavillons et retours |
| 1 | Casino, face à la place | Horloge, statues et fenêtres | Portes, marquise, soubassement et composition entière des tours |
| 2 | Place du Casino et blocs A à F | Emprises à identifier sur place | Café de Paris, vitrines et devantures voisines, angle par angle |
| 3 | Mirabeau, Portier, sortie du tunnel, port Hercule | Inventaire à faire | Façades visibles sur le parcours, commerces et hôtels |
| 4 | Yacht Club, Palais et autres quartiers | [Emprises complémentaires](IMMEUBLES.md) | Faces publiques visibles depuis les voies jouables |

Ajouter une ligne par bâtiment et par face avec repère local ou identifiant OSM, orientation, étages couverts, état du rez-de-chaussée, sources, fichier et contrôle en jeu. Compter séparément bâtiments, faces complètes et faces partielles. Les 56 polygones complémentaires représentent 27 relations, plusieurs ailes peuvent appartenir au même immeuble.

## Répartition entre agents

1. Confier un des trois monuments à chaque sous-agent disponible. Pour les lots suivants, répartir les rues sans chevauchement. Le coordinateur tient la liste commune et déduplique les recherches.
2. Chaque agent examine d’abord les originaux haute résolution des crédits, puis Wikimedia Commons, les fonds ouverts et les clichés autorisés du joueur. Rapporter uniquement les vues utiles, avec URL de la fiche, auteur, licence et version, date, orientation, définition, zones masquées et étages lisibles. Vérifier le bâtiment par les voisins et les ouvertures. Chercher des vues complémentaires du même état architectural.
3. Vérifier que les droits permettent adaptation et redistribution dans le jeu. Ne pas extraire de textures de Google Maps, Street View ou des tuiles Cesium. Si une zone manque, préciser le point de prise de vue à obtenir, conserver le matériau local sur cette zone et passer au bâtiment suivant. Ne jamais inventer une devanture ou copier un étage voisin.
4. Après sélection, chaque agent prépare ses fichiers dans `assets/facades/` et modifie uniquement le module qui lui est attribué. Le coordinateur s’occupe des fichiers partagés, des crédits, de la compilation et du contrôle en jeu. Éviter les téléchargements en double et les appels ion pour cette tâche.

## Intégration et validation

- Redresser la perspective séparément pour chaque plan de mur. Raccorder les vues sur des éléments fixes, harmoniser l’exposition, écarter les passants et voitures avec une seconde vue. Traiter le rez-de-chaussée à une résolution adaptée à la marche.
- Associer chaque pan à une région unique de la photo redressée. Une vue continue sur plusieurs étages convient. Supprimer les cycles de fenêtres et de balcons photographiés. Garder la profondeur des garde-corps, corniches et colonnes sans doubler leurs silhouettes.
- Partir de [facadePhoto](../src/facades-photo.js), [Fairmont](../src/fairmont.js), [Hôtel de Paris](../src/hotel-paris.js) et [Casino](../src/riviera.js). Pour les immeubles courants, relier chaque face à son emprise dans [Monaco](../src/monaco.js) avant la génération des détails. Éviter de texturer les coupes intérieures. Regrouper les surfaces et privilégier le détail proche.
- Vérifier le chargement dans [main.js](../src/main.js) et [portable.mjs](../portable.mjs). Inscrire chaque source, licence et adaptation dans [facades.html](../facades.html). Conserver les attributions OSM. Ne jamais effacer `dist`.
- Exécuter `npm ci` si nécessaire, puis `npm test`, `npm run build` et `npm run dev`. Vérifier dans Chrome à pied puis au volant, de face et en oblique. Comparer les étages à l’original, contrôler les angles, les seuils, les scintillements et les changements de distance. Refaire l’épingle et le tunnel.
- Comparer avant et après sur le même trajet et à résolution identique, avec une cible de 60 images/s. Relever poids de la version portable, performances et erreurs WebGL. Joindre des captures et signaler les zones manquantes avant de compter une face comme complète.
