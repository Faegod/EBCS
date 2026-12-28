@echo off
setlocal EnableExtensions DisableDelayedExpansion
title EBCS Glacon - mantenha esta janela aberta
set "NODE_OPTIONS="
set "NODE_PATH="
"%~dp0bin\node.exe" "%~dp0iniciar.cjs" %*
if errorlevel 1 pause
