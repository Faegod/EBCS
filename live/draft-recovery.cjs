'use strict'
const engine=require('./engine.cjs')
const sides=require('./draft-sides.cjs')
const {mapKey}=require('./draft-stats.cjs')
const {identify,roster,complete}=require('./draft-auto.cjs')

// Refazer só o jogo original. Uma partida anterior da mesma arena pode ter
// ficado sem serverId depois que o servidor começou a transmitir outro jogo.
function rebuild(store,m,agenda) {
  const d=m.draft
  const game=agenda.games.find(g=>m.config.reference==='Jogo '+g.id)
  if(!game || game.score || game.stats.length || agenda.importedLogs?.[game.id] ||
    d.teams[0]!==game.a || d.teams[1]!==game.b || !d.serverId ||
    (m.serverId && m.serverId!==d.serverId) || mapKey(game.map)!==mapKey(m.initial.map)) return
  const ids=d.roster || roster(store,m.owner,agenda.teams)
  const rows=store.db.prepare('SELECT id,at,message FROM events WHERE server=? AND game=? ORDER BY id')
  const state=engine.create({ct:m.initial.ct,requireLive:true})
  state.groupStage=true
  state.lineup=ids
  state.tracker=sides.tracker([],false,true)
  let started=false,lastAt,confirmed=false,afterClose=false
  const previous=m.state.rounds.length
  function snapshot(round) {
    const result=identify(state,ids,[],game.map)
    if(!result.issue && result.count.every(n=>n>=(complete(agenda)?5:3)) && result.teams.every(id=>d.teams.includes(id))) {
      confirmed=true
      if(round>previous) afterClose=true
    }
  }
  for(const row of rows.iterate(d.serverId,m.id)) {
    lastAt=row.at
    for(const line of row.message.split('\n')) {
      if(state.status==='finished' || state.status==='interrupted') {
        if(state.regulation) break
        // Um fim prematuro não vale como resultado. Exigir nova evidência dos
        // jogadores antes de retomar, sem atravessar outra preparação.
        if(!started || state.finalReport && (state.finalReport.map && mapKey(state.finalReport.map)!==mapKey(game.map) ||
          state.finalReport.ct!==state.score[state.ct] || state.finalReport.tr!==state.score[1-state.ct])) return
        state.status='live'
        delete state.finalReport
        confirmed=false
        afterClose=false
      }
      if(started && engine.hasPreparation(line)) return
      if(engine.feed(state,line,snapshot).length || state.rosterReset) return
      if(state.liveGate==='playing') {
        started=true
        state.rosterBound=true
      }
    }
    if(state.status==='finished' && state.regulation) break
  }
  if(!started || !confirmed || !state.map || state.block!=null || state.partial) return
  const result=identify(state,ids,[],game.map)
  if(result.issue || result.teams.length!==2 || !result.teams.every(id=>d.teams.includes(id))) return
  const ct=d.teams.indexOf(result.teams[m.initial.ct])
  const priorCT=sides.initialCT(m)
  if(priorCT!==null && priorCT!==ct) return
  if(state.regulation) {
    // Um Game Over atrasado, sozinho, não prova que o jogo interrompido
    // continuou. Exigir um boletim posterior ou o corte histórico já atingido.
    if(previous<state.rounds.length && !afterClose) return
    if(state.finalReport && (state.finalReport.ct!==state.score[state.ct] ||
      state.finalReport.tr!==state.score[1-state.ct])) return
    engine.finish(state)
  } else {
    if(!afterClose || !m.serverId || state.status!=='live' || state.score.some((x,i)=>x<m.state.score[i])) return
    const arena=store.owned('servers',m.owner,m.serverId)
    if(arena.matchId!==m.id || arena.scan) return
  }
  return {...m,state,updatedAt:lastAt,draft:{...d,manualCT:ct,autoSide:false,rosterAuto:true,
    roster:ids,initialTeams:result.teams,resultIssue:undefined,recovered:true}}
}

function recover(draft,m) {
  const store=draft.store
  const d=m.draft
  if(!d || d.playoff || d.fromFile || d.resultVersion || m.config.mode!=='live' ||
    m.state.rosterReset || m.config.format!==1) return
  const row=store.get('SELECT data FROM draft_revisions WHERE owner=? ORDER BY version DESC LIMIT 1',m.owner)
  if(!row) return
  const candidate=rebuild(store,m,JSON.parse(row.data))
  if(!candidate) return
  store.db.exec('SAVEPOINT draft_recovery')
  try {
    store.publish(candidate,candidate.updatedAt)
    if(candidate.state.status==='finished') {
      draft.finalize(candidate)
      if(!candidate.draft.resultVersion) store.db.exec('ROLLBACK TO draft_recovery')
    }
  } catch(error) {
    store.db.exec('ROLLBACK TO draft_recovery')
    throw error
  } finally {
    store.db.exec('RELEASE draft_recovery')
  }
}

module.exports={recover}
