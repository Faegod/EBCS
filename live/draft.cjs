'use strict'
const {randomUUID} = require('node:crypto')
const archive=require('./draft-archive.cjs')
const {pool} = require('../central-maps.js')
const {check} = require('./input.cjs')
const {registration,account,avatars}=require('./draft-steam.cjs')
const {applyLog}=require('./draft-log.cjs')
const {profiles,publicStats,readStats,mapKey}=require('./draft-stats.cjs')
const {accounts}=require('./draft-sides.cjs')
const {recognize}=require('./draft-auto.cjs')
const {recover}=require('./draft-recovery.cjs')
const {finish}=require('./engine.cjs')
const {titles,teamName}=require('./draft-event.cjs')
const {bracket,ordered,configure,saveMap,validateMap,protect,mapsOf,labelFor}=require('./draft-playoffs.cjs')
const {arenas,fixtures,bindings,bindRound,pending,undoRound,syncCaptains}=require('./draft-round.cjs')

// Edição inicial. Os IDs independem de grafia, ordenação e posição na tabela.
const rosters = [
  ['GZK','Dudinho','CFM','bny','VNCZ'],
  ['JNT','guh','CHAPOLA','GUI','MEIJI'],
  ['PREMIUM','VIBI','BLOW','HALK','SEMENTE'],
  ['Wolf','Bk','Mirro','Fonseca','Trance'],
  ['landin','ntzin','Slip','mattew','ali'],
  ['Agr','skull','keshark','caramelo','KOYOTE']
]

// Agenda da organização. Cada linha preserva a ordem dos jogos e os lados A e B.
function initialGames(size=6) {
  const schedule = size===4 ? [[[1,2],[3,4]],[[1,3],[2,4]],[[1,4],[2,3]]] : [
    [[1,2],[3,4],[5,6]],
    [[1,3],[2,5],[4,6]],
    [[1,4],[2,6],[3,5]],
    [[1,5],[2,4],[3,6]],
    [[1,6],[2,3],[4,5]]
  ]
  return schedule.flatMap((pairs,r)=>pairs.map(([a,b],j)=>({
    id:r*size/2+j+1, round:r+1, a, b, map:'', arena:'', score:null, stats:[]
  })))
}

function initial() {
  const teams = rosters.map((nicks,i) => ({
    id:i+1, name:teamName(nicks[0]), players:nicks.map((nick,j)=>({id:'t'+(i+1)+'p'+(j+1),nick}))
  }))
  return {teams,games:initialGames()}
}

// Atualiza os rótulos da agenda na próxima edição, sem regravar revisões publicadas.
function agenda(row) {
  if(!row) return initial()
  const state=JSON.parse(row.data)
  for(const t of state.teams) {
    if(!state.title && t.name==='Time '+t.id && t.players.length) t.name=teamName(t.players[0].nick)
  }
  return state
}

function points(margin) { return margin>0 ? 3 : margin===0 ? 1 : 0 }

function standings(teams,finished) {
  const rows=new Map(teams.map(({id})=>[id,{
    id,played:0,wins:0,draws:0,losses:0,points:0,roundsFor:0,roundsAgainst:0,diff:0
  }]))
  for (const {a,b,score} of finished) {
    for (const [i,id] of [a,b].entries()) {
      const row=rows.get(id)
      const margin=score[i]-score[1-i]
      row.played++
      row[margin>0 ? 'wins' : margin<0 ? 'losses' : 'draws']++
      row.points+=points(margin)
      row.roundsFor+=score[i]
      row.roundsAgainst+=score[1-i]
      row.diff=row.roundsFor-row.roundsAgainst
    }
  }
  const ordered=[...rows.values()].sort((a,b)=>b.points-a.points || b.diff-a.diff)
  // Comparar o grupo todo evita ordenações contraditórias em empates circulares.
  const result=[]
  for (const group of Map.groupBy(ordered,r=>r.points+'/'+r.diff).values()) {
    const direct=new Map(group.map(r=>[r.id,0]))
    const games=finished.filter(g=>direct.has(g.a) && direct.has(g.b))
    if (games.length===group.length*(group.length-1)/2) {
      for (const {a,b,score:[x,y]} of games) {
        direct.set(a,direct.get(a)+points(x-y))
        direct.set(b,direct.get(b)+points(y-x))
      }
      group.sort((a,b)=>direct.get(b.id)-direct.get(a.id))
    }
    for (const tied of Map.groupBy(group,r=>direct.get(r.id)).values()) {
      const rank=result.length+1
      for (const row of tied) result.push({...row,rank,tied:tied.length>1})
    }
  }
  return result
}

