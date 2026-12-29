#!/usr/bin/env bash
# Installe Holo pour l'utilisateur courant (aucun sudo : les paquets manquants sont seulement affichés).
#   ./install.sh            installe ou met à jour
#   ./install.sh --retirer  désinstalle (garde ta config ~/.config/holo)
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
APP="$HOME/.local/share/holo"
BIN="$HOME/.local/bin/holo"
CONF="$HOME/.config/holo/config.json"
ICONES="$HOME/.local/share/icons/hicolor"
BUREAU="$HOME/.local/share/applications/holo.desktop"

if [[ "${1:-}" == "--retirer" ]]; then
  rm -rf "$APP" "$BIN" "$BUREAU" "$ICONES/scalable/apps/assistant-hud.svg"
  for t in 16 32 48 128 256; do rm -f "$ICONES/${t}x${t}/apps/assistant-hud.png"; done
  echo "Holo est retiré. Ta config est gardée dans ~/.config/holo (supprime-la toi-même si tu veux)."
  exit 0
fi

echo "== Vérification des outils"
manque=()
python3 -c 'import gi; gi.require_version("WebKit2", "4.1")' 2>/dev/null || manque+=("python3-gi gir1.2-webkit2-4.1")
for c in grim slurp wl-paste pacat; do command -v "$c" >/dev/null || manque+=("$c"); done
if ((${#manque[@]})); then
  echo "Il manque : ${manque[*]}"
  echo "Sur Debian / Ubuntu / Pop!_OS, installe-les avec :"
  echo "  sudo apt install python3-gi gir1.2-webkit2-4.1 grim slurp wl-clipboard pulseaudio-utils"
  echo "Puis relance ./install.sh"
  exit 1
fi
python3 -c 'import gi; gi.require_version("AyatanaAppIndicator3", "0.1")' 2>/dev/null || echo "Optionnel : l'icône dans la barre → sudo apt install gir1.2-ayatanaappindicator3-0.1"
python3 -c 'import touchpoint' 2>/dev/null || echo "Optionnel : VISION (lire la fenêtre choisie) → pip install --user touchpoint-py"
python3 -c 'import faster_whisper' 2>/dev/null || echo "Optionnel : DICTER → pip install --user faster-whisper"
[[ -x "$HOME/.local/opt/piper/bin/python" ]] || command -v piper >/dev/null || echo "Optionnel : la voix → Piper (3 commandes dans le README)"
command -v ollama >/dev/null || echo "Optionnel : modèles gratuits sur ton PC → https://ollama.com puis : ollama pull gemma3:4b"
command -v claude >/dev/null || echo "Optionnel : Claude → Claude Code (https://claude.com/claude-code)"

echo "== Copie de Holo dans $APP"
mkdir -p "$APP" "$(dirname "$BIN")" "$(dirname "$BUREAU")"
rm -rf "$APP/holo"; cp -r "$ICI/holo" "$APP/holo"
chmod +x "$APP/holo/assistant.py" "$APP/holo/vision_lecteur.py"
printf '#!/bin/sh\nexec python3 "%s/holo/assistant.py" "$@"\n' "$APP" > "$BIN"; chmod +x "$BIN"

echo "== Icône et lanceur"
mkdir -p "$ICONES/scalable/apps"; cp "$ICI/holo/page/holo.svg" "$ICONES/scalable/apps/assistant-hud.svg"
if command -v rsvg-convert >/dev/null; then
  for t in 16 32 48 128 256; do mkdir -p "$ICONES/${t}x${t}/apps"; rsvg-convert -w $t -h $t "$ICI/holo/page/holo.svg" -o "$ICONES/${t}x${t}/apps/assistant-hud.png"; done
fi
cat > "$BUREAU" <<DESK
[Desktop Entry]
Type=Application
Name=Holo
Comment=Assistant de bureau avec un visage holographique
Exec=$BIN
Icon=assistant-hud
StartupWMClass=assistant-hud
Categories=Utility;
DESK

if [[ ! -f "$CONF" ]]; then
  echo "== Première installation : ta config"
  mkdir -p "$(dirname "$CONF")"; cp "$ICI/config.exemple.json" "$CONF"
  read -r -p "Ton prénom (Holo t'appellera comme ça) : " nom || true
  if [[ -n "${nom:-}" ]]; then NOM="$nom" python3 - "$CONF" <<'PY'
import json, os, sys
c = json.load(open(sys.argv[1])); c["nom"] = os.environ["NOM"]; json.dump(c, open(sys.argv[1], "w"), ensure_ascii=False, indent=2)
PY
  fi
  echo "Config créée : $CONF (ville, notes, Pomodoro, modèles : voir le README)"
else
  echo "== Config gardée : $CONF"
fi

echo
echo "C'est prêt. Lance Holo avec la commande « holo » ou depuis ton menu d'applis."
echo "Raccourci Hyprland conseillé (hyprland.conf) :"
echo "  bind = SUPER ALT, J, exec, $BIN"
echo "Conseil : rends flottante la fenêtre de classe « assistant-hud » (règle de fenêtre, selon ta version de Hyprland)."
