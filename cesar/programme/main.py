# CORRECTION (version web) : les imports Kivy ont été retirés. Le programme
# ne s'en servait pas (tout se passe dans la console), et Kivy ne peut pas
# tourner dans un navigateur.

from bibliotheque_fonctions import *
import time, os, subprocess

os.environ['TERM'] = 'xterm'

# CORRECTION : les fonctions demander_valeur_numerique_utilisateur,
# afficher_ligne, afficher_titre_cadre, ecriture_fichier et
# ecriture_fichier_unite_investigation étaient écrites ici ET dans
# bibliotheque_fonctions.py. On garde uniquement celles de la bibliothèque
# (importées juste au-dessus avec "from bibliotheque_fonctions import *").

# ------------- FONCTIONS

# CORRECTION : dans l'exemple de la fiche, "GENDARMERIE" chiffré avec la
# clé 3 donne "JHQGDUPHULH" (G -> J), et non "MHQGDUPHULH".
def afficher_explications():
    print("=" * 60)
    print("== FICHE REFLEXE : LE CHIFFREMENT CESAR (SUBSTITUTION) ==")
    print("=" * 60)
    print("""
[1] PRINCIPE TACTIQUE
    Chaque lettre du message est décalée d'un rang fixe (la Clé)
    dans l'alphabet. Les espaces et la ponctuation restent intacts.
    Le message est insensible à la casse : "Bonjour" et "BONJOUR"
    donnent le même résultat (tout est converti en majuscules).
    Les lettres accentuées (É, À...) et les chiffres ne sont pas décalés.

[2] EXEMPLE VISUEL (Clé = 3)
    Alphabet Clair   : A B C D E F G H ... X Y Z
                       | | | | | | | |       | | |
    Alphabet Chiffré : D E F G H I J K ... A B C

    Message Clair   : GENDARMERIE
    Message Chiffré : JHQGDUPHULH

[3] LA FRONTIÈRE "REBOND" (Rotation)
    L'alphabet fonctionne en boucle fermée (26 caractères).
    - Au chiffrement : Si on dépasse le 'Z', on reprend au 'A'.
    - Au déchiffrement : Si on recule sous le 'A', on rebondit au 'Z'.

[4] FAILLE MAJEURE (SÉCURITÉ)
    Ce système est ultra-vulnérable à l'attaque par "Force Brute".
    Comme il n'existe que 26 clés possibles, un ordinateur intercepte
    et casse le message en moins d'une millisecondes.

[NIVEAU DE CONFIDENTIALITÉ : FAIBLE]
-> À n'utiliser que pour l'instruction ou la dissimulation rapide.""")
    print("=" * 60)


def executer_chiffrement(outil):
    
    message = input("Entrez le message à chiffrer : ").upper().strip()
    # CORRECTION : int(input(...)) plantait si on tapait autre chose qu'un
    # nombre. On réutilise la fonction de la bibliothèque, qui redemande
    # tant que la saisie n'est pas un nombre entre 1 et 25.
    # (Un décalage de 26 redonnerait le message d'origine, d'où 25 maximum.)
    print("\nChoisissez un décalage.")
    decalage = demander_valeur_numerique_utilisateur(1, outil.NB_CARACTERES_TABLE - 1)

    return outil.chiffrer_message(message, decalage)


def executer_dechiffrement(outil, decalage_connu: bool):

    message = input("Entrez le message à dechiffrer : ").upper().strip()

    if not decalage_connu:
        liste_brute_force = outil.brute_force(message) # return une liste d'élements "Tentatives n°x : MESSAGE CRYPTE"

        while True:
            choix_ecriture = input("\nSouhaitez vous conserver le résultat dans un fichier textuel ? (oui / non) : ")
            if choix_ecriture.lower().strip() == "oui":

                # AMÉLIORATION : rapport simplifié, sans question supplémentaire
                # (voir ecriture_rapport_brute_force dans la bibliothèque)
                piste = outil.analyse_frequence(message)
                ecriture_rapport_brute_force(message, liste_brute_force, piste)
                break

            elif choix_ecriture.lower().strip() == "non":
                break

            else:
                print("ERREUR : répondez uniquement 'oui' ou 'non'")


    else:
        # CORRECTION : même protection que pour le chiffrement
        print("\nChoisissez le décalage connu.")
        decalage = demander_valeur_numerique_utilisateur(1, outil.NB_CARACTERES_TABLE - 1)
        return outil.dechiffrer_message(message, decalage)


