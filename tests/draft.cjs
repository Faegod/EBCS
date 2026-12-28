'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {randomUUID}=require('node:crypto')
const {mkdtempSync,rmSync}=require('node:fs')
const {tmpdir}=require('node:os')
const {join}=require('node:path')
const {service}=require('../live/server.cjs')
const {Store}=require('../live/store.cjs')
const {Draft}=require('../live/draft.cjs')

function setup(t) {
  const store=new Store(':memory:',90000,true)
  t.after(()=>store.db.close())
  const draft=new Draft(store)
  const read=()=>draft.read('local')
  const edit=body=>draft.read('local',{version:read().version,...body})
  function play(a,b,x,y,stats=[]) {
    const g=read().games.find(g=>g.a===a && g.b===b || g.a===b && g.b===a)
    return edit({action:'game',...g,a,b,score:[x,y],stats})
  }
  return {read,edit,play}
}

test('Draft inicia com 30 inscritos reais, todos contra todos, sem resultados',t=>{
  const {read,edit}=setup(t)
  const {teams,games,ranking,standings}=read()
  const players=teams.flatMap(team=>team.players)
  assert.deepEqual(teams.map(t=>t.name),['Time GZK','Time JNT','Time PREMIUM','Time WOLF','Time LANDIN','Time AGR'])
  assert.equal(new Set(players.map(p=>p.id)).size,30)
  assert.equal(players.map(p=>p.nick).join(' '),
    'GZK Dudinho CFM bny VNCZ JNT guh CHAPOLA GUI MEIJI PREMIUM VIBI BLOW HALK SEMENTE Wolf Bk Mirro Fonseca Trance landin ntzin Slip mattew ali Agr skull keshark caramelo KOYOTE')
  assert.deepEqual(games.map(({id,round,a,b})=>[id,round,a,b]),[
    [1,1,1,2], [2,1,3,4], [3,1,5,6],
    [4,2,1,3], [5,2,2,5], [6,2,4,6],
    [7,3,1,4], [8,3,2,6], [9,3,3,5],
    [10,4,1,5], [11,4,2,4], [12,4,3,6],
    [13,5,1,6], [14,5,2,3], [15,5,4,5]
  ])
  assert.equal(new Set(games.map(g=>[g.a,g.b].sort().join('/'))).size,15)
  assert.ok(games.every(g=>g.score===null && !g.stats.length))
  assert.deepEqual(ranking,[])
  assert.ok(standings.every(r=>r.played===0 && r.tied))
  const swapped=edit({action:'swapTeams',first:1,second:2})
  assert.equal(swapped.games[0].a,2)
  const next=edit({action:'swap',first:1,second:5})
  assert.equal(next.games[0].round,5)
  for (const round of Map.groupBy(next.games,g=>g.round).values()) {
    assert.equal(new Set(round.flatMap(g=>[g.a,g.b])).size,6)
  }
  assert.equal(edit({action:'undo'}).undoDescription,swapped.history[0].description)
  assert.deepEqual(edit({action:'undo'}).games,games)
  assert.throws(()=>edit({action:'undo'}),/desfazer/)
})

test('Rounds pró e contra por equipe respeitam lados, empates, correções e retirada do placar',t=>{
  const {read,edit,play}=setup(t)
  const rounds=id=>{
    const {roundsFor,roundsAgainst,diff}=read().standings.find(row=>row.id===id)
    return [roundsFor,roundsAgainst,diff]
  }
  assert.deepEqual(rounds(1),[0,0,0])
  play(2,1,7,13)
  play(1,3,12,12)
  assert.deepEqual(rounds(1),[25,19,6])
  assert.deepEqual(rounds(2),[7,13,-6])
  assert.deepEqual(rounds(3),[12,12,0])
  play(2,1,13,0)
  assert.deepEqual(rounds(1),[12,25,-13])
  edit({action:'game',...read().games[0],score:null})
  assert.deepEqual(rounds(1),[12,12,0])
  assert.deepEqual(rounds(2),[0,0,0])
  edit({action:'undo'})
  assert.deepEqual(rounds(2),[13,0,13])
})

