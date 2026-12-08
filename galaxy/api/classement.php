<?php
/*
 * =====================================================================
 * CLASSEMENT PUBLIC DE GALAXY (API côté serveur)
 * ---------------------------------------------------------------------
 * Ce script est appelé par le jeu (galaxy.js) avec fetch(). Il répond
 * toujours en JSON. Trois actions possibles :
 *
 *   GET  classement.php?action=classement
 *        -> renvoie le top 20 : [{ "pseudo": "...", "score": 1230, "date": "2026-12-08" }, ...]
 *
 *   POST classement.php  { "action": "debut" }
 *        -> au START, le serveur crée un "ticket" de partie (un code
 *           aléatoire) et note l'heure de début. Renvoie { "ticket": "..." }
 *
 *   POST classement.php  { "action": "score", "ticket": "...", "pseudo": "...", "score": 1230 }
 *        -> en fin de partie, enregistre le score s'il est valide et
 *           s'il entre dans le top 20.
 *
 * Les données sont rangées dans des fichiers JSON du dossier "donnees/",
 * protégé par son propre .htaccess (personne ne peut les lire par une URL).
 * Pas besoin de base de données : un top 20 tient dans un petit fichier.
 *
 * SÉCURITÉ : le jeu tourne dans le navigateur du joueur, donc un tricheur
 * peut envoyer une fausse requête. On ne peut pas l'empêcher à 100 %,
 * mais on rend la triche difficile :
 *   - chaque partie a un ticket à usage unique, créé par le serveur ;
 *   - le score doit être possible dans le temps écoulé depuis le ticket ;
 *   - nombre de parties limité par visiteur ;
 *   - pseudo contrôlé (caractères autorisés, longueur, mots interdits).
 * =====================================================================
 */

// ---------------------------------------------------------------------
// 1. RÉGLAGES
// ---------------------------------------------------------------------
const TAILLE_CLASSEMENT = 20;      // nombre de scores gardés
const DUREE_TICKET = 3 * 3600;     // un ticket expire après 3 heures
const MAX_TICKETS_PAR_VISITEUR = 30; // parties max par visiteur...
const FENETRE_LIMITE = 600;          // ...sur 10 minutes (600 secondes)

// Score maximum possible par seconde de jeu. Au niveau le plus rapide
// (vitesse 2.30), le vaisseau passe environ 5,5 lignes par seconde,
// soit 55 points par seconde. On prend 60 pour garder une marge.
const POINTS_MAX_PAR_SECONDE = 60;
const SCORE_MAX_ABSOLU = 1000000;

// Mots interdits dans les pseudos, vérifiés en minuscules.
// Première liste : refusés même collés à d'autres lettres ("xconnardx").
const MOTS_INTERDITS = [
    'connard', 'connasse', 'salope', 'encule', 'batard', 'merde', 'nazi',
    'hitler', 'couille', 'fuck', 'bitch', 'nigger', 'nigga',
];
// Seconde liste : refusés seulement s'ils forment TOUT le pseudo. Ces mots
// se cachent dans des mots normaux ("computer", "technique", "habite") :
// les chercher partout bloquerait des pseudos innocents.
const MOTS_INTERDITS_EXACTS = [
    'pute', 'pd', 'fdp', 'nique', 'bite', 'shit', 'admin', 'moderateur',
];

// Emplacement des fichiers de données
const DOSSIER_DONNEES = __DIR__ . '/donnees';
const FICHIER_SCORES = DOSSIER_DONNEES . '/scores.json';
const FICHIER_TICKETS = DOSSIER_DONNEES . '/tickets.json';
const FICHIER_SEL = DOSSIER_DONNEES . '/sel.txt';
const FICHIER_VERROU = DOSSIER_DONNEES . '/verrou.lock';


// ---------------------------------------------------------------------
// 2. FONCTIONS UTILITAIRES
// ---------------------------------------------------------------------

/**
 * Envoie une réponse JSON au jeu et arrête le script.
 *
 * @param array $donnees  ce qu'on renvoie (sera converti en JSON)
 * @param int   $code     code HTTP : 200 = OK, 400 = requête invalide...
 */
