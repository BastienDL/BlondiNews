# BlondiNews — Version 1.5.0

Cockpit PWA personnel intelligent avec cartes postales souvenirs interactives en 3D et double thème (`⚡ HUD Néon` / `🌸 Sakura`).

## Nouveautés V1.5.0
- **Vrai effet Carte Postale (texte sur la photo)** : le mot doux (et les notes incluses si activées) s'affiche directement sur le bas de la photo avec un fondu sombre lisible et timbre dateur.
- **Expiration automatique en 24h glissantes** : la photo importée en Mode Gestion reste active 24h pile (compteur affiché en Gestion), puis disparaît automatiquement pour repartir sans photo le lendemain. Les cartes archivées dans la Galerie restent conservées à vie.
- **Photo du jour dans les notifications** : si une photo est active (< 24h), elle est mise en cache privé (`./daily-postcard.jpg`) et jointe automatiquement à la notification Android (test local, brief programmé et push via Service Worker).
- **Switch « 📝 Inclure les notes en cours »** : permet d'intégrer toutes les notes encore actives sur la carte postale (et de les figer dans l'archive souvenir).
- **Galerie Souvenirs 3D & Favoris** :
  - **Bouton ⭐ Favori** sur chaque souvenir + filtres rapides `Toutes` / `⭐ Favoris` (synchronisés sur Gist privé).
  - **Vue `🃏 Pile 3D` décalée accentuée** (avec bascule `▦ Grille`) : swipe gauche/droite fluide et inclinaison 3D manipulable au doigt avec reflet lumineux dynamique.
