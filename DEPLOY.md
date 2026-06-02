# Déploiement Vercel + Vercel KV (multi-utilisateurs)

L'UI fonctionne en 2 modes :
- **localStorage seul** (GitHub Pages actuel) : chaque utilisateur voit ses propres validations, pas partagé
- **Vercel + KV** (recommandé pour collab) : toutes les validations partagées entre utilisateurs

## Setup Vercel + KV (5 minutes)

### 1. Importer le repo dans Vercel
- Connecte ton compte Vercel (https://vercel.com)
- New Project → Import Git Repository → choisis `Vesperaedu/celinni-migration-ui`
- Framework Preset : **Other** (statique avec fonctions serverless)
- Build Command : (laisse vide)
- Output Directory : `.`
- Deploy

### 2. Ajouter Vercel KV (Redis)
- Dans le dashboard du projet → onglet **Storage** → Create Database → **KV (Redis)**
- Région : Paris (cdg1) recommandé
- Connect to Project → coche `celinni-migration-ui` + cliques sur "Connect"
- Vercel injecte automatiquement les env vars `KV_*` dans ton projet

### 3. Redeploy (auto-trigger)
- Vercel redeploie le projet avec les env vars KV
- L'URL finale est de type `celinni-migration-ui.vercel.app`

### 4. Vérifier que ça marche
- Ouvre l'URL Vercel
- En haut à gauche, indicateur `☁️ synced` = OK
- Si tu vois `📴 local only` = la KV n'est pas branchée, vérifie les env vars
- Si `⚠️ sync KO` = problème API serverless, regarde les logs Vercel

## Comment ça marche

- Chaque modification (changement de valeur, validation, flag) est **immédiatement sauvée dans Vercel KV** (latence ~100ms)
- Toutes les 15 secondes, le client va polling le serveur pour récupérer les modifs des autres
- L'utilisateur peut mettre son prénom (bouton "changer" en haut) → chaque validation est attribuée
- Export CSV : utilise la route `/api/export` qui consolide les data du repo + state KV

## Coûts

- Vercel Hobby : **gratuit** (limites largement suffisantes pour cette app)
- Vercel KV gratuit : 256 MB stockage, 30K commandes/mois, 100 connexions concurrentes
- Cette app va consommer ~5K commandes / utilisateur / jour → 30K/mois suffit pour ~2-3 valideurs actifs
- Au-delà : Vercel KV Pro à 0.20$/100K cmd

## Workflow recommandé

1. Tu déploies sur Vercel + KV
2. Tu partages l'URL `celinni-migration-ui.vercel.app` avec les valideurs (CEO, équipe produit)
3. Chacun met son prénom et valide ses bagues
4. Quand 388/388 ✅ → toi (admin) tu cliques **Exporter CSV** → un CSV consolidé se télécharge
5. Tu m'envoies ce CSV → j'attache au PS

## Reset des données KV

Si besoin de tout réinitialiser :
```
# Via Vercel dashboard → Storage → ta KV → Open in Studio → Console
DEL celinni:v2:state
DEL celinni:v2:lastupd
```

## Mode dev local

```bash
npm install
npx vercel dev
# ouvre http://localhost:3000
```

Nécessite `vercel` CLI installé (`npm i -g vercel`) et authentifié.
