/* =====================================================================
   GALAXY : VERSION NAVIGATEUR (JavaScript + canvas)
   ---------------------------------------------------------------------
   Portage du jeu Python / Kivy (dépôt "galaxy"). La logique est la même,
   les noms de fonctions aussi, pour pouvoir comparer les deux versions :
     main.py         -> l'essentiel de ce fichier
     transforms.py   -> transformPerspective()
     levels.py       -> NIVEAUX + getConfigNiveau()
     user_actions.py -> brancherClavier(), brancherFlechesTactiles()
     theme.py        -> SONS + jouerSon()

   Trois différences importantes avec Kivy :
   1. Dans Kivy, y = 0 est en BAS de l'écran. Dans un canvas, y = 0 est
      en HAUT. On garde les calculs "à la Kivy" et on retourne l'axe y
      à un seul endroit : la fonction versCanvas().
   2. Kivy redessine tout seul les formes (Line, Quad, Triangle) quand
      on change leurs points. Avec un canvas, on efface l'image et on
      redessine tout, 60 fois par seconde environ.
   3. Kivy met à jour le texte du score tout seul (propriétés). Ici, on
      appelle nous-mêmes majHud() quand le score change.

   Organisation du fichier :
     1. Réglages du jeu (constantes)
     2. Niveaux
     3. État de la partie (variables qui changent pendant le jeu)
     4. Éléments de la page et sons
     5. Taille de l'écran
     6. Perspective (fausse 3D)
     7. Grille, terrain et vaisseau
     8. Collisions
     9. Score, niveaux et meilleur score
    10. Dessin
    11. Boucle de jeu
    12. Menu, pause, game over
    13. Commandes (clavier, flèches tactiles, boutons)
    14. Classement public (échanges avec le serveur PHP)
    15. Démarrage
   ===================================================================== */

// "use strict" : le navigateur signale plus d'erreurs (variable mal
// écrite, etc.) au lieu de les ignorer en silence.
"use strict";


/* ---------------------------------------------------------------------
   1. RÉGLAGES DU JEU (mêmes valeurs que main.py)
   Les tailles sont en proportion de l'écran : 0.35 = 35 % de la largeur.
   Le mot-clé "const" veut dire que la valeur ne changera jamais.
   --------------------------------------------------------------------- */
const V_NB_LINES = 12;          // nombre de lignes verticales
const V_LINES_SPACING = 0.35;   // écart entre elles (en % de la largeur)
const H_NB_LINES = 8;           // nombre de lignes horizontales
const H_LINES_SPACING = 0.25;   // écart entre elles (en % de la hauteur)

const SPEED_X = 3;              // vitesse quand on tourne à gauche/droite
const NB_TILES = 8;             // nombre de tuiles dessinées
const NB_PRE_FILL_TILES = 10;   // tuiles en ligne droite au départ

const SHIP_WIDTH = 0.1;         // largeur du vaisseau (en % de la largeur)
const SHIP_HEIGHT = 0.035;      // hauteur du vaisseau (en % de la hauteur)
const SHIP_BASE_Y = 0.04;       // hauteur du bas du vaisseau

// Le point de fuite (là où les lignes se rejoignent) est au milieu,
// à 65 % de la hauteur (comme "perspective_point_y" dans galaxy.kv).
const PERSPECTIVE_Y = 0.65;

// Indices des lignes verticales : de -5 à 6 pour 12 lignes.
// (En Python : start_index = -int(V_NB_LINES/2)+1)
const START_INDEX = -Math.floor(V_NB_LINES / 2) + 1;
const END_INDEX = START_INDEX + V_NB_LINES - 1;

// Couleurs du vaisseau : noir normalement, bleu pendant 2 secondes
// quand on passe un niveau.
const COULEUR_VAISSEAU = "#000000";
const COULEUR_VAISSEAU_NIVEAU = "rgb(94, 204, 255)"; // (0.37, 0.80, 1) dans Kivy
const COULEUR_TUILE = "#ffffff";

// Turbo (mêmes valeurs que main.py). Une tuile turbo est violette :
// le vaisseau qui passe dessus accélère pendant TURBO_DURATION secondes.
// ATTENTION : si tu changes ces valeurs, change aussi la partie
// "TURBO" de api/classement.php (le calcul anti-triche en dépend).
const TURBO_TILE_FREQUENCY = 8;   // 1 chance sur 8, et 8 tuiles d'attente entre deux turbos
const TURBO_COOLDOWN_DEPART = 10; // pas de turbo sur les 10 premières tuiles générées
const TURBO_MULTIPLIER = 1.25;    // vitesse x 1.25 pendant le turbo
const TURBO_DURATION = 2;         // durée du turbo, en secondes
const COULEUR_TURBO = "#7300ff";  // violet UV, (0.45, 0, 1) dans Kivy

// Items verts et HYPER VITESSE.
// Des items verts apparaissent sur la piste. Chaque item ramassé remplit
// la jauge verte du HUD. Jauge pleine : la piste devient une ligne
// droite, le vaisseau se recentre et l'hyper vitesse se joue en 3 phases :
//   1. préparation (HYPER_PREPARATION s) : légère montée en puissance ;
//   2. boom (HYPER_DURATION s) : accélération brutale, vitesse maximale ;
//   3. ralentissement (HYPER_RALENTI s) : retour en douceur à la normale.
// Pendant les 3 phases, on ne peut ni tourner ni perdre.
const ITEM_FREQUENCY = 12;        // 1 chance sur 12 qu'une tuile porte un item
const ITEM_TAILLE = 0.18;         // demi-taille du losange, en part de tuile
const ITEMS_POUR_HYPER = 20;      // items à ramasser pour remplir la jauge
const HYPER_PREPARATION = 3;      // 1. durée de la préparation, en secondes
const HYPER_PREPARATION_MULT = 1.5; //  vitesse atteinte à la fin de la préparation
const HYPER_DURATION = 5;         // 2. durée du boom (vitesse maximale)
const HYPER_MULTIPLIER = 3;       //    vitesse x 3 pendant le boom
const HYPER_BOOM_MONTEE = 0.4;    //    temps pour passer de x1.5 à x3 (le "boom")
const HYPER_RALENTI = 2;          // 3. durée du ralentissement
const HYPER_LIGNES_SORTIE = 15;   // lignes droites gardées après la fin,
                                  // le temps de reprendre la main
// ATTENTION : ITEMS_POUR_HYPER, les durées et les multiplicateurs HYPER
// et HYPER_LIGNES_SORTIE sont recopiés dans api/classement.php (calcul
// anti-triche) : change-les aux deux endroits.
const COULEUR_ITEM = "#39ff14";   // vert fluo
const NB_ETOILES = 90;            // traits lumineux de l'effet hyper vitesse

// Clé utilisée pour ranger le meilleur score dans le navigateur
const CLE_RECORD = "galaxy-meilleur-score";
const CLE_SON = "galaxy-son-coupe";
const CLE_PSEUDO = "galaxy-pseudo";
const CLE_THEME = "galaxy-theme";

// Les deux thèmes du jeu (comme la liste THEME de theme.py dans Kivy).
// Seule l'ambiance change : fond, police, sons et titre. Le terrain, la
// vitesse et les niveaux sont identiques, donc un seul classement.
//   - dossierSons : dossier où chercher les sons (mêmes noms de fichiers)
//   - titre : titre affiché dans le menu
// Le fond et la police sont gérés par le CSS, grâce à l'attribut
// data-theme posé sur <body> (voir galaxy.css, partie 10).
const THEMES = {
    galaxy: { dossierSons: "sons/", titre: "GALAXY" },
    blackhole: { dossierSons: "sons/blackhole/", titre: "BLACK HOLE" },
};

// Adresse du script PHP du classement (voir api/classement.php)
const API_CLASSEMENT = "api/classement.php";
const TAILLE_CLASSEMENT = 20;


/* ---------------------------------------------------------------------
   2. NIVEAUX (levels.py)
   maxScore = null pour le dernier niveau : on ne peut pas aller plus haut.
   --------------------------------------------------------------------- */
const NIVEAUX = [
    { niveau: 1,  minScore: 0,     maxScore: 400,   speedY: 1.10 },
    // CORRECTION : 400 (et non 300), pour commencer là où finit le niveau 1
    { niveau: 2,  minScore: 400,   maxScore: 700,   speedY: 1.15 },
    { niveau: 3,  minScore: 700,   maxScore: 1200,  speedY: 1.20 },
    { niveau: 4,  minScore: 1200,  maxScore: 1800,  speedY: 1.23 },
    { niveau: 5,  minScore: 1800,  maxScore: 2500,  speedY: 1.27 },
    { niveau: 6,  minScore: 2500,  maxScore: 3400,  speedY: 1.33 },
    { niveau: 7,  minScore: 3400,  maxScore: 4400,  speedY: 1.38 },
    { niveau: 8,  minScore: 4400,  maxScore: 5500,  speedY: 1.46 },
    { niveau: 9,  minScore: 5500,  maxScore: 6800,  speedY: 1.55 },
    { niveau: 10, minScore: 6800,  maxScore: 8200,  speedY: 1.65 },
    { niveau: 11, minScore: 8200,  maxScore: 9800,  speedY: 1.76 },
    { niveau: 12, minScore: 9800,  maxScore: 11500, speedY: 1.88 },
    { niveau: 13, minScore: 11500, maxScore: 13500, speedY: 2.01 },
    { niveau: 14, minScore: 13500, maxScore: 16000, speedY: 2.15 },
    { niveau: 15, minScore: 16000, maxScore: null,  speedY: 2.30 },
];

