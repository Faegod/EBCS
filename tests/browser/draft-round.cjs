'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {chromium}=require('../../tools/lan/node_modules/playwright-core')
const {service}=require('../../live/server.cjs')
const {change}=require('../../live/draft-control.cjs')
const {pinRecord}=require('../../live/draft-access.cjs')
const {start,announcement,win}=require('../helpers/cs2.cjs')

async function setup(t) {
  const {server,original,receiver}=service({db:':memory:',admins:{qa:crypto.randomUUID()},
    draftOwner:'qa',draftPin:pinRecord('0572'),steamRequest:async()=>{throw Error('offline')}})
  async function listen(s) {
    s.listen(0,'127.0.0.1')
    await once(s,'listening')
    t.after(()=>s.close())
    return 'http://127.0.0.1:'+s.address().port
  }
  const base=await listen(server)
  const browser=await chromium.launch({channel:'chrome'})
  t.after(()=>browser.close())
  const page=await browser.newPage({reducedMotion:'reduce'})
  page.setDefaultTimeout(5500)
  const errors=[],posts=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{
    if(r.method()==='POST' && r.url().endsWith('/draft/admin')) posts.push(r.postDataJSON())
  })
  return {page,base,original,draft:original.draft,errors,posts,listenReceiver:()=>listen(receiver)}
}

test('Controle do evento com PIN, teclado, capitães, três arenas e receptor em loopback',async t=>{
  const {page,base,draft,errors,posts,listenReceiver}=await setup(t)
  draft.read('qa',{action:'maps',version:0,maps:['','Mirage','','','']})
  await page.goto(base+'/EBCS/draft-admin.html')
  await page.fill('#secret','0572')
  await page.keyboard.press('Enter')
  await page.click('[data-view=live]')
  assert.ok(await page.isDisabled('#bindGames'))
  assert.ok(await page.isHidden('#liveMap'))
  assert.match(await page.innerText('#view'),/cadastre as arenas/)
  assert.match(await page.innerText('#view'),/8772/)
  await page.click('#captains')
  for(let i=1;i<=6;i++) await page.fill('[data-steam="'+i+'"]','[U:1:'+(100+i)+']')
  await page.click('#controlSave')
  await page.waitForSelector('#controlDialog',{state:'hidden'})
  const endpoint=await listenReceiver()
  await page.click('#refresh')
  await page.waitForSelector('#refresh:enabled')
  await page.click('#servers')
  const arenas=[]
  for(let i=1;i<=3;i++) {
    await page.click('#addServer')
    await page.fill('#arenaName','Arena '+i)
    await page.fill('#arenaIP','127.0.0.1')
    await page.fill('#arenaPort',String(27015+i))
    await page.click('#controlSave')
    const rotate=page.locator('[data-rotate]').nth(i-1)
    const id=await rotate.getAttribute('data-rotate')
    await rotate.click()
    await page.click('#controlSave')
    await page.waitForSelector('#cfgDownload')
    const commands=await page.locator('#controlFields textarea').first().inputValue()
    const url=commands.split('"')[1]
    assert.ok(url.startsWith(endpoint+'/api/original/cs2/ingest/'))
    arenas.push({id,url})
    await page.click('#controlBack')
  }
  await page.click('#controlClose')
  assert.equal(await page.locator('#arenaMonitor .arena-row').count(),3)
  await page.focus('#manualSummary')
  await page.keyboard.press('Enter')
  await page.waitForSelector('#liveMap:enabled')
  assert.equal(await page.isDisabled('#bindGames'),true)
  await page.selectOption('#liveMap','Nuke')
  await page.selectOption('[data-server="1"]',arenas[1].id)
  assert.ok(await page.isDisabled('#bindGames'))
  await page.focus('[data-round="2"]')
  await page.keyboard.press('Enter')
  assert.equal(await page.inputValue('#liveMap'),'Mirage')
  assert.equal(await page.inputValue('[data-ct="4"]'),'auto')
  await page.selectOption('[data-ct="5"]','1')
  await page.evaluate(()=>Promise.all([...document.querySelectorAll('.live-team img')].map(img=>img.decode())))
  assert.equal(await page.locator('.live-team img').count(),6)
  for(const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:860})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    if(process.env.EBCS_DRAFT_SHOTS) await page.screenshot({path:'.qa/rodada-'+width+'.png',fullPage:true})
  }
  await page.focus('#bindGames')
  await page.keyboard.press('Enter')
  await page.waitForSelector('#bindGames:disabled')
  await page.getByText('Rodada vinculada',{exact:true}).waitFor()
  assert.equal(posts.length,1)
  assert.equal(posts[0].round,2)
  assert.deepEqual(posts[0].games.map(g=>g.serverId),arenas.map(a=>a.id))
  const matches=draft.read('qa').games.filter(g=>g.round===2)
  // Os três servidores têm sinal, mas só o último já passou pelo início válido.
  const stages=['World triggered "Warmup_Start"',announcement,start]
  for(const [i,body] of stages.entries()) {
    const r=await fetch(arenas[i].url,{method:'POST',body})
    assert.equal(r.status,200)
  }
  await page.click('#refresh')
  const hints=page.locator('.live-game .live-tools p')
  await hints.nth(2).filter({hasText:'Capitães não identificados'}).waitFor()
  assert.match(await hints.nth(0).innerText(),/Último sinal.*Aguardando anúncio LIVE ou BOA SORTE/)
  assert.match(await hints.nth(1).innerText(),/Último sinal.*Aguardando Match_Start/)
  assert.doesNotMatch(await page.innerText('#view'),/Aguardando capitães/)
  for(const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:860})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  await page.focus('[data-side="4"]')
  await page.keyboard.press('Enter')
  assert.match(await page.innerText('#controlDialog'),/Match_Start/)
  await page.keyboard.press('Escape')
  await page.waitForSelector('#controlDialog',{state:'hidden'})
  await Promise.all(arenas.map(async ({url},i)=>{
    const {a,b}=matches[i]
    const live=JSON.stringify({name:'round_stats',score_ct:0,score_t:0,
      fields:'accountid,team',players:{player_1:(100+a)+',3',player_2:(100+b)+',2'}})
    const r=await fetch(url,{method:'POST',
      body:[start,live,'World triggered "Round_Start"',win].join('\n')})
    assert.equal(r.status,200)
  }))
  const feed=await (await fetch(base+'/api/original/draft/live')).json()
  assert.deepEqual(feed.matches.map(m=>m.score),[[1,0],[0,1],[1,0]])
  await page.click('#refresh')
  await hints.nth(0).filter({hasText:'CT identificado'}).waitFor()
  assert.match(await hints.nth(1).innerText(),/CT manual/)
  await page.click('[data-side="4"]')
  await page.selectOption('#initialCT','1')
  await page.click('#controlSave')
  await page.waitForSelector('#controlDialog',{state:'hidden'})
  assert.deepEqual((await (await fetch(base+'/api/original/draft/live')).json()).matches[0].score,[0,1])
  await page.click('[data-view=games]')
  await page.click('[data-game="4"]')
  assert.ok(await page.isDisabled('#invert'))
  assert.equal(await page.inputValue('input[name=arena]'),'Arena 1')
  assert.deepEqual(errors,[])
})

