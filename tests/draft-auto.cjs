'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const http=require('node:http')
const path=require('node:path')
const {once}=require('node:events')
const {Store}=require('../live/store.cjs')
const {Draft,publicDraft}=require('../live/draft.cjs')
const {draftLive}=require('../live/draft-live.cjs')
const {change}=require('../live/draft-control.cjs')
const {service}=require('../live/server.cjs')
const {hash,clean}=require('../live/input.cjs')
const engine=require('../live/engine.cjs')
const {fields,start,win,matchStart,announcement}=require('./helpers/cs2.cjs')
const owner='qa'
const end='World triggered "Match_End"'
const join=(...lines)=>lines.join('\n')
const account=(team,i)=>team*100+i
function stats(a,b,ct=1,tr=0,map='de_mirage',n=4,extra={}) {
  const players={}
  for(const [side,id] of [a,b].entries()) for(let i=1;i<=n;i++)
    players['player_'+(side*5+i)]={accountid:account(id,i),team:3-side,kills:i,name:'Mesmo nick'}
  return JSON.stringify({name:'round_stats',map,score_ct:ct,score_t:tr,players:{...players,...extra}})
}

function setup(t,store,base='http://127.0.0.1:8772') {
  if(!store) {
    store=new Store(':memory:',90000,true)
    t.after(()=>{if(store.db.isOpen) store.db.close()})
  }
  const draft=new Draft(store,true)
  const read=()=>draft.read(owner)
  const save=body=>draft.read(owner,{...body,version:read().version})
  const edit=body=>change(store,owner,read(),{...body,version:read().version},base)
  for(const team of read().teams) {
    // Somente os quatro jogadores de linha. Nenhuma conta de capitão.
    team.players.forEach((p,i)=>{if(i) p.steamUrl=String(account(team.id,i))})
    save({...team,action:'team'})
  }
  const arenas=[1,2,3].map(i=>{
    edit({...fields,name:'Arena '+i,ip:'127.0.0.1',port:27015+i})
    const {id}=read().arenas[i-1]
    const {url}=edit({action:'rotate',id})
    return {id,digest:hash(url.split('/').pop()),url}
  })
  function send(i,body,offset='') {
    const {digest}=arenas[i]
    return store.receive(digest,body,offset,store.authenticate(digest).matchId)
  }
  return {store,read,save,edit,arenas,send,live:()=>draftLive(store,owner).matches}
}

test('Três arenas trocadas, mesmo mapa, sem capitães, intervalo e segunda rodada sem intervenção',t=>{
  const {store,read,save,arenas,send,live}=setup(t)
  save({action:'maps',maps:['Dust II','','','','']})
  const pairs=[[6,5],[3,4],[2,1]]
  for(const [i,[a,b]] of pairs.entries()) {
    send(i,join(matchStart,stats(2,3),'World triggered "Knife_Round_Start"',end))
    send(i,join(start,win,stats(a,b,1,0,'de_mirage',2)))
  }
  assert.deepEqual(live(),[])
  assert.deepEqual(read().bindings,[])
  for(const i of [1,2,0]) send(i,stats(...pairs[i],i+2,1))
  assert.deepEqual(read().games.slice(0,3).map(g=>[g.arena,g.map]),
    [['Arena 3','Mirage'],['Arena 2','Mirage'],['Arena 1','Mirage']])
  assert.deepEqual(live().map(m=>[m.gameId,m.ct,m.score]),[[1,1,[1,4]],[2,0,[3,1]],[3,1,[1,2]]])
  assert.ok(read().bindings.every(b=>b.rosterAuto && b.identified))
  assert.ok(!JSON.stringify(live()).includes('765611'))
  for(const [i,[a,b]] of pairs.entries()) {
    send(i,stats(a,b,8,4))
    send(i,join('World triggered "Switch_Sides"','World triggered "Round_Start"',stats(b,a,5,9)))
    send(i,join(stats(b,a,6,13),'Game Over: competitive de_mirage score 6:13'),'cs|100|200')
  }
  assert.deepEqual(read().games.slice(0,3).map(g=>g.score),[[6,13],[13,6],[6,13]])
  assert.equal(publicDraft(store,owner).ranking.length,24)
  assert.deepEqual(live(),[])
  const version=read().version
  assert.ok(send(0,join(stats(5,6,6,13),'Game Over: competitive de_mirage score 6:13'),'cs|100|200').duplicate)
  assert.equal(read().version,version)
  for(const [i,[a,b]] of [[5,2],[6,4],[1,3]].entries())
    send(i,join(start.replace('mirage','dust2'),stats(a,b,13,8,'de_dust2'),end))
  assert.deepEqual(read().games.slice(3,6).map(g=>[g.map,g.score]),
    [['Dust II',[13,8]],['Dust II',[8,13]],['Dust II',[8,13]]])
  assert.ok(read().arenas.every(a=>a.available))
  for(const {id} of arenas) {
    const m=store.owned('servers',owner,id)
    assert.equal(store.get('SELECT count(*) n FROM events WHERE server=? AND game=?',id,m.matchId).n,1)
  }
})

