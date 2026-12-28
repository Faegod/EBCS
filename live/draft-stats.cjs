'use strict'
const {check}=require('./input.cjs')
const {account}=require('./draft-steam.cjs')
const {project}=require('./engine.cjs')
const sides=require('./draft-sides.cjs')

const basic=['kills','deaths','assists','damage','hs']
const counters=['firstKills','openingDeaths','clutches','k2','k3','k4','k5']
const advanced=[...counters,'kast','rating','adr','hsPct']
const round=n=>Math.round(100*n)/100
const ratio=(n,d)=>n!=null && d ? round(n/d) : null
const available=(row,keys)=>Object.fromEntries(keys.filter(k=>Number.isFinite(row[k])).map(k=>[k,row[k]]))
const publicStats=row=>({id:row.id,...Object.fromEntries(basic.map(k=>[k,row[k]??null])),
  ...available(row,[...advanced,'kd'])})

function registered(teams,teamId,p) {
  if(!p.steamId) return
  return teams.find(t=>t.id===teamId)?.players.find(player=>account(player)===p.steamId)
}

function mapKey(name) {
  return name.toLowerCase().replace(/^de_/,'').replaceAll(' ','').replace(/^dustii$/,'dust2')
}

// Uma partida real, encerrada, com lados definidos e as mesmas equipes do calendário.
function report(m,g,teams,captains) {
  if(m.draft?.rosterAuto && m.draft.resultIssue) return []
  if(!m.draft || m.state.status!=='finished' || sides.initialCT(m)===null ||
     m.draft.teams[0]!==g.a || m.draft.teams[1]!==g.b || mapKey(m.state.map)!==mapKey(g.map)) return []
  const data=sides.orient(m,project(m.state,{draft:true}))
  return data.players.flatMap(p=>{
    const teamId=m.draft.teams[p.team]
    // O capitão também pode estar identificado apenas no painel privado.
    const player=registered(teams,teamId,p) ||
      (p.steamId && captains?.[teamId]===p.steamId && teams.find(t=>t.id===teamId)?.players[0])
    if(!player || !basic.concat(advanced).some(k=>Number.isFinite(p[k]))) return []
    return [publicStats({...p,id:player.id})]
  })
}

// Campos avançados vêm da projeção do servidor ou da súmula já salva.
// As cinco correções manuais continuam editáveis, inclusive o zero.
function readStats(body,players,previous,binding) {
  const {stats}=body
  check(Array.isArray(stats) && stats.length<=players.length,'Estatísticas inválidas.')
  if(body.importStats) {
    check(binding?.stats?.length && mapKey(String(body.map))===mapKey(binding.map),
      'Confira o mapa e os perfis Steam antes de importar as estatísticas.',409)
    check(!body.score || body.score.every((n,i)=>n===binding.score[i]),
      'O placar diverge do servidor. Confira os lados ou use a edição manual.',409)
  }
  const source=body.importStats ? binding.stats : previous
  const valid=new Set(players.map(p=>p.id))
  const rows=[]
  const inputs=[...stats]
  if(body.importStats) for(const row of source) {
    if(!inputs.some(s=>s?.id===row.id)) inputs.push(row)
  }
  for(const s of inputs) {
    check(valid.delete(s?.id),'Jogador repetido ou fora do confronto.')
    const old=source.find(p=>p.id===s.id) ?? previous.find(p=>p.id===s.id)
    const row={id:s.id}
    for(const key of basic) {
      const n=s[key]===undefined && body.importStats ? old?.[key]??null : s[key]??null
      check(n===null || Number.isInteger(n) && n>=0 && n<=(key==='damage'?99999:999),
        'As estatísticas devem ser números inteiros positivos ou zero.')
      row[key]=n
    }
    check(row.kills===null || row.hs===null || row.hs<=row.kills,'HS não pode superar os abates.')
    if(old) {
      Object.assign(row,available(old,advanced))
      if(row.damage!=null || old.damage!=null) delete row.adr
      if(row.kills!==(old.kills??null) || row.hs!=null || old.hs!=null) delete row.hsPct
      if(basic.some(k=>row[k] !== (old[k]??null))) delete row.rating
    }
    if([...basic,...advanced].some(k=>row[k]!=null)) rows.push(row)
  }
  return rows
}

function profiles(teams,finished,ranks) {
  const positions=new Map(ranks.map(p=>[p.id,p.rank]))
  return teams.flatMap(team=>{
    const games=finished.filter(g=>g.a===team.id || g.b===team.id)
    const weights=games.map(g=>g.score[0]+g.score[1])
    const rounds=weights.reduce((a,b)=>a+b,0)
    return team.players.map(player=>{
      const rows=games.map(g=>g.stats.find(s=>s.id===player.id))
      const totals={}
      const complete=field=>rounds>0 && rows.every(r=>Number.isFinite(r?.[field]))
      const weighted=field=>complete(field) ? ratio(rows.reduce((sum,r,i)=>sum+r[field]*weights[i],0),rounds) : null
      for(const key of [...basic,...counters]) {
        const values=rows.map(s=>s?.[key]).filter(Number.isInteger)
        if(basic.includes(key) || values.length) totals[key]=values.length ? values.reduce((a,b)=>a+b,0) : null
      }
      const damage=rows.every(r=>r?.damage!=null || r?.adr!=null)
        ? rows.reduce((sum,r,i)=>sum+(r.damage ?? r.adr*weights[i]),0) : null
      const hs=complete('kills') && rows.every(r=>r.hs!=null || r.hsPct!=null)
        ? rows.reduce((sum,r)=>sum+(r.hs!=null ? r.hs*100 : (r.hsPct??0)*r.kills),0) : null
      const result={...player,team:team.id,rank:positions.get(player.id)??null,games:games.length,
        reported:rows.filter(Boolean).length,...totals,
        kd:complete('kills') && complete('deaths') ? ratio(totals.kills,totals.deaths) : null,
        adr:ratio(damage,rounds),hsPct:ratio(hs,totals.kills)}
      if(complete('kast')) result.kast=weighted('kast')
      if(complete('rating')) result.rating=weighted('rating')
      else if(['kills','deaths','assists'].every(complete)) {
        result.rating=round(1+(totals.kills-totals.deaths+totals.assists/4)/rounds)
        result.ratingEstimated=true
      }
      return result
    })
  })
}
module.exports={registered,publicStats,profiles,report,readStats,mapKey}
