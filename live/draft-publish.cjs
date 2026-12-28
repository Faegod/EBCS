'use strict'
// O site estático lê um único JSON de uma branch só de dados.
// Nenhum arquivo do diretório de trabalho participa dessa publicação.
const {execFile}=require('node:child_process')
const {publicDraft}=require('./draft.cjs')
const {draftLive}=require('./draft-live.cjs')
const {title}=require('./draft-event.cjs')
const branch='draft-dados'
const route='repos/Faegod/EBCS/contents/draft.json'

function github(args,body) {
  return new Promise((resolve,reject)=>{
    const proc=execFile('gh',['api',...args],{windowsHide:true,timeout:20000},(error,stdout,stderr)=>{
      if(error) {
        if(!body && stderr.includes('HTTP 404')) return resolve(null)
        return reject(Error('Falha ao sincronizar o Draft no GitHub.'))
      }
      try {resolve(JSON.parse(stdout))} catch {reject(Error('Resposta inválida do GitHub.'))}
    })
    proc.stdin.on('error',()=>{})
    proc.stdin.end(body ? JSON.stringify(body) : undefined)
  })
}
async function upload(snapshot,api=github) {
  const current=await api([route+'?ref='+branch])
  const json=JSON.stringify(snapshot)+'\n'
  if(current) {
    const before=Buffer.from(current.content,'base64').toString('utf8')
    if(before===json) return
    const prior=JSON.parse(before)
    // O painel anterior publicou a mesma revisão sem as duas colunas derivadas.
    const addRounds=prior.standings?.every(r=>!('roundsFor' in r) && !('roundsAgainst' in r)) &&
      snapshot.standings.every(r=>Number.isInteger(r.roundsFor) && Number.isInteger(r.roundsAgainst))
    const comparable=addRounds ? {...snapshot,standings:snapshot.standings.map(({roundsFor,roundsAgainst,...r})=>r)} : snapshot
    // Uma edição já publicada pode ganhar a chave inicial sem alterar a classificação.
    const {playoffs,...legacy}=comparable
    const upgrade=playoffs && !prior.playoffs && JSON.stringify(legacy)===JSON.stringify(prior)
    // As fotos de capitães mudam independentemente da versão das súmulas.
    const withoutPhotos=data=>JSON.stringify({...data,players:data.players.map(({avatar,...p})=>p)})
    const equivalent=prior.version===snapshot.version && withoutPhotos(prior)===withoutPhotos(comparable)
    if(!upgrade && !equivalent && prior.version>=snapshot.version) throw Error('A versão do GitHub está mais avançada ou diverge da versão local.')
  }
  await api(['--method','PUT',route,'--input','-'],{
    branch,sha:current?.sha,message:'Atualiza dados públicos do '+title+' · '+snapshot.version,
    content:Buffer.from(json).toString('base64')
  })
}

function publisher(store,owner,send=upload) {
  let published=-1, photos, busy=false, retryAfter=0, failure=''
  async function tick() {
    if(busy || Date.now()<retryAfter) return
    busy=true
    try {
      const snapshot=publicDraft(store,owner)
      const nextPhotos=JSON.stringify(snapshot.players.map(p=>p.avatar))
      if(snapshot.version===published && nextPhotos===photos) return
      await send(snapshot)
      published=snapshot.version
      photos=nextPhotos
      failure=''
      console.log('Draft publicado · versão',published)
    } catch(error) {
      failure='Falha na sincronização. Nova tentativa em 30 segundos.'
      console.error(failure,error.message)
      retryAfter=Date.now()+30000
    } finally { busy=false }
  }
  const timer=setInterval(tick,5000)
  tick()
  return {stop:()=>clearInterval(timer),status:()=>({published,failure})}
}

// As parciais têm ciclo de vida próprio e nunca criam uma revisão de placar oficial.
async function uploadLive(snapshot,api=github) {
  const file='repos/Faegod/EBCS/contents/draft-live.json'
  const current=await api([file+'?ref='+branch])
  const content=Buffer.from(JSON.stringify(snapshot)+'\n').toString('base64')
  if(current) {
    const prior=Buffer.from(current.content,'base64')
    if(prior.toString('base64')===content) return
    if(JSON.parse(prior.toString()).version>snapshot.version) throw Error('Versão do Draft desatualizada.')
  }
  await api(['--method','PUT',file,'--input','-'],{
    branch,sha:current?.sha,message:'Atualiza transmissão do '+title,content
  })
}
function livePublisher(store,owner,official,send=uploadLive) {
  let busy=false, last='', next=0, failure=''
  async function tick() {
    if(busy || Date.now()<next) return
    busy=true
    try {
      const snapshot=draftLive(store,owner)
      if(official.status().published!==snapshot.version) return
      const signature=JSON.stringify([snapshot.version,snapshot.matches.map(m=>[m.gameId,m.score,m.status,m.round,m.map,m.ct,m.players])])
      if(signature===last && (!snapshot.matches.length || Date.now()<heartbeat)) return
      await send(snapshot)
      last=signature
      failure=''
      next=Date.now()+15000
      heartbeat=Date.now()+35000
    } catch(error) {
      failure='Falha ao publicar o placar ao vivo. Nova tentativa em 30 segundos.'
      console.error(failure,error.message)
      next=Date.now()+30000
    } finally { busy=false }
  }
  let heartbeat=0
  const timer=setInterval(tick,3000)
  tick()
  return {stop:()=>clearInterval(timer),status:()=>({failure})}
}
module.exports={publisher,upload,livePublisher,uploadLive}