function ranking(teams,finished) {
  const totals=new Map()
  for (const {stats} of finished) for (const {id,kills} of stats) {
    if (kills!=null) totals.set(id,(totals.get(id)??0)+kills)
  }
  const rows=teams.flatMap(team=>team.players.filter(p=>totals.has(p.id))
    .map(p=>({...p,team:team.id,kills:totals.get(p.id)})))
  rows.sort((a,b)=>b.kills-a.kills || a.nick.localeCompare(b.nick,'pt-BR'))
  rows.forEach((p,i)=>{p.rank=rows[i-1]?.kills===p.kills ? rows[i-1].rank : i+1})
  return rows
}

// Consultar a Steam fora das transações e das leituras públicas. A imagem fica
// vinculada à conta, nunca à vaga da equipe nem à grafia do nick.
async function refreshAvatars(store,owner,request) {
  const row=store.get('SELECT data FROM draft_revisions WHERE owner=? ORDER BY version DESC LIMIT 1',owner)
  const {teams}=agenda(row)
  const ids=Object.values(accounts(store,owner,teams))
  for(const team of teams) for(const p of team.players) {
    if(p.steamUrl && !p.avatar) ids.push(account(p))
  }
  const photos=await avatars(ids,request)
  if(!photos.size || !store.db.isOpen) return
  store.tx(()=>{
    for(const [steam,avatar] of photos) {
      store.run('INSERT INTO draft_avatars(owner,steam,avatar) VALUES (?,?,?) '+
        'ON CONFLICT(owner,steam) DO UPDATE SET avatar=excluded.avatar WHERE avatar<>excluded.avatar',
        owner,steam,avatar)
    }
  })
}

// Mesma projeção para API, rede local e exportação. Nenhuma revisão privada sai daqui.
function publicDraft(store,owner,includeArchive=true) {
  const row=store.get('SELECT version,at,data FROM draft_revisions WHERE owner=? ORDER BY version DESC LIMIT 1',owner)
  const state=row ? JSON.parse(row.data) : initial()
  const teams=state.teams.map(({id,name,logo,players})=>({id,name,...(logo && {logo}),players:players.map(p=>({id:p.id,nick:p.nick,...registration(p)}))}))
  const games=state.games.map(({id,round,a,b,map,arena,score,stats})=>({
    id,round,a,b,map,arena,score,stats:score ? stats.map(publicStats) : []
  }))
  const finished=games.filter(g=>g.score)
  const rows=standings(teams,finished)
  const playoffs=bracket(state,rows,true)
  for(const g of mapsOf(playoffs)) g.stats=g.stats.map(publicStats)
  finished.push(...mapsOf(playoffs).filter(g=>g.score))
  const ranks=ranking(teams,finished)
  const players=profiles(teams,finished,ranks)
  const photos=new Map(store.db.prepare('SELECT steam,avatar FROM draft_avatars WHERE owner=?')
    .all(owner).map(row=>[row.steam,row.avatar]))
  const captains=accounts(store,owner,teams)
  const byPlayer=new Map(teams.map(t=>[t.players[0]?.id,captains[t.id]]))
  for(const player of players) {
    const photo=photos.get(account(player) || byPlayer.get(player.id))
    if(!player.avatar && photo) player.avatar=photo
  }
  const past=includeArchive ? archive.editions(store,owner,false,false) : null
  const snapshot={...(past?.editions.length && {archive:past}),...eventFields(state),version:row?.version??0,updatedAt:row?.at??null,teams,games,standings:ordered(rows,playoffs),playoffs,
    ranking:ranks,players}
  if(includeArchive && finished.length) archive.replays(store,owner,snapshot,state.files)
  return snapshot
}

function label(value,field,max=40,optional=false) {
  check(typeof value==='string' && value.length<=max && (optional || value.trim()) &&
    !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(value),'Confira o campo '+field+'.')
  return value.trim()
}

