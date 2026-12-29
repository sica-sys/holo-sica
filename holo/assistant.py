#!/usr/bin/env python3
"""🤖 Holo : un assistant de bureau en hologramme, à qui on écrit.

- Réglages : ~/.config/holo/config.json (prénom, ville, dossiers, modèles…), voir config.exemple.json.
- Cerveau au choix (bouton en bas) : modèles gratuits (Ollama sur le PC, Hermes) ou Claude (Claude Code, utilise ton forfait).
  Claude garde le fil grâce à --resume ; Hermes reçoit les derniers échanges avec chaque question.
  Depuis Holo, Claude peut seulement LIRE et CHERCHER (aucune modification, aucune commande).
- Voix : Voicebox (http://127.0.0.1:17493, /generate/stream), activable / désactivable.
- La page (dossier page/) s'affiche dans une fenêtre WebKitGTK ; elle envoie ses clics à « message », on lui répond avec « envoyer ».
- Ce fichier ne garde que la fenêtre, les messages et l'état. Le reste : cerveau.py (IA), voix.py, bureau.py, saisie.py, fichiers.py, memoire.py, config.py.
- État gardé dans ~/.local/state/assistant-hud.json (cerveau, voix, conversation, journal)."""
import json, os, re, subprocess, sys, threading, time

