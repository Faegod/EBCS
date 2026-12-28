'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {resolveTeam,registration}=require('../live/draft-steam.cjs')
const {profiles}=require('../live/draft-stats.cjs')
require('../mvp-engine.js')

const id='76561199016638851'
const url='https://steamcommunity.com/profiles/'+id
const avatar='https://avatars.steamstatic.com/'+'a'.repeat(40)+'_full.jpg'

test('MVP aceita foto pública de capitão sem precisar do link Steam e rejeita hosts estranhos',()=>{
  const [player]=MvpEngine.draft([{id:'captain',games:1,reported:1,kills:9,avatar}])
  assert.equal(player.avatar,avatar)
  assert.equal(player.steamUrl,null)
  assert.equal(MvpEngine.profile(null,avatar.replace('avatars.','avatars.fastly.')).avatar,avatar)
  assert.equal(MvpEngine.profile(null,avatar.replace('steamstatic.com','example.org')).avatar,null)
})

test('Só entram mapas encerrados com súmula, mesmo se houver rating anterior',()=>{
  const old={games:0,reported:0,rating:2,nick:'Antes'}
  assert.deepEqual(MvpEngine.draft([old,{...old,games:1},{...old,reported:1}]),[])
})

test('MVP preserva empates e identifica equipe e foto pelo cadastro do evento',()=>{
  const rows=MvpEngine.draft(['Z','A','B'].map((nick,i)=>({
    nick,team:i+1,games:1,reported:1,rating:i===2 ? 1 : 1.25,
    ...(i===1 ? {steamUrl:url,avatar} : {})
  })))
  assert.deepEqual(rows.map(r=>[r.nick,r.team,r.rank]),[['A',2,1],['Z',1,1],['B',3,3]])
  assert.equal(rows[0].steamUrl,url)
  assert.equal(rows[0].avatar,avatar)
  assert.equal(rows[1].avatar,null)
})

test('Draft segue o rating da súmula e preserva o ranking de abates',()=>{
  const teams=[{id:1,players:[{id:'a',nick:'A'},{id:'b',nick:'B'},{id:'c',nick:'C'}]}]
  const map={a:1,b:2,score:[13,7],stats:[
    {id:'a',kills:12,deaths:0,assists:8},
    {id:'b',kills:20,deaths:19,assists:0},
    {id:'c',kills:30}
  ]}
  const players=profiles(teams,[map],[{id:'c',rank:1}])
  const rows=MvpEngine.draft(players)
  assert.deepEqual(rows.map(r=>r.id),['a','b'])
  assert.equal(rows[0].rating,1.7)
  assert.equal(rows[0].ratingEstimated,true)
  assert.equal(rows[0].kd,null)
  assert.equal(players[0].rank,null)
  assert.equal(players[2].rank,1)
  assert.equal(MvpEngine.draft(profiles(teams,[],[])).length,0)
  const partial=MvpEngine.draft(profiles(teams,[{...map,stats:[{id:'b',kills:0},{id:'c',kills:2}]}],[]))
  assert.deepEqual(partial.map(r=>[r.id,r.rating]),[['c',null],['b',null]])
})

test('Steam Web API em lote associa a foto pelo ID e rejeita URL externa',async()=>{
  const other='76561199016638852'
  const players=[{steamUrl:id},{steamUrl:other,avatar},{nick:'Sem conta',avatar}]
  const requests=[]
  await resolveTeam(players,async (target,options)=>{
    requests.push({target,options})
    if(target.startsWith('https://steamcommunity.com/')) return new Response('',{status:503})
    return Response.json({response:{players:[
      {steamid:other,avatarfull:'https://example.org/image.jpg'},
      {steamid:id,avatarfull:avatar.replace('avatars.','avatars.fastly.')}
    ]}})
  },'test-key')
  const api=new URL(requests[0].target)
  assert.equal(api.origin+api.pathname,'https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/')
  assert.equal(api.searchParams.get('steamids'),id+','+other)
  assert.equal(api.searchParams.get('key'),'test-key')
  assert.equal(requests[0].options.redirect,'error')
  assert.equal(requests.length,2)
  assert.deepEqual(registration(players[0]),{steamUrl:url,avatar})
  assert.ok(!players[1].avatar && !players[2].avatar)
  assert.ok(!JSON.stringify(players).includes('test-key'))
})

test('Sem a Web API usa XML, sem rede conserva a foto somente na mesma conta',async()=>{
  const player={steamUrl:id}
  await resolveTeam([player],async target=>target.startsWith('https://steamcommunity.com/')
    ? new Response('<profile><steamID64>'+id+'</steamID64><avatarFull>'+avatar+'</avatarFull></profile>')
    : new Response('',{status:403}),'invalid')
  assert.equal(player.avatar,avatar)
  const saved=registration(player)
  await resolveTeam([player],async()=>{throw Error('offline')},'')
  assert.deepEqual(registration(player,saved),saved)
  assert.ok(!registration({steamUrl:'76561199016638852'},saved).avatar)
})
