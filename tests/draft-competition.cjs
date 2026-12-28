'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {Store}=require('../live/store.cjs')
const {Draft,publicDraft}=require('../live/draft.cjs')
const {draftLive}=require('../live/draft-live.cjs')
const {change}=require('../live/draft-control.cjs')
const {editions,download}=require('../live/draft-archive.cjs')
const {hash}=require('../live/input.cjs')
const {fields,start}=require('./helpers/cs2.cjs')

const event=size=>({action:'competition',title:'Teste '+size,kind:'mix',date:'2027-01-01',
  teams:Array.from({length:size},(_,i)=>({name:'Time '+(i+1),players:Array.from({length:5},(_,j)=>({
    nick:'QA '+i+j,steamUrl:String(100+i*5+j)
  }))})),maps:Array(size-1).fill('Ancient')})
const stats=(score_ct=1,count=10)=>JSON.stringify({
  name:'round_stats',map:'de_mirage',score_ct,score_t:0,
  players:Object.fromEntries(Array.from({length:count},(_,i)=>['player_'+i,{
    accountid:100+i,team:i<5 || i===10?3:2,name:'Teste',kills:i<10 ? 1 : 10
  }]))
})
test('Dez titulares, visitante, mapa real e reutilização da mesma arena após arquivar',t=>{
  const store=new Store(':memory:',90000,true)
  t.after(()=>store.db.close())
  const draft=new Draft(store,true)
  const read=()=>draft.read('qa')
  const save=data=>draft.read('qa',{...data,version:read().version})
  const edit=body=>change(store,'qa',read(),{...body,version:read().version},'http://127.0.0.1:8772')
  const bad=event(4)
  bad.teams[2].players[0].steamUrl='100'
  assert.throws(()=>save(bad),/Steam/)
  assert.equal(save(event(4)).teams[0].name,'Time 1')
  edit({...fields,ip:'127.0.0.1'})
  const id=read().arenas[0].id
  const {url}=edit({action:'rotate',id})
  const digest=hash(url.split('/').pop())
  const send=(...lines)=>store.receive(digest,lines.join('\n'),'',store.authenticate(digest).matchId)
  send(start,stats(1,9))
  assert.equal(read().bindings.length,0)
  send(stats(2,11))
  assert.equal(read().games[0].map,'Mirage')
  assert.equal(draftLive(store,'qa').matches[0].players.length,10)
  assert.throws(()=>save(event(6)),/andamento/)
  const team=read().teams[0]
  team.players[0].steamUrl='900'
  assert.throws(()=>save({action:'team',...team}),/titulares/)
  send(stats(13,11),'World triggered "Match_End"')
  const state=read()
  assert.deepEqual(state.games[0].score,[13,0])
  assert.equal(state.games[0].stats.length,10)
  const next=save(event(6))
  assert.equal(next.games.length,15)
  assert.equal(next.bindings.length,0)
  assert.ok(!next.canUndo)
  const past=editions(store,'qa',true).editions[0]
  assert.equal(past.games[0].log,true)
  assert.match(download(store,'qa',past.id,1),/Match_Start/)
  const feed=publicDraft(store,'qa')
  assert.equal(feed.archive.editions[0].games[0].log,false)
  assert.ok(!JSON.stringify(feed).includes('Match_Start'))
  send(start,stats(4))
  assert.equal(read().bindings.length,1)
  assert.deepEqual(read().bindings[0].score,[4,0])
  send(stats(13),'World triggered "Match_End"')
  for(const g of read().games.slice(1)) save({...g,action:'game',score:[13,8]})
  assert.deepEqual(read().playoffs.seeds,[1,2,3,4])
  assert.equal(editions(store,'qa').editions.length,2)
})