import gi
gi.require_version("Gtk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import GLib, Gtk, WebKit2

import barre, memoire
from barre import Barre
from config import ICI, CACHE, CONFIG, NOM, MODELES, EFFORTS, couleur_cava
from bureau import Bureau
from cerveau import Cerveau, PERSOS
from saisie import Saisie
from voix import Voix

GLib.set_prgname("assistant-hud")
memoire.ajouter_sujets(CONFIG.get("sujets"))
ETAT = os.path.expanduser("~/.local/state/assistant-hud.json")
FORMES = ("cercle", "tourbillon") + (("visage",) if CONFIG["visage"] else ())   # ce qui apparaît au centre (menu FORME, dessinées par page/visage.js et page/formes.js)


def lire_etat():
    try:
        return json.load(open(ETAT))
    except Exception:
        return {}


class Assistant(Cerveau, Voix, Bureau, Saisie, Barre):
    def __init__(self):
        self.etat = {"cerveau": "hermes", "voix": True, "profil": CONFIG.get("profil_voix", ""), "journal": [],
                     "modele_hermes": next(iter(MODELES["hermes"]), ""), "modele_claude": next(iter(MODELES["claude"]), ""), "effort": "high", "archives": []}
        self.etat.update(lire_etat())
        for c in MODELES:   # un modèle retiré de la config : on reprend le premier de la liste
            if self.etat.get("modele_" + c) not in MODELES[c]: self.etat["modele_" + c] = next(iter(MODELES[c]), "")
        if not MODELES.get(self.etat["cerveau"]): self.etat["cerveau"] = next((c for c in MODELES if MODELES[c]), "hermes")
        self.verrou_etat = threading.Lock()
        self.oubli = None                  # effacement en cours
        self.joints = []                   # fichiers joints depuis l'ouverture (fichiers.py)
        self.proc = None
        self.tour = 0                      # change à chaque nouvelle demande ou STOP : les anciens morceaux sont ignorés
        self.cpu_avant = None
        self.micro = None                  # enregistrement de la dictée en cours
        self.compact = False
        self.mode_bureau = False
        self.web = False                   # bouton WEB : toujours éteint à l'ouverture, jamais enregistré
        self.tour_web = -1                 # numéro de la dernière demande faite avec le web
        os.makedirs(CACHE, exist_ok=True)
        self.preparer_voix()

        self.fen = Gtk.Window(title="Holo")
        self.fen.set_icon_name("assistant-hud")   # logo planète (~/.local/share/icons)
        self.fen.set_default_size(1440, 900)
        self.fen.connect("destroy", self.quitter)
        gestion = WebKit2.UserContentManager()
        gestion.register_script_message_handler("hud")
        gestion.connect("script-message-received::hud", self.message)
        self.vue = WebKit2.WebView.new_with_user_content_manager(gestion)
        r = self.vue.get_settings()
        r.set_media_playback_requires_user_gesture(False)
        r.set_enable_developer_extras(False)
        self.vue.connect("context-menu", lambda *a: True)
        self.vue.load_uri("file://" + os.path.join(ICI, "page", "index.html"))
        self.fen.add(self.vue)
        self.fen.show_all()
        self.preparer_barre()
        GLib.timeout_add_seconds(2, self.cpu)

    def envoyer(self, **d):
        js = "HUD.recevoir(" + json.dumps(d) + ")"
        GLib.idle_add(lambda: self.vue.evaluate_javascript(js, -1, None, None, None, None, None) and False)

    def sauver(self):
        self.etat["journal"] = self.etat["journal"][-memoire.MAX_MESSAGES:]
        self.etat["archives"] = self.etat["archives"][-memoire.MAX_CONVERSATIONS:]
        with self.verrou_etat:   # écrit à côté puis remplace : une coupure ne peut pas abîmer la mémoire
            os.makedirs(os.path.dirname(ETAT), exist_ok=True)
            with open(ETAT + ".tmp", "w") as f: json.dump(self.etat, f, ensure_ascii=False, indent=1)
            os.replace(ETAT + ".tmp", ETAT)

    def message(self, _gestion, valeur):
        try:
            v = valeur.get_js_value() if hasattr(valeur, "get_js_value") else valeur
            d = json.loads(v.to_string())
        except Exception:
            return
        t = d.get("type")
        if t == "pret":
            self.envoyer(type="reglages", nom=NOM, ville=CONFIG.get("ville") or "", modeles={c: [{"id": k, "nom": v.get("nom", k), "desc": v.get("desc", "")} for k, v in MODELES[c].items()] for c in MODELES})
            self.envoyer_config()
            self.envoyer_modele(); self.envoyer_memoire()
            threading.Thread(target=self.charger_profils, daemon=True).start()
        elif t == "demande":
            self.demander(d.get("texte", "").strip())
        elif t == "stop":
            self.arreter()
        elif t == "modele":
            c, m = d.get("cerveau"), d.get("id")
            if c in MODELES and m in MODELES[c]:
                self.etat["cerveau"] = c; self.etat["modele_" + c] = m; self.sauver(); self.envoyer_modele()
        elif t == "effort":
            if d.get("e") in EFFORTS: self.etat["effort"] = d["e"]; self.sauver(); self.envoyer_modele()
        elif t == "voix":
            self.etat["voix"] = bool(d.get("on")); self.sauver()
            if not self.etat["voix"]: self.vider_voix()
            self.cocher_voix()
        elif t == "web":
            self.web = bool(d.get("on")) and self.web_possible(); self.envoyer_web()
        elif t == "lien":
            u = str(d.get("url", ""))
            if re.fullmatch(r"https?://[^\s\"'<>]+", u): subprocess.Popen(["xdg-open", u], start_new_session=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        elif t == "profil":
            self.changer_profil()
        elif t == "nouvelle":
            self.arreter(); self.archiver(); self.sauver()
            self.envoyer(type="nouvelle"); self.envoyer_memoire()
        elif t == "souvenirs":
            self.envoyer_souvenirs()
        elif t == "oublier":
            self.oublier({k: set(map(str, d.get(k) or [])) for k in ("questions", "conversations", "notes")})
        elif t == "reprendre":
            a = next((c for i, c in memoire.conversations(self.etat) if i == d.get("id") and i != "courante"), None)
            if a:
                self.arreter(); self.etat["archives"].remove(a); self.archiver()
                self.etat["journal"], self.etat["claude"] = a["journal"], a.get("claude"); self.sauver()
                self.envoyer_config(); self.envoyer(type="sys", texte="conversation reprise"); self.envoyer_memoire()
        elif t == "perso":
            if d.get("id") in PERSOS: self.etat["perso"] = d["id"]; self.sauver()
        elif t == "forme":
            if d.get("id") in FORMES: self.etat["forme"] = d["id"]; self.sauver()
        elif t == "vision_cible":
            self.etat["vision_cible"] = d.get("adresse") or None; self.sauver(); self.envoyer_bureau()
        elif t == "bureau":
            self.mode_bureau = bool(d.get("on"))
            if self.mode_bureau and self.envoyer_bureau(): GLib.timeout_add_seconds(20, self.envoyer_bureau)
        elif t == "repeter":
            self.repeter()
        elif t == "selection":
            threading.Thread(target=self.selection, daemon=True).start()
        elif t == "capture":
            threading.Thread(target=self.capture, daemon=True).start()
        elif t == "micro":
            self.basculer_micro()
        elif t == "compact":
            self.basculer_compact()
        elif t == "depose":
            self.depose(str(d.get("texte", "")))
        elif t == "fichier":
            GLib.idle_add(self.choisir_fichier)
        elif t == "plein":
            (self.fen.unfullscreen if d.get("sortir") else self.fen.fullscreen)()
        elif t == "fermer":
            self.fermer_fenetre()

    def envoyer_config(self):
        self.envoyer(type="config", voix=self.etat["voix"], couleur=couleur_cava(), journal=self.etat["journal"][-60:],
                     conversation=(self.etat.get("claude") or "")[:8], perso=self.etat.get("perso", "calme"), forme=self.etat.get("forme", FORMES[0]), visage=bool(CONFIG["visage"]))

    def envoyer_souvenirs(self):
        """tout ce que Holo a retenu, pour la page RÉGLAGES (graphe, historique, effacement)."""
        self.envoyer(type="souvenirs", **memoire.donnees(self.etat))

    def oublier(self, ids):
        """efface seulement ce qui a été coché : dans Holo, dans les notes de Hermes, et la copie que Hermes garde des questions."""
        if self.etat["journal"] and self.etat["journal"][-1]["qui"] == "TOI": self.arreter()   # une réponse était en route
        questions, courante = memoire.oublier(self.etat, ids["questions"], ids["conversations"])
        self.sauver()
        if courante: self.envoyer_config()
        self.envoyer_memoire()
        def suite():
            try: n = memoire.oublier_notes(ids["notes"]) if ids["notes"] else 0
            except Exception as e: n = 0; self.envoyer(type="sys", texte=str(e)[:60])
            copies = memoire.copies_hermes(questions, (NOM, "l'utilisateur")); memoire.effacer_copies(copies)
            nb = lambda k, mot: [f"{k} {mot}{'s' if k > 1 else ''}"] if k else []
            self.envoyer(type="sys", texte="oublié : " + (" et ".join(nb(len(questions), "question") + nb(n, "note")) or "rien"))
            self.envoyer_souvenirs()
        self.oubli = threading.Thread(target=suite, daemon=True); self.oubli.start()

    def envoyer_memoire(self):
        n = len(self.etat["journal"]) + sum(len(a["journal"]) for a in self.etat["archives"])
        self.envoyer(type="memoire", n=n)

    def archiver(self):
        """range la conversation en cours dans l'historique (rien n'est effacé) et en commence une nouvelle."""
        j = self.etat["journal"]
        if j:
            premier = next((m["texte"] for m in j if m["qui"] == "TOI"), j[0]["texte"])
            self.etat["archives"].append({"titre": premier[:70], "date": time.strftime("%d/%m %H:%M"), "journal": j,
                                          "claude": self.etat.get("claude"), "cerveau": self.etat["cerveau"]})
        self.etat["journal"], self.etat["claude"] = [], None

    def hypr(self, *ordre):
        subprocess.run(["hyprctl", "dispatch", *ordre], capture_output=True, timeout=3)

    def basculer_compact(self):
        """petite tête dans le coin en bas à droite, visible sur tous les bureaux ; un 2e clic remet la grande fenêtre."""
        try:
            cl = json.loads(subprocess.run(["hyprctl", "clients", "-j"], capture_output=True, text=True, timeout=3).stdout)
            mon = next(m for m in json.loads(subprocess.run(["hyprctl", "monitors", "-j"], capture_output=True, text=True, timeout=3).stdout) if m["focused"])
            adr = next(c["address"] for c in cl if c["pid"] == os.getpid())
        except Exception:
            return self.envoyer(type="sys", texte="mode compact : Hyprland introuvable")
        self.compact = not self.compact
        W, H = int(mon["width"] / mon["scale"]), int(mon["height"] / mon["scale"])
        w, h = (340, 470) if self.compact else (1440, 900)
        x, y = (mon["x"] + W - w - 24, mon["y"] + H - h - 24) if self.compact else (mon["x"] + (W - w) // 2, mon["y"] + (H - h) // 2)
        self.envoyer(type="compact", on=self.compact)
        pin = next((c.get("pinned") for c in cl if c["address"] == adr), False)
        if os.path.exists(os.path.expanduser("~/.config/hypr/hyprland.lua")):   # config Hyprland écrite en Lua
            self.hypr(f"hl.dsp.window.resize({{ window = 'address:{adr}', x = {w}, y = {h}, exact = true }})")
            self.hypr(f"hl.dsp.window.move({{ window = 'address:{adr}', x = {x}, y = {y}, exact = true }})")
            if pin != self.compact: self.hypr(f"hl.dsp.exec_raw('pin address:{adr}')")
        else:
            if not next((c.get("floating") for c in cl if c["address"] == adr), False): self.hypr("setfloating", f"address:{adr}")
            self.hypr("resizewindowpixel", f"exact {w} {h},address:{adr}")
            self.hypr("movewindowpixel", f"exact {x} {y},address:{adr}")
            if pin != self.compact: self.hypr("pin", f"address:{adr}")

    def quitter(self, *_):
        self.fermer_barre()
        if self.micro: self.micro.terminate()
        if self.piper: self.piper.kill()
        self.arreter(silence=True)
        if self.oubli: self.oubli.join(5)   # un effacement en cours va au bout
        Gtk.main_quit()


if __name__ == "__main__":
    if barre.deja_ouvert(): sys.exit()   # Holo tourne déjà (peut-être caché) : il vient de se montrer
    os.makedirs(CACHE, exist_ok=True)
    _log = open(os.path.join(CACHE, "holo.log"), "a", buffering=1)
    sys.stderr = _log; os.dup2(_log.fileno(), 2)
    import faulthandler; faulthandler.enable(_log)
    print(time.strftime("--- %d/%m %H:%M:%S Holo démarre"), file=_log)
    Assistant()
    Gtk.main()
    _log.flush(); os._exit(0)   # tout est déjà enregistré ; sans ça, WebKit plante parfois quand Python le démonte
