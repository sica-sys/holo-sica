"""Mémoire de Holo : ce qui est gardé, rangé par sujet pour le graphe, et de quoi en effacer juste un morceau.

Trois endroits gardent quelque chose :
- l'état de Holo (« journal » = conversation en cours, « archives » = les anciennes) ;
- les notes que Hermes écrit lui-même (~/.hermes/memories), relues avant chaque réponse ;
- la copie que Hermes fait de chaque question posée depuis Holo (~/.hermes/state.db) : on l'efface aussi, sinon rien n'est vraiment oublié."""
import fcntl, hashlib, os, re, sqlite3, subprocess, sys, tempfile, time, unicodedata

import fichiers

MAX_MESSAGES, MAX_CONVERSATIONS = 2000, 1000   # par conversation, et en tout (100 messages = environ 50 Ko)
HERMES = os.path.expanduser(os.environ.get("HERMES_HOME", "~/.hermes"))
FICHIERS, COUPE = ("USER.md", "MEMORY.md"), "\n§\n"
LIMITES = {"USER.md": ("user_char_limit", 1375, "sur toi"), "MEMORY.md": ("memory_char_limit", 2200, "sur tes projets")}   # réglage de Hermes, valeur habituelle, nom affiché

SUJETS = {   # sujet → mots qui le trahissent, sans accents ; on peut en ajouter dans config.json, rubrique « sujets »
    "Linux": r"linux|terminal|commande|kitty|hyprland|waybar|paquet|\bbash|\bzsh|neovim|ubuntu|debian|fedora|\barch\b",
    "Cyber": r"cyber|pentest|tryhackme|faille|mots? de passe|chiffre(r|ment)|\bhack|securite|\bkali|virus|pare-?feu",
    "Réseau": r"reseau|\bwi-?fi|bluetooth|\btcp|\bdns\b|\bip\b|routeur|ethernet|\bports?\b",
    "Code": r"python|javascript|\bhtml|\bcss\b|\bcode\b|programm|\bscripts?\b|fonctions?\b",
    "GitHub": r"\bgit\b|github|depot|commit",
    "Formation": r"formation|\bcours\b|exercice|revis(er|ion)|\banki|soutenance|\bexam|diplome",
    "Langues": r"grammaire|orthographe|anglais|tradui|traduc|conjugaison",
    "Emploi": r"\bcv\b|candidature|emploi|\bstage|alternance|entretien",
    "Notes": r"\bnotes?\b|logseq|obsidian|carnet",
    "Agenda": r"agenda|rendez-vous|\brdv\b|calendrier|planning",
    "Pomodoro": r"pomodor|minuteur",
    "Météo": r"meteo|pluie|temperature|degres|soleil",
    "Écran": r"\becran|\bfe?ne?tre|\bpage\b|tu voi[st]?\b",
    "PC": r"processeur|memoire|\bram\b|disque|batterie|ordinateur|\bpc\b",
    "Musique": r"musique|spotify|chanson|album|playlist",
    "Vidéo": r"\bvideo|\bfilm|\bserie|youtube|tiktok|\bsaison",
    "Jeux": r"\bjeux?\b|manette|console de jeu|\bps5\b",
    "IA": r"\bia\b|claude|hermes|\bholo\b|modele|ollama|\bgpt",
    "Sorties": r"\bparis\b|musee|restaurant|voyage|\btrain\b|metro",
    "Humour": r"blague|\bdrole",
}


def ident(*morceaux): return hashlib.sha1("|".join(map(str, morceaux)).encode()).hexdigest()[:12]
def plat(t): return unicodedata.normalize("NFD", t.lower()).encode("ascii", "ignore").decode()


# ---------- lire ----------
def ajouter_sujets(perso):
    for nom, mots in (perso or {}).items(): SUJETS[nom] = "|".join(x for x in (SUJETS.get(nom), plat(str(mots))) if x)

def sujets(question, reponse=""):
    q, r = plat(question), plat(reponse)
    l = [s for s, m in SUJETS.items() if re.search(m, q)][:3]
    if l: return l
    n = {s: len(re.findall(m, r)) for s, m in SUJETS.items()}   # la question ne dit rien : la réponse, si elle insiste
    return sorted((s for s in n if n[s] >= 2), key=lambda s: -n[s])[:2]

def echanges(journal):
    """découpe une conversation en (début, fin, question, réponse)."""
    debuts = [i for i, m in enumerate(journal) if m["qui"] == "TOI"]
    for i, f in zip(debuts, debuts[1:] + [len(journal)]):
        yield i, f, journal[i], "\n".join(m["texte"] for m in journal[i + 1:f])

def conversations(etat):
    """[(identifiant, conversation)], la plus récente d'abord ; celle en cours s'appelle « courante »."""
    l = [(ident(a["date"], a["titre"]), a) for a in reversed(etat["archives"])]
    return ([("courante", {"journal": etat["journal"], "date": "", "titre": ""})] if etat["journal"] else []) + l

def id_question(conv, m): return ident(conv, m.get("heure"), m["texte"])

def titre_de(journal): return next((m["texte"] for m in journal if m["qui"] == "TOI"), journal[0]["texte"])[:70]

def lire_notes(fichier):
    try: return [n.strip() for n in open(os.path.join(HERMES, "memories", fichier), encoding="utf-8").read().split(COUPE) if n.strip()]
    except OSError: return []

