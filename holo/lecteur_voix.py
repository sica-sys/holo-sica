"""Lecteur de voix de Holo : joue les phrases l'une après l'autre avec « pacat », hors de la page.
La page dessine beaucoup ; si elle jouait aussi le son, il grésillerait ou couperait, surtout en Bluetooth. Ici le son a une demi-seconde d'avance.
Chaque lecture ouvre un nouveau flux nommé « Holo » : il part donc toujours vers la sortie choisie à ce moment-là (enceintes, casque…)."""
import array, io, shutil, subprocess, threading, time, wave

PAS = 0.04       # une mesure du volume toutes les 40 ms, pour faire bouger la bouche
RESERVE = 500    # ms de son d'avance


def decoder(wav):
    """WAV 16 bits → (échantillons par seconde, son mono)."""
    with wave.open(io.BytesIO(wav)) as w:
        a = array.array("h", w.readframes(w.getnframes()))
        return w.getframerate(), a[::w.getnchannels()]


def niveaux(a, r):
    """volume de la voix au fil du temps, entre 0 et 1."""
    n = max(1, int(r * PAS)); l = []
    for i in range(0, len(a), n):
        b = a[i:i + n:4]; l.append(round(min(1, (sum(x * x for x in b) / len(b)) ** 0.5 / 32768 * 7), 2))
    return l


class Lecteur:
    def __init__(self, envoyer):
        self.envoyer = envoyer          # prévient la page : « bouche » (volume à venir), « voixfin »
        self.cond = threading.Condition()
        self.lot, self.sons, self.pret, self.complet, self.proc = 0, [], False, False, None
        threading.Thread(target=self.travail, daemon=True).start()

    def ajouter(self, wav, pause=0):
        with self.cond: self.sons.append((wav, pause)); self.cond.notify()

    def demarrer(self):
        with self.cond: self.pret = True; self.cond.notify()

    def terminer(self):
        """plus rien ne viendra : « voixfin » partira à la fin du dernier son."""
        with self.cond: self.pret = self.complet = True; self.cond.notify()

    def taire(self):
        with self.cond:
            self.lot += 1; self.sons, self.pret, self.complet = [], False, False
            p, self.proc = self.proc, None; self.cond.notify()
        if p: p.kill()

    def travail(self):
        while True:
            with self.cond:
                while not (self.pret and (self.sons or self.complet)): self.cond.wait()
                lot = self.lot
            try: self.lire(lot)
            except (BrokenPipeError, ValueError): pass   # arrêté en pleine phrase
            except Exception as e: self.envoyer(type="sys", texte="son illisible : " + str(e)[:50])
            with self.cond:
                if lot != self.lot: continue
                self.pret = self.complet = False; p, self.proc = self.proc, None
            if p: p.kill()
            self.envoyer(type="voixfin")

    def ouvrir(self, lot, rythme):
        if not shutil.which("pacat"): raise RuntimeError("il manque pulseaudio-utils")
        with self.cond:
            if lot != self.lot: raise BrokenPipeError
            self.proc = subprocess.Popen(["pacat", "--playback", "--raw", "--format=s16le", "--channels=1", f"--rate={rythme}", f"--latency-msec={RESERVE}",
                                          "--client-name=Holo", "--stream-name=Voix de Holo"], stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return self.proc

    def lire(self, lot):
        p, rythme, fin = None, 0, 0
        while True:
            with self.cond:
                while lot == self.lot and not self.sons and not self.complet: self.cond.wait()
                if lot != self.lot: raise BrokenPipeError
                son = self.sons.pop(0) if self.sons else None
            if son:
                r, a = decoder(son[0]); pause = son[1]
            if p and (not son or r != rythme):   # fin de la lecture, ou voix d'un autre format : on laisse finir ce qui joue
                p.stdin.close(); p.wait(); p = None
            if not son: return
            if not p: p, rythme, fin = self.ouvrir(lot, r), r, 0; pause += 0.3   # court silence : un casque Bluetooth met un instant à se réveiller
            debut = max(time.time() + 0.1, fin) + pause; fin = debut + len(a) / r
            self.envoyer(type="bouche", dans=round(debut - time.time(), 2), pas=PAS, niveaux=niveaux(a, r))
            p.stdin.write(b"\0\0" * int(pause * r) + a.tobytes()); p.stdin.flush()
