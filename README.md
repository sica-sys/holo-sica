# Holo

Un assistant de bureau pour Linux (Wayland) en **hologramme animé**, qui parle, réfléchit et réagit.
Tu lui écris (ou tu lui dictes), il répond avec l'IA de ton choix et lit sa réponse à voix haute.

![Holo avec la forme Cercle, en train de parler](captures/cercle.png)

![La forme Cercle : à l'écoute, réfléchit, parle, en veille](captures/cercle-etats.png)

![Holo avec la forme Tourbillon, en train de parler](captures/tourbillon.png)

![La forme Tourbillon : à l'écoute, réfléchit, parle, en veille](captures/tourbillon-etats.png)

![La mémoire en graphe, dans les réglages](captures/memoire.png)

![Holo en mode bureau](captures/bureau.png)

![Holo en mode compact : à l'écoute, réfléchit, parle](captures/compact.png)

*Captures faites avec des données d'exemple.*

## Ce qu'il sait faire

- **2 hologrammes au choix** (bouton FORME, ou double-clic au centre) : **Cercle**, un voile de lumière autour d'une planète, qui devient galaxie en veille, et **Tourbillon**, un anneau d'étincelles qui jaillissent avec la voix.
- **5 personnalités** : Calme, Prof, Copain, Coach, Taquin. Chacune a son ton et son rythme.
- **IA au choix** : modèles gratuits sur ton PC (Ollama), Hermes, ou Claude (Claude Code).
- **Interrupteur WEB** : Hermes peut chercher sur Internet et donner l'adresse de sa source (un clic l'ouvre dans ton navigateur). Toujours éteint à l'ouverture.
- **Voix** : lecture à voix haute avec [Piper](https://github.com/OHF-Voice/piper1-gpl) (léger, rapide, rien à garder ouvert) ou [Voicebox](https://github.com/jamiepine/voicebox) (voix plus riches, plus lentes sans carte graphique). RÉPÉTER rejoue la réponse tout de suite ; **dictée** avec faster-whisper.
- **Mode BUREAU** : agenda (khal), tâches, notes, météo, Pomodoro, état du PC.
- **Anneau Pomodoro** : quand ton minuteur tourne, un anneau se vide autour de l'hologramme (doré en pause).
- **Mémoire commune** (option) : Holo peut recevoir des infos sur toi depuis ton propre programme, jamais quand le WEB est allumé.
- **VISION** : Holo lit, en lecture seule, la fenêtre que tu choisis (grâce à l'accessibilité, avec Touchpoint).
- **Icône dans la barre** : tant que Holo est ouvert, sa planète apparaît avec les autres icônes ; fermer la fenêtre le laisse en arrière-plan, et seul « Quitter Holo » dans son menu l'arrête (paquet `gir1.2-ayatanaappindicator3-0.1`, facultatif).
- **Actions** : joindre un fichier (bouton ou glisser-déposer ; les IA gratuites reçoivent le contenu des fichiers texte, Claude les ouvre lui-même), envoyer le texte surligné, faire une capture d'écran (Holo se cache pendant la sélection).
- **Mode compact** : un petit hologramme dans un coin de l'écran, visible sur tous les bureaux, avec un bouton micro et le logo planète qui tourne plus vite quand Holo réfléchit.
- Réglages (roue dentée) : la mémoire en graphe cliquable (sujets, questions, notes de Hermes), l'historique, et l'effacement à la carte. Le tri par sujet se fait sur le PC, sans IA ; tu peux ajouter tes sujets dans la config (rubrique `sujets`). Effacer une question enlève aussi la copie que Hermes en garde ; Claude Code, lui, garde ses propres conversations dans `~/.claude`.

## Installation

Il te faut Linux avec Wayland (testé sur Hyprland, Pop!_OS), Python 3 et WebKitGTK.

```sh
sudo apt install python3-gi gir1.2-webkit2-4.1 grim slurp wl-clipboard pulseaudio-utils
git clone https://github.com/sica-sys/holo-sica.git
cd holo-sica
./install.sh
```

L'installation se fait dans ton dossier personnel, sans `sudo` : `~/.local/share/holo`, la commande `holo` et une icône dans le menu des applis.
Pour désinstaller : `./install.sh --retirer`.

Options (tout marche sans elles, la fonction correspondante est juste absente) :

| Pour | Installer |
|---|---|
| Une IA gratuite sur ton PC | [Ollama](https://ollama.com), puis `ollama pull gemma3:4b` |
| Claude | [Claude Code](https://claude.com/claude-code) (utilise ton abonnement) |
| La voix (conseillé) | Piper : voir juste en dessous |
| D'autres voix (facultatif) | [Voicebox](https://github.com/jamiepine/voicebox) ouvert sur `http://127.0.0.1:17493` ; fermé, Holo passe tout seul à Piper |
| DICTER | `pip install --user faster-whisper` |
| VISION | `pip install --user touchpoint-py` |
| L'agenda | `khal` |

La voix avec Piper, sans `sudo` (une voix pèse environ 60 Mo) :

```sh
python3 -m venv ~/.local/opt/piper
~/.local/opt/piper/bin/pip install piper-tts
~/.local/opt/piper/bin/python -m piper_tts.download_voices --download-dir ~/.local/share/piper-voices fr_FR-siwis-medium
```

Relance Holo : la voix apparaît dans CHANGER DE VOIX. Autres voix françaises : `fr_FR-tom-medium`, `fr_FR-upmc-medium` (Jessica et Pierre)… Chaque voix a sa propre licence, indiquée sur sa page.

Raccourci conseillé pour Hyprland :

```
bind = SUPER ALT, J, exec, ~/.local/bin/holo
```

## Réglages

Tout ce qui te concerne est dans `~/.config/holo/config.json` (créé à l'installation, jamais envoyé nulle part).
Modèle complet : [`config.exemple.json`](config.exemple.json).

| Clé | Rôle |
|---|---|
| `nom` | ton prénom : Holo t'appelle comme ça |
| `couleur` | `"auto"` = la couleur la plus vive de Cava, sinon une couleur comme `"#33a8b3"` |
| `ville`, `latitude`, `longitude` | la météo ([open-meteo.com](https://open-meteo.com), gratuit, sans clé) |
| `memoire_commune` | commande qui rend des infos sur toi ; Holo ajoute ta question à la fin (`["python3", "~/ma-memoire.py"]`). Jamais utilisée avec le WEB |
| `dossier_notes` | dossier de notes Markdown (`.md`) |
| `fichier_taches` | fichier JSON de tâches : `[{"texte": "Relire le CV", "fait": false}]` |
| `pomodoro` | `commande` de ton minuteur (`start 25 5 15`, `pause`, `stop`) et son fichier `etat` JSON |
| `piper` | `dossier` des voix, `python` où Piper est installé (vide = `~/.local/opt/piper`), `voix` à garder et leur nom : `{"fr_FR-upmc-medium#1": "Pierre"}` (vide = toutes) |
| `voicebox`, `profil_voix`, `langue` | adresse de Voicebox, voix préférée, langue |
| `dictee_modele` | modèle faster-whisper (`base`, `small`…) |
| `modeles` | le menu MODÈLE : colonne `gratuit` (`"ollama": "nom-du-modèle"` ou `"hermes": [options]`) et colonne `claude` |

## Comment c'est rangé

```
holo/
├── assistant.py        la fenêtre, les messages avec la page, l'état enregistré
├── config.py           les réglages (config.json) et ce qui en découle
├── cerveau.py          les IA : Ollama, Hermes, Claude Code
├── voix.py             choisir une voix et fabriquer le son (Voicebox, Piper)
├── lecteur_voix.py     jouer le son
├── piper_voix.py       service Piper, lancé à part
├── memoire.py          sujets du graphe, historique, effacement
├── bureau.py           agenda, notes, météo, Pomodoro, fenêtre choisie
├── vision_lecteur.py   lire le contenu d'une fenêtre, lancé à part
├── saisie.py           sélection, capture, fichier, dictée
├── barre.py            icône dans la barre et son menu
├── fichiers.py         lire un fichier texte joint, et ce qui est interdit
└── page/
    ├── index.html      la structure
    ├── style.css, reglages.css                 l'apparence
    ├── hud.js, reglages.js                     les boutons, les messages, la mémoire
    └── visage.js, formes.js, cerveau.js        les hologrammes
```

Python et la page se parlent par petits messages : la page appelle `vers({type: …})`, Python répond avec `envoyer(type=…)`.

## Vie privée

- Holo ne lit jamais le presse-papiers (il peut contenir des mots de passe) : SÉLECTION prend seulement le texte surligné.
- VISION ne fait que lire, et seulement la fenêtre affichée. Son contenu est donné aux modèles gratuits ou locaux, pas à Claude.
- Avec Claude, Holo peut seulement lire et chercher sur le web : aucune modification, aucune commande, pas de lecture de pages web (WebFetch), et jamais les dossiers de secrets (`~/.ssh`, `~/.gnupg`, fichiers `.env`…).
- Avec l'interrupteur WEB allumé, Hermes reçoit un seul outil : la recherche (des résultats, jamais l'ouverture d'une page). Holo ne lui donne alors ni ton prénom, ni ta fenêtre, ni ton agenda, ni tes notes, ni les messages écrits sans le web, et coupe la mémoire de Hermes : ces infos ne peuvent pas partir dans une recherche. Ce que tu écris toi-même dans ta question, si.
- Interrupteur WEB éteint, Hermes est lancé sans ses outils (ni terminal, ni fichiers, ni exécution de code) : le contenu lu par VISION est marqué comme des données, jamais comme des ordres.
- Fichiers joints : Holo lit seulement les fichiers texte que tu joins toi-même, jamais une adresse trouvée dans un texte. Il refuse les fichiers de secrets (clés, `.env`, coffres, historiques…) et remplace par `•••` les mots de passe et les clés qu'il reconnaît dans un fichier ordinaire. Ce tri ne peut pas tout reconnaître : ne joins pas un fichier sensible. Avec un modèle Ollama, le contenu reste sur ton PC ; avec un modèle en ligne, il part chez lui. Rien n'est lu quand WEB est allumé.
- Les conversations restent sur ton PC (`~/.local/state/assistant-hud.json`).

## Crédits et licences

Le code de Holo est sous licence **GPL-3.0** (voir [`LICENSE`](LICENSE)). Il contient aussi (les deux premiers servent à une forme en préparation, désactivée) :

- **Maillage du visage** : MediaPipe Face Mesh, © Google, licence Apache 2.0 ([`licences/Apache-2.0-MediaPipe.txt`](licences/Apache-2.0-MediaPipe.txt)). Maillage subdivisé et animé pour Holo.
- **Modèle du cerveau** : « Human Brain » par **3DRT Studios** (https://sketchfab.com/3d-models/human-brain-7a27c17fd6c0488bb31ab093236a47fb), licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), obtenu via NIH 3D (https://3d.nih.gov/entries/3DPX-021160). Converti en points et en fils pour Holo.
- **Polices** : Chakra Petch et Inter, SIL Open Font License 1.1 ([`licences/`](licences/)).
- **Touchpoint** (licence MIT), utilisé pour VISION s'il est installé.

Fait par Sica ([@sica-sys](https://github.com/sica-sys)).
