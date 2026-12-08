/* =====================================================================
   THEME.JS : bascule entre le thème sombre et le thème clair
   ---------------------------------------------------------------------
   Fonctionnement général :
   1. Au chargement de la page, on choisit le thème à afficher :
        - le choix enregistré par le visiteur lors d'une visite
          précédente, s'il existe ;
        - sinon, le réglage de son appareil (mode clair/sombre du
          téléphone ou de l'ordinateur).
   2. Le thème est appliqué en posant l'attribut data-theme="clair"
      sur la balise <html>. Le CSS (section "1 bis" de style.css)
      s'occupe ensuite de changer toutes les couleurs.
   3. Quand on clique sur le bouton soleil/lune, on inverse le thème
      et on enregistre ce choix dans le navigateur (localStorage),
      pour qu'il soit conservé d'une page à l'autre.

   Ce fichier est chargé dans le <head> de chaque page, AVANT
   l'affichage, pour éviter un "flash" de la mauvaise couleur.
   ===================================================================== */

// Nom sous lequel le choix est enregistré dans le navigateur
const CLE_THEME = "theme";

// Couleur de la barre du navigateur sur mobile, pour chaque thème
const COULEUR_BARRE = {
    sombre: "#0d1117",
    clair: "#ffffff",
};


/**
 * Lit le thème enregistré lors d'une visite précédente.
 * Renvoie "clair", "sombre", ou null si rien n'est enregistré.
 * Le try/catch évite une erreur si le navigateur bloque le stockage
 * (navigation privée stricte, par exemple) : on fait alors comme si
 * rien n'était enregistré.
 */
function lireThemeEnregistre() {
    try {
        return localStorage.getItem(CLE_THEME);
    } catch (erreur) {
        return null;
    }
}


/**
 * Enregistre le thème choisi ("clair" ou "sombre") dans le navigateur.
 */
function enregistrerTheme(theme) {
    try {
        localStorage.setItem(CLE_THEME, theme);
    } catch (erreur) {
        // Stockage impossible : le thème marchera quand même, il ne sera
        // simplement pas retenu pour la prochaine visite.
    }
}


/**
 * Détermine le thème à afficher au chargement de la page.
 * Priorité : choix enregistré > réglage de l'appareil > sombre.
 */
function themeDeDepart() {
    const themeEnregistre = lireThemeEnregistre();
    if (themeEnregistre === "clair" || themeEnregistre === "sombre") {
        return themeEnregistre;
    }

    // matchMedia permet de lire en JavaScript une condition CSS :
    // ici, "l'appareil est-il réglé en mode clair ?"
    const appareilEnClair = window.matchMedia("(prefers-color-scheme: light)").matches;
    return appareilEnClair ? "clair" : "sombre";
}


/**
 * Applique un thème à la page :
 * - pose ou retire l'attribut data-theme sur <html> ;
 * - met à jour la couleur de la barre du navigateur sur mobile ;
 * - met à jour le texte lu par les lecteurs d'écran sur le bouton.
 */
function appliquerTheme(theme) {
    const racine = document.documentElement; // la balise <html>

    if (theme === "clair") {
        racine.setAttribute("data-theme", "clair");
    } else {
        racine.removeAttribute("data-theme"); // sans attribut = sombre
    }

    const metaCouleur = document.querySelector('meta[name="theme-color"]');
    if (metaCouleur) {
        metaCouleur.setAttribute("content", COULEUR_BARRE[theme]);
    }

    const bouton = document.querySelector(".bouton-theme");
    if (bouton) {
        const prochain = theme === "clair" ? "sombre" : "clair";
        bouton.setAttribute("aria-label", "Passer au thème " + prochain);
        bouton.setAttribute("title", "Passer au thème " + prochain);
    }
}


/**
 * Appelée à chaque clic sur le bouton : inverse le thème actuel,
 * l'applique et l'enregistre.
 */
function basculerTheme() {
    const estClair = document.documentElement.getAttribute("data-theme") === "clair";
    const nouveauTheme = estClair ? "sombre" : "clair";
    appliquerTheme(nouveauTheme);
    enregistrerTheme(nouveauTheme);
}


// --- 1. Application immédiate, avant l'affichage de la page ---------
appliquerTheme(themeDeDepart());

// --- 2. Branchement du bouton ----------------------------------------
// Le bouton n'existe pas encore quand ce fichier est lu (il est plus
// bas dans la page). On attend donc que toute la page HTML soit lue
// ("DOMContentLoaded") avant de lui attacher le clic.
document.addEventListener("DOMContentLoaded", function () {
    // On rappelle appliquerTheme pour mettre à jour le texte du bouton,
    // qui n'existait pas encore lors du premier appel.
    appliquerTheme(themeDeDepart());

    const bouton = document.querySelector(".bouton-theme");
    if (bouton) {
        bouton.addEventListener("click", basculerTheme);
    }
});