test('Não reaproveita elenco de aquecimento, mapa desconhecido, Steam duplicada ou times misturados',t=>{
  const {read,live,send}=setup(t)
  send(0,join(announcement,stats(1,2),matchStart,stats(1,2,1,0,'de_mirage',2,{
    player_5:{accountid:101,team:3},player_10:{accountid:201,team:2}
  })))
  send(1,join(start,stats(3,4,1,0,'de_mirage',4,{player_10:{accountid:501,team:2}})))
  send(2,join(start.replace('mirage','unknown'),stats(5,6,2,0,'de_unknown')))
  assert.deepEqual(read().bindings,[])
  assert.match(read().arenas[0].autoStatus,/Mínimo/)
  assert.match(read().arenas[1].autoStatus,/conflitantes/)
  assert.match(read().arenas[2].autoStatus,/Mapa fora/)
  send(1,join(stats(3,4,13,0),end))
  send(0,stats(1,2,2,0,'de_mirage',3))
  assert.equal(live().length,1)
  send(0,stats(1,3,13,0))
  assert.deepEqual(live(),[])
  send(0,end)
  assert.match(read().bindings[0].resultIssue,/conflitantes/)
  assert.deepEqual(read().bindings[0].stats,[])
  assert.ok(read().games.every(g=>!g.score))
})

test('Todas as 48 combinações de arena e CT inicial, com as três partidas simultâneas',t=>{
  for(const order of [[1,2,3],[1,3,2],[2,1,3],[2,3,1],[3,1,2],[3,2,1]]) {
    for(let mask=0;mask<8;mask++) {
      const {store,read,send,live}=setup(t)
      for(const i of [2,0,1]) send(i,start)
      for(const i of [1,0,2]) {
        const b=order[i]*2
        const sides=mask & (1<<i) ? [b,b-1] : [b-1,b]
        send(i,stats(...sides,i+2,1))
      }
      const matches=live()
      assert.equal(matches.length,3)
      for(const [i,id] of order.entries()) {
        const match=matches.find(m=>m.gameId===id)
        assert.equal(read().games[id-1].arena,'Arena '+(i+1))
        assert.equal(match.ct,(mask>>i)&1)
        assert.deepEqual(match.score,match.ct ? [1,i+2] : [i+2,1])
      }
      store.db.close()
    }
  }
})

