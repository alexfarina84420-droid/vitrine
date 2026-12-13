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
 *   - le score doit être au moins égal au temps minimum (bonus compris) qu'un vrai joueur
 *     met pour l'atteindre (calcul palier par palier, voir plus bas) ;
 *   - nombre de parties limité par visiteur ;
 *   - pseudo contrôlé (caractères autorisés, longueur, mots interdits).
 * =====================================================================
 */

// ---------------------------------------------------------------------
// 1. RÉGLAGES
// ---------------------------------------------------------------------
const TAILLE_CLASSEMENT = 20;      // nombre de scores gardés
// Un ticket expire après 1 heure. Une partie dure quelques minutes
// (16 000 points en 8 minutes environ) : 1 heure laisse une large marge,
// tout en gardant le fichier des tickets petit et les empreintes de
// visiteurs moins longtemps.
const DUREE_TICKET = 3600;
const MAX_TICKETS_PAR_VISITEUR = 30; // parties max par visiteur...
const FENETRE_LIMITE = 600;          // ...sur 10 minutes (600 secondes)

// Nombre maximum de tickets en cours, tous visiteurs confondus. Sans
// cette limite, quelqu'un qui change d'adresse IP à chaque requête
// pourrait faire grossir le fichier des tickets sans fin.
const MAX_TICKETS_TOTAL = 2000;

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
// 2. PALIERS DU JEU (copie de NIVEAUX dans galaxy.js)
// Pour chaque niveau : le score où il commence, le score où il finit
// (null = pas de fin, c'est le dernier niveau) et sa vitesse.
// Si tu modifies les niveaux dans galaxy.js, modifie aussi cette liste.
// ---------------------------------------------------------------------
const PALIERS = [
    ['debut' => 0,     'fin' => 400,  'vitesse' => 1.10],
    ['debut' => 400,   'fin' => 700,  'vitesse' => 1.15],
    ['debut' => 700,   'fin' => 1200, 'vitesse' => 1.20],
    ['debut' => 1200,  'fin' => 1800, 'vitesse' => 1.23],
    ['debut' => 1800,  'fin' => 2500, 'vitesse' => 1.27],
    ['debut' => 2500,  'fin' => 3400, 'vitesse' => 1.33],
    ['debut' => 3400,  'fin' => 4400, 'vitesse' => 1.38],
    ['debut' => 4400,  'fin' => 5500, 'vitesse' => 1.46],
    ['debut' => 5500,  'fin' => 6800, 'vitesse' => 1.55],
    ['debut' => 6800,  'fin' => 8200, 'vitesse' => 1.65],
    ['debut' => 8200,  'fin' => 9800, 'vitesse' => 1.76],
    ['debut' => 9800,  'fin' => 11500,'vitesse' => 1.88],
    ['debut' => 11500, 'fin' => 13500,'vitesse' => 2.01],
    ['debut' => 13500, 'fin' => 16000,'vitesse' => 2.15],
    ['debut' => 16000, 'fin' => null, 'vitesse' => 2.30],
];

// Dans galaxy.js, la vitesse en lignes par seconde vaut 2,4 × speedY
// (ce facteur vient de la hauteur de l'écran et des 60 images par seconde).
const LIGNES_PAR_SECONDE_PAR_VITESSE = 2.4;

// ---------------------------------------------------------------------
// 2 bis. TURBO (copie des réglages TURBO de galaxy.js)
// Une tuile turbo fait accélérer le vaisseau : un vrai joueur peut donc
// atteindre un score un peu plus vite que sans turbo. Le calcul du temps
// minimum doit en tenir compte, sinon ses scores seraient refusés.
// Si tu modifies ces réglages dans galaxy.js, modifie-les aussi ici.
// ---------------------------------------------------------------------
const TURBO_TILE_FREQUENCY = 8;   // attente (en tuiles) entre deux turbos
const TURBO_MULTIPLIER = 1.25;    // vitesse x 1.25 pendant le turbo
const TURBO_DURATION = 2;         // durée d'un turbo, en secondes

// ---------------------------------------------------------------------
// 2 ter. HYPER VITESSE (copie des réglages HYPER de galaxy.js)
// Jauge remplie par les items verts => 3 phases : préparation (montée
// légère jusqu'à x1.5), boom (x3), ralentissement (retour à x1).
// Même principe que le turbo : un vrai joueur va plus vite, le temps
// minimum doit en tenir compte.
// ---------------------------------------------------------------------
const ITEMS_POUR_HYPER = 20;      // items à ramasser pour une hyper vitesse
const HYPER_PREPARATION = 3;      // durée de la préparation, en secondes
const HYPER_PREPARATION_MULT = 1.5; // vitesse à la fin de la préparation
const HYPER_DURATION = 5;         // durée du boom
const HYPER_MULTIPLIER = 3;       // vitesse x 3 pendant le boom
const HYPER_BOOM_MONTEE = 0.4;    // passage de x1.5 à x3
const HYPER_RALENTI = 2;          // durée du ralentissement
const HYPER_LIGNES_SORTIE = 15;   // lignes droites (sans item) après la fin