/**
 * Renvoie la configuration d'un niveau (vitesse, scores mini et maxi).
 * Au-delà du dernier niveau, on renvoie le dernier.
 *
 * Correction par rapport à levels.py : la version Python ne renvoyait
 * jamais le niveau 15 (index décalé de 1), ce qui faisait monter le
 * niveau à chaque ligne passée au-delà de 16 000 points.
 *
 * @param {number} numero - numéro du niveau, à partir de 1
 * @returns {object} la ligne correspondante du tableau NIVEAUX
 */
function getConfigNiveau(numero) {
    const index = Math.min(numero, NIVEAUX.length) - 1;
    return NIVEAUX[index];
}


/* ---------------------------------------------------------------------
   3. ÉTAT DE LA PARTIE
   Toutes les valeurs qui changent pendant le jeu sont rangées dans un
   seul objet "etat". C'est l'équivalent des "self.xxx" de MainWidget.
   --------------------------------------------------------------------- */
const etat = {
    largeur: 0,             // largeur de l'écran de jeu (en pixels CSS)
    hauteur: 0,             // hauteur de l'écran de jeu

    currentOffsetY: 0,      // décalage vertical de la grille (défilement)
    currentYLoop: 0,        // nombre de lignes horizontales déjà passées
    currentOffsetX: 0,      // décalage horizontal (quand on tourne)
    currentSpeedX: 0,       // vitesse horizontale actuelle (0 = tout droit)
    speedY: 0,              // vitesse d'avancée, fixée par le niveau

    tilesCoordinates: [],   // liste des tuiles du terrain : [x, y, turbo]

    // Turbo
    turboSpeed: 1,          // multiplicateur de vitesse : 1 = normal
    turboCooldown: 0,       // tuiles à générer avant qu'un turbo soit possible
    minuteurTurbo: null,    // identifiant du setTimeout qui finira le turbo

    // Items et hyper vitesse
    items: [],              // items verts sur la piste : [x, y] (comme une tuile)
    jauge: 0,               // nombre d'items ramassés (0 à ITEMS_POUR_HYPER)
    hyper: false,           // true pendant l'hyper vitesse
    hyperPhase: null,       // "preparation", "boom", "ralenti" ou null
    hyperTemps: 0,          // secondes écoulées depuis le début de la phase
    hyperFacteur: 1,        // multiplicateur de vitesse actuel (1 à 3)
    colonneHyper: 0,        // colonne de la ligne droite (index de tuile)
    ligneDroiteFinY: -1,    // jusqu'à cette ligne, la piste est générée tout droit
    etoiles: [],            // traits de l'effet visuel : { angle, distance }
    jaugeAffichee: "",      // largeur actuelle de la jauge verte (majJauge)
    intensiteAffichee: -1,  // dernière intensité envoyée au CSS (évite de
                            // modifier le style à chaque image pour rien)
    shipCoordinates: [[0, 0], [0, 0], [0, 0]], // les 3 coins du vaisseau

    score: 0,
    meilleurScore: 0,
    niveau: 1,
    levelMinScore: 0,
    levelMaxScore: 0,

    // États du jeu
    partieCommencee: false, // false tant qu'on n'a pas appuyé sur START
    gameOver: false,
    pause: false,

    couleurVaisseau: COULEUR_VAISSEAU,
    sonCoupe: false,
    theme: null,            // "galaxy" ou "blackhole", null avant le choix

    // Touches ou flèches actuellement appuyées : "gauche", "droite"
    directionsAppuyees: new Set(),

    // Classement
    ticket: null,           // code de partie donné par le serveur au START
    classement: [],         // top 20 reçu du serveur

};


/* ---------------------------------------------------------------------
   4. ÉLÉMENTS DE LA PAGE ET SONS
   document.getElementById("x") récupère l'élément HTML qui a id="x".
   --------------------------------------------------------------------- */
const zoneJeu = document.getElementById("jeu");
const canvas = document.getElementById("ecran");
// Le "contexte 2D" est l'outil qui dessine dans le canvas
const ctx = canvas.getContext("2d");

const hudRecord = document.getElementById("hud-record");
const hudScore = document.getElementById("hud-score");
const hudNiveau = document.getElementById("hud-niveau");
const hudProgression = document.getElementById("hud-progression");
const hudHyper = document.getElementById("hud-hyper");

const menu = document.getElementById("menu");
const menuTitre = document.getElementById("menu-titre");
const menuBouton = document.getElementById("menu-bouton");
const choixTheme = document.getElementById("choix-theme");
const boutonsTheme = document.querySelectorAll(".theme-bouton");
const boutonChangerTheme = document.getElementById("bouton-changer-theme");

const pseudoFormulaire = document.getElementById("pseudo-formulaire");
const pseudoChamp = document.getElementById("pseudo-champ");
const pseudoBouton = document.getElementById("pseudo-bouton");
const pseudoMessage = document.getElementById("pseudo-message");
const classementListe = document.getElementById("classement-liste");
const classementVide = document.getElementById("classement-vide");

const boutonPause = document.getElementById("bouton-pause");
const boutonSon = document.getElementById("bouton-son");
const boutonPleinEcran = document.getElementById("bouton-plein-ecran");
const flecheGauche = document.getElementById("fleche-gauche");
const flecheDroite = document.getElementById("fleche-droite");

// Sons, avec le même volume que dans theme.py
const SONS = {
    intro: { element: document.getElementById("son-intro"), volume: 0.5 },
    musique: { element: document.getElementById("son-musique"), volume: 1 },
    debut: { element: document.getElementById("son-debut"), volume: 0.5 },
    restart: { element: document.getElementById("son-restart"), volume: 0.5 },
    niveau: { element: document.getElementById("son-niveau"), volume: 0.25 },
    vitesse: { element: document.getElementById("son-vitesse"), volume: 0.25 },
    impact: { element: document.getElementById("son-impact"), volume: 0.3 },
    voix: { element: document.getElementById("son-voix"), volume: 0.5 },
    boost: { element: document.getElementById("son-boost"), volume: 0.5 },
    item: { element: document.getElementById("son-item"), volume: 0.4 },
    hyperPrep: { element: document.getElementById("son-hyper-prep"), volume: 0.7 },
    hyper: { element: document.getElementById("son-hyper"), volume: 0.7 },
};

/**
 * Joue un son depuis le début.
 * Les navigateurs refusent de jouer un son tant que le joueur n'a pas
 * cliqué ou appuyé sur une touche : dans ce cas play() échoue, et on
 * ignore simplement l'erreur (le jeu continue sans ce son).
 *
 * @param {string} nom - nom du son dans l'objet SONS (ex. "debut")
 */
function jouerSon(nom) {
    if (etat.sonCoupe) {
        return;
    }
    // Son court déjà décodé : on passe par la Web Audio API (voir plus bas)
    if (jouerSonCourt(nom)) {
        return;
    }
    const son = SONS[nom];
    son.element.volume = son.volume;
    son.element.currentTime = 0; // revient au début si le son jouait déjà
    son.element.play().catch(function () {
        // Lecture refusée par le navigateur : pas grave, on continue.
    });
}

/**
 * Arrête un son et le remet au début.
 * @param {string} nom - nom du son dans l'objet SONS
 */
function arreterSon(nom) {
    SONS[nom].element.pause();
    SONS[nom].element.currentTime = 0;
}

/* Sons courts et fréquents : Web Audio API
   Sur mobile, relancer un <audio> (currentTime = 0 puis play()) oblige
   le navigateur à revenir au début du fichier MP3 et à relancer son
   lecteur : ça peut bloquer le jeu une fraction de seconde, à chaque
   tuile turbo ou item ramassé. La Web Audio API fait autrement : le son
   est décodé UNE fois en mémoire (un "tampon"), puis chaque lecture est
   quasi gratuite. On la garde pour les sons courts et fréquents ; la
   musique, les voix et les sons de l'hyper vitesse (qu'on met en pause)
   restent des <audio>. */
const SONS_COURTS = ["boost", "item", "niveau", "vitesse"];

// Le "contexte audio" est la table de mixage de la Web Audio API.
// Il est créé une seule fois, dans preparerAudio().
let contexteAudio = null;
// Sons décodés, rangés par chemin du fichier (ex. "sons/boost.mp3")
const tamponsAudio = {};
// Dernière lecture de chaque son court, pour pouvoir l'arrêter
const lecturesEnCours = {};

/**
 * Crée le contexte audio s'il n'existe pas encore, et le réveille.
 * Les navigateurs le laissent "suspendu" (muet) tant que le joueur n'a
 * pas touché la page : on rappelle donc cette fonction à chaque clic
 * sur START ou sur reprendre.
 */
function preparerAudio() {
    if (!contexteAudio) {
        // webkitAudioContext : ancien nom utilisé par Safari
        const ContexteAudio = window.AudioContext || window.webkitAudioContext;
        if (!ContexteAudio) {
            return; // navigateur trop ancien : les <audio> prendront le relais
        }
        contexteAudio = new ContexteAudio();
    }
    if (contexteAudio.state === "suspended") {
        contexteAudio.resume().catch(function () {});
    }
}

/**
 * Télécharge et décode les sons courts d'un dossier de thème.
 * fetch() récupère le fichier, decodeAudioData() le transforme en son
 * prêt à jouer. En cas d'erreur, le son n'est pas dans tamponsAudio et
 * jouerSon() utilise simplement l'élément <audio>.
 *
 * @param {string} dossier - ex. "sons/blackhole/"
 */
function chargerSonsCourts(dossier) {
    if (!contexteAudio) {
        return;
    }
    SONS_COURTS.forEach(function (nom) {
        const chemin = dossier + SONS[nom].element.dataset.fichier;
        if (tamponsAudio[chemin]) {
            return; // déjà chargé (thème déjà choisi plus tôt)
        }
        fetch(chemin)
            .then(function (reponse) { return reponse.arrayBuffer(); })
            .then(function (donnees) { return contexteAudio.decodeAudioData(donnees); })
            .then(function (tampon) { tamponsAudio[chemin] = tampon; })
            .catch(function () {
                // pas grave : ce son sera joué avec <audio>
            });
    });
}