# ------------- CLASSE

# CORRECTION : la classe héritait de RelativeLayout (Kivy) sans s'en servir.
class CodeCesar:
    
    ACTIONS_AUTORISES = ("Chiffrer un message", "Dechiffrer un message", "Explication du Code César", "Quitter le programme")

    # Variables de classe / TABLE = TABLE ASCII
    INDEX_DEBUT_TABLE = 65
    INDEX_FIN_TABLE = 90
    NB_CARACTERES_TABLE = (INDEX_FIN_TABLE - INDEX_DEBUT_TABLE) + 1
    CARACTERES_AUTORISES = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    

# ------------- CONSTRUCTEUR ET MENU PRINCIPAL 

    def __init__(self):
        pass


    def menu_principal(self):
        print()
        afficher_ligne(35, "*")
        print()

        for index, action in enumerate(self.ACTIONS_AUTORISES, 1):
            print(f"* {index} - {action}")

        print()
        afficher_ligne(35, "*")
        print()


    def menu_dechiffrement(self):
        print()
        afficher_ligne(35, "*")
        print()

        print("* 1 - Décalage connu (camarade, hiérarchie, alliés)")
        print("* 2 - Décalage non connu (messages interceptés, investigations, décalage perdu)")

        print()
        afficher_ligne(35, "*")
        print()


# ------------- CHIFFREMENT 

    def chiffrer_message(self, message, decalage):
        '''Chiffre un message'''
        message_crypte = ""

        for lettre in message:
            if lettre in self.CARACTERES_AUTORISES:
                lettre = self.chiffrer_lettre(lettre, decalage)
            message_crypte += lettre
        
        return message_crypte
    

    def chiffrer_lettre(self, lettre, decalage):
            
        code_num = ord(lettre) # Donne le code numérique ASCII d'un caractère

        # CORRECTION : "if code_num > 90: code_num -= 26" ne faisait qu'un
        # seul tour d'alphabet. Le modulo (%) donne le reste de la division
        # par 26 : on reste toujours entre A et Z, quel que soit le décalage.
        position = code_num - self.INDEX_DEBUT_TABLE            # A=0, B=1 ... Z=25
        position = (position + decalage) % self.NB_CARACTERES_TABLE
        code_num = position + self.INDEX_DEBUT_TABLE

        lettre = chr(code_num) # Donne le caractère à partir d'un code numérique ASCII

        return lettre


# ------------- DECHIFFREMENT CONNU 

    def dechiffrer_message(self, message, decalage):
        '''Dechiffre un message à partir d'un décalage connu'''
        message_decrypte = ""

        for lettre in message:
            if lettre in self.CARACTERES_AUTORISES:
                lettre = self.dechiffrer_lettre(lettre, decalage)
            message_decrypte += lettre
        
        return message_decrypte
    

    def dechiffrer_lettre(self, lettre, decalage):
        
        code_num = ord(lettre) # Donne le code numérique ASCII d'un caractère

        # CORRECTION : même principe avec le modulo. En Python, le modulo
        # d'un nombre négatif reste positif : (-3) % 26 = 23, donc on
        # "rebondit" bien de A vers Z.
        position = code_num - self.INDEX_DEBUT_TABLE
        position = (position - decalage) % self.NB_CARACTERES_TABLE
        code_num = position + self.INDEX_DEBUT_TABLE

        lettre = chr(code_num) # Donne le caractère à partir d'un code numérique ASCII

        return lettre
    