function unique(names,message) {
  check(new Set(names.map(s=>s.normalize('NFC').toLocaleLowerCase('pt-BR'))).size===names.length,message)
}

function eventFields(state) {
  const {title,kind,date}=state
  return title ? {title,kind,date} : {}
}

function logoPath(value) {
  check(typeof value==='string' && /^(?:assets\/draft|times)\/[1-6]\.jpg$/.test(value),'Selecione um escudo da EBCS.')
  return value
}

function competition(body) {
  const title=label(body.title,'nome da competição',80)
  const {kind='campeonato',date}=body
  check(['mix','campeonato'].includes(kind),'Escolha campeonato ou mix.')
  check(typeof date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().startsWith(date),'Confira a data da competição.')
  check(Array.isArray(body.teams) && [4,6].includes(body.teams.length),'Escolha quatro ou seis equipes.')
  const teams=body.teams.map((team,index)=>{
    const name=label(team?.name,'nome da equipe')
    check(Array.isArray(team.players) && team.players.length===5,'Selecione cinco jogadores em '+name+'.')
    const players=team.players.map(p=>{
      const nick=label(p?.nick,'nick')
      check(p.steamUrl,'Informe a Steam de '+nick+'.')
      return {id:randomUUID(),nick,...registration(p)}
    })
    unique(players.map(p=>p.nick),'Use nicks distintos na equipe.')
    return {id:index+1,name,logo:logoPath(team.logo??'times/'+(index+1)+'.jpg'),players}
  })
  unique(teams.map(t=>t.name),'Já existe uma equipe com esse nome.')
  unique(teams.flatMap(t=>t.players.map(p=>p.steamUrl)),'Cada conta Steam só pode ocupar uma vaga.')
  const state={title,kind,date,teams,games:initialGames(teams.length)}
  if(body.maps) editMaps(state,body)
  const {semis=1,final=3}=body
  if(semis!==1 || final!==3) configure(state,{semis,final},currentBracket(state))
  return state
}

function editTeam({teams,games,bracket,title},body) {
  const team=teams.find(t=>t.id===body.id)
  check(team,'Equipe inválida.')
  let name=label(body.name,'nome da equipe')
  check(Array.isArray(body.players) && body.players.length<=5,'Use até cinco jogadores por time.')
  const players=body.players.map(p=>{
    const nick=label(p?.nick,'nick')
    check(p.id==null || team.players.some(q=>q.id===p.id),'Jogador de outra equipe ou desconhecido.')
    return {id:p.id??randomUUID(),nick,...registration(p,team.players.find(old=>old.id===p.id))}
  })
  if(title) {
    check(players.length===5 && players.every(p=>p.steamUrl),'Cada equipe precisa de cinco jogadores com Steam.')
    for(const p of players) {
      const old=team.players.find(q=>q.id===p.id)
      if(old && old.steamUrl!==p.steamUrl)
        check(!games.concat(Object.values(bracket?.maps || {})).some(g=>g.stats.some(s=>s.id===p.id)),
          'Não é possível transferir estatísticas para outra conta Steam.')
    }
  }
  if(body.logo!==undefined) team.logo=logoPath(body.logo)
  unique(players.map(p=>p.id),'Jogador repetido.')
  unique(players.map(p=>p.nick),'Use nicks distintos na equipe.')
  for (const p of team.players) {
    if (!players.some(q=>q.id===p.id)) {
      check(!games.concat(Object.values(bracket?.maps || {})).some(g=>g.stats.some(s=>s.id===p.id)),
        'Retire as estatísticas de '+p.nick+' antes de remover o jogador.')
    }
  }
  if (!title && players.length && team.players.length && name===teamName(team.players[0].nick) && name===team.name)
    name=label(teamName(players[0].nick),'nome da equipe')
  const description='Elenco de '+team.name+(name===team.name?'':' → '+name)
  Object.assign(team,{name,players})
  unique(teams.map(t=>t.name),'Já existe uma equipe com esse nome.')
  return description
}

