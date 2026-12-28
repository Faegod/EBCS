@echo off
setlocal EnableExtensions DisableDelayedExpansion
title EBCS - preparar novo pendrive da Glacon
echo Criando uma nova pasta e um ZIP na area de trabalho, com os dados salvos no painel.
echo Os pacotes anteriores ficam intactos.
node "%~dp0gerar-glacon.cjs"
if errorlevel 1 (
  echo Nao use a copia incompleta. Confira a mensagem acima.
) else (
  echo Copie o novo ZIP ou a nova pasta inteira para o pendrive.
)
pause
