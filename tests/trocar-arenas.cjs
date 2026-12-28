'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const {fields,start}=require('./helpers/cs2.cjs')
const {corrigir}=require('../tools/glacon/corrigir-1-3.cjs')
const {trocar}=require('../tools/glacon/trocar-arenas.cjs')
const {recuperar}=require('../tools/glacon/recuperar-rodada.cjs')
const {recuperarAoVivo}=require('../tools/glacon/retomar-painel.cjs')
const live=path.resolve(process.env.EBCS_TEST_LIVE || path.join(__dirname,'../live'))
const {Store}=require(path.join(live,'store.cjs'))
const {Draft}=require(path.join(live,'draft.cjs'))
const {draftLive}=require(path.join(live,'draft-live.cjs'))
const {change}=require(path.join(live,'draft-control.cjs'))
const {hash}=require(path.join(live,'input.cjs'))
const owner='glacon'
function setup(t,comElencos=false) {
  const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'teste-1-3-'))
  fs.mkdirSync(path.join(root,'dados'))
  fs.mkdirSync(path.join(root,'app'))
  fs.symlinkSync(live,path.join(root,'app/live'),'junction')
  fs.copyFileSync(path.join(__dirname,'../tools/glacon/backup.cjs'),path.join(root,'app/backup.cjs'))
  const file=path.join(root,'dados/ebcs.sqlite.original.sqlite')
  const store=new Store(file,90000,true)
  t.after(()=>{
    store.db.close()
    fs.unlinkSync(path.join(root,'app/live'))
    fs.rmSync(root,{recursive:true,force:true})
  })
  const draft=new Draft(store,true)
  const read=body=>draft.read(owner,body)
  const edit=body=>change(store,owner,read(),{version:read().version,...body},'http://127.0.0.1:8772')
  if(comElencos) for(const team of read().teams) {
    team.players.forEach((p,i)=>p.steamUrl=String(i===0 ? 100+team.id : 200+10*team.id+i))
    read({...team,action:'team',version:read().version})
  }
  edit({action:'captains',captains:{1:'101',2:'102',3:'103',4:'104',5:'105',6:'106'}})
  const arenas=[1,2,3].map(i=>{
    edit({...fields,name:'Arena '+i,port:27015+i})
    const id=read().arenas[i-1].id
    const digest=hash(edit({action:'rotate',id}).url.split('/').pop())
    return {id,digest}
  })
  read({action:'bindRound',round:1,version:read().version,games:arenas.map(({id},i)=>({
    id:i+1,serverId:id,ct:'auto',map:'Dust II'
  }))})
  const send=(i,text)=>{
    const {digest,uuid}=arenas[i-1]
    return store.receive(digest,text,'',uuid)
  }
  arenas.forEach((a,i)=>{
    a.uuid=store.authenticate(a.digest).matchId
    send(i+1,start.replace('de_mirage','de_dust2').split('\n').map(l=>'L 12/27/2026 - 17:38:00: '+l).join('\n'))
  })
  const stats=(i,n,ct,tr)=>send(i,JSON.stringify({name:'round_stats',score_ct:ct,score_t:tr,players:{
    player_1:{accountid:100+n,team:3,kills:3},player_2:{accountid:101+n,team:2,kills:2}
  }}))
  const feeds=()=>draftLive(store,owner).matches.map(m=>[m.gameId,...m.score])
  return {root,store,read,edit,send,stats,feeds,arenas}
}

