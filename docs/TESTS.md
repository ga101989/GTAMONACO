# Vérifications de reprise

Une installation propre avec npm ci, la suite npm test et la compilation npm run build ont réussi le 15 décembre 2026. La comparaison binaire du HTML reconstruit avec celui du dépôt a réussi. Le [journal de la suite](tests.log) contient le détail.

| Test | Périmètre |
| --- | --- |
| [check.mjs](../check.mjs) | Points d’arrivée, dégagement du circuit, marche, course, saut et collision |
| [trafic.mjs](../trafic.mjs) | Simulation du trafic sur la carte compacte |
| [scenarios.mjs](../scenarios.mjs) | Compétences, relais, soldes, changements de véhicule, police et scooter, avec repositionnements contrôlés |
| [lap.mjs](../lap.mjs) | Conduite simulée sur les 32 portes et reprise du trafic |
| [routes.mjs](../routes.mjs) | Livraison et mission collective en déplacements simulés |
| [exploration.mjs](../exploration.mjs) | Géométries, échantillonnage des yachts, 18 emprises du circuit, niveaux du port et voyage rapide |

## Vérifications complémentaires à effectuer dans Chrome

1. À la racine, lancer Explorer Monaco. Identifier le moteur réellement actif. Si le menu mentionne une vue aérienne, le navigateur n’a pas activé WebGL 2.
2. Contrôler le Casino, les dix points de carte et les accès au port et au tunnel. Utiliser E pour entrer en véhicule et M pour examiner le plan. Tester le jour et la nuit avec N.
3. Sur /?missions, essayer Livraison express (650 €, 105 s), Grand tour (1 200 €, 165 s), puis Les trois clés (600 € par personnage, 300 s). Vérifier que Tab conserve les soldes et les véhicules.
4. Dans le relais, Akira rejoint le Palais à pied, Alexander traverse le tunnel vers le port, puis Axel intervient au Casino avec F.
5. Pour mesurer les performances, noter la résolution, le GPU, la version de Chrome, le mode de rendu, le lieu et la charge du trafic. Relever les FPS avec F3. Distinguer les résultats 3D et Canvas.

Le navigateur intégré a affiché les deux modes en WebGL 2. Contrôles effectués sur le survol, le changement de point de vue, la nuit, l’entrée dans une supercar, le voyage rapide et le démarrage de Livraison express. Le débit sur un parcours complet et le rendu de secours Canvas restent à mesurer séparément.
