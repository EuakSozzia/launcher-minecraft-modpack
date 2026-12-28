# Uso do dono do servidor: cria a rede no Radmin, guarda nome, senha e endereco no pack e gera o instalador dos amigos.
$ErrorActionPreference = 'Stop'; $raiz = Split-Path $PSScriptRoot; $utf8 = New-Object Text.UTF8Encoding $false; try { [Console]::OutputEncoding = $utf8 } catch {}
$arq = Join-Path $raiz 'pack\rede.json'; $padrao = ([IO.File]::ReadAllText((Join-Path $raiz 'pack\launcher.json')) | ConvertFrom-Json).nome
$exe = ([IO.File]::ReadAllText((Join-Path $raiz 'package.json')) | ConvertFrom-Json).build.nsis.artifactName
Write-Host "`n  $($padrao.ToUpper()) - rede do grupo`n" -ForegroundColor Yellow
$nova = $true
if (Test-Path $arq) {
  $r = [IO.File]::ReadAllText($arq) | ConvertFrom-Json; Write-Host "  A rede '$($r.nome)' ja esta pronta."
  Write-Host '  N = criar outra rede (para mudar nome ou senha)    Enter = so gerar o instalador'
  $nova = (Read-Host '  O que voce quer') -match '^n'
}
while ($nova) {
  $nome = Read-Host "  Nome da rede (Enter = $padrao)"; if (-not $nome.Trim()) { $nome = $padrao }; $nome = $nome.Trim()
  $senha = Read-Host '  Senha da rede (6 letras ou mais; nao use uma senha sua de outro lugar)'
  if ($senha.Length -lt 6) { Write-Host '  Senha curta demais.' -ForegroundColor Red; continue }
  Write-Host '  Criando no Radmin VPN, nao mexa no mouse...'
  $env:REINO_ACAO = 'criar'; $env:REINO_REDE = $nome; $env:REINO_SENHA = $senha
  # codificado: passado como texto, o Windows tira as aspas do script e ele quebra
  $cod = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes([IO.File]::ReadAllText((Join-Path $raiz 'src\radmin.ps1'))))
  $fim = & powershell.exe -NoProfile -NonInteractive -OutputFormat Text -EncodedCommand $cod | Where-Object { $_ -match '^(ok|erro):' } | Select-Object -Last 1
  if (-not $fim) { $fim = 'erro:o script do Radmin parou sem responder' }
  $env:REINO_SENHA = ''
  if ($fim -match '^ok:(26\.[\d.]+)') {
    [IO.File]::WriteAllText($arq, ([ordered]@{ nome = $nome; senha = $senha; servidor = $Matches[1] } | ConvertTo-Json), $utf8)
    Write-Host "  Rede criada. Endereco do servidor: $($Matches[1])" -ForegroundColor Green; $nova = $false
  } else {
    $porque = switch -Regex ($fim) { '^erro:sem-radmin' { 'o Radmin VPN nao esta instalado.' } '^erro:janela' { 'a janela do Radmin VPN nao abriu.' } '^erro:offline' { 'o Radmin VPN esta sem conexao.' } default { $fim -replace '^erro:(recusado |falha )?','' } }
    Write-Host "  Nao deu: $porque" -ForegroundColor Red
  }
}
Write-Host '  Gerando o instalador, leva cerca de um minuto...'
Push-Location $raiz; & npm.cmd run instalador | Out-Null; $ok = $LASTEXITCODE -eq 0; Pop-Location
if ($ok) { Write-Host '  Pronto! Mande este arquivo para os amigos.' -ForegroundColor Green; Start-Process explorer.exe "/select,`"$raiz\saida\$exe`"" } else { Write-Host '  O instalador nao foi gerado. Feche o launcher e tente de novo.' -ForegroundColor Red }
Read-Host '  Enter para fechar' | Out-Null
