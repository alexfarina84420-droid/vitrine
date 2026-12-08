<?php
/*
 * =====================================================================
 * FICHIER DE TEST TEMPORAIRE : PHP fonctionne-t-il sur l'hébergement ?
 * ---------------------------------------------------------------------
 * But : savoir si l'offre OVH gratuite exécute le PHP, avant de coder
 * le classement public de Galaxy (qui aurait besoin d'un petit script
 * PHP pour enregistrer les scores dans un fichier).
 *
 * Comment lire le résultat : ouvrir https://<ton-domaine>/test-php.php
 *   - La page affiche "PHP fonctionne"     -> PHP est activé.
 *   - La page affiche le code ci-dessous,
 *     propose de télécharger le fichier,
 *     ou renvoie une erreur 403/500        -> PHP n'est pas disponible.
 *
 * Volontairement, on n'utilise PAS phpinfo() : cette fonction affiche
 * toute la configuration du serveur, ce qui aide un attaquant. On ne
 * montre que ce dont on a besoin.
 *
 * À SUPPRIMER une fois le test fait.
 * =====================================================================
 */

// On renvoie du texte brut : pas de HTML, donc rien à interpréter par
// le navigateur et aucun conflit avec la CSP du site.
header('Content-Type: text/plain; charset=utf-8');

echo "PHP fonctionne\n";

// Version de PHP, sans le détail des modules installés.
echo "Version : " . PHP_VERSION . "\n";

// Le classement stockera les scores dans un fichier JSON : on vérifie
// que la fonction json_encode() existe.
echo "JSON : " . (function_exists('json_encode') ? "oui" : "non") . "\n";

// On vérifie que PHP a le droit d'écrire un fichier dans le dossier du
// site (nécessaire pour enregistrer les scores). On écrit un petit
// fichier temporaire, puis on le supprime aussitôt.
$fichier_test = __DIR__ . '/.test-ecriture.tmp';
$ecriture_ok = @file_put_contents($fichier_test, 'test') !== false;
if ($ecriture_ok) {
    unlink($fichier_test);
}
echo "Écriture de fichier : " . ($ecriture_ok ? "oui" : "non") . "\n";

// flock() sert à "verrouiller" le fichier des scores quand deux joueurs
// envoient leur score au même moment, pour ne pas le corrompre.
echo "Verrouillage (flock) : " . (function_exists('flock') ? "oui" : "non") . "\n";
