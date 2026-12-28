'use strict'
const {publicDraft}=require('./draft.cjs')
const {pool}=require('../central-maps.js')
const {registered,publicStats,mapKey}=require('./draft-stats.cjs')
const {titles,teamId}=require('./draft-event.cjs')

// A versão liberada já acompanha a troca de lados. Só ajustar a ordem do confronto.
// Não enviar identificadores internos, contas Steam nem os demais campos do log.
function scoreboard(m,side,teams,g) {
  const team=value=>value===side ? 0 : value===1-side ? 1 : null
  const players=(m.players||[]).filter(p=>{
    const sideId=team(p.team)
    if(sideId===null) return false
    const id=sideId===0 ? g.a : g.b
    const lineup=teams.find(t=>t.id===id)
    return !lineup?.players.every(q=>q.steamUrl) || !!registered(teams,id,p)
  }).map((p,i)=>{
    const player=registered(teams,team(p.team)===0 ? g.a : g.b,p)
    return {
      nick:player?.nick || p.nick?.replace(/7656\d{13}|STEAM_\d:\d:\d+|\[U:\d+:\d+\]/gi,'').trim() || 'Jogador '+(i+1),
      team:team(p.team),kills:p.kills??null,deaths:p.deaths??null,assists:p.assists??null,
      adr:p.adr??null,connected:p.connected??null,
      ...(player && publicStats({...p,id:player.id}))
    }
  })
  return {ct:team(m.ct),players}
}

// A chave do confronto é a edição do Draft + o ID fixo do jogo, nunca a arena.
// Consultar só versões liberadas, inclusive ao interromper ou encerrar um mapa.
function draftLive(store,owner,now=Date.now()) {
  const {version,teams,games,playoffs}=publicDraft(store,owner,false)
  games.push(...playoffs.series.flatMap(s=>s.games.filter(g=>g.available)))
  const rows=store.db.prepare(`SELECT v.data,v.publish,json_extract(m.data,'$.draft.teams') AS teamIds
    FROM matches m JOIN versions v ON v.id=(
    SELECT id FROM versions WHERE game=m.id AND publish<=? ORDER BY publish DESC,id DESC LIMIT 1)
    WHERE m.owner=? AND json_extract(m.data,'$.archived') IS NULL AND json_extract(v.data,'$.mode')='live'
    AND json_extract(v.data,'$.championship') IN (?,?) ORDER BY v.id DESC`).all(now,owner,...titles)
  const matches=[], busy=new Set()
  for(const row of rows) {
    const m=JSON.parse(row.data)
    const g=games.find(game=>m.reference==='Jogo '+game.id)
    const expiresAt=row.publish+store.timeout
    if(!g || g.score || expiresAt<=now || m.format!==1 ||
       !['live','halftime','overtime','paused'].includes(m.status) || busy.has(g.a) || busy.has(g.b)) continue
    // A rodada automática guarda IDs estáveis. Vínculos manuais antigos usam os nomes internos.
    const expected=[g.a,g.b]
    const actual=row.teamIds ? JSON.parse(row.teamIds) : m.teams.map(t=>teamId(teams,t.name))
    const side=expected.indexOf(actual[0])
    if(side<0 || actual[1]!==expected[1-side]) continue
    const map=pool.find(name=>mapKey(name)===mapKey(m.map))
    if(!map || (g.map && mapKey(g.map)!==mapKey(map))) continue
    busy.add(g.a)
    busy.add(g.b)
    matches.push({gameId:g.id,score:[m.score[side],m.score[1-side]],status:m.status,
      round:m.round,map,updatedAt:row.publish,expiresAt,...scoreboard(m,side,teams,g)})
  }
  return {version,matches:matches.sort((a,b)=>a.gameId-b.gameId)}
}
module.exports={draftLive}