test('3/1/0, saldo, confronto direto mesmo contra ordem numérica, empate múltiplo e pendência',t=>{
  const {play,read}=setup(t)
  play(2,1,13,11)
  play(1,3,13,9)
  let rows=read().standings
  assert.equal(rows[0].id,2)
  assert.equal(rows[1].id,1)
  assert.equal(rows[0].diff,2)
  assert.equal(rows[1].points,3)
  play(1,3,13,11)
  play(3,2,13,11)
  rows=read().standings
  assert.ok(rows.slice(0,3).every(r=>r.tied && r.rank===1 && r.diff===0 && r.points===3))
  play(4,5,12,12)
  assert.ok(read().standings.slice(3,5).every(r=>r.rank===4 && r.tied && r.points===1))
  const result=play(6,4,12,12)
  assert.equal(result.standings.find(r=>r.id===6).rank,5)
  assert.equal(result.standings.find(r=>r.id===5).rank,5)
})

test('Minitabela completa separa três equipes pelos pontos dos confrontos diretos',t=>{
  const {play}=setup(t)
  play(3,2,13,11)
  play(3,1,13,11)
  play(2,1,13,11)
  play(1,4,13,11)
  play(1,5,13,11)
  play(2,4,13,11)
  play(2,5,11,13)
  play(3,4,11,13)
  const {standings}=play(3,6,11,13)
  assert.deepEqual(standings.slice(0,3).map(r=>[r.id,r.points,r.diff,r.rank]),[[3,6,0,1],[2,6,0,2],[1,6,0,3]])
})

test('Súmulas, identidade, ranking com empates e zero explícito, correção e reversão',t=>{
  const {read,play,edit}=setup(t)
  const team=read().teams[0]
  const [p,q,r]=team.players
  const stats=[{id:p.id,kills:7},{id:q.id,kills:7},{id:r.id,kills:0}]
  const g=read().games.find(g=>g.a===1 && g.b===6)
  edit({action:'game',...g,stats})
  assert.equal(read().ranking.length,0)
  assert.throws(()=>edit({action:'team',...team,players:team.players.slice(1)}),/estatísticas/)
  assert.throws(()=>play(1,2,13,10,[{id:p.id,kills:2,hs:3}]),/HS/)
  assert.throws(()=>play(1,2,13,10,[{id:p.id,kills:-1}]),/inteiros/)
  assert.throws(()=>play(1,2,13,10,[{id:'x',kills:1}]),/fora/)
  assert.throws(()=>play(1,2,13,10,[stats[0],stats[0]]),/repetido/)
  const {ranking}=play(1,6,12,12,stats)
  assert.deepEqual(ranking.map(r=>r.rank),[1,1,3])
  play(1,2,13,9,[{id:p.id,kills:1}])
  assert.equal(read().ranking[0].kills,8)
  const revised=play(1,2,11,13,[{id:p.id,kills:3}])
  assert.equal(revised.ranking[0].kills,10)
  assert.equal(revised.standings.find(r=>r.id===1).points,1)
  const after=edit({action:'game',...revised.games.find(game=>game.id===g.id),score:null})
  assert.equal(after.ranking[0].kills,3)
  assert.equal(edit({action:'undo'}).ranking[0].kills,10)
  const players=team.players.map(old=>old===p?{...p,nick:'GZK novo'}:old)
  assert.equal(edit({action:'team',...team,players}).ranking[0].nick,'GZK novo')
  assert.throws(()=>edit({action:'swap',first:1,second:2}),/placares/)
  assert.throws(()=>edit({action:'swapTeams',first:5,second:6}),/placares/)
})

test('Recusa placares incompletos, equipes trocadas, formulários inválidos e gravação desatualizada',t=>{
  const {edit,read}=setup(t)
  const g=read().games[0]
  for (const score of [[13,12],[0,0],[14,5],[5,12],[13,-1],[13,1.5],['13',2],[]]) {
    assert.throws(()=>edit({action:'game',...g,score}),/13 a/)
  }
  assert.throws(()=>edit({action:'game',...g,a:3}),/Confronto/)
  const team=read().teams[0]
  assert.throws(()=>edit({action:'team',...team,name:'time jnt'}),/existe/)
  assert.throws(()=>edit({action:'team',...team,players:[null]}),/nick/)
  assert.equal(read().version,0)
  const state=edit({action:'team',...team,players:team.players.slice(0,4)})
  const add=edit({action:'team',...team,players:[...state.teams[0].players,{nick:'Novo'}]})
  assert.notEqual(add.teams[0].players[4].id,team.players[4].id)
  assert.throws(()=>edit({action:'undo',version:1}),e=>e.status===409)
})

