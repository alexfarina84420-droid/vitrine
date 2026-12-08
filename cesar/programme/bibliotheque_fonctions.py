
import os, time, subprocess


def demander_valeur_numerique_utilisateur(valeur_min, valeur_max):
    '''Demander à l'utilisateur un nombre compris entre un min et un max'''
    while True:
        
        valeur = input(f"Votre choix (entre {valeur_min} et {valeur_max}) : ")
        try:
            valeur_int = int(valeur)
        except ValueError:
            print(f"ATTENTION : Veuillez rentrer un chiffre")
            continue

        if not (valeur_min <= valeur_int <= valeur_max):
            print(f"ERREUR : Veuillez utiliser un chiffre entre {valeur_min} et {valeur_max}")
        else:
            break
    
    return valeur_int


def afficher_ligne(taille=50, motif="-"):
    print(motif * taille)


def afficher_titre_cadre(titre):
    taille = len(titre) + 6
    print("=" * taille)
    print(f"== {titre} ==")
    print("=" * taille)


def clear_screen():
    subprocess.run('cls' if os.name == 'nt' else 'clear', shell=True)


def clear_screen_time(temps:float = 0.0):
    time.sleep(temps)
    subprocess.run('cls' if os.name == 'nt' else 'clear', shell=True)


def ecriture_fichier(corps):

    titre = input("Choissisez un nom de fichier (utilisé également pour le titre du document) : ")

    with open(f"{titre.lower().strip()}.txt", "w", encoding="utf-8") as fichier:
        fichier.write(f"\n\n{titre}\n\n")
        fichier.write(f"{corps}")

    print("\nEcriture du fichier terminée.")


def ecriture_fichier_unite_investigation(liste):
    
    informations_legales_investigation = ("nom d'unité d'investigation", "numéro de matricule enquêteur")
    liste_informations_legales_renseignee = []

    nom_fichier = input("Choissisez un nom de fichier : ")

    for index, element in enumerate(informations_legales_investigation):
        renseignement = input(f"Rentrez votre {informations_legales_investigation[index]} : ")
        liste_informations_legales_renseignee.append(renseignement)

    liste_info = liste_informations_legales_renseignee
    titre = F"UNITE D'INVESTIGATION : {liste_info[0]} - MATRICULE ENQUETEUR : {liste_info[1]}"

    with open(f"{nom_fichier.lower().strip()}.txt", "w", encoding="utf-8") as fichier:
        fichier.write(f"\n[{titre.upper().strip()}]\n")
        for element in liste:
            fichier.write(f"\n{element}")
        fichier.write("\n\n[END]")

    print("\nEcriture du fichier terminée.")


def message_alphabet_otan():

    alphabet_otan = {
    "A":"ALPHA",
    "B":"BRAVO",
    "C":"CHARLIE",
    "D":"DELTA",
    "E":"ECHO",
    "F":"FOXTROT",
    "G":"GOLF",
    "H":"HOTEL",
    "I":"INDIA",
    "J":"JULIET",
    "K":"KILO",
    "L":"LIMA",
    "M":"MIKE",
    "N":"NOVEMBER",
    "O":"OSCAR",
    "P":"PAPA",
    "Q":"QUEBEC",
    "R":"ROMEO",
    "S":"SIERRA",
    "T":"TANGO",
    "U":"UNIFORM",
    "V":"VICTOR",
    "W":"WHISKEY",
    "X":"XRAY",
    "Y":"YANKEE",
    "Z":"ZULU",
    " ":" "

}

    message_radio = ""
    message_incorrect = False

    while True: 
        message = input("MESSAGE (lettres et espaces uniquement) : ")

        for lettre in message.upper().strip():
            if lettre not in alphabet_otan:
                print("CARACTERES NON AUTORISES. REFAITES VOTRE MESSAGE")
                message_radio = ""
                message_incorrect = True
                break

            else:    
                message_radio += alphabet_otan[lettre]
                message_radio += " "

        if not message_incorrect:
            break

    print(f"*PARLEZ FORTEMENT ET DISTINCTEMENT* {message_radio}")