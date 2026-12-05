# Mon Brief Matinal (PWA)

Application PWA personnelle affichant la météo (J et J+1), le calendrier du PSG et (prochainement) votre Google Agenda.

## Mise en ligne rapide sur GitHub

1. Décompressez cette archive et importez son contenu dans un dépôt GitHub public.
2. Créez un compte gratuit sur [football-data.org](https://www.football-data.org/) pour obtenir votre clé API.
3. Dans votre dépôt GitHub : **Settings > Secrets and variables > Actions > New repository secret** :
   - Nom : `FOOTBALL_DATA_API_KEY`
   - Valeur : votre clé API
4. Dans l'onglet **Actions**, lancez manuellement le workflow **Mise à jour calendrier PSG** (*Run workflow*).
5. Dans **Settings > Pages**, activez GitHub Pages sur la branche `main` (`/root`).
6. Ouvrez l'URL générée sur Chrome Android, puis menu `⋮` > **Ajouter à l'écran d'accueil**.
