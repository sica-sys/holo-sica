#!/usr/bin/env python3
"""Lit une fenêtre avec Touchpoint (lecture seule) et affiche le résultat en JSON.
Lancé à part par Holo : si l'accessibilité plante, seul ce petit programme s'arrête, pas Holo.
Usage : vision_lecteur.py PID [TITRE] [CLASSE]
- Les applis Flatpak (Zen, Pods…) n'ont pas le même PID pour Hyprland et pour l'accessibilité : on cherche aussi par le titre, puis par le nom de l'appli.
- Dans un navigateur, on ne lit que l'onglet affiché (pas les menus cachés ni les autres onglets)."""
import json, sys
IGNORE = {"menu item", "menu", "tool tip", "tool bar", "separator", "scroll bar", "filler", "page tab", "page tab list"}
try:
    import touchpoint as tp
    pid = int(sys.argv[1])
    titre = (sys.argv[2] if len(sys.argv) > 2 else "").strip()
    classe = (sys.argv[3] if len(sys.argv) > 3 else "").strip().lower().split(".")[-1]
    fen = [x for x in tp.windows() if x.size[0] > 200]
    w = (next((x for x in fen if x.pid == pid and (not titre or (x.title or "").strip() == titre)), None)
         or next((x for x in fen if titre and (x.title or "").strip() == titre), None)
         or next((x for x in fen if x.pid == pid), None)
         or next((x for x in fen if classe and (x.app or "").lower() == classe), None))
    if not w:
        print(json.dumps({"lisible": False, "elements": []})); sys.exit()
    racine = None   # navigateur : le document de l'onglet affiché porte le titre de la page
    page = titre.rsplit(" — ", 1)[0].rsplit(" - ", 1)[0].strip() if titre else ""
    docs = tp.elements(window_id=w.id, max_depth=4, filter=lambda e: e.raw_role in ("document web", "document frame"))
    noms = [(d, " ".join((d.name or "").split())) for d in docs]
    racine = (next((d for d, n in noms if page and n == page), None)            # même nom que la page : l'onglet affiché
              or next((d for d, n in noms if n and titre.startswith(n)), None))
    source = tp.elements(root_element=racine, named_only=True, max_elements=400) if racine else tp.elements(window_id=w.id, named_only=True, max_elements=400)
    vus, els = set(), []
    for e in source:
        nom = " ".join((e.name or "").split())
        if not nom or e.raw_role in IGNORE or e.position[0] < -10000: continue
        if nom.lower() in vus: continue
        vus.add(nom.lower())
        val = str(e.value or "").replace("￼", "").strip()
        els.append(f"{e.raw_role} « {nom[:70]} »" + (f" = {val[:40]}" if val and val != nom else ""))
        if len(els) >= 60: break
    print(json.dumps({"lisible": bool(els), "elements": els, "onglet": bool(racine)}, ensure_ascii=False))
except Exception as ex:
    print(json.dumps({"lisible": False, "elements": [], "erreur": str(ex)[:80]}, ensure_ascii=False))
