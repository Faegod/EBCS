'use strict'
const {randomUUID,createHash}=require('node:crypto')
const engine=require('./engine.cjs')
const sides=require('./draft-sides.cjs')
const {account}=require('./draft-steam.cjs')
const {mapKey}=require('./draft-stats.cjs')
const {mapsOf,saveMap}=require('./draft-playoffs.cjs')
const {fixtures,lineUp,arenas}=require('./draft-round.cjs')
const {title}=require('./draft-event.cjs')
const {pool}=require('../central-maps.js')

// O ID provisório também identifica os lotes no histórico. Só depois de
// confirmar os dois lados ele vira um ID de partida, sem repetir os rounds.
function scan() {
  const state=engine.create({requireLive:true})
  state.tracker=sides.tracker([],false,true)
  return {id:randomUUID(),state,logPhase:0}
}

// Mesmo sem cabeçalhos de offset, o reenvio de um mapa inteiro não pode
// decidir o mapa seguinte de uma série. A divisão em lotes não faz parte da chave.
function checkLog(store,s,m,text) {
  const digest=createHash('sha256')
  const previous=store.db.prepare('SELECT message FROM events WHERE server=? AND game=? ORDER BY id')
  for(const row of previous.iterate(s.id,m.id)) digest.update(row.message.trim()+'\n')
  digest.update(text.trim())
  m.logDigest=digest.digest('hex')
  if(store.get("SELECT 1 FROM matches WHERE owner=? AND json_extract(data,'$.logDigest')=?",
    s.owner,m.logDigest)) return 'Log já recebido em outra partida. Confira a série.'
}

function roster(store,owner,teams) {
  const captains=sides.accounts(store,owner,teams)
  const result={}
  for(const team of teams) for(const [i,p] of team.players.entries()) {
    const id=account(p) || (i===0 && captains[team.id])
    if(id) result[id]=team.id
  }
  return result
}

// evidence conserva todos os lados já observados. seen conta uma conta por
// vez e é renovado pelo round_stats, mesmo quando o jogador tem zero abates.
function identify(state,ids,expected=[],expectedMap='') {
  const {tracker,finalReport}=state
  const map=state.map || finalReport?.map
  const teams=[...expected]
  const count=[0,0]
  const conflict='Elencos conflitantes. Confira os jogadores desta arena.'
  // Só um quinteto completo e inequívoco pode prevalecer sobre um sexto jogador.
  // Um misto 4+1 ou a mesma conta dos dois lados continuam exigindo revisão.
  const groups=[new Map(),new Map()]
  for(const [id,mask] of Object.entries(tracker.evidence)) {
    const team=ids[id]
    if(!team) continue
    if(mask===3) return {issue:conflict}
    const side=mask===1 ? 0 : 1
    groups[side].set(team,(groups[side].get(team)||0)+1)
  }
  const quintets=groups.map(group=>[...group].filter(([,n])=>n===5).map(([team])=>team))
  for(const [id,mask] of Object.entries(tracker.evidence)) {
    const team=ids[id]
    if(!team) continue
    const side=mask===1 ? 0 : 1
    if(quintets[side].length===1 && team!==quintets[side][0]) continue
    if(mask===3 || (teams[side] && teams[side]!==team) || teams[1-side]===team)
      return {issue:conflict}
    teams[side]=team
    if(tracker.seen[id]===side) count[side]++
  }
  if(map && [expectedMap,finalReport?.map,...(tracker.maps||[])].some(m=>m && mapKey(m)!==mapKey(map)))
    return {issue:'Mapas divergentes no log. Confira a partida.'}
  const name=map && pool.find(m=>mapKey(m)===mapKey(map))
  if(map && !name) return {issue:'Mapa fora da lista do campeonato.'}
  return {teams,count,map:name}
}

function complete(state) {
  return !!state.title || state.teams.every(t=>t.players.length===5 && t.players.every(p=>account(p)))
}

function recognize(store,s,state,playoffs,version,now) {
  const probe=s.scan
  const ids=roster(store,s.owner,state.teams)
  const result=identify(probe.state,ids)
  const {teams,count,map,issue}=result
  if(issue) {
    if(complete(state) && issue.startsWith('Elencos') && probe.state.status!=='finished')
      return {waiting:issue+' Aguardando os cinco titulares de cada lado.'}
    return {issue}
  }
  if(!map) return {waiting:'Aguardando o mapa do servidor'}
  if(complete(state) && count.some(n=>n<5))
    return {waiting:map+' · '+count.join(' × ')+' jogadores reconhecidos. Aguardando os dez titulares.'}
  if(count.some(n=>n<3))
    return {waiting:map+' · '+count.join(' × ')+' jogadores reconhecidos. Mínimo de 3 por lado.'}
  const games=state.games.concat(mapsOf(playoffs).filter(g=>g.available))
  const candidates=games.filter(g=>!g.score && !g.stats.length && teams.includes(g.a) && teams.includes(g.b))
  if(candidates.length!==1) return {issue:candidates.length
    ? 'Há mais de um confronto possível. Confira a agenda.'
    : 'Sem confronto pendente entre estes times. Confira a agenda.'}
  const [g]=candidates
  const matches=fixtures(store,s.owner)
  const occupied=matches.some(m=>{
    const linked=games.find(x=>m.config.reference==='Jogo '+x.id)
    if(linked?.id===g.id) return true
    const participants=m.draft?.teams || [linked?.a,linked?.b]
    return m.state.status!=='finished' && participants.some(id=>teams.includes(id))
  })
  if(occupied)
    return {issue:'Confronto já registrado ou equipe em outra arena.'}
  if(!arenas(store,s.owner,true).some(a=>a.id===s.id && a.available))
    return {issue:'Confira o cadastro da arena.'}
  const pair=[g.a,g.b]
  const ct=teams.indexOf(g.a)
  // Há servidores que informam o mapa apenas no Game Over.
  probe.state.map ||= map
  store.bind(s.owner,{serverId:s.id,teams:lineUp(state,pair),ct:0,map,mode:'live',format:1,
    delay:0,championship:title,reference:'Jogo '+g.id},now,
    {version,teams:pair,previous:s.matchId,serverId:s.id,autoSide:false,rosterAuto:true,
      manualCT:ct,roster:ids,initialTeams:teams,...(g.series && {playoff:true})},probe)
  g.map=map
  g.arena=s.name
  if(g.series) saveMap(state,g)
  return {game:g}
}

function verify(m) {
  const {roster,initialTeams}=m.draft
  if(m.state.status==='interrupted') return 'Partida interrompida. Confira os registros da arena.'
  if(m.state.rosterReset || !m.state.tracker.live) return 'Novo início sem encerramento. Confira os registros da arena.'
  return identify(m.state,roster,initialTeams,m.initial.map).issue
}

module.exports={scan,recognize,verify,checkLog,identify,roster,complete}
