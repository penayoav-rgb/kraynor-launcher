#ifndef MyAppVersion
  #define MyAppVersion "2.4.0"
#endif

#define MyAppName "KRAYNOR"
#define MyAppExeName "KRAYNOR.exe"

[Setup]
AppId={{B1E4F7B1-56C3-4D14-9E58-9F4894412E6A}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher=Yoav
DefaultDirName={localappdata}\Programs\KRAYNOR
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=dist
OutputBaseFilename=KRAYNOR-Setup-windows-x64
SetupIconFile=web\assets\kraynor.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
ArchitecturesAllowed=x64
ArchitecturesInstallIn64BitMode=x64
WizardStyle=modern
CloseApplications=yes
RestartApplications=no
Uninstallable=yes

[Languages]
Name: "spanish"; MessagesFile: "compiler:Languages\Spanish.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Crear un acceso directo en el escritorio"; GroupDescription: "Accesos directos:"

[Files]
Source: "dist\KRAYNOR.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{autoprograms}\{#MyAppName}\Desinstalar KRAYNOR"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Parameters: "--installed"; Description: "Iniciar KRAYNOR"; Flags: nowait postinstall skipifsilent

[Code]
procedure CurStepChanged(CurStep: TSetupStep);
var
  SetupExecutable: String;
  CommandLine: String;
  ResultCode: Integer;
begin
  if CurStep = ssPostInstall then
  begin
    SetupExecutable := ExpandConstant('{srcexe}');
    if SetupExecutable <> '' then
    begin
      CommandLine := '/D /C timeout /T 3 /NOBREAK >NUL & del /F /Q "' + SetupExecutable + '"';
      if not Exec(ExpandConstant('{cmd}'), CommandLine, '', SW_HIDE, ewNoWait, ResultCode) then
        Log('Could not start the installer cleanup command: ' + SysErrorMessage(ResultCode))
      else
        Log('Started the installer cleanup command.');
    end;
  end;
end;
