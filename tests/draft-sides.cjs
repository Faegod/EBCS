'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const engine=require('../live/engine.cjs')
const sides=require('../live/draft-sides.cjs')
const {Store}=require('../live/store.cjs')
const {Draft,publicDraft}=require('../live/draft.cjs')
const {draftLive}=require('../live/draft-live.cjs')
const {change,parseSteam,resolveCaptains,control}=require('../live/draft-control.cjs')
const {clean,hash}=require('../live/input.cjs')
const {fields,start,matchStart,announcement,win}=require('./helpers/cs2.cjs')

function setup(t,filename=':memory:') {
  const store=new Store(filename,90000,true)
  t.after(()=>store.db.close())
  const draft=new Draft(store,true)
  const read=body=>draft.read('qa',body)
  const edit=body=>change(store,'qa',read(),{version:read().version,...body},'http://127.0.0.1:8772')
  const legacy=store.action('qa',fields)
  store.action('qa',{action:'rotate',id:legacy.id})
  const receivers=[1,2,3].map(i=>{
    edit({...fields,name:'Arena '+i,port:27015+i})
    const id=read().arenas[i-1].id
    const {url}=edit({action:'rotate',id})
    return {id,digest:hash(url.split('/').pop())}
  })
  assert.equal(read().arenas.length,3)
  const bind=()=>read({action:'bindRound',round:1,version:0,games:receivers.map(({id},i)=>({
    id:i+1,serverId:id,ct:'auto',map:'Mirage'
  }))})
  const {id,digest}=receivers[0]
  const emit=(...logs)=>store.receive(digest,logs.join('\n'),'',store.authenticate(digest).matchId)
  const feed=()=>draftLive(store,'qa').matches
  const first=()=>read().bindings.find(b=>b.gameId===1)
  return {store,read,edit,bind,emit,feed,first,id,receivers}
}

const captains={1:'123',2:'[U:1:234]',3:'',4:'',5:'',6:''}
test('Quatro links personalizados e dois capitães salvos depois preservam os IDs e a agenda',async t=>{
  const {edit,read,store}=setup(t)
  const get=()=>control(store,'qa',read(),'',false).captains
  const lookup=async (url,options)=>{
    const n=/^https:\/\/steamcommunity\.com\/id\/cap_(\d)\/\?xml=1$/.exec(url)?.[1]
    assert.ok(n)
    assert.equal(options.redirect,'error')
    return new Response('<profile><steamID64>'+parseSteam(n)+'</steamID64></profile>')
  }
  const links=Object.fromEntries([1,2,3,4,5,6].map(n=>[n,[4,6].includes(n)?'':'https://steamcommunity.com/id/cap_'+n+'/']))
  const first=await resolveCaptains(links,lookup)
  edit({action:'captains',previousCaptains:get(),captains:first})
  assert.deepEqual(get(),first)
  assert.deepEqual([first[4],first[6]],['',''])
  const late={...get(),4:'https://steamcommunity.com/id/cap_4',6:'[U:1:6]'}
  await assert.rejects(resolveCaptains(late,async()=>new Response('<error/>')))
  await assert.rejects(resolveCaptains({...late,4:'https://steamcommunity.com.example.org/id/cap_4'},lookup))
  assert.deepEqual(get(),first)
  edit({action:'captains',previousCaptains:first,captains:await resolveCaptains(late,lookup)})
  assert.throws(()=>edit({action:'captains',previousCaptains:first,captains:first}),/outra aba/)
  assert.deepEqual(Object.values(get()),[1,2,3,4,5,6].map(n=>parseSteam(String(n))))
  assert.equal(read().version,0)
})
const stats=(a,b,ct=1,tr=0)=>JSON.stringify({name:'round_stats',fields:'accountid,team',
  score_ct:ct,score_t:tr,players:{player_1:'123,'+a,player_2:'234,'+b}})

