# API de teste local para a página Original. A chave temporária vai para a área de transferência.
$ErrorActionPreference = 'Stop'
$anterior = @{}
foreach ($nome in 'EBCS_HOST','EBCS_PROXY','EBCS_ORIGINS','EBCS_ADMINS') {
    $anterior[$nome] = [Environment]::GetEnvironmentVariable($nome)
}
try {
    $env:EBCS_HOST = '127.0.0.1'
    $env:EBCS_PROXY = '0'
    $env:EBCS_ORIGINS = 'https://faegod.github.io'
    $chave = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64url'))"
    if (!$chave) { throw 'Instale o Node.js 26 para iniciar a API.' }
    $env:EBCS_ADMINS = @{glacon=$chave} | ConvertTo-Json -Compress
    Set-Clipboard -Value $chave
    $porta = if ($env:PORT) { $env:PORT } else { '8765' }
    Write-Host "No Original, use a API http://127.0.0.1:$porta"
    Write-Host 'Chave temporária copiada. Cole no Live Control e limpe a área de transferência.'
    Write-Host 'Mantenha esta janela aberta. Ctrl+C encerra a API.'
    node (Join-Path $PSScriptRoot '../live/server.cjs')
} finally {
    foreach ($nome in $anterior.Keys) {
        [Environment]::SetEnvironmentVariable($nome, $anterior[$nome])
    }
}
