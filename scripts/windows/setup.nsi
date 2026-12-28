Unicode true
RequestExecutionLevel user
!include "MUI2.nsh"
!include "FileFunc.nsh"
Name "看剧吧"
OutFile "..\..\release\aiboTV-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\Kanjuba"
InstallDirRegKey HKCU "Software\Kanjuba" "Path"
!define MUI_ICON "..\..\frontend\public\favicon.ico"
!define MUI_UNICON "..\..\frontend\public\favicon.ico"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "看剧吧"
VIAddVersionKey "FileDescription" "aiboTV Setup ${VERSION}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "aiboTV"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Kanjuba.exe"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"
!define UnKey "Software\Microsoft\Windows\CurrentVersion\Uninstall\Kanjuba"
Var update
Function .onInit
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/UPDATE" $1
  IfErrors done
  StrCpy $update 1
  Sleep 1800
done:
FunctionEnd
Section
  SetOutPath "$INSTDIR"
  StrCpy $1 60
retry:
  System::Call 'kernel32::OpenMutexW(i 1048576,i 0,w "KanjubaDesktop")p.r0'
  IntCmp $0 0 ready
  System::Call 'kernel32::CloseHandle(p r0)'
  Sleep 200
  IntOp $1 $1 - 1
  IntCmp $1 0 busy busy retry
busy:
  MessageBox MB_OK "请关闭看剧吧后再安装。" /SD IDOK
  Abort
ready:
  File "..\..\work\windows\Kanjuba.exe"
  File "..\..\work\windows\Service.exe"
  File "..\..\work\windows\Microsoft.Web.WebView2.Core.dll"
  File "..\..\work\windows\Microsoft.Web.WebView2.WinForms.dll"
  File "..\..\work\windows\WebView2Loader.dll"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Kanjuba" "Path" "$INSTDIR"
  WriteRegStr HKCU "${UnKey}" "DisplayName" "看剧吧"
  WriteRegStr HKCU "${UnKey}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UnKey}" "DisplayIcon" "$INSTDIR\Kanjuba.exe"
  WriteRegStr HKCU "${UnKey}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  CreateShortCut "$SMPROGRAMS\看剧吧.lnk" "$INSTDIR\Kanjuba.exe"
  StrCmp $update 1 launch
  CreateShortCut "$DESKTOP\看剧吧.lnk" "$INSTDIR\Kanjuba.exe"
  Goto done
launch:
  Exec '"$INSTDIR\Kanjuba.exe"'
done:
SectionEnd
Section "Uninstall"
  System::Call 'kernel32::OpenMutexW(i 1048576,i 0,w "KanjubaDesktop")p.r0'
  IntCmp $0 0 ready
  MessageBox MB_OK "请先关闭看剧吧。" /SD IDOK
  Abort
ready:
  Delete "$INSTDIR\Kanjuba.exe"
  Delete "$INSTDIR\Service.exe"
  Delete "$INSTDIR\Microsoft.Web.WebView2.Core.dll"
  Delete "$INSTDIR\Microsoft.Web.WebView2.WinForms.dll"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\aiboTV-Setup-x64.exe"
  Delete "$INSTDIR\Uninstall.exe"
  Delete "$SMPROGRAMS\看剧吧.lnk"
  Delete "$DESKTOP\看剧吧.lnk"
  DeleteRegKey HKCU "${UnKey}"
  DeleteRegKey HKCU "Software\Kanjuba"
  RMDir "$INSTDIR"
SectionEnd
