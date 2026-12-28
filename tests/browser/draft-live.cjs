'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {chromium}=require('../../tools/lan/node_modules/playwright-core')
const {service,publicServer}=require('../../live/server.cjs')
const {draftLive}=require('../../live/draft-live.cjs')
const {Draft}=require('../../live/draft.cjs')
const {uploadLive,livePublisher}=require('../../live/draft-publish.cjs')
const {fields,game,start,matchStart,win,over,frag}=require('../helpers/cs2.cjs')

async function setup(t) {
  const {server,original,receiver}=service({db:':memory:',admins:{qa:crypto.randomUUID()},draftOwner:'qa'})
  const lan=publicServer(original,'qa')
  const listen=async s=>{
    s.listen(0,'127.0.0.1')
    await once(s,'listening')
    t.after(()=>s.close())
    return 'http://127.0.0.1:'+s.address().port
  }
  const admin=await listen(server), mobile=await listen(lan), base=await listen(receiver)
  function bind(options={},owner='qa',ip='127.0.0.1'){
    const serverId=original.action(owner,{...fields,ip}).id
    const id=original.action(owner,{...game,serverId,championship:'Draft EBCS',reference:'Jogo 1',
      teams:[{name:'Time 2'},{name:'Time 1'}],...options}).id
    const {token}=original.action(owner,{action:'rotate',id:serverId})
    const send=async(body,status=200)=>{
      const response=await fetch(base+'/api/original/cs2/ingest/'+token,{method:'POST',body})
      assert.equal(response.status,status)
    }
    return {send,id}
  }
  return {original,admin,mobile,base,bind}
}
const batch=[start,'World triggered "Round_Start"',frag,win].join('\n')
test('Recepção restrita e feed parcial filtrado por organização, partida, mapa, modo, lado, atraso e validade',async t=>{
  const {original,admin,mobile,base,bind}=await setup(t)
  const path='/api/original/draft/live'
  const read=async host=>(await fetch(host+path)).json()
  assert.equal((await fetch(base+'/api/original/admin')).status,404)
  assert.equal((await fetch(base+'/api/original/draft/session',{method:'POST'})).status,404)
  await bind({},'other').send(batch,403)
  await bind({reference:'Jogo 2'},'qa','127.0.0.2').send(batch,403)
  await bind({mode:'sandbox'}).send(batch,403)
  await bind({championship:'Outro torneio'}).send(batch)
  await bind({reference:'Jogo 3'}).send(batch)
  await bind({delay:15}).send(batch)
  assert.deepEqual(await read(mobile),{version:0,matches:[]})
  assert.deepEqual(await read(admin),{version:0,matches:[]})
  const signal=draftLive(original,'qa',Date.now()+16000)
  const {updatedAt,expiresAt}=signal.matches[0]
  assert.deepEqual(signal,{version:0,matches:[{gameId:1,score:[0,1],map:'Mirage',round:1,status:'live',updatedAt,expiresAt,
    ct:1,players:[
      {nick:'Teste',team:1,kills:1,deaths:null,assists:null,adr:null,connected:true},
      {nick:'Teste',team:0,kills:null,deaths:1,assists:null,adr:null,connected:true}
    ]}]})
  assert.equal(draftLive(original,'qa',expiresAt).matches.length,0)
  const draft=new Draft(original)
  draft.read('qa',{action:'maps',version:0,maps:['Nuke','','','','']})
  assert.equal(draftLive(original,'qa',updatedAt).matches.length,0)
  let writes=0,stored
  const api=async(args,body)=>{
    assert.ok(args.some(arg=>arg.includes('/draft-live.json')))
    if(!body)return stored
    writes++
    assert.equal(body.branch,'draft-dados')
    stored={content:body.content,sha:'first'}
  }
  await uploadLive(signal,api)
  await uploadLive(signal,api)
  assert.equal(writes,1)
  const sync=livePublisher(original,'qa',{status:()=>({published:1})},snap=>uploadLive(snap,api))
  t.after(sync.stop)
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(writes,2)
  await assert.rejects(uploadLive(signal,api),/desatualizada/)
})

