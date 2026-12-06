# BlondiNews — Version 1.5.1

Cockpit PWA personnel synchronisé entre deux téléphones, avec cartes postales souvenirs 3D et double thème (`⚡ HUD Néon` / `🌸 Sakura`).

## Nouveautés V1.5.1 (Fiabilité multi-téléphones)
- **Resynchro automatique + bouton `🔄` manuel** : resynchronise discrètement le Gist privé dès le retour sur l'application (`visibilitychange` / `focus` / `online` + toutes les 3 min), plus un bouton `🔄` dans la barre du haut.
- **Correctif anti-troncature Gist (`raw_url`)** : lecture automatique du fichier complet lorsque `postcards.json` (ou tout autre fichier Gist) dépasse 1 Mo, sécurisant la Galerie photo sur le long terme.
- **Synchronisation propre des suppressions (`deletedMap`)** : supprimer un souvenir dans la Galerie le supprime définitivement sur les deux téléphones (tout en préservant le bouton Annuler).
- **Réglages communs synchronisés (`settings.json`) + Lien d'appairage 1 clic** : l'heure du brief matinal, la ville météo et les raccourcis sont partagés entre les deux téléphones (le thème HUD / Sakura reste indépendant sur chaque appareil), et un bouton `🔗 Copier le lien d'appairage` permet de relier un second téléphone en 1 tap.