test('Não duplica confronto, não ocupa o mesmo time em outra arena e preserva lançamento manual',t=>{
  const {read,save,live,send}=setup(t)
  save({...read().games[1],action:'game',score:[13,7]})
  send(0,join(start,stats(1,2)))
  send(1,join(start,stats(2,1)))
  send(2,join(start,stats(1,5)))
  assert.equal(live().length,1)
  assert.ok(read().arenas.slice(1).every(a=>/outra arena/.test(a.autoStatus)))
  send(0,join(stats(1,2,13,6),end))
  send(2,join(stats(1,5,13,3),end))
  send(1,end)
  send(1,join(start,stats(3,4,13,1),end))
  assert.equal(read().bindings.length,1)
  assert.deepEqual(read().games.filter(g=>g.score).map(g=>g.score),[[13,6],[13,7]])
})

test('Recupera o primeiro ponto e bloco parcial ao reabrir SQLite. Lote já enfileirado segue o vínculo',t=>{
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ebcs-auto-'))
  const file=path.join(dir,'arena.sqlite')
  let db=new Store(file,90000,true)
  t.after(()=>{if(db.db.isOpen) db.db.close();fs.rmSync(dir,{force:true,recursive:true})})
  const {store,send,arenas}=setup(t,db)
  const block=stats(4,3)
  send(0,join(start,win,'JSON_BEGIN'+block.slice(0,100)))
  store.db.close()
  db=new Store(file,90000,true)
  const draft=new Draft(db,true)
  const {digest}=arenas[0]
  db.receive(digest,block.slice(100)+'JSON_END','',null)
  assert.deepEqual(draftLive(db,owner).matches[0].score,[0,1])
  db.receive(digest,join(stats(4,3,13,8),end),'',null)
  assert.deepEqual(draft.read(owner).games[1].score,[8,13])
  assert.equal(db.get('SELECT COUNT(DISTINCT game) n FROM events').n,1)
})

test('Mata-mata reconhece semifinais simultâneas e só o próximo mapa da MD3 até decidir',t=>{
  const {read,save,send}=setup(t)
  for(const g of read().games) save({...g,action:'game',score:[13,5]})
  const play=(i,a,b,map)=>send(i,join(start.replace('mirage',map),stats(a,b,13,9,'de_'+map),end))
  play(2,2,3,'mirage')
  play(0,1,4,'inferno')
  play(1,1,2,'dust2')
  const before=read().version
  play(1,1,2,'dust2')
  play(0,1,2,'dust2')
  assert.equal(read().version,before)
  play(2,1,2,'nuke')
  const state=read()
  assert.deepEqual(state.bindings.map(b=>b.gameId).sort(),[16,21,26,27])
  assert.deepEqual(state.playoffs.series[2].games.map(g=>g.map),['Dust II','Nuke'])
  assert.equal(state.playoffs.champion,1)
  play(0,1,2,'ancient')
  assert.equal(read().version,state.version)
})

test('Ignora encerramento atrasado, separa dois mapas no mesmo lote e mantém a orientação',t=>{
  const {send,read,live}=setup(t)
  const at=(h,line)=>'L 12/27/2026 - '+h+':00:00: '+line
  send(0,join(at(20,announcement),at(20,matchStart),at(20,stats(2,1))))
  send(0,join(at(19,stats(1,2,13,8)),at(19,'Game Over: competitive de_mirage score 13:8')))
  assert.deepEqual(live()[0].score,[0,1])
  assert.equal(read().games[0].score,null)
  send(0,join(at(21,'Game Over: competitive de_mirage score 13:8'),start,stats(3,4)))
  assert.deepEqual(read().games[0].score,[8,13])
  assert.deepEqual(live().map(m=>m.gameId),[2])
  assert.equal(read().games[1].arena,'Arena 1')
})

