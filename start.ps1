<#
.SYNOPSIS
  Arranca VozPropia: motor VoiceStudio (127.0.0.1:3900) + app (127.0.0.1:7860).
#>
[CmdletBinding()]
param(
  [switch]$NoBrowser,
  [int]$Port = 7860,
  [int]$EnginePort = 3900
)
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$EngineDir = Join-Path $Root 'engine\VoiceStudio'
$RunDir = Join-Path $Root 'data\run'
$LogDir = Join-Path $Root 'data\logs'
New-Item -ItemType Directory -Force $RunDir, $LogDir | Out-Null

function Test-Url($url) {
  try { $null = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 $url; return $true } catch { return $false }
}
# Cualquier respuesta HTTP (incluido 503 "arrancando") significa que el proceso ya escucha.
function Test-Listening($url) {
  try { $null = Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 $url; return $true }
  catch { return ($null -ne $_.Exception.Response) }
}

$engineUrl = "http://127.0.0.1:$EnginePort"
if (Test-Listening "$engineUrl/health") {
  Write-Host "Motor ya en marcha en $engineUrl"
} else {
  if (-not (Test-Path (Join-Path $EngineDir '.venv'))) { throw 'Motor no instalado. Ejecuta .\install.ps1' }
  Write-Host 'Arrancando motor VoiceStudio...'
  $env:OMNIVOICE_PORT = "$EnginePort"
  # --no-sync: conserva la variante de PyTorch que eligió la instalación (p. ej. cu126 en GTX 10xx).
  $engine = Start-Process -FilePath 'uv' -WorkingDirectory $EngineDir -WindowStyle Hidden -PassThru `
    -ArgumentList @('run', '--no-sync', 'uvicorn', 'main:app', '--app-dir', 'backend', '--host', '127.0.0.1', '--port', "$EnginePort") `
    -RedirectStandardOutput (Join-Path $LogDir 'engine.out.log') -RedirectStandardError (Join-Path $LogDir 'engine.err.log')
  Set-Content (Join-Path $RunDir 'engine.pid') $engine.Id
}

$appUrl = "http://127.0.0.1:$Port"
# Se comprueba la raíz (no /api/info, que consulta al motor y puede tardar si está caído).
if (Test-Listening "$appUrl/") {
  Write-Host "VozPropia ya en marcha en $appUrl"
} else {
  Write-Host 'Arrancando VozPropia...'
  $env:VOZPROPIA_PORT = "$Port"
  $env:VOZPROPIA_ENGINE_URL = $engineUrl
  $app = Start-Process -FilePath 'uv' -WorkingDirectory (Join-Path $Root 'server') -WindowStyle Hidden -PassThru `
    -ArgumentList @('run', '--no-sync', 'vozpropia') `
    -RedirectStandardOutput (Join-Path $LogDir 'app.out.log') -RedirectStandardError (Join-Path $LogDir 'app.err.log')
  Set-Content (Join-Path $RunDir 'app.pid') $app.Id
}

Write-Host 'Esperando al motor (la primera vez puede tardar ~1 min)...' -NoNewline
$deadline = (Get-Date).AddMinutes(3)
while (-not (Test-Url "$engineUrl/health") -and (Get-Date) -lt $deadline) { Start-Sleep 2; Write-Host '.' -NoNewline }
Write-Host ''
if (Test-Url "$engineUrl/health") { Write-Host "Motor listo: $engineUrl" -ForegroundColor Green }
else { Write-Warning "El motor aún no responde. Revisa $LogDir\engine.err.log" }

while (-not (Test-Url "$appUrl/api/info") -and (Get-Date) -lt $deadline) { Start-Sleep 1 }
Write-Host "VozPropia: $appUrl" -ForegroundColor Green
if (-not $NoBrowser) { Start-Process $appUrl }
Write-Host 'Para parar: .\stop.ps1'
