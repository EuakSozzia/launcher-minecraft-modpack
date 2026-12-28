!macro customInstall
  IfFileExists "$INSTDIR\resources\extras\Radmin_VPN.exe" 0 radminPronto
  IfFileExists "$PROGRAMFILES32\Radmin VPN\RvRvpnGui.exe" radminPronto
    DetailPrint "Instalando o Radmin VPN"
    ; silencioso: o Windows so pede a permissao. O launcher entra na rede quando abrir.
    ExecShellWait "open" "$INSTDIR\resources\extras\Radmin_VPN.exe" "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART"
  radminPronto:
!macroend
