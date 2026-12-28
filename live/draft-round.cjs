'use strict'
const {pool}=require('../central-maps.js')
const {check,matchFields}=require('./input.cjs')
const sides=require('./draft-sides.cjs')
const {report}=require('./draft-stats.cjs')
const {title,titles,teamName,teamId}=require('./draft-event.cjs')

// Só nomes públicos de arenas podem ser copiados do Live Control para a agenda.
function unavailable(s,hasToken,status) {
  if(!s.active) return 'Integração desativada'
  if(s.mode && s.mode!=='live') return 'Outro modo de transmissão'
  if(s.matchId && status!=='finished') return 'Partida vinculada'
  if(!hasToken) return 'Gere a configuração em Servidores'
  return ''
}

function arenas(store,owner,eventOnly=false) {
  const rows=store.db.prepare(`SELECT s.data,s.digest IS NOT NULL AS ready,
    json_extract(m.data,'$.state.status') AS status FROM servers s
    LEFT JOIN matches m ON m.owner=s.owner AND m.id=json_extract(s.data,'$.matchId')
    WHERE s.owner=? AND (?=0 OR json_extract(s.data,'$.draftArena')=1)`).all(owner,Number(eventOnly))
  return rows.map(({data,ready,status})=>{
    const s=JSON.parse(data)
    if(s.name.length>40 || /[:/\\]|(?:\d{1,3}\.){3}\d{1,3}/.test(s.name))
      return {id:s.id,name:'Arena sem nome público',available:false,
        reason:'Defina no Live Control um nome de até 40 caracteres, sem endereços'}
    const reason=unavailable(s,ready,status)
    const autoStatus=s.draftArena && !reason && (s.autoStatus || 'Aguardando início oficial')
    return {id:s.id,name:s.name,available:!reason,reason,...(autoStatus && {autoStatus})}
  }).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR',{numeric:true}))
}

function fixtures(store,owner) {
  return store.db.prepare(`SELECT data FROM matches WHERE owner=? AND json_extract(data,'$.archived') IS NULL AND
    json_extract(data,'$.config.mode')='live' AND json_extract(data,'$.config.championship') IN (?,?)
    AND json_extract(data,'$.config.reference') GLOB 'Jogo [0-9]*'`).all(owner,...titles)
    .map(row=>JSON.parse(row.data))
}

function lineUp(state,ids) {
  return ids.map(id=>{
    const team=state.teams.find(t=>t.id===id)
    const nick=team.players[0]?.nick
    if(state.title || team.logo) return {name:team.name,logo:team.logo || 'times/'+id+'.jpg'}
    return {name:nick ? teamName(nick) : team.name,logo:'assets/draft/'+id+'.jpg'}
  })
}

function syncCaptains(store,m,state) {
  const teams=lineUp(state,m.draft.teams)
  const changed=sides.updateCaptains(m,sides.accounts(store,m.owner,state.teams))
  if(!changed && teams.every((team,i)=>team.name===m.config.teams[i].name && team.logo===m.config.teams[i].logo)) return
  m.config=matchFields({...m.config,teams,map:m.initial.map})
  // Uma correção de nick não renova a validade do sinal recebido do CS2.
  store.publish(m,m.updatedAt)
}

function bindings(matches,state,captains) {
  const list=[]
  for(const m of matches) {
    const g=state.games.find(g=>m.config.reference==='Jogo '+g.id)
    if(!g) continue
    const reversed=(m.draft?.teams[0] ?? teamId(state.teams,m.config.teams[0].name))===g.b
    const ct=sides.initialCT(m)
    const score=[...m.state.score]
    if(reversed!==sides.reversed(m)) score.reverse()
    list.push({gameId:g.id,serverId:m.serverId,automatic:!!m.draft,status:m.state.status,map:m.initial.map,
      ...(m.draft?.rosterAuto && {rosterAuto:true}),
      liveGate:m.state.liveGate ?? null,
      ct:ct===null ? null : reversed ? 1-ct : ct,autoSide:!!m.draft?.autoSide,
      identified:ct!==null,score:ct===null ? null : score,detected:sides.signals(m),
      ...(!g.score && m.draft?.resultIssue && {resultIssue:m.draft.resultIssue}),
      stats:m.draft?.fromFile ? [] : report(m,g,state.teams,captains)})
  }
  return list
}

