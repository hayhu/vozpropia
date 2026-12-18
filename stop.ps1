<#
.SYNOPSIS
  Para los procesos que arrancó start.ps1 (motor y app).
#>
$RunDir = Join-Path $PSScriptRoot 'data\run'
foreach ($name in 'app', 'engine') {
  $pidFile = Join-Path $RunDir "$name.pid"
  if (-not (Test-Path $pidFile)) { continue }
  $procId = [int](Get-Content $pidFile -Raw).Trim()
  $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
  # Solo se mata si el PID sigue siendo nuestro lanzador (uv); un PID
  # reutilizado por otro programa se deja en paz.
  if ($proc -and $proc.ProcessName -in @('uv', 'python', 'uvicorn')) {
    # /T mata también los hijos (uv -> python/uvicorn).
    taskkill /PID $procId /T /F 2>$null | Out-Null
    Write-Host "Parado: $name (PID $procId)"
  } else {
    Write-Host "$name no estaba en marcha."
  }
  Remove-Item $pidFile -Force
}
