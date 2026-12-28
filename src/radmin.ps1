# Preenche a janela do Radmin VPN: entra na rede (ou cria). Dados vem por variaveis de ambiente, nunca pela linha de comando.
$ErrorActionPreference = 'Stop'; try { [Console]::OutputEncoding = New-Object Text.UTF8Encoding $false } catch {}
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$A = [Windows.Automation.AutomationElement]; $T = [Windows.Automation.TreeScope]
$exe = Join-Path ${env:ProgramFiles(x86)} 'Radmin VPN\RvRvpnGui.exe'
$criar = $env:REINO_ACAO -eq 'criar'
$acao = if ($criar) { 'actionCreate_New' } else { 'actionJoin_Existant' }; $classe = if ($criar) { 'CDlgCreateNetwork' } else { 'CDlgJoinNetwork' }; $botao = if ($criar) { '.createPushButton' } else { '.joinPushButton' }
function Dizer($t) { [Console]::Out.WriteLine($t); [Console]::Out.Flush() }
function Achar($pai, $prop, $v) { $pai.FindFirst($T::Descendants, (New-Object Windows.Automation.PropertyCondition($prop, $v))) }
function Janelas { foreach ($p in @(Get-Process RvRvpnGui -ErrorAction SilentlyContinue)) { $A::RootElement.FindAll($T::Children, (New-Object Windows.Automation.PropertyCondition($A::ProcessIdProperty, $p.Id))) } }
function Janela($c) { foreach ($j in @(Janelas)) { if ($j.Current.ClassName -eq $c) { return $j }; $r = Achar $j $A::ClassNameProperty $c; if ($r) { return $r } } }
function Padrao($e, $n) { $e.GetCurrentPattern(($e.GetSupportedPatterns() | Where-Object { $_.ProgrammaticName -like "$n*" } | Select-Object -First 1)) }
function PorFim($pai, $fim) { foreach ($e in $pai.FindAll($T::Descendants, [Windows.Automation.Condition]::TrueCondition)) { if ($e.Current.AutomationId.EndsWith($fim)) { return $e } } }
function Esperar($seg, $f) { $ate = (Get-Date).AddSeconds($seg); do { try { $r = & $f } catch { $r = $null }; if ($r) { return $r }; Start-Sleep -Milliseconds 300 } while ((Get-Date) -lt $ate) }
function Textos($j) { (@($j.FindAll($T::Descendants, (New-Object Windows.Automation.PropertyCondition($A::ControlTypeProperty, [Windows.Automation.ControlType]::Text)))) | ForEach-Object { $_.Current.Name } | Where-Object { $_ }) -join ' ' }
try {
  if (-not (Test-Path $exe)) { Dizer 'erro:sem-radmin'; exit }
  Start-Process $exe -ArgumentList '/show'
  $w = Esperar 40 { Janela 'CMainWnd' }
  if (-not $w) { Dizer 'erro:janela'; exit }
  # ligado e com endereco 26.x
  $forca = Esperar 10 { PorFim (Janela 'CMainWnd') '.BPower' }
  if ($forca -and (Padrao $forca 'Toggle').Current.ToggleState -eq 'Off') { (Padrao $forca 'Invoke').Invoke() }
  $ip = Esperar 40 { $x = (PorFim (Janela 'CMainWnd') '.LIP').Current.Name; if ($x -match '^26\.') { $x } }
  if (-not $ip) { Dizer 'erro:offline'; exit }
  $d = Janela $classe
  for ($i = 0; -not $d -and $i -lt 4; $i++) {
    $barra = Janela 'QMenuBar'; $itens = @($barra.FindAll($T::Children, [Windows.Automation.Condition]::TrueCondition))
    try { (Padrao $itens[1] 'ExpandCollapse').Expand() } catch {}
    $it = Esperar 4 { PorFim $itens[1] ".$acao" }
    if ($it) { (Padrao $it 'Invoke').Invoke(); $d = Esperar 5 { Janela $classe } }
  }
  if (-not $d) { Dizer 'erro:janela'; exit }
  $campos = @(@('.LENetName', $env:REINO_REDE), @('.LEPassword', $env:REINO_SENHA)); if ($criar) { $campos += , @('.LEPasswordConfirm', $env:REINO_SENHA) }
  foreach ($c in $campos) { (Padrao (PorFim $d $c[0]) 'Value').SetValue($c[1]) }
  $b = Esperar 4 { $x = PorFim $d $botao; if ($x.Current.IsEnabled) { $x } }
  if (-not $b) { $t = Textos $d; try { (Padrao $d 'Window').Close() } catch {}; Dizer "erro:recusado $t"; exit }
  (Padrao $b 'Invoke').Invoke()
  Start-Sleep -Milliseconds 400; $motivo = $null; $visto = $null
  $fim = Esperar 35 {
    if (-not (Janela $classe)) { return 'ok' }
    $balao = Janela 'QTipLabel'   # o Radmin responde com um balao vermelho
    if ($balao -and $balao.Current.Name) { if (-not $script:visto) { $script:visto = Get-Date } elseif (((Get-Date) - $script:visto).TotalSeconds -gt 1) { $script:motivo = $balao.Current.Name; return 'erro' } }
    $outra = @(Janelas) | Where-Object { $_.Current.ClassName -notin 'CMainWnd', 'CToastContainer', 'CToast', 'QTipLabel', 'QMenu', $classe } | Select-Object -First 1
    if ($outra) { $script:motivo = Textos $outra; try { (Padrao $outra 'Window').Close() } catch {}; return 'erro' }
  }
  if ($fim -eq 'ok') { Dizer "ok:$ip" } else {
    if (-not $motivo) { $motivo = 'O Radmin VPN não respondeu.' }
    $d = Janela $classe; if ($d) { try { (Padrao $d 'Window').Close() } catch {} }
    Dizer "erro:recusado $motivo"
  }
} catch { Dizer "erro:falha $($_.Exception.Message)" }
