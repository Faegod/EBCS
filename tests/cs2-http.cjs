'use strict'
// Exclusivamente no loopback, banco temporário, credenciais efêmeras.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const fs=require('node:fs')
const path=require('node:path')
const {tmpdir}=require('node:os')
const {randomBytes}=require('node:crypto')
const {service}=require('../live/server.cjs')
const {Store}=require('../live/store.cjs')
const {hash}=require('../live/input.cjs')
const fixture=require('./helpers/cs2.cjs')
const {fields,game,start,matchStart,announcement,frag,win,over}=fixture
async function setup(t) {
  const dir=fs.mkdtempSync(path.join(tmpdir(),'ebcs-'))
  const admins={one:randomBytes(32).toString('hex'),two:randomBytes(32).toString('hex')}
  let api,base
  async function open() {
    api=service({db:path.join(dir,'test.sqlite'),admins,timeout:60000})
    api.server.listen(0,'127.0.0.1')
    await once(api.server,'listening')
    base='http://127.0.0.1:'+api.server.address().port
  }
  const close=()=>new Promise(done=>api.server.close(done))
  await open()
  t.after(async()=>{await close();fs.rmSync(dir,{recursive:true,force:true})})
  async function call(route,body,key,expected=200) {
    const res=await fetch(base+'/api/'+route,{method:body?'POST':'GET',body,headers:key?{Authorization:'Bearer '+key}:{}})
    const value=await res.json()
    assert.equal(res.status,expected,value.error)
    return value
  }
  const admin=(data,owner='one',status)=>call('admin',JSON.stringify(data),admins[owner],status)
  const post=(token,body,status)=>call('cs2/ingest/'+token,body,null,status)
  const live=async()=> (await call('live')).matches
  async function register(mode='live',extra={}) {
    const {id}=await admin(fields)
    const {token}=await admin({action:'rotate',id})
    const result=await admin({...game,reference:id,mode,serverId:id,...extra})
    return {id,token,match:result.id}
  }
  const original=data=>call('original/admin',JSON.stringify(data),admins.one)
  return {admin,original,post,live,register,call,base,restart:async()=>{await close();await open()},store:()=>api.store}
}

test('Original recebe arquivo de sandbox com banco independente após reinício',{skip:!process.env.EBCS_LOG_DIR},async t=>{
  const {sendLog}=require('../tools/enviar-log.cjs')
  const {admin,original,base,call,restart}=await setup(t)
  assert.deepEqual(await original(),{players:[],matches:[],servers:[]})
  const {id}=await original(fields)
  const {token}=await original({action:'rotate',id})
  await original({...game,serverId:id,mode:'sandbox'})
  const file=path.join(process.env.EBCS_LOG_DIR,'2026_12_13_105856.log')
  await sendLog(file,base,token,0,'original')
  await restart()
  assert.deepEqual((await original()).matches[0].score,[10,13])
  assert.deepEqual((await admin()).servers,[])
  assert.deepEqual((await call('original/live')).matches,[])
})

test('POST HTTP, dois servidores simultâneos, deduplicação, isolamento, persistência e rotação',async t=>{
  const {admin,register,call,post,live,restart}=await setup(t)
  const [a,b]=await Promise.all([register(),register('live',{ct:1})])
  await call('admin',null,'inválido'.normalize('NFD').replace(/[^\w]/g,''),401)
  await post('invalido',start,401)
  await post(a.token,'x'.repeat(262145),413)
  await admin({action:'delete',id:a.id},'two',404)
  assert.deepEqual((await admin(undefined,'two')).servers,[])
  const payload=[start,frag,win,'server_cvar: "test" "segredo"','/api/cs2/ingest/'+a.token].join('\n')
  await Promise.all([post(a.token,payload),post(b.token,start+'\n'+win)])
  assert.ok((await post(a.token,payload)).duplicate)
  const before=await admin()
  for(const part of [a.token,'segredo']) assert.ok(!JSON.stringify(before).includes(part))
  const board=await live()
  assert.equal(board.length,2)
  assert.deepEqual(board.find(m=>m.id===b.match).score,[0,1])
  assert.equal(board.find(m=>m.id===b.match).players.length,0)
  assert.ok(!JSON.stringify(board).includes(fields.ip))
  assert.ok(!JSON.stringify(board).includes('serverId'))
  const player=board.find(m=>m.id===a.match).players[0]
  assert.equal(player.kills,1)
  await admin({action:'link',id:a.match,identity:player.id,playerId:0})
  await restart()
  assert.ok((await post(a.token,payload)).duplicate)
  await post(a.token,over)
  const after=(await live()).find(m=>m.id===a.match)
  assert.deepEqual(after.score,[1,0])
  assert.equal(after.status,'finished')
  assert.equal(after.players[0].playerId,0)
  const {token}=await admin({action:'rotate',id:a.id})
  await post(a.token,start,401)
  await admin({...fields,id:a.id,active:false})
  await post(token,start,401)
  await admin({...fields,id:a.id})
  await post(token,start)
  await admin({action:'revoke',id:a.id})
  await post(token,start,401)
  await admin({action:'delete',id:a.id})
  assert.equal((await live()).find(m=>m.id===a.match).status,'finished')
})

