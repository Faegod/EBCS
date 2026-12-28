'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {spawnSync} = require('node:child_process')
const {createHash} = require('node:crypto')

const banco = 'ebcs.sqlite.original.sqlite'
const origem = path.join(__dirname, 'app')

function criarAtalhos(app, areaTeste) {
  const powershell = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  // Os caminhos vêm do ambiente para que caracteres especiais continuem literais.
  const script = `
    $ErrorActionPreference = 'Stop'
    [Console]::OutputEncoding = [Text.Encoding]::UTF8
    $desktop = $env:EBCS_ATALHOS_TESTE
    if (!$desktop) {
      $desktop = [Environment]::GetFolderPath([Environment+SpecialFolder]::DesktopDirectory)
    }
    if (!$desktop) { throw 'Desktop indisponivel' }
    [void][IO.Directory]::CreateDirectory($desktop)
    $shell = New-Object -ComObject WScript.Shell
    function New-GlaconShortcut($name, $file) {
      $link = $shell.CreateShortcut([IO.Path]::Combine($desktop, $name + '.lnk'))
      $link.TargetPath = [IO.Path]::Combine($env:EBCS_APP, $file)
      $link.Arguments = if ($name -eq 'Backup EBCS') { '--backup' } else { '' }
      $link.WorkingDirectory = $env:EBCS_APP
      $link.Save()
    }
    New-GlaconShortcut 'EBCS Glacon' 'EBCS Glacon.exe'
    New-GlaconShortcut 'Backup EBCS' 'EBCS Glacon.exe'
  `
  const resultado = spawnSync(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], {
    env:{...process.env, EBCS_APP:app, EBCS_ATALHOS_TESTE:areaTeste},
    windowsHide:true, encoding:'utf8'
  })
  if (resultado.status !== 0) {
    console.error('Os arquivos foram instalados. Para abrir sem atalhos, use EBCS Glacon.exe em', app)
    throw resultado.error || Error('Falha ao criar os atalhos. ' + resultado.stderr.trim())
  }
}

function instalar(args) {
  if (process.platform !== 'win32') throw Error('Abra o instalador em um computador com Windows.')
  const teste = args.length > 0
  if (teste && (args.length !== 2 || args[0] !== '--testar' || !path.isAbsolute(args[1]))) {
    throw Error('Para testar, use --testar seguido do caminho absoluto da pasta de teste.')
  }
  if (!teste && !process.env.LOCALAPPDATA) throw Error('Pasta local do usuário indisponível.')
  const destino = teste ? path.resolve(args[1]) : path.join(process.env.LOCALAPPDATA, 'EBCS-Glacon')
  const app = path.join(destino, 'app')
  const dados = path.join(destino, 'dados')
  const inicial = path.join(__dirname, 'dados', banco)
  const atual = path.join(dados, banco)

  console.log('Conferindo os arquivos do pendrive...')
  const manifesto = JSON.parse(fs.readFileSync(path.join(__dirname,'arquivos.json'),'utf8'))
  for (const [arquivo,resumo] of Object.entries(manifesto)) {
    const conteudo=fs.readFileSync(path.join(__dirname,arquivo))
    if (createHash('sha256').update(conteudo).digest('hex')!==resumo)
      throw Error('Arquivo corrompido. Copie a pasta completa novamente. '+arquivo)
  }
  console.log('Instalando o EBCS Glacon em', destino)
  fs.mkdirSync(dados, {recursive:true})
  fs.cpSync(origem, app, {recursive:true})
  if (!fs.existsSync(atual)) {
    const temporario = atual+'.'+process.pid+'.tmp'
    fs.copyFileSync(inicial, temporario, fs.constants.COPYFILE_EXCL)
    fs.linkSync(temporario,atual)
    fs.unlinkSync(temporario)
    console.log('Banco inicial instalado.')
  } else {
    // A atualização reaproveita os registros históricos privados sem substituir o evento instalado.
    const {DatabaseSync}=require('node:sqlite')
    const source=new DatabaseSync(inicial,{readOnly:true})
    try {
      if(source.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='draft_legacy'").get()) {
        const db=new DatabaseSync(atual)
        try {
          db.exec('BEGIN IMMEDIATE')
          require('./app/live/draft-archive.cjs').schema({db})
          const insert=db.prepare('INSERT OR IGNORE INTO draft_legacy(owner,digest,summary,content) VALUES(?,?,?,?)')
          for(const row of source.prepare('SELECT * FROM draft_legacy').iterate())
            insert.run(row.owner,row.digest,row.summary,row.content)
          db.exec('COMMIT')
        } finally {db.close()}
      }
    } finally {source.close()}
    console.log('O banco local foi preservado.')
  }
  criarAtalhos(app, teste ? path.join(destino, 'Desktop') : '')
  console.log('Instalação concluída. Abra “EBCS Glacon” na área de trabalho.')
  console.log('No primeiro uso, crie o PIN do painel. Para copiar os dados, use “Backup EBCS”.')
}

try {
  instalar(process.argv.slice(2))
} catch (erro) {
  console.error('Não foi possível concluir a instalação.', erro.message)
  if (['EPERM','EBUSY','EACCES'].includes(erro.code)) {
    console.error('Feche o painel e o backup, confira as permissões da pasta e tente novamente.')
  }
  process.exitCode = 1
}
