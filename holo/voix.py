"""La voix de Holo : choisit une voix (Voicebox ou Piper), transforme les phrases en son, puis les donne au lecteur (lecteur_voix.py)."""
import glob, json, os, queue, re, shutil, subprocess, threading, time, urllib.request

from config import ICI, CONFIG, chemin
from lecteur_voix import Lecteur

API = CONFIG["voicebox"].rstrip("/")


def appel(meth, chemin, corps=None, delai=10):
    req = urllib.request.Request(API + chemin, method=meth, data=json.dumps(corps).encode() if corps is not None else None,
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=delai) as r:
        return r.read()


def python_piper():
    """le Python où Piper est installé : celui de la config, sinon ~/.local/opt/piper, sinon celui de la commande « piper »."""
    c = chemin(CONFIG["piper"].get("python")) or os.path.expanduser("~/.local/opt/piper/bin/python")
    if os.access(c, os.X_OK): return c
    try:
        l = open(os.path.realpath(shutil.which("piper") or ""), errors="replace").readline()
        c = l[2:].strip().split(" ")[0] if l.startswith("#!") else ""
        return c if os.access(c, os.X_OK) else ""
    except Exception:
        return ""


def profils_piper():
    """les voix Piper de ta langue trouvées dans le dossier ; « voix » dans la config permet d'en choisir certaines et de les renommer."""
    conf, l = CONFIG["piper"], {}
    if not python_piper(): return []
    for f in sorted(glob.glob(os.path.join(chemin(conf.get("dossier")), CONFIG["langue"] + "_*.onnx"))):
        base = os.path.basename(f)[:-5]
        try: qui = json.load(open(f + ".json")).get("speaker_id_map") or {}
        except Exception: continue
        if len(qui) > 1: l.update({f"{base}#{n}": {"name": nom.capitalize(), "piper": f, "locuteur": n} for nom, n in qui.items()})
        else: l[base] = {"name": base.split("-")[1].capitalize() if "-" in base else base, "piper": f, "locuteur": None}
    choix = conf.get("voix") or {k: v["name"] for k, v in l.items()}
    return [dict(l[k], id="piper:" + k, name=nom) for k, nom in choix.items() if k in l]


SOURCE = "La source est écrite dans le journal."   # dit à la place d'une ligne « Source : https://… »


def pour_la_voix(t):
    """enlève ce qui ne se lit pas : blocs de code, liens, symboles markdown."""
    t = re.sub(r"```.*?```", " (le code est dans la fiche) ", t, flags=re.S)
    t = re.sub(r"https?://\S+", "le lien", t)
    t = re.sub(r"[`*_#>|]", "", t)
    return re.sub(r"\s+", " ", t).strip()


