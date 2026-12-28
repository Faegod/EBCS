'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {gunzipSync}=require('node:zlib')
const {parse}=require('../replay-data.js')
const {service}=require('../live/server.cjs')
const {hash}=require('../live/input.cjs')
const {publicDraft}=require('../live/draft.cjs')
const {editions,archive}=require('../live/draft-archive.cjs')
const {upload}=require('../live/draft-publish.cjs')
const {github}=require('../tools/glacon/publicar.cjs')
require('../replay-catalog.js')

test('A prévia da Mirage contém só equipes genéricas e jogadores numerados',()=>{
  const raw=gunzipSync(readFileSync('assets/mirage/preview.bin'))
  const len=raw.readUInt32LE(0),header=raw.subarray(4,4+len).toString()
  assert.doesNotMatch(header,/\[U:1:|STEAM_|7656119\d{10}|https?:|\.dem|"steamid"|"server"/i)
  const data=JSON.parse(header)
  assert.equal(data.map,'mirage')
  assert.deepEqual(data.teams,['Equipe A','Equipe B'])
  assert.equal(data.players.length,10)
  data.players.forEach((p,i)=>assert.deepEqual(p,{nick:'J'+(i+1),team:p.team}))
  assert.equal(data.rounds.reduce((n,r)=>n+r.samples*200,0),raw.length-4-len-len%2)
})

test('O leitor mantém a C4 da compra e as baixas após a vitória até o fim oficial',async()=>{
  const {segments}=await import('../replay-dem-worker.js')
  const [r]=segments([
    {event_name:'bomb_pickup',tick:1,user_steamid:'1'},
    {event_name:'round_start',tick:1},
    {event_name:'round_freeze_end',tick:500},
    {event_name:'round_end',tick:1000,winner:'CT'},
    {event_name:'player_death',tick:1340},
    {event_name:'round_officially_ended',tick:1400},
    {event_name:'bomb_pickup',tick:1401}
  ])
  assert.equal(r.items[0].tick,500)
  assert.deepEqual(r.items.map(e=>e.event_name),['bomb_pickup','round_end','player_death'])
})

test('A conferência da demo usa o placar corrigido pelo servidor e aceita equipes invertidas',async()=>{
  const {verify}=await import('../replay-demo.js')
  const players=Array.from({length:10},(_,i)=>({team:Number(i>=5)}))
  const data={map:'mirage',players,rounds:[{winner:0,events:[],totals:[[0,1,0,0],[5,0,1,0]]}]}
  const rows=players.map(({team},i)=>({team:team?'A':'B',kills:Number(i===0),deaths:Number(i===5)}))
  const game={a:'A',b:'B',score:'0 × 1',map:'Mirage',rows}
  verify(data,game)
  assert.deepEqual(data.teams,['B','A'])
  rows[0].kills++
  assert.throws(()=>verify(data,game),/não conferem/)
})

test('O catálogo contém apenas os eventos dos mapas encerrados com elencos públicos',()=>{
  for(const g of EBCSReplayCatalog.games) {
    const id=g.replay.slice(6)
    const file=readFileSync('assets/replays/'+id+'.json','utf8')
    assert.equal(hash(file),id)
    assert.doesNotMatch(file,/\[U:1:|STEAM_|7656119\d{10}|https?:|"(say|address|password)"/i)
    const data=JSON.parse(file),score=[0,0]
    assert.equal(data.players.length,10)
    for(const p of data.players) {
      const team=EBCSReplayCatalog.teams.find(t=>t.name===data.teams[p.team])
      assert.ok(team.players.some(item=>item.nick===p.nick))
    }
    for(const round of data.rounds) {
      assert.ok(round.events.every((e,i,list)=>e.t>=0 && e.t<round.duration && (!i || e.t>=list[i-1].t)))
      score[round.winner]++
    }
    assert.deepEqual(score,g.score)
  }
})

// Recorte mínimo, restrito aos testes. Os nicks e o chat não podem ir ao público.
const a='"NomePrivado<1><[U:1:101]><CT>"'
const b='"Visitante<2><[U:1:201]><TERRORIST>"'
const tag='"Console<0>" say ">>> LIVE LIVE LIVE <<<"'
const start='World triggered "Match_Start" on "de_nuke"'
const attack=a+' [10 20 -400] attacked '+b+' [25 40 -550] with "ak47" (health "60")'
const lines=[start,attack,tag,start,'World triggered "Round_Start"',tag,start,
  a+' purchased "ak47"','World triggered "Round_Start"',a+' say "segredo 192.168.1.1"',
  a+' threw flashbang [30 40 -520] flashbang entindex 94)',
  b+' blinded for 2.45 by '+a+' from flashbang entindex 94',attack,
  'Team "CT" triggered "SFUI_Notice_CTs_Win" (CT "1") (T "0")',
  'World triggered "Round_End"',b+' [25 40 -550] committed suicide with "world"',
  'Game Over: competitive de_nuke score 1:0 after 1 min']
const log=lines.map((line,i)=>'L 12/27/2026 - 12:00:'+String(i).padStart(2,'0')+': '+line).join('\n')

test('Descarta aquecimento e reinícios, reproduz flash e inclui mortes após Round_End',()=>{
  const {rounds}=parse(log)
  assert.equal(rounds.length,1)
  const events=rounds[0].events
  assert.deepEqual(events.map(e=>e.type),['buy','grenade','blind','hit','death'])
  assert.deepEqual(events[2],{t:3,type:'blind',p:0,v:1,duration:2.45})
  assert.deepEqual(events[3].target,[25,40,-550])
  assert.equal(events[3].hp,60)
  assert.throws(()=>parse(log.split('Game Over')[0]))
  assert.throws(()=>parse(log.replaceAll(tag,' ')))
  assert.throws(()=>parse(log.replaceAll('de_nuke','de_outro')))
})

test('A súmula, o Acervo e a publicação preservam a orientação e a privacidade do replay',async t=>{
  const {server,original}=service({db:':memory:',admins:{qa:crypto.randomUUID()},draftOwner:'qa'})
  t.after(()=>server.close())
  const draft=original.draft
  const {games,teams}=draft.read('qa')
  for(const [i,n] of [201,101].entries()) {
    teams[i].players[0].steamUrl='https://steamcommunity.com/profiles/'+(76561197960265728n+BigInt(n))
  }
  Object.assign(games[0],{score:[0,1],map:'Nuke'})
  original.run('INSERT INTO draft_files VALUES (?,?,?)','qa','arquivo',log)
  draft.record('qa',1,1,null,'Teste','',{teams,games,files:{1:'arquivo'}})
  const snapshot=publicDraft(original,'qa')
  const packed=snapshot.games[0].replay
  assert.equal(editions(original,'qa').editions[0].games[0].replay,packed)
  assert.equal(snapshot.games[1].replay,undefined)
  const json=gunzipSync(Buffer.from(packed.slice(3),'base64')).toString()
  assert.doesNotMatch(json,/segredo|192\.168|NomePrivado|Visitante|\[U:|7656119/)
  assert.equal(JSON.parse(json).rounds[0].winner,1)
  const files=new Map(),writes=[]
  const api=github('github_pat_qa',async (url,options)=>{
    const key=new URL(url).pathname.split('/contents/')[1]
    if(options.method==='PUT') {
      writes.push(key)
      files.set(key,{sha:'a',content:JSON.parse(options.body).content})
      return Response.json({})
    }
    return files.has(key)?Response.json(files.get(key)):Response.json({},{status:404})
  })
  const backup=structuredClone(snapshot)
  delete backup.games[0].replay
  await upload(backup,api)
  await upload(snapshot,api)
  await upload(snapshot,api)
  const id=hash(json+'\n')
  assert.deepEqual(writes,['draft.json','replays/'+id+'.json','draft.json'])
  assert.equal(JSON.parse(Buffer.from(files.get('draft.json').content,'base64')).games[0].replay,'gh:'+id)
  assert.equal(snapshot.games[0].replay,packed)
  archive(original,'qa')
  assert.equal(editions(original,'qa',false,false).editions[0].games[0].replay,packed)
  games[0].map='Mirage'
  draft.record('qa',2,2,null,'Teste','',{teams,games,files:{1:'arquivo'}})
  assert.equal(publicDraft(original,'qa').games[0].replay,undefined)
})
