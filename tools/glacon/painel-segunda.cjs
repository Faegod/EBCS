'use strict'
const path=require('node:path')
const fs=require('node:fs')
const {DatabaseSync}=require('node:sqlite')
const {createInterface}=require('node:readline/promises')
const {corrigirAgenda}=require('./agenda-rodada.cjs')
const {ajustar}=require('./segunda.cjs')
const {verificar}=require('./elencos-segunda.cjs')

async function segunda(raiz,confirmar) {
  let assinatura
  return corrigirAgenda(raiz,async plano=>{
    assinatura=JSON.stringify(plano)
    return confirmar(plano)
  },(db,live,aplicar)=>{
    if(!aplicar) {
      const state=JSON.parse(db.prepare("SELECT data FROM draft_revisions WHERE owner='glacon' ORDER BY version DESC LIMIT 1").get().data)
      const jogos=require(path.join(live,'draft-round.cjs')).fixtures({db},'glacon')
      for(const m of jogos.filter(m=>m.draft && /^Jogo [456]$/.test(m.config.reference))) {
        console.log(verificar(db,live,m,state).detalhe)
      }
    }
    return ajustar(db,live,aplicar,assinatura)
  })
}
function salvar(raiz) {
  const db=new DatabaseSync(path.join(raiz,'dados','ebcs.sqlite.original.sqlite'),{readOnly:true})
  try {
    db.exec('PRAGMA busy_timeout=2000; BEGIN')
    const {fixtures}=require(path.join(raiz,'app/live/draft-round.cjs'))
    const base=path.join(raiz,'recuperacao')
    fs.mkdirSync(base,{recursive:true})
    const pasta=fs.mkdtempSync(path.join(base,'rodada-2-'))
    const lotes=db.prepare('SELECT message FROM events WHERE server=? AND game=? ORDER BY id')
    for(const m of fixtures({db},'glacon')) {
      if(!m.draft || !/^Jogo [456]$/.test(m.config.reference)) continue
      const s=db.prepare("SELECT json_extract(data,'$.name') AS nome FROM servers WHERE owner='glacon' AND id=?").get(m.draft.serverId)
      if(!/^Arena [123]$/.test(s?.nome)) continue
      const arquivo=path.join(pasta,s.nome.replace(' ','-')+'.log')
      let n=0
      const fd=fs.openSync(arquivo,'wx')
      try {
        for(const {message} of lotes.iterate(m.draft.serverId,m.id)) {
          if(message) fs.writeFileSync(fd,(n++?'\n':'')+message)
        }
      } finally {fs.closeSync(fd)}
      console.log(s.nome+' · '+n+' lotes recebidos')
    }
    return pasta
  } finally {db.close()}
}
async function executar() {
  const raiz=path.join(process.env.LOCALAPPDATA,'EBCS-Glacon')
  if(process.argv[2]==='--logs') {
    console.log('Somente leitura. Os registros recebidos podem estar incompletos.')
    console.log('Pasta privada de logs da segunda rodada\n'+salvar(raiz))
    return
  }
  console.log('EBCS Glacon | Segunda rodada | Últimos sinais em Brasília')
  console.log('Cópia privada dos registros recebidos\n'+salvar(raiz))
  const resultado=await segunda(path.join(process.env.LOCALAPPDATA,'EBCS-Glacon'),async plano=>{
    console.log('\nAgenda proposta conforme a ordem das arenas informada pela organização')
    console.log(plano.join('\n'))
    console.log('Confirme apenas se os confrontos estão nessas arenas desde o início.')
    console.log('A troca só corrige a agenda. Se faltar o início, preserve o log completo do servidor.')
    console.log('A agenda poderá ser publicada. Desfazer não voltará a revisões anteriores à correção.')
    const rl=createInterface({input:process.stdin,output:process.stdout})
    try {
      return (await rl.question('Digite SEGUNDA para fazer backup e aplicar ou Enter para cancelar: ')).trim()==='SEGUNDA'
    } finally { rl.close() }
  })
  console.log(resultado?'Agenda atualizada. Confira o admin. Mantenha o receptor ligado.':'Cancelado. Nenhum vínculo alterado.')
}
if(require.main===module) executar().catch(e=>{
  console.error(e.code==='MODULE_NOT_FOUND'?'Extraia todos os arquivos no PC da organização.':e.message)
  console.error('Confira o painel e preserve os logs. Não reinicie as partidas.')
  process.exitCode=1
})
module.exports={segunda,salvar}
