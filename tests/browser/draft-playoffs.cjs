'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {chromium}=require('../../tools/lan/node_modules/playwright-core')
const {service,publicServer}=require('../../live/server.cjs')
const {Draft}=require('../../live/draft.cjs')
const {pinRecord}=require('../../live/draft-access.cjs')

test('Mata-mata do painel ao celular, formatos, decisão por 2 a 1 e súmulas',async t=>{
  const pin='0846'
  const {server,original}=service({db:':memory:',admins:{qa:crypto.randomUUID()},draftOwner:'qa',draftPin:pinRecord(pin)})
  const lan=publicServer(original,'qa')
  for(const s of [server,lan]){
    s.listen(0,'127.0.0.1')
    await once(s,'listening')
    t.after(()=>s.close())
  }
  const draft=new Draft(original)
  let state=draft.read('qa')
  for(const g of state.games)state=draft.read('qa',{...g,action:'game',version:state.version,score:g.a<g.b?[13,7]:[7,13]})
  const browser=await chromium.launch({channel:'chrome'})
  t.after(()=>browser.close())
  const admin=await browser.newPage()
  const spectator=await browser.newPage({hasTouch:true,isMobile:true})
  const errors=[]
  for(const p of [admin,spectator]){
    p.setDefaultTimeout(6000)
    p.on('pageerror',e=>errors.push(e.message))
    await p.setViewportSize({width:390,height:835})
  }
  const url=s=>'http://127.0.0.1:'+s.address().port+'/EBCS/'
  await admin.goto(url(server)+'draft-admin.html')
  await admin.fill('#secret',pin)
  await admin.click('#enter')
  await admin.click('[data-view=playoffs]')
  const save=async()=>{
    await admin.click('#save')
    await admin.waitForSelector('#editor',{state:'hidden'})
  }
  for(const [semis,final] of [[3,5],[1,3]]){
    await admin.click('#formats')
    await admin.selectOption('[name=semis]',String(semis))
    await admin.selectOption('[name=final]',String(final))
    await save()
    assert.equal(await admin.locator('[data-playoff]').count(),2*semis+final)
  }
  await spectator.goto(url(lan)+'draft.html')
  await spectator.click('#viewGames')
  await spectator.waitForSelector('#playoffsView')
  assert.deepEqual(await spectator.locator('.series-heading span').allTextContents(),['MD1','MD1','MD3'])
  for(const [id,a,b] of [[16,13,10],[21,13,6],[26,16,13],[27,7,13],[28,8,13]]){
    await admin.click('[data-playoff="'+id+'"]')
    await admin.fill('[name=map]','Mirage')
    await admin.fill('[name=scoreA]',String(a))
    await admin.fill('[name=scoreB]',String(b))
    if(id===28){
      await admin.click('#stats summary')
      await admin.fill('.stat-row[data-id="t2p1"] [name=kills]','21')
    }
    await save()
  }
  await spectator.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  await spectator.waitForSelector('#champion[data-team="2"]')
  for(const width of [320,390,768,1440]){
    for(const p of [admin,spectator]){
      await p.setViewportSize({width,height:844})
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
      if(process.env.EBCS_DRAFT_SHOTS)await p.screenshot({path:'.qa/ko-'+(p===admin?'admin':'public')+width+'.png',fullPage:true})
    }
    await spectator.locator('#playoffsView [data-game="28"]').press('Enter')
    await spectator.waitForSelector('.boxscore')
    assert.equal(await spectator.innerText('.boxscore tr:has([data-player="t2p1"]) [data-stat=kills]'),'21')
    await spectator.keyboard.press('Escape')
    await spectator.waitForSelector('#playoffsView [data-game="28"]:focus')
  }
  await spectator.click('[data-view=history]')
  assert.equal(await spectator.locator('.game-history [data-game]').count(),20)
  await spectator.click('[data-view=standings]')
  assert.equal(await spectator.locator('tbody .form-dot').count(),30)
  assert.deepEqual(errors,[])
})
