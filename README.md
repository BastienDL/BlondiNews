# BlondiNews (Préparation V0.02)

Application PWA personnelle affichant la météo (J et J+1), le calendrier du PSG et (prochainement) votre Google Agenda.

## Nouveautés V0.02
- Renommage complet en **BlondiNews** + badge de version **V0.02**.
- Mode **Gestion** protégé par mot de passe (`admin`) via le bouton ⚙️ en haut à droite.
- Bouton **⬇ Installer** en un clic pour installer la PWA sur Android.
- Correctif anti-cache (`?v=0.02` + attribut natif `hidden` + Service Worker Network-First) pour éviter les décalages CSS/JS sur GitHub Pages.

## Déploiement sur GitHub
1. Décompressez l'archive complète `BlondiNews-V0.02.zip`.
2. Téléversez les fichiers à la racine de votre dépôt `BlondiNews` (si vous remplacez `data/psg.json`, relancez simplement le workflow *Mise à jour calendrier PSG* dans l'onglet **Actions**).
3. Attendez 1 minute puis rechargez `https://bastiendl.github.io/BlondiNews/`.
