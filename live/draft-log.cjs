'use strict'
// Recuperação exclusiva do painel local. Não inserir o arquivo na fila das arenas.
const {randomUUID}=require('node:crypto')
const {pool}=require('../central-maps.js')
const {check,clean,hash}=require('./input.cjs')
const engine=require('./engine.cjs')
const sides=require('./draft-sides.cjs')
const {account}=require('./draft-steam.cjs')
const {mapKey,report,readStats}=require('./draft-stats.cjs')
const {mapsOf,validateMap}=require('./draft-playoffs.cjs')
const {fixtures}=require('./draft-round.cjs')

const maxBytes=12*1024*1024
const stamped=/^\s*(?:L\s+)?(\d\d\/\d\d\/\d{4}|\d{4}-\d\d-\d\d)\s+-\s+(\d\d:\d\d:\d\d)(?:\.\d+)?(?::|\s+-)\s*/
function parse(log,ids,groupStage,date='2026-12-27',lineup) {
  const eventDates=new Set()
  for(const day of [date,new Date(Date.parse(date)+86400000).toISOString().slice(0,10)]) {
    const [year,month,d]=day.split('-')
    eventDates.add(day)
    eventDates.add(month+'/'+d+'/'+year)
  }
  check(typeof log==='string' && log.trim() && !log.includes('\0'),'Selecione um arquivo .log de texto do CS2.')
  check(Buffer.byteLength(log)<=maxBytes,'O arquivo excede 12 MB.',413)
  const s=engine.create({requireLive:true})
  s.groupStage=groupStage
  s.lineup=lineup
  s.tracker=sides.tracker(ids)
  let start,firstMap,errors=false,sawRounds=false
  let lastStats
  const record=(rounds,players)=>{ lastStats={rounds,players} }
  const rows=clean(log).split('\n')
  check(rows.length<=200000,'O arquivo tem linhas demais. Selecione apenas um mapa.')
  for(const raw of rows) {
    check(raw.length<=65536,'Linha muito longa. Confira o formato do log.')
    const stamp=stamped.exec(raw)
    const line=raw.slice(stamp?.[0].length||0).trim()
    if(s.status==='finished' || s.status==='interrupted') {
      check(!/^"Console<0>"\s+say\s+">>>\s*(LIVE\s+LIVE\s+LIVE|BOA SORTE!+)/i.test(line),
        'Há mais de uma partida. Selecione o log de um único mapa.')
      continue
    }
    const before=s.liveGate
    const issues=engine.feed(s,raw,record)
    if(s.liveGate==='playing' && /^World triggered "Match_Start"/.test(line)) {
      check(!start || !sawRounds,'O arquivo contém mais de um início de partida. Separe os mapas.')
      check(stamp && eventDates.has(stamp[1]),'Confira a data do Match_Start. Use um log do dia da competição ou do dia seguinte.')
      start=stamp[1]+' '+stamp[2]
      firstMap=s.map
      lastStats=undefined
    }
    if(before==='playing' && issues.length) errors=true
    if(s.rounds.length) sawRounds=true
  }
  check(start,'Falta o anúncio LIVE ou BOA SORTE seguido de Match_Start. Use o log completo.')
  if(s.regulation) engine.finish(s)
  check(s.status==='finished' && !s.partial && s.block==null,'Mapa sem encerramento válido. Selecione o arquivo completo após o fim do jogo.')
  check(!errors,'O log contém dados incompletos ou inconsistentes durante a partida. Revise a súmula.')
  const final=s.finalReport
  const map=pool.find(m=>mapKey(m)===mapKey(s.map || final?.map || ''))
  check(map && [firstMap,final?.map].every(m=>!m || mapKey(m)===mapKey(map)),'Mapa ausente, divergente ou fora da lista do evento.')
  check(!final || final.ct===s.score[s.ct] && final.tr===s.score[1-s.ct],'O placar final diverge dos rounds do arquivo.')
  s.map ||= map
  return {s,map,start,lastStats}
}

function linked(store,owner,id) {
  const m=fixtures(store,owner).find(m=>m.draft && m.config.reference==='Jogo '+id)
  if(!m || m.state.status==='finished') return null
  const last=store.get('SELECT MAX(id) AS id FROM events WHERE game=?',m.id).id
  check(!last || m.state.status==='interrupted' || Date.now()-m.updatedAt>store.timeout,
    'A arena ainda recebe dados. Aguarde 90 segundos sem sinal ou use Encerrar mapa depois do jogo.')
  return {m,last}
}