/**
 * Joue un son court avec la Web Audio API, s'il est prêt.
 * Comme avec <audio>, une nouvelle lecture coupe la précédente.
 *
 * @param {string} nom - nom du son dans l'objet SONS
 * @returns {boolean} true si le son a été joué, false sinon (pas un son
 *   court, pas encore décodé, ou Web Audio indisponible)
 */
function jouerSonCourt(nom) {
    if (!contexteAudio || !etat.theme || !SONS_COURTS.includes(nom)) {
        return false;
    }
    const chemin = THEMES[etat.theme].dossierSons + SONS[nom].element.dataset.fichier;
    const tampon = tamponsAudio[chemin];
    if (!tampon) {
        return false;
    }
    // On coupe la lecture précédente de ce son (try : stop() lève une
    // erreur si elle était déjà finie, ce qui n'a aucune importance)
    if (lecturesEnCours[nom]) {
        try { lecturesEnCours[nom].stop(); } catch (erreur) { /* rien */ }
    }
    // Une "source" se joue une seule fois : on en crée une à chaque
    // lecture (c'est prévu pour, et c'est très léger). Le "gain" règle
    // le volume. Chemin du son : source -> volume -> haut-parleurs.
    const source = contexteAudio.createBufferSource();
    source.buffer = tampon;
    const volume = contexteAudio.createGain();
    volume.gain.value = SONS[nom].volume;
    source.connect(volume);
    volume.connect(contexteAudio.destination);
    source.start();
    lecturesEnCours[nom] = source;
    return true;
}


/* ---------------------------------------------------------------------
   5. TAILLE DE L'ÉCRAN
   Un canvas a deux tailles : sa taille affichée (en CSS) et sa taille
   en pixels réels. Sur un écran haute définition (téléphone, Mac), il y
   a 2 ou 3 pixels réels par pixel CSS ("devicePixelRatio"). Si on
   n'en tient pas compte, le dessin est flou.
   --------------------------------------------------------------------- */
function adapterTaille() {
    // Plafonné à 2 : sur les téléphones à 3 pixels réels par pixel CSS,
    // le canvas aurait 2,25 fois plus de pixels à dessiner à chaque image
    // pour une différence invisible à l'oeil sur un jeu en mouvement.
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    // Taille affichée, en pixels CSS
    etat.largeur = canvas.clientWidth;
    etat.hauteur = canvas.clientHeight;
    // Taille réelle du dessin
    canvas.width = Math.round(etat.largeur * ratio);
    canvas.height = Math.round(etat.hauteur * ratio);
    // Ensuite, on dessine en pixels CSS : le contexte multiplie tout
    // par "ratio" automatiquement.
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}


/* ---------------------------------------------------------------------
   6. PERSPECTIVE (transforms.py)
   On calcule tout le jeu "à plat", vu du dessus, puis cette fonction
   déforme chaque point pour donner l'illusion de la profondeur : plus
   un point est haut, plus il se rapproche du point de fuite.
   --------------------------------------------------------------------- */

/**
 * Transforme un point "à plat" en point "en perspective".
 * Les coordonnées sont celles de Kivy (y = 0 en bas).
 *
 * @param {number} x
 * @param {number} y
 * @returns {number[]} [x, y] après perspective
 */
function transformPerspective(x, y) {
    const pointX = etat.largeur / 2;
    const pointY = etat.hauteur * PERSPECTIVE_Y;

    // On ramène y dans l'intervalle [0, pointY]
    let linY = y * pointY / etat.hauteur;
    if (linY > pointY) {
        linY = pointY;
    }

    const diffX = x - pointX;
    const diffY = pointY - linY;
    // Facteur entre 1 (bas de l'écran) et 0 (point de fuite).
    // La puissance 4 accentue l'effet : les lignes se resserrent vite.
    const factorY = Math.pow(diffY / pointY, 4);

    const trX = pointX + diffX * factorY;
    const trY = pointY - factorY * pointY;
    return [trX, trY];
}

/**
 * Convertit un point "Kivy" (y vers le haut) en point "canvas"
 * (y vers le bas), après la perspective. C'est le seul endroit du
 * fichier où l'on retourne l'axe y.
 *
 * @param {number} x
 * @param {number} y
 * @returns {number[]} [x, y] prêts à être dessinés
 */
function versCanvas(x, y) {
    const [px, py] = transformPerspective(x, y);
    return [px, etat.hauteur - py];
}


/* ---------------------------------------------------------------------
   7. GRILLE, TERRAIN ET VAISSEAU
   --------------------------------------------------------------------- */

/**
 * Position x (à plat) de la ligne verticale numéro "index".
 * L'index 0 et l'index 1 encadrent le centre de l'écran.
 */
function getLineXFromIndex(index) {
    const centralLineX = etat.largeur / 2;
    const spacing = V_LINES_SPACING * etat.largeur;
    const offset = index - 0.5;
    return centralLineX + offset * spacing + etat.currentOffsetX;
}

/**
 * Position y (à plat) de la ligne horizontale numéro "index".
 */
function getLineYFromIndex(index) {
    const spacingY = H_LINES_SPACING * etat.hauteur;
    return index * spacingY - etat.currentOffsetY;
}

/**
 * Coordonnées (à plat) du coin bas-gauche d'une tuile.
 * Les tuiles sont repérées par des numéros de case (tiX, tiY) ;
 * on retire currentYLoop pour tenir compte du défilement.
 */
function getTileCoordinates(tiX, tiY) {
    const y = tiY - etat.currentYLoop;
    return [getLineXFromIndex(tiX), getLineYFromIndex(y)];
}

/**
 * Remplit le début du terrain avec une ligne droite, pour laisser au
 * joueur le temps de démarrer.
 */
function preFillTilesCoordinates() {
    for (let i = 0; i < NB_PRE_FILL_TILES; i++) {
        etat.tilesCoordinates.push([0, i, false]); // false = pas turbo
    }
}

/**
 * Supprime les tuiles déjà dépassées et en génère de nouvelles devant.
 * Le chemin avance tout droit, ou fait un virage à gauche ou à droite
 * au hasard, sans jamais sortir de la grille.
 */
function generateTilesCoordinates() {
    let lastX = 0;
    let lastY = 0;

    // 1. Supprimer les tuiles qui sont derrière le vaisseau.
    //    On parcourt la liste à l'envers : supprimer un élément ne
    //    décale ainsi pas ceux qu'il reste à vérifier.
    for (let i = etat.tilesCoordinates.length - 1; i >= 0; i--) {
        if (etat.tilesCoordinates[i][1] < etat.currentYLoop) {
            etat.tilesCoordinates.splice(i, 1); // retire 1 élément à l'index i
        }
    }
    // Pareil pour les items verts dépassés (filter garde ceux qui sont devant)
    etat.items = etat.items.filter(function ([x, y]) {
        return y >= etat.currentYLoop;
    });

    // 2. Repartir de la dernière tuile existante
    if (etat.tilesCoordinates.length > 0) {
        const derniere = etat.tilesCoordinates[etat.tilesCoordinates.length - 1];
        lastX = derniere[0];
        lastY = derniere[1] + 1;
    }

    // 3. Ajouter des tuiles jusqu'à en avoir NB_TILES
    for (let i = etat.tilesCoordinates.length; i < NB_TILES; i++) {
        // Hyper vitesse (et quelques lignes après) : ligne droite, sans
        // turbo ni item. "continue" passe directement au tour suivant.
        if (lastY <= etat.ligneDroiteFinY) {
            etat.tilesCoordinates.push([lastX, lastY, false]);
            lastY += 1;
            continue;
        }

        // Tirage au sort du turbo (generate_tiles_coordinates dans main.py) :
        // 1 chance sur TURBO_TILE_FREQUENCY, seulement si l'attente depuis
        // le dernier turbo est terminée.
        // Math.floor(Math.random() * N) donne un entier de 0 à N-1.
        let turbo = false;
        const tirage = Math.floor(Math.random() * TURBO_TILE_FREQUENCY);
        if (tirage === 0 && etat.turboCooldown <= 0) {
            turbo = true;
            etat.turboCooldown = TURBO_TILE_FREQUENCY;
        } else {
            etat.turboCooldown -= 1;
        }

        etat.tilesCoordinates.push([lastX, lastY, turbo]);

        // Tirage au sort d'un item vert, jamais sur une tuile turbo
        if (!turbo && Math.floor(Math.random() * ITEM_FREQUENCY) === 0) {
            etat.items.push([lastX, lastY]);
        }

        // Les tuiles d'un virage (ajoutées juste après) ne sont jamais turbo

        // 0 = tout droit, 1 = virage à droite, 2 = virage à gauche
        // Math.random() donne un nombre entre 0 et 1 (exclu) ;
        // Math.floor(x * 3) donne donc 0, 1 ou 2.
        let r = Math.floor(Math.random() * 3);

        // On force le virage si on arrive au bord de la grille
        if (lastX <= START_INDEX) {
            r = 1;
        }
        if (lastX + 1 >= END_INDEX) {
            r = 2;
        }

        if (r === 1) {
            lastX += 1;
            etat.tilesCoordinates.push([lastX, lastY, false]);
            lastY += 1;
            etat.tilesCoordinates.push([lastX, lastY, false]);
        }
        if (r === 2) {
            lastX -= 1;
            etat.tilesCoordinates.push([lastX, lastY, false]);
            lastY += 1;
            etat.tilesCoordinates.push([lastX, lastY, false]);
        }

        lastY += 1;
    }
}