for(const modo of ['aguardando','valendo','conflito','mudou','zerados','congelados','ativos','combate']) test('Correção durante a segunda rodada · '+modo,async t=>{
  const {root,store,read,edit,send,feeds,arenas}=setup(t,true)
  const {corrigirAgenda}=require('../tools/glacon/agenda-rodada.cjs')
  const {segunda}=require('../tools/glacon/painel-segunda.cjs')
  for(const [i,[a,b]] of [[1,5],[2,6],[3,4]].entries()) {
    elenco(send,i+1,a,3,1,b)
    edit({action:'finish',gameId:i+1})
  }
  await corrigirAgenda(root,()=>true)
  read({...read().games[0],action:'game',version:read().version,score:[13,11]})
  read({action:'bindRound',round:2,version:read().version,games:[1,0,2].map((j,i)=>({
    id:i+4,serverId:arenas[j].id,ct:'auto',map:'Mirage'
  }))})
  for(const [i,[a,b]] of [[5,2],[1,4],[6,3]].entries()) {
    arenas[i].uuid=store.authenticate(arenas[i].digest).matchId
    if(modo==='valendo') send(i+1,start)
    if(['zerados','congelados','ativos','combate'].includes(modo)) {
      const extras=[[1,1,1,1,1],[2,2,6,6,6,6,6],[]][i]
      for(const round of [3,4,5,6]) {
        const lista=[...Array(5).fill(a),...Array(5).fill(b),...extras]
        const players={}
        lista.forEach((time,k)=>{
          const pos=lista.slice(0,k).filter(t=>t===time).length
          const id=pos===0 ? 100+time : 200+10*time+pos
          const valor=k<10 || modo==='ativos' ? round : modo==='congelados' ? 2 : 0
          players['player_'+k]=[id,k<5?3:2,valor,valor,0,valor*45].join(',')
        })
        const json=JSON.stringify({name:'round_stats',score_ct:round,score_t:i+1,
          fields:'accountid,team,kills,deaths,assists,dmg',players})
        send(i+1,'JSON_BEGIN'+json+'JSON_END')
        if(modo==='combate' && i===0 && round===5)
          send(1,'"Teste<11><[U:1:101]><CT>" killed "Outro<2><[U:1:102]><TERRORIST>" with "ak47"')
      }
    } else elenco(send,i+1,a,5,i+1,modo==='conflito' && i===0 ? 3 : b)
  }
  const antes=read()
  const registros=()=>['events','servers'].map(table=>store.db.prepare('SELECT * FROM '+table).all())
  const eventos=registros()
  if(['conflito','mudou','ativos','combate'].includes(modo)) {
    await assert.rejects(segunda(root,()=>{if(modo==='mudou') send(1,start);return true}),/diverg|capitães|dez jogadores|prévia|confirmação do CT|atividade|conflito|ativo/i)
    assert.deepEqual(read().games,antes.games)
    assert.equal(read().version,antes.version)
    return
  }
  await segunda(root,()=>true)
  assert.deepEqual(registros(),eventos)
  assert.deepEqual(read().games.slice(0,3),antes.games.slice(0,3))
  assert.deepEqual(read().games.slice(3,6).map(g=>[g.a,g.b,g.arena]),[[5,2,'Arena 1'],[1,4,'Arena 2'],[6,3,'Arena 3']])
  const logs=require('../tools/glacon/painel-segunda.cjs').salvar(root)
  for(const i of [1,2,3]) {
    const log=fs.readFileSync(path.join(logs,'Arena-'+i+'.log'),'utf8')
    assert.match(log,/round_stats/)
    assert.doesNotMatch(log,/de_dust2/)
  }
  assert.deepEqual(feeds(),modo==='valendo'?[[4,5,1],[5,5,2],[6,5,3]]:[])
  await assert.rejects(segunda(root,()=>true),/já está/)
  if(modo!=='valendo') send(1,start)
  elenco(send,1,5,6,1,2)
  assert.deepEqual(feeds()[0],[4,6,1])
  send(1,'Game Over: competitive de_mirage score 13:1 after 20 min')
  assert.deepEqual(read().games[3].score,[13,1])
})

function elenco(send,arena,primeiro,ct,tr,segundo=primeiro+1) {
  const players={}
  for(let k=0;k<10;k++) {
    const time=k>=5 ? segundo : primeiro
    players['player_'+k]={accountid:k%5===0 ? 100+time : 200+10*time+k%5,
      team:k>=5?2:3,kills:k,deaths:k+1,name:'texto-privado'}
  }
  send(arena,JSON.stringify({name:'round_stats',score_ct:ct,score_t:tr,players}))
}

