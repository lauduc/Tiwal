# Tiwal

Appli voile : vitesse en nœuds ou km/h (au choix, nœuds par défaut) avec alertes de tendance (son + vibration), distance, durée, marées (règle des douzièmes), alarme avant basse mer et heure de rentrée.

Page Vent : direction, force, rafales et courbe des 12 prochaines heures (prévision Open-Meteo), lue à voix haute, avec alerte quand le vent va forcir ou mollir dans les 3 heures.

Temps de retour : estimation du temps pour revenir au point de départ (vitesse moyenne de la dernière heure, bords comptés si le retour est contre le vent prévu, courant non compté). Lu à voix haute en disant « retour ».

Traces : chaque point est enregistré aussitôt dans le téléphone. Si l'appli se ferme, la trace continue à la réouverture (dans les 3 heures). Les 20 dernières traces (réglable) se revoient, s'exportent en GPX ou s'effacent depuis la page Trace.

- **Téléphone** : https://lauduc.github.io/Tiwal/ (ouvrir, « Démarrer avec le GPS », autoriser la localisation, garder l'écran allumé)
- **Montre Bangle.js 2** : `bangle/voile.app.js` (à charger via https://www.espruino.com/ide)
