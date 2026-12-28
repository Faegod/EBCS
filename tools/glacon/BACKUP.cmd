@echo off
setlocal EnableExtensions DisableDelayedExpansion
title Backup EBCS
set "NODE_OPTIONS="
set "NODE_PATH="
"%~dp0bin\node.exe" "%~dp0backup.cjs"
pause