test('Ao vivo exige anúncio por mapa e mantém a espera entre lotes e ao reabrir o banco',async t=>{
  const {admin,register,post,live,restart}=await setup(t)
  const {token,match:id}=await register('live',{format:3})
  const residual=[matchStart,frag,win,over].join('\n')
  await post(token,residual)
  const [before]=await live()
  assert.equal(before.status,'waiting')
  assert.deepEqual(before.score,[0,0])
  assert.deepEqual(before.frags,[])
  await post(token,announcement)
  await restart()
  await post(token,['World triggered "Restart_Round_(1_second)"',win,over].join('\n'))
  assert.equal((await live())[0].status,'waiting')
  await post(token,[matchStart,frag,win].join('\n'))
  const [during]=await live()
  assert.equal(during.status,'live')
  assert.equal(during.frags[0].kills,1)
  await post(token,over)
  await admin({action:'next',id,map:'de_nuke',ct:0})
  await post(token,residual.replace('mirage','nuke'))
  const [next]=await live()
  assert.equal(next.status,'waiting')
  assert.deepEqual(next.score,[0,0])
  assert.deepEqual(next.series,[1,0])
})

test('Lotes sem horário podem repetir o Match_Start da preparação depois do anúncio',async t=>{
  const {register,post,live}=await setup(t)
  const {token}=await register()
  const timed='L 12/13/2026 - 10:20:09: '+matchStart
  await post(token,timed)
  await post(token,matchStart)
  await post(token,frag)
  assert.ok((await post(token,matchStart)).duplicate)
  await post(token,announcement)
  assert.ok((await post(token,timed)).duplicate)
  assert.ok((await post(token,matchStart)).ok)
  await post(token,frag)
  assert.ok((await post(token,matchStart)).duplicate)
  assert.ok((await post(token,frag)).duplicate)
  const [during]=await live()
  assert.equal(during.status,'live')
  assert.equal(during.frags[0].kills,1)
})

test('Vínculo antigo aguarda LIVE na preparação e preserva a partida em curso',async t=>{
  const {register,post,store,live}=await setup(t)
  const {token,match}=await register()
  function saveLegacyState() {
    const m=store().owned('matches','one',match)
    delete m.state.liveGate
    store().save(m)
  }
  saveLegacyState()
  await post(token,[matchStart,frag,win,over].join('\n'))
  assert.equal((await live())[0].status,'waiting')
  await post(token,[start,frag,win].join('\n'))
  saveLegacyState()
  await post(token,over)
  const [after]=await live()
  assert.equal(after.status,'finished')
  assert.equal(after.frags[0].kills,1)
})

test('frags por edição somam arenas e mapas publicados uma vez e respeitam o atraso',async t=>{
  const {admin,register,post,live,store,restart}=await setup(t)
  const a=await register('live',{format:3})
  const b=await register('live',{delay:90})
  const c=await register('live',{championship:'Outra edição'})
  const kill=frag.replace('STEAM_ID_LAN','STEAM_1:1:12')
  const log=[start,kill,win,over].join('\n')
  await post(a.token,log)
  await post(a.token,log)
  await post(b.token,[start,kill,kill].join('\n'))
  await post(c.token,log)
  const board=async()=> (await live()).find(m=>m.id===a.match)
  assert.deepEqual((await board()).frags,[{rank:1,nick:'Teste',kills:1,playerId:null}])
  await admin({action:'next',id:a.match,map:'de_nuke',ct:0})
  await restart()
  assert.equal((await board()).frags[0].kills,1)
  await post(a.token,[start,kill,frag.replace('Teste<1','Ana<3'),frag.replace('Teste<1','Bia<4')].join('\n'))
  const current=await board()
  assert.deepEqual(current.frags.map(p=>[p.rank,p.nick,p.kills]),[[1,'Teste',2],[2,'Ana',1],[2,'Bia',1]])
  assert.equal(current.pastFrags,undefined)
  const later=store().public(Date.now()+92000).matches
  for (const id of [a.match,b.match]) assert.equal(later.find(m=>m.id===id).frags[0].kills,4)
  await post(a.token,'World triggered "Round_Restore" 1')
  assert.deepEqual((await board()).frags.map(p=>p.kills),[1])
})

