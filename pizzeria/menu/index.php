<?php
/*
 * =====================================================================
 * PIZZA DU SUD : PAGE MENU (version PHP du projet Django)
 * ---------------------------------------------------------------------
 * Dans la version Django, la liste des pizzas était rangée dans une
 * base de données (modèle Pizza) et la vue menu/views.py l'envoyait au
 * gabarit HTML, triée par prix.
 *
 * L'hébergement OVH ne fait pas tourner Django, mais il fait tourner
 * PHP. Ce script fait donc le même travail :
 *   1. il lit la liste des pizzas dans ../donnees/pizzas.json ;
 *   2. il la trie par prix croissant ;
 *   3. il écrit une ligne HTML par pizza.
 *
 * Pour modifier la carte (ajouter une pizza, changer un prix), il suffit
 * de modifier pizzas.json : la page se met à jour toute seule, comme
 * avec l'administration Django. C'était l'objectif du projet.
 * =====================================================================
 */

/**
 * Lit le fichier JSON des pizzas et renvoie la liste triée par prix.
 *
 * Chaque pizza est un tableau associatif :
 *   ["nom" => "...", "ingredients" => "...", "prix" => 10.0, "vegetarienne" => true]
 *
 * Si le fichier est absent ou mal écrit (une virgule oubliée...), la
 * fonction renvoie une liste vide au lieu de faire planter la page.
 */
function chargerPizzas(string $chemin): array
{
    // __DIR__ = dossier de ce script (pizzeria/menu). Le "@" évite
    // d'afficher un avertissement PHP au visiteur si le fichier manque.
    $contenu = @file_get_contents($chemin);
    if ($contenu === false) {
        return [];
    }

    // true : on veut des tableaux PHP, pas des objets
    $pizzas = json_decode($contenu, true);
    if (!is_array($pizzas)) {
        return [];
    }

    // Tri par prix croissant, comme order_by("prix") en Django.
    // L'opérateur <=> ("vaisseau spatial") renvoie -1, 0 ou 1 selon
    // que le premier prix est plus petit, égal ou plus grand.
    usort($pizzas, fn($a, $b) => $a["prix"] <=> $b["prix"]);

    return $pizzas;
}

/**
 * Raccourci pour afficher un texte dans le HTML en toute sécurité.
 *
 * htmlspecialchars transforme < > " ' & en codes HTML : un nom de pizza
 * ne pourra jamais être pris pour du code (faille "XSS"). Django le
 * faisait automatiquement avec {{ pizza.nom }} ; en PHP, c'est à nous.
 */
function e(string $texte): string
{
    return htmlspecialchars($texte, ENT_QUOTES, "UTF-8");
}

$pizzas = chargerPizzas(__DIR__ . "/../donnees/pizzas.json");
?>
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <link rel="stylesheet" href="../css/menu.css?v=1">
    <title>Pizza du Sud | Menu des pizzas</title>
