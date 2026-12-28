'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {service}=require('../live/server.cjs')
const {resolveProfile,parseSteam}=require('../live/draft-steam.cjs')
const {profiles,readStats}=require('../live/draft-stats.cjs')
const {Draft,publicDraft,refreshAvatars}=require('../live/draft.cjs')
const {draftLive}=require('../live/draft-live.cjs')
const {Store}=require('../live/store.cjs')
const {hash}=require('../live/input.cjs')
const {start,fields}=require('./helpers/cs2.cjs')

const id=parseSteam('123')
const profile='https://steamcommunity.com/profiles/'+id
const slug='https://steamcommunity.com/id/perfil_teste'
const avatar='https://avatars.steamstatic.com/'+'a'.repeat(40)+'_full.jpg'
const xml=(photo=avatar)=>new Response('<profile><steamID64>'+id+'</steamID64><avatarFull><![CDATA['+photo+']]></avatarFull></profile>')

test('Foto de capitão sem divulgar conta, trocar a agenda ou reaproveitar a foto de outra pessoa',async t=>{
  const store=new Store(':memory:',90000,true)
  t.after(()=>store.db.close())
  const draft=new Draft(store)
  const owner='qa'
  const set=value=>require('../live/draft-control.cjs').change(store,owner,draft.read(owner),{
    action:'captains',version:0,captains:{1:value,2:'',3:'',4:'',5:'',6:''}
  })
  const snapshot=()=>publicDraft(store,owner)
  const before=snapshot()
  set(id)
  await refreshAvatars(store,owner,async()=>xml())
  const after=snapshot()
  assert.equal(after.players[0].avatar,avatar)
  assert.ok(!JSON.stringify(after).includes(id))
  assert.equal(publicDraft(store,'outro').players[0].avatar,undefined)
  delete after.players[0].avatar
  assert.deepEqual(before,after)
  await refreshAvatars(store,owner,async()=>{throw Error('offline')})
  assert.equal(snapshot().players[0].avatar,avatar)
  set('234')
  assert.equal(snapshot().players[0].avatar,undefined)
  set('')
  assert.deepEqual(snapshot(),before)
})

test('Consulta Steam do painel, conta canônica, avatar, perda de rede, isolamento, exclusão e desfazer',async t=>{
  let calls=0
  const steamRequest=async (url,options)=>{
    calls++
    assert.equal(options.redirect,'error')
    if(url===slug+'/?xml=1') return xml(avatar.replace('avatars.','avatars.fastly.'))
    throw Error('offline')
  }
  const key=crypto.randomUUID()
  const {server,original}=service({db:':memory:',admins:{qa:key},draftOwner:'qa',steamRequest})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const api='http://127.0.0.1:'+server.address().port+'/api/original/draft'
  async function admin(data,status=200,auth=key) {
    const response=await fetch(api+'/admin',{method:data?'POST':'GET',headers:{Authorization:'Bearer '+auth,
      'Content-Type':'application/json'},body:JSON.stringify(data)})
    assert.equal(response.status,status)
    return response.json()
  }
  const team=(await admin()).teams[0]
  const player=team.players[1]
  const save=(steamUrl,version=0)=>({...team,action:'team',version,players:team.players.map(p=>
    p===player?{...p,steamUrl,avatar:'https://example.org/foto.jpg'}:p)})
  await admin(save(slug),401,'errado')
  await admin(save(slug.replace('.com/','.com.example.org/')),400)
  assert.equal(calls,0)
  const state=await admin(save(slug+'/?l=brazilian'))
  assert.deepEqual(state.teams[0].players[1],{...player,steamUrl:profile,avatar})
  const other={...state.teams[1],action:'team',version:1}
  other.players[0].steamUrl=profile
  await admin(other,400)
  assert.equal(publicDraft(original,'outro').players[1].steamUrl,undefined)
  const edit=save(profile,1)
  edit.players[1].nick='Nome corrigido'
  await admin(edit)
  const read=async()=> (await (await fetch(api)).json()).players[1]
  assert.equal((await read()).avatar,avatar)
  assert.equal((await read()).nick,'Nome corrigido')
  await admin(save('',2))
  assert.equal((await read()).steamUrl,undefined)
  assert.equal((await read()).avatar,undefined)
  await admin({version:3,action:'undo'})
  assert.equal((await read()).steamUrl,profile)
  assert.equal((await resolveProfile(slug,async()=>xml('https://example.org/foto.jpg'))).avatar,null)
  await assert.rejects(resolveProfile(slug,async()=>new Response('<error/>')),e=>e.status===422)
})