test('O painel acompanha as três arenas fora de ordem sem capitães, seleção de rodada ou vínculo manual',async t=>{
  const {page,base,original,draft,errors,posts,listenReceiver}=await setup(t)
  const endpoint=await listenReceiver()
  const read=()=>draft.read('qa')
  const account=(id,i)=>100*id+i
  for(const team of read().teams) {
    const players=team.players.map((p,i)=>({...p,steamUrl:i ? String(account(team.id,i)) : ''}))
    draft.read('qa',{...team,players,action:'team',version:read().version})
  }
  function configure(data) {
    const state=read()
    return change(original,'qa',state,{...data,version:state.version},endpoint)
  }
  const games=read().games.filter(g=>g.round===2).reverse()
  const urls=games.map((g,i)=>{
    const name='Arena '+(i+1)
    configure({action:'server',name,ip:'127.0.0.1',port:27015+i,active:true})
    const {id}=read().arenas.find(a=>a.name===name)
    return configure({action:'rotate',id}).url
  })
  await page.goto(base+'/EBCS/draft-admin.html')
  await page.fill('#secret','0572')
  await page.keyboard.press('Enter')
  await page.click('[data-view=live]')
  await page.focus('#manualSummary')
  const rows=page.locator('#arenaMonitor .arena-row')
  assert.equal(await rows.count(),3)
  assert.ok(await page.isHidden('#bindGames'))
  const send=async(i,body)=>assert.equal((await fetch(urls[i],{method:'POST',body})).status,200)
  const snapshot=({a,b},i,count)=>{
    const players={}
    for(let n=1;n<=count;n++) for(const [id,team] of [[a,2],[b,3]])
      players['player_'+account(id,n)]={team,accountid:account(id,n)}
    return JSON.stringify({name:'round_stats',score_ct:i+1,score_t:0,players})
  }
  await send(0,start+'\n'+snapshot(games[0],0,2))
  const refresh=Promise.withResolvers()
  await page.route('**/draft/admin',async route=>{
    await refresh.promise
    await route.continue()
  },{times:1})
  await page.click('#refresh')
  assert.equal(await page.innerText('#message'),'Atualizando…')
  refresh.resolve()
  await rows.first().filter({hasText:'Mirage'}).waitFor()
  assert.equal(await rows.locator('.arena-match').count(),0)
  await page.focus('#manualSummary')
  await Promise.all(games.map((g,i)=>send(i,(i ? start+'\n' : '')+snapshot(g,i,3))))
  // Aguarda o ciclo de cinco segundos do painel, inclusive a leitura da nova agenda.
  await rows.nth(2).locator('.arena-match').waitFor({timeout:11000})
  for(const [i,g] of games.entries()) {
    const row=await rows.nth(i).innerText()
    assert.ok(row.includes('Arena '+(i+1)))
    assert.ok(row.includes('2ª rodada · Jogo '+g.id+' · Mirage'))
    assert.ok(row.includes('0 × '+(i+1)))
    assert.ok(row.includes('CT inicial '+read().teams.find(t=>t.id===g.b).name))
    assert.doesNotMatch(row,/capitães|CT manual/i)
  }
  assert.ok(await page.isHidden('#liveMap'))
  assert.equal(await page.evaluate(()=>document.activeElement.id),'manualSummary')
  for(const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:860})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
    if(process.env.EBCS_DRAFT_SHOTS) await page.screenshot({path:'.qa/auto-arenas-'+width+'.png',fullPage:true})
  }
  // Outro elenco no mesmo servidor deve remover somente o placar suspeito.
  await send(0,snapshot(games[1],0,3))
  await page.click('#refresh')
  await rows.first().filter({hasText:/conflitantes/i}).waitFor()
  assert.equal(await rows.first().locator('.arena-match').count(),0)
  assert.equal(await rows.locator('.arena-match').count(),2)
  await send(0,'World triggered "Match_End"')
  await page.click('#refresh')
  await page.getByText('Jogo '+games[0].id+' · Súmula pendente.',{exact:false}).waitFor()
  assert.deepEqual(posts,[])
  assert.deepEqual(errors,[])
})