/**
 * Calcule les 3 coins du vaisseau (à plat). Le vaisseau ne bouge pas :
 * c'est le terrain qui se déplace sous lui.
 */
function updateShip() {
    const centerX = etat.largeur / 2;
    const baseY = SHIP_BASE_Y * etat.hauteur;
    const halfWidth = SHIP_WIDTH * etat.largeur / 2;
    const shipHeight = SHIP_HEIGHT * etat.hauteur;

    etat.shipCoordinates[0] = [centerX - halfWidth, baseY];
    etat.shipCoordinates[1] = [centerX, baseY + shipHeight];
    etat.shipCoordinates[2] = [centerX + halfWidth, baseY];
}


/* ---------------------------------------------------------------------
   8. COLLISIONS
   Le vaisseau est "sur la piste" si au moins un de ses 3 coins est sur
   une tuile. Sinon : game over.
   --------------------------------------------------------------------- */

/**
 * Vérifie si le vaisseau touche au moins une tuile.
 * @returns {boolean} true si le vaisseau est sur la piste
 */
function checkShipCollisions() {
    // entries() donne à la fois la position (index) et la tuile
    for (const [index, [tiX, tiY, turbo]] of etat.tilesCoordinates.entries()) {
        // Les tuiles sont rangées de la plus proche à la plus lointaine :
        // inutile de tester celles qui sont loin devant.
        if (tiY > etat.currentYLoop + 1) {
            return false;
        }
        if (checkShipCollisionWithTile(tiX, tiY)) {
            // Tuile turbo touchée : on lance le turbo, puis la tuile
            // redevient normale pour ne pas le relancer à chaque image.
            if (turbo) {
                activerTurbo();
                etat.tilesCoordinates[index] = [tiX, tiY, false];
            }
            return true;
        }
    }
    return false;
}

/**
 * Vérifie si un des coins du vaisseau est à l'intérieur d'une tuile.
 */
function checkShipCollisionWithTile(tiX, tiY) {
    const [xmin, ymin] = getTileCoordinates(tiX, tiY);
    const [xmax, ymax] = getTileCoordinates(tiX + 1, tiY + 1);
    for (const [px, py] of etat.shipCoordinates) {
        if (xmin <= px && px <= xmax && ymin <= py && py <= ymax) {
            return true;
        }
    }
    return false;
}


/**
 * Vérifie si le vaisseau ramasse un item vert. La zone de ramassage est
 * plus petite que la tuile (de 20 % à 80 %) : il faut viser l'item.
 * Un item ramassé disparaît et remplit la jauge d'un cran.
 */
function verifierItems() {
    // On parcourt la liste à l'envers pour pouvoir retirer un item
    // sans décaler ceux qu'il reste à vérifier.
    for (let i = etat.items.length - 1; i >= 0; i--) {
        const [tiX, tiY] = etat.items[i];
        const [xmin, ymin] = getTileCoordinates(tiX + 0.2, tiY + 0.2);
        const [xmax, ymax] = getTileCoordinates(tiX + 0.8, tiY + 0.8);
        // some() renvoie true si AU MOINS un coin du vaisseau est dans la zone
        const touche = etat.shipCoordinates.some(function ([px, py]) {
            return xmin <= px && px <= xmax && ymin <= py && py <= ymax;
        });
        if (touche) {
            etat.items.splice(i, 1);
            ramasserItem();
            // On s'arrête là : si la jauge est pleine, activerHyper() vient
            // de vider etat.items, et la boucle lirait une case qui n'existe plus.
            return;
        }
    }
}

/**
 * Un item vient d'être ramassé : la jauge monte, et si elle est pleine,
 * l'hyper vitesse se déclenche.
 */
function ramasserItem() {
    jouerSon("item");
    etat.jauge += 1;
    if (etat.jauge >= ITEMS_POUR_HYPER) {
        activerHyper();
    }
    majJauge();
}


/* ---------------------------------------------------------------------
   8 ter. HYPER VITESSE
   Déroulé :
     1. activerHyper() : la piste devant est remplacée par une ligne
        droite, dans la colonne où se trouve le vaisseau ;
     2. avancerHyper(), appelée à chaque image, enchaîne les 3 phases
        (préparation, boom, ralentissement) et calcule la vitesse.
        Pendant ce temps, update() recentre le vaisseau, ignore les
        touches et ne teste plus le game over ;
     3. terminerHyper() : retour à la normale ; la piste reste droite
        encore HYPER_LIGNES_SORTIE lignes.
   --------------------------------------------------------------------- */

/**
 * Colonne de tuile qui se trouve sous le vaisseau (au centre de l'écran).
 * Le centre de la colonne c est à : largeur / 2 + c × espacement + décalage.
 * On cherche donc c pour que ce centre soit au milieu de l'écran.
 */
function colonneSousLeVaisseau() {
    const spacing = V_LINES_SPACING * etat.largeur;
    // Math.round arrondit à l'entier le plus proche
    return Math.round(-etat.currentOffsetX / spacing);
}

function activerHyper() {
    etat.hyper = true;
    etat.hyperPhase = "preparation";
    etat.hyperTemps = 0;
    etat.jauge = 0;
    finirTurbo(); // pas de turbo pendant l'hyper vitesse
    etat.couleurVaisseau = COULEUR_ITEM;

    // La ligne droite part de la colonne du vaisseau. On garde les tuiles
    // de la ligne actuelle (celle sous le vaisseau), on enlève toutes
    // celles de devant, puis on régénère : comme ligneDroiteFinY vaut
    // l'infini, generateTilesCoordinates() ne fait plus que du tout droit.
    etat.colonneHyper = colonneSousLeVaisseau();
    etat.ligneDroiteFinY = Infinity;
    etat.tilesCoordinates = etat.tilesCoordinates.filter(function ([x, y]) {
        return y <= etat.currentYLoop;
    });
    etat.tilesCoordinates.push([etat.colonneHyper, etat.currentYLoop, false]);
    etat.items = [];
    generateTilesCoordinates();

    arreterSon("hyperPrep");
    jouerSon("hyperPrep");
}

/**
 * "Lissage" d'une progression p (de 0 à 1) : la courbe part doucement,
 * accélère au milieu et arrive doucement (fonction "smoothstep").
 * Exemples : 0 -> 0, 0.5 -> 0.5, 1 -> 1, mais 0.1 -> 0.028.
 */
function lissage(p) {
    return p * p * (3 - 2 * p);
}

/**
 * Fait avancer l'hyper vitesse (appelée à chaque image par update) :
 * passe d'une phase à la suivante quand sa durée est écoulée, et
 * calcule le multiplicateur de vitesse hyperFacteur.
 * @param {number} dt - temps écoulé depuis l'image précédente (secondes)
 */
function avancerHyper(dt) {
    etat.hyperTemps += dt;

    // 1. Changement de phase quand la durée est écoulée
    if (etat.hyperPhase === "preparation" && etat.hyperTemps >= HYPER_PREPARATION) {
        etat.hyperPhase = "boom";
        etat.hyperTemps = 0;
        arreterSon("hyperPrep");
        jouerSon("hyper");
    } else if (etat.hyperPhase === "boom" && etat.hyperTemps >= HYPER_DURATION) {
        etat.hyperPhase = "ralenti";
        etat.hyperTemps = 0;
    } else if (etat.hyperPhase === "ralenti" && etat.hyperTemps >= HYPER_RALENTI) {
        terminerHyper();
        return;
    }

    // 2. Vitesse selon la phase. Math.min(1, ...) bloque la progression
    //    à 1 (100 %) pour ne jamais dépasser la valeur visée.
    if (etat.hyperPhase === "preparation") {
        // de x1 à x1.5, en douceur
        const p = lissage(etat.hyperTemps / HYPER_PREPARATION);
        etat.hyperFacteur = 1 + (HYPER_PREPARATION_MULT - 1) * p;
    } else if (etat.hyperPhase === "boom") {
        // de x1.5 à x3 en une fraction de seconde : c'est le "boom"
        const p = Math.min(1, etat.hyperTemps / HYPER_BOOM_MONTEE);
        etat.hyperFacteur = HYPER_PREPARATION_MULT + (HYPER_MULTIPLIER - HYPER_PREPARATION_MULT) * p;
    } else {
        // ralenti : de x3 à x1, en douceur
        const p = lissage(etat.hyperTemps / HYPER_RALENTI);
        etat.hyperFacteur = HYPER_MULTIPLIER - (HYPER_MULTIPLIER - 1) * p;
    }
}

/**
 * Temps d'hyper vitesse restant, en part du total (1 au début, 0 à la
 * fin). Sert à vider la jauge pendant l'hyper vitesse.
 */
function partHyperRestante() {
    const total = HYPER_PREPARATION + HYPER_DURATION + HYPER_RALENTI;
    let ecoule = etat.hyperTemps;
    if (etat.hyperPhase === "boom") {
        ecoule += HYPER_PREPARATION;
    } else if (etat.hyperPhase === "ralenti") {
        ecoule += HYPER_PREPARATION + HYPER_DURATION;
    }
    return Math.max(0, 1 - ecoule / total);
}

function terminerHyper() {
    etat.hyper = false;
    etat.hyperPhase = null;
    etat.hyperTemps = 0;
    etat.hyperFacteur = 1;
    etat.couleurVaisseau = COULEUR_VAISSEAU;
    // Encore quelques lignes droites après la fin, puis la piste
    // redevient normale (virages, turbos, items).
    etat.ligneDroiteFinY = etat.currentYLoop + HYPER_LIGNES_SORTIE;
    // Si le joueur garde une flèche appuyée, on la reprend en compte
    majDirection();
    majJauge();
}

/**
 * Met à jour la jauge verte du HUD. Pendant l'hyper vitesse, elle
 * montre le temps restant (elle se vide), sinon les items ramassés.
 */