test('Ao vivo abre primeiro, recebe o log real do receptor local e não concede pontos por parciais',async t=>{
  const {mobile,bind}=await setup(t)
  const {send}=bind()
  const browser=await chromium.launch({channel:'chrome'})
  t.after(()=>browser.close())
  const p=await browser.newPage({hasTouch:true,isMobile:true})
  p.setDefaultTimeout(5500)
  await send(['World triggered "Warmup_Start"',matchStart,frag,win,
    '"Console<0>" say ">>> --ROUND FACA-- <<<"',matchStart,frag,win,
    'World triggered "Knife_Round_End"',matchStart,frag,win].join('\n'))
  await p.setViewportSize({width:390,height:844})
  await p.goto(mobile+'/EBCS/draft.html')
  await p.waitForSelector('#liveView .live-standby[data-state=waiting]')
  await p.waitForSelector('#retry:enabled',{state:'attached'})
  assert.equal(await p.locator('.live-match').count(),0)
  const channel='https://www.twitch.tv/elitebrasiliense'
  assert.equal(await p.getAttribute('#streamCover','href'),channel)
  assert.equal(await p.getAttribute('#streamCover','target'),'_blank')
  assert.equal(await p.isVisible('#streamLink'),false)
  assert.equal(await p.locator('#broadcast iframe').count(),0)
  if(process.env.EBCS_DRAFT_SHOTS) await p.screenshot({path:'.qa/trigger-waiting.png'})
  assert.equal(await p.locator('nav button').first().getAttribute('aria-pressed'),'true')
  const animation=()=>p.locator('.live-dot').evaluate(el=>getComputedStyle(el).animationName)
  assert.equal(await animation(),'live-pulse')
  await p.emulateMedia({reducedMotion:'reduce'})
  assert.equal(await animation(),'none')
  const sync=()=>p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  await send(batch)
  await sync()
  await p.waitForSelector('.live-match')
  for(const width of [320,390,768,1440]) {
    await p.setViewportSize({width,height:844})
    await p.waitForSelector('#streamLink',{state:width<400?'hidden':'visible'})
    assert.equal(await p.isVisible('#streamCover'),true)
    assert.equal(await p.textContent('.live-match .score-pair'),'0×1')
    if(process.env.EBCS_DRAFT_SHOTS && width===390) await p.screenshot({path:'.qa/trigger-live.png'})
    assert.equal(await p.locator('#liveView .live-match').count(),1)
    assert.equal(await p.evaluate(()=>Math.max(...['html','nav','#liveView'].map(s=>{
      const el=document.querySelector(s)
      return el.scrollWidth-el.clientWidth
    }))),0)
  }
  // O player só deve carregar por iniciativa do espectador e sobreviver às parciais.
  let loads=0
  await p.route('https://player.twitch.tv/**',route=>{
    loads++
    return route.fulfill({contentType:'text/html',body:'<title>Twitch</title>'})
  })
  assert.equal(await p.getAttribute('#streamLink','href'),channel)
  await p.focus('#streamCover')
  await p.keyboard.press('Enter')
  const player=await p.waitForSelector('#broadcast iframe')
  const src=new URL(await player.getAttribute('src'))
  assert.equal(src.origin,'https://player.twitch.tv')
  assert.equal(src.searchParams.get('channel'),'elitebrasiliense')
  assert.equal(src.searchParams.get('parent'),new URL(mobile).hostname)
  assert.equal(await p.isVisible('#streamCover'),false)
  await p.focus('#duel-1')
  await p.keyboard.press('Enter')
  await p.waitForSelector('#detail .live-team')
  const values=()=>p.locator('.live-team tbody td').allTextContents()
  assert.deepEqual(await values(),['—','1','—','—','1','—','—','—'])
  assert.deepEqual(await p.locator('.live-team [data-side]').allTextContents(),['TR','CT'])
  await send(JSON.stringify({name:'round_stats',score_ct:1,score_t:0,players:{
    player_1:{name:'Alfa <img>',team:3,kills:2,deaths:0,assists:1,adr:115.5},
    player_2:{name:'Beta',team:2,kills:0,deaths:2,assists:0,dmg:42}
  }}))
  await sync()
  await p.waitForFunction(()=>document.querySelector('.live-stats')?.textContent.includes('115,5'))
  assert.ok(await player.evaluate(el=>el.isConnected))
  assert.equal(loads,1)
  assert.equal(await p.textContent('#detail .score-pair'),'0×1')
  assert.deepEqual(await values(),['0','2','0','42','2','0','1','115,5'])
  assert.equal(await p.locator('.live-team img').count(),0)
  assert.equal(await p.locator('.live-team tbody th').last().textContent(),'Alfa <img>')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#detail',{state:'hidden'})
  assert.equal(await p.evaluate(()=>document.activeElement.id),'duel-1')
  await p.click('[data-view=standings]')
  assert.equal(await p.isVisible('#broadcast'),false)
  assert.equal(await p.locator('#broadcast iframe').count(),0)
  assert.deepEqual(await p.locator('td.points').allTextContents(),Array(6).fill('0'))
  await p.click('[data-view=games]')
  assert.equal(await p.locator('#gamesView .scheduled').count(),2)
  await p.click('.match-line[data-game="1"]')
  assert.equal(await p.textContent('#detail .live-match .score-pair'),'0×1')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#detail',{state:'hidden'})
  await p.click('[data-view=live]')
  await send(over)
  await sync()
  await p.waitForSelector('#liveView .live-match',{state:'detached'})
  await p.click('#viewGames')
  assert.equal(await p.locator('#gamesView .scheduled').count(),3)
})