def place(etat):
    """place prise, en pourcentage : les conversations de Holo, et les notes de Hermes (il compte les caractères, fichier par fichier)."""
    try: reglages = open(os.path.join(HERMES, "config.yaml"), encoding="utf-8").read()
    except OSError: reglages = ""
    pris, total, detail = 0, 0, []
    for f, (cle, defaut, nom) in LIMITES.items():
        m = re.search(rf"^\s+{cle}:\s*(\d+)", reglages, re.M); limite = int(m.group(1)) if m and int(m.group(1)) else defaut
        n = len(COUPE.join(lire_notes(f))); pris += n; total += limite; detail.append({"nom": nom, "p": round(100 * n / limite)})
    return {"holo": round(100 * len(conversations(etat)) / MAX_CONVERSATIONS, 1), "max": MAX_CONVERSATIONS, "hermes": round(100 * pris / total), "detail": detail}

def donnees(etat):
    questions, convs = [], []
    for cid, c in conversations(etat):
        n, avant = 0, []
        for _, _, m, r in echanges(c["journal"]):
            s = sujets(m["texte"], r) or avant; avant = s; n += 1   # « un autre », « lance-le » : même sujet que la question d'avant
            questions.append({"id": id_question(cid, m), "q": m["texte"], "r": r, "sujets": s, "conv": cid, "heure": m.get("heure", "")[:5], "date": c["date"][:5]})
        convs.append({"id": cid, "titre": c["titre"] or titre_de(c["journal"]), "date": c["date"], "n": len(c["journal"]), "questions": n})
    notes = [{"id": ident(f, t), "titre": re.split(r"[.:;(\n]", t)[0].strip()[:60] or t[:60], "texte": t, "sujets": sujets(t)} for f in FICHIERS for t in lire_notes(f)]
    return {"questions": questions, "notes": notes, "conversations": convs, "place": place(etat)}


# ---------- effacer ----------
def oublier(etat, ids_questions, ids_conversations):
    """enlève des questions (avec leur réponse) et des conversations de l'état ; rend les questions enlevées et si la conversation en cours a changé."""
    parties, garde, courante = [], [], False
    for cid, c in conversations(etat):
        j = c["journal"]
        if cid in ids_conversations: enleve = set(range(len(j))); parties += [m for m in j if m["qui"] == "TOI"]
        else:
            enleve = set()
            for i, f, m, _ in echanges(j):
                if id_question(cid, m) in ids_questions: enleve |= set(range(i, f)); parties.append(m)
        reste = [m for i, m in enumerate(j) if i not in enleve]
        if cid == "courante":
            if enleve: etat["journal"], etat["claude"], courante = reste, None, True   # Claude ne doit pas reprendre un fil qui contient encore la question
        elif reste:
            if enleve: c.update(journal=reste, titre=titre_de(reste), claude=None)   # le titre venait peut-être de la question effacée
            garde.append(c)
    etat["archives"] = garde[::-1]
    return parties, courante

def oublier_notes(ids):
    """réécrit les notes de Hermes sans celles-là, avec le même verrou que lui ; rend le nombre de notes enlevées."""
    n = 0
    for f in FICHIERS:
        chemin = os.path.join(HERMES, "memories", f)
        if not any(ident(f, t) in ids for t in lire_notes(f)): continue
        with open(os.open(chemin + ".lock", os.O_RDWR | os.O_CREAT, 0o600), "w") as verrou:
            for _ in range(30):
                try: fcntl.flock(verrou, fcntl.LOCK_EX | fcntl.LOCK_NB); break
                except OSError: time.sleep(0.1)
            else: raise RuntimeError("Hermes utilise ses notes, réessaie")
            l = lire_notes(f); reste = [t for t in l if ident(f, t) not in ids]; n += len(l) - len(reste)
            d, tmp = tempfile.mkstemp(dir=os.path.dirname(chemin), prefix=".mem_")
            with os.fdopen(d, "w", encoding="utf-8") as s: s.write(COUPE.join(reste))
            os.chmod(tmp, os.stat(chemin).st_mode & 0o777); os.replace(tmp, chemin)
    return n

def copies_hermes(questions, noms):
    """identifiants des copies gardées par Hermes où ces questions apparaissent (posées, ou rappelées dans la suite de la conversation)."""
    base = os.path.join(HERMES, "state.db")
    if not questions or not os.path.exists(base): return []
    cles = [f"{n} : {t}" for m in questions for t in {m["texte"], fichiers.sans_chemin(m), fichiers.sans_chemin(m, False)} for n in noms]   # la question telle qu'elle a pu être envoyée
    try:
        d = sqlite3.connect(f"file:{base}?mode=ro", uri=True, timeout=5)
        l = d.execute("select s.id, m.content from sessions s join messages m on m.session_id = s.id where s.source = 'oneshot' and m.role = 'user'").fetchall(); d.close()
    except sqlite3.Error: return []
    return sorted({i for i, t in l if t and any(t.rstrip().endswith("\n" + c.rstrip()) or "\n" + c + "\n" in t for c in cles)})

def effacer_copies(ids):
    """la commande de Hermes prend environ 3 s par copie : elle continue seule, même si Holo est fermé."""
    if ids: subprocess.Popen([sys.executable, os.path.abspath(__file__), *ids], start_new_session=True, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


if __name__ == "__main__":
    os.nice(15)
    for i in sys.argv[1:]: subprocess.run(["hermes", "sessions", "delete", "--yes", i], stdin=subprocess.DEVNULL, timeout=60)
