#!/usr/bin/env bash
# =====================================================================
# ENVOI DU SITE SUR L'HÉBERGEMENT OVH EN SFTP (avec lftp)
# ---------------------------------------------------------------------
# Ce script est lancé par le workflow .github/workflows/deploiement-ovh.yml.
# Il fait, dans l'ordre :
#   1. vérifie que toutes les informations nécessaires sont présentes ;
#   2. vérifie l'IDENTITÉ du serveur OVH (son "empreinte") avant de lui
#      envoyer le mot de passe, pour ne pas parler à un imposteur ;
#   3. prépare un dossier propre avec uniquement les fichiers à publier ;
#   4. envoie ces fichiers sur OVH avec "lftp mirror -R" (ou fait
#      seulement une simulation si SIMULATION=true).
#
# Toutes les informations arrivent par des variables d'environnement
# (préparées par le workflow à partir des "secrets" GitHub) :
#   OVH_HOTE         adresse du serveur, ex. ftp.cluster0XX.hosting.ovh.net
#   OVH_PORT         port SFTP (22 par défaut, comme dans FileZilla)
#   OVH_UTILISATEUR  identifiant FTP/SFTP OVH
#   LFTP_PASSWORD    mot de passe. lftp le lit lui-même grâce à l'option
#                    --env-password : il n'apparaît donc jamais dans une
#                    ligne de commande (visible par "ps" sur la machine).
#   OVH_EMPREINTE    empreinte de la clé du serveur, ex. SHA256:AbC...
#   DOSSIER_DEPOT    dossier où GitHub a récupéré le code du dépôt
#   DOSSIER_DISTANT  dossier du site chez OVH (normalement "www")
#   SIMULATION       "true" = on montre ce qui serait envoyé sans rien
#                    envoyer ; "false" = envoi réel
# =====================================================================

# Mode "strict" de bash :
#   -e          : le script s'arrête à la première commande qui échoue ;
#   -u          : utiliser une variable qui n'existe pas est une erreur
#                 (évite par ex. un chemin vide à cause d'une faute de frappe) ;
#   -o pipefail : dans "a | b", si "a" échoue, toute la ligne échoue.
set -euo pipefail

# ---------------------------------------------------------------------
# Petite fonction utilitaire : affiche un message d'erreur lisible dans
# les journaux de GitHub Actions (le préfixe "::error::" le colore en
# rouge dans l'interface) puis arrête le script avec un code d'échec.
# ---------------------------------------------------------------------
echouer() {
    echo "::error::$*" >&2
    exit 1
}

# ---------------------------------------------------------------------
# ÉTAPE 1 : vérifier que les variables obligatoires sont renseignées.
# "${!nom:-}" lit la variable dont le NOM est dans $nom (indirection),
# et donne une chaîne vide si elle n'existe pas (au lieu de planter à
# cause de "set -u"), pour pouvoir afficher un message clair.
# ---------------------------------------------------------------------
for nom in OVH_HOTE OVH_UTILISATEUR LFTP_PASSWORD OVH_EMPREINTE DOSSIER_DEPOT DOSSIER_DISTANT; do
    if [[ -z "${!nom:-}" ]]; then
        echouer "La variable $nom est vide : vérifie le secret correspondant dans Settings > Secrets and variables > Actions."
    fi
done

# Valeurs par défaut des variables facultatives.
OVH_PORT="${OVH_PORT:-22}"
SIMULATION="${SIMULATION:-true}"

# Le serveur doit être un simple nom d'hôte (lettres, chiffres, points,
# tirets), sans "sftp://" ni "/" : on refuse tout le reste, ce qui évite
# aussi d'injecter des caractères spéciaux dans les commandes plus bas.
if [[ ! "$OVH_HOTE" =~ ^[A-Za-z0-9.-]+$ ]]; then
    echouer "OVH_FTP_SERVEUR doit être un nom d'hôte seul, sans 'sftp://' ni '/' (ex. ftp.cluster0XX.hosting.ovh.net)."