function majJauge() {
    let remplissage;
    if (etat.hyper) {
        remplissage = partHyperRestante();
    } else {
        remplissage = etat.jauge / ITEMS_POUR_HYPER;
    }
    // Arrondi au pourcent : pendant l'hyper vitesse cette fonction est
    // appelée à chaque image, et modifier le style oblige le navigateur
    // à recalculer la page. On ne le fait donc que si la barre bouge
    // vraiment (1 % de la jauge, soit environ 1 pixel).
    const largeur = Math.round(remplissage * 100) + "%";
    if (largeur !== etat.jaugeAffichee) {
        hudHyper.style.width = largeur;
        etat.jaugeAffichee = largeur;
    }
    // classList.toggle(classe, condition) : ajoute la classe si la
    // condition est vraie, l'enlève sinon (la barre clignote en CSS)
    hudHyper.classList.toggle("en-hyper", etat.hyper);
}


/* ---------------------------------------------------------------------
   8 quater. TURBO (init_turbo et end_turbo dans main.py)
   --------------------------------------------------------------------- */

/**
 * Lance le turbo : son, vaisseau violet et vitesse augmentée.
 * Si un turbo est déjà en cours, il est prolongé : on annule sa fin
 * prévue (clearTimeout, l'équivalent de Clock.unschedule) et on en
 * programme une nouvelle TURBO_DURATION secondes plus tard.
 */
function activerTurbo() {
    jouerSon("boost");
    etat.couleurVaisseau = COULEUR_TURBO;
    etat.turboSpeed = TURBO_MULTIPLIER;
    clearTimeout(etat.minuteurTurbo);
    etat.minuteurTurbo = setTimeout(finirTurbo, TURBO_DURATION * 1000);
}

/**
 * Termine le turbo : le vaisseau redevient noir et retrouve sa vitesse.
 */
function finirTurbo() {
    clearTimeout(etat.minuteurTurbo);
    etat.minuteurTurbo = null;
    etat.couleurVaisseau = COULEUR_VAISSEAU;
    etat.turboSpeed = 1;
}


/* ---------------------------------------------------------------------
   9. SCORE, NIVEAUX ET MEILLEUR SCORE
   --------------------------------------------------------------------- */

/**
 * Change le score, puis vérifie s'il faut changer de niveau
 * (équivalent de on_score dans main.py, que Kivy appelait tout seul).
 */
function changerScore(nouveauScore) {
    if (nouveauScore === etat.score) {
        return;
    }
    etat.score = nouveauScore;

    if (etat.score < 20) {
        etat.niveau = 1;
        appliquerNiveau();
    } else if (etat.levelMaxScore !== null && etat.score >= etat.levelMaxScore) {
        etat.niveau += 1;
        appliquerNiveau();
    }
    majHud();
}

/**
 * Applique la vitesse et les scores du niveau actuel. À partir du
 * niveau 2, on joue les sons de passage de niveau et le vaisseau
 * devient bleu pendant 2 secondes.
 */
function appliquerNiveau() {
    const config = getConfigNiveau(etat.niveau);
    etat.levelMinScore = config.minScore;
    etat.levelMaxScore = config.maxScore;
    etat.speedY = config.speedY;

    if (etat.niveau !== 1) {
        jouerSon("vitesse");
        jouerSon("niveau");
        // Pendant l'hyper vitesse, le vaisseau garde sa couleur verte
        if (!etat.hyper) {
            etat.couleurVaisseau = COULEUR_VAISSEAU_NIVEAU;
            // setTimeout(fonction, délai) lance la fonction plus tard
            // (délai en millisecondes) : ici, 2 secondes.
            setTimeout(function () {
                if (!etat.hyper) {
                    etat.couleurVaisseau = COULEUR_VAISSEAU;
                }
            }, 2000);
        }
    }
}

/**
 * Met à jour le tableau de score affiché en haut à gauche.
 */
function majHud() {
    hudRecord.textContent = etat.meilleurScore;
    hudScore.textContent = etat.score;
    hudNiveau.textContent = etat.niveau;

    // Barre de progression : part du score faite dans le niveau actuel
    let progression = 1;
    if (etat.levelMaxScore !== null) {
        const etendue = etat.levelMaxScore - etat.levelMinScore;
        progression = (etat.score - etat.levelMinScore) / etendue;
    }
    // On borne entre 0 et 1 pour ne jamais dépasser la barre
    progression = Math.max(0, Math.min(1, progression));
    hudProgression.style.width = (progression * 100) + "%";
}

/**
 * Lit le meilleur score enregistré dans le navigateur.
 * localStorage garde des données même après avoir fermé la page
 * (comme le fichier game_data.json de la version Kivy).
 * Le try/catch évite un plantage si le navigateur bloque le stockage
 * (navigation privée stricte, par exemple).
 */
function chargerMeilleurScore() {
    try {
        etat.meilleurScore = Number(localStorage.getItem(CLE_RECORD)) || 0;
        etat.sonCoupe = localStorage.getItem(CLE_SON) === "oui";
    } catch (erreur) {
        etat.meilleurScore = 0;
    }
}

function sauverMeilleurScore() {
    try {
        localStorage.setItem(CLE_RECORD, String(etat.meilleurScore));
    } catch (erreur) {
        // Stockage impossible : le record ne sera pas gardé, tant pis.
    }
}


/* ---------------------------------------------------------------------
   10. DESSIN
   À chaque image, on efface tout puis on dessine, dans l'ordre :
   les lignes verticales, les lignes horizontales, les tuiles, puis le
   vaisseau par-dessus (même ordre que dans main.py).
   --------------------------------------------------------------------- */

/**
 * Trace un segment entre deux points "à plat".
 */
function dessinerLigne(x1, y1, x2, y2) {
    const [ax, ay] = versCanvas(x1, y1);
    const [bx, by] = versCanvas(x2, y2);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
}

/**
 * Remplit une forme (tuile ou vaisseau) à partir d'une liste de points
 * "à plat".
 * @param {number[][]} points - liste de [x, y]
 * @param {string} couleur - couleur CSS de remplissage
 */
function remplirForme(points, couleur) {
    ctx.fillStyle = couleur;
    ctx.beginPath();
    points.forEach(function ([x, y], i) {
        const [cx, cy] = versCanvas(x, y);
        if (i === 0) {
            ctx.moveTo(cx, cy); // premier point : on pose le crayon
        } else {
            ctx.lineTo(cx, cy); // points suivants : on trace
        }
    });
    ctx.closePath();
    ctx.fill();
}

function dessiner() {
    // Effacer l'image précédente (le fond étoilé est une image CSS
    // derrière le canvas, il reste visible car le canvas est transparent)
    ctx.clearRect(0, 0, etat.largeur, etat.hauteur);

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;

    // Lignes verticales.
    // Attention : en Python, le code faisait vertical_lines[i] avec i
    // négatif (-5 à 6). En JavaScript, tableau[-1] n'existe pas : ici,
    // on n'a pas besoin de tableau, on dessine directement chaque ligne.
    for (let i = START_INDEX; i <= END_INDEX; i++) {
        const lineX = getLineXFromIndex(i);
        dessinerLigne(lineX, 0, lineX, etat.hauteur);
    }

    // Lignes horizontales, de la première à la dernière ligne verticale
    const xmin = getLineXFromIndex(START_INDEX);
    const xmax = getLineXFromIndex(END_INDEX);
    for (let i = 0; i < H_NB_LINES; i++) {
        const lineY = getLineYFromIndex(i);
        dessinerLigne(xmin, lineY, xmax, lineY);
    }

    // Tuiles (seulement les NB_TILES premières, comme dans Kivy)
    const nbTuiles = Math.min(NB_TILES, etat.tilesCoordinates.length);
    for (let i = 0; i < nbTuiles; i++) {
        const [tiX, tiY, turbo] = etat.tilesCoordinates[i];
        const [x1, y1] = getTileCoordinates(tiX, tiY);
        const [x2, y2] = getTileCoordinates(tiX + 1, tiY + 1);
        // Violet si c'est une tuile turbo, blanc sinon
        // (condition ? siVrai : siFaux est un "if" écrit sur une ligne)
        const couleur = turbo ? COULEUR_TURBO : COULEUR_TUILE;
        // Les 4 coins de la tuile, dans l'ordre du tour
        remplirForme([[x1, y1], [x1, y2], [x2, y2], [x2, y1]], couleur);
    }

    // Items verts : un petit losange au centre de leur tuile, entouré
    // d'un halo. Le halo est un 2e losange plus grand et à moitié
    // transparent, dessiné dessous : le flou "shadowBlur" faisait le
    // même effet mais coûtait très cher sur téléphone à chaque image.
    for (const [tiX, tiY] of etat.items) {
        ctx.globalAlpha = 0.35;
        remplirForme(losangeItem(tiX, tiY, ITEM_TAILLE * 1.7), COULEUR_ITEM);
        ctx.globalAlpha = 1;
        remplirForme(losangeItem(tiX, tiY, ITEM_TAILLE), COULEUR_ITEM);
    }

    // Vaisseau
    remplirForme(etat.shipCoordinates, etat.couleurVaisseau);

    // Effet hyper vitesse, par-dessus le reste
    dessinerEffetHyper();
}

/**
 * Intensité de l'effet hyper vitesse : 0 = vitesse normale,
 * 1 = vitesse maximale. Elle suit hyperFacteur : légère pendant la
 * préparation (0,25), pleine pendant le boom, puis elle redescend.
 */
function intensiteHyper() {
    return (etat.hyperFacteur - 1) / (HYPER_MULTIPLIER - 1);
}