function validateScore(score) {
  if (score===null) return
  check(Array.isArray(score) && score.length===2 &&
    score.every(n=>Number.isInteger(n) && n>=0) &&
    (Math.max(...score)===13 && Math.min(...score)<=11 || score.every(n=>n===12)),
    'Use 13 a 0–11, empate em 12 a 12 ou deixe o placar em branco.')
}

function editGame({teams,games},body,binding) {
  const g=games.find(game=>game.id===body.id)
  const {a,b,round,score}=body
  check(g && g.round===round && a!==b && [g.a,g.b].includes(a) && [g.a,g.b].includes(b),
    'Confronto inválido. Use a troca de equipes ou de rodadas.')
  const left=teams.find(t=>t.id===a)
  const right=teams.find(t=>t.id===b)
  validateScore(score)
  const stats=readStats(body,[...left.players,...right.players],g.stats,binding)
  const arena=label(body.arena,'arena',40,true)
  const map=label(body.map,'mapa',40,true)
  const result=score ? score.join(' × ') : g.score ? 'placar removido' : 'agenda e estatísticas'
  Object.assign(g,{a,b,map,arena,score,stats})
  return left.name+' × '+right.name+' · '+result
}

// A posição na lista é a rodada atual, mesmo depois de uma troca de rodadas.
// null preserva os mapas individuais. Apenas uma escolha explícita os substitui.
function editMaps({games,teams},{maps}) {
  check(Array.isArray(maps) && maps.length===teams.length-1,'Envie um mapa para cada rodada.')
  const changes=[]
  for (const [index,map] of maps.entries()) {
    if (map===null) continue
    const round=index+1
    check(map==='' || pool.includes(map),'Mapa inválido para a '+round+'ª rodada.')
    const fixtures=games.filter(g=>g.round===round)
    if (fixtures.every(g=>g.map===map)) continue
    check(!fixtures.some(g=>g.score || g.stats.length),
      'A '+round+'ª rodada já tem placar ou estatísticas. Corrija o mapa no jogo individual.')
    for (const g of fixtures) g.map=map
    changes.push(round+'ª '+(map||'sem mapa'))
  }
  return 'Mapas · '+changes.join(' · ')
}

function swap({games,teams},{first,second,action}) {
  const byTeam=action==='swapTeams'
  const limit=byTeam ? teams.length : teams.length-1
  const chosen=[first,second]
  check(first!==second && chosen.every(n=>Number.isInteger(n) && n>=1 && n<=limit),
    'Escolha duas opções diferentes.')
  const swapId=id=>id===first?second:id===second?first:id
  for (const g of games) {
    if (!byTeam && !chosen.includes(g.round)) continue
    check(!g.score && !g.stats.length,'Já existem placares ou estatísticas na agenda selecionada.')
    if (byTeam) {
      g.a=swapId(g.a)
      g.b=swapId(g.b)
    } else g.round=swapId(g.round)
  }
  return byTeam ? 'Troca na agenda de '+teams[first-1].name+' e '+teams[second-1].name :
    'Troca das rodadas '+first+' e '+second
}

function currentBracket(state) {
  return bracket(state,standings(state.teams,state.games.filter(g=>g.score)))
}

function editPlayoff(state,playoffs,body,bind,binding) {
  const g=mapsOf(playoffs).find(item=>item.id===body.id)
  check(g,'Mapa fora do formato atual ou série já decidida.')
  if(body.action==='bindPlayoff'){
    check(g.available && !g.score,'Aguarde as equipes e a conclusão do mapa anterior.')
    bind(g)
    saveMap(state,g)
    return labelFor(g)+' · '+g.arena
  }
  const {score}=body
  validateMap(score)
  const players=state.teams.filter(t=>t.id===g.a || t.id===g.b).flatMap(t=>t.players)
  const stats=readStats(body,players,g.stats,binding)
  check(g.available || (!score && !stats.length),'Defina as equipes e encerre o mapa anterior antes de lançar os resultados.')
  const arena=label(body.arena,'arena',40,true), map=label(body.map,'mapa',40,true)
  const result=score ? score.join(' × ') : g.score ? 'placar removido' : 'agenda e estatísticas'
  saveMap(state,{...g,map,arena,score,stats})
  return labelFor(g)+' · '+result
}

