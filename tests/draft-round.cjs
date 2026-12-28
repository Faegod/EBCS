'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {Store}=require('../live/store.cjs')
const {Draft,publicDraft}=require('../live/draft.cjs')
const {draftLive}=require('../live/draft-live.cjs')
const {hash}=require('../live/input.cjs')
const {fields,game,start,matchStart,frag,win,over}=require('./helpers/cs2.cjs')

function setup(t,path=':memory:') {
  const store=new Store(path,90000,true)
  t.after(()=>{if(store.db.isOpen) store.db.close()})
  const draft=new Draft(store)
  const owner='qa'
  const create=(i,user=owner)=>{
    const id=store.action(user,{...fields,name:'Arena '+i,port:27015+i}).id
    const {token}=store.action(user,{action:'rotate',id})
    return {id,token}
  }
  const servers=[create(1),create(2),create(3)]
  const read=body=>draft.read(owner,body)
  const row=round=>({action:'bindRound',round,version:read().version,
    games:read().games.filter(g=>g.round===round).map(({id},i)=>({id,serverId:servers[i].id,ct:i%2,map:'Mirage'}))})
  const emit=(i,log)=>{
    const digest=hash(servers[i].token)
    store.receive(digest,log,'',store.authenticate(digest).matchId)
  }
  return {store,owner,read,servers,create,row,emit}
}

test('BootCamp reconhece a agenda numérica sem inverter o placar nem duplicar o jogo antigo',t=>{
  const {store,owner,read,emit,servers}=setup(t)
  const {teams,games}=read()
  for(const t of teams) t.name='Time '+t.id
  store.run('INSERT INTO draft_revisions(owner,version,active,at,description,reason,data) VALUES (?,1,1,0,?,?,?)',
    owner,'Agenda inicial','',JSON.stringify({teams,games}))
  assert.equal(read().teams[5].name,'Time AGR')
  assert.equal(publicDraft(store,owner).teams[5].name,'Time 6')
  const match={...game,serverId:servers[0].id,reference:'Jogo 1',championship:'BootCamp Natalino',
    teams:[{name:'Time JNT'},{name:'Time GZK'}]}
  store.action(owner,match)
  emit(0,[start,'World triggered "Round_Start"',win].join('\n'))
  assert.deepEqual(draftLive(store,owner).matches[0].score,[0,1])
  assert.deepEqual(read().bindings[0].score,[0,1])
  assert.throws(()=>store.action(owner,{...match,championship:'Draft EBCS',serverId:servers[1].id}),/já cadastrado/)
  const updated=read({action:'maps',version:1,maps:['Mirage','','','','']})
  assert.equal(publicDraft(store,owner).teams[5].name,'Time AGR')
  assert.deepEqual(updated.teams.map(t=>t.players),teams.map(t=>t.players))
})

test('Vínculo da rodada respeita trocas, capitães, lados, escudos, versão e projeção pública',t=>{
  const {store,read,row,owner,emit,servers}=setup(t)
  const first=read().teams[0]
  read({...first,action:'team',version:0,players:first.players.reverse()})
  read({action:'swap',first:1,second:2,version:1})
  const payload=row(1)
  const result=read(payload)
  assert.equal(result.version,3)
  assert.deepEqual(result.bindings.map(b=>b.gameId).sort(),[4,5,6])
  assert.throws(()=>read(payload),/outra aba/)
  assert.throws(()=>read(row(2)),/indisponível/)
  assert.throws(()=>read({action:'swapTeams',first:1,second:2,version:3}),/vinculado/)
  const {matches}=store.admin(owner)
  assert.equal(matches.length,3)
  for(const g of result.games.filter(g=>g.round===1)) {
    const m=matches.find(m=>m.reference==='Jogo '+g.id)
    assert.equal(m.championship,'BootCamp Natalino')
    assert.equal(m.format,1)
    assert.equal(m.map,'Mirage')
    assert.equal(m.mode,'live')
    assert.equal(m.delay,0)
    assert.deepEqual(m.teams,[g.a,g.b].map(id=>({
      name:'Time '+result.teams[id-1].players[0].nick.toUpperCase(),logo:'assets/draft/'+id+'.jpg'
    })))
    assert.equal(g.arena,'Arena '+(g.id-3))
  }
  const snapshot=JSON.stringify(publicDraft(store,owner))
  for(const {id,token} of servers) {
    assert.ok(!snapshot.includes(id) && !snapshot.includes(token))
    assert.ok(!JSON.stringify(result).includes(token))
  }
  assert.ok(!JSON.stringify(result).includes(fields.ip))
  assert.deepEqual(draftLive(store,owner).matches,[])
  for(let i=0;i<3;i++) emit(i,[start,'World triggered "Round_Start"',win].join('\n'))
  assert.deepEqual(draftLive(store,owner).matches.map(m=>m.score),[[1,0],[0,1],[1,0]])
  assert.ok(read().games.every(g=>!g.score))
  assert.equal(read().canUndo,false)
  assert.throws(()=>read({action:'undo',version:3}),/preservados/)
  for(let i=0;i<3;i++) emit(i,over)
  assert.equal(read().arenas.filter(a=>a.available).length,3)
  assert.throws(()=>read({action:'swap',first:1,second:3,version:3}),/vinculado/)
  assert.throws(()=>read({action:'maps',maps:['Nuke',null,null,null,null],version:3}),/vinculado/)
  read(row(2))
  assert.equal(store.admin(owner).matches.length,6)
  assert.equal(read({action:'undo',version:4}).bindings.length,3)
  assert.ok(store.admin(owner).matches.every(m=>m.serverId && m.status==='finished'))
})