test('Novo início, divergência de mapa ou aborto impedem atribuição e liberam a arena',t=>{
  const {send,read,live}=setup(t)
  send(0,join(start,stats(1,2)))
  send(0,join(matchStart,'Game Over: competitive de_mirage score 13:7'))
  send(0,join(start,stats(3,4)))
  send(0,'World triggered "Match_Aborted"')
  send(0,join(start,stats(5,6)))
  send(0,join(stats(5,6,13,7,'de_nuke'),end))
  const state=read()
  assert.deepEqual(live(),[])
  assert.ok(state.games.every(g=>!g.score))
  assert.equal(state.bindings.length,3)
  assert.ok(state.bindings.every(b=>b.resultIssue && !b.stats.length))
  assert.ok(state.arenas.every(a=>a.available))
})

test('Elencos por ações individuais, sem round_stats, com agenda remanejada e mapa no início',t=>{
  const {send,read,save,live}=setup(t)
  save({action:'swapTeams',first:1,second:6})
  save({action:'swap',first:1,second:2})
  send(0,join(start,win))
  for(let i=1;i<=3;i++) {
    const player=(team,side)=>'"Nick<'+account(team,i)+'><[U:1:'+account(team,i)+']><'+side+'>"'
    send(0,player(2,'CT')+' killed '+player(6,'TERRORIST')+' with "ak47"')
  }
  assert.deepEqual(live().map(m=>[m.gameId,m.score]),[[1,[0,1]]])
  assert.equal(read().games[0].round,2)
  assert.equal(read().games[0].arena,'Arena 1')
})

test('Empate congela todos os dados no primeiro boletim de 24 rounds. O mata-mata continua',t=>{
  const {send,read,save,store}=setup(t)
  const farm='"A<1><[U:1:101]><CT>" killed "B<6><[U:1:201]><TERRORIST>" with "ak47" (headshot)'
  const extra={player_1:{accountid:101,team:3,kills:15,hs:4,dmg:1800,kast:75,rating:1.25}}
  const tie=stats(1,2,12,12,'de_mirage',4,extra)
  send(0,join(start,stats(1,2,11,12),'Team "CT" triggered "Win" (CT "12") (T "12")','JSON_BEGIN'+tie.slice(0,145)))
  send(0,join(tie.slice(145)+'JSON_END',farm,stats(1,2,12,12),stats(1,2,16,14),end))
  const state=read()
  assert.deepEqual(state.games[0].score,[12,12])
  const p=state.games[0].stats.find(p=>p.id==='t1p2')
  assert.deepEqual([p.kills,p.hs,p.damage,p.kast,p.rating],[15,4,1800,75,1.25])
  send(0,join(farm,stats(1,2,16,14),'Game Over: competitive de_mirage score 16:14'))
  assert.deepEqual(read().games[0],state.games[0])
  assert.equal(read().version,state.version)
  for(const g of state.games.slice(1)) save({...g,action:'game',score:[13,g.a]})
  const [semi]=read().playoffs.series
  assert.ok(semi.a && semi.b)
  send(1,join(start,stats(semi.a,semi.b,12,12),'World triggered "Overtime_Start"'))
  store.tick(Date.now()+10000)
  assert.equal(read().playoffs.series[0].games[0].score,null)
  send(1,join(stats(semi.a,semi.b,16,14),end))
  assert.deepEqual(read().playoffs.series[0].games[0].score,[16,14])
})

test('Ponto sem Game Over nem tabela final encerra por tempo. 12–10 continua e 13–11 encerra',t=>{
  const {send,read,store}=setup(t)
  send(0,join(start,stats(1,2,12,10)))
  send(1,join(start,stats(3,4,13,11)))
  send(2,join(start,stats(5,6,11,12),'Team "CT" triggered "Win" (CT "12") (T "12")'))
  store.tick(Date.now()+5000)
  assert.deepEqual(read().games.slice(0,3).map(g=>g.score),[null,[13,11],[12,12]])
  const version=read().version
  store.tick(Date.now()+10000)
  assert.equal(read().version,version)
})

