"""Réglages de Holo : ~/.config/holo/config.json par-dessus les valeurs de départ, et ce qui en découle (modèles, couleur)."""
import json, os, re, shutil, sys

ICI = os.path.dirname(os.path.abspath(__file__))   # dossier de Holo
FICHIER_CONFIG = os.path.expanduser(os.environ.get("HOLO_CONFIG", "~/.config/holo/config.json"))
CACHE = os.path.expanduser("~/.cache/holo")
DEFAUT = {   # tout ce qui change d'une personne à l'autre ; ~/.config/holo/config.json remplace ces valeurs
    "nom": "toi",                                  # le prénom que Holo utilise pour te parler
    "couleur": "auto",                             # « auto » = la couleur la plus vive de Cava (~/.config/cava/config), sinon "#33a8b3"
    "ville": "", "latitude": None, "longitude": None,   # météo (open-meteo.com, gratuit, sans clé) ; vide = pas de météo
    "dossier_notes": "~/Notes",                    # dernières notes Markdown (.md)
    "fichier_taches": "",                          # JSON : [{"texte": "...", "fait": false}, …] ; vide = pas de tâches
    "memoire_commune": [],                         # commande qui rend des infos sur toi, la question est ajoutée à la fin ; vide = rien
    "pomodoro": {"commande": "", "etat": ""},      # minuteur externe : « commande start 25 5 15 | pause | stop » et son fichier d'état JSON
    "voicebox": "http://127.0.0.1:17493",          # voix (Voicebox) ; laisse tel quel si tu ne l'as pas
    "profil_voix": "",                             # id de la voix préférée (sinon la première)
    "piper": {"dossier": "~/.local/share/piper-voices", "python": "", "voix": {}},   # voix Piper : marche sans Voicebox (voir le README)
    "visage": False,                               # true = ajoute la forme Visage au menu FORME (en préparation)
    "sujets": {},                                  # sujets en plus pour le graphe de la mémoire : {"Cuisine": "recette|gateau|four"}
    "langue": "fr",
    "dictee_modele": "small",                      # modèle faster-whisper pour DICTER
    "ollama": "http://127.0.0.1:11434",
    "modeles": {                                   # menu MODÈLE : « gratuit » (Ollama ou Hermes) et « claude » (Claude Code)
        "gratuit": {
            "gemma": {"nom": "Gemma 3 4B", "desc": "sur ton PC · marche sans Internet", "ollama": "gemma3:4b"},
            "qwen": {"nom": "Qwen Coder 7B", "desc": "sur ton PC · commandes et code, plus lent", "ollama": "qwen2.5-coder:7b"},
        },
        "claude": {
            "opus": {"nom": "Opus", "desc": "le plus fort · code, analyse"},
            "sonnet": {"nom": "Sonnet", "desc": "rapide et solide · le bon choix au quotidien"},
            "haiku": {"nom": "Haiku", "desc": "le plus rapide · consomme le moins"},
        },
    },
}


def lire_config():
    c = json.loads(json.dumps(DEFAUT))
    try:
        perso = json.load(open(FICHIER_CONFIG))
        for k, v in perso.items():
            if isinstance(v, dict) and isinstance(c.get(k), dict) and k != "modeles": c[k].update(v)
            else: c[k] = v
    except FileNotFoundError:
        pass
    except Exception as e:
        print("config.json illisible :", e, file=sys.stderr)
    return c
CONFIG = lire_config()
NOM = CONFIG["nom"]
chemin = lambda p: os.path.expanduser(p) if p else ""
# les modèles : groupe « hermes » dans l'état (nom historique) = la colonne GRATUIT du menu
MODELES = {"hermes": CONFIG["modeles"].get("gratuit", {}), "claude": CONFIG["modeles"].get("claude", {}) if shutil.which("claude") else {}}
EFFORTS = {"low": "bas", "medium": "moyen", "high": "haut", "xhigh": "très haut"}


def couleur_cava():
    """couleur d'accent : celle de la config, ou « auto » = la couleur la plus vive du dégradé de Cava."""
    c = CONFIG.get("couleur") or "auto"
    if c != "auto": return c
    try:   # la couleur la plus vive du dégradé de Cava (lignes commentées ignorées)
        import colorsys
        meilleure = None
        for l in open(os.path.expanduser("~/.config/cava/config"), errors="replace"):
            m = re.match(r"\s*gradient_color_\d+\s*=\s*['\"]?#([0-9a-fA-F]{6})", l)
            if not m: continue
            rgb = tuple(int(m.group(1)[i:i + 2], 16) / 255 for i in (0, 2, 4))
            _, sa, v = colorsys.rgb_to_hsv(*rgb)
            if v >= 0.35 and sa >= 0.25 and (meilleure is None or sa * v > meilleure[0]): meilleure = (sa * v, "#" + m.group(1).lower())
        if meilleure: return meilleure[1]
    except Exception:
        pass
    return "#33a8b3"
