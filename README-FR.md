<p align="center">
  <img src="assets/icon.png" width="128" alt="Logo de DracoMC TeleDisco">
</p>

<h1 align="center">DracoMC TeleDisco</h1>

<p align="center">
  <b>Transformez Telegram en disque dur illimité sous Windows.</b><br>
  Une lettre d’unité dans l’Explorateur de fichiers (ex. <code>T:</code>), avec tout stocké dans un canal privé de votre propre compte Telegram.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-0.10.0%20beta-22E1FF?style=for-the-badge" alt="Version 0.10.0 beta">
  <img src="https://img.shields.io/badge/statut-en%20test-FF4D7D?style=for-the-badge" alt="En test">
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-2B2B2B?style=for-the-badge&logo=windows" alt="Windows 10 et 11">
  <img src="https://img.shields.io/badge/langue-fr--FR-3DFF9A?style=for-the-badge" alt="Français">
  <img src="https://img.shields.io/badge/prix-gratuit-FFD34D?style=for-the-badge" alt="Gratuit">
</p>

<p align="center">
  <a href="../../releases/latest/download/DracoMC-TeleDisco-Instalador.exe"><b>⬇ Télécharger l’installeur</b></a> &nbsp;·&nbsp;
  <a href="../../releases/latest/download/DracoMC-TeleDisco-Portatil.exe"><b>⬇ Télécharger la version portable</b></a> &nbsp;·&nbsp;
  <a href="https://www.youtube.com/@dracommctech">▶ Chaîne DracoMC Tech</a>
</p>

> [!WARNING]
> ### ⚠️ Version bêta : testez avec des fichiers que vous pouvez perdre
> TeleDisco ne fait encore que ses premiers pas. Cette version est parmi les **premières versions** et est encore en **phase de test** : elle peut contenir des erreurs qui n’ont pas encore été découvertes.
>
> **Règle d’or : ne placez ici que ce que vous accepteriez de perdre.** Pas de photos de famille, de documents personnels, de travaux ou de sauvegarde unique. Testez avec des copies et des fichiers sans importance, et conservez vos fichiers importants ailleurs.
>
> Utilisez-le, testez-le, dites ce que vous en pensez et aidez à le rendre prêt pour un usage quotidien. Lorsque la version sortira de la bêta, cet avertissement disparaîtra.

![DracoMC TeleDisco : Telegram devient un disque dur illimité sur votre PC](docs/imagens/00-capa.png)

---