test('O diagnóstico do início fica no admin e o CT manual não libera o aquecimento',t=>{
  const {bind,edit,emit,first,feed,store}=setup(t)
  bind()
  emit('World triggered "Warmup_Start"',matchStart,stats(3,2))
  assert.equal(first().liveGate,'announcement')
  edit({action:'side',gameId:1,ct:0})
  emit(announcement,win)
  assert.equal(first().liveGate,'match')
  assert.deepEqual(feed(),[])
  emit(matchStart,win)
  assert.equal(first().liveGate,'playing')
  assert.deepEqual(feed()[0].score,[1,0])
  assert.ok(!('liveGate' in feed()[0]))
  assert.ok(!JSON.stringify(publicDraft(store,'qa')).includes('liveGate'))
})

test('Diagnóstico da Glacon lê as três arenas com o receptor aberto sem expor os registros',t=>{
  const {diagnostico}=require('../tools/glacon/diagnostico.cjs')
  const temp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ebcs-diagnostico-'))
  const filename=path.join(temp,'evento.sqlite')
  const {store,edit,bind,receivers,feed}=setup(t,filename)
  t.after(()=>fs.rmSync(temp,{recursive:true,force:true}))
  edit({action:'captains',captains})
  bind()
  const logs=['"Console<0>" say ">>> --ROUND FACA-- <<<"',start+'\n'+win,'World triggered "Warmup_Start"']
  const send=(i,log)=>{
    const {digest}=receivers[i]
    store.receive(digest,log,'',store.authenticate(digest).matchId)
  }
  logs.forEach((log,i)=>send(i,log+'\n"privado<1><STEAM_ID_LAN><CT>" say "teste"'))
  const before=store.get('PRAGMA data_version').data_version
  const result=diagnostico(filename)
  assert.equal(store.get('PRAGMA data_version').data_version,before)
  assert.match(result[0],/Jogo 1 .*Falta reconhecer o anúncio/)
  assert.match(result[1],/Jogo 2 .*Início válido. Confira os capitães/)
  assert.match(result[1],/Contas com lado 0 .*Capitães cadastrados 0\/2 .*Detectados 0\/2/)
  assert.match(result[2],/Jogo 3 .*Falta reconhecer o anúncio/)
  assert.doesNotMatch(result.join(''),/privado|STEAM|765611|192\.168/)
  assert.deepEqual(feed(),[])
  edit({action:'side',gameId:2,ct:0})
  assert.deepEqual(feed().map(m=>m.gameId),[2])
  send(0,announcement)
  const after=diagnostico(filename)
  assert.match(after[0],/Falta reconhecer o Match_Start/)
  assert.match(after[1],/CT manual/)
})

test('IDs privados válidos, em formatos equivalentes, duplicados ou inválidos',t=>{
  const {edit,read,store}=setup(t)
  const id='76561197960265851'
  for(const value of ['STEAM_0:1:61','[U:1:123]','123',id,'https://steamcommunity.com/profiles/'+id+'/'])
    assert.equal(parseSteam(value),id)
  for(const bad of [Number(id),'0','STEAM_ID_LAN','https://steamcommunity.com/id/teste','99999999999'])
    assert.throws(()=>parseSteam(bad))
  edit({action:'captains',captains})
  assert.throws(()=>edit({action:'captains',captains:{...captains,2:id}}),/dois capitães/)
  assert.equal(read().version,0)
  assert.ok(!JSON.stringify(publicDraft(store,'qa')).includes(id))
})

test('Faca, primeiro ponto, capitães em lados opostos, intervalo, correção de CT e reinício',t=>{
  const {bind,edit,emit,feed,first,store}=setup(t)
  edit({action:'captains',captains})
  bind()
  emit('World triggered "Warmup_Start"','World triggered "Warmup_End"',matchStart,stats(3,2))
  assert.deepEqual(feed(),[])
  emit('"Console<0>" say ">>> --ROUND FACA-- <<<"',matchStart,stats(3,2),win)
  assert.deepEqual(feed(),[])
  emit(announcement,matchStart,win)
  assert.equal(first().ct,null)
  assert.deepEqual(feed(),[])
  emit(stats(2,2))
  assert.equal(first().identified,false)
  emit(stats(2,3))
  assert.deepEqual(first().detected,['TR','CT'])
  assert.deepEqual(feed()[0].score,[0,1])
  assert.deepEqual(store.public().matches,[])
  emit('World triggered "Halftime"','World triggered "Round_Start"',stats(3,2,1,1))
  assert.deepEqual(feed()[0].score,[1,1])
  assert.equal(first().ct,1)
  emit(matchStart,stats(3,2))
  assert.deepEqual(feed()[0].score,[1,0])
  const at=feed()[0].updatedAt
  edit({action:'side',gameId:1,ct:1})
  assert.equal(at,feed()[0].updatedAt)
  assert.deepEqual(feed()[0].score,[0,1])
  assert.deepEqual(store.admin('qa').matches.find(m=>m.reference==='Jogo 1').rounds,[1])
  edit({action:'finish',gameId:1})
  assert.deepEqual(feed(),[])
})