test('Corrige agenda e importa as três súmulas depois do fechamento antecipado, sem afetar a próxima rodada',async t=>{
  const {root,store,read,send,edit,feeds}=setup(t,true)
  const {corrigirAgenda}=require('../tools/glacon/agenda-rodada.cjs')
  const {consulta}=require('../tools/glacon/conferir-rodada.cjs')
  const pares=[[1,5],[2,6],[3,4]]
  for(const [i,[a,b]] of pares.entries()) {
    elenco(send,i+1,a,3,1,b)
    edit({action:'finish',gameId:i+1})
  }
  const antes=read()
  const fisicos=()=>['servers','events'].map(table=>store.db.prepare('SELECT * FROM '+table).all())
  const sinais=fisicos()
  assert.equal(await corrigirAgenda(root,()=>false),null)
  assert.deepEqual(read(),antes)
  assert.equal((await corrigirAgenda(root,()=>true)).length,5)
  assert.deepEqual(fisicos(),sinais)
  const atual=read()
  assert.equal(atual.canUndo,false)
  assert.equal(atual.version,antes.version+1)
  assert.ok(atual.bindings.every(b=>b.status==='finished' && !b.stats.length && b.score===null))
  assert.deepEqual(feeds(),[])
  const jogos=atual.games
  assert.deepEqual(jogos.slice(0,3).map(g=>[g.a,g.b]),pares)
  assert.deepEqual(jogos.slice(3,6),antes.games.slice(3,6))
  assert.equal(new Set(jogos.map(g=>[g.a,g.b].sort().join('-'))).size,15)
  for(let i=1;i<=5;i++) assert.equal(new Set(jogos.filter(g=>g.round===i).flatMap(g=>[g.a,g.b])).size,6)
  await assert.rejects(corrigirAgenda(root,()=>true),/corrigida/)
  for(const [i,[a,b]] of pares.entries()) {
    elenco(send,i+1,a,13,i+1,b)
    send(i+1,'L 12/27/2026 - 18:00:00: Game Over: competitive de_dust2 score 13:'+(i+1)+' after 22 min')
  }
  const {pasta,texto}=consulta(root)
  assert.equal(texto.match(/10\/10 jogadores/g)?.length,3)
  const logs=require(path.join(live,'draft-log.cjs')).logImports()
  for(const id of [1,2,3]) {
    const log=fs.readFileSync(path.join(pasta,'Arena-'+id+'.log'),'utf8')
    const version=read().version
    const previa=logs.prepare(store,owner,'teste',read(),{id,log,version})
    assert.deepEqual(previa.score,[13,id])
    const body={action:'importLog',id,version,logToken:previa.logToken}
    store.draft.read(owner,body,logs.confirm(owner,'teste',body))
  }
  assert.equal(read().ranking.length,30)
  read({action:'bindRound',round:2,version:read().version,games:read().arenas.map(({id},i)=>({
    id:i+4,serverId:id,ct:'auto',map:'Mirage'
  }))})
  assert.equal(read().bindings.length,6)
  const segunda=read()
  await assert.rejects(corrigirAgenda(root,()=>true,require('../tools/glacon/agenda-planilha.cjs').ajustar),/vinculado/)
  assert.deepEqual(read(),segunda)
})
test('Recusa agenda se um jogo tem elencos diferentes ou se já existe uma súmula',async t=>{
  const {root,read,send,edit}=setup(t,true)
  const {corrigirAgenda}=require('../tools/glacon/agenda-rodada.cjs')
  for(const id of [1,2,3]) {
    elenco(send,id,2*id-1,5,2)
    edit({action:'finish',gameId:id})
  }
  const antes=read()
  await assert.rejects(corrigirAgenda(root,()=>true),/elencos/)
  assert.deepEqual(read(),antes)
  read({...read().games[0],action:'game',version:read().version,score:[13,4]})
  await assert.rejects(corrigirAgenda(root,()=>true),/placar/)
})

