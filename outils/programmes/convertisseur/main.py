"""Convertir un nombre en 4 bases : binaire, décimale, hexadecimal, octal"""
"""Sans utiliser de fonctions type : bin(), hex(), octal()"""
'''Passer par le décimal comme base pivot'''

base_16 = ("0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "A", "B", "C", "D", "E", "F")
base_10 = ("0", "1", "2", "3", "4", "5", "6", "7", "8", "9")
# CORRECTION (nom) : la base octale compte 8 chiffres (de 0 à 7), d'où
# le nom base_8 plutôt que base_7. Le contenu, lui, était déjà juste.
base_8 = ("0", "1", "2", "3", "4", "5", "6", "7")
base_2 = ("0", "1")

conversions = {
    "hexadécimal": base_16,
    "décimal": base_10,
    "octal": base_8,
    "binaire": base_2,
}

#_____________________________________________________

def demander_nombre_utilisateur(valeur_min, valeur_max=0):
    '''Demander à l'utilisateur un nombre >= 0 (valeur_max dispo pour le menu)'''
    while True:
        print()
        if valeur_max > 0:
            valeur = input(f"Votre choix (entre {valeur_min} et {valeur_max}) : ")
        else:
            valeur = input(f"Votre choix (valeur min {valeur_min}): ")

        try:
            valeur_int = int(valeur)
        except ValueError:
            print(f"ATTENTION : Veuillez rentrer un chiffre")
            continue

        if valeur_max > 0:
            if not (valeur_min <= valeur_int <= valeur_max):
                print(f"ERREUR : Veuillez utiliser un chiffre entre {valeur_min} et {valeur_max} ")
            else:
                break
        elif valeur_max == 0:
            if not (valeur_min <= valeur_int):
                print(f"ERREUR : Veuillez utiliser un chiffre de minimum {valeur_min}")
            else:
                break

    return valeur_int


def effectuer_division(dividende, diviseur):
    """effectue une division euclidienne (entière) et retourne le résultat"""
    division = dividende // diviseur
    return division


def calculer_reste_division(dividende, diviseur):
    """calcul le reste d'une division, et retourne le résultat"""
    reste = dividende % diviseur
    return reste


def conversion_depuis_base_decimale(n, base):
    """Converti n'importe quel nombre décimal positif en base_16, 8 ou 2"""
    resultat = []

    while True:
        division = effectuer_division(n, len(base))
        reste = calculer_reste_division(n, len(base))

        if division != 0:
            n = division
            resultat.append(reste)
        else:
            reste = n
            resultat.append(reste)
            break

    resultat_inverse = resultat[::-1]
    resultat_conversion = ""

    for chiffre in resultat_inverse:
        resultat_conversion += base[chiffre]

    return resultat_conversion


def conversion_vers_base_decimale(n, base):
    """Converti un nombre des bases 16, 8 ou 2 vers la base_10"""
    base_num = len(base)
    n_inverse = n[::-1]
    nombre_chiffres = len(n)

    resultat = 0
    for i, c in enumerate(n_inverse, start=0):
        if base == base_16:
            if c not in base_10:
                c = base.index(c)

        c = int(c)
        c = (c*(pow(base_num, i)))

        resultat += c

    return resultat


def afficher_menu(message):
    """Affiche et propose les choix à l'utilisateur"""
    print(message)
    for i, conversion in enumerate(conversions, start=1):
        print(f" {i} : {conversion}")


def choix_valeur_a_convertir(base):
    print("\nVeuillez choisir une valeur à convertir")
    valeur = input("votre choix : ").strip()

    # CORRECTION : une réponse vide passait la vérification (la boucle
    # ci-dessous n'a aucun caractère à tester) puis faisait planter
    # int("") plus loin. On redemande donc une valeur.
    if not valeur:
        print("Veuillez rentrer au moins un caractère")
        return choix_valeur_a_convertir(base)

    for caractere in valeur:
        if caractere.upper() in base:
            continue
        else:
            print("Veuillez rentrer des caractères compris dans la base :", base)
            return choix_valeur_a_convertir(base)

    return valeur.upper()


def afficher_menus():
    afficher_menu("\nChoisissez la base de départ")
    choix_b = demander_nombre_utilisateur(1, len(conversions))
    choix_b_k = list(conversions.keys())[choix_b-1]
    choix_b_v = list(conversions.values())[choix_b-1]
    print("choix base :", choix_b_k)

    afficher_menu("\nChoisissez la base d'arrivée :")
    choix_conv = demander_nombre_utilisateur(1, len(conversions))
    choix_conv_k = list(conversions.keys())[choix_conv-1]
    choix_conv_v = list(conversions.values())[choix_conv-1]
    print(f"choix conversion : {choix_conv_k}")

    return choix_b_k, choix_b_v, choix_conv_k, choix_conv_v

#__________________________________________________________________

while True:
    choix_base_key, choix_base_values, choix_conversion_key, choix_conversion_values = afficher_menus()

    if choix_base_key == choix_conversion_key:
        print("\nERREUR : Vous avez choisi la même base de départ et d'arrivée.")
    else:
        valeur_a_convertir = choix_valeur_a_convertir(choix_base_values)

        if choix_base_key != "décimal":
            if choix_conversion_key == "hexadécimal":
                resultat_decimal = conversion_vers_base_decimale(valeur_a_convertir, choix_base_values)
                resultat = conversion_depuis_base_decimale(int(resultat_decimal), base_16)
            elif choix_conversion_key == "octal":
                resultat_decimal = conversion_vers_base_decimale(valeur_a_convertir, choix_base_values)
                resultat = conversion_depuis_base_decimale(int(resultat_decimal), base_8)
            elif choix_conversion_key == "binaire":
                resultat_decimal = conversion_vers_base_decimale(valeur_a_convertir, choix_base_values)
                resultat = conversion_depuis_base_decimale(int(resultat_decimal), base_2)
            else:
                resultat = conversion_vers_base_decimale(valeur_a_convertir, choix_base_values)

        else:
            resultat = conversion_depuis_base_decimale(int(valeur_a_convertir), choix_conversion_values)
            #On passe le int() à ce niveau pour s'assurer que le nombre sera toujours en int, puisque c'est une conversion depuis une base décimale
        # AMÉLIORATION : le résultat s'affiche dans la boucle, puis on
        # propose une nouvelle conversion au lieu d'arrêter le programme.
        print(f"\nLe nombre {valeur_a_convertir} ({choix_base_key}) vaut {resultat} ({choix_conversion_key})")

        print("\nNouvelle conversion ? (1 = oui, 2 = non)")
        if demander_nombre_utilisateur(1, 2) == 2:
            break
