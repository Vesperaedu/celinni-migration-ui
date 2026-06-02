# Setup backend Cloudflare R2 sur Vercel

L'app utilise Cloudflare R2 (S3-compatible, gratuit) pour stocker l'état partagé entre valideurs.

## Variables d'environnement à configurer dans Vercel

Dashboard Vercel → projet `celinni-migration-ui` → onglet **Settings** → **Environment Variables**

Ajouter **7 variables** (Production + Preview + Development) :

| Nom | Valeur |
|---|---|
| `R2_ACCOUNT_ID` | `bbd8c06d79eb745e021be683a05e11a8` |
| `R2_ACCESS_KEY_ID` | `bccefd4473b766b382e7f4c7901be5b0` |
| `R2_SECRET_ACCESS_KEY` | `5cf158f8319839d7b6b1609bd7262cc2fa47b66317c63ef3fb2604a4bc69808d` |
| `R2_BUCKET` | `vesperai` |
| `R2_PREFIX` | `celinni` |
| `R2_PUBLIC_URL` | `https://pub-df0f2ab1b82a43deaadb117ee7903666.r2.dev` |
| `REVIEW_TOKEN` | `4fa860b3d03e7da3f993eacb8409faa294b15488b5be0332` |

Coche **Secret** pour `R2_SECRET_ACCESS_KEY` et `REVIEW_TOKEN`.

## Redéploiement

Une fois les env vars enregistrées :
- Dashboard Vercel → onglet **Deployments** → "..." sur le dernier deploy → **Redeploy**
- Ou pousse un commit vide : `git commit --allow-empty -m "trigger redeploy" && git push`

## Vérification

Une fois redéployé, ouvre :
```
https://celinni-migration-ui.vercel.app/api/state
```

Tu devrais voir `{"state":{},"lastupd":null}` (200 OK).

Si tu vois encore l'erreur `Missing environment variables`, les env vars ne sont pas correctement injectées.

## Comment ça marche

- **Lecture** : `GET /api/state` lit l'objet `celinni/state.json` dans R2 → renvoie le JSON
- **Écriture** : `POST /api/state` avec header `X-Review-Token: <token>` → merge & save dans R2
- L'app demande le token au valideur la 1ère fois (stocké en localStorage)

## Partage avec les valideurs

Donne à chaque personne qui doit valider :
1. URL : `https://celinni-migration-ui.vercel.app`
2. Token : `4fa860b3d03e7da3f993eacb8409faa294b15488b5be0332`

L'app leur demandera le token au 1er login + leur prénom pour traçabilité.

## Reset des données R2

Si besoin d'effacer tout :
```bash
# Via wrangler CLI Cloudflare (ou dashboard R2)
wrangler r2 object delete vesperai/celinni/state.json
```

Ou via dashboard Cloudflare → R2 → bucket `vesperai` → fichier `celinni/state.json` → Delete.

## Coût

R2 gratuit jusqu'à :
- 10 GB stockage
- 1M opérations Class A (write) / mois
- 10M opérations Class B (read) / mois
- Pas de coût d'egress

→ Largement suffisant pour cette app.
