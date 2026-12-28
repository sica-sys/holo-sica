#!/usr/bin/env python3
"""Voix Piper pour Holo : petit service lancé avec le Python où Piper est installé. Il garde la voix en mémoire, donc chaque phrase est prête très vite.
Entrée : une ligne JSON {"modele": "/…/voix.onnx", "locuteur": 0, "texte": "…"} (texte vide = charger la voix d'avance).
Sortie : une ligne avec la taille, puis le son WAV ; en cas de problème, « 0 message »."""
import io, json, os, sys, wave

sortie = os.fdopen(os.dup(1), "wb"); os.dup2(2, 1)   # ce que les bibliothèques affichent ne se mélange pas au son
try:
    from piper_tts import PiperVoice, SynthesisConfig
except ImportError:
    from piper import PiperVoice, SynthesisConfig    # ancien nom du paquet

voix = {}
for ligne in sys.stdin:
    try:
        d = json.loads(ligne); m = d["modele"]
        if m not in voix: voix[m] = PiperVoice.load(m)
        b = io.BytesIO()
        if d.get("texte"):
            with wave.open(b, "wb") as w:
                voix[m].synthesize_wav(d["texte"], w, syn_config=SynthesisConfig(speaker_id=d.get("locuteur"), volume=0.85, sentence_silence=0.25))
        son = b.getvalue(); sortie.write(b"%d\n" % len(son) + son)
    except Exception as e:
        sortie.write(("0 " + str(e).replace("\n", " ")[:150] + "\n").encode())
    sortie.flush()
