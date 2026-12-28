@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
set "NODE_OPTIONS="
set "NODE_PATH="
set "NODE=%LOCALAPPDATA%\EBCS-Glacon\app\bin\node.exe"
if exist "%NODE%" (
  "%NODE%" "%~dp0diagnostico.cjs"
) else (
  echo Abra no computador e na conta Windows usados para o painel EBCS Glacon.
)
pause