test('vínculo em uma arena unifica o mesmo Steam nas demais até haver conflito',async t=>{
  const {admin,register,post,live}=await setup(t)
  const [a,b,c]=await Promise.all([register(),register(),register()])
  const log=start+'\n'+frag.replace('STEAM_ID_LAN','STEAM_1:1:12')
  for (const arena of [a,b,c]) await post(arena.token,log)
  const identity=(await live())[0].players[0].id
  await admin({action:'link',id:a.match,identity,playerId:0})
  const expected=[{rank:1,nick:'Teste',playerId:0,kills:3}]
  assert.deepEqual((await live())[0].frags,expected)
  await post(b.token,win)
  assert.deepEqual((await live())[0].frags,expected)
  await admin({action:'link',id:c.match,identity,playerId:1})
  assert.deepEqual(new Set((await live())[0].frags.map(p=>p.playerId)),new Set([0,1,null]))
})

test('dia de Brasília pelo início do mapa, inclusive com encerramento posterior e outra organização',t=>{
  const db=new Store(':memory:')
  t.after(()=>db.db.close())
  const midnight=Date.parse('2026-12-14T03:00:00Z')
  function play(owner,reference,now) {
    const serverId=db.action(owner,fields,now).id
    const {id}=db.action(owner,{...game,reference,serverId},now)
    db.process(db.owned('servers',owner,serverId),db.owned('matches',owner,id),start+'\n'+frag,reference,now)
    return id
  }
  const first=play('one','A',midnight-1000)
  play('one','B',midnight)
  play('two','C',midnight)
  db.action('one',{action:'finish',id:first},midnight+1)
  const {matches}=db.public(midnight+2)
  assert.equal(matches.find(m=>m.id===first).fragsDay,'2026-12-13')
  for (const m of matches) assert.equal(m.frags.length,1)
})

test('sandbox, atraso, erro de bloco, retomada e séries',async t=>{
  const {admin,register,post,live,store}=await setup(t)
  const a=await register('sandbox')
  await post(a.token,'JSON_BEGIN{}xJSON_END')
  assert.ok((await admin()).servers[0].error)
  assert.deepEqual(await live(),[])
  const {id}=await admin({...game,format:3,delay:60,serverId:a.id})
  await post(a.token,start,401)
  const {token}=await admin({action:'rotate',id:a.id})
  await post(token,start)
  await admin({action:'interrupt',id})
  await post(token,frag)
  await admin({action:'resume',id})
  await post(token,win+'\n'+over)
  await admin({action:'next',id,map:'de_nuke',ct:0})
  await post(token,start.replace('mirage','nuke')+'\nL 12/13/2026 - 11:00:00: '+win+'\n'+over)
  assert.deepEqual(await live(),[])
  const future=store().public(Date.now()+61000).matches[0]
  assert.deepEqual(future.series,[2,0])
  assert.equal(future.maps.length,2)
  await admin({action:'next',id,map:'de_cache',ct:0},'one',400)
  await admin({...fields,baseUrl:'http://example.com'},'one',400)
  await admin({...fields,baseUrl:'https://example.com";quit'},'one',400)
})

test('replay HTTP com pausa, avanço, velocidade, reinício e persistência',async t=>{
  const {admin,register,post,live,restart}=await setup(t)
  const {token,match:id}=await register('replay')
  await post(token,start,401)
  const text=[matchStart,frag,win,over,matchStart].map((line,i)=>'L 12/13/2026 - 01:00:0'+i+': '+line).join('\n')
  await admin({action:'import',id,text})
  const command=(command,speed)=>admin({action:'replay',id,command,speed})
  await command('step')
  assert.equal((await live())[0].replay.position,1)
  await command('start')
  await command('pause')
  await restart()
  await command('step')
  assert.equal((await live())[0].players[0].kills,1)
  await command('restart')
  assert.equal((await live())[0].players.length,0)
  assert.deepEqual((await live())[0].frags,[])
  await command('speed',10)
  await command('start')
  for(let i=0;i<30 && (await live())[0].replay.playing;i++) await new Promise(resolve=>setTimeout(resolve,50))
  assert.equal((await live())[0].status,'finished')
  assert.equal((await live())[0].replay.position,5)
  const s=(await admin()).servers[0]
  await admin({...game,serverId:s.id})
  assert.deepEqual((await live()).find(m=>m.mode==='live').frags,[])
  const current=(await admin()).servers[0]
  assert.equal(current.lastAt,null)
  assert.deepEqual(current.logs,[])
  assert.equal(current.hasToken,false)
})

