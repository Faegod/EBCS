'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {service}=require('../live/server.cjs')
const {pinRecord}=require('../live/draft-access.cjs')
const {Draft,publicDraft}=require('../live/draft.cjs')
const {logImports}=require('../live/draft-log.cjs')
const {Store}=require('../live/store.cjs')
const {start,fields}=require('./helpers/cs2.cjs')
const {change}=require('../live/draft-control.cjs')

function seed(store) {
  const draft=store.draft || new Draft(store,true)
  const read=body=>draft.read('qa',body)
  for(const team of read().teams) {
    team.players.forEach((p,i)=>p.steamUrl=String(team.id*100+i+1))
    read({...team,action:'team',version:read().version})
  }
  return read
}
function file(g,ct=7,tr=13) {
  const players={}
  for(let i=0;i<10;i++) players['player_'+i]={
    name:'Teste '+i,team:i<5?2:3,accountid:(i<5?g.a:g.b)*100+i%5+1,
    kills:i+2,deaths:10,assists:2,hs:1,dmg:500+i,rating:1.15,kast:75
  }
  const stats={name:'round_stats',score_ct:ct,score_t:tr,players}
  return [ 'logaddress_add_http "http://10.0.0.10/privado"',...start.split('\n'),JSON.stringify(stats),
    'Game Over: competitive de_mirage score '+ct+':'+tr+' after 30 min'
  ].map(l=>'L 12/27/2026 - 15:00:00: '+l).join('\n')
}

