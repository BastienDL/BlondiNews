# BlondiNews (Préparation V0.03)

Application PWA mobile-first affichant votre **Note du jour**, la **météo (J et J+1)**, le **calendrier du PSG** et (prochainement) votre **Google Agenda**.

## Nouveautés V0.03
- **Note du jour** : saisie dans le mode Gestion (`admin`), affichage lecture seule + horodaté en mode Consultation.
- **Bouton Installer (PWA) toujours visible** dans le navigateur (installation 1-clic native si Chrome la propose, ou guide rapide en 2 étapes ; masqué automatiquement une fois l'app ouverte en mode installé).
- **Refonte UI mobile** : cibles tactiles ≥ 44px, bottom-sheets natives pour les modales, toasts de confirmation et hiérarchie visuelle affinée.

## Déploiement sur GitHub
1. Décompressez `BlondiNews-V0.03.zip` et importez tous les fichiers dans votre dépôt GitHub `BlondiNews`.
2. Si vous écrasez `data/psg.json`, relancez **Run workflow** dans l'onglet **Actions**.
3. Patientez 1 minute puis rechargez `https://bastiendl.github.io/BlondiNews/`.
