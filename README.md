# BlondiNews (V0.04)

Application PWA mobile-first affichant la Note du jour, la Météo (J et J+1), le calendrier du PSG et les notifications matinales configurables.

## Nouveautés V0.04
- **Notifications matinales (07:00 par défaut)** : activables/désactivables et heure modifiable directement depuis le **Mode Gestion** (`⚙️`, mot de passe `admin`).
- **Bouton « Tester maintenant »** : envoie une vraie notification Android BlondiNews avec la météo du jour, le prochain match du PSG et la note du jour.
- **Push téléphone verrouillé** : workflow `.github/workflows/morning-brief.yml` + `data/config.json` (gère automatiquement l'heure d'été/hiver `Europe/Paris`).