fi
if [[ ! "$OVH_UTILISATEUR" =~ ^[A-Za-z0-9._@-]+$ ]]; then
    echouer "OVH_FTP_UTILISATEUR contient des caractères inattendus (seuls lettres, chiffres, . _ @ - sont acceptés)."
fi
if [[ ! "$OVH_PORT" =~ ^[0-9]+$ ]]; then
    echouer "OVH_PORT doit être un nombre."
fi

# Le dossier distant : uniquement un chemin simple, jamais la racine
# "/" ni "." ni "..", pour ne pas écrire au mauvais endroit chez OVH.
if [[ ! "$DOSSIER_DISTANT" =~ ^[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)*$ ]] \
   || [[ "$DOSSIER_DISTANT" == "." ]] \
   || [[ "/$DOSSIER_DISTANT/" == *"/../"* ]] \
   || [[ "/$DOSSIER_DISTANT/" == *"/./"* ]]; then
    echouer "DOSSIER_DISTANT ('$DOSSIER_DISTANT') n'est pas un dossier valide (attendu par ex. 'www')."
fi

if [[ "$SIMULATION" != "true" && "$SIMULATION" != "false" ]]; then
    echouer "SIMULATION doit valoir 'true' ou 'false' (reçu : '$SIMULATION')."
fi

# Dossier de travail temporaire (fourni par GitHub, sinon /tmp). Il est
# effacé automatiquement à la fin du script grâce à "trap ... EXIT".
DOSSIER_TRAVAIL="$(mktemp -d "${RUNNER_TEMP:-/tmp}/deploiement.XXXXXX")"
trap 'rm -rf "$DOSSIER_TRAVAIL"' EXIT

# ---------------------------------------------------------------------
# ÉTAPE 2 : vérifier l'identité du serveur (clé d'hôte SSH).
# ---------------------------------------------------------------------
# Principe : un serveur SFTP possède une clé publique, et son
# "empreinte" (SHA256:...) est comme une carte d'identité. Tu l'as
# relevée dans FileZilla et rangée dans le secret OVH_SFTP_EMPREINTE.
# Ici on demande ses clés au serveur avec ssh-keyscan, MAIS on ne les
# croit pas sur parole : on ne garde que la clé dont l'empreinte est
# exactement celle du secret. Si aucune ne correspond, on s'arrête
# AVANT d'avoir envoyé le mot de passe.

# On extrait du secret la partie "SHA256:xxxx" : cela tolère un copier-
# coller un peu large depuis FileZilla (ex. "ssh-ed25519 255 SHA256:xxxx").
# Les "=" finaux éventuels sont retirés, car ssh-keygen ne les affiche pas.
EMPREINTE_ATTENDUE="$(grep -oE 'SHA256:[A-Za-z0-9+/]+' <<< "$OVH_EMPREINTE" | head -n 1 || true)"
if [[ -z "$EMPREINTE_ATTENDUE" ]]; then
    echouer "Le secret OVH_SFTP_EMPREINTE doit contenir une empreinte au format SHA256:... (telle que FileZilla l'affiche)."
fi

# Récupère les clés publiques annoncées par le serveur (une par ligne,
# au format "hôte type-de-clé clé"). -T 15 : abandon après 15 secondes.
CLES_SERVEUR="$DOSSIER_TRAVAIL/cles_serveur"
ssh-keyscan -T 15 -p "$OVH_PORT" "$OVH_HOTE" > "$CLES_SERVEUR" 2> /dev/null || true
if [[ ! -s "$CLES_SERVEUR" ]]; then
    echouer "Impossible de joindre $OVH_HOTE sur le port $OVH_PORT pour lire sa clé SSH."
fi

# Fichier "known_hosts" : la liste des serveurs de confiance pour ssh.
# On y écrira uniquement la ou les clés qui correspondent au secret.
KNOWN_HOSTS="$DOSSIER_TRAVAIL/known_hosts"
: > "$KNOWN_HOSTS"  # crée le fichier vide
EMPREINTES_VUES=""   # pour afficher un message utile en cas d'échec