function repondre(array $donnees, int $code = 200): void
{
    http_response_code($code);
    echo json_encode($donnees, JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * Lit un fichier JSON et renvoie son contenu sous forme de tableau.
 * Si le fichier n'existe pas encore (premier lancement), renvoie [].
 */
function lireJson(string $fichier): array
{
    if (!is_file($fichier)) {
        return [];
    }
    $contenu = json_decode((string) file_get_contents($fichier), true);
    return is_array($contenu) ? $contenu : [];
}

/**
 * Écrit un tableau dans un fichier JSON.
 * On écrit d'abord dans un fichier temporaire, puis on le renomme :
 * ainsi le fichier n'est jamais à moitié écrit, même en cas de coupure.
 */
function ecrireJson(string $fichier, array $donnees): void
{
    $temporaire = $fichier . '.tmp';
    file_put_contents($temporaire, json_encode($donnees, JSON_UNESCAPED_UNICODE));
    rename($temporaire, $fichier);
}

/**
 * Identifiant anonyme du visiteur, utilisé seulement pour limiter le
 * nombre de parties. On ne garde PAS l'adresse IP : on garde une
 * "empreinte" (hash) mélangée à un "sel" secret propre à ce serveur.
 * Impossible de retrouver l'IP à partir de cette empreinte.
 */
function empreinteVisiteur(): string
{
    if (!is_file(FICHIER_SEL)) {
        // Premier lancement : on crée un sel aléatoire, gardé sur le serveur
        file_put_contents(FICHIER_SEL, bin2hex(random_bytes(32)));
    }
    $sel = (string) file_get_contents(FICHIER_SEL);
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'inconnue';
    // On ne garde que 16 caractères : suffisant pour compter les parties
    return substr(hash('sha256', $sel . $ip), 0, 16);
}

/**
 * Vérifie qu'un pseudo est acceptable.
 * @return string|null  un message d'erreur, ou null si le pseudo est bon
 */
function erreurPseudo(string $pseudo): ?string
{
    // ^ et $ = début et fin du texte ; [A-Za-z0-9_-] = lettres sans
    // accent, chiffres, tiret bas et tiret ; {3,12} = de 3 à 12 fois.
    if (!preg_match('/^[A-Za-z0-9_-]{3,12}$/', $pseudo)) {
        return 'Pseudo : 3 à 12 caractères (lettres, chiffres, _ ou -).';
    }
    $minuscules = strtolower($pseudo);
    // On retire _ et - pour attraper aussi "c-o-n-n-a-r-d"
    $sansSeparateurs = str_replace(['_', '-'], '', $minuscules);
    if (in_array($sansSeparateurs, MOTS_INTERDITS_EXACTS, true)) {
        return 'Ce pseudo n\'est pas accepté.';
    }
    foreach (MOTS_INTERDITS as $mot) {
        if (str_contains($sansSeparateurs, $mot)) {
            return 'Ce pseudo n\'est pas accepté.';
        }
    }
    return null;
}

/**
 * Renvoie le classement prêt à être affiché (sans données internes).
 */
function classementPublic(array $scores): array
{
    return array_map(function ($ligne) {
        return [
            'pseudo' => $ligne['pseudo'],
            'score' => $ligne['score'],
            'date' => $ligne['date'],
        ];
    }, $scores);
}


// ---------------------------------------------------------------------
// 3. RÉCEPTION DE LA REQUÊTE
// ---------------------------------------------------------------------
header('Content-Type: application/json; charset=utf-8');
// Dates du classement à l'heure française
date_default_timezone_set('Europe/Paris');
// Le classement change souvent : le navigateur ne doit pas le garder en cache
header('Cache-Control: no-store');

if (!is_dir(DOSSIER_DONNEES) || !is_writable(DOSSIER_DONNEES)) {
    repondre(['erreur' => 'Classement indisponible.'], 503);
}

$methode = $_SERVER['REQUEST_METHOD'] ?? 'GET';

// Lecture du classement : simple GET, pas besoin de verrou
if ($methode === 'GET') {
    if (($_GET['action'] ?? '') !== 'classement') {
        repondre(['erreur' => 'Action inconnue.'], 400);
    }
    repondre(['classement' => classementPublic(lireJson(FICHIER_SCORES))]);
}

if ($methode !== 'POST') {
    repondre(['erreur' => 'Méthode non autorisée.'], 405);
}

// Un navigateur indique d'où vient la requête (en-tête "Origin"). On
// refuse les requêtes envoyées depuis un autre site que le nôtre.
// On compare seulement le nom de domaine (et le port s'il y en a un).
$origine = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origine !== '') {
    $hoteOrigine = parse_url($origine, PHP_URL_HOST) ?? '';
    $portOrigine = parse_url($origine, PHP_URL_PORT);
    if ($portOrigine !== null) {
        $hoteOrigine .= ':' . $portOrigine;
    }
} else {
    $hoteOrigine = '';
}
if ($origine !== '' && $hoteOrigine !== ($_SERVER['HTTP_HOST'] ?? '')) {
    repondre(['erreur' => 'Origine refusée.'], 403);
}

// Le corps de la requête est du JSON : on le lit et on le décode.
// On limite sa taille à 1 Ko : une requête normale fait moins de 200 octets.
$corps = file_get_contents('php://input', false, null, 0, 1024);
$requete = json_decode((string) $corps, true);
if (!is_array($requete)) {
    repondre(['erreur' => 'Requête invalide.'], 400);
}
$action = $requete['action'] ?? '';


// ---------------------------------------------------------------------
// 4. TRAITEMENT (sous verrou)
// Deux joueurs peuvent envoyer leur score au même moment. Sans verrou,
// les deux liraient le même fichier, et le second écraserait le score
// du premier. flock() fait attendre le second jusqu'à ce que le premier
// ait fini.
// ---------------------------------------------------------------------
$verrou = fopen(FICHIER_VERROU, 'c');
if ($verrou === false || !flock($verrou, LOCK_EX)) {
    repondre(['erreur' => 'Serveur occupé, réessaie.'], 503);
}

$maintenant = time();

// Nettoyage : on supprime les tickets trop vieux (et donc les empreintes
// de visiteurs qui vont avec : rien n'est gardé plus de 3 heures).
$tickets = array_filter(lireJson(FICHIER_TICKETS), function ($ticket) use ($maintenant) {
    return $maintenant - $ticket['debut'] < DUREE_TICKET;
});

if ($action === 'debut') {
    // Limite : pas plus de MAX_TICKETS_PAR_VISITEUR parties en 10 minutes
    $visiteur = empreinteVisiteur();
    $recents = array_filter($tickets, function ($ticket) use ($visiteur, $maintenant) {
        return $ticket['visiteur'] === $visiteur && $maintenant - $ticket['debut'] < FENETRE_LIMITE;
    });
    if (count($recents) >= MAX_TICKETS_PAR_VISITEUR) {
        repondre(['erreur' => 'Trop de parties, réessaie dans quelques minutes.'], 429);
    }

    // Ticket = 32 caractères aléatoires, impossibles à deviner
    $code = bin2hex(random_bytes(16));
    $tickets[$code] = ['debut' => $maintenant, 'visiteur' => $visiteur];
    ecrireJson(FICHIER_TICKETS, $tickets);
    repondre(['ticket' => $code]);
}

if ($action === 'score') {
    $code = (string) ($requete['ticket'] ?? '');
    $pseudo = trim((string) ($requete['pseudo'] ?? ''));
    $score = $requete['score'] ?? null;

    // Le ticket doit exister (pas inventé, pas expiré, pas déjà utilisé)
    if (!isset($tickets[$code])) {
        repondre(['erreur' => 'Partie inconnue ou expirée.'], 400);
    }

    // Pseudo refusé : on ne consomme PAS le ticket, pour que le joueur
    // puisse corriger son pseudo et renvoyer le même score.
    $erreur = erreurPseudo($pseudo);
    if ($erreur !== null) {
        repondre(['erreur' => $erreur, 'ticketUtilise' => false], 400);
    }

    $debut = $tickets[$code]['debut'];
    // Le ticket est "consommé" maintenant : impossible de le réutiliser
    unset($tickets[$code]);
    ecrireJson(FICHIER_TICKETS, $tickets);

    // Le score doit être un entier positif, multiple de 10 (le jeu
    // donne 10 points par ligne), et possible dans le temps écoulé.
    $duree = $maintenant - $debut;
    if (!is_int($score) || $score <= 0 || $score % 10 !== 0 || $score > SCORE_MAX_ABSOLU
        || $score > ($duree + 2) * POINTS_MAX_PAR_SECONDE) {
        repondre(['erreur' => 'Score refusé.'], 400);
    }

    $scores = lireJson(FICHIER_SCORES);

    // Un seul score par pseudo : on garde le meilleur
    foreach ($scores as $index => $ligne) {
        if (strtolower($ligne['pseudo']) === strtolower($pseudo)) {
            if ($ligne['score'] >= $score) {
                repondre(['enregistre' => false, 'classement' => classementPublic($scores)]);
            }
            unset($scores[$index]);
        }
    }

    $scores[] = ['pseudo' => $pseudo, 'score' => $score, 'date' => date('Y-m-d', $maintenant)];

    // Tri du plus grand au plus petit score, puis on garde le top 20.
    // "<=>" compare deux valeurs (renvoie -1, 0 ou 1).
    usort($scores, function ($a, $b) {
        return $b['score'] <=> $a['score'];
    });
    $scores = array_slice($scores, 0, TAILLE_CLASSEMENT);
    ecrireJson(FICHIER_SCORES, $scores);

    // Le score est-il vraiment dans le top 20 après le tri ?
    $enregistre = false;
    foreach ($scores as $ligne) {
        if ($ligne['pseudo'] === $pseudo && $ligne['score'] === $score) {
            $enregistre = true;
        }
    }
    repondre(['enregistre' => $enregistre, 'classement' => classementPublic($scores)]);
}

repondre(['erreur' => 'Action inconnue.'], 400);