for(const anterior of [false,true]) test('Planilha 18h20, a partir da '+(anterior?'agenda corrigida':'v16'),async t=>{
  const {root,store,read,send,edit}=setup(t,true)
  const {corrigirAgenda}=require('../tools/glacon/agenda-rodada.cjs')
  const {ajustar}=require('../tools/glacon/agenda-planilha.cjs')
  for(const [i,[a,b]] of [[1,5],[2,6],[3,4]].entries()) {
    elenco(send,i+1,a,3,1,b)
    edit({action:'finish',gameId:i+1})
  }
  if(anterior) {
    await corrigirAgenda(root,()=>true)
    for(const [i,score] of [[13,11],[8,13],[13,6]].entries())
      read({...read().games[i],action:'game',version:read().version,score})
  }
  const before=read()
  const dump=()=>store.db.prepare('SELECT * FROM matches').all()
  const matches=dump()
  assert.equal(await corrigirAgenda(root,()=>false,ajustar),null)
  assert.deepEqual(read(),before)
  const plano=await corrigirAgenda(root,()=>true,ajustar)
  assert.equal(plano.length,5)
  const after=read()
  assert.equal(after.version,before.version+1)
  if(anterior) {
    assert.deepEqual(after.games.slice(0,3),before.games.slice(0,3))
    assert.deepEqual(matches,dump())
    assert.deepEqual(after.standings,before.standings)
  }
  const ids=[0,5,1,2,6,4,3]
  const tabela=after.games.map(g=>''+ids.indexOf(g.a)+ids.indexOf(g.b))
  assert.deepEqual(tabela,'21 34 65 13 25 46 14 26 35 15 24 36 16 23 45'.split(' '))
  await assert.rejects(corrigirAgenda(root,()=>true,ajustar))
  assert.deepEqual(read(),after)
})

for(const cruzado of [false,true]) test('Confere os três elencos após fechar no admin, arenas '+(cruzado?'invertidas':'originais'),t=>{
  const {root,store,send,edit,read}=setup(t,true)
  const {consulta}=require('../tools/glacon/conferir-rodada.cjs')
  const {conferir}=require('../tools/glacon/conferir-times.cjs')
  for(const i of [1,2,3]) {
    const destino=cruzado?4-i:i
    elenco(send,i,2*destino-1,4,i)
    edit({action:'finish',gameId:i})
    elenco(send,i,2*destino-1,13,i)
    send(i,'L 12/27/2026 - 18:00:00: Game Over: competitive de_dust2 score 13:'+i+' after 22 min')
  }
  const before=read()
  const v=store.get('PRAGMA data_version').data_version
  const {pasta,texto}=consulta(root)
  assert.deepEqual(fs.readdirSync(pasta).sort(),['Arena-1.log','Arena-2.log','Arena-3.log','CONFERENCIA.txt'])
  assert.doesNotMatch(texto,/texto-privado|765611|127\.0\.0\.1|192\.168|accountid/)
  assert.equal(store.get('PRAGMA data_version').data_version,v)
  assert.deepEqual(read(),before)
  const arenas=conferir(store.db,live)
  for(const i of [1,2,3]) {
    const a=arenas.find(r=>r.arena==='Arena '+i)
    assert.equal(a.id,cruzado?4-i:i,a.relatorio)
    assert.ok(a.ok,a.relatorio)
  }
})
test('Conferência não escolhe um confronto quando o elenco mudou durante a partida',t=>{
  const {store,send,edit}=setup(t,true)
  elenco(send,1,1,3,1)
  edit({action:'finish',gameId:1})
  elenco(send,1,5,5,2)
  const {conferir}=require('../tools/glacon/conferir-times.cjs')
  const resultado=conferir(store.db,live).find(r=>r.arena==='Arena 1')
  assert.equal(resultado.id,null)
  assert.equal(resultado.ok,false)
  assert.match(resultado.relatorio,/GZK/)
  assert.match(resultado.relatorio,/LANDIN/)
})

