; Manga Hub Windows Installer Script (Inno Setup 6)
; Installs per-user to %LOCALAPPDATA%\Programs\MangaHub (no admin prompt required)
; User library & cache remain safely in %APPDATA%\MangaHub across all upgrades.

#ifndef AppVersion
  #define AppVersion "1.2.1"
#endif

[Setup]
AppId={{8E7C4B3D-9F2A-4D1B-B6C5-7A2E1F8C3D4E}
AppName=Manga Hub
AppVersion={#AppVersion}
AppVerName=Manga Hub {#AppVersion}
AppPublisher=Manga Hub
AppPublisherURL=https://github.com/Lemincr/manga-hub
AppSupportURL=https://github.com/Lemincr/manga-hub/issues
AppUpdatesURL=https://github.com/Lemincr/manga-hub/releases
DefaultDirName={localappdata}\Programs\MangaHub
DefaultGroupName=Manga Hub
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\MangaHub.exe
UninstallDisplayName=Manga Hub
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
OutputDir=..\release
OutputBaseFilename=MangaHub-Setup-v{#AppVersion}
CloseApplications=force
CloseApplicationsFilter=MangaHub.exe
RestartApplications=no
AppMutex=MangaHubDesktopMutex

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "french"; MessagesFile: "compiler:Languages\French.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "..\release\MangaHub\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\Manga Hub"; Filename: "{app}\MangaHub.exe"; WorkingDir: "{app}"
Name: "{autodesktop}\Manga Hub"; Filename: "{app}\MangaHub.exe"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\MangaHub.exe"; Description: "{cm:LaunchProgram,Manga Hub}"; Flags: nowait postinstall skipifsilent
Filename: "{app}\MangaHub.exe"; Flags: nowait skipifnotsilent