test('Faca e aquecimento ficam fora do Draft, inclusive com CT manual e Game Over residual',t=>{
  const {store,owner,read,row,emit}=setup(t)
  const binding=row(1)
  binding.games[1].ct='auto'
  read(binding)
  const end='Game Over: competitive de_mirage score 13:7 after 35 min'
  const stats=JSON.stringify({name:'round_stats',score_ct:13,score_t:7,players:{
    player_1:{accountid:123,team:3,kills:19,dmg:1800}
  }})
  for(const i of [0,1]) {
    emit(i,[matchStart,frag,win,stats,'World triggered "Warmup_Start"',
      '"Console<0>" say ">>> --ROUND FACA-- <<<"','World triggered "Knife_Round_End"',
      matchStart,frag,stats,end].join('\n'))
  }
  assert.deepEqual(draftLive(store,owner).matches,[])
  assert.equal(read().version,1)
  assert.ok(read().arenas.every(a=>!a.available))
  assert.deepEqual(publicDraft(store,owner).ranking,[])
  emit(0,['"Console<0>" say ">>> BOA SORTE!!!!! <<<"','World triggered "Round_Start"',stats,end].join('\n'))
  assert.deepEqual(draftLive(store,owner).matches,[])
  assert.equal(read().version,1)
  emit(0,[matchStart,frag,win].join('\n'))
  const [live]=draftLive(store,owner).matches
  assert.deepEqual(live.score,[1,0])
  assert.equal(live.players.length,2)
  assert.equal(live.players[0].kills,1)
  emit(0,end)
  assert.deepEqual(read().games[0].score,[13,7])
  assert.equal(read().version,2)
})

test('Reabrir o SQLite conserva a súmula automática e o reenvio não soma os abates de novo',t=>{
  const {join}=require('node:path')
  const tmp=require('node:fs').mkdtempDisposableSync(join(require('node:os').tmpdir(),'ebcs-auto-'))
  const path=join(tmp.path,'draft.sqlite')
  const {store,owner,read,row,emit,servers}=setup(t,path)
  try {
    const team=read().teams[0]
    team.players[1].steamUrl='123'
    read({...team,action:'team',version:0})
    read(row(1))
    const data=JSON.stringify({name:'round_stats',score_ct:13,score_t:9,
      players:{player_1:{team:3,accountid:123,kills:17,deaths:13,assists:5,dmg:2090}}})
    emit(0,[start,data,'World triggered "Match_End"'].join('\n'))
    store.db.close()
    const next=new Store(path,90000,true)
    try {
      const draft=new Draft(next)
      const digest=hash(servers[0].token)
      next.receive(digest,'Game Over: competitive de_mirage score 13:9 after 32 min','',next.authenticate(digest).matchId)
      const result=publicDraft(next,owner)
      assert.equal(result.version,3)
      assert.equal(draft.read(owner).history.length,3)
      assert.deepEqual(result.games[0].score,[13,9])
      assert.equal(result.players.find(p=>p.id===team.players[1].id).adr,95)
      assert.equal(result.ranking[0].kills,17)
    } finally {next.db.close()}
  } finally {
    if(store.db.isOpen) store.db.close()
    tmp.remove()
  }
})

test('Três encerramentos, empate, reenvio e desfazer não duplicam pontos nem sobrescrevem o manual',t=>{
  const {store,owner,read,row,emit}=setup(t)
  read(row(1))
  const prior=read().games[2]
  read({...prior,action:'game',version:1,score:[13,2]})
  const end=score=>'Game Over: competitive de_mirage score '+score+' after 38 min'
  emit(0,[start,end('13:7')].join('\n'))
  emit(0,end('13:7'))
  emit(1,[start,end('12:12')].join('\n'))
  emit(2,[start,end('10:13')].join('\n'))
  const result=publicDraft(store,owner)
  assert.equal(result.version,4)
  assert.deepEqual(result.games.slice(0,3).map(g=>g.score),[[13,7],[12,12],[13,2]])
  assert.ok(result.standings.every(r=>r.played===1))
  assert.deepEqual(result.standings.map(r=>r.points),[3,3,1,1,0,0])
  assert.equal(read().history.filter(h=>h.reason.startsWith('Encerramento automático')).length,2)
  assert.equal(read().arenas.filter(a=>a.available).length,3)
  assert.deepEqual(result.ranking,[])
  read({action:'undo',version:4})
  emit(1,'World triggered "Match_End"')
  assert.equal(read().version,5)
  assert.equal(read().games[1].score,null)
})

