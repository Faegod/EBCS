'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {DatabaseSync,backup} = require('node:sqlite')
const {spawn} = require('node:child_process')
const {randomUUID} = require('node:crypto')

const banco = 'ebcs.sqlite.original.sqlite'

// A API de backup inclui as mudanças que ainda estão no WAL do banco em uso.
async function copiar(origem, destino, inicial=false) {
  if (fs.existsSync(destino)) throw Error('Já existe uma cópia neste destino.')
  const temporario = destino+'.'+randomUUID()+'.tmp'
  try {
    await preparar(origem,temporario,inicial)
    fs.renameSync(temporario,destino)
  } finally {
    fs.rmSync(temporario,{force:true})
  }
}

async function preparar(origem,temporario,inicial) {
  const fonte = new DatabaseSync(origem,{readOnly:true})
  try {
    await backup(fonte,temporario)
  } finally {
    fonte.close()
  }
  const db = new DatabaseSync(temporario)
  try {
    db.exec('PRAGMA journal_mode=DELETE')
    if (db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')
      throw Error('A cópia não passou na verificação de integridade.')
    const atual = db.prepare("SELECT version,data FROM draft_revisions WHERE owner='glacon' ORDER BY version DESC LIMIT 1").get()
    if (!atual) throw Error('O banco não contém a edição da Glacon.')
    if (inicial) {
      for (const tabela of ['servers','matches','events','versions','replay']) {
        if (db.prepare('SELECT 1 FROM '+tabela+' LIMIT 1').get())
          throw Error('A base inicial já possui registros de servidor ou de jogo. Revise antes de distribuir.')
      }
      db.exec('VACUUM')
    }
    const {teams,games} = JSON.parse(atual.data)
    const cap = db.prepare("SELECT COUNT(*) AS total FROM draft_captains WHERE owner='glacon'").get().total
    console.log('Versão %d • %d equipes • %d jogadores • %d jogos da fase de pontos • %d capitães no painel',
      atual.version,teams.length,teams.flatMap(t=>t.players).length,games.length,cap)
  } finally {
    db.close()
  }
}

async function executar() {
  const dir = path.resolve(__dirname,'..','dados')
  const pasta = path.resolve(__dirname,'..','backups')
  fs.mkdirSync(pasta,{recursive:true})
  const arquivo = path.join(pasta,'Glacon-'+new Date().toISOString().replace(/[:.]/g,'-')+'.sqlite')
  await copiar(path.join(dir,banco),arquivo)
  console.log('Backup conferido. Copie este arquivo para o pendrive:\n'+arquivo)
  const explorer = spawn(path.join(process.env.SystemRoot,'explorer.exe'),['/select,',arquivo],{detached:true,stdio:'ignore'})
  explorer.on('error',()=>console.log('Abra a pasta acima no Explorador.'))
  explorer.unref()
}

if (require.main===module) executar().catch(e=>{
  console.error('Não foi possível concluir o backup.',e.message)
  process.exitCode=1
})
module.exports={copiar,banco}