/**
 * Fait avancer les traits lumineux de l'effet (appelée par update).
 * Chaque trait part du point de fuite et s'en éloigne de plus en plus
 * vite (vitesse proportionnelle à sa distance) : c'est ce qui donne
 * l'impression de foncer dans les étoiles.
 * @param {number} dt - temps écoulé depuis l'image précédente (secondes)
 */
function animerEtoiles(dt) {
    const intensite = intensiteHyper();
    if (intensite <= 0.01) {
        etat.etoiles = [];
        return;
    }
    // Création des traits au premier passage
    while (etat.etoiles.length < NB_ETOILES) {
        etat.etoiles.push(nouvelleEtoile());
    }
    const distanceMax = Math.max(etat.largeur, etat.hauteur);
    etat.etoiles.forEach(function (etoile, i) {
        etoile.distance += etoile.distance * (1 + 4 * intensite) * dt;
        if (etoile.distance > distanceMax) {
            etat.etoiles[i] = nouvelleEtoile(); // sorti de l'écran : on recycle
        }
    });
}

/**
 * Crée un trait lumineux : une direction au hasard (angle en radians,
 * de 0 à 2π = un tour complet) et une distance de départ près du centre.
 */
function nouvelleEtoile() {
    return {
        angle: Math.random() * Math.PI * 2,
        distance: 5 + Math.random() * etat.largeur * 0.15,
    };
}

/**
 * Calcule les 4 coins d'un losange centré sur une tuile, prêts à
 * dessiner. Les coordonnées à virgule (x + 0.5) donnent le centre de la
 * tuile, et la perspective réduit toute seule les items lointains.
 *
 * @param {number} tiX - colonne de la tuile
 * @param {number} tiY - ligne de la tuile
 * @param {number} taille - demi-diagonale du losange, en tuiles
 * @returns {number[][]} les 4 coins [x, y] à l'écran
 */
function losangeItem(tiX, tiY, taille) {
    const cx = tiX + 0.5;
    const cy = tiY + 0.5;
    return [
        [cx, cy - taille],   // bas
        [cx - taille, cy],   // gauche
        [cx, cy + taille],   // haut
        [cx + taille, cy],   // droite
    ].map(function ([x, y]) {
        return getTileCoordinates(x, y); // grille -> écran à plat
    });
}

/**
 * Dessine l'effet hyper vitesse : éclair et traits lumineux.
 * Le zoom du fond et les bords assombris sont faits en CSS (variable
 * --hyper, voir galaxy.css).
 */
function dessinerEffetHyper() {
    const intensite = intensiteHyper();

    // On ne touche au style que si la valeur a changé : modifier le CSS
    // à chaque image, même avec la même valeur, coûte pour rien.
    const arrondi = Math.round(intensite * 100) / 100;
    if (arrondi !== etat.intensiteAffichee) {
        zoneJeu.style.setProperty("--hyper", arrondi);
        etat.intensiteAffichee = arrondi;
    }
    if (intensite <= 0.01) {
        return;
    }

    // Éclair blanc au tout début du boom (il s'efface en 0,3 seconde)
    if (etat.hyperPhase === "boom" && etat.hyperTemps < 0.3) {
        ctx.fillStyle = "rgba(255, 255, 255, " + (0.6 * (1 - etat.hyperTemps / 0.3)) + ")";
        ctx.fillRect(0, 0, etat.largeur, etat.hauteur);
    }

    // Point de fuite, en coordonnées du canvas (y vers le bas)
    const fuiteX = etat.largeur / 2;
    const fuiteY = etat.hauteur * (1 - PERSPECTIVE_Y);

    // 1. Traits lumineux : plus l'intensité est forte, plus ils sont longs
    ctx.strokeStyle = "rgba(225, 255, 235, " + intensite + ")";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const etoile of etat.etoiles) {
        const longueur = etoile.distance * 0.6 * intensite;
        const dx = Math.cos(etoile.angle);
        const dy = Math.sin(etoile.angle);
        ctx.moveTo(fuiteX + dx * etoile.distance, fuiteY + dy * etoile.distance);
        ctx.lineTo(fuiteX + dx * (etoile.distance + longueur),
                   fuiteY + dy * (etoile.distance + longueur));
    }
    ctx.stroke();

}


/* ---------------------------------------------------------------------
   11. BOUCLE DE JEU
   requestAnimationFrame(fonction) demande au navigateur d'appeler la
   fonction juste avant d'afficher l'image suivante (environ 60 fois par
   seconde). C'est l'équivalent de Clock.schedule_interval dans Kivy.
   --------------------------------------------------------------------- */
let tempsPrecedent = null;

/**
 * Appelée à chaque image.
 * @param {number} temps - instant actuel en millisecondes (fourni par
 *                         le navigateur)
 */
function update(temps) {
    // dt = temps écoulé depuis l'image précédente, en secondes.
    // On le limite à 1/20 s : si l'onglet a été mis en arrière-plan,
    // dt pourrait valoir plusieurs secondes et le vaisseau "sauterait".
    let dt = 0;
    if (tempsPrecedent !== null) {
        dt = Math.min((temps - tempsPrecedent) / 1000, 1 / 20);
    }
    tempsPrecedent = temps;

    // time_factor = 1 à 60 images par seconde. Il rend la vitesse du jeu
    // identique sur un écran à 60 Hz ou à 144 Hz.
    const timeFactor = dt * 60;

    updateShip();

    if (etat.partieCommencee && !etat.gameOver && !etat.pause) {
        // Hyper vitesse : compte à rebours (il ne tourne pas pendant la
        // pause, puisqu'on est dans le "if" de la partie en cours)
        if (etat.hyper) {
            avancerHyper(dt);
            majJauge();
        }
        animerEtoiles(dt);

        // Avancer (défilement vertical) : vitesse du niveau x turbo x hyper
        const speedY = etat.speedY * etat.turboSpeed * etat.hyperFacteur
                       * etat.hauteur / 100;
        etat.currentOffsetY += speedY * timeFactor;

        // Chaque fois qu'on dépasse une ligne horizontale : +10 points
        // et on génère la suite du terrain.
        const spacingY = H_LINES_SPACING * etat.hauteur;
        while (etat.currentOffsetY >= spacingY) {
            etat.currentOffsetY -= spacingY;
            etat.currentYLoop += 1;
            changerScore(etat.currentYLoop * 10);
            generateTilesCoordinates();
        }

        if (etat.hyper) {
            // Hyper vitesse : les touches sont ignorées et le vaisseau se
            // recentre doucement sur la ligne droite (même principe que
            // hyperFacteur : on se rapproche de la cible à chaque image).
            const spacing = V_LINES_SPACING * etat.largeur;
            const cibleX = -etat.colonneHyper * spacing;
            etat.currentOffsetX += (cibleX - etat.currentOffsetX) * Math.min(1, dt * 6);
        } else {
            // Tourner (défilement horizontal)
            const speedX = etat.currentSpeedX * etat.largeur / 100;
            etat.currentOffsetX += speedX * timeFactor;
            verifierItems();
        }
    }

    // Pendant l'hyper vitesse, le vaisseau est invincible
    if (!etat.gameOver && !etat.hyper && !checkShipCollisions()) {
        declencherGameOver();
    }

    dessiner();
    requestAnimationFrame(update);
}


/* ---------------------------------------------------------------------
   12. MENU, PAUSE, GAME OVER
   --------------------------------------------------------------------- */

/**
 * Remet le terrain et le score à zéro pour une nouvelle partie.
 */
function resetGame() {
    etat.currentOffsetY = 0;
    etat.currentYLoop = 0;
    etat.currentSpeedX = 0;
    etat.currentOffsetX = 0;
    etat.directionsAppuyees.clear();
    // Turbo : on arrête celui en cours et on remet l'attente de départ
    // (avant generateTilesCoordinates, qui s'en sert)
    finirTurbo();
    etat.turboCooldown = TURBO_COOLDOWN_DEPART;
    // Items et hyper vitesse : tout repart de zéro
    etat.items = [];
    etat.jauge = 0;
    etat.hyper = false;
    etat.hyperPhase = null;
    etat.hyperTemps = 0;
    etat.hyperFacteur = 1;
    etat.ligneDroiteFinY = -1;
    etat.etoiles = [];
    arreterSon("hyperPrep");
    arreterSon("hyper");
    majJauge();
    etat.tilesCoordinates = [];
    preFillTilesCoordinates();
    generateTilesCoordinates();
    // Au départ, on force le niveau 1 (même si le score valait déjà 0)
    etat.score = 0;
    etat.niveau = 1;
    appliquerNiveau();
    etat.gameOver = false;
    majHud();
}

/**
 * Affiche le menu avec un titre et un texte de bouton.
 */
function afficherMenu(titre, texteBouton) {
    menu.classList.remove("en-choix");
    menuTitre.textContent = titre;
    menuBouton.textContent = texteBouton;
    // En pause, le CSS cache le classement (classe "en-pause")
    menu.classList.toggle("en-pause", texteBouton === "PAUSE");
    pseudoFormulaire.hidden = true;
    menu.hidden = false;
    boutonPause.hidden = true;
    // On place le focus sur le bouton : la touche Entrée le déclenche
    menuBouton.focus();
}

function cacherMenu() {
    menu.hidden = true;
    boutonPause.hidden = false;
    // On retire le focus du bouton, sinon la barre d'espace ou Entrée
    // pourrait le "cliquer" à nouveau pendant la partie.
    menuBouton.blur();
}

function declencherGameOver() {
    etat.gameOver = true;
    arreterSon("musique");
    jouerSon("impact");

    if (etat.score > etat.meilleurScore) {
        etat.meilleurScore = etat.score;
        sauverMeilleurScore();
        majHud();
    }

    afficherMenu("GAME OVER", "RESTART");
    proposerPseudo();

    // La voix "game over" 1 seconde après l'impact, sauf si le joueur
    // a déjà relancé une partie entre-temps.
    setTimeout(function () {
        if (etat.gameOver) {
            jouerSon("voix");
        }
    }, 1000);
}