test('Servidor → parcial por Steam e lado → súmula automática → correção e desfazer, sem usar nicks',t=>{
  const store=new Store(':memory:',90000,true)
  t.after(()=>store.db.close())
  const draft=new Draft(store)
  const read=()=>draft.read('qa')
  const edit=body=>draft.read('qa',{...body,version:read().version})
  const snapshot=()=>publicDraft(store,'qa')
  const team=read().teams[0]
  const player=team.players[2]
  player.steamUrl=profile
  team.players[3].steamUrl=parseSteam('456')
  edit({...team,action:'team'})
  let digest
  const games=[1,2,3].map(i=>{
    const serverId=store.action('qa',{...fields,name:'Arena '+i,port:27015+i}).id
    const {token}=store.action('qa',{action:'rotate',id:serverId})
    if(i===1) digest=hash(token)
    return {id:i,ct:1,map:'Mirage',serverId}
  })
  edit({action:'bindRound',round:1,games})
  const send=raw=>store.receive(digest,raw,'',store.authenticate(digest).matchId)
  const row={team:2,accountid:123,name:'Nick no servidor',kills:20,deaths:12,assists:4,dmg:1600,hs:9,
    firstk:4,opening_deaths:2,clutches:1,'2k':3,'3k':2,'4k':0,'5k':0,kast:75,rating:1.34}
  send(start+'\n'+JSON.stringify({name:'round_stats',score_ct:7,score_t:13,players:{player_1:row,
    player_2:{...row,team:3,accountid:456},player_3:{...row,accountid:789,name:player.nick}}}))
  const live=draftLive(store,'qa').matches[0].players
  assert.deepEqual(live.map(p=>p.id),[player.id,undefined,undefined])
  assert.equal(live[0].nick,player.nick)
  assert.equal(live[0].kd,1.67)
  assert.ok(!JSON.stringify(live).includes(id))
  assert.deepEqual(read().bindings[0].stats,[])
  assert.deepEqual(snapshot().ranking,[])
  send('World triggered "Match_End"')
  const binding=read().bindings.find(b=>b.gameId===1)
  assert.deepEqual(binding.score,[13,7])
  assert.equal(binding.stats.length,1)
  assert.equal(snapshot().ranking.length,1)
  const save={action:'game',...read().games[0],importStats:true,score:binding.score}
  assert.throws(()=>edit({...save,score:[7,13]}),/diverge/)
  const result=()=>snapshot().players.find(p=>p.id===player.id)
  const keys=['kills','deaths','assists','damage','adr','kast','firstKills','openingDeaths','clutches',
    'k2','k3','k4','k5','hs','hsPct','kd','rating']
  assert.deepEqual(keys.map(k=>result()[k]),[20,12,4,1600,80,75,4,2,1,3,2,0,0,9,45,1.67,1.34])
  assert.equal(snapshot().ranking.length,1)
  edit({...save,importStats:false,stats:[{id:player.id,kills:19,deaths:12,assists:4,damage:1600,hs:9,kast:99}]})
  assert.equal(result().kast,75)
  assert.equal(result().ratingEstimated,true)
  assert.equal(result().rating,1.4)
  edit({action:'undo'})
  assert.equal(result().rating,1.34)
  edit({...save,importStats:false,stats:[]})
  assert.deepEqual(snapshot().ranking,[])
  edit({...save,stats:[]})
  assert.equal(result().rating,1.34)
})

test('Percentuais ponderados por rounds e abates, sem inventar dano ou HS ausentes',()=>{
  const players=[{id:'p'}]
  const games=[[13,7],[13,2]].map((score,i)=>{
    const row={id:'p',kills:i?10:20,deaths:8,assists:2,adr:i?90:55,hsPct:i?60:30,kast:i?80:45}
    const stats=readStats({stats:[],map:'Mirage',score,importStats:true},players,[],{map:'Mirage',score,stats:[row]})
    return {a:1,b:2,stats,score}
  })
  const [p]=profiles([{id:1,players}],games,[])
  assert.deepEqual([p.adr,p.hsPct,p.kast,p.kd,p.damage,p.hs],[70,40,60,1.88,null,null])
  games[0].stats=[{id:'p',kills:20,damage:1100,hs:6}]
  const [mixed]=profiles([{id:1,players}],games,[])
  assert.deepEqual([mixed.adr,mixed.hsPct],[70,40])
})
