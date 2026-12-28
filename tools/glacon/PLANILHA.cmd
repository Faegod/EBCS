@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
set "NODE_OPTIONS="
set "NODE_PATH="
set "NODE=%LOCALAPPDATA%\EBCS-Glacon\app\bin\node.exe"
if exist "%NODE%" (
  "%NODE%" "%~dp0agenda-rodada.cjs" --planilha
) else (
  echo Abra na conta Windows que executa o EBCS Glacon.
)
pause