# On lit le fichier ligne par ligne ("IFS= read -r" lit la ligne telle
# quelle, sans interpréter les espaces ni les antislashs).
while IFS= read -r ligne; do
    # Ignore les lignes vides et les commentaires (commencent par #).
    [[ -z "$ligne" || "$ligne" == \#* ]] && continue

    # ssh-keygen -l calcule l'empreinte d'une clé ; "-f -" lui fait lire
    # la clé sur l'entrée standard. Sa sortie ressemble à :
    #   256 SHA256:AbCd... hôte (ED25519)
    # awk '{print $2}' garde le 2e mot, c'est-à-dire l'empreinte.
    empreinte="$(ssh-keygen -l -E sha256 -f - <<< "$ligne" | awk '{print $2}')"
    type_cle="$(awk '{print $2}' <<< "$ligne")"
    EMPREINTES_VUES+="  - $type_cle : $empreinte"$'\n'

    # Comparaison exacte (les "=" finaux sont retirés des deux côtés).
    if [[ "${empreinte%%=*}" == "${EMPREINTE_ATTENDUE%%=*}" ]]; then
        echo "$ligne" >> "$KNOWN_HOSTS"
        echo "Clé du serveur vérifiée : $type_cle $empreinte"
    fi
done < "$CLES_SERVEUR"

if [[ ! -s "$KNOWN_HOSTS" ]]; then
    echo "Empreintes annoncées par le serveur :" >&2
    printf '%s' "$EMPREINTES_VUES" >&2
    echouer "Aucune clé du serveur ne correspond au secret OVH_SFTP_EMPREINTE. Envoi annulé (risque d'usurpation du serveur, ou empreinte mal recopiée)."
fi

# ---------------------------------------------------------------------
# ÉTAPE 3 : préparer le dossier à publier.
# ---------------------------------------------------------------------
# On ne publie QUE les fichiers suivis par git (git ls-files) : rien de
# ce qui traîne dans le dossier (fichiers temporaires, .git, etc.) ne
# part en ligne par accident. On retire aussi les fichiers qui ne
# concernent que GitHub.
DOSSIER_A_PUBLIER="$DOSSIER_TRAVAIL/site"
mkdir -p "$DOSSIER_A_PUBLIER"

# -z : les noms sont séparés par un caractère nul, ce qui fonctionne
# même avec des espaces dans les noms de fichiers.
git -C "$DOSSIER_DEPOT" ls-files -z \
    | grep -z -v -E '^(\.github/|\.gitignore$|README\.md$)' \
    | (cd "$DOSSIER_DEPOT" && xargs -0 --no-run-if-empty cp --parents -t "$DOSSIER_A_PUBLIER")

# Numéros de version automatiques : dans la COPIE à publier (pas dans
# le dépôt), chaque "?v=3" des pages HTML et des scripts devient
# "?v=<identifiant du commit>", ex. "?v=a1b2c3d" (pages PHP comprises,
# comme le menu de la pizzeria). Chaque déploiement
# change donc l'adresse des CSS/JS, et les navigateurs prennent la
# nouvelle version sans qu'il faille penser à augmenter le numéro à la
# main. GITHUB_SHA est fourni par GitHub Actions ; sans lui (lancement
# à la main), on ne touche à rien. Le dossier pyodide/ (fichiers
# officiels de Pyodide) est laissé intact.
VERSION="${GITHUB_SHA:-}"
VERSION="${VERSION:0:7}"
if [[ "$VERSION" =~ ^[0-9a-f]{7}$ ]]; then
    find "$DOSSIER_A_PUBLIER" -path "$DOSSIER_A_PUBLIER/pyodide" -prune -o \
        -type f \( -name '*.html' -o -name '*.js' -o -name '*.php' \) -print0 \
        | xargs -0 --no-run-if-empty sed -i -E "s/\?v=[0-9]+\b/?v=$VERSION/g"
    echo "Numéros de version des CSS/JS remplacés par $VERSION."
fi

# Garde-fous : le dossier ne doit pas être vide et doit contenir la page
# d'accueil. Sinon on préfère ne rien envoyer.
NB_FICHIERS="$(find "$DOSSIER_A_PUBLIER" -type f | wc -l)"
if [[ "$NB_FICHIERS" -eq 0 ]]; then
    echouer "Aucun fichier à publier : le dossier source est vide."
fi
if [[ ! -f "$DOSSIER_A_PUBLIER/index.html" ]]; then
    echouer "index.html est absent du dossier à publier : envoi annulé par prudence."
fi
echo "$NB_FICHIERS fichiers prêts à être publiés vers '$DOSSIER_DISTANT/'."

# ---------------------------------------------------------------------
# ÉTAPE 4 : envoyer avec lftp.
# ---------------------------------------------------------------------
# Programme utilisé par lftp pour ouvrir la connexion SFTP. On impose :
#   StrictHostKeyChecking=yes : refuser tout serveur absent de known_hosts ;
#   UserKnownHostsFile=...    : notre known_hosts vérifié, et lui seul ;
#   GlobalKnownHostsFile=/dev/null : ignorer celui du système ;
#   PubkeyAuthentication=no   : connexion par mot de passe uniquement.
# Les chemins ne contiennent pas d'espaces (dossier temporaire GitHub).
PROGRAMME_SSH="ssh -a -x -o StrictHostKeyChecking=yes -o UserKnownHostsFile=$KNOWN_HOSTS -o GlobalKnownHostsFile=/dev/null -o PubkeyAuthentication=no"

# Options de "mirror" :
#   -R (reverse)    : envoie du local vers le serveur (sens "upload") ;
#   --verbose       : liste chaque fichier envoyé dans les journaux ;
#   --parallel=4    : 4 fichiers envoyés en même temps ;
#   --no-perms      : ne touche pas aux droits des fichiers chez OVH.
# Volontairement, PAS de "--delete" : les fichiers présents chez OVH
# mais absents du dépôt sont conservés. C'est le cas des scores du
# classement Galaxy (galaxy/api/donnees/) et du fichier .ovhconfig
# d'OVH, qu'une suppression automatique effacerait.
OPTIONS_MIRROR="-R --verbose --parallel=4 --no-perms"
if [[ "$SIMULATION" == "true" ]]; then
    # --dry-run : lftp affiche ce qu'il ferait, sans rien envoyer.
    OPTIONS_MIRROR="$OPTIONS_MIRROR --dry-run"
    echo "MODE SIMULATION : aucun fichier ne sera envoyé."
fi

# Les commandes lftp sont écrites dans un fichier puis exécutées avec
# "lftp -f". Le mot de passe n'y figure pas : "--env-password" dit à
# lftp de le lire dans la variable d'environnement LFTP_PASSWORD.
COMMANDES_LFTP="$DOSSIER_TRAVAIL/commandes.lftp"
cat > "$COMMANDES_LFTP" <<COMMANDES
set cmd:fail-exit yes
set net:timeout 20
set net:max-retries 2
set net:reconnect-interval-base 5
set sftp:auto-confirm no
set sftp:connect-program "$PROGRAMME_SSH"
open --env-password -u "$OVH_UTILISATEUR" -p $OVH_PORT sftp://$OVH_HOTE
cd "$DOSSIER_DISTANT"
mirror $OPTIONS_MIRROR "$DOSSIER_A_PUBLIER/" .
COMMANDES

# "cd" échoue si le dossier distant n'existe pas, et "cmd:fail-exit"
# arrête alors lftp : on n'envoie jamais rien au mauvais endroit.
lftp -f "$COMMANDES_LFTP"

if [[ "$SIMULATION" == "true" ]]; then
    echo "Simulation terminée : relis la liste ci-dessus, puis relance sans simulation."
else
    echo "Déploiement terminé."
fi