class Voix:
    def preparer_voix(self):
        self.file_voix = queue.Queue()
        self.profils = []
        self.attente = 0                   # morceaux de voix en cours de fabrication
        self.lecteur = Lecteur(self.envoyer)   # joue la voix (lecteur_voix.py)
        self.piper, self.verrou_piper = None, threading.Lock()   # service des voix Piper
        self.verrou = threading.RLock()    # protège la file des phrases et les sons gardés
        # la voix de la dernière réponse est gardée : RÉPÉTER la rejoue tout de suite
        self.sons, self.sons_tour, self.sons_texte, self.sons_voix, self.sons_complets = [], -1, None, None, False
        self.source_dite = -1              # numéro de la demande où « la source est écrite… » a déjà été dit
        # voix fluide : les phrases s'accumulent pendant que Voicebox travaille, puis partent en un seul morceau ;
        # la lecture ne démarre que quand assez de son est prêt pour ne plus jamais s'arrêter
        self.phrases = []                  # phrases en attente (tour, texte)
        self.signal_voix = threading.Event()
        self.son_pret = 0.0                # secondes de son déjà fabriquées pour la demande en cours
        self.premier_son = 0               # heure du premier morceau prêt
        self.demarre = -1                  # numéro de la demande dont la lecture a commencé
        self.vitesses = {}                 # appris au fil des réponses, pour chaque voix : caractères par seconde de son, temps de fabrication / durée
        self.fini = -1                     # numéro de la dernière demande dont le texte est complet
        threading.Thread(target=self.travail_voix, daemon=True).start()

    def charger_profils(self, essais=3):
        """les voix de Voicebox (s'il est ouvert), puis celles de Piper. Voicebox peut tarder quand il fabrique déjà une phrase : 3 essais avant de dire qu'il est fermé."""
        piper = profils_piper(); voicebox = []
        if piper and not self.profils: self.profils = piper; self.annoncer_profil()   # Piper est prêt tout de suite
        for essai in range(essais):
            try:
                voicebox = json.loads(appel("GET", "/profiles", delai=15)); break
            except Exception:
                if essai + 1 < essais: time.sleep(2)
        self.profils = voicebox + piper; self.annoncer_profil()

    def annoncer_profil(self):
        p = self.profil_actuel()
        self.envoyer(type="profil", nom=self.nom_profil(p) if p else "Voicebox fermé", ok=bool(p))
        if p and p.get("piper"): threading.Thread(target=lambda: self.piper_son(p, ""), daemon=True).start()   # charge la voix d'avance

    def profil_actuel(self):
        """la voix choisie ; si elle n'est pas disponible (Voicebox fermé), la première voix Piper. Le choix enregistré n'est pas modifié."""
        return next((p for p in self.profils if p["id"] == self.etat["profil"]), None) or next((p for p in self.profils if p.get("piper")), None) or (self.profils[0] if self.profils else None)

    def piper_son(self, p, texte):
        """demande une phrase au service Piper (piper_voix.py), lancé au premier besoin puis gardé ouvert."""
        with self.verrou_piper:
            if not self.piper or self.piper.poll() is not None:
                self.piper = subprocess.Popen([python_piper(), os.path.join(ICI, "piper_voix.py")], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
            self.piper.stdin.write((json.dumps({"modele": p["piper"], "locuteur": p["locuteur"], "texte": texte}) + "\n").encode()); self.piper.stdin.flush()
            tete = self.piper.stdout.readline().decode(errors="replace").strip().split(" ", 1)
            if not tete[0]: raise RuntimeError("Piper s'est arrêté")
            if len(tete) > 1: raise RuntimeError("Piper : " + tete[1])
            return self.piper.stdout.read(int(tete[0]))

    def nom_profil(self, p):
        if not p: return "aucune"
        if p.get("piper"): return p["name"]
        lent = (p.get("default_engine") or "qwen") != "kokoro"
        return p["name"] + (" (lente)" if lent else "")

    def changer_profil(self):
        if not self.profils:
            threading.Thread(target=self.charger_profils, daemon=True).start(); return
        ids = [p["id"] for p in self.profils]
        actuel = (self.profil_actuel() or {}).get("id")
        self.etat["profil"] = ids[(ids.index(actuel) + 1) % len(ids)] if actuel in ids else ids[0]; self.sauver()
        self.annoncer_profil()

    def vider_voix(self):
        with self.verrou: self.phrases = []
        self.attente = 0
        self.lecteur.taire(); self.envoyer(type="taire")

    def dire(self, phrase, tour):
        if not self.etat["voix"]: return
        for i, bout in enumerate(re.split(r"(?im)^\W*(?:sources?\b[^\n]*https?://[^\n]*|https?://\S+|sources?\W*)$", phrase)):   # une adresse ne se lit pas à voix haute
            if i and self.source_dite != tour:
                self.source_dite = tour
                with self.verrou: self.phrases.append((tour, SOURCE))
            bout = pour_la_voix(bout)
            if len(re.sub(r"\W", "", bout)) > 1:
                with self.verrou: self.phrases.append((tour, bout))
        self.signal_voix.set()

    def nouveaux_sons(self, tour, texte=None):
        with self.verrou:
            self.sons, self.sons_tour, self.sons_texte, self.sons_voix, self.sons_complets = [], tour, texte, (self.profil_actuel() or {}).get("id"), False

    def voix_finie(self, tour):
        if tour == self.tour and self.fini == tour and self.attente <= 0 and not self.phrases:
            with self.verrou:
                self.lancer_lecture(tour, force=True)
                if tour == self.sons_tour and self.sons: self.sons_complets = True
                self.lecteur.terminer()

    def lancer_lecture(self, tour, force=False):
        """démarre la lecture quand le son prêt suffit à couvrir le temps de fabrication du reste (ou après 15 s d'attente)."""
        if tour != self.tour or self.demarre == tour or self.son_pret <= 0: return
        restant = sum(len(t) for n, t in self.phrases if n == tour) + self.en_cours
        v = self.vitesse(self.profil_actuel())
        reste_a_fabriquer = restant / v["car_s"] * v["rapport"]
        if force or (self.fini == tour and self.son_pret >= reste_a_fabriquer) or time.time() - self.premier_son > 15:
            self.demarre = tour; self.lecteur.demarrer()

    def vitesse(self, p):
        p = p or {}
        return self.vitesses.setdefault(p.get("id"), {"car_s": 16.0, "rapport": 0.3 if p.get("piper") else 1.45})

    def travail_voix(self):
        self.en_cours = 0
        while True:
            self.signal_voix.wait(); self.signal_voix.clear()
            while True:
                with self.verrou:   # STOP peut vider la file à tout moment
                    while self.phrases and (self.phrases[0][0] != self.tour or not self.etat["voix"]): self.phrases.pop(0)
                    if not self.phrases: break
                    tour, morceau = self.phrases[0][0], []
                    while self.phrases and self.phrases[0][0] == tour and (not morceau or SOURCE not in (morceau[0], self.phrases[0][1]) and len(" ".join(morceau)) + len(self.phrases[0][1]) < 240):
                        morceau.append(self.phrases.pop(0)[1])
                    texte = " ".join(morceau); self.attente += 1; self.en_cours = len(texte)
                try:
                    self.dire_maintenant(tour, texte)
                finally:
                    self.attente = max(0, self.attente - 1); self.en_cours = 0
                    self.lancer_lecture(tour); self.voix_finie(tour)

    def dire_maintenant(self, tour, phrase):
        p = self.profil_actuel() or {}
        corps = {"profile_id": p.get("id") or self.etat["profil"], "text": phrase, "language": CONFIG["langue"]}
        eng = p.get("default_engine")
        if eng and eng != "kokoro":
            corps.update(engine=eng, model_size="0.6B")
        if p.get("effects_chain"): corps["effects_chain"] = p["effects_chain"]   # effets de la voix (ex. plus aigu + robot), sinon voix « nue »
        m = re.search(r"consigne\s*:\s*(.+)", p.get("description") or "", re.I)   # ton des voix Qwen (ex. Homme posé : « voix grave, calme et posée »)
        if m and eng in ("qwen_custom_voice", "qwen_voice_design"): corps["instruct"] = m.group(1).strip()
        try:
            debut = time.time()
            if p.get("piper"): wav = self.piper_son(p, phrase)
            else:
                try: wav = appel("POST", "/generate/stream", corps, delai=300)
                except urllib.error.HTTPError: raise
                except (urllib.error.URLError, ConnectionError):   # Voicebox vient d'être fermé : Piper prend la suite
                    self.profils = profils_piper(); p = self.profil_actuel()
                    if not p: raise
                    self.annoncer_profil(); debut = time.time(); wav = self.piper_son(p, phrase)
            duree = max(0.3, (len(wav) - 44) / 48000.0)
            try:
                import io, wave
                with wave.open(io.BytesIO(wav)) as w: duree = w.getnframes() / w.getframerate()
            except Exception:
                pass
            v = self.vitesse(p)   # apprentissage doux de la vitesse de la voix choisie
            v["car_s"] = 0.7 * v["car_s"] + 0.3 * (len(phrase) / duree)
            v["rapport"] = 0.7 * v["rapport"] + 0.3 * ((time.time() - debut) / duree)
            if tour == self.tour:
                if self.son_pret == 0: self.premier_son = time.time()
                self.son_pret += duree
            if not self.profils: threading.Thread(target=self.charger_profils, daemon=True).start()   # la voix marche : on corrige « fermé »
            son = (wav, 0.45 if phrase == SOURCE else 0)   # petit silence avant la dernière phrase
            with self.verrou:
                if tour == self.sons_tour: self.sons.append(son)
                if tour == self.tour and self.etat["voix"]: self.lecteur.ajouter(*son)
        except Exception as e:
            if tour == self.sons_tour: self.sons_tour = -1   # il manque un morceau : RÉPÉTER refabriquera tout
            self.envoyer(type="sys", texte="voix indisponible : " + str(e)[:60])

    def repeter(self):
        """redit la dernière réponse à voix haute (sans redemander à l'IA)."""
        der = next((m for m in reversed(self.etat["journal"]) if m["qui"] != "TOI" and not m.get("erreur")), None)
        if not der: return self.envoyer(type="sys", texte="rien à répéter")
        with self.verrou:
            meme = self.sons_texte == der["texte"] and self.sons_voix == (self.profil_actuel() or {}).get("id")
            en_cours = self.sons_tour == self.tour == self.fini and (bool(self.phrases) or self.attente > 0)
            if meme and en_cours and self.demarre != self.tour:   # la voix se fabrique encore : surtout ne pas tout recommencer
                return self.envoyer(type="sys", texte="la voix arrive…")
            if meme and self.sons and (en_cours or self.sons_complets):   # déjà fabriquée : on la rejoue tout de suite (la suite éventuelle arrive derrière)
                if self.proc and self.proc.poll() is None: self.arreter(silence=True)
                self.lecteur.taire(); self.envoyer(type="repeter")
                for s in self.sons: self.lecteur.ajouter(*s)
                if self.sons_complets: self.lecteur.terminer()
                else: self.lecteur.demarrer()
                return
        self.arreter(silence=True)
        self.tour += 1; tour = self.tour; self.son_pret, self.premier_son = 0.0, 0
        self.nouveaux_sons(tour, der["texte"]); self.envoyer(type="repeter")
        for ph in re.split(r"(?<=[.!?…])\s+|\n+", der["texte"]): self.dire(ph, tour)
        self.fini = tour; self.voix_finie(tour)
