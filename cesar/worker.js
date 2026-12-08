/* =====================================================================
   WORKER : FAIT TOURNER PYTHON EN ARRIÈRE-PLAN
   ---------------------------------------------------------------------
   Un "Web Worker" est un script qui tourne à côté de la page, dans son
   propre fil d'exécution. On y lance Python (Pyodide) pour deux raisons :
   1. input() et time.sleep() doivent BLOQUER le programme en attendant
      le clavier ou la fin de la pause. Bloquer la page entière la
      figerait ; bloquer un worker, c'est permis.
   2. Si le programme Python boucle ou plante, la page reste utilisable.

   Le worker et la page (terminal.js) se parlent par messages :
     worker -> page : { type: "sortie", texte }   texte à afficher
                      { type: "effacer" }         effacer la console
                      { type: "saisie" }          le programme attend une réponse
                      { type: "fichier", nom, contenu }  fichier écrit par le programme
                      { type: "pret" }            Python est chargé
                      { type: "fin" }             le programme est terminé
     page -> worker : { type: "demarrer", tampon }  (une seule fois)
   La réponse du joueur, elle, passe par une mémoire partagée (voir
   lireSaisie), car le worker est bloqué et ne lit plus ses messages.

   Tout s'exécute dans le navigateur du visiteur : rien ne tourne sur
   le serveur, qui se contente d'envoyer les fichiers.
   ===================================================================== */

import { loadPyodide } from "../pyodide/pyodide.mjs";

// Fichiers Python du programme (version web corrigée, voir les commentaires CORRECTION)
const FICHIERS_PROGRAMME = ["bibliotheque_fonctions.py", "main.py"];

// Mémoire partagée avec la page, pour recevoir ce que tape le joueur :
//   case 0 : drapeau (0 = rien reçu, 1 = une réponse est prête)
//   case 1 : longueur de la réponse, en octets
//   à partir de l'octet 8 : le texte, encodé en UTF-8
let drapeau = null;
let octets = null;

// Petite mémoire partagée qui sert juste à "dormir" (voir pause)
const memoirePause = new Int32Array(new SharedArrayBuffer(4));

/**
 * Bloque le worker jusqu'à ce que le joueur valide une réponse, puis
 * la renvoie. Appelée par Python à chaque input().
 * Atomics.wait(tableau, index, valeur) endort le worker tant que la
 * case vaut "valeur" ; la page le réveille avec Atomics.notify.
 */
function lireSaisie() {
    postMessage({ type: "saisie" });
    Atomics.wait(drapeau, 0, 0);
    const longueur = drapeau[1];
    // .slice() copie les octets : TextDecoder refuse la mémoire partagée
    const texte = new TextDecoder().decode(octets.slice(0, longueur));
    Atomics.store(drapeau, 0, 0); // prêt pour la prochaine réponse
    return texte + "\n";
}

/**
 * Pause de "ms" millisecondes (remplace time.sleep).
 * On attend sur une case qui ne changera jamais, avec un délai maximum.
 */
function pause(ms) {
    Atomics.wait(memoirePause, 0, 0, ms);
}

/**
 * Charge Python, prépare l'environnement, puis lance le programme.
 */
async function demarrer(tampon) {
    drapeau = new Int32Array(tampon, 0, 2);
    octets = new Uint8Array(tampon, 8);

    const pyodide = await loadPyodide({ indexURL: "../pyodide/" });

    // Sortie du programme (print) : envoyée à la page au fur et à mesure.
    // "stream: true" gère les lettres accentuées coupées entre deux envois.
    const decodeur = new TextDecoder();
    const ecrire = function (buffer) {
        postMessage({ type: "sortie", texte: decodeur.decode(buffer, { stream: true }) });
        return buffer.length;
    };
    pyodide.setStdout({ write: ecrire });
    pyodide.setStderr({ write: ecrire });
    pyodide.setStdin({ stdin: lireSaisie });

    // Fonctions JavaScript rendues disponibles à Python ("import terminal_web")
    pyodide.registerJsModule("terminal_web", {
        effacer: () => postMessage({ type: "effacer" }),
        pause: pause,
        fichier: (nom, contenu) => postMessage({ type: "fichier", nom, contenu }),
    });

    // On copie les fichiers Python dans le disque virtuel du navigateur
    for (const nom of ["adaptateur_web.py", ...FICHIERS_PROGRAMME.map((f) => "programme/" + f)]) {
        const reponse = await fetch(nom);
        const code = await reponse.text();
        pyodide.FS.writeFile(nom.replace("programme/", ""), code);
    }

    postMessage({ type: "pret" });

    // Le dossier courant doit être dans sys.path pour que
    // "from bibliotheque_fonctions import *" trouve le fichier.
    pyodide.runPython(`
import os, sys
sys.path.insert(0, os.getcwd())
import adaptateur_web
`);

    try {
        const codePrincipal = pyodide.FS.readFile("main.py", { encoding: "utf8" });
        // filename : pour que les erreurs indiquent "main.py, ligne X"
        pyodide.runPython(codePrincipal, { filename: "main.py" });
    } catch (erreur) {
        // Erreur Python non rattrapée : on affiche le message
        postMessage({ type: "sortie", texte: "\n" + erreur.message + "\n" });
    }
    postMessage({ type: "fin" });
}

// Premier message de la page : on démarre
self.onmessage = function (evenement) {
    if (evenement.data.type === "demarrer") {
        demarrer(evenement.data.tampon);
    }
};