test('Fim com parcial, mapa divergente ou lados desconhecidos libera arena sem lançar resultado',t=>{
  const {read,row,emit}=setup(t)
  const binding=row(1)
  binding.games[2].ct='auto'
  read(binding)
  emit(0,[start,win,over].join('\n'))
  const end='Game Over: competitive de_mirage score 13:6 after 30 min'
  emit(1,[start.replace('mirage','nuke'),end].join('\n'))
  emit(2,[start,end].join('\n'))
  const final=read()
  assert.equal(final.version,1)
  assert.ok(final.games.every(g=>!g.score))
  assert.ok(final.bindings.every(b=>b.status==='finished' && b.resultIssue))
  assert.ok(final.arenas.every(a=>a.available))
})

test('O mapa e o placar da linha Game Over precisam conferir com os rounds anteriores',t=>{
  const {read,row,emit}=setup(t)
  read(row(1))
  const rounds=JSON.stringify({name:'round_stats',score_ct:13,score_t:7,players:{}})
  emit(0,[start,rounds,'Game Over: competitive de_mirage score 7:13 after 35 min'].join('\n'))
  emit(1,[start,rounds,'Game Over: competitive de_nuke score 13:7 after 35 min'].join('\n'))
  assert.equal(read().version,1)
  assert.match(read().bindings.find(b=>b.gameId===1).resultIssue,/placar final/)
  assert.match(read().bindings.find(b=>b.gameId===2).resultIssue,/mapa/)
})

test('Erro no terceiro jogo reverte a transação. Desfazer antes dos logs libera as três arenas',t=>{
  const {store,owner,read,row,create,servers}=setup(t)
  for(const change of [{id:2},{serverId:servers[0].id},{ct:2},{map:'Inválido'},{serverId:create(4,'outra').id}]) {
    const body=row(1)
    Object.assign(body.games[2],change)
    assert.throws(()=>read(body))
    assert.equal(read().version,0)
    assert.ok(read().arenas.every(a=>a.available))
    assert.equal(store.admin(owner).matches.length,0)
    assert.equal(store.public().matches.length,0)
  }
  const body=row(1)
  read(body)
  const after=read({action:'undo',version:1})
  assert.ok(after.games.every(g=>!g.arena && !g.map))
  assert.equal(after.bindings.length,0)
  assert.ok(after.arenas.every(a=>a.available))
  read(row(1))
  assert.equal(store.admin(owner).matches.length,3)
})

test('Arena ocupada, credencial revogada e jogo já encerrado barram o lote',t=>{
  const {store,owner,servers,read,row}=setup(t)
  const id=servers[2].id
  store.action(owner,{action:'revoke',id})
  assert.throws(()=>read(row(1)),/indisponível/)
  store.action(owner,{action:'rotate',id})
  const m=store.action(owner,{...game,serverId:id}).id
  assert.throws(()=>read(row(1)),/indisponível/)
  assert.equal(store.owned('servers',owner,id).matchId,m)
  store.action(owner,{action:'finish',id:m})
  read({action:'game',version:0,...read().games[2],score:[13,10]})
  assert.throws(()=>read(row(1)),/resultados/)
  assert.equal(store.admin(owner).matches.length,1)
})

test('Endereço privado não vira nome de arena. Nick atualizado preserva a hora do sinal',t=>{
  const {store,owner,read,row,servers,emit}=setup(t)
  const id=servers[2].id
  for(const name of ['fd00:0:0:0:0:0:0:1','CS 10.0.0.2',servers[0].token]) {
    store.action(owner,{...fields,id,name})
    assert.ok(!JSON.stringify(read()).includes(name))
    assert.throws(()=>read(row(1)),/indisponível/)
  }
  store.action(owner,{...fields,id,name:'Arena 3'})
  const {teams}=read(row(1))
  emit(0,start)
  const before=draftLive(store,owner).matches[0]
  teams[0].players[0].nick='Novo'
  read({...teams[0],action:'team',version:1})
  assert.equal(store.admin(owner).matches.find(m=>m.reference==='Jogo 1').teams[0].name,'Time NOVO')
  assert.deepEqual(draftLive(store,owner).matches[0],before)
})
