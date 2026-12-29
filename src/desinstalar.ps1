# Termina a desinstalacao depois que o launcher fecha: tira o programa, os atalhos e as pastas que estavam em uso.
$ErrorActionPreference = 'SilentlyContinue'
Wait-Process -Id ([int]$env:REINO_PID) -Timeout 86400
Start-Sleep -Milliseconds 800
if ($env:REINO_DESINST -and (Test-Path -LiteralPath $env:REINO_DESINST)) {
  Start-Process -FilePath $env:REINO_DESINST -ArgumentList '/currentuser', '/S' -WorkingDirectory $env:TEMP
  for ($i = 0; $i -lt 120 -and (Test-Path -LiteralPath $env:REINO_DESINST); $i++) { Start-Sleep -Milliseconds 500 }
}
foreach ($p in ($env:REINO_APAGAR -split '\|' | Where-Object { $_ })) {
  for ($i = 0; $i -lt 40 -and (Test-Path -LiteralPath $p); $i++) { Remove-Item -LiteralPath $p -Recurse -Force; if (Test-Path -LiteralPath $p) { Start-Sleep -Milliseconds 500 } }
}