test('Mapas por rodada respeitam a agenda atual e podem ser reordenados e desfeitos sem mover partidas',t=>{
  const {read,edit}=setup(t)
  edit({action:'game',...read().games[0],arena:'Glacon',map:'Mapa individual'})
  const {games}=edit({action:'swap',first:1,second:3})
  const maps=['Dust II','Inferno',null,'Ancient','Mirage']
  const first=edit({action:'maps',maps})
  assert.deepEqual(first.games,games.map(g=>({...g,map:maps[g.round-1]??g.map})))
  assert.equal(first.history[0].description,'Mapas · 1ª Dust II · 2ª Inferno · 4ª Ancient · 5ª Mirage')
  const next=edit({action:'maps',maps:['Inferno','Dust II','Nuke','',null]})
  const byRound=round=>next.games.filter(g=>g.round===round).map(g=>g.map)
  for (const [i,name] of ['Inferno','Dust II','Nuke','','Mirage'].entries()) {
    assert.deepEqual(byRound(i+1),Array(3).fill(name))
  }
  assert.deepEqual(next.games.map(g=>({...g,map:''})),games.map(g=>({...g,map:''})))
  assert.deepEqual(edit({action:'undo'}).games,first.games)
  assert.deepEqual(edit({action:'undo'}).games,games)
})

test('Mapas em lote respeitam estatísticas e resultados e rejeitam pedidos inválidos sem salvar parcialmente',t=>{
  const {edit,read,play}=setup(t)
  const state=read()
  const game=state.games[6]
  edit({action:'game',...game,map:'Cache',stats:[{id:state.teams[0].players[0].id,kills:0}]})
  play(1,2,12,12)
  const before=read()
  for (const maps of [undefined,{},[],['Nuke'],['Nuke','Inexistente',null,null,null],
    [null,null,'Ancient',null,null],['Nuke',null,null,null,'Anubis'],[null,null,'',null,null]]) {
    assert.throws(()=>edit({action:'maps',maps}),e=>e.status===400)
    assert.deepEqual(read(),before)
  }
  const after=edit({action:'maps',maps:[null,'Anubis',null,'Cache','Anubis']})
  assert.deepEqual(after.games[6],before.games[6])
  assert.deepEqual(after.standings,before.standings)
  assert.deepEqual(after.ranking,before.ranking)
})

test('Admin HTTP persiste em SQLite, separa organizações, rejeita chave ausente e não altera o Live',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'ebcs-draft-'))
  const admins={one:randomUUID(),two:randomUUID()}
  let server,base
  async function start() {
    server=service({db:join(folder,'teste.sqlite'),admins}).server
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    base='http://127.0.0.1:'+server.address().port
  }
  const stop=()=>new Promise(resolve=>server.close(resolve))
  await start()
  t.after(async()=>{await stop();rmSync(folder,{recursive:true,force:true})})
  async function call(key,data,status=200,path='/api/original/draft/admin') {
    const r=await fetch(base+path,{method:data?'POST':'GET',headers:key?{Authorization:'Bearer '+key}:{},body:data?JSON.stringify(data):undefined})
    assert.equal(r.status,status)
    return r.json()
  }
  await call(null,null,401)
  await call('admin',{action:'undo'},401)
  await call(admins.one,null,404,'/api/draft/admin')
  const empty=await call(admins.one)
  const change={...empty.games[0],action:'game',arena:'Glacon',map:'Mirage',reason:'Conferência',version:0}
  await call(admins.one,change)
  await call(admins.one,change,409)
  await call(admins.one,{action:'maps',version:1,maps:[null,'Ancient','Mirage','Cache','Nuke']})
  await stop()
  await start()
  const saved=await call(admins.one)
  assert.equal(saved.games[0].arena,'Glacon')
  assert.equal(saved.games[0].map,'Mirage')
  assert.equal(saved.games[3].map,'Ancient')
  assert.equal(saved.history[1].reason,change.reason)
  assert.equal((await call(admins.two)).version,0)
  assert.deepEqual(await call(null,null,200,'/api/original/live'),{matches:[]})
  assert.equal((await call(admins.one,{action:'undo',version:2})).games[3].map,'')
  assert.equal((await call(admins.one,{action:'undo',version:3})).games[0].arena,'')
})