test('Estatísticas acompanham o capitão, inclusive sem mudança de placar e na troca de lados',t=>{
  const {bind,edit,emit,feed}=setup(t)
  edit({action:'captains',captains})
  bind()
  const snapshot=(a,b,ct=1,tr=0)=>JSON.stringify({name:'round_stats',score_ct:ct,score_t:tr,players:{
    player_1:{name:'Alfa',accountid:'123',team:a,kills:0,deaths:1,assists:0,adr:35.25},
    player_2:{name:'Beta',accountid:'234',team:b,kills:1,deaths:0,assists:0,dmg:100},
    player_3:{name:'Espectador',accountid:'345',team:1}
  }})
  emit(start,snapshot(2,3))
  const before=feed()[0]
  assert.equal(before.ct,1)
  assert.deepEqual(before.players,[
    {nick:'Alfa',team:0,kills:0,deaths:1,assists:0,adr:35.25,connected:null},
    {nick:'Beta',team:1,kills:1,deaths:0,assists:0,adr:100,connected:null}
  ])
  const a='"Alfa<1><[U:1:123]><TERRORIST>"',b='"Beta<2><[U:1:234]><CT>"'
  emit('World triggered "Round_Start"',b+' attacked '+a+' with "ak47" (damage "42")',a+' killed '+b+' with "ak47"')
  const after=feed()[0]
  assert.deepEqual(after.score,before.score)
  assert.equal(after.players[0].kills,1)
  assert.equal(after.players[1].deaths,1)
  assert.equal(after.players[1].adr,100)
  emit('Team "TERRORIST" triggered "SFUI_Notice_Terrorists_Win" (CT "1") (T "1")')
  assert.equal(feed()[0].players[1].adr,71)
  emit(a+' switched from team <TERRORIST> to <CT>')
  assert.deepEqual(feed()[0].players.map(p=>p.team),[0,1])
  emit(b+' switched from team <CT> to <TERRORIST>')
  assert.equal(feed()[0].ct,0)
  assert.deepEqual(feed()[0].players.map(p=>[p.nick,p.team]),[['Alfa',0],['Beta',1]])
})

test('Fim pelo painel usa os capitães privados e preserva o ranking sem duplicar ao corrigir',t=>{
  const {bind,edit,emit,feed,store,read}=setup(t)
  edit({action:'captains',captains})
  bind()
  emit(start,JSON.stringify({name:'round_stats',score_ct:7,score_t:13,players:{
    player_1:{accountid:123,name:'Outro nick',team:2,kills:14,deaths:10,assists:0,dmg:1550},
    player_2:{accountid:234,team:3,kills:0,deaths:12,assists:5,dmg:250},
    player_3:{accountid:987,name:'Dudinho',team:2,kills:20}
  }}))
  assert.deepEqual(feed()[0].score,[13,7])
  assert.deepEqual(publicDraft(store,'qa').ranking,[])
  edit({action:'finish',gameId:1})
  const d=publicDraft(store,'qa')
  assert.deepEqual(d.games[0].score,[13,7])
  assert.deepEqual(d.ranking.map(r=>[r.id,r.kills]),[['t1p1',14],['t2p1',0]])
  assert.equal(d.players[0].adr,77.5)
  assert.ok(!JSON.stringify(d).includes(parseSteam('123')))
  assert.deepEqual(feed(),[])
  const g=read().games[0]
  g.stats[0].kills=15
  read({...g,action:'game',version:d.version})
  emit('World triggered "Match_End"')
  assert.equal(publicDraft(store,'qa').ranking[0].kills,15)
  assert.equal(read().version,d.version+1)
})

