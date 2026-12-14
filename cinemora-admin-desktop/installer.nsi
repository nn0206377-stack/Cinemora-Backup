; CINEMORA Admin — Windows installer (per-user, no admin rights needed)
Unicode True
!include "MUI2.nsh"

Name "CINEMORA Admin"
OutFile "dist\CINEMORA-Admin-Setup-1.6.0.exe"
InstallDir "$LOCALAPPDATA\Programs\CINEMORA Admin"
InstallDirRegKey HKCU "Software\CINEMORA Admin" "InstallDir"
RequestExecutionLevel user
SetCompressor lzma
BrandingText "NexLink"

!define MUI_ICON "assets\icon.ico"
!define MUI_UNICON "assets\icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\CINEMORA Admin.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open CINEMORA Admin"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

VIProductVersion "1.6.0.0"
VIAddVersionKey "ProductName" "CINEMORA Admin"
VIAddVersionKey "CompanyName" "NexLink"
VIAddVersionKey "FileDescription" "CINEMORA Admin Setup"
VIAddVersionKey "FileVersion" "1.6.0.0"

Section "Install"
  SetOutPath "$INSTDIR"
  File /r "dist\win-unpacked\*.*"
  File "/oname=app.ico" "assets\icon.ico"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\CINEMORA Admin.lnk" "$INSTDIR\CINEMORA Admin.exe" "" "$INSTDIR\app.ico"
  CreateDirectory "$SMPROGRAMS\CINEMORA Admin"
  CreateShortcut "$SMPROGRAMS\CINEMORA Admin\CINEMORA Admin.lnk" "$INSTDIR\CINEMORA Admin.exe" "" "$INSTDIR\app.ico"
  CreateShortcut "$SMPROGRAMS\CINEMORA Admin\Uninstall.lnk" "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\CINEMORA Admin" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CINEMORA Admin" "DisplayName" "CINEMORA Admin"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CINEMORA Admin" "UninstallString" "$\"$INSTDIR\Uninstall.exe$\""
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CINEMORA Admin" "DisplayIcon" "$INSTDIR\app.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CINEMORA Admin" "Publisher" "NexLink"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CINEMORA Admin" "DisplayVersion" "1.6.0"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CINEMORA Admin" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CINEMORA Admin" "NoRepair" 1
SectionEnd

Section "Uninstall"
  RMDir /r "$INSTDIR"
  Delete "$DESKTOP\CINEMORA Admin.lnk"
  RMDir /r "$SMPROGRAMS\CINEMORA Admin"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CINEMORA Admin"
  DeleteRegKey HKCU "Software\CINEMORA Admin"
SectionEnd
