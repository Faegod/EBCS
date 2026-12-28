'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const {createInterface}=require('node:readline/promises')
const {ajustar}=require('./ajustar-agenda.cjs')
const {consulta}=require('./conferir-rodada.cjs')

async function corrigirAgenda(raiz,confirmar,operacao=ajustar) {
  const app=path.join(raiz,'app')
  const live=path.join(app,'live')
  const {copiar,banco}=require(path.join(app,'backup.cjs'))
  const arquivo=path.join(raiz,'dados',banco)
  const leitura=new DatabaseSync(arquivo,{readOnly:true})
  let plano
  try {
    leitura.exec('PRAGMA busy_timeout=2000; BEGIN')
    plano=operacao(leitura,live,false)
  } finally { leitura.close() }
  if(!await confirmar(plano)) return null
  const pasta=path.join(raiz,'backups')
  fs.mkdirSync(pasta,{recursive:true})
  const antes=path.join(pasta,'Antes-agenda-rodada1-'+Date.now()+'.sqlite')
  await copiar(arquivo,antes)
  console.log('Backup conferido em',antes)
  const db=new DatabaseSync(arquivo)
  try {
    db.exec('PRAGMA busy_timeout=3000; PRAGMA synchronous=FULL')
    return operacao(db,live,true)
  } finally { db.close() }
}
async function executar() {
  const raiz=path.join(process.env.LOCALAPPDATA,'EBCS-Glacon')
  const planilha=process.argv[2]==='--planilha'
  console.log('EBCS Glacon | Agenda da fase de pontos'+(planilha?' | Planilha das 18h20':''))
  const resultado=await corrigirAgenda(raiz,async plano=>{
    console.log(plano.join('\n'))
    console.log('\nNa primeira rodada, os jogos seguem a ordem das Arenas 1, 2 e 3.')
    if(planilha) console.log('A partir da segunda rodada, os jogos seguem a ordem da planilha. Confira as arenas antes de vincular.')
    console.log('Confira os pares. Nenhum placar será lançado ou substituído.')
    console.log('A agenda poderá aparecer no site se a publicação estiver ligada.')
    console.log('A mudança entra no histórico. Desfazer não poderá voltar a revisões anteriores à correção.')
    const rl=createInterface({input:process.stdin,output:process.stdout})
    try {
      return (await rl.question('Digite AGENDA para fazer backup e aplicar ou pressione Enter para cancelar: ')).trim()==='AGENDA'
    } finally { rl.close() }
  },planilha ? require('./agenda-planilha.cjs').ajustar : ajustar)
  if(!resultado) return console.log('Cancelado. A agenda foi mantida.')
  console.log('\nAgenda corrigida. Atualize a página do admin. Confira as súmulas em Jogos.')
  try {
    const {pasta,texto}=consulta(raiz)
    fs.writeFileSync(path.join(pasta,'AGENDA.txt'),resultado.join('\r\n'),{flag:'wx'})
    console.log(texto,'\nPasta privada de logs e tabela\n'+pasta)
    console.log('Se a rodada ainda estiver em andamento, use CONFERIR.cmd ao final, antes de vincular a próxima.')
    require('node:child_process').spawn(path.join(process.env.SystemRoot,'explorer.exe'),[pasta],
      {detached:true,windowsHide:true,stdio:'ignore'}).on('error',()=>console.log('Abra a pasta acima.')).unref()
  } catch {
    console.log('Agenda salva. Para extrair os arquivos, use CONFERIR.cmd.')
  }
}
if(require.main===module) executar().catch(e=>{
  console.error('A correção não foi concluída. Confira o painel.',e.code==='MODULE_NOT_FOUND' ?
    'Extraia todos os arquivos no PC da organização.' : e.message)
  process.exitCode=1
})
module.exports={corrigirAgenda}
