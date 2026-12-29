!macro customInstall
  IfFileExists "$INSTDIR\resources\extras\Radmin_VPN.exe" 0 radminPronto
  IfFileExists "$PROGRAMFILES32\Radmin VPN\RvRvpnGui.exe" radminPronto
    DetailPrint "Instalando o Radmin VPN"
    ; silencioso: o Windows so pede a permissao. O launcher entra na rede quando abrir.
    ExecShellWait "open" "$INSTDIR\resources\extras\Radmin_VPN.exe" "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART"
    ; marca que fomos nos que instalamos, para oferecer a remocao depois
    FileOpen $0 "$INSTDIR\resources\radmin-nosso.txt" w
    FileClose $0
  radminPronto:
!macroend

; Desinstalar pelo Windows abre a tela do launcher, que mostra a lista e apaga tudo.
; Com /S (troca de versao, ou o proprio launcher terminando) segue o caminho normal.
!macro customUnInit
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/S" $R1
  ${If} ${Errors}
    IfFileExists "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 semLauncher
      Exec '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --desinstalar'
      Quit
    semLauncher:
  ${EndIf}
!macroend