// Cada revisão contém uma única edição do torneio. O ponteiro anterior permite
// desfazer várias vezes mantendo o histórico e a versão de concorrência crescentes.
class Draft {
  constructor(store,eventOnly=false) {
    this.store=store
    store.draft=this
    this.eventOnly=eventOnly
    archive.schema(store)
    store.db.exec('CREATE TABLE IF NOT EXISTS draft_captains ('+
      'owner TEXT NOT NULL, player TEXT NOT NULL, steam TEXT NOT NULL, PRIMARY KEY(owner,player), UNIQUE(owner,steam))')
    store.db.exec('CREATE TABLE IF NOT EXISTS draft_avatars ('+
      'owner TEXT NOT NULL, steam TEXT NOT NULL, avatar TEXT NOT NULL, PRIMARY KEY(owner,steam))')
    store.db.exec('CREATE TABLE IF NOT EXISTS draft_revisions ('+
      'owner TEXT NOT NULL, version INTEGER NOT NULL, active INTEGER NOT NULL, previous INTEGER, at INTEGER NOT NULL, '+
      'description TEXT NOT NULL, reason TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(owner,version))')
    this.closing=new Map()
    store.tx(()=>{
      const rows=store.db.prepare(`SELECT data FROM matches WHERE json_type(data,'$.draft')='object'
        AND json_extract(data,'$.archived') IS NULL AND json_extract(data,'$.draft.resultVersion') IS NULL`).all()
      for(const row of rows) {
        const m=JSON.parse(row.data)
        if(m.draft.playoff) continue
        if(m.state.regulation && m.state.status!=='finished') this.schedule(m,m.updatedAt)
        else if(['finished','interrupted','overtime'].includes(m.state.status) ||
          Math.max(...m.state.score)>=13 || m.state.score.every(n=>n===12)) recover(this,m)
      }
    })
  }

  // O ponto já congelou o combate. Se não chegar a tabela final ou o
  // Game Over, o próprio receptor encerra o jogo após a janela de entrega.
  schedule(m,now) {
    if(m.state.status==='finished') this.closing.delete(m.id)
    else if(m.state.regulation && !this.closing.has(m.id)) this.closing.set(m.id,{due:now+3000,limit:now+30000})
  }

  tick(now) {
    for(const [id,window] of this.closing) {
      if(now<window.due) continue
      this.store.tx(()=>{
        const row=this.store.get('SELECT data FROM matches WHERE id=?',id)
        const m=row && JSON.parse(row.data)
        if(!m?.state.regulation || m.state.status==='finished') return
        if(m.state.block!=null || m.state.partial) {
          if(now<window.limit) {
            window.due=Math.min(window.limit,now+1000)
            return
          }
          m.draft.resultIssue='Tabela final incompleta. Confira o log da arena.'
        }
        finish(m.state)
        this.store.publish(m,m.updatedAt)
        this.finalize(m)
      })
      if(window.due<=now) this.closing.delete(id)
    }
  }
  read(owner,body,logEntry) {
    return this.store.tx(()=>this.readLocked(owner,body,logEntry))
  }

  roster(owner) {
    const row=this.store.get('SELECT data FROM draft_revisions WHERE owner=? ORDER BY version DESC LIMIT 1',owner)
    return require('./draft-auto.cjs').roster(this.store,owner,agenda(row).teams)
  }

  groupsPending(owner) {
    const row=this.store.get('SELECT data FROM draft_revisions WHERE owner=? ORDER BY version DESC LIMIT 1',owner)
    return !row || agenda(row).games.some(g=>!g.score)
  }

  record(owner,version,active,previous,description,reason,state) {
    this.store.run('INSERT INTO draft_revisions(owner,version,active,previous,at,description,reason,data) VALUES (?,?,?,?,?,?,?,?)',
      owner,version,active,previous,Date.now(),description,reason,JSON.stringify(state))
  }

