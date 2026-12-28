'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {chromium}=require('../../tools/lan/node_modules/playwright-core')
const {service,publicServer}=require('../../live/server.cjs')
const {pinRecord}=require('../../live/draft-access.cjs')

test('Criador local, rascunho, busca, formatos, mapas e avanço do quadrangular',async t=>{
  const pin='1268'
  const {server,original}=service({db:':memory:',admins:{qa:crypto.randomUUID()},draftOwner:'qa',
    draftPin:pinRecord(pin),steamRequest:async()=>new Response('',{status:404})})
  const lan=publicServer(original,'qa')
  for(const s of [server,lan]){
    s.listen(0,'127.0.0.1')
    await once(s,'listening')
    t.after(()=>s.close())
  }
  const url=s=>'http://127.0.0.1:'+s.address().port+'/EBCS/'
  const browser=await chromium.launch({channel:'chrome'})
  t.after(()=>browser.close())
  const page=await browser.newPage({reducedMotion:'reduce'})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const login=async()=>{
    await page.goto(url(server)+'draft-admin.html')
    await page.fill('#secret',pin)
    await page.keyboard.press('Enter')
    await page.waitForSelector('#newCompetition:enabled')
    await page.press('#newCompetition','Enter')
    await page.waitForSelector('#builder')
  }
  const layout=async(name,width)=>{
    await page.setViewportSize({width,height:844})
    await page.evaluate(()=>document.fonts.ready)
    const extra=await page.evaluate(()=>Math.max(document.documentElement.scrollWidth-innerWidth,
      ...Array.from(document.querySelectorAll('dialog[open],#builder,.builder-settings'),el=>el.scrollWidth-el.clientWidth)))
    assert.ok(extra<=1,name+' em '+width+' excedeu a largura por '+extra+'px')
    if(process.env.EBCS_DRAFT_SHOTS) await page.screenshot({path:'.qa/'+name+'-'+width+'.png'})
  }
  await login()
  await page.fill('#competitionTitle','Mix <teste> da Glacon')
  await page.selectOption('#competitionKind','mix')
  await page.fill('#competitionDate','2027-01-03')
  await page.fill('#teamName','Equipe de teste A')
  await page.press('[name=logo][value="times/5.jpg"]','Space')
  await page.fill('[data-find-player]','nãopodeexistir1234')
  assert.match(await page.innerText('[data-options]'),/Nenhum/)
  await page.fill('[data-find-player]','')
  await page.locator('[data-add]').first().press('Enter')
  const nick=await page.inputValue('[data-slot="0"] [name=nick]')
  assert.ok(nick)
  await page.keyboard.press('Escape')
  await login()
  assert.equal(await page.inputValue('[data-slot="0"] [name=nick]'),nick)
  for(const width of [320,390,768,1440]){
    for(const size of [4,6,4]){
      await page.selectOption('#competitionSize',String(size))
      assert.equal(await page.locator('[data-pick-team]').count(),size)
      assert.equal(await page.locator('#builderMaps select').count(),size-1)
    }
    await layout('builder',width)
  }
  await page.press('#builderDraw','Enter')
  assert.equal(await page.locator('#builderMaps select').evaluateAll(items=>new Set(items.map(e=>e.value)).size),3)
  await page.check('#archiveConsent')
  await page.press('#save','Enter')
  assert.match(await page.innerText('#editError'),/cinco jogadores/)
  for(let i=0;i<4;i++){
    await page.press('[data-pick-team="'+i+'"]','Enter')
    for(let j=0;j<5;j++){
      const slot=page.locator('[data-slot="'+j+'"]')
      await slot.locator('[name=nick]').fill('QA '+i+j)
      await slot.locator('[name=steamUrl]').fill(String(76561197960265880n+BigInt(5*i+j)))
    }
  }
  await page.check('#archiveConsent')
  const saved=page.waitForResponse(r=>r.url().endsWith('/draft/admin') && r.request().method()==='POST')
  await page.press('#save','Enter')
  const res=await saved
  assert.equal(res.status(),200,(await res.json()).error)
  await page.waitForSelector('#editor',{state:'hidden'})
  assert.equal(await page.innerText('#edition'),'Mix <teste> da Glacon')
  assert.equal(await page.locator('[data-round]').count(),3)
  assert.equal(await page.locator('[data-game]').count(),2)
  await page.press('#roundMaps','Enter')
  await page.press('#drawMaps','Enter')
  await page.selectOption('#map3','Cache')
  await page.click('#save')
  await page.waitForSelector('#editor',{state:'hidden'})
  await page.click('[data-view=live]')
  assert.match(await page.innerText('#view'),/cinco titulares/)
  await page.click('#manualSummary')
  assert.equal(await page.locator('.live-game').count(),2)
  const draft=original.draft
  let state=draft.read('qa')
  assert.ok(state.games.filter(g=>g.round===3).every(g=>g.map==='Cache'))
  for(const g of state.games) state=draft.read('qa',{...g,action:'game',version:state.version,score:g.a<g.b?[13,8]:[8,13]})
  assert.deepEqual(state.playoffs.seeds,[1,2,3,4])
  await page.goto(url(lan)+'draft.html')
  await page.waitForSelector('#liveView')
  assert.equal(await page.textContent('#event-title'),'Mix <teste> da Glacon')
  assert.match(await page.innerText('.hero-facts'),/20 jogadores/)
  await page.click('[data-view=standings]')
  assert.equal(await page.locator('.below').count(),0)
  assert.equal(await page.locator('.form-game').count(),12)
  assert.equal(await page.getAttribute('[data-team="1"] img','src'),'times/5.jpg')
  assert.match(await page.innerText('#cut'),/Todos avançam/)
  for(const width of [320,390,768,1440]) await layout('public-builder',width)
  await page.click('[data-view=playoffs]')
  assert.deepEqual(await page.locator('.series-team[data-team]').evaluateAll(el=>el.map(b=>b.dataset.team)),['1','4','2','3'])
  await page.click('[data-view=mvp]')
  assert.match(await page.innerText('#mvpTitle'),/Mix <teste>/)
  assert.deepEqual(errors,[])
})
