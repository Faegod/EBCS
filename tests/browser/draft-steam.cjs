'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {chromium}=require('../../tools/lan/node_modules/playwright-core')
const {service}=require('../../live/server.cjs')
const {pinRecord}=require('../../live/draft-access.cjs')
const {hash}=require('../../live/input.cjs')
const {fields,start}=require('../helpers/cs2.cjs')

test('Draft em memória, cadastro por teclado, importação, avatar e perfil com nick diferente no CS2',async t=>{
  const id='76561197960265851'
  const avatar='https://avatars.steamstatic.com/'+'e'.repeat(40)+'_full.jpg'
  const steamRequest=async()=>new Response('<profile><steamID64>'+id+'</steamID64><avatarFull>'+avatar+'</avatarFull></profile>')
  const {server,original}=service({db:':memory:',admins:{qa:crypto.randomUUID()},draftOwner:'qa',
    draftPin:pinRecord('2814'),steamRequest})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const site='http://127.0.0.1:'+server.address().port+'/EBCS/'
  const browser=await chromium.launch({channel:'chrome'})
  t.after(()=>browser.close())
  const page=await browser.newPage()
  page.setDefaultTimeout(6500)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(/Content Security Policy/i.test(m.text())) errors.push(m.text())})
  await page.route(avatar,r=>r.fulfill({path:require.resolve('../../assets/steam-default.png')}))
  await page.goto(site+'draft-admin.html')
  await page.fill('#secret','2814')
  await page.keyboard.press('Enter')
  await page.click('[data-view=teams]')
  await page.press('[data-team="1"]','Enter')
  await page.locator('[name=steamUrl]').nth(1).fill('https://steamcommunity.com/id/teste')
  await page.press('#save','Enter')
  await page.waitForSelector('#editor',{state:'hidden'})
  let digest
  const games=[1,2,3].map(i=>{
    const serverId=original.action('qa',{...fields,name:'Arena '+i,port:27015+i}).id
    const s=original.owned('servers','qa',serverId)
    original.save({...s,draftArena:true})
    const {token}=original.action('qa',{action:'rotate',id:serverId})
    if(i===1) digest=hash(token)
    return {id:i,ct:0,map:'Mirage',serverId}
  })
  original.draft.read('qa',{version:1,action:'bindRound',round:1,games})
  const snapshot={name:'round_stats',score_ct:13,score_t:7,players:{player_1:{name:'outro nick',
    accountid:123,team:3,kills:16,deaths:11,assists:4,damage:1500,hs:8,kast:80,firstk:3,od:2,
    clutches:1,k2:3,k3:1,k4:0,k5:0}}}
  original.receive(digest,[start,JSON.stringify(snapshot),'World triggered "Match_End"'].join('\n'),'',
    original.authenticate(digest).matchId)
  await page.click('#refresh')
  await page.waitForSelector('#refresh:enabled')
  await page.click('[data-view=games]')
  await page.click('[data-game="1"]')
  await page.click('#stats summary')
  assert.equal(await page.inputValue('.stat-row[data-id=t1p2] [name=kills]'),'16')
  await page.click('#clearStats')
  await page.check('#importStats')
  assert.equal(await page.inputValue('.stat-row[data-id=t1p2] [name=kills]'),'16')
  await page.keyboard.press('Escape')
  await page.goto(site+'draft.html')
  await page.click('[data-view=players]')
  const top=page.locator('.ranking tbody tr').first()
  assert.equal(await top.locator('[data-player]').getAttribute('data-player'),'t1p2')
  await top.locator('img').evaluate(img=>img.decode())
  assert.equal(await top.locator('img').getAttribute('src'),avatar)
  assert.equal(await top.locator('[data-stat]').count(),17)
  assert.equal(await top.locator('[data-stat=rating]').textContent(),'1,30*')
  for(const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:830})
    await page.evaluate(async()=>{
      await document.fonts.ready
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    })
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
    await top.locator('[data-player]').press('Enter')
    await page.waitForSelector('#detail[open]')
    assert.match(await page.innerText('#detailTitle'),/Dudinho/)
    assert.equal(await page.getAttribute('#detail .steam-link','href'),'https://steamcommunity.com/profiles/'+id)
    assert.match(await page.innerText('#detailBody'),/80,0%/)
    assert.equal(await page.evaluate(()=>document.getElementById('detail').scrollWidth<=document.getElementById('detail').clientWidth),true)
    await page.keyboard.press('Escape')
    await page.waitForSelector('.ranking [data-player=t1p2]:focus')
  }
  assert.deepEqual(errors,[])
})
