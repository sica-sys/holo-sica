"""Icône de Holo dans la barre (zone des icônes, « tray ») avec son petit menu.
Holo peut alors être caché sans être quitté, et un 2e lancement le fait revenir au lieu d'en ouvrir un autre."""
import os, socket

import gi
gi.require_version("Gtk", "3.0")
from gi.repository import GLib, Gtk

from config import ICI, CACHE

PRISE = os.path.join(os.environ.get("XDG_RUNTIME_DIR") or CACHE, "holo.sock")

try:
    gi.require_version("AyatanaAppIndicator3", "0.1")
    from gi.repository import AyatanaAppIndicator3 as Indicateur
except (ValueError, ImportError):   # pas installé : Holo marche comme avant, sans icône
    Indicateur = None


def deja_ouvert():
    """vrai si un Holo tourne déjà : on lui demande de se montrer."""
    if not Indicateur: return False
    try:
        with socket.socket(socket.AF_UNIX) as s:
            s.settimeout(1); s.connect(PRISE); s.sendall(b"montrer")
        return True
    except OSError:
        return False


class Barre:
    def preparer_barre(self):
        self.icone = None
        if not Indicateur: return
        self.icone = Indicateur.Indicator.new("holo", "holo-barre", Indicateur.IndicatorCategory.APPLICATION_STATUS)
        self.icone.set_icon_theme_path(os.path.join(ICI, "page"))
        self.icone.set_icon_full("holo-barre", "Holo")
        self.icone.set_title("Holo")
        menu = Gtk.Menu()
        def ligne(texte, action, case=None):
            l = Gtk.MenuItem(label=texte) if case is None else Gtk.CheckMenuItem(label=texte, active=case)
            l.connect("activate", lambda *_: action()); menu.append(l); return l
        ligne("Afficher / cacher Holo", self.montrer_cacher)
        ligne("Nouvelle conversation", lambda: self.depuis_barre("n-nouvelle"))
        ligne("Mode compact", lambda: self.depuis_barre("n-compact"))
        self.case_voix = ligne("Voix", self.voix_barre, bool(self.etat["voix"]))
        ligne("Réglages et mémoire", self.reglages_barre)
        menu.append(Gtk.SeparatorMenuItem())
        ligne("Quitter Holo", self.fen.destroy)
        menu.show_all()
        self.icone.set_menu(menu)
        self.icone.set_status(Indicateur.IndicatorStatus.ACTIVE)
        self.fen.connect("delete-event", lambda *_: self.cacher() or True)   # fermer la fenêtre = la cacher
        self.ecouter_lancements()

    def cliquer(self, bouton):
        """le même clic que dans la fenêtre : la page reste toujours d'accord avec le menu."""
        self.vue.evaluate_javascript(f"document.getElementById('{bouton}').click()", -1, None, None, None, None, None)

    def montrer(self):
        if self.fen.get_visible(): return self.fen.present()
        self.fen.show_all(); self.fen.present()
        if self.compact:   # Hyprland a oublié la place de la petite fenêtre : on la remet dans son coin
            def replacer():
                self.compact = False; self.basculer_compact()
            GLib.timeout_add(400, lambda: replacer() and False)

    def montrer_cacher(self):
        self.cacher() if self.fen.get_visible() else self.montrer()

    def cacher(self):
        """Holo reste en arrière-plan ; le micro et la voix se coupent, pour ne rien écouter ni dire sans fenêtre."""
        if self.micro: self.basculer_micro()
        self.vider_voix()
        self.fen.hide()

    def fermer_fenetre(self):
        """✕ de Holo : avec l'icône, on cache ; sans icône, on quitte comme avant."""
        self.cacher() if self.icone else self.fen.destroy()

    def depuis_barre(self, bouton):
        cache = not self.fen.get_visible(); self.montrer()
        GLib.timeout_add(900 if cache else 0, lambda: self.cliquer(bouton) and False)

    def reglages_barre(self):
        if self.compact: self.montrer(); self.cliquer("n-compact")   # les réglages ne tiennent pas dans la petite fenêtre
        self.depuis_barre("n-reglages")

    def voix_barre(self):
        if self.case_voix.get_active() != bool(self.etat["voix"]): self.cliquer("b-voix")

    def cocher_voix(self):
        if self.icone and self.case_voix.get_active() != bool(self.etat["voix"]): self.case_voix.set_active(bool(self.etat["voix"]))

    def ecouter_lancements(self):
        try:
            if os.path.exists(PRISE): os.remove(PRISE)
            self.prise = socket.socket(socket.AF_UNIX); self.prise.bind(PRISE); self.prise.listen()
        except OSError:
            return
        def arrivee(*_):
            c, _a = self.prise.accept(); c.close(); self.montrer(); return True
        GLib.io_add_watch(self.prise.fileno(), GLib.PRIORITY_DEFAULT, GLib.IO_IN, arrivee)

    def fermer_barre(self):
        if self.icone and os.path.exists(PRISE): os.remove(PRISE)
