'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const {createInterface}=require('node:readline/promises')
const {trocar}=require('./trocar-arenas.cjs')

async function corrigir(raiz,confirmar) {
  const app=path.join(raiz,'app')
  const live=path.join(app,'live')
  const {copiar,banco}=require(path.join(app,'backup.cjs'))
  const arquivo=path.join(raiz,'dados',banco)
  const leitura=new DatabaseSync(arquivo,{readOnly:true})
  let plano
  try {
    leitura.exec('PRAGMA busy_timeout=2000; BEGIN')
    plano=trocar(leitura,live,false)
  } finally { leitura.close() }
  if(!await confirmar(plano)) return null

  const pasta=path.join(raiz,'backups')
  fs.mkdirSync(pasta,{recursive:true})
  const antes=path.join(pasta,'Antes-arenas-1-3-'+Date.now()+'.sqlite')
  await copiar(arquivo,antes)
  console.log('Backup conferido em',antes)
  const db=new DatabaseSync(arquivo)
  try {
    db.exec('PRAGMA busy_timeout=3000; PRAGMA synchronous=FULL')
    return trocar(db,live,true)
  } finally { db.close() }
}

async function iniciar() {
  console.log('EBCS Glacon | 1ª rodada | Dust II | Correção dos vínculos das arenas')
  const resultado=await corrigir(path.join(process.env.LOCALAPPDATA,'EBCS-Glacon'),async plano=>{
    console.log('Confira onde os times jogam desde o início do mapa. A troca ficará assim:')
    console.log(plano.join('\n'))
    console.log('Só aplique se confirmou estes confrontos nas arenas desde o começo. Se os times mudaram no meio do mapa, cancele.')
    console.log('O Jogo 2 permanece na Arena 2. Os dois CTs voltam à identificação automática.')
    console.log('A correção entra no histórico e bloqueia o desfazer de revisões anteriores.')
    console.log('O painel pode publicar a agenda e os placares corrigidos se a publicação estiver ligada.')
    const rl=createInterface({input:process.stdin,output:process.stdout})
    try {
      const resposta=await rl.question('Digite TROCAR e pressione Enter para fazer backup e aplicar, ou Enter para cancelar: ')
      return resposta.trim()==='TROCAR'
    } finally { rl.close() }
  })
  if(!resultado) return console.log('Cancelado. Nenhum vínculo alterado.')
  console.log('Correção aplicada.\n'+resultado.join('\n'))
  console.log('Atualize o admin em Ao vivo. Confira os placares. Se necessário, confirme o CT inicial.')
}
if(require.main===module) iniciar().catch(e=>{
  console.error('Confira o painel antes de prosseguir.',e.code==='MODULE_NOT_FOUND' ?
    'Extraia todos os arquivos no PC que executa o EBCS Glacon.' : e.message)
  process.exitCode=1
})
module.exports={corrigir}