test('Importação HTTP privada exige PIN e prévia por sessão. Salvar usa dados do servidor e uma revisão reversível',async t=>{
  const pin='4873'
  const {original,server}=service({db:':memory:',admins:{qa:crypto.randomUUID()},draftOwner:'qa',draftPin:pinRecord(pin)})
  t.after(()=>server.close())
  const read=seed(original)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const post=async (path,body,token,status=200)=>{
    const result=await fetch('http://127.0.0.1:'+server.address().port+'/api/original/draft/'+path,{
      method:'POST',headers:{'content-type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body)})
    const json=await result.json()
    assert.equal(result.status,status,json.error)
    return json
  }
  const {token,version,games}=await post('session',{pin})
  const data={id:1,version,log:file(games[0])}
  await post('log',data,null,401)
  const preview=await post('log',data,token)
  assert.deepEqual(preview.score,[13,7])
  assert.equal(preview.stats.length,10)
  assert.equal(preview.map,'Mirage')
  assert.ok(!JSON.stringify(preview).includes('privado'))
  assert.equal(read().version,version)
  assert.equal(read().games[0].score,null)
  const save={action:'importLog',version,id:1,logToken:preview.logToken,score:[0,13],stats:[]}
  await post('admin',save,(await post('session',{pin})).token,400)
  await post('admin',{...save,id:2},token,400)
  const result=await post('admin',save,token)
  assert.equal(result.version,version+1)
  assert.equal(result.history[0].description.includes('.log'),true)
  await post('admin',save,token,409)
  const out=publicDraft(original,'qa')
  assert.deepEqual(out.games[0].score,[13,7])
  assert.equal(out.ranking.length,10)
  assert.equal(out.players.find(p=>p.id==='t'+games[0].a+'p1').rating,1.15)
  assert.equal(original.get('SELECT count(*) n FROM events').n,0)
  assert.equal(original.get("SELECT count(*) n FROM draft_revisions WHERE data LIKE '%privado%'").n,0)
  assert.ok(!JSON.stringify(out).includes('importedLogs'))
  read({action:'undo',version:result.version})
  assert.equal(publicDraft(original,'qa').ranking.length,0)
})

function setup(t) {
  const store=new Store(':memory:',90000,true)
  t.after(()=>store.db.close())
  const read=seed(store),logs=logImports()
  const prepare=(id,log,ct)=>logs.prepare(store,'qa','test',read(),{version:read().version,id,log,ct})
  const save=(id,{logToken})=>{
    const body={id,logToken,version:read().version,action:'importLog'}
    return store.draft.read('qa',body,logs.confirm('qa','test',body))
  }
  return {read,store,prepare,save}
}

test('Recusa outra edição, aquecimento, arquivo truncado, jogo errado, CT divergente e dois mapas',t=>{
  const {read,prepare}=setup(t),g=read().games[0],log=file(g)
  assert.throws(()=>prepare(1,log.replaceAll('12/27','12/13')),/data/)
  assert.throws(()=>prepare(1,log.replace('LIVE LIVE LIVE','WARMUP')),/Match_Start/)
  assert.throws(()=>prepare(1,file(g,7,11).split('Game Over')[0]),/encerramento/)
  assert.deepEqual(prepare(1,log.split('Game Over')[0]).score,[13,7])
  assert.throws(()=>prepare(2,log,1),/duas equipes/)
  assert.throws(()=>prepare(1,log,0),/capitães/)
  assert.throws(()=>prepare(1,log+'\n'+log),/mais de uma/)
  assert.throws(()=>prepare(1,log.replace('score 7:13','score 8:12')),/diverge/)
  assert.equal(prepare(1,log.replace(' on "de_mirage"','')).map,'Mirage')
  assert.throws(()=>prepare(1,log.replace('"score_ct":7,"score_t":13','"score_ct":1,"score_t":1')),/Faltam rounds/)
  assert.deepEqual(prepare(1,file(g,12,12)).score,[12,12])
  const draw=file(g,12,12).split('Game Over')[0]
  const farm=file(g,13,16).replace('"kills":2','"kills":99').split('\n').slice(-2)
  const tied=prepare(1,[draw,...farm].join('\n'))
  assert.deepEqual(tied.score,[12,12])
  assert.deepEqual(tied.stats,prepare(1,draw).stats)
  const partial=log.replace('"accountid":'+(g.a*100+1),'"accountid":999')
  assert.throws(()=>prepare(1,partial),/Capitães/)
  assert.equal(prepare(1,partial,1).stats.length,9)
})

test('Recupera arena sem dados sem ocupar a próxima rodada',t=>{
  const {read,store,prepare,save}=setup(t)
  const edit=body=>change(store,'qa',read(),{version:read().version,...body},'http://127.0.0.1:8772')
  const games=[1,2,3].map(i=>{
    edit({...fields,name:'Arena '+i,port:27015+i})
    const serverId=read().arenas[i-1].id
    edit({action:'rotate',id:serverId})
    return {id:i,ct:'auto',map:'Mirage',serverId}
  })
  read({action:'bindRound',round:1,version:read().version,games})
  const log=file(read().games[0])
  assert.throws(()=>prepare(1,log.replaceAll('de_mirage','de_nuke')),/mapa/)
  const p=prepare(1,log)
  assert.ok(p.warnings.some(s=>s.includes('arena')))
  const result=save(1,p)
  assert.equal(result.arenas.filter(s=>s.available).length,1)
  assert.equal(result.games[0].stats.length,10)
  assert.throws(()=>save(1,prepare(1,log)),/alterações/)
})

test('Mata-mata aceita prorrogação e rejeita o mesmo arquivo em outro mapa da série',t=>{
  const {read,prepare,save}=setup(t)
  read({action:'formats',semis:3,final:3,version:read().version})
  for(const g of read().games) read({...g,action:'game',version:read().version,score:g.a<g.b?[13,7]:[7,13]})
  const g=read().playoffs.series[0].games[0]
  const log=file(g,14,16)
  assert.throws(()=>prepare(g.id,file(g,12,12)),/vencedor/)
  const result=save(g.id,prepare(g.id,log))
  assert.deepEqual(result.playoffs.series[0].games[0].score,[16,14])
  assert.equal(result.ranking.length,10)
  assert.throws(()=>save(g.id+1,prepare(g.id+1,log)),/outro mapa/)
})