// ---------------------------------------------------------------------
// 3. FONCTIONS UTILITAIRES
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

    // IPv6 : un fournisseur d'accès donne à chaque abonné tout un bloc
    // d'adresses (un "/64" : les 64 premiers bits sont fixes, les 64
    // derniers peuvent changer à volonté). On ne garde donc que ces 64
    // premiers bits (8 octets), sinon un seul visiteur pourrait se faire
    // passer pour des milliards de visiteurs différents.
    // inet_pton() convertit l'adresse texte en octets : 16 octets pour
    // une IPv6, 4 pour une IPv4 (gardée entière).
    $octets = @inet_pton($ip);
    if ($octets !== false && strlen($octets) === 16) {
        $ip = bin2hex(substr($octets, 0, 8)) . '::/64';
    }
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

/**
 * Calcule le temps minimum (en secondes) qu'un vrai joueur met pour
 * atteindre un score donné.
 *
 * Principe :
 *   - chaque ligne traversée rapporte 10 points ;
 *   - dans un palier, les lignes défilent à une vitesse fixe ;
 *   - donc le temps passé dans un palier = nombre de lignes / lignes par seconde.
 * On fait ce calcul palier par palier, puis on additionne les temps.
 *
 * @param int $score  le score à vérifier
 * @return float      le temps minimum, en secondes
 */
function tempsMinimumPourScore(int $score): float
{
    $temps = 0.0; // on commence à zéro seconde

    // foreach parcourt les paliers un par un, du niveau 1 au niveau 15
    foreach (PALIERS as $palier) {
        // Fin du palier. Le dernier palier n'a pas de fin : on prend
        // la plus grande valeur possible (PHP_INT_MAX).
        $fin = $palier['fin'] ?? PHP_INT_MAX;

        // Nombre de points faits dans CE palier.
        // Exemple : score 500 dans le palier 400-700 → 500 - 400 = 100 points.
        // min() prend la plus petite des deux valeurs : on ne compte pas
        // les points des paliers qui suivent le score atteint.
        $pointsDansPalier = min($score, $fin) - $palier['debut'];

        // Le score n'a pas atteint ce palier : il n'y a rien à ajouter
        if ($pointsDansPalier <= 0) {
            continue; // on passe au palier suivant
        }

        $lignes = $pointsDansPalier / 10;   // 10 points par ligne
        $lignesParSeconde = LIGNES_PAR_SECONDE_PAR_VITESSE * $palier['vitesse'];

        // temps = distance / vitesse
        $temps += $lignes / $lignesParSeconde;
    }

    return $temps;
}

/**
 * Temps minimum pour atteindre un score, en comptant les turbos et
 * l'hyper vitesse.
 *
 * On imagine le joueur le plus chanceux possible : il prend TOUS les
 * bonus que le jeu peut proposer. Le jeu n'envoie pas le nombre de
 * bonus pris : un tricheur ne peut donc pas mentir dessus.
 *
 * TURBO. Pendant TURBO_DURATION secondes, le vaisseau avance
 * TURBO_MULTIPLIER fois plus vite : il gagne 2 × (1,25 - 1) = 0,5 s.
 * Après un turbo, le jeu attend TURBO_TILE_FREQUENCY tuiles avant d'en
 * proposer un autre : deux turbos sont séparés d'au moins
 * TURBO_TILE_FREQUENCY + 1 lignes.
 *
 * HYPER VITESSE. Préparation 3 s (montée jusqu'à x1,5), boom 5 s à x3,
 * ralentissement 2 s (retour à x1). Gain maximal :
 * 3 × 0,5 / 2 + 5 × 2 + 2 × 2 / 2 = 12,75 s. Pour une hyper vitesse, il faut
 * ITEMS_POUR_HYPER items (au plus un par ligne) ; pendant l'hyper
 * vitesse on parcourt au moins une soixantaine de lignes ; après la fin,
 * la piste reste HYPER_LIGNES_SORTIE lignes sans item. Deux hyper
 * vitesses sont donc séparées d'au moins 20 + 60 + 15 = 95 lignes environ.
 *
 * Enfin, on ne peut pas aller plus vite que "toute la partie avec tous
 * les bonus à la fois" : temps sans bonus / (multiplicateurs).
 *
 * @param int $score  le score à vérifier
 * @return float      le temps minimum, en secondes
 */
