# Holo

Un assistant de bureau pour Linux (Wayland) avec un **visage holographique en 3D** qui parle, réfléchit et réagit.
Tu lui écris (ou tu lui dictes), il répond avec l'IA de ton choix et lit sa réponse à voix haute.

![Holo en conversation](captures/conversation.png)

![Holo en mode bureau](captures/bureau.png)

![Holo en mode compact : à l'écoute, réfléchit, parle](captures/compact.png)

*Captures faites avec des données d'exemple.*

## Ce qu'il sait faire

- **Visage 3D** : maillage de 1 833 points (d'après MediaPipe), 8 émotions façon FACS, regard qui suit la souris, bouche qui bouge avec la voix.
- **Cerveau holographique** : un vrai modèle de cerveau en points lumineux, qui « respire » lentement ; des neurones s'allument comme un graphe quand il réfléchit.
- **5 personnalités** : Calme, Prof, Copain, Coach, Taquin. Chacune a son ton et ses propres mouvements de tête.
- **IA au choix** : modèles gratuits sur ton PC (Ollama), Hermes, ou Claude (Claude Code).
- **Voix** : lecture à voix haute avec [Voicebox](https://github.com/jamiepine/voicebox) ; **dictée** avec faster-whisper.
- **Mode BUREAU** : agenda (khal), tâches, notes, météo, Pomodoro, état du PC.
- **VISION** : Holo lit, en lecture seule, la fenêtre que tu choisis (grâce à l'accessibilité, avec Touchpoint).
- **Actions** : joindre un fichier, envoyer le texte surligné, faire une capture d'écran (Holo se cache pendant la sélection).
- **Mode compact** : une petite tête dans un coin de l'écran, visible sur tous les bureaux, avec un bouton micro et le logo planète qui tourne plus vite quand Holo réfléchit.
- Mise en veille en forme de planète, historique des conversations.

## Installation

Il te faut Linux avec Wayland (testé sur Hyprland, Pop!_OS), Python 3 et WebKitGTK.

```sh
sudo apt install python3-gi gir1.2-webkit2-4.1 grim slurp wl-clipboard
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
| La voix | [Voicebox](https://github.com/jamiepine/voicebox) ouvert sur `http://127.0.0.1:17493` |
| DICTER | `pip install --user faster-whisper` |
| VISION | `pip install --user touchpoint-py` |
| L'agenda | `khal` |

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
| `dossier_notes` | dossier de notes Markdown (`.md`) |
| `fichier_taches` | fichier JSON de tâches : `[{"texte": "Relire le CV", "fait": false}]` |
| `pomodoro` | `commande` de ton minuteur (`start 25 5 15`, `pause`, `stop`) et son fichier `etat` JSON |
| `voicebox`, `profil_voix`, `langue` | la voix |
| `dictee_modele` | modèle faster-whisper (`base`, `small`…) |
| `modeles` | le menu MODÈLE : colonne `gratuit` (`"ollama": "nom-du-modèle"` ou `"hermes": [options]`) et colonne `claude` |

## Vie privée

- Holo ne lit jamais le presse-papiers (il peut contenir des mots de passe) : SÉLECTION prend seulement le texte surligné.
- VISION ne fait que lire, et seulement la fenêtre affichée. Son contenu est donné aux modèles gratuits ou locaux, pas à Claude.
- Avec Claude, Holo peut seulement lire et chercher sur le web : aucune modification, aucune commande, pas de lecture de pages web (WebFetch), et jamais les dossiers de secrets (`~/.ssh`, `~/.gnupg`, fichiers `.env`…).
- Hermes est lancé sans ses outils (ni terminal, ni fichiers, ni exécution de code) : le contenu lu par VISION est marqué comme des données, jamais comme des ordres.
- Les conversations restent sur ton PC (`~/.local/state/assistant-hud.json`).

## Crédits et licences

Le code de Holo est sous licence **GPL-3.0** (voir [`LICENSE`](LICENSE)). Il contient aussi :

- **Maillage du visage** : MediaPipe Face Mesh, © Google, licence Apache 2.0 ([`licences/Apache-2.0-MediaPipe.txt`](licences/Apache-2.0-MediaPipe.txt)). Maillage subdivisé et animé pour Holo.
- **Modèle du cerveau** : « Human Brain » par **3DRT Studios** (https://sketchfab.com/3d-models/human-brain-7a27c17fd6c0488bb31ab093236a47fb), licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), obtenu via NIH 3D (https://3d.nih.gov/entries/3DPX-021160). Converti en points et en fils pour Holo.
- **Polices** : Chakra Petch et Inter, SIL Open Font License 1.1 ([`licences/`](licences/)).
- **Touchpoint** (licence MIT), utilisé pour VISION s'il est installé.

Fait par Sica ([@sica-sys](https://github.com/sica-sys)).