test('Troca, desconexão e contas LAN não confirmam o lado. IDs podem chegar depois do log',t=>{
  const {bind,emit,edit,feed,first}=setup(t)
  bind()
  const a='"Teste<1><[U:1:123]><CT>"'
  const b='"Outro<2><[U:1:234]><TERRORIST>"'
  emit(start,a+' entered the game',a+' switched from team <CT> to <TERRORIST>',b+' entered the game',win)
  edit({action:'captains',captains})
  assert.deepEqual(feed(),[])
  assert.deepEqual(first().detected,[null,'TR'])
  emit(b+' disconnected (reason "quit")',a+' entered the game',stats(3,2))
  assert.deepEqual(feed(),[])
  emit(start,stats(3,2).replace('234,2','0,2'))
  assert.deepEqual(feed(),[])
  edit({action:'side',gameId:1,ct:0})
  assert.deepEqual(feed()[0].score,[1,0])
})

test('Controle privado protege servidores de outras áreas, rotação, revogação e alteração de IP',t=>{
  const {edit,id,store}=setup(t)
  const other=store.action('qa',{...fields,name:'Legado'}).id
  assert.throws(()=>edit({action:'rotate',id:other}),/não encontrada/)
  assert.throws(()=>edit({action:'server',name:'Arena',active:true,ip:'8.8.8.8',port:1234}))
  const digest=()=>hash(edit({action:'rotate',id}).url.split('/').pop())
  const first=digest(),second=digest()
  assert.throws(()=>store.authenticate(first))
  assert.equal(store.authenticate(second).id,id)
  edit({action:'revoke',id})
  assert.throws(()=>store.authenticate(second))
  const third=digest()
  edit({...fields,id,ip:'10.0.0.1'})
  assert.throws(()=>store.authenticate(third))
})

// Os nomes e as contas dos arquivos privados não aparecem na saída dos testes.
if(process.env.EBCS_LOG_DIR) test('Doze logs reais da LAN, identificação automática e placar na ordem inversa',()=>{
  const dir=process.env.EBCS_LOG_DIR
  const logs=fs.readdirSync(dir).filter(f=>/^2026_12_13_\d+\.log$/.test(f))
  assert.equal(logs.length,12)
  for(const file of logs) {
    const lines=clean(fs.readFileSync(path.join(dir,file),'utf8')).split('\n')
    const base=engine.create()
    const live=lines.findLastIndex(line=>line.includes('>>> LIVE LIVE LIVE <<<'))
    const first=lines.findIndex(line=>line.includes('>>> LIVE LIVE LIVE <<<'))
    assert.ok(live>0)
    for(const [i,line] of lines.entries()) {
      engine.feed(base,line)
      if(i>live && line.includes('JSON_END') && base.status==='live' && Object.values(base.players).length>=10) break
    }
    const ids=[1,0].map(team=>Object.values(base.players).find(p=>p.team===team && p.steamId)?.steamId)
    assert.ok(ids.every(Boolean))
    const state=engine.create({requireLive:true})
    state.tracker=sides.tracker(ids)
    const match={state,initial:{ct:0},draft:{autoSide:true}}
    for(const [i,line] of lines.entries()) {
      engine.feed(state,line)
      if(i<first || state.status==='knife') {
        assert.equal(sides.initialCT(match),null)
        assert.equal(state.round,0)
        assert.deepEqual(state.score,[0,0])
        assert.ok(!Object.values(state.players).some(p=>p.kills!=null || p.damage!=null))
      }
    }
    assert.equal(sides.initialCT(match),1)
    const expected=engine.create()
    engine.feed(expected,lines.slice(live).join('\n'))
    assert.deepEqual(sides.orient(match,engine.project(state)).score,[...expected.score].reverse())
    // O recorte sem aquecimento perde as desconexões de quem saiu antes da
    // faca. O CS2 ainda imprime esses slots, com todos os contadores zerados.
    const totals=p=>[p.kills,p.deaths,p.assists,p.damage,p.hs]
    for(const p of Object.values(expected.players)) {
      if(totals(p).some(Boolean)) assert.deepEqual(totals(state.players[p.id]),totals(p))
    }
    for(const p of Object.values(state.players)) assert.deepEqual(totals(p),totals(expected.players[p.id]))
  }
})