function tempsMinimumAvecBonus(int $score): float
{
    $tempsSansBonus = tempsMinimumPourScore($score);
    $lignes = intdiv($score, 10); // 10 points par ligne

    // Turbos. intdiv() = division entière (sans virgule). +1 pour le cas
    // où le tout premier bonus arrive tout de suite.
    $turbosMax = intdiv($lignes, TURBO_TILE_FREQUENCY + 1) + 1;
    $gainParTurbo = TURBO_DURATION * (TURBO_MULTIPLIER - 1);

    // Hyper vitesses. Pendant chaque phase, la vitesse passe d'une valeur
    // à une autre en douceur : en moyenne, elle vaut la moitié des deux.
    // "Facteur × secondes" = distance parcourue, en "secondes de vitesse
    // normale" : on compte le minimum (la montée du boom à x1.5).
    $facteurSecondes = HYPER_PREPARATION * (1 + HYPER_PREPARATION_MULT) / 2
        + HYPER_BOOM_MONTEE * HYPER_PREPARATION_MULT
        + (HYPER_DURATION - HYPER_BOOM_MONTEE) * HYPER_MULTIPLIER
        + HYPER_RALENTI * (HYPER_MULTIPLIER + 1) / 2;
    // Lignes parcourues au minimum pendant une hyper vitesse (au niveau 1,
    // le plus lent)
    $lignesPendantHyper = LIGNES_PAR_SECONDE_PAR_VITESSE * PALIERS[0]['vitesse'] * $facteurSecondes;
    // Une hyper vitesse "consomme" au moins : les lignes des items, celles
    // parcourues pendant l'hyper vitesse, puis la ligne droite de sortie.
    $lignesParHyper = (int) (ITEMS_POUR_HYPER + $lignesPendantHyper + HYPER_LIGNES_SORTIE);
    $hypersMax = intdiv($lignes, $lignesParHyper) + 1;
    // Gain de temps maximal : on compte le boom entier à x3 (majoration)
    $gainParHyper = HYPER_PREPARATION * (HYPER_PREPARATION_MULT - 1) / 2
        + HYPER_DURATION * (HYPER_MULTIPLIER - 1)
        + HYPER_RALENTI * (HYPER_MULTIPLIER - 1) / 2;

    $tempsAvecBonus = $tempsSansBonus
        - $turbosMax * $gainParTurbo
        - $hypersMax * $gainParHyper;
    $tempsToutEnBonus = $tempsSansBonus / (TURBO_MULTIPLIER * HYPER_MULTIPLIER);

    // max() garde la plus grande des deux valeurs : la limite la plus stricte
    return max($tempsAvecBonus, $tempsToutEnBonus);
}


// ---------------------------------------------------------------------
// 4. RÉCEPTION DE LA REQUÊTE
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
// 5. TRAITEMENT (sous verrou)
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
// de visiteurs qui vont avec : rien n'est gardé plus d'une heure).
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
    // Limite globale (voir MAX_TICKETS_TOTAL)
    if (count($tickets) >= MAX_TICKETS_TOTAL) {
        repondre(['erreur' => 'Trop de parties en cours, réessaie plus tard.'], 503);
    }

    // Ticket = 32 caractères aléatoires, impossibles à deviner
    $code = bin2hex(random_bytes(16));
    $tickets[$code] = ['debut' => $maintenant, 'visiteur' => $visiteur];
    ecrireJson(FICHIER_TICKETS, $tickets);
    repondre(['ticket' => $code]);
}

if ($action === 'score') {
    $code = $requete['ticket'] ?? '';
    $pseudo = $requete['pseudo'] ?? '';
    $score = $requete['score'] ?? null;

    // Le ticket et le pseudo doivent être du texte. Sans ce contrôle,
    // un tableau envoyé à la place du pseudo (["abc"]) devenait le texte
    // "Array" avec (string), et pouvait être enregistré comme pseudo.
    if (!is_string($code) || !is_string($pseudo)) {
        repondre(['erreur' => 'Requête invalide.'], 400);
    }
    $pseudo = trim($pseudo);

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
    // donne 10 points par ligne), et ne pas être plus rapide qu'un
    // vrai joueur : la durée réelle doit au moins égaler le temps
    // minimum calculé palier par palier, bonus compris (+2 secondes de marge).
    // is_int() est testé en premier : la fonction n'est appelée que
    // si le score est bien un entier (le || arrête les tests dès qu'un échoue).
    $duree = $maintenant - $debut;
    if (!is_int($score) || $score <= 0 || $score % 10 !== 0 || $score > SCORE_MAX_ABSOLU
        || $duree + 2 < tempsMinimumAvecBonus($score)) {
        repondre(['erreur' => 'Score refusé.'], 400);
    }

    $scores = lireJson(FICHIER_SCORES);

    // Un seul score par pseudo : on garde le meilleur
    foreach ($scores as $index => $ligne) {
        if (strtolower($ligne['pseudo']) === strtolower($pseudo)) {
            if ($ligne['score'] >= $score) {
                // "raison" permet au jeu d'expliquer pourquoi au joueur
                repondre(['enregistre' => false, 'raison' => 'meilleur_score_existant', 'classement' => classementPublic($scores)]);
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
    $reponse = ['enregistre' => $enregistre, 'classement' => classementPublic($scores)];
    if (!$enregistre) {
        $reponse['raison'] = 'hors_classement'; // pas assez pour le top 20
    }
    repondre($reponse);
}

repondre(['erreur' => 'Action inconnue.'], 400);