// O próprio Draft mantém BEGIN IMMEDIATE aberto até salvar a agenda e o histórico.
function bindRound(store,owner,state,{round,games},version,eventOnly,playoff) {
  const scheduled=playoff ? [playoff] : state.games.filter(g=>g.round===round)
  const count=playoff ? 1 : state.teams.length/2
  check(scheduled.length===count && Array.isArray(games) && games.length===count,'Selecione todos os jogos da rodada.')
  const options=arenas(store,owner,eventOnly)
  const captains=sides.accounts(store,owner,state.teams)
  const names=new Set(), addresses=new Set()
  const now=Date.now()
  for(const g of scheduled) {
    const choice=games.find(item=>item?.id===g.id)
    check(choice && !g.score && !g.stats.length,'Confira os jogos da rodada. Use apenas jogos sem resultados ou estatísticas.')
    const {serverId,ct,map}=choice
    check(pool.includes(map),'Escolha um mapa válido para o Jogo '+g.id+'.')
    check(ct==='auto' || ct===0 || ct===1,'Escolha como definir o CT no Jogo '+g.id+'.')
    const arena=options.find(a=>a.id===serverId)
    check(arena?.available,'Arena indisponível no Jogo '+g.id+'. Atualize o painel.',409)
    const s=store.owned('servers',owner,serverId)
    const address=s.ip+'|'+s.port
    const name=s.name.normalize('NFC').toLowerCase()
    check(!addresses.has(address) && !names.has(name),'Escolha arenas diferentes, com nomes e servidores distintos.')
    addresses.add(address)
    names.add(name)
    const ids=[g.a,g.b]
    const teams=lineUp(state,ids)
    store.bind(owner,{serverId,teams,ct:ct==='auto'?0:ct,map,mode:'live',format:1,delay:0,
      championship:title,reference:'Jogo '+g.id},now,
      {version,batchSize:count,teams:ids,previous:s.matchId,serverId,autoSide:ct==='auto',...(playoff && {playoff:true}),
        captains:ct==='auto'?ids.map(id=>captains[id]):undefined})
    g.arena=s.name
    g.map=map
  }
  return playoff ? 'Mapa vinculado · Jogo '+playoff.id : round+'ª rodada · '+count+' jogos vinculados'
}

function pending(store,matches,version) {
  const batch=matches.filter(m=>m.draft?.version===version)
  if(!batch.length) return []
  if(batch.length!==(batch[0].draft.playoff ? 1 : batch[0].draft.batchSize??3) || batch.some(m=>m.serverId!==m.draft.serverId || m.state.status!=='waiting' ||
    store.get('SELECT 1 FROM events WHERE game=? LIMIT 1',m.id))) return null
  return batch
}

function undoRound(store,owner,batch) {
  check(batch,'A rodada já recebeu dados ou mudou no Live Control. Os vínculos foram preservados.',409)
  for(const m of batch) {
    const s=store.owned('servers',owner,m.serverId)
    check(s.matchId===m.id,'A arena mudou. Confira o Live Control.',409)
    s.matchId=null
    if(m.draft.previous) {
      const previous=store.owned('matches',owner,m.draft.previous)
      if(!previous.serverId && previous.state.status==='finished') {
        previous.serverId=s.id
        store.save(previous)
        s.matchId=previous.id
      }
    }
    store.save(s)
    store.run('DELETE FROM versions WHERE game=?',m.id)
    store.run('DELETE FROM matches WHERE owner=? AND id=?',owner,m.id)
  }
}

module.exports={arenas,fixtures,bindings,bindRound,pending,undoRound,syncCaptains,lineUp}