function preview(store,owner,state,{version,id,log,ct='auto'}) {
  check(version===state.version,'O campeonato mudou. Atualize o painel.',409)
  const g=state.games.concat(mapsOf(state.playoffs)).find(g=>g.id===id)
  check(g && (!g.series || g.available),'Selecione um confronto com as duas equipes definidas.')
  check(ct==='auto' || ct===0 || ct===1,'Escolha o CT inicial.')
  const pending=linked(store,owner,id)
  const captains=sides.accounts(store,owner,state.teams)
  const {s,map,start,lastStats}=parse(log,[captains[g.a],captains[g.b]],!g.series,state.date,require('./draft-auto.cjs').roster(store,owner,state.teams))
  check(state.title && !g.score && !pending || !g.map || mapKey(g.map)===mapKey(map),'O log é de '+map+'. Confira o mapa do jogo selecionado.')
  const m={state:s,initial:{ct:0},draft:{teams:[g.a,g.b],autoSide:true}}
  const detected=sides.initialCT(m)
  if(ct!=='auto') {
    check(detected===null || ct===detected,'O CT escolhido diverge dos capitães no log.')
    m.draft.autoSide=false
    m.draft.manualCT=ct
  }
  check(sides.initialCT(m)!==null,'Capitães não identificados. Escolha quem começou de CT após a faca e tente novamente.')
  const score=sides.orient(m,{score:[...s.score],ct:s.ct,rounds:[],players:[]}).score
  if(g.series || !score.every(n=>n===12)) validateMap(score)
  check(g.series || Math.max(...score)<=13,'A fase de pontos não aceita prorrogação. Confira o jogo.')
  const teams=[g.a,g.b].map(id=>state.teams.find(t=>t.id===id))
  const players=teams.flatMap(t=>t.players)
  const stats=report(m,{...g,map},state.teams,captains)
  const found=new Set(stats.map(p=>p.id))
  if(s.rounds.includes(null)) {
    check(lastStats?.rounds===s.rounds.length && teams.every(t=>t.players.every((p,i)=>
      !found.has(p.id) || lastStats.players.has(account(p) || (!i && captains[t.id])))),
      'Faltam rounds e estatísticas finais no arquivo. Selecione o log completo.')
  }
  check(teams.every(t=>t.players.some(p=>found.has(p.id))),
    'Não foi possível confirmar as duas equipes por Steam ID. Confira o jogo e o CT inicial.')
  check(g.stats.every(p=>found.has(p.id)),'O arquivo não inclui todos os jogadores da súmula salva. Revise os vínculos antes de substituir.')
  const source={map,score,stats}
  source.stats=readStats({...source,stats:[],importStats:true},players,g.stats,source)
  const warnings=[]
  if(pending) warnings.push('Ao confirmar, a transmissão pendente será encerrada e a arena ficará livre.')
  if(g.score || g.stats.length) warnings.push('Esta súmula substituirá o placar e as estatísticas salvos, inclusive correções manuais.')
  if(found.size<players.length) warnings.push('Faltam dados de '+players.filter(p=>!found.has(p.id)).map(p=>p.nick).join(', ')+'.')
  const fingerprint=hash([start,map,...[g.a,g.b].sort()].join('|'))
  return {source,warnings,fingerprint,link:pending && [pending.m.id,pending.last]}
}

// Vincula a prévia à sessão e à edição. O texto higienizado é privado e só é gravado ao confirmar.
function logImports() {
  const cache=new Map()
  return {
    prepare(store,owner,token,state,body) {
      const result=preview(store,owner,state,body)
      const logToken=randomUUID()
      for(const [key,item] of cache) if(item.expires<=Date.now() || cache.size>=6) cache.delete(key)
      cache.set(logToken,{...result,content:clean(body.log),owner,session:hash(token),id:body.id,version:body.version,expires:Date.now()+10*60000})
      return {logToken,...result.source,warnings:result.warnings}
    },
    confirm(owner,token,body) {
      const item=cache.get(body.logToken)
      check(item && item.expires>Date.now() && item.owner===owner && item.session===hash(token) &&
        item.id===body.id && item.version===body.version,'Prévia inválida ou expirada. Selecione o arquivo novamente.')
      return item
    }
  }
}

function applyLog(store,owner,state,g,entry,version) {
  check(entry && g && entry.id===g.id && entry.owner===owner && entry.version===version,'Confira a prévia antes de importar.')
  const p=linked(store,owner,g.id)
  check(p ? p.m.id===entry.link?.[0] && p.last===entry.link[1] : !entry.link,
    'A transmissão mudou. Atualize o painel e confira a partida.',409)
  const logs=state.importedLogs??={}
  check(!Object.entries(logs).some(([id,key])=>Number(id)!==g.id && key===entry.fingerprint),
    'Este log já foi usado em outro mapa.')
  logs[g.id]=entry.fingerprint
  const digest=hash(entry.content)
  store.run('INSERT OR IGNORE INTO draft_files VALUES(?,?,?)',owner,digest,entry.content)
  ;(state.files??={})[g.id]=digest
  if(p) {
    engine.finish(p.m.state)
    p.m.draft.resultVersion=version+1
    p.m.draft.fromFile=true
    store.publish(p.m,Date.now())
  }
  return {...g,map:entry.source.map,score:entry.source.score,stats:[],importStats:true,action:g.series?'playoff':'game'}
}
module.exports={logImports,applyLog,maxBytes}