  // Exclusivo da recepção autenticada, dentro da transação que grava o lote.
  // A API do painel não aceita uma ação que forneça uma identificação pronta.
  discover(s,now) {
    const store=this.store
    const row=store.get('SELECT * FROM draft_revisions WHERE owner=? ORDER BY version DESC LIMIT 1',s.owner)
    const state=agenda(row)
    const version=(row?.version??0)+1
    store.db.exec('SAVEPOINT draft_discovery')
    try {
      const result=recognize(store,s,state,currentBracket(state),version,now)
      if(result.game) this.record(s.owner,version,version,row?.active??0,
        'Identificação automática · Jogo '+result.game.id+' · '+s.name+' · '+result.game.map,'',state)
      return result
    } catch(error) {
      store.db.exec('ROLLBACK TO draft_discovery')
      if(![400,409].includes(error.status)) throw error
      return {issue:error.message}
    } finally {
      store.db.exec('RELEASE draft_discovery')
    }
  }

  // A recepção do último lote já abriu a transação e gravou o mapa encerrado.
  // Uma súmula que exigir revisão não pode descartar o log ou prender a arena.
  finalize(m) {
    if(!m.draft || m.state.status!=='finished' || m.config.mode!=='live' ||
       !titles.includes(m.config.championship) || m.draft.resultVersion || m.draft.resultIssue) return
    const store=this.store
    store.db.exec('SAVEPOINT draft_result')
    try {
      const state=this.readLocked(m.owner)
      const g=state.games.concat(mapsOf(state.playoffs)).find(g=>m.config.reference==='Jogo '+g.id)
      const b=state.bindings.find(b=>b.gameId===g?.id)
      const historical=m.draft.recovered && !m.serverId
      check(g && b?.automatic && (historical || m.serverId===m.draft.serverId) && m.config.format===1 &&
        m.draft.teams[0]===g.a && m.draft.teams[1]===g.b && (!g.series || g.available),
        'Confira o vínculo do confronto e a arena.')
      check(!g.score && !g.stats.length,'A súmula já tinha dados. Confira o resultado manual.')
      check(b.identified,'Os lados não foram identificados. Confira o placar e as equipes.')
      const {ct,score,finalReport}=m.state
      check([m.state.map,m.initial.map,finalReport?.map??g.map].every(map=>mapKey(map)===mapKey(g.map)),
        'O mapa do servidor diverge da agenda.')
      check(!finalReport || (finalReport.ct===score[ct] && finalReport.tr===score[1-ct]),
        'O placar final do servidor diverge dos rounds. Confira a súmula.')
      const saved=this.readLocked(m.owner,{...g,version:state.version,action:g.series?'playoff':'game',
        score:b.score,stats:[],importStats:!!b.stats.length,
        reason:(m.draft.recovered?'Recuperação automática':'Encerramento automático')+' · Jogo '+g.id})
      m.draft.resultVersion=saved.version
    } catch(error) {
      store.db.exec('ROLLBACK TO draft_result')
      if(![400,409].includes(error.status)) throw error
      m.draft.resultIssue=error.message
    } finally {
      store.db.exec('RELEASE draft_result')
    }
    store.save(m)
  }

