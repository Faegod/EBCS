@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title EBCS Glacon - Publicacao no GitHub
set "NODE_OPTIONS="
set "NODE_PATH="
set "EBCS_NODE=%LOCALAPPDATA%\EBCS-Glacon\app\bin\node.exe"
set "EBCS_SCRIPT=%~dp0publicar.cjs"
if not exist "%EBCS_NODE%" (
  echo Abra na conta Windows que executa o EBCS Glacon.
  goto fim
)
if not exist "%EBCS_SCRIPT%" (
  echo Extraia o ZIP inteiro antes de abrir PUBLICAR.cmd.
  goto fim
)
echo EBCS Glacon - Publicar resultados e placares ao vivo em Faegod/EBCS
echo Deixe o painel local aberto. Use apenas uma janela de publicacao.
echo Cole o token com o botao direito. Confira os asteriscos e pressione Enter.
echo Use Ctrl+C para cancelar.
:token
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -Command "$ErrorActionPreference='Stop'; $s=Read-Host 'Token temporario do GitHub' -AsSecureString; if (!$s.Length) { Write-Host 'Campo vazio. Cole o token novamente.'; exit 2 }; [Net.NetworkCredential]::new('', $s).Password | & $env:EBCS_NODE $env:EBCS_SCRIPT; exit $LASTEXITCODE"
if "%ERRORLEVEL%"=="2" goto token
:fim
pause
