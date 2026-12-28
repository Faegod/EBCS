'use strict'
const {account}=require('./draft-steam.cjs')

// O motor mantém a ordem original, inclusive nos checkpoints. A correção de
// orientação acontece na projeção, sem refazer ou descartar rounds já recebidos.
function tracker(ids,live=false,roster=false) {
  return {ids,live,seen:{},first:null,...(roster && {evidence:{}})}
}
function accounts(store,owner,teams) {
  const saved=new Map(store.db.prepare('SELECT player,steam FROM draft_captains WHERE owner=?')
    .all(owner).map(r=>[r.player,r.steam]))
  return Object.fromEntries(teams.map(t=>[t.id,account(t.players[0]) || saved.get(t.players[0]?.id) || '']))
}

function updateCaptains(m,ids) {
  const t=m.state.tracker
  if(!t || !m.draft.autoSide || m.state.status==='finished') return false
  const next=m.draft.teams.map(id=>ids[id])
  if(next.every((id,i)=>id===t.ids[i])) return false
  t.ids=next
  t.first=null
  resolve(t)
  return true
}

function resolve(t) {
  if(!t.live || t.first!==null) return
  const [a,b]=t.ids.map(id=>t.seen[id])
  if(a!=null && b!=null && a!==b) t.first=a
}

function observe(s,id,team) {
  const t=s.tracker
  if(!t?.live || t.first!==null || !id) return
  if(team==null) delete t.seen[id]
  else if(s.status!=='halftime' && s.status!=='interrupted') {
    t.seen[id]=team
    // O motor já converte CT/TR em índices estáveis. Não apagar um conflito
    // quando o próximo round_stats substituir a lista de presentes.
    if(t.evidence) t.evidence[id]=(t.evidence[id]||0) | (1<<team)
  }
  resolve(t)
}

function initialCT(m) {
  if(!m.draft?.autoSide) return m.draft?.manualCT ?? m.initial.ct
  const first=m.state.tracker.first
  return first==null ? null : first===0 ? m.initial.ct : 1-m.initial.ct
}

function reversed(m) {
  const ct=initialCT(m)
  return ct!==null && ct!==m.initial.ct
}

function signals(m) {
  const t=m.state.tracker
  return t ? t.ids.map(id=>t.seen[id]==null ? null : t.seen[id]===m.initial.ct ? 'CT' : 'TR') : [null,null]
}

function orient(m,data) {
  if(!reversed(m)) return data
  data.score.reverse()
  data.ct=1-data.ct
  data.rounds=data.rounds.map(winner=>winner==null ? null : 1-winner)
  for(const p of data.players) if(p.team!=null) p.team=1-p.team
  return data
}

module.exports={tracker,observe,initialCT,reversed,signals,orient,accounts,updateCaptains}