# ------------- DECHIFFREMENT NON CONNU 

    def brute_force(self, message):
        '''Déchiffre un code césar par brute force en testant les 25 décalages utiles'''

        input(f"Message chiffré : {message}\nAppuyez sur ENTRER pour démarrer le brute force : ")
        
        clear_screen_time(1)

        print("\nDémarage du brute force ...\n")

        liste_tentatives = []

        index = 1
        # CORRECTION : on s'arrête à 25. Le décalage 26 redonne le message
        # chiffré tel quel, inutile de le tester.
        for index in range(1, self.NB_CARACTERES_TABLE):
            time.sleep(0.25)
            tentative_message = self.dechiffrer_message(message, decalage=index)
            tentative = (f"Décalage de {index} : {tentative_message}")
            print(tentative)
            liste_tentatives.append(tentative)
            
        print() 
        print(f"Fin du brute force. Nombres de messages générés : {index}")

        # AMÉLIORATION : on propose une piste grâce à l'analyse de fréquence
        decalage_probable, lettre_frequente = self.analyse_frequence(message)
        print(f"\nPiste (analyse de fréquence) : la lettre la plus fréquente est '{lettre_frequente}'.")
        print(f"Si c'est un 'E' (la lettre la plus courante en français), le décalage est {decalage_probable} :")
        print(f"-> {self.dechiffrer_message(message, decalage_probable)}")

        return liste_tentatives


# ------------- ANALYSE DE FRÉQUENCE (AMÉLIORATION)

    def analyse_frequence(self, message):
        '''
        Devine le décalage le plus probable sans tout tester.
        En français, la lettre la plus fréquente est le E. Si la lettre la
        plus fréquente du message chiffré est un H, le décalage est
        probablement de 3 (E + 3 = H).
        Retourne un tuple (decalage_probable, lettre_la_plus_frequente).
        Attention : sur un message très court, ce n'est qu'une piste.
        '''
        compteur = {}
        for lettre in message:
            if lettre in self.CARACTERES_AUTORISES:
                compteur[lettre] = compteur.get(lettre, 0) + 1

        if not compteur:
            return 0, "-"

        # max(..., key=compteur.get) : la lettre qui a le plus grand compte
        lettre_frequente = max(compteur, key=compteur.get)
        decalage = (ord(lettre_frequente) - ord("E")) % self.NB_CARACTERES_TABLE
        return decalage, lettre_frequente


# ------------- MAIN 

outil_crypto = CodeCesar()
retour_menu = "\nRetour menu principal (ENTRER) : "

while True:
    clear_screen_time(0.25)
    outil_crypto.menu_principal()
    choix_utilisateur = demander_valeur_numerique_utilisateur(1, 4)
    clear_screen_time(1)

    if choix_utilisateur == 1:
        message_chiffre = executer_chiffrement(outil_crypto)
        print(f"Message chiffré :", message_chiffre)
        input(retour_menu)
            
    elif choix_utilisateur == 2:
        outil_crypto.menu_dechiffrement()
        choix_utilisateur = demander_valeur_numerique_utilisateur(1, 2)

        clear_screen_time(0.5)

        if choix_utilisateur == 1:
            message_dechiffre = executer_dechiffrement(outil_crypto, decalage_connu=True)
            print(f"Message déchiffré :", message_dechiffre)
        
        else:
            message_dechiffre = executer_dechiffrement(outil_crypto, decalage_connu=False)
            

        input(retour_menu)
        
    elif choix_utilisateur == 3:
        afficher_explications()
        input(retour_menu)
        
    elif choix_utilisateur == 4:
        print("Fermeture du système")
        break


# CORRECTION : la classe CesarApp (Kivy) et "CesarApp().run()" ont été
# retirés : après "Quitter le programme", ils ouvraient une fenêtre Kivy vide.