</head>
<body>
    <header class="barre-nav">
        <a href="../"><img class="petit-logo" src="../images/logo.png" alt="Pizza du Sud, retour à l'accueil"></a>
        <nav class="liens-nav">
            <a href="../">Accueil</a>
            <span class="separateur">|</span>
            <a class="actif" href="./" aria-current="page">Menu</a>
            <span class="separateur">|</span>
            <a href="../reservation/">Réservations</a>
            <span class="separateur">|</span>
            <!-- La fiche du projet est maintenant sur le même site -->
            <a href="../../portfolio-site-restaurant.html">À propos</a>
        </nav>
    </header>

    <main class="contenu-site">
        <div class="titre-menu">
            <h1>Les Pizzas</h1>
        </div>
        <div class="liste-menu">
            <?php if (count($pizzas) === 0): ?>
                <p>La carte est momentanément indisponible.</p>
            <?php endif; ?>

            <?php // Une ligne par pizza (équivalent du {% for %} de Django) ?>
            <?php foreach ($pizzas as $pizza): ?>
                <div class="pizza">
                    <span class="pizza-nom"><?= e($pizza["nom"]) ?></span>
                    <?php // number_format(prix, 2) : toujours 2 décimales, ex. 10 -> "10.00" ?>
                    <span class="pizza-prix"><?= number_format((float) $pizza["prix"], 2) ?>€</span>
                    <span class="pizza-ingredients"><?= e($pizza["ingredients"]) ?></span>
                    <?php if (!empty($pizza["vegetarienne"])): ?>
                        <span class="pastille-vege">VÉGÉTARIENNE</span>
                    <?php endif; ?>
                </div>
            <?php endforeach; ?>
        </div>
    </main>

    <!-- Icônes : SVG de Bootstrap Icons (licence MIT) écrits directement
         dans la page, pour ne rien charger depuis un autre site. -->
    <footer>
        <div>
            <h3>PIZZA DU SUD</h3>
            <p>Place de la Mairie, 83150 Bandol</p>
        </div>

        <div>
            <a href="tel:+33644270699">
                <svg class="icone" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M1.885.511a1.745 1.745 0 0 1 2.61.163L6.29 2.98c.329.423.445.974.315 1.494l-.547 2.19a.68.68 0 0 0 .178.643l2.457 2.457a.68.68 0 0 0 .644.178l2.189-.547a1.75 1.75 0 0 1 1.494.315l2.306 1.794c.829.645.905 1.87.163 2.611l-1.034 1.034c-.74.74-1.846 1.065-2.877.702a18.6 18.6 0 0 1-7.01-4.42 18.6 18.6 0 0 1-4.42-7.009c-.362-1.03-.037-2.137.703-2.877z"/></svg>
                06 44 27 06 99
            </a>
        </div>

        <div>
            <p>
                <svg class="icone" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M16 8A8 8 0 1 1 0 8a8 8 0 0 1 16 0M8 3.5a.5.5 0 0 0-1 0V9a.5.5 0 0 0 .252.434l3.5 2a.5.5 0 0 0 .496-.868L8 8.71z"/></svg>
                Mardi-Dimanche : 11:30-14:30 / 18:30-22:30
            </p>
        </div>

        <div class="reseaux">
            <a href="https://fr-fr.facebook.com/" target="_blank" rel="noopener" aria-label="Facebook">
                <svg class="icone" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M16 8.049c0-4.446-3.582-8.05-8-8.05C3.58 0-.002 3.603-.002 8.05c0 4.017 2.926 7.347 6.75 7.951v-5.625h-2.03V8.05H6.75V6.275c0-2.017 1.195-3.131 3.022-3.131.876 0 1.791.157 1.791.157v1.98h-1.009c-.993 0-1.303.621-1.303 1.258v1.51h2.218l-.354 2.326H9.25V16c3.824-.604 6.75-3.934 6.75-7.951"/></svg>
            </a>
            <a href="https://www.instagram.com/" target="_blank" rel="noopener" aria-label="Instagram">
                <svg class="icone" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C5.829 0 5.556.01 4.703.048 3.85.088 3.269.222 2.76.42a3.9 3.9 0 0 0-1.417.923A3.9 3.9 0 0 0 .42 2.76C.222 3.268.087 3.85.048 4.7.01 5.555 0 5.827 0 8.001c0 2.172.01 2.444.048 3.297.04.852.174 1.433.372 1.942.205.526.478.972.923 1.417.444.445.89.719 1.416.923.51.198 1.09.333 1.942.372C5.555 15.99 5.827 16 8 16s2.444-.01 3.298-.048c.851-.04 1.434-.174 1.943-.372a3.9 3.9 0 0 0 1.416-.923c.445-.445.718-.891.923-1.417.197-.509.332-1.09.372-1.942C15.99 10.445 16 10.173 16 8s-.01-2.445-.048-3.299c-.04-.851-.175-1.433-.372-1.941a3.9 3.9 0 0 0-.923-1.417A3.9 3.9 0 0 0 13.24.42c-.51-.198-1.092-.333-1.943-.372C10.443.01 10.172 0 7.998 0zm-.717 1.442h.718c2.136 0 2.389.007 3.232.046.78.035 1.204.166 1.486.275.373.145.64.319.92.599s.453.546.598.92c.11.281.24.705.275 1.485.039.843.047 1.096.047 3.231s-.008 2.389-.047 3.232c-.035.78-.166 1.203-.275 1.485a2.5 2.5 0 0 1-.599.919c-.28.28-.546.453-.92.598-.28.11-.704.24-1.485.276-.843.038-1.096.047-3.232.047s-2.39-.009-3.233-.047c-.78-.036-1.203-.166-1.485-.276a2.5 2.5 0 0 1-.92-.598 2.5 2.5 0 0 1-.6-.92c-.109-.281-.24-.705-.275-1.485-.038-.843-.046-1.096-.046-3.233s.008-2.388.046-3.231c.036-.78.166-1.204.276-1.486.145-.373.319-.64.599-.92s.546-.453.92-.598c.282-.11.705-.24 1.485-.276.738-.034 1.024-.044 2.515-.045zm4.988 1.328a.96.96 0 1 0 0 1.92.96.96 0 0 0 0-1.92m-4.27 1.122a4.109 4.109 0 1 0 0 8.217 4.109 4.109 0 0 0 0-8.217m0 1.441a2.667 2.667 0 1 1 0 5.334 2.667 2.667 0 0 1 0-5.334"/></svg>
            </a>
            <span>Suivez-nous !</span>
        </div>
    </footer>
</body>
</html>
