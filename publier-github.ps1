# Publie DracoMC TeleDisco sur GitHub : code + README et, sur la page Releases, l’installeur et la version
# portable avec des NOMS FIXES (DracoMC-TeleDisco-Installer.exe / DracoMC-TeleDisco-Portable.exe). Ainsi, le lien
#   https://github.com/<compte>/dracomc-teledisco/releases/latest/download/DracoMC-TeleDisco-Installer.exe
# pointe toujours vers la version la plus récente.
# Utilisation : lancez build.bat avant et après : .\publier-github.ps1
# Ce script n’a pas besoin du programme « gh » : il utilise git et l’API GitHub avec le jeton déjà
# enregistré dans Git (Git Credential Manager / GitHub Desktop).
param([string]$Repo = "dracomc-teledisco")
$ErrorActionPreference = "Continue"
Set-Location $PSScriptRoot
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

$Versao = (Get-Content package.json -Raw -Encoding UTF8 | ConvertFrom-Json).version
$inst = "dist\DracoMC-TeleDisco-$Versao-installer.exe"
$port = "dist\DracoMC-TeleDisco-$Versao-portable.exe"
if (-not (Test-Path $inst) -or -not (Test-Path $port)) { "Il manque les .exe de la version $Versao dans dist\ (lancez build.bat)"; exit 1 }

# sécurité : la clé de l’application et les données de connexion ne sont jamais envoyées dans le dépôt
$proibidos = git ls-files 2>$null | Select-String -Pattern 'chave-api\.dat$|TeleDisco-dados|config\.json$|registro\.log$'
if ($proibidos) { "ARRÊT : fichier sensible dans git : $proibidos"; exit 1 }

# --- jeton GitHub : variable d’environnement ou identifiants déjà enregistrés dans Git ---
$tok = $env:GITHUB_TOKEN
if (-not $tok) {
    $out = "protocol=https`nhost=github.com`n`n" | git credential fill 2>$null
    $tok = ($out | Where-Object { $_ -match '^password=' } | Select-Object -First 1) -replace '^password=', ''
}
if (-not $tok) { "ARRÊT : aucun identifiant GitHub trouvé. Connectez-vous à GitHub dans Git ou GitHub Desktop, puis relancez."; exit 1 }

$ghHeaders = @{ Authorization = "Bearer $tok"; "User-Agent" = "DracoMC-TeleDisco"; Accept = "application/vnd.github+json" }

function Invoke-GitHub([string]$Method, [string]$Url, $Body = $null) {
    $params = @{ Method = $Method; Uri = $Url; Headers = $ghHeaders; UseBasicParsing = $true }
    if ($null -ne $Body) {
        $params.ContentType = "application/json; charset=utf-8"
        $params.Body = [Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json -Depth 6 -Compress))
    }
    try { return Invoke-RestMethod @params }
    catch {
        $resp = $_.Exception.Response
        if ($resp -and [int]$resp.StatusCode -eq 404) { return $null }
        $msg = $_.Exception.Message
        try { $sr = New-Object IO.StreamReader($resp.GetResponseStream()); $detail = $sr.ReadToEnd(); if ($detail) { $msg = "$msg`n$detail" } } catch {}
        throw "Erreur GitHub ($Method $Url) : $msg"
    }
}

$me = Invoke-GitHub "GET" "https://api.github.com/user"
if (-not $me) { "ARRÊT : le jeton GitHub enregistré n’est pas valide."; exit 1 }
$login = $me.login
$id = $me.id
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
$repoApi = "https://api.github.com/repos/$login/$Repo"
$existe = Invoke-GitHub "GET" $repoApi
if (-not $existe) {
    Invoke-GitHub "POST" "https://api.github.com/user/repos" @{ name = $Repo; description = $desc; private = $false; has_issues = $true; has_wiki = $false } | Out-Null
    "Dépôt créé : $login/$Repo"
} else {
    Invoke-GitHub "PATCH" $repoApi @{ description = $desc; private = $false } | Out-Null
}
if (-not (git remote 2>$null | Select-String '^origin$')) {
    git remote add origin "https://github.com/$login/$Repo.git"
}
git push -u origin main
if ($LASTEXITCODE -ne 0) { "ARRÊT : échec de git push."; exit 1 }

