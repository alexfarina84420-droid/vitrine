"""
=====================================================================
ADAPTATEUR WEB : faire tourner un programme console dans le navigateur
---------------------------------------------------------------------
Ce fichier est exécuté AVANT chaque outil de la boîte à outils. Il ne
touche pas au code des programmes : il prépare seulement l'environnement pour
que les quelques fonctions qui n'existent pas dans un navigateur
fonctionnent quand même.

Ce qu'il adapte :
  1. subprocess  : la commande "clear" (effacer l'écran) est remplacée
                   par l'effacement de la console web.
  2. time.sleep  : remplacé par une vraie pause, sans bloquer la page.
  3. open()      : quand le programme écrit un fichier, on l'envoie à la
                   page pour proposer un bouton "Télécharger".

Le module "terminal_web" est fourni par worker.js (côté JavaScript).
=====================================================================
"""

import builtins
import subprocess
import sys
import time

import terminal_web  # fonctions JavaScript : effacer, pause, fichier


# ---------------------------------------------------------------------
# 1. EFFACER L'ÉCRAN
# Le programme appelle subprocess.run("clear", shell=True). Dans le
# navigateur, il n'y a pas de vrai terminal : on efface la console web.
# ---------------------------------------------------------------------
def _run_web(commande, *args, **kwargs):
    if commande in ("clear", "cls"):
        sys.stdout.flush()
        terminal_web.effacer()
        return subprocess.CompletedProcess(commande, 0)
    raise OSError("Les commandes système ne sont pas disponibles dans le navigateur.")


subprocess.run = _run_web


# ---------------------------------------------------------------------
# 2. PAUSE
# On vide d'abord la sortie, pour que le texte déjà écrit s'affiche
# avant la pause (utile pour l'affichage ligne par ligne de la force brute).
# ---------------------------------------------------------------------
def _sleep_web(secondes):
    sys.stdout.flush()
    terminal_web.pause(int(secondes * 1000))


time.sleep = _sleep_web


# ---------------------------------------------------------------------
# 3. FICHIERS ÉCRITS PAR LE PROGRAMME
# Les fichiers sont écrits dans un disque virtuel, en mémoire, propre à
# l'onglet du visiteur (rien n'arrive sur le serveur). Quand un fichier
# ouvert en écriture est fermé, on envoie son contenu à la page, qui
# affiche un bouton pour le télécharger.
# ---------------------------------------------------------------------
_open_original = builtins.open


class _FichierSurveille:
    """Enveloppe un fichier ouvert : se comporte pareil, mais prévient la page à la fermeture."""

    def __init__(self, fichier, nom):
        self._fichier = fichier
        self._nom = nom

    def __getattr__(self, attribut):
        # Tout ce qu'on ne redéfinit pas (write, read...) va au vrai fichier
        return getattr(self._fichier, attribut)

    def __enter__(self):
        return self

    def __exit__(self, *erreur):
        self.close()
        return False

    def close(self):
        if not self._fichier.closed:
            self._fichier.close()
            with _open_original(self._nom, "r", encoding="utf-8") as lecture:
                terminal_web.fichier(str(self._nom), lecture.read())


def _open_web(fichier, mode="r", *args, **kwargs):
    ouvert = _open_original(fichier, mode, *args, **kwargs)
    if ("w" in mode or "a" in mode) and "b" not in mode:
        return _FichierSurveille(ouvert, fichier)
    return ouvert


builtins.open = _open_web
