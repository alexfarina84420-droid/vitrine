'''Générateur de mots de passe, avec analyse de leur force'''

# CORRECTION (sécurité) : le module "random" n'est pas fait pour la
# sécurité. Ses tirages sont prévisibles si l'on connaît son état
# interne, ce qui est gênant pour un mot de passe. Le module "secrets"
# utilise le générateur aléatoire du système, prévu pour la cryptographie.
# secrets.choice() remplace random.choice(), et SystemRandom().shuffle()
# remplace random.shuffle().
import string, secrets

MIN_CARACTERES = 12
MAX_CARACTERES = 50
CARACTERES_LOWER = string.ascii_lowercase
CARACTERES_UPPER = string.ascii_uppercase
CARACTERES_SPECIAUX = string.punctuation
CARACTERES_NUMERIQUES = string.digits

#_______________________________________________________________________________________________

def demander_reponse_numerique_utlisateur(min, max):
    """Demande une valeur numérique à l'utilisateur : sécurisé"""

    reponse_str = input("Votre réponse (entre " + str(min) + " et " + str(max) + ") : ")
    try:
        reponse_int = int(reponse_str)
        if min <= reponse_int <= max:
            return reponse_int

        print("ERREUR : Vous devez rentrer un nombre entre", min, "et", max)
    except:
        print("ERREUR : Veuillez rentrer uniquement des chiffres")
    return demander_reponse_numerique_utlisateur(min, max)


def choix_criteres_mot_de_passe(lower, upper, special, numerique):
    """Demande à l'utilisateur une série de critères pour la génération du mot de passe
    et ajoute un caractère par critère choisi : sécurisé
    """

    mdp = ""
    compteur = 0
    categories_choisies = []

    criteres = [
        ("une minuscule", lower),
        ("une majuscule", upper),
        ("un caractère spécial", special),
        ("un chiffre", numerique),
    ]

    for nom, categorie in criteres:
        # AMÉLIORATION : on rappelle ce que veulent dire 1 et 2
        print(f"\nSouhaitez vous ajouter au moins {nom} ? (1 = oui, 2 = non)")
        if demander_reponse_numerique_utlisateur(1, 2) == 1:
            mdp += secrets.choice(categorie)
            categories_choisies.append(categorie)
        else:
            compteur += 1

    if compteur == 4:
        print("Vous n'avez ajouté aucun caractère à votre mot de passe. Veuillez choisir au moins un critère.")
        return choix_criteres_mot_de_passe(lower, upper, special, numerique)

    return mdp, compteur, categories_choisies


def analyseur_mdp(mdp):
    """Analyse la force d'un mot de passe en fonction de critères de base"""

    force = 1 # Rempli d'office le critère 'longeur >= 12' dans ce programme

    if any(c in CARACTERES_LOWER for c in mdp):
        force += 1
    if any(c in CARACTERES_UPPER for c in mdp):
        force += 1
    if any(c in CARACTERES_SPECIAUX for c in mdp):
        force += 1
    if any(c in CARACTERES_NUMERIQUES for c in mdp):
        force += 1

    if force == 2:
        return "mot de passe faible"
    elif force == 3:
        return "mot de passe moyen"
    elif force == 4:
        return "mot de passe fort"
    elif force == 5:
        return "mot de passe très fort"
    else:
        return "mot de passe très faible"

#_______________________________________________________________________________________________

# AMÉLIORATION : un titre et la question posée, pour que le visiteur
# sache à quoi correspond le premier nombre demandé.
print("=== GÉNÉRATEUR DE MOTS DE PASSE ===")
print("\nQuelle longueur pour vos mots de passe ?")
longueur = demander_reponse_numerique_utlisateur(MIN_CARACTERES, MAX_CARACTERES)

mot_de_passe_base, compteur, categories = choix_criteres_mot_de_passe(CARACTERES_LOWER, CARACTERES_UPPER, CARACTERES_SPECIAUX, CARACTERES_NUMERIQUES)

for i in range(1, 6):
    mot_de_passe = mot_de_passe_base
    longeur_restante = longueur - len(mot_de_passe_base)

    for _ in range(longeur_restante):
        categorie = secrets.choice(categories)
        caractere = secrets.choice(categorie)
        mot_de_passe += caractere

    mot_de_passe = list(mot_de_passe)
    secrets.SystemRandom().shuffle(mot_de_passe)
    mot_de_passe = "".join(mot_de_passe)

    print(f"\nmot de passe {i} : {mot_de_passe}")
    print(analyseur_mdp(mot_de_passe))
