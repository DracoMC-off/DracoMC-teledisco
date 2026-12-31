# Publie DracoMC TeleDisco sur GitHub : code + README et, sur la page Releases, l’installeur et la version
# portable avec des NOMS FIXES (DracoMC-TeleDisco-Instalador.exe / DracoMC-TeleDisco-Portatil.exe). Ainsi, le lien
#   https://github.com/<compte>/dracomc-teledisco/releases/latest/download/DracoMC-TeleDisco-Instalador.exe
# pointe toujours vers la version la plus récente.
# Utilisation : lancez build.bat avant et après : .\publier-github.ps1
param([string]$Repo = "dracomc-teledisco")
$ErrorActionPreference = "Continue"   # gh écrit des avertissements sur stderr ; PowerShell 5.1 les traiterait comme des erreurs
Set-Location $PSScriptRoot

$Versao = (Get-Content package.json -Raw -Encoding UTF8 | ConvertFrom-Json).version
$inst = "dist\DracoMC-TeleDisco-$Versao-installer.exe"
$port = "dist\DracoMC-TeleDisco-$Versao-portable.exe"
if (-not (Test-Path $inst) -or -not (Test-Path $port)) { "Il manque les .exe de la version $Versao dans dist\ (lancez build.bat)"; exit 1 }

# sécurité : la clé de l’application et les données de connexion ne sont jamais envoyées dans le dépôt
$proibidos = git ls-files 2>$null | Select-String -Pattern 'chave-api\.dat$|TeleDisco-dados|config\.json$|registro\.log$'
if ($proibidos) { "ARRÊT : fichier sensible dans git : $proibidos"; exit 1 }

gh auth status | Out-Null
$login = gh api user --jq .login
$id = gh api user --jq .id
"Compte : $login  |  version $Versao"

if (-not (Test-Path ".git")) { git init -b main | Out-Null }
git config user.name "DracoMC-off"
git config user.email "$id+$login@users.noreply.github.com"   # adresse e-mail privée GitHub
git add -A
$proibidos = git diff --cached --name-only | Select-String -Pattern 'chave-api\.dat$|TeleDisco-dados|config\.json$|registro\.log$'
if ($proibidos) { "ARRÊT : fichier sensible dans le commit : $proibidos"; exit 1 }
git diff --cached --quiet
if ($LASTEXITCODE -ne 0) { git commit -q -m "DracoMC TeleDisco $Versao" -m "Envoi direct sans cache sur le disque C:, nettoyage de l’ancien cache, chiffrement facultatif des fichiers, planification de synchronisation, taille et dossier du cache configurables, connexion enregistrée plus robuste et avertissement de version bêta." }

$desc = "Transformez Telegram en disque dur illimité sous Windows : unité dans l’Explorateur, connexion par code QR, dossiers devenus canaux privés, synchronisation et plusieurs PC. Gratuit et en français. Créé par DracoMC Tech."
$existe = gh repo view "$login/$Repo" --json name 2>$null
if (-not $existe) {
    gh repo create "$login/$Repo" --public --source . --remote origin --description $desc
} elseif (-not (git remote 2>$null | Select-String origin)) {
    git remote add origin "https://github.com/$login/$Repo.git"
}
git push -u origin main

gh repo edit "$login/$Repo" --add-topic telegram --add-topic windows --add-topic cloud-storage --add-topic virtual-drive --add-topic electron --add-topic rclone --add-topic winfsp --add-topic backup --add-topic fr-fr

# copies avec nom fixe pour la Release
$tmp = Join-Path $env:TEMP "teledisco-release"
New-Item -ItemType Directory -Force $tmp | Out-Null
$a1 = Join-Path $tmp "DracoMC-TeleDisco-Instalador.exe"; $a2 = Join-Path $tmp "DracoMC-TeleDisco-Portatil.exe"
Copy-Item $inst $a1 -Force
Copy-Item $port $a2 -Force

$notas = @"
## DracoMC TeleDisco $Versao (bêta)

> [!WARNING]
> **Version bêta : testez avec des fichiers que vous pouvez perdre.** TeleDisco est encore en phase de test et peut contenir des erreurs qui n’ont pas encore été découvertes. **Ne placez dedans que ce que vous accepteriez de perdre :** aucune photo de famille, aucun document personnel et aucune sauvegarde unique. Conservez également vos fichiers importants ailleurs.

