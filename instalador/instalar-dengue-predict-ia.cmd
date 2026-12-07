@echo off
rem Instalador de DENGUE PREDICT IA para Windows: crea el acceso directo con su icono en el Escritorio y en el
rem menu Inicio. La app se abre en su propia ventana (Chrome o Edge en modo aplicacion). No instala nada mas.
setlocal
set "APP=https://rezavalas.github.io/dengue-predict-app/"
set "DIR=%LOCALAPPDATA%\DenguePredictIA"
echo.
echo   Instalando DENGUE PREDICT IA ...
if not exist "%DIR%" mkdir "%DIR%"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference='Stop';" ^
  "$app=$env:APP; $dir=$env:DIR; $ico=Join-Path $dir 'dengue-predict-ia.ico';" ^
  "[Net.ServicePointManager]::SecurityProtocol='Tls12'; Invoke-WebRequest ($app+'iconos/icono.ico') -OutFile $ico -UseBasicParsing;" ^
  "$nav=$null; foreach($n in 'chrome.exe','msedge.exe'){ foreach($r in 'HKCU:','HKLM:'){ $k=$r+'\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\'+$n; if(-not $nav -and (Test-Path $k)){ $nav=(Get-Item $k).GetValue('') } } };" ^
  "if(-not $nav){ foreach($p in ${env:ProgramFiles},${env:ProgramFiles(x86)},$env:LOCALAPPDATA){ foreach($s in 'Google\Chrome\Application\chrome.exe','Microsoft\Edge\Application\msedge.exe'){ $f=Join-Path $p $s; if(-not $nav -and (Test-Path $f)){ $nav=$f } } } };" ^
  "if(-not $nav){ throw 'No encontre Chrome ni Edge en esta PC.' };" ^
  "$sh=New-Object -ComObject WScript.Shell;" ^
  "foreach($d in [Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Programs')){ $l=$sh.CreateShortcut((Join-Path $d 'DENGUE PREDICT IA.lnk')); $l.TargetPath=$nav; $l.Arguments='--app='+$app; $l.IconLocation=$ico+',0'; $l.WorkingDirectory=$dir; $l.Description='DENGUE PREDICT IA - costa norte del Peru (experimental)'; $l.Save() };" ^
  "Write-Host ('   Listo: icono creado en el Escritorio y en el menu Inicio (' + (Split-Path $nav -Leaf) + ').');" ^
  "if(-not $env:DPI_SIN_ABRIR){ Start-Process $nav ('--app='+$app) }"
if errorlevel 1 (
  echo   No se pudo completar la instalacion. Envie una captura de esta ventana.
  pause
  exit /b 1
)
echo.
if not defined DPI_SIN_ABRIR timeout /t 5 >nul
