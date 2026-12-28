'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const {createInterface}=require('node:readline/promises')
const {retomar}=require('./retomar.cjs')

async function recuperarAoVivo(raiz,confirmar) {
  const app=path.join(raiz,'app')
  const live=path.join(app,'live')
  const {copiar,banco}=require(path.join(app,'backup.cjs'))
  const arquivo=path.join(raiz,'dados',banco)
  const leitura=new DatabaseSync(arquivo,{readOnly:true})
  let plano
  try {
    leitura.exec('PRAGMA busy_timeout=2000; BEGIN')
    plano=retomar(leitura,live,false)
  } finally { leitura.close() }
  if(!await confirmar(plano)) return null
  const pasta=path.join(raiz,'backups')
  fs.mkdirSync(pasta,{recursive:true})
  const antes=path.join(pasta,'Antes-retomada-'+Date.now()+'.sqlite')
  await copiar(arquivo,antes)
  console.log('Backup conferido em',antes)
  const db=new DatabaseSync(arquivo)
  try {
    db.exec('PRAGMA busy_timeout=3000; PRAGMA synchronous=FULL')
    return retomar(db,live,true,plano[1].startsWith('Arena 2 · Jogo 2'))
  } finally { db.close() }
}
async function iniciar() {
  console.log('EBCS Glacon | 1ª rodada | Dust II | Retomar no painel')
  const resultado=await recuperarAoVivo(path.join(process.env.LOCALAPPDATA,'EBCS-Glacon'),async plano=>{
    console.log(plano.join('\n'))
    console.log('Só prossiga se os jogos a retomar ainda estão valendo e os confrontos estão nessas arenas desde o início.')
    console.log('Confira os placares acima. A retomada corrige as arenas 1 e 3 e reativa a gravação automática.')
    console.log('O histórico será preservado. Desfazer não voltará a versões anteriores à retomada.')
    console.log('Se a publicação estiver ligada, as parciais poderão aparecer no site.')
    const rl=createInterface({input:process.stdin,output:process.stdout})
    try {
      const resposta=await rl.question('Digite RETOMAR para fazer o backup e aplicar ou Enter para cancelar: ')
      return resposta.trim()==='RETOMAR'
    } finally { rl.close() }
  })
  if(!resultado) return console.log('Cancelado. Nenhum vínculo alterado.')
  console.log('Retomada concluída. Confira em Ao vivo no painel.\n'+resultado.join('\n'))
}
if(require.main===module) iniciar().catch(e=>{
  console.error(e.code==='MODULE_NOT_FOUND' ? 'Extraia todos os arquivos no PC da organização.' : e.message)
  console.error('Mantenha o receptor ligado. Ao fim real, use RECUPERAR-RODADA.cmd para conferir os logs se a retomada não foi aplicada.')
  process.exitCode=1
})
module.exports={recuperarAoVivo}
