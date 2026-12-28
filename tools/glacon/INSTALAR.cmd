@echo off
setlocal EnableExtensions DisableDelayedExpansion
title Instalar EBCS Glacon
set "NODE_OPTIONS="
set "NODE_PATH="
if not exist "%~dp0app\bin\node.exe" (
  echo Pacote incompleto. Extraia a pasta inteira antes de instalar.
  pause
  exit /b 1
)
"%~dp0app\bin\node.exe" "%~dp0instalar.cjs"
set "resultado=%errorlevel%"
echo.
pause
exit /b %resultado%
