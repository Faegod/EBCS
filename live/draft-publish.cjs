'use strict'
// O site estático lê a agenda e baixa cada replay somente ao abrir o mapa.
// Nenhum arquivo do diretório de trabalho participa dessa publicação.
const {execFile}=require('node:child_process')
const {gunzipSync}=require('node:zlib')
const {hash}=require('./input.cjs')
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
function games(data) {
  return [data,...(data.archive?.editions || [])].flatMap(e=>
    e.games.concat((e.playoffs?.series || []).flatMap(s=>s.games)))
}

async function upload(data,api=github) {
  const snapshot=structuredClone(data)
  const assets=new Map()
  for(const game of games(snapshot)) {
    if(!game.replay?.startsWith('gz:')) continue
    const text=gunzipSync(Buffer.from(game.replay.slice(3),'base64'),{maxOutputLength:8*1024*1024}).toString()+'\n'
    const id=hash(text)
    assets.set(id,text)
    game.replay='gh:'+id
  }
  const current=await api([route+'?ref='+branch])
  const json=JSON.stringify(snapshot)+'\n'
  if(current) {
    const before=Buffer.from(current.content,'base64').toString('utf8')
    if(before===json) return
    const prior=JSON.parse(before)
    const oldGames=games(prior)
    for(const game of oldGames) if(game.replay?.startsWith('gh:')) assets.delete(game.replay.slice(3))
    // O painel anterior publicou a mesma revisão sem as duas colunas derivadas.
    const addRounds=prior.standings?.every(r=>!('roundsFor' in r) && !('roundsAgainst' in r)) &&
      snapshot.standings.every(r=>Number.isInteger(r.roundsFor) && Number.isInteger(r.roundsAgainst))
    const comparable=addRounds ? {...snapshot,standings:snapshot.standings.map(({roundsFor,roundsAgainst,...r})=>r)} : snapshot
    // Uma edição já publicada pode ganhar a chave inicial sem alterar a classificação.
    const {playoffs,...legacy}=comparable
    const upgrade=playoffs && !prior.playoffs && JSON.stringify(legacy)===JSON.stringify(prior)
    // As fotos de capitães mudam independentemente da versão das súmulas.
    const withoutPhotos=data=>JSON.stringify({...data,players:data.players.map(({avatar,...p})=>p)})
    const comparableCopy=structuredClone(comparable)
    games(comparableCopy).forEach((g,i)=>{if(!oldGames[i]?.replay) delete g.replay})
    const equivalent=prior.version===snapshot.version && withoutPhotos(prior)===withoutPhotos(comparableCopy)
    if(!upgrade && !equivalent && prior.version>=snapshot.version) throw Error('A versão do GitHub está mais avançada ou diverge da versão local.')
  }
  for(const [id,text] of assets) {
    const file='repos/Faegod/EBCS/contents/replays/'+id+'.json'
    const saved=await api([file+'?ref='+branch])
    if(saved) {
      if(hash(Buffer.from(saved.content,'base64'))!==id) throw Error('Replay divergente no GitHub.')
      continue
    }
    await api(['--method','PUT',file,'--input','-'],{
      branch,message:'Adiciona replay público da EBCS',content:Buffer.from(text).toString('base64')
    })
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
