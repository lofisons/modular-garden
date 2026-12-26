Unicode true
!include "MUI2.nsh"
!define NAME "Modular Garden"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\ModularGarden"
Name "${NAME}"
OutFile "${OUT}"
; One person, no administrator.
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\${NAME}"
InstallDirRegKey HKCU "${KEY}" "InstallLocation"
SetCompressor /SOLID lzma
!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${NAME}.exe"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
; The first one is for whoever has the system in another language.
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Spanish"
LangString CLOSE ${LANG_ENGLISH} "Close ${NAME} and try again."
LangString CLOSE ${LANG_SPANISH} "Cierra ${NAME} y vuelve a intentarlo."
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=${LANG_ENGLISH} "ProductName" "${NAME}"
VIAddVersionKey /LANG=${LANG_ENGLISH} "FileDescription" "${NAME} installer"
VIAddVersionKey /LANG=${LANG_ENGLISH} "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=${LANG_ENGLISH} "LegalCopyright" "lofisons"
VIAddVersionKey /LANG=${LANG_SPANISH} "ProductName" "${NAME}"
VIAddVersionKey /LANG=${LANG_SPANISH} "FileDescription" "Instalador de ${NAME}"
VIAddVersionKey /LANG=${LANG_SPANISH} "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=${LANG_SPANISH} "LegalCopyright" "lofisons"

; A file in use cannot be replaced. Ask before touching anything.
!macro CLOSED
  IfFileExists "$INSTDIR\${NAME}.exe" 0 +6
  ClearErrors
  FileOpen $0 "$INSTDIR\${NAME}.exe" a
  FileClose $0
  IfErrors 0 +2
  Abort "$(CLOSE)"
!macroend

Section
  !insertmacro CLOSED
  SetOutPath "$INSTDIR"
  ; The first edition ran on Electron. Its own uninstaller knows its files.
  IfFileExists "$INSTDIR\resources\app\main.js" 0 +2
  ExecWait '"$INSTDIR\Desinstalar.exe" /S _?=$INSTDIR'
  File /r "${APP}/*"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  CreateShortcut "$SMPROGRAMS\${NAME}.lnk" "$INSTDIR\${NAME}.exe"
  CreateShortcut "$DESKTOP\${NAME}.lnk" "$INSTDIR\${NAME}.exe"
  WriteRegStr HKCU "${KEY}" "DisplayName" "${NAME}"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "Publisher" "lofisons"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\${NAME}.exe"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
SectionEnd

; The gardens live in %APPDATA% and stay there.
Section "Uninstall"
  !insertmacro CLOSED
  !include "${REMOVE}"
  Delete "$INSTDIR\Desinstalar.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\${NAME}.lnk"
  Delete "$DESKTOP\${NAME}.lnk"
  DeleteRegKey HKCU "${KEY}"
SectionEnd
