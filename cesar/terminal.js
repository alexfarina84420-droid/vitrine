/* =====================================================================
   CONSOLE WEB DU CODE CÉSAR (côté page)
   ---------------------------------------------------------------------
   Ce script affiche la console et transmet les réponses du visiteur au
   programme Python, qui tourne dans un "worker" (voir worker.js).

   Pour input(), le worker se met en pause en attendant la réponse. On
   la lui transmet par une MÉMOIRE PARTAGÉE (SharedArrayBuffer), une
   zone que la page et le worker peuvent lire et écrire tous les deux.
   Les navigateurs ne l'autorisent que si la page est "isolée" : c'est
   le rôle des en-têtes COOP et COEP du fichier .htaccess de ce dossier.
   ===================================================================== */

const zoneConsole = document.getElementById("console");
const sortie = document.getElementById("console-sortie");
const saisie = document.getElementById("console-saisie");
const boutonRelancer = document.getElementById("console-relancer");
const zoneFichiers = document.getElementById("console-fichiers");
const note = document.getElementById("console-note");

// Taille maximale d'une réponse : 4 Ko, largement assez pour un message
const TAILLE_TAMPON = 4096;

let worker = null;
let tampon = null;   // la mémoire partagée
let drapeau = null;  // vue "nombres entiers" : [drapeau, longueur]
let octets = null;   // vue "octets" : le texte de la réponse

/**
 * Ajoute du texte à la fin de la console et fait défiler vers le bas.
 * On utilise des nœuds texte (pas innerHTML) : ce que le programme
 * affiche n'est jamais interprété comme du HTML.
 * @param {string} texte
 * @param {string} [classe] - classe CSS optionnelle (ex. réponse en vert)
 */
function afficher(texte, classe) {
    if (classe) {
        const span = document.createElement("span");
        span.className = classe;
        span.textContent = texte;
        sortie.append(span);
    } else {
        sortie.append(document.createTextNode(texte));
    }
    zoneConsole.scrollTop = zoneConsole.scrollHeight;
}

/**
 * Le programme attend une réponse : on affiche le champ de saisie.
 */
function demanderSaisie() {
    saisie.hidden = false;
    saisie.value = "";
    // preventScroll : évite que la page saute jusqu'à la console
    saisie.focus({ preventScroll: true });
    zoneConsole.scrollTop = zoneConsole.scrollHeight;
}

/**
 * Le visiteur valide sa réponse (touche Entrée) : on l'écrit dans la
 * mémoire partagée, puis on réveille le worker.
 */
function envoyerSaisie() {
    const texte = saisie.value;
    saisie.hidden = true;
    afficher(texte + "\n", "console-reponse");

    const encode = new TextEncoder().encode(texte).slice(0, TAILLE_TAMPON);
    octets.set(encode);
    drapeau[1] = encode.length;
    Atomics.store(drapeau, 0, 1); // "une réponse est prête"
    Atomics.notify(drapeau, 0);   // réveille le worker
}

/**
 * Ajoute un bouton pour télécharger un fichier écrit par le programme.
 * Le fichier n'existe que dans le navigateur : on fabrique un "Blob"
 * (un fichier en mémoire) et un lien de téléchargement vers lui.
 */
function ajouterFichier(nom, contenu) {
    // Si le même fichier est réécrit, on remplace l'ancien bouton
    const ancien = zoneFichiers.querySelector(`[data-nom="${CSS.escape(nom)}"]`);
    if (ancien) {
        ancien.remove();
    }
    const blob = new Blob([contenu], { type: "text/plain;charset=utf-8" });
    const lien = document.createElement("a");
    lien.className = "bouton bouton-plein";
    lien.href = URL.createObjectURL(blob);
    lien.download = nom;          // nom proposé pour l'enregistrement
    lien.dataset.nom = nom;
    lien.textContent = "⤓ Télécharger " + nom;
    zoneFichiers.append(lien);
}

/**
 * Lance (ou relance) le programme dans un nouveau worker.
 */
function lancer() {
    if (worker) {
        worker.terminate(); // arrête l'ancien programme
    }
    sortie.textContent = "Chargement de Python dans votre navigateur (environ 13 Mo, seulement la première fois)…";
    saisie.hidden = true;
    zoneFichiers.replaceChildren();

    tampon = new SharedArrayBuffer(8 + TAILLE_TAMPON);
    drapeau = new Int32Array(tampon, 0, 2);
    octets = new Uint8Array(tampon, 8);

    worker = new Worker("worker.js?v=1", { type: "module" });
    worker.onmessage = function (evenement) {
        const message = evenement.data;
        if (message.type === "pret") {
            sortie.textContent = "";
        } else if (message.type === "sortie") {
            afficher(message.texte);
        } else if (message.type === "effacer") {
            sortie.textContent = "";
        } else if (message.type === "saisie") {
            demanderSaisie();
        } else if (message.type === "fichier") {
            ajouterFichier(message.nom, message.contenu);
        } else if (message.type === "fin") {
            afficher("\n[Programme terminé]\n");
            boutonRelancer.hidden = false;
        }
    };
    worker.postMessage({ type: "demarrer", tampon: tampon });
    boutonRelancer.hidden = false;
}

// Entrée dans le champ = valider la réponse
saisie.addEventListener("keydown", function (evenement) {
    if (evenement.key === "Enter") {
        evenement.preventDefault();
        envoyerSaisie();
    }
});

// Un clic n'importe où dans la console remet le curseur dans le champ
zoneConsole.addEventListener("click", function () {
    if (!saisie.hidden && window.getSelection().toString() === "") {
        saisie.focus({ preventScroll: true });
    }
});

boutonRelancer.addEventListener("click", lancer);

// La mémoire partagée n'existe que si la page est isolée (en-têtes du
// .htaccess) et si le navigateur la gère. Sinon, on prévient le visiteur.
if (window.crossOriginIsolated && typeof SharedArrayBuffer !== "undefined") {
    lancer();
} else {
    sortie.textContent = "";
    note.hidden = false;
}
