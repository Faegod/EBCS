@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title EBCS Glacon - Supabase
set "NODE_OPTIONS="
set "NODE_PATH="
set "EBCS_NODE=%LOCALAPPDATA%\EBCS-Glacon\app\bin\node.exe"
set "EBCS_SCRIPT=%~dp0placar-supabase.cjs"
if not exist "%EBCS_NODE%" (
  echo Abra na conta Windows que executa o EBCS Glacon.
  goto fim
)
if not exist "%EBCS_SCRIPT%" goto extrair
if not exist "%~dp0publicar.cjs" goto extrair
echo EBCS Glacon - Transmissao no Supabase
echo Deixe o painel e o publicador do GitHub abertos.
echo Abra apenas uma janela SUPABASE. Ctrl+C aqui para somente esta transmissao.
echo Cole o codigo ebcs_ com o botao direito. Confira os asteriscos e aperte Enter.
:codigo
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -Command "$ErrorActionPreference='Stop'; $s=Read-Host 'Codigo de publicacao da EBCS' -AsSecureString; if (!$s.Length) { Write-Host 'Campo vazio. Cole o codigo novamente.'; exit 2 }; [Net.NetworkCredential]::new('', $s).Password | & $env:EBCS_NODE $env:EBCS_SCRIPT; exit $LASTEXITCODE"
if "%ERRORLEVEL%"=="2" goto codigo
goto fim
:extrair
echo Extraia o ZIP inteiro antes de abrir SUPABASE.cmd.
:fim
pause