  readLocked(owner,body,logEntry) {
    const store=this.store
    const row=store.get('SELECT * FROM draft_revisions WHERE owner=? ORDER BY version DESC LIMIT 1',owner)
    let version=row?.version??0
    let active=row?.active??0
    let previous=row?.previous??null
    let state=agenda(row)
    if (body!==undefined) {
      const previousState=JSON.stringify(state)
      const before=currentBracket(state)
      const priorGames=state.games.concat(mapsOf(before)).map(g=>({...g}))
      check(body && body.version===version,'O campeonato mudou em outra aba. Atualize antes de editar.',409)
      const fromLog=body.action==='importLog'
      if(fromLog) body=applyLog(store,owner,state,priorGames.find(g=>g.id===body.id),logEntry,version)
      const binding=['bindRound','bindPlayoff'].includes(body.action)
      const source=fromLog ? logEntry.source : body.importStats && bindings(fixtures(store,owner),{teams:state.teams,games:priorGames},accounts(store,owner,state.teams))
        .find(b=>b.gameId===body.id)
      const reason=label(body.reason??'','motivo',200,true)
      let description
      if (body.action==='competition') {
        state=competition(body)
        archive.archive(store,owner)
        description='Nova competição · '+state.title
        previous=null
        active=version+1
      } else if (body.action==='undo') {
        check(previous!==null,'Nenhuma alteração para desfazer.')
        undoRound(store,owner,pending(store,fixtures(store,owner),active))
        active=previous
        const prior=active ? store.get('SELECT data,previous FROM draft_revisions WHERE owner=? AND version=?',owner,active) : null
        state=agenda(prior)
        previous=prior?.previous??null
        description='Restaurada a versão '+(row.previous || 'inicial')
      } else {
        previous=active
        active=version+1
        switch (body.action) {
          case 'formats':
          case 'seeds': description=configure(state,body,before); break
          case 'playoff':
          case 'bindPlayoff': description=editPlayoff(state,before,body,g=>
            bindRound(store,owner,state,{games:[body]},version+1,this.eventOnly,g),source); break
          case 'bindRound': description=bindRound(store,owner,state,body,version+1,this.eventOnly); break
          case 'team': {
            const roster=state.teams.find(t=>t.id===body.id)?.players
            description=editTeam(state,body)
            if(state.title && fixtures(store,owner).some(m=>m.draft?.teams.includes(body.id))) {
              const next=state.teams.find(t=>t.id===body.id).players
              check(roster.every(p=>next.some(q=>q.id===p.id && q.steamUrl===p.steamUrl)),
                'Equipe já vinculada a uma partida. Preserve as contas Steam dos titulares.',409)
            }
            break
          }
          case 'game': description=editGame(state,body,source); break
          case 'maps': description=editMaps(state,body); break
          case 'swapTeams':
          case 'swap': description=swap(state,body); break
          default: check(false,'Ação do campeonato inválida.')
        }
        if(fromLog) description='Importação .log · '+description
        const after=currentBracket(state)
        if(state.bracket?.order && !after.resolved) delete state.bracket.order
        protect(before,after)
        if(!binding)
          check(JSON.stringify(state)!==previousState,'Não há alterações para salvar.')
      }
      if(body.action==='team' || body.action==='undo') {
        const captains=accounts(store,owner,state.teams)
        const ids=state.teams.flatMap(t=>[captains[t.id],...t.players.slice(1).map(account)]).filter(Boolean)
        check(new Set(ids).size===ids.length,'Esse perfil Steam já está vinculado a outro jogador.')
      }
      if(row && !binding) {
        const nextGames=state.games.concat(mapsOf(currentBracket(state)))
        for(const m of fixtures(store,owner)) {
          if(!m.draft) continue
          const prior=priorGames.find(g=>m.config.reference==='Jogo '+g.id)
          const next=nextGames.find(g=>g.id===prior?.id)
          check(prior && next && (!next.series || next.available),'O mapa já está vinculado a uma arena. Confira o mata-mata.')
          const correction=m.state.status==='finished' && ['game','playoff','undo'].includes(body.action)
          const fixed=correction ? ['round','a','b'] : ['round','a','b','map','arena']
          check(fixed.every(k=>next[k]===prior[k]),
            'Este jogo está vinculado. Confira a rodada em Ao vivo antes de mudar a agenda.')
          if(body.action==='team' || body.action==='undo') syncCaptains(store,m,state)
        }
      }
      version++
      this.record(owner,version,active,previous,description,reason,state)
    }
    const history=store.db.prepare('SELECT version,at,description,reason FROM draft_revisions WHERE owner=? ORDER BY version DESC LIMIT 50').all(owner)
    const finished=state.games.filter(g=>g.score)
    const undoDescription=active ? store.get('SELECT description FROM draft_revisions WHERE owner=? AND version=?',owner,active).description : ''
    const matches=fixtures(store,owner)
    const playoffs=currentBracket(state)
    const maps=mapsOf(playoffs)
    const played=finished.concat(maps.filter(g=>g.score))
    const ranks=ranking(state.teams,played)
    return {...eventFields(state),teams:state.teams,games:state.games,playoffs,version,history,canUndo:previous!==null && !!pending(store,matches,active),undoDescription,
      arenas:arenas(store,owner,this.eventOnly),bindings:bindings(matches,{...state,games:state.games.concat(maps)},accounts(store,owner,state.teams)),
      standings:ordered(playoffs.rawStandings,playoffs),ranking:ranks,players:profiles(state.teams,played,ranks)}
  }
}
module.exports={Draft,publicDraft,refreshAvatars,initialGames}
