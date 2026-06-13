# Note de cadrage — Centralisation omnicanale + traduction multilingue transparente

> **Contexte client.** Maison de joaillerie vendant dans toute l'Europe.
> Stack actuelle : PrestaShop (site) + Tawk.to (live chat) + Odoo (ERP, back-office).
> Déjà centralisés : formulaire site, e-mail, Tawk.to.
> **À ajouter :** les messages des réseaux sociaux (priorité **Instagram DM**) **et** une
> couche de **traduction transparente bidirectionnelle** (le client écrit en espagnol,
> le commercial lit/écrit en français, le client reçoit en espagnol — sans que personne
> n'ait à « penser » à traduire).
>
> Décisions déjà actées : priorité **Instagram DM** ; moteur de traduction **DeepL + glossaire métier**.

---

## 1. Objectif & périmètre

Deux briques à empiler, à ne pas confondre :

1. **Inbox omnicanale** — une seule boîte qui agrège tous les canaux entrants
   (formulaire, mail, Tawk.to, **+ Instagram DM**, puis Messenger / WhatsApp).
2. **Couche de traduction transparente** — un middleware qui traduit *automatiquement*
   dans les deux sens, par conversation, en mémorisant la langue du client.

La brique 2 est la vraie valeur ajoutée : **peu d'outils du marché la font de façon
réellement transparente** (la plupart proposent un bouton « traduire » ou une suggestion,
pas un tunnel automatique invisible pour l'agent).

**Hors périmètre de cette note** : refonte du site, migration produit, SEO multilingue
storefront (sujets distincts).

---

## 2. Architecture cible (indépendante de l'outil choisi)

```
            CANAUX ENTRANTS                       INBOX UNIFIÉE            BACK-OFFICE
  ┌─────────────────────────────┐         ┌───────────────────────┐
  │ Formulaire site (PrestaShop)│────────▶│                       │
  │ E-mail                      │────────▶│   Plateforme inbox    │      ┌──────────┐
  │ Tawk.to (live chat)         │────────▶│   (Chatwoot / SaaS /  │◀────▶│  Odoo    │
  │ Instagram DM   ┐            │         │    Odoo Discuss)      │ sync │ (fiche   │
  │ Messenger      ├─ API Meta ─│────────▶│                       │ CRM  │ client,  │
  │ WhatsApp       ┘            │         │     ▲           │     │      │ CRM,SAV) │
  └─────────────────────────────┘         └─────┼───────────┼─────┘      └──────────┘
                                                 │  webhook  │ envoi
                                                 │  (ES→FR)  │ (FR→ES)
                                          ┌──────┴───────────▼──────┐
                                          │  MIDDLEWARE TRADUCTION   │
                                          │  - détection langue      │
                                          │  - DeepL API + glossaire │
                                          │  - mémo langue / conv.   │
                                          └──────────────────────────┘
```

**Flux entrant** : message ES reçu → webhook → détection langue → DeepL (ES→FR) →
le commercial voit **FR** (original ES consultable en repli).

**Flux sortant** : commercial écrit **FR** → DeepL (FR→langue du fil, ex. ES) →
envoi au client en **ES** via le canal d'origine.

**Mémoire** : la langue détectée est stockée **au niveau de la conversation** (1ʳᵉ
détection, réutilisée ensuite), pour éviter de re-détecter à chaque message et garder
la cohérence du registre.

---

## 3. Le vrai point dur : l'accès aux DM Instagram (API Meta)

Ceci est **indépendant de l'outil** : tout passe par les API Meta, personne ne contourne.

| Élément | Détail |
|---|---|
| API | **Instagram Messaging API** (via Messenger Platform) |
| Prérequis | Compte **Instagram Professionnel** lié à une **Page Facebook** + **Meta Business** |
| App Meta | Création d'une app + **App Review** (permissions `instagram_manage_messages`) |
| Vérification | **Business Verification** Meta (documents légaux entreprise) |
| Délai réaliste | **2 à 4 semaines** (review + vérif), à anticiper en tout début de projet |
| Contraintes | Fenêtre de réponse 24 h (standard messaging), pas d'envoi non sollicité hors fenêtre |
| Coût API | **Gratuit** pour Instagram/Messenger. (WhatsApp = facturation à la conversation, hors périmètre phase 1) |

> ⚠️ **À démarrer en J+0**, quel que soit l'outil retenu : c'est le chemin critique du planning.

---

## 4. La couche de traduction (DeepL + glossaire)

### Pourquoi DeepL pour la prod
- Qualité de référence sur les langues européennes (ES/IT/DE/EN/PT/NL ↔ FR).
- **Glossaires** : on fige le vocabulaire joaillerie pour qu'il ne soit jamais mal traduit
  ni « sur-traduit » (ex. *serti / sertissage*, *pavé*, *monture*, *solitaire*, noms de
  collections, *carat*, *or gris*…).
- Gestion du **registre** formel/informel (utile : tutoiement ES/IT vs vouvoiement FR).

### Coût DeepL (réaliste pour ce volume)
- Tarif API Pro : **4,99 €/mois** de base **+ ~20 € / million de caractères**.
- Hypothèse de volume (cf. §7) : ~2 M caractères/mois (entrant **et** sortant) →
  **≈ 45 €/mois** tout compris. **Négligeable** dans le TCO.

### Variante LLM (option, non retenue en prod)
Un LLM (Claude/GPT) gère mieux le ton de marque et peut résumer un fil, mais coût plus
variable et réglage de prompt à maintenir. **Recommandé en complément ponctuel** (ex.
résumé de conversation, brouillon de réponse), **pas** comme moteur de traduction principal.

---

## 5. Comparatif chiffré des 3 approches

> Hypothèses communes : **4 commerciaux**, ~**500 conversations/mois**, Instagram DM en
> phase 1, traduction DeepL+glossaire dans tous les cas. Montants indicatifs HT,
> arrondis, à confirmer par devis.

### A. Chatwoot self-hébergé + middleware traduction maison  ⭐ recommandé
| Poste | Coût |
|---|---|
| Licence | **0 €** (Community, MIT, agents illimités) |
| Hébergement (VPS + sauvegardes/monitoring) | ~**30–50 €/mois** |
| DeepL API + glossaire | ~**45 €/mois** |
| Dév. initial (install + connecteur Meta + middleware trad + sync Odoo) | **one-shot** ~10–18 j |
| **Récurrent** | **≈ 75–95 €/mois** |
| **TCO an 1** (récurrent + dév.) | **≈ dév. (10–18 j) + ~1 100 €/an** |
- **+** Contrôle total, coût récurrent très bas, traduction *vraiment* transparente, données chez toi.
- **−** Demande du dev + un minimum de maintenance (ou un prestataire).

### B. SaaS clé-en-main (Gorgias / Crisp / Trengo)
| Outil | Modèle | Ordre de grandeur (4 agents) |
|---|---|---|
| **Gorgias** | à la *ticket* (e-commerce) | ~**60–360 €/mois** selon volume |
| **Crisp** | par agent (à partir de ~25 $/agent/mois) | ~**100 €/mois** |
| **Trengo** | par agent (à partir de ~15 $/agent/mois) | ~**60 €/mois** |
| + DeepL (souvent en script complémentaire) | | ~**45 €/mois** |
- **+** Rapide, zéro infra, support inclus, connecteur Instagram natif.
- **−** Traduction = **assistance** (bouton / suggestion), **pas** un tunnel 100 % transparent →
  pour le « transparent », il faut souvent **scripter par-dessus** (API + webhooks). Coût qui
  grimpe avec le nombre d'agents. Données hébergées chez l'éditeur.

### C. Tout dans Odoo (modules Meta + automatisation)
| Poste | Coût |
|---|---|
| Modules Apps Store (Instagram/Messenger/WhatsApp Discuss) | **one-shot** ~100–300 €/module |
| Odoo Enterprise (si pas déjà) | par user/mois |
| Automatisation traduction (Odoo automation + DeepL) | dév. à prévoir |
| DeepL | ~**45 €/mois** |
- **+** Tout dans l'ERP, fiche client/CRM/SAV nativement liée, pas de 2ᵉ outil.
- **−** Option la **plus lourde à fiabiliser** (modules tiers de qualité variable, traduction
  transparente à coder), couplage fort à Odoo.

---

## 6. Recommandation

**Approche A — Chatwoot self-hébergé + middleware DeepL — avec synchronisation Odoo.**

Raisons :
1. C'est la seule qui rend la **traduction transparente** native au flux (on contrôle le
   webhook entrant ET l'envoi sortant) — exactement le besoin exprimé.
2. **Coût récurrent imbattable** (~80 €/mois) vs SaaS qui grossit avec les agents.
3. Chatwoot supporte nativement Instagram, Messenger, WhatsApp, mail, web, API → la
   centralisation des **futurs canaux** est déjà couverte.
4. Les données clients restent chez toi (cohérent pour une marque premium / RGPD).

**Repli pragmatique** : si « zéro maintenance interne » est une contrainte forte, partir sur
**Crisp/Trengo** et n'ajouter le tunnel de traduction transparent que via script. On perd en
pureté du flux mais on gagne en simplicité opérationnelle.

---

## 7. Plan de mise en œuvre (par phases)

**MVP visé : Instagram DM ⇄ commercial FR, paire FR↔ES.**

| Phase | Contenu | Délai estimé |
|---|---|---|
| **0. Pré-requis Meta** | App Meta, Business Verification, App Review `instagram_manage_messages` | **dès J0** — 2–4 sem. (parallèle) |
| **1. Socle inbox** | Install Chatwoot, e-mail + Tawk.to/web rebranchés, comptes agents | 2–4 j |
| **2. Connecteur Instagram** | Branchement IG DM via API Meta, test aller/retour | 2–3 j (après phase 0) |
| **3. Middleware traduction** | Webhook ES→FR (entrant), envoi FR→ES (sortant), mémo langue/conv., **glossaire joaillerie** DeepL | 3–5 j |
| **4. Sync Odoo** | Lien conversation ↔ fiche client/CRM, journalisation | 2–4 j |
| **5. Pilote FR↔ES** | Run réel sur l'Instagram espagnol, ajustement glossaire/registre | 1 sem. d'observation |
| **6. Extension** | Messenger, puis WhatsApp ; langues IT/DE/EN/PT | itératif |

**Jalon « valeur démontrée »** : fin phase 5 → un message espagnol sur Instagram est traité
en français par le commercial et répond en espagnol, automatiquement.

---

## 8. Hypothèses & risques

**Hypothèses** (à valider) :
- 4 commerciaux, ~500 conversations/mois, ~2 M caractères traduits/mois.
- Première paire de langues : **FR↔ES**. Extension UE ensuite.
- Compte Instagram Professionnel + Page Facebook déjà existants.

**Risques principaux** :
| Risque | Mitigation |
|---|---|
| **App Review Meta** plus longue que prévu | Démarrer en J0 ; prévoir marge planning |
| Fenêtre 24 h Instagram (pas de relance hors délai) | Process commercial + templates conformes |
| Qualité traduction sur vocabulaire joaillerie | **Glossaire DeepL** dès la phase 3, enrichi au pilote |
| Confidentialité / RGPD | Self-host (option A) garde la donnée en interne ; DPA DeepL |
| Maintenance self-host (option A) | Prestataire/astreinte, ou repli SaaS si pas d'équipe tech |

---

## 9. Prochaines décisions attendues

1. **Valider l'approche** (A recommandé / B repli / C Odoo).
2. Confirmer les **hypothèses de volume** (nb agents, volume mensuel réel) pour figer le chiffrage.
3. Lancer **immédiatement** la procédure Meta (chemin critique).
4. Fournir le premier **lexique joaillerie FR↔ES** pour amorcer le glossaire DeepL.

---

## Sources

- [Omnichannel Communication Odoo (WhatsApp/Facebook/Instagram) — Odoo Apps Store](https://apps.odoo.com/apps/modules/18.0/omni_channel_communication_odoo)
- [Instagram Messenger Integration — Odoo Apps Store](https://apps.odoo.com/apps/modules/19.0/eb_ins_messenger_odoo)
- [Chatwoot — Self-Hosted Pricing](https://www.chatwoot.com/pricing/self-hosted-plans/)
- [Chatwoot Pricing Teardown 2026 — DEV Community](https://dev.to/beton/chatwoot-pricing-teardown-2026-a7g)
- [DeepL API Pricing 2026 (per character) — Langbly](https://langbly.com/blog/deepl-api-pricing-guide)
- [DeepL pricing in 2026 — eesel AI](https://www.eesel.ai/blog/deepl-pricing)
- [Gorgias Pricing 2026 — Lindy](https://www.lindy.ai/blog/gorgias-pricing)
- [Trengo vs Crisp 2026 — HelpDesk Picker](https://helpdeskpicker.com/compare/trengo-vs-crisp/)
- [9 Top Shared Inbox Software 2026 — Featurebase](https://www.featurebase.app/blog/shared-inbox-software)
