# Riviera — consignes de travail

Répondre en français. Reprendre le jeu existant. Lire INDEX.md et docs/REPRISE.md pour comprendre l’état du projet. La demande actuelle de l’utilisateur guide le travail.

## Priorités du joueur

1. Maintenir une version jouable et stable.
2. Préserver la qualité de conduite, notamment dans l’épingle et le tunnel.
3. Renforcer la ressemblance avec Monaco.
4. Améliorer le rendu en gardant la cible de 60 images par seconde sur un portable récent sous Chrome.

Conserver Three.js, les modules JavaScript, la physique arcade et la génération procédurale. Préserver les créations originales et l’attribution des données OSM. Les trois personnages sont Axel, Alexander et Akira.

## Points de vigilance

- Les coordonnées OSM du mode libre et celles des missions sont différentes. Identifier le mode concerné avant de toucher aux lieux, à la caméra, aux collisions ou aux parcours.
- Le HTML racine est un modèle, src/main.js est le point d’entrée. Éditer les sources. portable.mjs génère dist/index.html et importe indirectement dist/monaco.json. Ne pas supprimer le dossier dist pour nettoyer le projet.
- Installer avec npm ci. Après des changements de code, exécuter npm test puis npm run build et vérifier les modes concernés avec npm run dev. Signaler les limites des vérifications. Le succès des tests Node ne valide ni les shaders ni le débit d’images.
- Les six images du dossier references guident la modélisation. Conserver leur séparation avec le dossier de distribution dist.