Invoke-GitHub "PUT" "$repoApi/topics" @{ names = @("telegram","windows","cloud-storage","virtual-drive","electron","rclone","winfsp","backup","fr-fr") } | Out-Null

# copies avec nom fixe pour la Release
$tmp = Join-Path $env:TEMP "teledisco-release"
New-Item -ItemType Directory -Force $tmp | Out-Null
$a1 = Join-Path $tmp "DracoMC-TeleDisco-Installer.exe"; $a2 = Join-Path $tmp "DracoMC-TeleDisco-Portable.exe"
Copy-Item $inst $a1 -Force
Copy-Item $port $a2 -Force

$notas = @"
## DracoMC TeleDisco $Versao (bêta)

> [!WARNING]
> **Version bêta : testez avec des fichiers que vous pouvez perdre.** TeleDisco est encore en phase de test et peut contenir des erreurs qui n’ont pas encore été découvertes. **Ne placez dedans que ce que vous accepteriez de perdre :** aucune photo de famille, aucun document personnel et aucune sauvegarde unique. Conservez également vos fichiers importants ailleurs.

Transformez Telegram en **disque dur illimité** sous Windows : une lettre d’unité dans l’Explorateur de fichiers, avec tout stocké dans un canal privé de votre propre compte.

**Téléchargements :**
- **DracoMC-TeleDisco-Installer.exe :** installe avec un raccourci, démarre avec Windows et installe aussi WinFsp.
- **DracoMC-TeleDisco-Portable.exe :** fonctionne sans installation ; stocke les données dans le dossier TeleDisco-dados à côté du .exe.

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
$titre = "DracoMC TeleDisco $Versao (bêta)"
$rel = Invoke-GitHub "GET" "$repoApi/releases/tags/$tag"
if ($rel) {
    $rel = Invoke-GitHub "PATCH" "$repoApi/releases/$($rel.id)" @{ name = $titre; body = $notas; draft = $false; prerelease = $false; make_latest = "true" }
    "Release $tag mise à jour."
} else {
    $rel = Invoke-GitHub "POST" "$repoApi/releases" @{ tag_name = $tag; target_commitish = "main"; name = $titre; body = $notas; draft = $false; prerelease = $false; make_latest = "true" }
    "Release $tag créée."
}
if (-not $rel) { "ARRÊT : impossible de créer ou modifier la Release $tag."; exit 1 }

# retire les anciens fichiers de même nom, puis envoie les nouveaux
foreach ($asset in @($rel.assets)) {
    if ($asset.name -eq "DracoMC-TeleDisco-Installer.exe" -or $asset.name -eq "DracoMC-TeleDisco-Portable.exe") {
        Invoke-GitHub "DELETE" "$repoApi/releases/assets/$($asset.id)" | Out-Null
    }
}
$upBase = "https://uploads.github.com/repos/$login/$Repo/releases/$($rel.id)/assets"
foreach ($f in @(@{ Chemin = $a1; Nom = "DracoMC-TeleDisco-Installer.exe" }, @{ Chemin = $a2; Nom = "DracoMC-TeleDisco-Portable.exe" })) {
    "Envoi de $($f.Nom) ($([math]::Round((Get-Item $f.Chemin).Length / 1MB)) Mo)..."
    try {
        $up = Invoke-RestMethod -Method Post -Uri "${upBase}?name=$($f.Nom)" -Headers $ghHeaders -ContentType "application/octet-stream" -InFile $f.Chemin -UseBasicParsing -TimeoutSec 1800
        "  OK : $($up.name) ($([math]::Round($up.size / 1MB)) Mo)"
    } catch {
        "ARRÊT : échec de l’envoi de $($f.Nom) : $($_.Exception.Message)"
        exit 1
    }
}
Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue

"PRÊT : https://github.com/$login/$Repo"
"VERSION : https://github.com/$login/$Repo/releases/tag/$tag"
"LIEN1 : https://github.com/$login/$Repo/releases/latest/download/DracoMC-TeleDisco-Installer.exe"
"LIEN2 : https://github.com/$login/$Repo/releases/latest/download/DracoMC-TeleDisco-Portable.exe"
