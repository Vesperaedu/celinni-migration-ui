#!/usr/bin/env python3
"""Donne a un utilisateur Odoo l'acces ecriture sur x_celinni_production_order.

Contexte : Quentin CHEVALLIER (id=172) recoit "Erreur d'acces" car il n'a pas
le droit 'ecrire' sur le modele Studio x_celinni_production_order.

Usage :
  export ODOO_URL="https://celinni.odoo.com"
  export ODOO_DB="chniang0101-celinni-preprod-main-17264369"
  export ODOO_LOGIN="samuel@celinni.com"
  export ODOO_API_KEY="..."

  python3 scripts/odoo_grant_quentin.py            # inspection seule (lecture)
  python3 scripts/odoo_grant_quentin.py --grant    # applique le correctif

Le script liste les groupes qui ont le droit 'ecrire' sur le modele, puis
ajoute l'utilisateur au groupe approprie. Si aucun groupe n'a le droit
'ecrire', il cree un groupe dedie + une regle d'acces (ir.model.access).
"""

import os
import sys
import xmlrpc.client

MODEL = "x_celinni_production_order"
TARGET_USER_ID = 172  # Quentin CHEVALLIER
TARGET_USER_NAME = "Quentin CHEVALLIER"


def env(name):
    val = os.environ.get(name)
    if not val:
        sys.exit(f"Variable d'environnement manquante : {name}")
    return val


def main():
    grant = "--grant" in sys.argv
    url, db, login, key = env("ODOO_URL"), env("ODOO_DB"), env("ODOO_LOGIN"), env("ODOO_API_KEY")

    common = xmlrpc.client.ServerProxy(f"{url}/xmlrpc/2/common")
    uid = common.authenticate(db, login, key, {})
    if not uid:
        sys.exit("Echec d'authentification (login ou cle API invalide).")
    print(f"Connecte en tant que {login} (uid={uid}) sur {db}")

    models = xmlrpc.client.ServerProxy(f"{url}/xmlrpc/2/object")

    def kw(model, method, args=None, kwargs=None):
        return models.execute_kw(db, uid, key, model, method, args or [], kwargs or {})

    # 1. Retrouver Quentin (par id, sinon par nom)
    users = kw("res.users", "search_read", [[["id", "=", TARGET_USER_ID]]],
               {"fields": ["name", "login", "groups_id", "active"]})
    if not users:
        users = kw("res.users", "search_read", [[["name", "ilike", TARGET_USER_NAME]]],
                   {"fields": ["name", "login", "groups_id", "active"]})
    if not users:
        sys.exit(f"Utilisateur introuvable (id={TARGET_USER_ID} / nom='{TARGET_USER_NAME}').")
    user = users[0]
    print(f"\nUtilisateur : {user['name']} ({user['login']}) id={user['id']} actif={user['active']}")

    # 2. Regles d'acces sur le modele
    acls = kw("ir.model.access", "search_read", [[["model_id.model", "=", MODEL]]],
              {"fields": ["name", "group_id", "perm_read", "perm_write", "perm_create", "perm_unlink"]})
    if not acls:
        print(f"\nAucune regle ir.model.access trouvee pour {MODEL}.")
    print(f"\nRegles d'acces sur {MODEL} :")
    write_groups = []
    for a in acls:
        gid = a["group_id"] and a["group_id"][0]
        gname = a["group_id"] and a["group_id"][1] or "(tous les utilisateurs)"
        perms = "".join(p[0].upper() if a[f"perm_{p}"] else "-" for p in ("read", "write", "create", "unlink"))
        print(f"  [{perms}] groupe: {gname} (acl: {a['name']})")
        if a["perm_write"] and gid:
            write_groups.append((gid, gname))

    in_groups = set(user["groups_id"])
    missing = [(gid, gname) for gid, gname in write_groups if gid not in in_groups]

    if write_groups and not missing:
        print("\n=> L'utilisateur est deja dans un groupe avec droit 'ecrire'.")
        print("   Verifier les regles d'enregistrement (ir.rule) ou que le bon environnement (prod vs preprod) est vise.")
        rules = kw("ir.rule", "search_read", [[["model_id.model", "=", MODEL]]],
                   {"fields": ["name", "groups", "perm_write", "domain_force"]})
        for r in rules:
            print(f"   ir.rule: {r['name']} write={r['perm_write']} domaine={r['domain_force']} groupes={r['groups']}")
        return

    if not grant:
        if missing:
            print(f"\n=> A faire : ajouter {user['name']} au groupe '{missing[0][1]}'.")
        else:
            print(f"\n=> Aucun groupe n'a le droit 'ecrire' sur {MODEL} ; il faudra creer une regle d'acces.")
        print("Relancer avec --grant pour appliquer.")
        return

    # 3. Appliquer
    if missing:
        gid, gname = missing[0]
        kw("res.groups", "write", [[gid], {"users": [(4, user["id"])]}])
        print(f"\nOK : {user['name']} ajoute au groupe '{gname}'.")
    else:
        model_id = kw("ir.model", "search", [[["model", "=", MODEL]]])[0]
        group_id = kw("res.groups", "create", [{
            "name": "Celinni / Production Order - Ecriture",
            "users": [(4, user["id"])],
        }])
        kw("ir.model.access", "create", [{
            "name": f"{MODEL} write (Celinni)",
            "model_id": model_id,
            "group_id": group_id,
            "perm_read": True, "perm_write": True, "perm_create": True, "perm_unlink": False,
        }])
        print(f"\nOK : groupe dedie cree avec droit lecture/ecriture/creation sur {MODEL}, {user['name']} ajoute.")

    print("Demander a Quentin de se deconnecter/reconnecter puis de reessayer.")


if __name__ == "__main__":
    main()
