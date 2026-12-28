"""Ajouter quelque chose à la question sans l'écrire : texte sélectionné, capture d'écran, fichier, dictée au micro."""
import os, shutil, subprocess, threading, time

from gi.repository import GLib, Gtk

import fichiers
from config import CACHE, CONFIG


class Saisie:
    def selection(self):
        """texte surligné (sélection « primaire » : pas le presse-papiers, qui peut contenir des mots de passe)."""
        try:
            t = subprocess.run(["wl-paste", "--primary", "--no-newline"], capture_output=True, text=True, timeout=3).stdout
        except Exception:
            t = ""
        if t.strip(): self.envoyer(type="inserer", texte="« " + t.strip()[:4000] + " »")
        else: self.envoyer(type="sys", texte="aucun texte surligné")

    def capture(self):
        try:
            # Holo se cache le temps de choisir la zone, pour ne pas gêner ce qu'on veut capturer
            GLib.idle_add(lambda: self.fen.hide() and False); time.sleep(0.45)
            try:
                zone = subprocess.run(["slurp"], capture_output=True, text=True, timeout=60).stdout.strip()
                f = os.path.join(CACHE, "capture-" + time.strftime("%H%M%S") + ".png")
                if zone: subprocess.run(["grim", "-g", zone, f], check=True, timeout=10)
            finally:
                GLib.idle_add(lambda: (self.fen.show_all(), self.fen.present()) and False)
            if not zone: return self.envoyer(type="sys", texte="capture annulée")
            self.retenir(f); self.envoyer(type="inserer", texte="Regarde cette capture d'écran : " + f)   # retenue : une IA gratuite saura qu'elle ne peut pas voir l'image
            if self.etat["cerveau"] != "claude": self.envoyer(type="sys", texte="les images : seulement avec Claude")
        except Exception as e:
            self.envoyer(type="sys", texte="capture impossible : " + str(e)[:50])

    @staticmethod
    def commande_micro(wav):
        if shutil.which("pw-record"): return ["pw-record", "--rate", "16000", "--channels", "1", "--format", "s16", wav]
        if shutil.which("parecord"): return ["parecord", "--rate=16000", "--channels=1", "--file-format=wav", wav]
        if shutil.which("arecord"): return ["arecord", "-q", "-f", "S16_LE", "-r", "16000", "-c", "1", wav]
        return None

    @staticmethod
    def transcrire(wav):
        """faster-whisper sur le processeur ; le modèle est téléchargé une seule fois, ensuite tout reste hors ligne."""
        from faster_whisper import WhisperModel
        os.environ["HF_HUB_OFFLINE"] = "1"
        try:
            m = WhisperModel(CONFIG["dictee_modele"], device="cpu", compute_type="int8")
        except Exception:
            os.environ["HF_HUB_OFFLINE"] = "0"
            try:
                import huggingface_hub.constants as hc; hc.HF_HUB_OFFLINE = False
            except Exception: pass
            m = WhisperModel(CONFIG["dictee_modele"], device="cpu", compute_type="int8")
        morceaux, _ = m.transcribe(wav, language=CONFIG["langue"], vad_filter=True)
        return " ".join(x.text.strip() for x in morceaux)

    def niveau_micro(self, wav):
        """pendant la dictée : lit la fin du fichier enregistré pour faire bouger l'onde avec ta voix."""
        import struct
        while self.micro:
            try:
                with open(wav, "rb") as f:
                    f.seek(0, 2); taille = f.tell()
                    if taille > 3244:
                        f.seek(taille - 3200); d = f.read(3200)
                        ech = struct.unpack("<%dh" % (len(d) // 2), d)
                        self.envoyer(type="micro_niveau", v=round((sum(x * x for x in ech) / len(ech)) ** 0.5 / 32768, 4))
            except Exception:
                pass
            time.sleep(0.1)

    def basculer_micro(self):
        wav = os.path.join(CACHE, "dictee.wav")
        if not self.micro:
            cmd = self.commande_micro(wav)
            if not cmd: return self.envoyer(type="sys", texte="pas de micro utilisable")
            self.micro = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            threading.Thread(target=self.niveau_micro, args=(wav,), daemon=True).start()
            return self.envoyer(type="micro", on=True)
        self.micro.terminate(); self.micro.wait(timeout=5); self.micro = None
        self.envoyer(type="micro", on=False, transcrit=True)
        def t():
            try:
                texte = self.transcrire(wav).strip()
                self.envoyer(type="inserer", texte=texte) if texte else self.envoyer(type="sys", texte="je n'ai rien entendu")
            except Exception as e:
                self.envoyer(type="sys", texte="dictée impossible : " + str(e)[:50])
            finally:
                if os.path.exists(wav): os.remove(wav)
                self.envoyer(type="micro", on=False)
        threading.Thread(target=t, daemon=True).start()

    def joindre(self, chemin):
        self.retenir(chemin); self.envoyer(type="inserer", texte=fichiers.PHRASE + chemin)

    def retenir(self, chemin):   # la liste des fichiers que TU as joints : les seuls que Holo a le droit de lire
        if chemin in self.joints: self.joints.remove(chemin)
        self.joints.append(chemin)

    def depose(self, texte):
        """un fichier glissé dans la question : la page y a écrit son adresse, on la remplace par la même phrase que le bouton."""
        l = fichiers.depuis_depot(texte)
        for c in l: self.retenir(c)
        if l: self.envoyer(type="remplacer", de=texte, par="\n".join(fichiers.PHRASE + c for c in l) + " ")

    def choisir_fichier(self):
        d = Gtk.FileChooserDialog(title="Joindre un fichier", parent=self.fen, action=Gtk.FileChooserAction.OPEN)
        d.add_buttons("Annuler", Gtk.ResponseType.CANCEL, "Joindre", Gtk.ResponseType.OK)
        if d.run() == Gtk.ResponseType.OK:
            self.joindre(d.get_filename())
        d.destroy()
        return False