Transformez Telegram en **disque dur illimité** sous Windows : une lettre d’unité dans l’Explorateur de fichiers, avec tout stocké dans un canal privé de votre propre compte.

**Téléchargements :**
- **DracoMC-TeleDisco-Instalador.exe :** installe avec un raccourci, démarre avec Windows et installe aussi WinFsp.
- **DracoMC-TeleDisco-Portatil.exe :** fonctionne sans installation ; stocke les données dans le dossier TeleDisco-dados à côté du .exe.

Windows 10 et 11 (64 bits). Connexion par **code QR** ou téléphone, avec connexion enregistrée.

**Points forts :** unité dans l’Explorateur sans limite de taille (fichiers volumineux divisés en parties), synchronisation des Messages enregistrés, groupes et canaux organisés par type, dossiers devenus canaux privés (et canaux créés sur téléphone devenus dossiers), plusieurs ordinateurs avec la même unité, icônes et miniatures préchargées en arrière-plan.

**Nouveautés de la ${Versao} :**
- **Envoi direct (sans remplir le disque C:) :** lors de la copie dans l’unité, le fichier est envoyé directement dans Telegram, sans copie temporaire ni cache sur disque. La copie avance au rythme réel de l’envoi (cela peut prendre plus de temps). Pour une copie plus rapide, choisissez **Options › Avec cache sur disque**, avec taille et dossier de cache configurables (même sur un autre disque).
- **Nettoyage automatique :** les versions précédentes laissaient d’anciens dossiers de cache oubliés sur le disque (plus de 40 Go lors d’un test). Ils sont désormais supprimés automatiquement au montage de l’unité (sauf ceux contenant un envoi en attente).
- **Chiffrement facultatif :** dans Options, chaque fichier est chiffré sur votre PC (AES-256) avant d’être envoyé dans Telegram. Telegram ne reçoit qu’un fichier brouillé avec un nom aléatoire : personne ne peut l’ouvrir, pas même Telegram. Il ne s’ouvre que via TeleDisco, avec votre compte et votre mot de passe. Désactivé par défaut.
- **Planification de synchronisation :** toutes les 5 minutes jusqu’à une fois par jour, ou chaque jour à l’heure choisie.
- **Cache de chargement avec taille configurable** (désactivé à 10 Go).
- **Connexion enregistrée encore plus robuste :** copie de sécurité de la configuration et connexion conservée même si Windows échoue à l’ouvrir une fois.
- Corrections : le préchargeur de miniatures ne répète plus un fichier bloqué ; remplacer un fichier pendant sa lecture ne casse pas la lecture ; journal de chaque envoi avec taille et durée.

Si Windows affiche « Windows a protégé votre ordinateur », cliquez sur **Informations complémentaires › Exécuter quand même** (le programme n’a pas de signature numérique payante).
"@
$tag = "v$Versao"
gh release view $tag --repo "$login/$Repo" 2>$null | Out-Null
if ($LASTEXITCODE -eq 0) { gh release upload $tag $a1 $a2 --repo "$login/$Repo" --clobber; $nf = Join-Path $tmp "notas.md"; [IO.File]::WriteAllText($nf, $notas, (New-Object Text.UTF8Encoding $false)); gh release edit $tag --repo "$login/$Repo" --notes-file $nf }
else { $nf = Join-Path $tmp "notas.md"; [IO.File]::WriteAllText($nf, $notas, (New-Object Text.UTF8Encoding $false)); gh release create $tag $a1 $a2 --repo "$login/$Repo" --title "DracoMC TeleDisco $Versao (bêta)" --notes-file $nf --latest }
Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue

"PRÊT : https://github.com/$login/$Repo"
"VERSION : https://github.com/$login/$Repo/releases/tag/$tag"
"LIEN1 : https://github.com/$login/$Repo/releases/latest/download/DracoMC-TeleDisco-Installer.exe"
"LIEN2 : https://github.com/$login/$Repo/releases/latest/download/DracoMC-TeleDisco-Portable.exe"