test('Não perde o jogo seguinte nem fecha no meio de um boletim. Game Over isolado não recupera',t=>{
  const {send,read,store,edit,live}=setup(t)
  send(0,join(start,stats(1,2,12,12),start,stats(3,4,13,8)))
  send(0,join(start,stats(5,6,3,1)))
  assert.deepEqual(read().games.slice(0,3).map(g=>g.score),[[12,12],[13,8],null])
  assert.equal(live()[0].gameId,3)
  edit({action:'finish',gameId:3})
  send(0,'Game Over: competitive de_mirage score 13:7')
  assert.equal(read().games[2].score,null)
  const block=stats(1,3,12,12,'de_mirage',4,{player_1:{accountid:101,team:3,kills:21}})
  send(1,join(start,stats(1,3,12,11),'Team "T" triggered "Win" (CT "12") (T "12")','JSON_BEGIN'+block.slice(0,55)))
  store.tick(Date.now()+4500)
  assert.equal(read().games[3].score,null)
  send(1,block.slice(55)+'JSON_END')
  assert.equal(read().games[3].stats.find(p=>p.id==='t1p2').kills,21)
})

test('Reenvio nativo de início não força o fechamento antes da tabela de 24 rounds',t=>{
  const {send,read}=setup(t)
  const first=join(start,stats(1,2))
  send(0,first,'srv|0|500')
  send(0,'Team "T" triggered "Win" (CT "12") (T "12")','srv|500|550')
  assert.ok(send(0,first,'srv|0|500').duplicate)
  assert.equal(read().games[0].score,null)
  send(0,stats(1,2,12,12,'de_mirage',4,{player_1:{accountid:101,team:3,kills:22}}))
  assert.equal(read().games[0].stats.find(p=>p.id==='t1p2').kills,22)
  send(1,join(start,stats(3,4,5,4),end,stats(3,4,12,12)))
  assert.deepEqual(read().games[1].score,[12,12])
})

test('Retomada com novo boletim dos mesmos times. Mistura, mapa diferente ou edição manual bloqueiam a correção',t=>{
  const {send,edit,read,save,live}=setup(t)
  send(0,join(start,stats(1,2,5,4)))
  edit({action:'finish',gameId:1})
  send(0,stats(1,2,6,4))
  assert.deepEqual(live().map(m=>m.score),[[6,4]])
  send(0,join('World triggered "Match_Aborted"',stats(1,2,12,12)))
  assert.deepEqual(read().games[0].score,[12,12])
  send(1,join(start,stats(3,4,10,11),end))
  send(1,stats(3,5,12,12))
  assert.equal(read().games[1].score,null)
  send(2,join(start,stats(5,6,11,11),end))
  send(2,stats(5,6,12,12,'de_nuke'))
  assert.equal(read().games[2].score,null)
  save({...read().games[2],action:'game',score:[13,11]})
  const version=read().version
  send(2,stats(5,6,12,12))
  assert.equal(read().version,version)
  assert.deepEqual(read().games[2].score,[13,11])
})

test('Receptor LAN aceita três CFGs sem vínculo prévio, recusa IP diferente e credencial revogada',async t=>{
  const {server,original,receiver}=service({db:':memory:',admins:{qa:crypto.randomUUID()},draftOwner:owner})
  for(const app of [server,receiver]) {
    app.listen(0,'127.0.0.1')
    await once(app,'listening')
  }
  t.after(()=>{receiver.close();server.close()})
  const {arenas,read,edit}=setup(t,original,'http://127.0.0.1:'+receiver.address().port)
  const post=async(i,body)=>(await fetch(arenas[i].url,{method:'POST',body})).status
  const arrival=once(receiver,'request')
  const first=http.request(arenas[0].url,{method:'POST'})
  const response=once(first,'response')
  first.write(start+'\n')
  await arrival
  const queued=once(receiver,'request')
  const next=post(0,stats(5,6,3,1))
  await queued
  first.end(stats(5,6))
  const [res]=await response
  res.resume()
  assert.equal(res.statusCode,200)
  assert.deepEqual(await Promise.all([next,post(1,join(start,stats(3,4))),post(2,join(start,stats(1,2)))]),[200,200,200])
  assert.deepEqual(read().bindings.find(b=>b.gameId===3).score,[3,1])
  assert.deepEqual(read().games.slice(0,3).map(g=>g.arena),['Arena 3','Arena 2','Arena 1'])
  edit({action:'revoke',id:arenas[1].id})
  assert.equal(await post(1,end),401)
  edit({...fields,name:'Outra',ip:'192.168.1.50',port:27272})
  const id=read().arenas.find(a=>a.name==='Outra').id
  arenas.push(edit({action:'rotate',id}))
  assert.equal(await post(3,start),403)
})