function mettreEnPause() {
    // Pas de pause avant le début, pendant un game over ou déjà en pause
    if (!etat.partieCommencee || etat.gameOver || etat.pause) {
        return;
    }
    etat.pause = true;
    SONS.musique.element.pause(); // pause() sans revenir au début
    SONS.hyperPrep.element.pause();
    SONS.hyper.element.pause();
    afficherMenu("", "PAUSE");
}

function reprendre() {
    etat.pause = false;
    preparerAudio();
    cacherMenu();
    if (!etat.sonCoupe) {
        SONS.musique.element.play().catch(function () {});
        // Le son de la phase en cours reprend là où il s'était arrêté
        if (etat.hyperPhase === "preparation") {
            SONS.hyperPrep.element.play().catch(function () {});
        } else if (etat.hyper) {
            SONS.hyper.element.play().catch(function () {});
        }
    }
}

/**
 * Clic sur le bouton du menu : reprendre, commencer ou recommencer.
 * (on_menu_buton_pressed dans main.py)
 */
function onMenuBoutonPresse() {
    if (etat.pause) {
        reprendre();
        return;
    }

    // Le clic du joueur autorise le son : on réveille la Web Audio API
    preparerAudio();

    // Coupe la voix d'introduction si elle n'est pas finie
    arreterSon("intro");

    if (etat.gameOver) {
        jouerSon("restart");
    } else {
        jouerSon("debut");
    }

    resetGame();
    etat.partieCommencee = true;
    cacherMenu();
    demanderTicket();

    arreterSon("musique");
    jouerSon("musique");
}


/* ---------------------------------------------------------------------
   12 bis. CHOIX DU THÈME
   À l'ouverture de la page, le menu propose les deux thèmes. Une fois le
   thème choisi, on charge ses sons, on change le fond et la police, puis
   on affiche le menu START habituel : le jeu démarre ensuite normalement.
   --------------------------------------------------------------------- */

/**
 * Lit le thème mémorisé dans le navigateur lors d'une visite précédente.
 * @returns {string|null} "galaxy" ou "blackhole", ou null si aucun thème
 *   valide n'est mémorisé (première visite, valeur inconnue, ou
 *   localStorage bloqué par le navigateur).
 */
function lireThemeEnregistre() {
    let nom = null;
    try {
        nom = localStorage.getItem(CLE_THEME);
    } catch (erreur) {
        // localStorage bloqué : pas de thème mémorisé
    }
    // On vérifie que la valeur correspond bien à un thème existant
    // (quelqu'un pourrait l'avoir modifiée à la main).
    return THEMES[nom] ? nom : null;
}

/**
 * Affiche les deux boutons de choix du thème dans le menu.
 * Le dernier thème choisi (gardé dans le navigateur) reçoit le focus :
 * la touche Entrée suffit pour le reprendre.
 */
function afficherChoixTheme() {
    menu.classList.add("en-choix");
    menu.classList.remove("en-pause");
    pseudoFormulaire.hidden = true;
    menu.hidden = false;
    boutonPause.hidden = true;

    const nomFocus = lireThemeEnregistre() || "galaxy";
    boutonsTheme.forEach(function (bouton) {
        if (bouton.dataset.theme === nomFocus) {
            bouton.focus();
        }
    });
}

/**
 * Applique un thème : sons, fond, police et titre.
 * @param {string} nom - "galaxy" ou "blackhole" (clé de THEMES)
 */
function appliquerTheme(nom) {
    const theme = THEMES[nom];
    etat.theme = nom;

    // Fond et police : le CSS s'adapte à l'attribut data-theme
    document.body.dataset.theme = nom;

    // Sons : même nom de fichier, mais dans le dossier du thème
    Object.values(SONS).forEach(function (son) {
        son.element.pause();
        son.element.src = theme.dossierSons + son.element.dataset.fichier;
    });
    // Sons courts : décodés à l'avance pour la Web Audio API
    preparerAudio();
    chargerSonsCourts(theme.dossierSons);

    try {
        localStorage.setItem(CLE_THEME, nom);
    } catch (erreur) {
        // pas grave : le thème ne sera simplement pas mémorisé
    }
}

/**
 * Clic sur un des deux thèmes : on l'applique, on joue la voix
 * d'introduction (comme au lancement de la version Kivy), puis on
 * affiche le menu START.
 */
function onThemeChoisi(evenement) {
    const nom = evenement.currentTarget.dataset.theme;
    appliquerTheme(nom);
    jouerSon("intro");
    afficherMenu(THEMES[nom].titre, "START");
}


/* ---------------------------------------------------------------------
   13. COMMANDES
   Le vaisseau tourne tant qu'une direction est appuyée. On garde la
   liste des directions appuyées : si on lâche "droite" alors que
   "gauche" est encore appuyée, le vaisseau continue vers la gauche.
   (Dans Kivy, lâcher n'importe quelle touche arrêtait le virage.)
   --------------------------------------------------------------------- */

/**
 * Recalcule la vitesse horizontale à partir des directions appuyées.
 * Attention au sens : c'est la grille qui bouge, pas le vaisseau.
 * Pour aller à gauche, la grille glisse vers la droite (+SPEED_X).
 */
function majDirection() {
    const gauche = etat.directionsAppuyees.has("gauche");
    const droite = etat.directionsAppuyees.has("droite");
    if (gauche && !droite) {
        etat.currentSpeedX = SPEED_X;
    } else if (droite && !gauche) {
        etat.currentSpeedX = -SPEED_X;
    } else {
        etat.currentSpeedX = 0;
    }
}

function appuyer(direction) {
    etat.directionsAppuyees.add(direction);
    majDirection();
}

function relacher(direction) {
    etat.directionsAppuyees.delete(direction);
    majDirection();
}

/**
 * Clavier : flèches gauche / droite pour tourner, flèche haut, P ou
 * Échap pour la pause.
 */
function brancherClavier() {
    document.addEventListener("keydown", function (evenement) {
        // Si le joueur écrit son pseudo, les touches servent à écrire :
        // on ne les utilise pas pour le jeu (sinon "p" mettrait en pause).
        if (evenement.target === pseudoChamp) {
            return;
        }
        const touche = evenement.key;
        if (touche === "ArrowLeft") {
            appuyer("gauche");
        } else if (touche === "ArrowRight") {
            appuyer("droite");
        } else if (touche === "ArrowUp" || touche === "p" || touche === "P" || touche === "Escape") {
            mettreEnPause();
        } else {
            return; // autre touche : on laisse le navigateur faire
        }
        // Empêche les flèches de faire défiler la page
        evenement.preventDefault();
    });

    document.addEventListener("keyup", function (evenement) {
        if (evenement.key === "ArrowLeft") {
            relacher("gauche");
        } else if (evenement.key === "ArrowRight") {
            relacher("droite");
        }
    });
}

/**
 * Flèches tactiles. On utilise les "pointer events", qui marchent avec
 * le doigt comme avec la souris. setPointerCapture garde le contact
 * même si le doigt glisse un peu hors du bouton.
 *
 * @param {HTMLElement} bouton - la flèche
 * @param {string} direction - "gauche" ou "droite"
 */
function brancherFlecheTactile(bouton, direction) {
    bouton.addEventListener("pointerdown", function (evenement) {
        evenement.preventDefault();
        bouton.setPointerCapture(evenement.pointerId);
        bouton.classList.add("appuyee");
        appuyer(direction);
        // Petite vibration (Android uniquement, ignorée ailleurs)
        if (navigator.vibrate) {
            navigator.vibrate(12);
        }
    });

    // Le doigt se lève, ou le système annule le contact (appel entrant...)
    function fin() {
        bouton.classList.remove("appuyee");
        relacher(direction);
    }
    bouton.addEventListener("pointerup", fin);
    bouton.addEventListener("pointercancel", fin);
    bouton.addEventListener("lostpointercapture", fin);

    // Empêche le menu "clic droit / appui long" sur la flèche
    bouton.addEventListener("contextmenu", function (evenement) {
        evenement.preventDefault();
    });
}

/**
 * Bouton son : coupe ou remet le son, et retient le choix.
 */
function majBoutonSon() {
    boutonSon.classList.toggle("muet", etat.sonCoupe);
    boutonSon.setAttribute("aria-label", etat.sonCoupe ? "Remettre le son" : "Couper le son");
}

function basculerSon() {
    etat.sonCoupe = !etat.sonCoupe;
    if (etat.sonCoupe) {
        // On coupe tous les sons en cours
        Object.keys(SONS).forEach(function (nom) {
            SONS[nom].element.pause();
        });
        // ... y compris les sons courts joués par la Web Audio API
        Object.values(lecturesEnCours).forEach(function (source) {
            try { source.stop(); } catch (erreur) { /* déjà fini */ }
        });
    } else if (etat.partieCommencee && !etat.gameOver && !etat.pause) {
        SONS.musique.element.play().catch(function () {});
    }
    try {
        localStorage.setItem(CLE_SON, etat.sonCoupe ? "oui" : "non");
    } catch (erreur) {
        // pas grave si le choix n'est pas retenu
    }
    majBoutonSon();
    boutonSon.blur();
}

/**
 * Plein écran : utile sur téléphone pour cacher la barre d'adresse.
 * Sur Android, on essaie aussi de bloquer l'écran à l'horizontale.
 */
function basculerPleinEcran() {
    if (document.fullscreenElement) {
        document.exitFullscreen();
        return;
    }
    zoneJeu.requestFullscreen().then(function () {
        if (screen.orientation && screen.orientation.lock) {
            screen.orientation.lock("landscape").catch(function () {
                // Non supporté (ordinateur, iPhone) : pas grave
            });
        }
    }).catch(function () {
        // Plein écran refusé : on reste en mode normal
    });
    boutonPleinEcran.blur();
}

