'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {randomUUID}=require('node:crypto')
const {service,publicServer}=require('../live/server.cjs')
const {access,pinRecord}=require('../live/draft-access.cjs')
const {upload,publisher}=require('../live/draft-publish.cjs')

const pin='0581'
test('Publicação inicial, atualização na branch pública, reenvio idêntico e bloqueio de versão antiga',async t=>{
  const {server,original}=service({db:':memory:',admins:{qa:randomUUID()},draftOwner:'qa'})
  t.after(()=>server.close())
  let current,writes=0
  const api=async(args,body)=>{
    if(!body) return current
    assert.equal(body.branch,'draft-dados')
    assert.equal(body.sha,current?.sha)
    current={content:body.content,sha:'id'+(++writes)}
  }
  let first
  const sync=publisher(original,'qa',snapshot=>{first=snapshot;return upload(snapshot,api)})
  t.after(()=>sync.stop())
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(sync.status().published,0)
  assert.equal(first.players.length,30)
  await upload(first,api)
  assert.equal(writes,1)
  const next={...first,version:1}
  await upload(next,api)
  assert.equal(writes,2)
  await assert.rejects(upload(first,api),/diverge/)
  await assert.rejects(upload({...next,players:[]},api),/diverge/)
  assert.equal(writes,2)
  const photos=structuredClone(next)
  photos.players[0].avatar='https://avatars.steamstatic.com/'+'a'.repeat(40)+'_full.jpg'
  await upload(photos,api)
  assert.equal(writes,3)
  await upload(next,api)
  assert.equal(writes,4)
  photos.players[0].kills=1
  await assert.rejects(upload(photos,api),/diverge/)
  const legacy={...next,standings:next.standings.map(({roundsFor,roundsAgainst,...row})=>row)}
  current={sha:'v1',content:Buffer.from(JSON.stringify(legacy)).toString('base64')}
  const changed=structuredClone(next)
  changed.games[0].score=[13,7]
  await assert.rejects(upload(changed,api),/diverge/)
  await assert.rejects(upload(first,api),/diverge/)
  await upload(next,api)
  assert.equal(writes,5)
  await assert.rejects(upload(legacy,api),/diverge/)
})
async function setup(t) {
  const liveKey=randomUUID()
  const {server,original}=service({db:':memory:',admins:{qa:liveKey},draftOwner:'qa',draftPin:pinRecord(pin)})
  const lan=publicServer(original,'qa')
  async function listen(s) {
    s.listen(0,'127.0.0.1')
    await once(s,'listening')
    t.after(()=>s.close())
    return 'http://127.0.0.1:'+s.address().port
  }
  const home=await listen(server)
  const mobile=await listen(lan)
  const path='/api/original/draft'
  async function call(route,body,key,status=200,host=home) {
    const res=await fetch(host+path+route,{method:body?'POST':'GET',headers:{
      'Content-Type':'application/json',...(key && {Authorization:'Bearer '+key})},
      body:body?JSON.stringify(body):undefined})
    assert.equal(res.status,status,route)
    return res.json()
  }
  return {liveKey,home,mobile,call}
}

test('PIN admite zero à esquerda, bloqueia tentativas, expira e não concede acesso ao Live',async t=>{
  const {call,liveKey,home}=await setup(t)
  await call('/admin',null,liveKey,401)
  await call('/admin',null,pin,401)
  const {token}=await call('/session',{pin})
  assert.equal((await call('/admin',null,token)).teams.length,6)
  assert.equal((await fetch(home+'/api/original/admin',{headers:{Authorization:'Bearer '+token}})).status,401)
  await call('/logout',{},token)
  await call('/admin',null,token,401)
  for(let i=0;i<5;i++) await call('/session',{pin:'9999'},null,401)
  await call('/session',{pin},null,429)
  assert.equal((await call('')).games.length,15)
  let now=0
  const auth=access(pinRecord(pin),()=>now)
  const previous=auth.login(pin,'local')
  now=8*3600000
  assert.equal(auth.valid(previous),false)
})

test('A LAN entrega apenas o Draft, nunca os controles, histórico, PIN ou estatísticas sem placar',async t=>{
  const {call,mobile}=await setup(t)
  const {token,games,teams}=await call('/session',{pin})
  const id=teams[0].players[0].id
  const stats=[{id,kills:18,deaths:12,assists:5,damage:2000,hs:9}]
  const game={...games[0],action:'game',reason:'Motivo privado',map:'Dust II',arena:'A',stats}
  const read=()=>call('',null,null,200,mobile)
  await call('/admin',{...game,version:0},token)
  const first=await read()
  assert.equal(first.players.length,30)
  assert.ok(first.players.every(p=>p.kills===null && p.rank===null))
  assert.deepEqual(first.games[0].stats,[])
  assert.deepEqual(first.ranking,[])
  for (const key of ['reason','history','canUndo','undoDescription','token','digest','pin']) assert.ok(!(key in first))
  assert.ok(!JSON.stringify(first).includes('Motivo privado'))
  await call('/admin',{...game,version:1,score:[13,7]},token)
  const result=await read()
  const p=result.players.find(p=>p.id===id)
  assert.deepEqual([p.rank,p.kills,p.deaths,p.assists,p.damage,p.hs,p.kd,p.adr,p.hsPct,p.reported,p.games],
    [1,18,12,5,2000,9,1.5,100,50,1,1])
  assert.equal(result.standings[0].points,3)
  assert.equal(result.games[0].map,'Dust II')
  await call('/admin',{action:'game',...games[3],score:[12,12],version:2,stats:[{id,kills:0}]},token)
  const partial=(await read()).players.find(p=>p.id===id)
  assert.deepEqual([partial.kills,partial.kd,partial.adr,partial.hsPct],[18,null,null,null])
  await call('/admin',{action:'undo',version:3},token)
  assert.equal((await read()).players.find(p=>p.id===id).kd,1.5)
  for (const path of ['/EBCS/draft-admin.html','/EBCS/draft-admin.js','/api/original/draft/admin',
    '/api/original/live','/api/admin','/EBCS/login.html','/EBCS/live/server.cjs']) {
    assert.equal((await fetch(mobile+path)).status,404,path)
  }
  await call('/admin',{action:'undo',version:4},token,405,mobile)
  await call('/session',{pin},null,405,mobile)
  await call('',{},null,405)
  for(const path of ['draft.html','central.css','central-maps.js','draft.js','draft.css','brasilia.svg','assets/maps/dust2.webp'])
    assert.equal((await fetch(mobile+'/EBCS/'+path)).status,200,path)
})