if(process.env.EBCS_LOG_DIR) test('Reprodução privada da Glacon por lotes, ordem invertida e sem capitães',t=>{
  const dir=process.env.EBCS_LOG_DIR
  const files=fs.readdirSync(dir).filter(f=>/^2026_12_13_\d+\.log$/.test(f))
  assert.equal(files.length,12)
  let completed=0,draws=0
  for(const [i,file] of files.entries()) {
    const {store,read,save,send}=setup(t)
    const lines=clean(fs.readFileSync(path.join(dir,file),'utf8')).split('\n')
    // Simula o cadastro prévio a partir da primeira tabela de jogadores do log.
    // O receptor recebe os mesmos eventos em lotes, sem o confronto nem o mapa.
    const reference=engine.create({requireLive:true})
    let players
    engine.feed(reference,lines.join('\n'),()=>{
      players??=Object.values(reference.players).filter(p=>p.steamId && p.team!=null)
    })
    for(const [side,team] of read().teams.slice(0,2).reverse().entries()) {
      const ids=players.filter(p=>p.team===side).map(p=>p.steamId)
      assert.ok(ids.length>=4)
      team.players.forEach((p,j)=>{p.steamUrl=j ? ids[j-1] : ''})
      save({...team,action:'team'})
    }
    for(let n=0;n<lines.length;n+=87) send(i%3,lines.slice(n,n+87).join('\n'))
    const state=read()
    assert.equal(state.bindings.length,1,file+' · '+state.arenas[i%3].autoStatus)
    const [g]=state.games
    assert.equal(g.arena,'Arena '+(i%3+1))
    assert.equal(state.bindings[0].ct,1)
    // Estes lotes são de uma LAN anterior à data padrão do BootCamp.
    const snapshot=publicDraft(store,owner)
    const archive=require('../live/draft-archive.cjs').download(store,owner,snapshot.version,g.id)
    const replay=require('../live/draft-replay.cjs').build({...snapshot,date:'2026-12-13'},g,archive)
    assert.equal(replay.rounds.length,g.score[0]+g.score[1])
    assert.equal(replay.rounds[0].ct,1)
    assert.equal(replay.rounds[12].ct,0)
    if(reference.status==='finished') {
      assert.deepEqual(g.score,[...reference.score].reverse(),file+' · '+state.bindings[0].resultIssue)
      completed++
    } else {
      assert.deepEqual(g.score,[12,12])
      assert.equal(g.stats.length,8)
      assert.equal(state.standings.find(t=>t.id===g.a).points,1)
      assert.equal(state.standings.find(t=>t.id===g.b).points,1)
      draws++
    }
  }
  assert.equal(completed,10)
  assert.equal(draws,2)
})

