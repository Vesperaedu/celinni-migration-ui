# Celinni Migration UI — Validation taxonomie V2

UI web statique pour qu'un humain valide la migration des 388 bagues de fiançailles vers la nouvelle taxonomie V2 (référentiel CEO).

## Pour lancer

Pas de backend. Ouvre `index.html` dans un navigateur, ou sers le dossier en local :

```bash
cd celinni-migration-ui
python3 -m http.server 8000
# puis ouvre http://localhost:8000
```

Ou GitHub Pages : active Pages dans les settings du repo → l'UI sera live sur `https://vesperaedu.github.io/celinni-migration-ui/`.

## Comment ça marche

### Vue d'ensemble
- **Sidebar gauche** : liste de toutes les bagues, filtrable par collection / monture / famille / statut
- **Panneau principal** : détail de la bague sélectionnée avec son image, ses caractéristiques V2, et les contrôles d'édition
- **Progress bar** en haut : combien de bagues ont été validées

### Pour chaque bague
- **🔒 Champs canoniques** : dropdowns avec les valeurs CEO autorisées (Famille, Collection, Monture, Forme, Sertissage, Pavage, Occasion, Genre, Type pierre, Type métal)
- **⚙️ Attributs multi-valeurs** : Carat central + Qualité diamant (cases à cocher pour sélectionner les options proposées au client à l'achat)
- **📏 Numériques** : Largeur anneau, Épaisseur, Poids métal, Poids carat total, Nb diamants pavage (saisie libre)
- **📋 Mentions commerciales fixes** : 6 valeurs identiques sur toutes les bagues (en lecture seule)
- **🏭 Atelier** : sera enrichi plus tard depuis Odoo

### Statuts
- ⚪ Pending = pas encore touchée
- 🟢 Validée = confirmée
- 🟠 Flaggée = à revoir
- 🔴 À revoir = champs auto-défaulté qui méritent une vérif (carat ou pureté generic)

### Raccourcis clavier
- `j` : bague suivante
- `k` : bague précédente
- `v` : valider la bague courante
- `f` : flagger pour revue

### Sauvegarde
- Toutes les modifs sont automatiquement sauvées dans `localStorage` du navigateur (pas de backend)
- Bouton **📥 Exporter CSV validé** pour générer le CSV final à pousser dans PS
- Bouton **🔄 Reset local** pour tout effacer (attention !)

## Données

- `data/fiancailles.json` : 388 bagues de fiançailles avec leurs propositions V2 + métadonnées (source, flags)
- `data/canonical.json` : listes des valeurs canoniques V2 (pour les dropdowns)

## À noter

- Les champs avec une valeur défaultée à **toute la gamme V2** (carat ou pureté quand PS n'a rien) sont **flaggés "À REVOIR"** en orange — c'est le sens du défaut, à valider manuellement.
- Les images proviennent du storefront PS (`celinni.com/[id]-large_default/[slug].jpg`). Si une image ne charge pas, la fiche reste fonctionnelle.
- Bouton "🌐 Voir sur celinni.com ↗" pour ouvrir la fiche produit publique dans un nouvel onglet.

## Workflow recommandé

1. Filtre **status = "À revoir"** → traiter les 130 carats + 179 puretés en défaut
2. Filtre **status = "Pending"** par collection (ex Promesse) → valider en lot
3. Quand 388/388 validées → bouton **Exporter CSV** → on a le mapping figé prêt pour l'attachement PS