function brancherBoutons() {
    menuBouton.addEventListener("click", onMenuBoutonPresse);
    boutonsTheme.forEach(function (bouton) {
        bouton.addEventListener("click", onThemeChoisi);
    });
    boutonChangerTheme.addEventListener("click", function () {
        arreterSon("intro");
        afficherChoixTheme();
    });
    boutonPause.addEventListener("click", function () {
        mettreEnPause();
        boutonPause.blur();
    });
    boutonSon.addEventListener("click", basculerSon);

    // Certains navigateurs (iPhone) n'ont pas le plein écran : on cache
    // alors le bouton au lieu de laisser un bouton qui ne fait rien.
    if (zoneJeu.requestFullscreen) {
        boutonPleinEcran.addEventListener("click", basculerPleinEcran);
    } else {
        boutonPleinEcran.hidden = true;
    }

    pseudoFormulaire.addEventListener("submit", envoyerScore);

    brancherFlecheTactile(flecheGauche, "gauche");
    brancherFlecheTactile(flecheDroite, "droite");

    // Pause automatique quand on change d'onglet ou qu'on verrouille
    // le téléphone, pour ne pas perdre la partie.
    document.addEventListener("visibilitychange", function () {
        if (document.hidden) {
            mettreEnPause();
        }
    });

    // Si la fenêtre perd le focus pendant qu'une touche est appuyée, on
    // ne recevra jamais le "keyup" : on relâche tout par sécurité.
    window.addEventListener("blur", function () {
        etat.directionsAppuyees.clear();
        majDirection();
    });

    // Quand la taille de la zone de jeu change (fenêtre redimensionnée,
    // téléphone tourné, plein écran), on adapte le canvas.
    new ResizeObserver(adapterTaille).observe(canvas);
}


/* ---------------------------------------------------------------------
   14. CLASSEMENT PUBLIC
   Le jeu discute avec le script PHP du serveur grâce à fetch(), qui
   envoie une requête HTTP sans recharger la page. fetch() est
   "asynchrone" : la réponse arrive plus tard. Les mots-clés async et
   await permettent d'écrire ce code comme s'il était dans l'ordre.

   Si le serveur ne répond pas (pas d'Internet, test en local sans
   PHP...), le jeu continue de marcher normalement, sans classement.
   --------------------------------------------------------------------- */

/**
 * Envoie une requête POST au serveur avec des données JSON.
 * @param {object} donnees - ce qu'on envoie (ex. { action: "debut" })
 * @returns {Promise<object>} la réponse du serveur, décodée
 */
async function envoyerAuServeur(donnees) {
    const reponse = await fetch(API_CLASSEMENT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(donnees),
    });
    const resultat = await reponse.json();
    // reponse.ok est faux si le serveur a renvoyé une erreur (400, 429...)
    if (!reponse.ok) {
        const erreur = new Error(resultat.erreur || "Erreur du serveur.");
        // Le serveur indique si la partie (ticket) a été consommée malgré
        // l'erreur. Par défaut, on considère que oui.
        erreur.ticketUtilise = resultat.ticketUtilise !== false;
        throw erreur;
    }
    return resultat;
}

/**
 * Télécharge le classement et l'affiche.
 */
async function chargerClassement() {
    try {
        const reponse = await fetch(API_CLASSEMENT + "?action=classement");
        // CORRECTION : si le serveur répond par une erreur (503...), sa
        // réponse ne contient pas de classement. Avant, on affichait alors
        // "Aucun score, sois le premier" au lieu de "indisponible".
        if (!reponse.ok) {
            throw new Error("Erreur du serveur");
        }
        const resultat = await reponse.json();
        if (!Array.isArray(resultat.classement)) {
            throw new Error("Réponse inattendue");
        }
        etat.classement = resultat.classement;
        afficherClassement(null);
    } catch (erreur) {
        classementVide.textContent = "Classement indisponible.";
    }
}

/**
 * Affiche le classement dans la liste du menu.
 *
 * SÉCURITÉ : on crée les éléments un par un et on remplit leur texte
 * avec textContent, JAMAIS avec innerHTML. Si quelqu'un réussissait à
 * enregistrer un pseudo contenant du code HTML ou JavaScript, il
 * serait affiché comme du simple texte, sans être exécuté (protection
 * contre la faille "XSS").
 *
 * @param {string|null} monPseudo - pseudo à mettre en valeur, ou null
 */
function afficherClassement(monPseudo) {
    // On vide la liste avant de la remplir à nouveau
    classementListe.replaceChildren();

    etat.classement.forEach(function (ligne) {
        const element = document.createElement("li");
        if (monPseudo !== null && ligne.pseudo === monPseudo) {
            element.classList.add("moi");
        }

        const pseudo = document.createElement("span");
        pseudo.className = "classement-pseudo";
        pseudo.textContent = ligne.pseudo;

        const score = document.createElement("span");
        score.className = "classement-score";
        score.textContent = ligne.score;

        element.append(pseudo, score);
        classementListe.append(element);
    });

    classementVide.hidden = etat.classement.length > 0;
    classementVide.textContent = "Aucun score pour l'instant. Sois le premier !";
}

/**
 * Au START : demande un ticket de partie au serveur. Sans ticket, le
 * score ne pourra pas être envoyé (mais on peut jouer quand même).
 */
async function demanderTicket() {
    etat.ticket = null;
    try {
        const resultat = await envoyerAuServeur({ action: "debut" });
        etat.ticket = resultat.ticket;
    } catch (erreur) {
        // Serveur injoignable ou trop de parties : on joue sans classement
    }
}

/**
 * En fin de partie : affiche le formulaire du pseudo si le score peut
 * entrer dans le classement (moins de 20 scores, ou meilleur que le
 * dernier).
 */
function proposerPseudo() {
    if (etat.ticket === null || etat.score <= 0) {
        return;
    }
    const dernier = etat.classement[etat.classement.length - 1];
    const classementPlein = etat.classement.length >= TAILLE_CLASSEMENT;
    if (classementPlein && etat.score <= dernier.score) {
        return;
    }

    // On pré-remplit avec le dernier pseudo utilisé sur ce navigateur
    try {
        pseudoChamp.value = localStorage.getItem(CLE_PSEUDO) || "";
    } catch (erreur) {
        pseudoChamp.value = "";
    }
    pseudoMessage.textContent = "3 à 12 caractères : lettres, chiffres, _ ou -";
    pseudoMessage.classList.remove("erreur");
    pseudoBouton.disabled = false;
    pseudoFormulaire.hidden = false;
    pseudoChamp.focus();
}

/**
 * Envoi du pseudo et du score (formulaire validé avec OK ou Entrée).
 */
async function envoyerScore(evenement) {
    // Empêche le comportement normal d'un formulaire (recharger la page)
    evenement.preventDefault();

    const pseudo = pseudoChamp.value.trim();
    if (!/^[A-Za-z0-9_-]{3,12}$/.test(pseudo)) {
        pseudoMessage.textContent = "3 à 12 caractères : lettres, chiffres, _ ou -";
        pseudoMessage.classList.add("erreur");
        return;
    }

    pseudoBouton.disabled = true; // évite un double envoi
    try {
        const resultat = await envoyerAuServeur({
            action: "score",
            ticket: etat.ticket,
            pseudo: pseudo,
            score: etat.score,
        });
        etat.ticket = null; // le ticket ne sert qu'une fois
        try {
            localStorage.setItem(CLE_PSEUDO, pseudo);
        } catch (erreur) {
            // pas grave
        }
        etat.classement = resultat.classement;
        afficherClassement(pseudo);

        // CORRECTION : le serveur peut accepter la requête sans enregistrer
        // le score (enregistre: false). On l'explique au joueur au lieu
        // de fermer le formulaire comme si tout s'était bien passé.
        if (resultat.enregistre === false) {
            if (resultat.raison === "meilleur_score_existant") {
                pseudoMessage.textContent = pseudo + " a déjà un meilleur score : score non enregistré.";
            } else {
                pseudoMessage.textContent = "Score trop juste pour le top 20 : non enregistré.";
            }
            pseudoMessage.classList.add("erreur");
            menuBouton.focus();
            return; // le bouton OK reste désactivé : le ticket est utilisé
        }

        pseudoFormulaire.hidden = true;
        menuBouton.focus();
    } catch (erreur) {
        pseudoMessage.textContent = erreur.message;
        pseudoMessage.classList.add("erreur");
        if (erreur.ticketUtilise === false) {
            // Simple pseudo refusé : le joueur peut corriger et renvoyer
            pseudoBouton.disabled = false;
            pseudoChamp.focus();
        } else {
            // Partie expirée, score refusé ou serveur injoignable :
            // impossible de réessayer avec cette partie.
            etat.ticket = null;
        }
    }
}


/* ---------------------------------------------------------------------
   15. DÉMARRAGE
   --------------------------------------------------------------------- */
function demarrer() {
    adapterTaille();
    chargerMeilleurScore();
    majBoutonSon();
    resetGame();
    brancherClavier();
    brancherBoutons();
    // Si un thème a déjà été choisi lors d'une visite précédente, on le
    // reprend directement (menu START). Sinon, on affiche le choix du
    // thème (voir partie 12 bis).
    const themeEnregistre = lireThemeEnregistre();
    if (themeEnregistre) {
        appliquerTheme(themeEnregistre);
        afficherMenu(THEMES[themeEnregistre].titre, "START");
    } else {
        afficherChoixTheme();
    }
    chargerClassement();
    requestAnimationFrame(update);
}

demarrer();