if(process.env.EBCS_LOG_DIR) for(const [file,total] of [['123957',175],['132833',173]]) {
  test('Glacon '+file+' · recuperação do 12–12, dez jogadores e abates extras descartados',t=>{
    const raw=fs.readFileSync(path.join(process.env.EBCS_LOG_DIR,'2026_12_13_'+file+'.log'),'utf8')
    const lines=clean(raw).split('\n')
    const point=lines.findIndex(line=>line.includes('(CT "12") (T "12")'))
    const table=lines.findIndex((line,i)=>i>point && line.includes('JSON_END'))
    const split=lines.findLastIndex((line,i)=>i<point && line.includes('JSON_END'))
    assert.ok(split>0 && table>point)
    const ref=engine.create({requireLive:true})
    const expected=[]
    engine.feed(ref,lines.slice(0,table+1).join('\n'),(round,ids)=>{
      if(round===24) for(const id of ids) expected.push({...ref.players[id]})
    })
    assert.equal(expected.length,10)
    assert.equal(expected.reduce((n,p)=>n+p.kills,0),total)
    const dir=fs.mkdtempDisposableSync(path.join(require('node:os').tmpdir(),'glacon-draw-'))
    const database=path.join(dir.path,'logs.sqlite')
    let db=new Store(database,90000,true)
    t.after(()=>{if(db.db.isOpen) db.db.close();dir.remove()})
    const {save,read,send,edit,arenas}=setup(t,db)
    for(const [side,team] of read().teams.slice(0,2).entries()) {
      const players=expected.filter(p=>p.team===side)
      team.players.forEach((p,j)=>{
        p.steamUrl=players[j].steamId
        players[j].participant=p.id
      })
      save({...team,action:'team'})
    }
    // O painel foi fechado antes do 24º round. No segundo caso, simular a
    // base da versão antiga que só guardou os lotes posteriores para revisão.
    for(let n=0;n<=split;n+=117) send(0,lines.slice(n,Math.min(n+117,split+1)).join('\n'))
    edit({action:'finish',gameId:1})
    const before=read().version
    const {id,digest}=arenas[0]
    const match=db.authenticate(digest).matchId
    const [a,b]=[0,1].map(side=>expected.find(p=>p.team===side))
    const person=p=>'"Teste<'+(p.team+1)+'><'+p.steamId+'><'+(p.team===ref.ct?'CT':'TERRORIST')+'>"'
    const kill=person(a)+' killed '+person(b)+' with "ak47" (headshot)'
    const farm=join('World triggered "Round_Start"',kill,kill,kill,
      JSON.stringify({name:'round_stats',score_ct:13,score_t:12,players:{
        player_1:{team:3,steamid:a.steamId,kills:99,hs:80,dmg:9999,rating:4,kast:100}}}))
    const batches=[lines.slice(split+1,point+1),lines.slice(point+1,table),[lines[table],farm],lines.slice(table+1)]
    for(const part of batches) {
      const body=part.join('\n')
      if(file==='123957') send(0,body)
      else db.run('INSERT INTO events(server,game,at,fingerprint,message) VALUES(?,?,?,?,?)',
        id,match,Date.now(),hash(body),body)
    }
    if(file==='123957') assert.deepEqual(read().games[0].score,[12,12])
    else assert.equal(read().games[0].score,null)
    for(let i=0;i<2;i++) {
      db.db.close()
      db=new Store(database,90000,true)
      const draft=new Draft(db,true)
      db.receive(digest,farm,'',match)
      const state=draft.read(owner)
      assert.equal(state.version,before+1)
      assert.deepEqual(state.games[0].score,[12,12])
      assert.equal(state.games[0].stats.length,10)
      assert.equal(state.ranking.reduce((sum,p)=>sum+p.kills,0),total)
      for(const player of expected) {
        const saved=state.games[0].stats.find(p=>p.id===player.participant)
        for(const k of ['kills','deaths','assists','damage','hs','firstKills','openingDeaths','clutches','k2','k3','k4','k5','kast'])
          assert.equal(saved[k]??null,player[k]??null,k+' · '+player.participant)
      }
      assert.ok(state.standings.filter(r=>r.id<=2).every(r=>r.played===1 && r.points===1))
      assert.equal(state.history.filter(r=>r.reason.startsWith('Recuperação automática')).length,1)
    }
  })
}
