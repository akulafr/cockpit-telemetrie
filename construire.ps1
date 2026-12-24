# Construit Cockpit-telemetrie.exe sur ton PC Windows.
# Installe ce qui manque (Rust, Node.js, outils C++ de Visual Studio, protoc), puis compile.
# Lancé par CONSTRUIRE.bat. Les installations passent par winget et peuvent demander une confirmation Windows.

$ErrorActionPreference = "Stop"
$Racine = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Racine

function Titre($t) { Write-Host ""; Write-Host "=== $t ===" -ForegroundColor Cyan }
function Ok($t)    { Write-Host "  OK  $t" -ForegroundColor Green }
function Info($t)  { Write-Host "  ... $t" -ForegroundColor Yellow }
function Actualiser-Path {
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
  $cargo = Join-Path $env:USERPROFILE ".cargo\bin"
  if (Test-Path $cargo) { $env:Path = "$cargo;$env:Path" }
}
function Existe($cmd) { return [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }

Titre "Vérification des outils"
if (-not (Existe "winget")) {
  Write-Host "winget est introuvable. Installe 'App Installer' depuis le Microsoft Store, puis relance." -ForegroundColor Red
  exit 1
}
Actualiser-Path

# 1. Outils C++ de Visual Studio (nécessaires pour lier le programme Rust)
$vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
$vcOk = $false
if (Test-Path $vswhere) {
  $vc = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
  $vcOk = [bool]$vc
}
if ($vcOk) { Ok "Outils C++ Visual Studio" } else {
  Info "Installation des outils C++ de Visual Studio (plusieurs Go, 10 à 20 min)..."
  winget install --id Microsoft.VisualStudio.2022.BuildTools -e --accept-source-agreements --accept-package-agreements `
    --override "--quiet --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
  Ok "Outils C++ installés"
}

# 2. Rust
if (Existe "cargo") { Ok "Rust ($(cargo --version))" } else {
  Info "Installation de Rust..."
  winget install --id Rustlang.Rustup -e --accept-source-agreements --accept-package-agreements
  Actualiser-Path
  rustup default stable
  Ok "Rust installé"
}

# 3. Node.js
if (Existe "npm") { Ok "Node.js ($(node --version))" } else {
  Info "Installation de Node.js..."
  winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
  Actualiser-Path
  Ok "Node.js installé"
}

# 4. protoc (compilateur Protocol Buffers), téléchargé dans le dossier du projet
$protocDir = Join-Path $Racine "outils\protoc"
$protocExe = Join-Path $protocDir "bin\protoc.exe"
if (-not (Test-Path $protocExe)) {
  Info "Téléchargement de protoc..."
  New-Item -ItemType Directory -Force -Path $protocDir | Out-Null
  $zip = Join-Path $env:TEMP "protoc-win64.zip"
  Invoke-WebRequest -UseBasicParsing "https://github.com/protocolbuffers/protobuf/releases/download/v29.3/protoc-29.3-win64.zip" -OutFile $zip
  Expand-Archive -Force $zip $protocDir
}
$env:PROTOC = $protocExe
Ok "protoc"

Titre "Interface (npm)"
Set-Location (Join-Path $Racine "app")
npm ci
if ($LASTEXITCODE -ne 0) { throw "npm ci a échoué" }
npm run build
if ($LASTEXITCODE -ne 0) { throw "La construction de l'interface a échoué" }

Titre "Programme (Rust) : 5 à 10 min la première fois"
Set-Location (Join-Path $Racine "app\src-tauri")
cargo build --release
if ($LASTEXITCODE -ne 0) { throw "La compilation Rust a échoué" }

$exe = Join-Path $Racine "app\src-tauri\target\x86_64-pc-windows-msvc\release\cockpit-telemetrie.exe"
$version = (Get-Content (Join-Path $Racine "app\src-tauri\tauri.conf.json") -Raw | ConvertFrom-Json).version
$dest = Join-Path $Racine "Cockpit-telemetrie-v$version.exe"
Copy-Item -Force $exe $dest
Titre "Terminé"
Write-Host "  L'app est prête : $dest" -ForegroundColor Green
Write-Host "  Tu peux copier ce seul fichier où tu veux (Bureau, dossier du jeu...)." -ForegroundColor Green
