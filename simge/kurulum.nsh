; Program içinden güncellerken görünen kurulum penceresinin yazısı.
!include "getProcessInfo.nsh"
Var pid

!macro customCheckAppRunning
  ${ifNot} ${Silent}
  ${andIf} ${isUpdated}
    FindWindow $0 "#32770" "" $hwndparent
    FindWindow $0 "#32770" "" $hwndparent $0
    GetDlgItem $0 $0 1000
    ; Yazı alanı tek satırlık; iki satır sığacak kadar büyütülür (yeri değişmez).
    System::Call "user32::SetWindowPos(p r0, p 0, i 0, i 0, i 295, i 40, i 0x16)"
    SendMessage $0 ${WM_SETTEXT} 0 "STR:MESEMSUITE güncelleniyor.$\r$\nProgram kendiliğinden yeniden açılacak."
  ${endIf}
  !insertmacro IS_POWERSHELL_AVAILABLE
  !insertmacro _CHECK_APP_RUNNING
!macroend
