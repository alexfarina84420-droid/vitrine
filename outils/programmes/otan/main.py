'''Programme de traduction d'un message en alphabet militaire'''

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


def message_alphabet_otan():

    message_radio = ""
    message_incorrect = False

    while True: 
        # CORRECTION : on repart de zéro à chaque nouveau message, pour
        # qu'une erreur dans le message précédent ne soit pas gardée.
        message_radio = ""
        message_incorrect = False

        message = input("MESSAGE (lettres et espaces uniquement) : ")

        # CORRECTION : un message vide (ou fait uniquement d'espaces)
        # passait la vérification et affichait une transmission vide.
        if not message.strip():
            print("MESSAGE VIDE. REFAITES VOTRE MESSAGE")
            continue

        for lettre in message.upper().strip():
            if lettre not in alphabet_otan:
                print("CARACTERES NON AUTORISES. REFAITES VOTRE MESSAGE")
                message_radio = ""
                message_incorrect = True
                break

            else:    
                message_radio += alphabet_otan[lettre]
                message_radio += " "
                message_incorrect = False
        
        if not message_incorrect:
            break

    print(f"*PARLEZ FORTEMENT ET DISTINCTEMENT* {message_radio}")



message_alphabet_otan()
