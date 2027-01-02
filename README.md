# VoxiSail

(Nom précédent : Tiwal. Le lien ne change pas.)

Appli voile : vitesse en nœuds ou km/h (au choix, nœuds par défaut) avec alertes de tendance (son + vibration), distance, durée, marées (règle des douzièmes), alarme avant basse mer et heure de rentrée.

Page Vent : direction, force, rafales et courbe des 12 prochaines heures (prévision Open-Meteo), lue à voix haute, avec alerte quand le vent va forcir ou mollir dans les 3 heures.

Page Compas : boussole du téléphone (nord magnétique) sur une rose qui tourne, et à côté le cap suivi (direction de déplacement donnée par le GPS, nord vrai). Sans boussole, la rose suit le cap GPS. Une flèche bleue montre d'où vient le vent prévu (Open-Meteo, pas une mesure). Le cap suivi est aussi dit à voix haute, toutes les 10 minutes (réglable), sauf quand il n'est pas fiable. Sous 1 nœud environ, aucun cap GPS n'est affiché : il ne serait pas fiable. La lecture du capteur est dans `boussole.js`, réutilisable par les autres pages.

Homme à la mer (bouton MOB, à côté de Mayday, ou « homme à la mer » à la voix) : garde la position de l'appui et ouvre une page avec la distance (cercle à l'échelle), le cap à suivre et une flèche. La flèche suit la route GPS du bateau, ou la boussole du téléphone sous 1 nœud environ ; sans cap fiable (nord en haut), GPS perdu, ou plus près que la précision du GPS, elle passe en pointillé et la page dit pourquoi. Les coordonnées du point sont affichées. La dérive de la personne n'est pas calculée. Page ouverte, la voix dit la distance, si on se rapproche ou s'éloigne, et le côté à prendre quand la flèche est sûre (réglable).

Langues : français et anglais (réglage au démarrage et dans Réglages). Les traductions sont dans `langues.js`, les mots des commandes vocales dans `MOTS` (`index.html`). Le numéro des secours en mer dépend du pays, pas de la langue.

Marées : à moins de 30 km de 44 ports (France et Monaco), calculées dans le téléphone sans réseau à partir des constantes TICON-4 (Hart-Davis et al., 2025, [SEANOE](https://doi.org/10.17882/109129), CC BY 4.0) et des niveaux moyens du Shom (Références Altimétriques Maritimes 2025, Licence Ouverte 2.0). Ailleurs, Open-Meteo. Indicatif, ne remplace pas l'annuaire du Shom. `marees.js` se refabrique avec `cd outils/marees && npm install && npm run build`.

Passage (page Marée) : avec le tirant d'eau et le tirant d'air du bateau (Réglages), la sonde et la hauteur de pont recopiées de la carte marine, l'appli calcule ce qui reste sous la quille et au-dessus du mât selon la marée, et sonne avant que la marge soit perdue. La hauteur de pont est rapportée à la pleine mer moyenne de vive-eau (coefficient 95), comme sur les cartes du Shom. Aucune donnée de fond ou de pont n'est fournie : le modèle gratuit du Shom a une maille de 111 m, trop large pour un passage. L'appli donne une marge, jamais un feu vert.

Temps de retour : estimation du temps pour revenir au point de départ (vitesse moyenne de la dernière heure, bords comptés si le retour est contre le vent prévu, courant non compté). Lu à voix haute en disant « retour ».

Traces : chaque point est enregistré aussitôt dans le téléphone. Si l'appli se ferme, la trace continue à la réouverture (dans les 3 heures). Les 20 dernières traces (réglable) se revoient, s'exportent en GPX ou s'effacent depuis la page Trace.

- **Téléphone** : https://lauduc.github.io/Tiwal/ (ouvrir, « Démarrer avec le GPS », autoriser la localisation, garder l'écran allumé)
- **Montre Bangle.js 2** : `bangle/voile.app.js` (à charger via https://www.espruino.com/ide)
