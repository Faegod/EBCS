'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {chromium}=require('../../tools/lan/node_modules/playwright-core')
const {service,publicServer}=require('../../live/server.cjs')
const {Draft}=require('../../live/draft.cjs')
test('MVP exclusivo do BootCamp Natalino, navegação por teclado, súmulas e formatos em quatro larguras',async t=>{
  const {server,original}=service({db:':memory:',draftOwner:'qa',admins:{qa:crypto.randomUUID()}})
  const lan=publicServer(original,'qa')
  const listen=async s=>{
    s.listen(0,'127.0.0.1')
    await once(s,'listening')
    t.after(()=>s.close())
    return 'http://127.0.0.1:'+s.address().port+'/EBCS/'
  }
  const home=await listen(server)
  const site=await listen(lan)+'draft.html'
  const browser=await chromium.launch({channel:'chrome'})
  t.after(()=>browser.close())
  const p=await browser.newPage({reducedMotion:'reduce'})
  // A tela Partida encontrada tem o próprio teste, em inicio.cjs.
  await p.route('**/partida.js*',r=>r.fulfill({contentType:'text/javascript',body:''}))
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(6000)
  await p.route('https://avatars.steamstatic.com/**',route=>route.abort())
  const enter=s=>p.locator(s).press('Enter')
  const layout=async()=>{
    const extra=await p.evaluate(()=>Math.max(document.documentElement.scrollWidth-innerWidth,
      ...Array.from(document.querySelectorAll('nav,dialog[open],.mvp-table,#mvp'),e=>e.scrollWidth-e.clientWidth)))
    assert.ok(extra<=1,p.viewportSize().width+'px, excesso de '+extra+'px')
  }
  const widths=[320,390,768,1440]
  const historical=[]
  p.on('request',req=>{if(/(central-dados|ranking-data)\.js/.test(req.url()) && req.frame().url().includes('draft.html')) historical.push(req.url())})
  const empty=async()=>{
    await p.waitForSelector('#mvp[data-leader=""] .mvp-empty')
    assert.match(await p.innerText('#mvpTitle'),/BootCamp Natalino/)
    assert.equal(await p.locator('#mvpWinner,.mvp-table,.mvp-roster,.mvp-source,#mvp [data-player], [data-glacon]').count(),0)
    assert.doesNotMatch(await p.innerText('#mvp'),/Perfis do BootCamp|Histórico da Glacon/i)
  }
  for(const width of widths){
    await p.setViewportSize({width,height:860})
    await p.goto(home)
    for(const [index,players] of [[1,'30'],[0,'20']]){
      await p.locator('.mix-options button').nth(index).press('Enter')
      assert.equal(await p.innerText('#mix-details [data-value=players]'),players)
      await layout()
    }
    // O topo da página inicial não leva mais ao MVP. A tela continua no endereço próprio.
    assert.equal(await p.locator('#links [href^="draft.html"]').count(),0)
    await p.goto(site+'#mvp')
    await p.waitForSelector('[data-view=mvp][aria-pressed=true]')
    await empty()
    assert.equal(await p.locator('#mvp').evaluate(el=>el.getAnimations({subtree:true}).length),0)
    await layout()
    await enter('[data-view=players]')
    await p.waitForSelector('.ranking [data-player]')
    await enter('[data-view=mvp]')
    await empty()
  }
  for(const hash of ['mvp/glacon','glacon/47','mvp/draft']){
    await p.goto(site+'#'+hash)
    await p.waitForURL(site+'#mvp')
    await empty()
  }
  const draft=new Draft(original)
  const state=draft.read('qa')
  const game=state.games[0]
  const [a,b]=state.teams.find(t=>t.id===game.a).players
  await p.fill('#search',a.nick)
  await enter('#search')
  await p.waitForSelector('#detail[open] #playerHistory')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#detail',{state:'hidden'})
  await p.fill('#search','')
  await empty()
  await p.emulateMedia({reducedMotion:'no-preference'})
  const updated=draft.read('qa',{action:'game',version:state.version,...game,score:[13,7],stats:[
    {id:a.id,kills:18,deaths:16,assists:2},{id:b.id,kills:16,deaths:5,assists:5}
  ]})
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  await p.waitForSelector('#mvpWinner .mvp-spark')
  await p.waitForSelector('.mvp-spark',{state:'detached'})
  assert.equal(await p.getAttribute('#mvp','data-leader'),String(b.id))
  await p.emulateMedia({reducedMotion:'reduce'})
  assert.equal(await p.innerText('#mvpWinner strong bdi'),b.nick)
  assert.equal(await p.getAttribute('.mvp-card .team-emblem','src'),'times/'+game.a+'.jpg')
  assert.equal(await p.locator('.mvp-table tbody tr').count(),2)
  for(const width of widths){
    await p.setViewportSize({width,height:860})
    await layout()
    await enter('#mvpWinner')
    await p.waitForSelector('#detail[open] #playerHistory')
    await p.keyboard.press('Escape')
    await p.waitForSelector('#mvpWinner:focus')
  }
  draft.read('qa',{action:'undo',version:updated.version})
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  await empty()
  assert.deepEqual(historical,[])
  assert.deepEqual(errors,[])
})