test('Troca a quente preserva sinais, pontos, jogadores, requisições em trânsito, jogo 2 e a cópia anterior',async t=>{
  const {root,store,read,edit,send,stats,feeds}=setup(t)
  stats(1,5,6,1)
  stats(2,3,4,2)
  stats(3,1,2,3)
  assert.deepEqual(feeds(),[[2,4,2]])
  edit({action:'side',gameId:3,ct:1})
  const invariantes=()=>['servers','events'].map(name=>store.db.prepare('SELECT * FROM '+name).all())
  const before=invariantes()
  const old=read()
  assert.equal(await corrigir(root,()=>false),null)
  assert.deepEqual(read(),old)
  const plan=await corrigir(root,()=>true)
  assert.equal(plan.length,2)
  const backup=new DatabaseSync(path.join(root,'backups',fs.readdirSync(path.join(root,'backups'))[0]),{readOnly:true})
  assert.equal(backup.prepare('SELECT max(version) AS v FROM draft_revisions').get().v,old.version)
  backup.close()
  assert.deepEqual(invariantes(),before)
  assert.equal(read().canUndo,false)
  assert.deepEqual(read().games.slice(0,3).map(g=>g.arena),['Arena 3','Arena 2','Arena 1'])
  assert.deepEqual(feeds(),[[1,2,3],[2,4,2],[3,6,1]])
  await assert.rejects(corrigir(root,()=>true))
  stats(3,1,3,3)
  assert.deepEqual(feeds(),[[1,3,3],[2,4,2],[3,6,1]])
  send(1,'Game Over: competitive de_dust2 score 13:1 after 20 min')
  assert.deepEqual(read().games[2].score,[13,1])
  assert.equal(read().games[0].score,null)
  assert.deepEqual(read().games[2].stats.map(p=>p.id).sort(),['t5p1','t6p1'])
})
test('Recusa a troca quando as equipes já estão certas ou um jogo encerrou',t=>{
  const {store,stats,read,edit}=setup(t)
  stats(1,1,5,3)
  stats(3,5,4,1)
  const before=read()
  assert.throws(()=>trocar(store.db,live,true))
  assert.deepEqual(read(),before)
  edit({action:'finish',gameId:1})
  assert.throws(()=>trocar(store.db,live,true))
})
test('Falha ao inserir a revisão desfaz as duas alterações, inclusive as parciais',t=>{
  const {store,stats,read,feeds}=setup(t)
  stats(1,5,5,3)
  stats(3,1,4,1)
  const before=read()
  store.db.exec("CREATE TRIGGER falha BEFORE INSERT ON draft_revisions BEGIN SELECT RAISE(ABORT,'teste rollback'); END")
  assert.throws(()=>trocar(store.db,live,true),/Não foi possível validar ou gravar/)
  assert.deepEqual(read(),before)
  assert.deepEqual(feeds(),[])
})
test('Recusa uma arena que recebeu os capitães do jogo 2',t=>{
  const {store,stats}=setup(t)
  stats(1,3,5,1)
  assert.throws(()=>trocar(store.db,live,true),/capitão do Jogo 2/)
})
test('Retoma após fechar só no admin e aceita os rounds seguintes nos mesmos servidores',async t=>{
  const {root,read,stats,send,edit,feeds}=setup(t)
  for(const i of [1,2,3]) {
    stats(i,7-2*i,4,i)
    edit({action:'finish',gameId:i})
  }
  await new Promise(r=>setTimeout(r,10))
  for(const i of [1,2,3]) stats(i,7-2*i,5,i)
  const before=read()
  assert.equal(await recuperarAoVivo(root,()=>false),null)
  assert.deepEqual(read(),before)
  const proposta=await recuperarAoVivo(root,plano=>{
    assert.match(plano[0],/LANDIN 5 × 1 AGR/)
    assert.match(plano[1],/PREMIUM 5 × 2 WOLF/)
    assert.match(plano[2],/GZK 5 × 3 JNT/)
    stats(3,1,6,3)
    return true
  })
  assert.match(proposta[2],/GZK 6 × 3 JNT/)
  assert.deepEqual(feeds(),[[1,6,3],[2,5,2],[3,5,1]])
  await assert.rejects(recuperarAoVivo(root,()=>true))
  stats(1,5,7,1)
  assert.deepEqual(feeds()[2],[3,7,1])
  send(1,'Game Over: competitive de_dust2 score 13:1 after 30 min')
  assert.deepEqual(read().games[2].score,[13,1])
  assert.deepEqual(read().games[2].stats.map(p=>p.id).sort(),['t5p1','t6p1'])
  assert.equal(read().games[2].arena,'Arena 1')
  assert.match(recuperar(root).texto,/Jogo-3-LANDIN-AGR-Arena-1/)
})
test('Bloqueia mistura de times nos registros posteriores ao fechamento',async t=>{
  const {root,read,stats,edit}=setup(t)
  for(const i of [1,3]) edit({action:'finish',gameId:i})
  await new Promise(r=>setTimeout(r,10))
  stats(1,1,3,1)
  stats(1,5,4,1)
  stats(3,1,4,1)
  const before=read()
  await assert.rejects(recuperarAoVivo(root,()=>true),/outro confronto/)
  assert.deepEqual(read(),before)
})
test('Recusa retomar sem continuidade e cancela se houve fim real entre prévia e confirmação',async t=>{
  const {root,read,stats,send,edit}=setup(t)
  for(const i of [1,3]) {
    stats(i,7-2*i,4,i)
    edit({action:'finish',gameId:i})
  }
  await assert.rejects(recuperarAoVivo(root,()=>true),/90 segundos/)
  await new Promise(r=>setTimeout(r,10))
  for(const i of [1,3]) stats(i,7-2*i,5,i)
  const before=read()
  await assert.rejects(recuperarAoVivo(root,plano=>{
    assert.match(plano[1],/sem alteração/)
    send(3,'Game Over: competitive de_dust2 score 13:3 after 20 min')
    return true
  }),/encerramento ou interrupção/)
  assert.deepEqual(read(),before)
})
test('Após encerrar no admin, recupera o fim recebido mais tarde sem alterar nenhuma súmula',t=>{
  const {root,store,read,stats,send,edit}=setup(t)
  for(const i of [1,2,3]) {
    stats(i,7-2*i,4,1)
    edit({action:'finish',gameId:i})
  }
  const before=read()
  const parcial=recuperar(root)
  assert.match(parcial.texto,/sem encerramento válido/)
  assert.ok(!parcial.texto.includes('Pronto para importar'))
  for(const i of [1,2,3]) {
    stats(i,7-2*i,13,i)
    send(i,'L 12/27/2026 - 18:00:00: Game Over: competitive de_dust2 score 13:'+i+' after 22 min')
  }
  const v=store.get('PRAGMA data_version').data_version
  const fim=recuperar(root)
  assert.notEqual(fim.pasta,parcial.pasta)
  assert.equal(store.get('PRAGMA data_version').data_version,v)
  assert.deepEqual(read(),before)
  assert.equal(fim.texto.match(/Pronto para importar/g)?.length,3)
  const logs=require(path.join(live,'draft-log.cjs')).logImports()
  for(const [id,dupla] of [[1,'GZK-JNT'],[2,'PREMIUM-WOLF'],[3,'LANDIN-AGR']]) {
    const nome='Jogo-'+id+'-'+dupla+'-Arena-'+(4-id)+'.log'
    const log=fs.readFileSync(path.join(fim.pasta,nome),'utf8')
    const version=read().version
    const previa=logs.prepare(store,owner,'teste',read(),{id,log,version})
    assert.deepEqual(previa.score,[13,4-id])
    const body={action:'importLog',id,version,logToken:previa.logToken}
    store.draft.read(owner,body,logs.confirm(owner,'teste',body))
  }
  assert.deepEqual(read().games.slice(0,3).map(g=>g.score),[[13,3],[13,2],[13,1]])
})
