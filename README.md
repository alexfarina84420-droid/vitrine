# Vitrine : portfolio d'Alexandre Farina

Site personnel (HTML, CSS, un peu de JavaScript) hébergé chez OVH.

## Contenu

| Dossier / fichier | Rôle |
|---|---|
| `index.html`, `style.css`, `theme.js` | page d'accueil, style commun, mode clair / sombre |
| `portfolio-*.html` | pages de présentation des projets |
| `galaxy/` | jeu Galaxy en JavaScript (canvas) |
| `galaxy/sons/blackhole/`, `galaxy/images/blackhole/` | sons et fond du thème Black Hole (choisi avant la partie, à côté du thème Galaxy du formateur) |
| `galaxy/api/classement.php` | classement public du jeu (PHP, données dans `galaxy/api/donnees/`, non versionnées) |
| `outils/` | Boîte à outils : programmes Python exécutés dans le navigateur |
| `pyodide/` | Python compilé en WebAssembly (Pyodide), utilisé par `outils/` |
| `cesar/` | ancienne adresse du Code César, redirige vers `outils/#cesar` |
| `mentions-legales.html` | mentions légales et confidentialité |
| `privacy_policy.html` | politique de confidentialité de l'application Android (Play Store) |
| `.htaccess` | réglages du serveur Apache d'OVH (HTTPS, en-têtes de sécurité, cache) |

## Déploiement

Chaque fusion sur `main` publie automatiquement le site chez OVH en
SFTP (`.github/workflows/deploiement-ovh.yml` et
`.github/scripts/deployer-ovh.sh`). Le script vérifie l'empreinte du
serveur avant d'envoyer le mot de passe, et remplace les numéros
`?v=N` des CSS/JS par l'identifiant du commit.

Secrets GitHub nécessaires : `OVH_FTP_SERVEUR`, `OVH_FTP_UTILISATEUR`,
`OVH_FTP_MOT_DE_PASSE`, `OVH_SFTP_EMPREINTE`.

Le déploiement ne supprime jamais de fichier chez OVH (les scores du
classement y sont stockés). Un fichier retiré du dépôt reste donc sur
le serveur : à supprimer à la main si besoin.

## Tester en local

```bash
php -S 127.0.0.1:8000
```

puis ouvrir http://127.0.0.1:8000. Le classement de Galaxy fonctionne
avec ce serveur. La Boîte à outils a besoin des en-têtes COOP/COEP du
fichier `outils/.htaccess`, que ce serveur n'envoie pas : elle ne se
lance que sur OVH (ou avec un serveur qui ajoute ces en-têtes).

## Pyodide (dossier `pyodide/`)

Fichiers officiels, non modifiés, de **Pyodide 314.0.8** (Python 3.14.2,
licence MPL-2.0), issus du paquet npm
https://registry.npmjs.org/pyodide/-/pyodide-314.0.8.tgz
(intégrité npm : `sha512-74Wq1kXOC+CCEzAfxuRAO701nAcCMLjf8NrwvWpu8S41dVMXwXmLQ05dYB+F4e46AdnGo0oq7YHSVUpHsoarLQ==`).

Empreintes SHA-256, vérifiées le 10/12/2026 contre ce paquet :

| Fichier | SHA-256 |
|---|---|
| `pyodide.mjs` | `1bb8cc14f9405aaa7cd4e00c12edd0a8539de9cc026618d6ee5a9663f367dc70` |
| `pyodide.asm.mjs` | `22514b8be6980e28a02c8b1d6387ce8dfe666fc4edf8d547cff5dce29ff4d972` |
| `pyodide.asm.wasm` | `e14d49ceca9b4a0e274ea918f3a898de2d3880b6e5573a6cfe1a2267ecc70329` |
| `python_stdlib.zip` | `2bd3394a145bfbbe5bbc9d9d6ab9136abbb986c6fef6c142b3a2962227aa5c28` |
| `pyodide-lock.json` | `5dc2fc119108bc148c7457dc86e7675b5c87e1cafd420b9c34c1eaef7b36c010` |

Pour vérifier : `sha256sum pyodide/*` (Linux) et comparer avec ce tableau.
Pour mettre à jour : télécharger la nouvelle version (`npm pack pyodide@<version>`),
copier ces 5 fichiers depuis `package/`, puis mettre ce tableau à jour.