## Sommaire
- [Qu’est-ce que c’est](#quest-ce-que-cest)
- [Téléchargement et installation](#téléchargement-et-installation)
- [Fonctionnalités](#fonctionnalités)
- [Visite avec images](#visite-avec-images)
- [Comment ça fonctionne à l’intérieur](#comment-ça-fonctionne-à-lintérieur)
- [Clé officielle Telegram (API)](#clé-officielle-telegram-api)
- [Questions fréquentes](#questions-fréquentes)
- [Compiler depuis le code source](#compiler-depuis-le-code-source)
- [Structure du projet](#structure-du-projet)
- [Sécurité et confidentialité](#sécurité-et-confidentialité)
- [Licence et crédits](#licence-et-crédits)

---

## Qu’est-ce que c’est

**DracoMC TeleDisco** monte Telegram comme une **unité de disque** sous Windows. Après la connexion, l’unité **TeleDisco (T:)** apparaît dans l’Explorateur, comme une clé USB : vous pouvez copier, ouvrir, renommer et supprimer des fichiers normalement. En arrière-plan, chaque fichier devient un message dans le canal privé **DracoMC TeleDisco**, créé automatiquement dans votre compte.

Telegram ne limite pas l’espace total que vous stockez, seulement la taille de chaque fichier (2 Go). TeleDisco divise automatiquement les fichiers plus volumineux en parties, vous offrant ainsi **un espace illimité sans limite de taille**.

![Écran principal avec l’unité T: montée, 7 085 fichiers, 45 dossiers et transferts en cours](docs/imagens/01-unidade-montada.png)

## Téléchargement et installation

| Fichier | Pour qui |
|---|---|
| [**DracoMC-TeleDisco-Instalador.exe**](../../releases/latest/download/DracoMC-TeleDisco-Instalador.exe) | Installe avec un raccourci, démarre avec Windows et installe déjà WinFsp |
| [**DracoMC-TeleDisco-Portatil.exe**](../../releases/latest/download/DracoMC-TeleDisco-Portatil.exe) | Fonctionne sans installation ; stocke les données dans le dossier `TeleDisco-dados` à côté du .exe |

1. Téléchargez l’un des fichiers ci-dessus (ou consultez toutes les versions dans [Releases](../../releases)).
2. Si « Windows a protégé votre ordinateur » apparaît, cliquez sur **Informations complémentaires › Exécuter quand même** (le programme n’a pas de signature numérique payante).
3. Si Windows demande l’autorisation d’installer **WinFsp** (pilote créant la lettre d’unité), cliquez sur **Oui**.
4. Scannez le code QR avec Telegram sur votre téléphone. Terminé : l’unité apparaît automatiquement.

**Configuration requise :** Windows 10 ou 11 (64 bits) et un compte Telegram.

## Fonctionnalités

- **Connexion facile :** code QR (par défaut) ou numéro de téléphone, avec prise en charge de la vérification en deux étapes. Aucun inscription ni clé à configurer.
- **Connexion enregistrée :** connexion automatique à l’ouverture et après redémarrage du PC ; sans internet, les tentatives continuent sans perdre la connexion.
- **Unité dans l’Explorateur :** lettre au choix, montée automatiquement.
- **Envoi direct, sans remplir le disque C: (nouveau) :** lors de la copie dans l’unité, le fichier est envoyé directement dans Telegram, sans copie temporaire ni cache sur votre disque. Cela peut prendre plus de temps, mais n’utilise pas d’espace. Vous pouvez activer le mode **Avec cache sur disque** (copie rapide et édition directe) et choisir la taille et le dossier du cache, même sur un autre disque.
- **Chiffrement facultatif (nouveau) :** dans Options, chaque fichier est chiffré sur votre PC (AES-256) avant d’être envoyé dans Telegram. Telegram ne reçoit qu’un fichier brouillé avec un nom aléatoire : personne ne peut l’ouvrir, pas même Telegram. Il ne s’ouvre que via TeleDisco, avec votre compte et votre mot de passe.
- **Planification de synchronisation (nouvelle) :** synchronisez toutes les 5 minutes jusqu’à une fois par jour, ou chaque jour à l’heure choisie.
- **Fichiers de toute taille :** divisés en parties jusqu’à 2 Go sans que vous vous en aperceviez.
- **Déplacer, renommer et copier sans renvoyer :** seul l’index change.
- **Synchroniser ce qui est déjà dans Telegram :** importe les fichiers des Messages enregistrés, groupes et canaux, organisés en Photos, Vidéos, Musiques, Documents, Programmes, Archives et Autres, sans espace supplémentaire.
- **Dossiers = canaux privés :** chaque dossier créé dans l’unité devient un canal privé, et chaque canal privé créé sur le téléphone devient un dossier. Fonctionne dans les deux sens, y compris pour le renommage.
- **Plusieurs ordinateurs :** connectez-vous avec le même compte sur un autre PC et l’unité apparaît de la même manière ; les modifications sont fusionnées sans qu’un PC efface le travail d’un autre.
- **Icônes et miniatures rapides :** cache de chargement (taille au choix, désactivé à 10 Go) et préchargement en arrière-plan des miniatures de photos, vidéos, PDF, documents et icônes de programmes.
- **Zone de notification :** fermer la fenêtre ne démonte pas ; l’application continue discrètement.
- **Journal dans un fichier** (`registro.log`) pour le diagnostic.

## Visite avec images

| | |
|---|---|
| ![Connexion par code QR](docs/imagens/02-login-qr-code.png) | ![Connexion par téléphone](docs/imagens/03-login-telefone.png) |
| **Connexion par code QR :** Telegram › Paramètres › Appareils › Connecter un appareil. | **Connexion par téléphone :** code dans l’application Telegram ou SMS. |
| ![Connexion enregistrée](docs/imagens/04-login-salvo.png) | ![Conversations à synchroniser](docs/imagens/05-sincronizar-conversas.png) |
| **Connexion enregistrée :** les prochaines fois, connexion automatique. | **Synchronisation :** choisissez d’où importer vos fichiers. |
| ![Dossiers devenus canaux privés](docs/imagens/06-pastas-canais.png) | ![Options de cache et miniatures](docs/imagens/07-opcoes-miniaturas.png) |
| **Dossiers = canaux privés**, avec « Restaurer ». | **Options :** taille du cache, dossier du cache et miniatures. |
| ![Envoi direct ou avec cache](docs/imagens/10-opcoes-envio-direto.png) | ![Chiffrement facultatif](docs/imagens/11-opcoes-criptografia.png) |
| **Envoi direct :** la copie va directement dans Telegram, sans cache sur C:. | **Chiffrement facultatif :** ne s’ouvre qu’avec votre mot de passe. |
| ![Planification de synchronisation](docs/imagens/12-sincronizar-agenda.png) | ![Journal de l’activité](docs/imagens/08-registro.png) |
| **Planification :** à chaque intervalle ou chaque jour à l’heure choisie. | **Journal :** tout ce que le programme fait. |

> Les images utilisent des données d’exemple.

## Comment ça fonctionne à l’intérieur

![Diagramme : Explorateur, unité locale avec rclone et WinFsp, moteur TeleDisco et canal privé dans Telegram](docs/imagens/09-como-funciona.png)

```
Explorateur Windows ──► T: (WinFsp + rclone ; envoi direct, sans cache sur disque)
                              │ WebDAV sur 127.0.0.1 (port aléatoire + jeton)
                              ▼
                     serveur local (src/webdav.js)
                       │ index : dossiers/fichiers → messages   (src/index-store.js)
                       ▼
                     Telegram — canal privé "DracoMC TeleDisco"   (src/telegram.js, GramJS/MTProto)
```

- Chaque fichier devient un message (document) dans le canal privé ; au-dessus de 1,9 Go, il est divisé en parties.
- **Envoi en flux :** les octets copiés par Windows sont envoyés dans Telegram par blocs de 512 Ko, plusieurs en parallèle, sans fichier temporaire. Le fichier n’entre dans l’index qu’après confirmation de Telegram.
- **Chiffrement (facultatif) :** AES-256-CTR par fichier, avec clé maîtresse aléatoire. L’index ne contient que la clé « enveloppée » par votre mot de passe (scrypt + AES-256-GCM) ; sur le PC, elle est protégée par Windows (DPAPI). Le mode CTR permet d’ouvrir n’importe quel bloc (vidéo, miniature) sans télécharger tout le fichier.
- L’**index** se trouve dans `dados\indice.json` et aussi dans le canal (message épinglé). Sur un nouveau PC, l’application trouve le canal et restaure l’index ; avec deux PC, les index sont fusionnés en trois voies.
- Lecture à la demande : ouvrir une vidéo ne télécharge pas tout le fichier. Pour les icônes et miniatures, seul le début du fichier est lu (et le bloc d’icône des `.exe`).
- Le serveur local n’accepte que les connexions depuis `127.0.0.1` avec un jeton aléatoire à chaque montage.

## Clé officielle Telegram (API)

DracoMC TeleDisco est construit sur l’**API officielle de Telegram**, la même que Telegram met publiquement à disposition des développeurs pour créer des applications (c’est ainsi que des clients alternatifs, bots et outils de sauvegarde existent).

Pour utiliser cette API, Telegram exige que chaque application soit **enregistrée** sur le portail officiel des développeurs, [my.telegram.org](https://my.telegram.org) (*API development tools*). Lors de l’enregistrement, Telegram fournit à l’application une clé propre, composée de deux valeurs :

| Valeur | Ce que c’est |
|---|---|
| `api_id` | numéro identifiant l’application auprès de Telegram |
| `api_hash` | code secret associé à `api_id` |

DracoMC TeleDisco possède **sa propre clé officielle**, enregistrée sur my.telegram.org au nom de l’application « DracoMC TeleDisco ». Concrètement :

- **La connexion est directe et officielle :** le programme dialogue avec les serveurs Telegram via le protocole officiel (MTProto, via la bibliothèque [GramJS](https://github.com/gram-js/gramjs)), sans serveur intermédiaire.
- **Il ne se fait pas passer pour une autre application :** il n’utilise pas les clés des applications officielles Telegram (Android, iPhone, Desktop), ce qui est interdit par les conditions et peut entraîner le blocage de comptes.
- **La clé identifie le programme, pas vous :** elle ne donne accès à aucun compte. Chaque personne se connecte avec son propre compte (code QR ou code Telegram), et la session créée reste uniquement sur son ordinateur. Sur le téléphone, dans **Paramètres › Appareils**, la connexion apparaît comme un appareil connecté et peut être fermée à tout moment.
- **Elle est intégrée aux `.exe` de la page Releases**, donc les personnes qui téléchargent le programme doivent seulement se connecter, sans rien configurer.

**Pourquoi la clé n’est-elle pas dans ce dépôt ?** Les conditions de l’API demandent à chaque développeur de garder le `api_hash` de son application secret. Si la clé était publique, toute personne pourrait l’utiliser dans d’autres programmes, et un usage abusif pourrait entraîner son blocage par Telegram, empêchant tous les utilisateurs de TeleDisco de fonctionner. C’est pourquoi `src/chave-api.dat` est hors git : ceux qui compilent depuis le code enregistrent leur propre application sur my.telegram.org et enregistrent leur clé (voir [Compiler depuis le code source](#compiler-depuis-le-code-source)).

> DracoMC TeleDisco utilise l’API officielle, mais n’est pas une application créée par Telegram ni affiliée à Telegram.

## Questions fréquentes

**Est-ce officiel ? Est-ce sûr pour mon compte ?** Le programme utilise l’API officielle Telegram avec sa propre clé, enregistrée sur le portail développeurs Telegram (voir [Clé officielle Telegram](#clé-officielle-telegram-api)). Ce n’est pas une application Telegram, mais il se connecte comme Telegram le permet et le documente.

**Est-ce gratuit ?** Oui. L’espace vient de votre compte Telegram, qui est également gratuit. Telegram Premium n’est pas nécessaire.

**Quelqu’un d’autre peut-il voir mes fichiers ?** Non. Ils restent dans des canaux privés de votre compte, sans lien public. Le programme n’a pas de serveur propre.

**Si je désinstalle, vais-je perdre les fichiers ?** Non. Tout reste dans votre Telegram ; réinstallez, connectez-vous avec le même compte et l’unité reviendra de la même manière.

**À quoi cela ne sert-il pas ?** Aux fichiers qui changent constamment (base de données, jeu installé). Utilisez-le pour stocker et consulter : photos, vidéos, documents, programmes d’installation, cours et sauvegardes.

**Pourquoi la copie dans l’unité est-elle devenue plus lente ?** Depuis la version 0.10, la copie va **directement** dans Telegram, sans passer par le cache sur le disque C:. La barre de copie Windows affiche la vitesse réelle de l’envoi. Pour une copie rapide (avec cache sur disque), choisissez **Options › Avec cache sur disque**.

**Si j’oublie le mot de passe de chiffrement ?** Les fichiers chiffrés ne peuvent être récupérés par personne, pas même par DracoMC Tech. C’est pourquoi cette option est facultative et désactivée par défaut. Notez le mot de passe dans un endroit sûr.

**WinFsp est-il nécessaire ?** Il est fourni avec l’application. Sans lui, l’application utilise le mode natif Windows, limité à 50 Mo par fichier.

## Compiler depuis le code source

Vous avez besoin de **Node.js 20+** et de Windows.

```powershell
git clone https://github.com/DracoMCTech-code/dracommc-teledisco.git
cd dracommc-teledisco
npm install
```

1. **Clé de l’application Telegram :** créez une application sur [my.telegram.org](https://my.telegram.org) → *API development tools* et notez votre `api_id`/`api_hash` (ils seront chiffrés dans `src/chave-api.dat`, qui ne reste pas dans le dépôt) :
   ```powershell
   node build/definir-chave.js <api_id> <api_hash>
   ```
   N’utilisez pas les clés des applications officielles Telegram (cela contrevient aux conditions et peut bloquer les comptes).
2. **Programmes d’aide** dans `vendor/` (ils ne restent pas dans le dépôt car ce sont des binaires) :
   - `vendor/rclone.exe` — [rclone pour Windows 64 bits](https://rclone.org/downloads/) (MIT)
   - `vendor/winfsp.msi` — [WinFsp 2.x](https://github.com/winfsp/winfsp/releases) (GPLv3 avec exception FLOSS)
3. Exécuter et générer :
   - `run.bat` — ouvre en mode développement
   - `npm test` — tests (le test d’unité réelle nécessite WinFsp)
   - `build.bat` — génère l’installeur et la version portable dans `dist\`

## Structure du projet

| Dossier / fichier | Ce que c’est |
|---|---|
| `main.js`, `preload.js` | processus principal Electron, zone de notification et pont sécurisé vers l’écran |
| `renderer/` | interface (HTML, CSS, JS) |
| `src/engine.js` | relie tout : connexion, index, serveur, montage, synchronisation |
| `src/telegram.js` | connexion Telegram (GramJS), envoi et lecture par blocs, cache d’aperçus |
| `src/webdav.js` | serveur WebDAV local utilisé par l’unité |
| `src/index-store.js` | index des dossiers et fichiers |
| `src/mount.js` | montage avec rclone + WinFsp (ou `net use`) |
| `src/sync.js`, `src/pastas.js` | synchronisation des conversations et dossiers = canaux privés |
| `src/previas.js`, `src/miniaturas.js` | cache de chargement et préchargeur d’icônes/miniatures |
| `src/cifra.js` | chiffrement facultatif des fichiers (coffre de clé avec mot de passe, AES-256) |
| `test/` | tests automatiques (`npm test`) |
| `build/` | icône, script d’installeur (WinFsp) et générateur de clé |
| `docs/imagens/` | images de ce README |

Règle importante de code : n’utilisez jamais `fs.*Sync` sur les lettres d’unité dans le processus principal. Celui-ci sert lui-même les fichiers de l’unité et un appel synchrone bloque tout. Utilisez `fs.promises`.

## Sécurité et confidentialité

- **Chaque personne utilise son propre compte.** Canal, index et session restent uniquement sur l’ordinateur et le compte de l’utilisateur.
- **Session chiffrée par Windows** (DPAPI, via `safeStorage` d’Electron), avec copie de sécurité du fichier de configuration. Vous avez perdu le PC ? Fermez la session sur le téléphone dans Paramètres › Appareils.
- **Chiffrement facultatif des fichiers** avec votre mot de passe : même Telegram ne peut pas ouvrir le contenu.
- **Le programme ne demande jamais le mot de passe de votre compte**, seulement le code Telegram ou le mot de passe en deux étapes, si vous en avez un.
- **Aucune télémétrie** et aucun serveur DracoMC Tech intermédiaire : le PC dialogue directement avec Telegram.
- **Version bêta :** TeleDisco est encore en test. Ne l’utilisez pas comme seul emplacement de vos fichiers importants. Telegram n’a pas été créé comme service de sauvegarde : gardez une copie de vos fichiers irremplaçables à plusieurs endroits.

## Licence et crédits

Gratuit pour un usage personnel et professionnel ; voir [LICENCA.txt](LICENCA.txt). N’est pas affilié à Telegram.

Utilise : [Electron](https://www.electronjs.org/), [GramJS](https://github.com/gram-js/gramjs) (MIT), [rclone](https://rclone.org/) (MIT) et [WinFsp](https://winfsp.dev/) (GPLv3 avec exception FLOSS ; licence dans `vendor/LICENSE-winfsp.txt`).

Créé par **DracoMC Tech** · [youtube.com/@dracommctech](https://www.youtube.com/@dracommctech)
