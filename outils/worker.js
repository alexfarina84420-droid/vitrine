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
     page -> worker : { type: "demarrer", tampon, outil }  (une seule fois)
   La réponse du joueur, elle, passe par une mémoire partagée (voir
   lireSaisie), car le worker est bloqué et ne lit plus ses messages.

   Tout s'exécute dans le navigateur du visiteur : rien ne tourne sur
   le serveur, qui se contente d'envoyer les fichiers.
   ===================================================================== */

import { loadPyodide } from "../pyodide/pyodide.mjs";

// Les outils de la boîte à outils : pour chacun, le dossier dans
// programmes/ et la liste de ses fichiers Python. "main.py" est
// toujours le fichier lancé. Pour ajouter un outil : créer son dossier
// dans programmes/, l'ajouter ici, puis ajouter son bouton dans
// index.html (même nom dans data-outil).
// Cette liste sert aussi de sécurité : le worker refuse tout nom
// d'outil qui n'y figure pas.
const OUTILS = {
    cesar: ["bibliotheque_fonctions.py", "main.py"],
    mdp: ["main.py"],
    convertisseur: ["main.py"],
    otan: ["main.py"],
};

// Mémoire partagée avec la page, pour recevoir ce que tape le joueur :
//   case 0 : drapeau (0 = rien reçu, 1 = une réponse est prête)
//   case 1 : longueur de la réponse, en octets
//   à partir de l'octet 8 : le texte, encodé en UTF-8
let drapeau = null;
let octets = null;

// Suivi du chargement de Python (voir signalerEchecChargement)
let pythonCharge = false;
let echecSignale = false;

/**
 * Prévient la page que Python n'a pas pu être chargé (une seule fois).
 */
function signalerEchecChargement() {
    if (echecSignale || pythonCharge) {
        return;
    }
    echecSignale = true;
    postMessage({ type: "pret" }); // efface le message "Chargement..."
    postMessage({ type: "sortie", texte: "Impossible de charger Python dans ce navigateur.\nVérifiez votre connexion, puis relancez le programme.\n" });
    postMessage({ type: "fin" });
}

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
async function demarrer(tampon, outil) {
    // Outil inconnu (adresse bricolée, par exemple) : on s'arrête là
    if (!Object.hasOwn(OUTILS, outil)) {
        postMessage({ type: "sortie", texte: "Outil inconnu.\n" });
        postMessage({ type: "fin" });
        return;
    }

    drapeau = new Int32Array(tampon, 0, 2);
    octets = new Uint8Array(tampon, 8);

    // CORRECTION (B4) : si Pyodide ne se charge pas (connexion coupée,
    // navigateur trop ancien, fichier manquant...), on prévient le
    // visiteur au lieu de rester bloqué sur "Chargement..." pour toujours.
    // Certaines erreurs remontent par loadPyodide (try/catch), d'autres
    // arrivent "à côté", en promesse rejetée : voir signalerEchecChargement
    // et l'écouteur "unhandledrejection" en bas du fichier.
    let pyodide;
    try {
        pyodide = await loadPyodide({ indexURL: "../pyodide/" });
    } catch (erreur) {
        signalerEchecChargement();
        return;
    }
    if (echecSignale) {
        return; // l'échec a déjà été annoncé pendant le chargement
    }
    pythonCharge = true;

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
    // (l'adaptateur est commun à tous les outils, le reste vient du
    // dossier de l'outil choisi)
    const fichiers = [["adaptateur_web.py", "adaptateur_web.py"]];
    for (const nom of OUTILS[outil]) {
        fichiers.push(["programmes/" + outil + "/" + nom, nom]);
    }
    for (const [adresse, nom] of fichiers) {
        const reponse = await fetch(adresse);
        const code = await reponse.text();
        pyodide.FS.writeFile(nom, code);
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

// Une promesse rejetée que personne n'attend (ex. téléchargement du
// fichier .wasm de Python qui échoue) : pendant le chargement, c'est
// un échec de chargement. preventDefault() évite une erreur en double
// dans la console.
self.addEventListener("unhandledrejection", function (evenement) {
    if (!pythonCharge) {
        evenement.preventDefault();
        signalerEchecChargement();
    }
});

// Premier message de la page : on démarre
self.onmessage = function (evenement) {
    if (evenement.data.type === "demarrer") {
        demarrer(evenement.data.tampon, evenement.data.outil);
    }
};