test('emissor HTTP em duas arenas, arquivos da manhã e proteção contra envio para live',{skip:!process.env.EBCS_LOG_DIR},async t=>{
  const {sendLog}=require('../tools/enviar-log.cjs')
  const {admin,register,live,base}=await setup(t)
  const arenas=await Promise.all([register('sandbox'),register('sandbox')])
  const files=['105856','105859'].map(stamp=>path.join(process.env.EBCS_LOG_DIR,'2026_12_13_'+stamp+'.log'))
  const real=await register()
  await assert.rejects(sendLog(files[0],base,real.token,0),/HTTP 409/)
  await Promise.all(arenas.map((a,i)=>sendLog(files[i],base,a.token,0)))
  const {matches}=await admin()
  for (const [i,arena] of arenas.entries()) {
    const result=matches.find(m=>m.id===arena.match)
    assert.equal(result.status,'finished')
    assert.equal(result.players.length,10)
    assert.deepEqual(result.score,i===0 ? [10,13] : [13,9])
  }
  assert.equal((await live()).length,1)
  assert.equal((await live())[0].status,'waiting')
})

test('retransmissão nativa após novo vínculo não encerra a próxima partida',async t=>{
  const {register,admin,post,store,live}=await setup(t)
  const {id,token,match}=await register()
  const ingest=gameId=>store().receive(hash(token),over,'instancia|0|44',gameId)
  await post(token,start)
  ingest(match)
  const next=await admin({...game,serverId:id})
  await post(token,start)
  assert.ok(ingest(next.id).duplicate)
  assert.equal((await live()).find(m=>m.id===next.id).status,'live')
})

test('troca de arena, credencial por organização, bloco parcial persistido e comunicação vencida',async t=>{
  const {register,admin,post,restart,store,live}=await setup(t)
  const a=await register()
  const b=await register()
  const steam=(await admin()).players.find(p=>p.steamId)
  const snapshot='JSON_BEGIN'+JSON.stringify({name:'round_stats',score_ct:'1',score_t:'0',players:{
    player_1:{steamid:steam.steamId,team:'3',kills:'2'}
  }})+'JSON_END'
  await post(a.token,start+'\n'+snapshot.slice(0,40))
  await restart()
  await post(a.token,snapshot.slice(40))
  const future=Date.now()+90000
  assert.ok(store().public(future).matches.find(m=>m.id===a.match).stale)
  assert.ok(store().admin('one',future).servers.find(s=>s.id===a.id).stale)
  await admin({action:'bind',serverId:b.id,id:a.match},'one',409)
  await admin({action:'detach',id:a.id})
  await admin({action:'bind',serverId:b.id,id:a.match})
  await admin({action:'resume',id:a.match})
  await post(a.token,over)
  const current=(await live()).find(m=>m.id===a.match)
  assert.equal(current.status,'live')
  assert.equal(current.players[0].playerId,steam.playerId)
  assert.deepEqual(current.score,[1,0])
})

test('arquivos privados da LAN pelo replay e pelo caminho de ingestão em lotes',{skip:!process.env.EBCS_LOG_DIR},()=>{
  const db=new Store(':memory:')
  const action=b=>db.action('org',b)
  const files=fs.readdirSync(process.env.EBCS_LOG_DIR).filter(f=>f.endsWith('.log')).sort()
  assert.ok(files.length)
  for(const file of files) {
    const text=fs.readFileSync(path.join(process.env.EBCS_LOG_DIR,file),'utf8')
    const serverId=action(fields).id
    const id=action({...game,serverId,mode:'replay'}).id
    action({action:'import',id,text})
    action({action:'replay',id,command:'start'})
    let now=Date.now()
    for(let n=0;db.running.size && n<500;n++) db.tick(now+=86400000)
    assert.equal(db.running.size,0)
    const replay=db.public(now).matches.find(m=>m.id===id)
    assert.equal(replay.replay.position,replay.replay.total)
    const saved=action({...game,mode:'sandbox',serverId}).id
    const digest=hash(action({action:'rotate',id:serverId}).token)
    const lines=text.split('\n')
    for(let n=0;n<lines.length;n+=137) db.receive(digest,lines.slice(n,n+137).join('\n'),String(n),saved)
    const state=db.owned('matches','org',saved).state
    assert.deepEqual(state.score,replay.score,file)
    assert.equal(state.status,replay.status,file)
    assert.ok(replay.rounds.length && replay.players.some(p=>p.kills>0),file)
    assert.equal(db.get('SELECT count(*) n FROM events WHERE error IS NOT NULL').n,0,file)
  }
  db.db.close()
})
