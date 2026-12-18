<#
.SYNOPSIS
  Instala VozPropia: motor VoiceStudio (commit fijado), servidor y UI.
.DESCRIPTION
  - Clona el motor VoiceStudio en engine\VoiceStudio en el commit probado.
  - Crea su entorno Python con el script oficial (elige PyTorch CUDA, cu126 para
    GPUs Pascal/GTX 10xx, o CPU si no hay NVIDIA).
  - Instala el servidor VozPropia (uv) y compila la interfaz web (npm).
#>
[CmdletBinding()]
param(
  [switch]$SkipEngine,
  [switch]$Cpu
)
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$EngineDir = Join-Path $Root 'engine\VoiceStudio'
$EngineRepo = 'https://github.com/debpalash/VoiceStudio.git'
$EngineCommit = (Get-Content (Join-Path $Root 'ENGINE_VERSION') -Raw).Trim()

function Step($msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }
# Windows PowerShell 5.1 convierte cualquier stderr de un ejecutable en error
# terminante cuando ErrorActionPreference=Stop. Para comandos cuyo fallo es
# esperado (git sin commits, uv sin Python 3.11) se usa este envoltorio.
function Try-Native([scriptblock]$cmd) {
  $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { $out = & $cmd 2>$null; if ($LASTEXITCODE -eq 0) { return $out } else { return $null } }
  catch { return $null }
  finally { $ErrorActionPreference = $prev }
}
function Need($cmd, $hint) {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) { throw "Falta '$cmd'. $hint" }
}

Step 'Comprobando requisitos'
Need git  'Instálalo desde https://git-scm.com'
Need uv   'Instálalo con: powershell -c "irm https://astral.sh/uv/install.ps1 | iex"'
Need node 'Instala Node.js 22+ desde https://nodejs.org'
Need npm  'Viene con Node.js'
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
  Write-Warning 'ffmpeg no está en el PATH: subir audios mp3/m4a puede fallar. winget install Gyan.FFmpeg'
}
if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) {
  $gpu = (nvidia-smi --query-gpu=name,compute_cap,memory.total --format=csv,noheader) -join '; '
  Write-Host "GPU NVIDIA detectada: $gpu"
} else {
  Write-Host 'Sin GPU NVIDIA: el motor usará la CPU (más lento).'
}

if (-not $SkipEngine) {
  Step "Motor VoiceStudio @ $($EngineCommit.Substring(0,10))"
  if (-not (Test-Path (Join-Path $EngineDir '.git'))) {
    New-Item -ItemType Directory -Force (Split-Path $EngineDir) | Out-Null
    git init -q $EngineDir
    git -C $EngineDir remote add origin $EngineRepo
  }
  $current = Try-Native { git -C $EngineDir rev-parse -q --verify HEAD }
  if ($current -ne $EngineCommit) {
    git -C $EngineDir fetch -q --depth 1 origin $EngineCommit
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo descargar el motor VoiceStudio.' }
    git -C $EngineDir -c advice.detachedHead=false checkout -q FETCH_HEAD
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo preparar el commit del motor.' }
  }

  Step 'Entorno Python del motor (puede tardar 10-20 min la primera vez)'
  # Algunos equipos Windows fallan con el enlace de versión menor de uv
  # ("Missing expected target directory for Python minor version link").
  # Apuntar UV_PYTHON al ejecutable exacto lo evita.
  $py = Try-Native { uv python find 3.11 }
  if (-not $py) { $null = Try-Native { uv python install 3.11 }; $py = Try-Native { uv python find 3.11 } }
  if (-not $py) {
    $py = Get-ChildItem "$env:APPDATA\uv\python" -Directory -Filter 'cpython-3.11.*' -ErrorAction SilentlyContinue |
      Sort-Object Name -Descending | ForEach-Object { Join-Path $_.FullName 'python.exe' } |
      Where-Object { Test-Path $_ } | Select-Object -First 1
  }
  if (-not $py) { throw 'No se pudo preparar Python 3.11 con uv.' }
  $env:UV_PYTHON = $py
  $env:UV_PYTHON_DOWNLOADS = 'never'
  if ($Cpu) { $env:OMNIVOICE_TORCH_VARIANT = 'cpu' }
  Push-Location $EngineDir
  try {
    node scripts/setup-api.mjs
    if ($LASTEXITCODE -ne 0) { throw "La instalación del motor falló (código $LASTEXITCODE)." }

    # La instalación desde código fuente deja PyTorch cu128, sin kernels para
    # GPUs anteriores a Volta (GTX 9xx/10xx, sm_5x/sm_6x). Para esas tarjetas
    # se sustituye por la build cu126 de la misma versión.
    if (-not $Cpu -and (Get-Command nvidia-smi -ErrorAction SilentlyContinue)) {
      $caps = nvidia-smi --query-gpu=compute_cap --format=csv,noheader | ForEach-Object { [double]$_.Trim() }
      if ($caps -and ($caps | Measure-Object -Maximum).Maximum -lt 7.0) {
        Step 'GPU pre-Volta detectada: instalando PyTorch cu126'
        $tv = (uv run --no-sync python -c "import torch,torchaudio,torchvision as v;print(torch.__version__.split('+')[0],torchaudio.__version__.split('+')[0],v.__version__.split('+')[0])").Split(' ')
        uv pip install --python .venv\Scripts\python.exe --index-url https://download.pytorch.org/whl/cu126 `
          "torch==$($tv[0])+cu126" "torchaudio==$($tv[1])+cu126" "torchvision==$($tv[2])+cu126"
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo instalar PyTorch cu126.' }
      }
    }
    uv run --no-sync python -c "import torch;ok=torch.cuda.is_available() and ('sm_%d%d' % torch.cuda.get_device_capability(0)) in torch.cuda.get_arch_list();print('PyTorch', torch.__version__, '| GPU utilizable:', ok)"
  } finally { Pop-Location }
}

Step 'Servidor VozPropia'
Push-Location (Join-Path $Root 'server')
try { uv sync; if ($LASTEXITCODE -ne 0) { throw 'uv sync falló' } } finally { Pop-Location }

Step 'Interfaz web'
Push-Location (Join-Path $Root 'web')
try {
  npm ci; if ($LASTEXITCODE -ne 0) { throw 'npm ci falló' }
  npm run build; if ($LASTEXITCODE -ne 0) { throw 'npm run build falló' }
} finally { Pop-Location }

Write-Host "`nListo. Arranca con: .\start.ps1" -ForegroundColor Green
