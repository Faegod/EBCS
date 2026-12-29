'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {once}=require('node:events')
const {chromium}=require('../../tools/lan/node_modules/playwright-core')
const {service,publicServer}=require('../../live/server.cjs')
const {pinRecord}=require('../../live/draft-access.cjs')
const {archive}=require('../../live/draft-archive.cjs')

test('Acervo e jogadores • teclado, busca, ordenação, permissões e download',async t=>{
  const pin='8316'
  const {server,original}=service({db:':memory:',admins:{qa:crypto.randomUUID()},draftOwner:'qa',draftPin:pinRecord(pin)})
  const {draft}=original
  const {teams,games}=draft.read('qa')
  const results=[
    {id:'t1p1',kills:10,clutches:1,firstKills:4,rating:1.1},
    {id:'t1p2',kills:12,clutches:2,firstKills:0,rating:1.2}
  ]
  Object.assign(games[0],{score:[13,8],map:'Mirage',stats:results})
  const log='L 12/27/2026 - 15:00:00: Match_Start'
  original.run('INSERT INTO draft_files VALUES (?,?,?)','qa','fixture',log)
  draft.record('qa',1,1,null,'Teste','',{teams,games,files:{1:'fixture'}})
  archive(original,'qa')
  teams[0].name='Time do <teste> '+ 'X'.repeat(20)
  games[0].map='Nuke'
  draft.record('qa',2,2,null,'Teste','',{title:'Mix de teste',date:'2026-12-28',kind:'mix',teams,games})
  const listen=async s=>{
    s.listen(0,'127.0.0.1')
    await once(s,'listening')
    t.after(()=>s.close())
    return 'http://127.0.0.1:'+s.address().port+'/EBCS/'
  }
  const home=await listen(server)
  const lan=await listen(publicServer(original,'qa'))
  const browser=await chromium.launch({channel:'chrome'})
  t.after(()=>browser.close())
  const p=await browser.newPage({reducedMotion:'reduce'})
  p.setDefaultTimeout(5000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const widths=[320,390,768,1440]
  const resize=width=>p.setViewportSize({width,height:844})
  const layout=async name=>{
    const width=p.viewportSize().width
    const extra=await p.evaluate(async()=>{
      await document.fonts.ready
      return Math.max(document.documentElement.scrollWidth-innerWidth,
        ...Array.from(document.querySelectorAll('nav,table,.ac-tools,.ac-box,.ac-match summary,.rk-filters'),el=>el.scrollWidth-el.clientWidth))
    })
    assert.ok(extra<=1,name+' em '+width+'px excedeu a tela em '+extra+'px')
    if(process.env.EBCS_ACERVO_SHOTS) await p.screenshot({path:'.qa/archive-'+name+'-'+width+'.png'})
  }
  const tab=name=>p.locator('[data-view='+name+']').press('Enter')
  const first=p.locator('.ac-list summary').first()
  let allow
  const pending=new Promise(resolve=>{allow=resolve})
  await p.route('**/api/original/draft/archive',async route=>{
    await pending
    await route.fulfill({status:500,body:''})
  },{times:1})
  await p.goto(lan+'draft.html#acervo')
  await p.waitForSelector('.ac-count')
  assert.match(await p.innerText('.ac-count'),/Consultando/)
  allow()
  await p.waitForSelector('.ac-warning button')
  assert.equal(await p.locator('.ac-event').count(),2)
  await p.locator('.ac-warning button').press('Enter')
  await p.locator('.ac-event').nth(3).waitFor()
  // Do mais novo ao mais antigo, com as tabelas sem data no fim.
  const boxes=await p.locator('.ac-event').evaluateAll(all=>all.map(box=>box.querySelector('.ac-title')
    ? [...box.querySelectorAll('.ac-title > span')].map(part=>part.textContent).join(' ') : box.querySelector('.ac-name').textContent))
  assert.deepEqual(boxes,['Mix de teste','BootCamp Natalino','Mix na Glacon','Stats de mix antigos'])
  for(const width of widths) {
    await resize(width)
    await layout('eventos')
    // O título da abertura, com as luzes, cabe na caixa sem quebrar.
    assert.equal(await p.locator('.ac-campeonato .ac-title .lights').count(),2)
    assert.ok(await p.evaluate(()=>{
      const box=document.querySelector('.ac-campeonato'), limit=box.getBoundingClientRect().right
      return [...box.querySelectorAll('.ac-title > span')].every(part=>part.getClientRects().length===1 && part.getBoundingClientRect().right<limit)
    }),'O título não coube em '+width+'px')
  }
  // As cenas ficam paradas com movimento reduzido e rodam à vista nos demais casos.
  const playing=()=>p.locator('.ac-mix video').last().evaluate(async video=>{
    video.scrollIntoView({block:'center'})
    for(let i=0;i<30 && !video.currentTime;i++) await new Promise(done=>setTimeout(done,100))
    return !video.paused && video.currentTime>0
  })
  assert.equal(await playing(),false)
  await p.emulateMedia({reducedMotion:'no-preference'})
  await p.reload()
  await p.locator('.ac-event').nth(3).waitFor()
  assert.equal(await playing(),true)
  await p.emulateMedia({reducedMotion:'reduce'})
  await p.reload()
  await p.locator('.ac-event').nth(3).waitFor()
  // Campeonato em rodadas, com endereço, foco e botão Voltar.
  await p.locator('.ac-campeonato').press('Enter')
  assert.match(p.url(),/#acervo\/2026-12-27-bootcamp-natalino$/)
  assert.equal(await p.locator('.acervo h2:focus').innerText(),'BootCamp Natalino')
  assert.deepEqual(await p.locator('.ac-stage .ac-name').allInnerTexts(),['1ª rodada'])
  for(const width of widths) {
    await resize(width)
    await layout('rodadas')
  }
  for(const width of widths) {
    await resize(width)
    await p.locator('.ac-rodada-1').scrollIntoViewIfNeeded()
    await p.evaluate(()=>scrollBy(0,200))
    await p.locator('.ac-rodada-1').press('Enter')
    assert.match(await first.innerText(),/Mirage/)
    const gap=await p.evaluate(()=>document.querySelector('.ac-return').getBoundingClientRect().top-document.querySelector('.navigation').getBoundingClientRect().bottom)
    assert.ok(gap>=0,'O menu cobriu o título em '+width+'px')
    if(width===widths.at(-1)) break
    await p.goBack()
    await p.waitForSelector('.ac-rodada-1:focus')
  }
  await p.goBack()
  await p.waitForSelector('.ac-rodada-1:focus')
  await p.goBack()
  await p.waitForSelector('.ac-campeonato:focus')
  // Mix sem rodadas mostra as partidas soltas. As tabelas ficam na própria caixa.
  await p.locator('.ac-mix').last().press('Enter')
  await first.waitFor()
  assert.equal(await p.locator('.ac-match').count(),9)
  await p.locator('.ac-return').press('Enter')
  await p.locator('.ac-event.ac-table').press('Enter')
  await first.waitFor()
  assert.equal(await p.locator('.ac-list details').count(),22)
  await first.press('Enter')
  await p.waitForSelector('.ac-sheet table')
  for(const width of widths) {
    await resize(width)
    await layout('tabelas')
  }
  await p.fill('#search','Núke GZK')
  assert.equal(await p.locator('.ac-list details').count(),1)
  await first.press('Enter')
  await p.waitForSelector('.ac-sheet table')
  assert.equal(await p.locator('.ac-sheet table').count(),2)
  assert.equal(await p.locator('[data-log]').count(),0)
  assert.equal(await p.locator('.ac-sheet .ac-kills').nth(1).innerText(),'12')
  for(const width of widths) {
    await resize(width)
    await p.locator('#content').evaluate(el=>el.scrollIntoView())
    await layout('partida')
  }
  await p.fill('#search','')
  await p.fill('#search','sem resultado aqui')
  assert.match(await p.innerText('.ac-count'),/Nenhum registro/)
  await tab('players')
  for (const width of widths) {
    await resize(width)
    for(const [sort,id] of [['firstKills','t1p1'],['clutches','t1p2'],['rating','t1p2']]){
      await p.selectOption('#playerSort',sort)
      assert.equal(await p.locator('.ranking [data-player]').first().getAttribute('data-player'),id)
      assert.ok(await p.isVisible('.ranking td[data-stat='+sort+']'))
      await layout('jogadores')
    }
  }
  await p.fill('#search','gzK')
  assert.equal(await p.locator('.ranking [data-player]').count(),1)
  assert.equal(await p.locator('.ranking tbody td').first().textContent(),'2º')
  await p.goto(home+'draft-admin.html')
  await p.fill('#secret',pin)
  await p.keyboard.press('Enter')
  await p.waitForSelector('#refresh:enabled')
  await tab('ranking')
  await p.selectOption('#playerSort','firstKills')
  assert.match(await p.locator('#playerResults tbody tr').first().innerText(),/GZK/)
  await p.fill('#playerQuery','dudi')
  assert.equal(await p.locator('#playerResults tbody tr').count(),1)
  await tab('archive')
  await p.locator('button.ac-campeonato').press('Enter')
  await p.locator('button.ac-rodada-1').press('Enter')
  await first.waitFor()
  await p.locator('.ac-return').press('Enter')
  await p.waitForSelector('.ac-rodada-1:focus')
  await p.fill('#archiveSearch','27/12/2026 mirage')
  await first.press('Enter')
  for(const width of widths){
    await resize(width)
    await p.locator('#view').evaluate(el=>el.scrollIntoView())
    await layout('admin')
  }
  const downloaded=p.waitForEvent('download')
  await p.locator('[data-log]').press('Enter')
  const file=await downloaded
  assert.equal(readFileSync(await file.path(),'utf8'),log)
  assert.equal((await p.request.get(home+'../api/original/draft/archive/1/1/log')).status(),403)
  await p.goto(home+'jogador.html#acervo')
  await p.locator('.ac-event.ac-table').press('Enter')
  await first.waitFor()
  await p.goBack()
  await p.waitForSelector('.ac-event.ac-table:focus')
  await p.goForward()
  await first.waitFor()
  await first.press('Enter')
  for(const width of widths){
    await resize(width)
    await layout('central')
  }
  await p.locator('#rail a[href="#jogadores"]').press('Enter')
  await p.selectOption('#rk-sort','first_kills')
  await p.fill('#rk-search','Fae')
  assert.match(await p.innerText('#rk-results tbody'),/249/)
  await p.selectOption('#rk-sort','clutches')
  assert.match(await p.innerText('#rk-results tbody'),/26/)
  for (const width of widths){
    await resize(width)
    await p.locator('#rk-search').focus()
    await layout('ranking')
  }
  await p.goto(home+'draft.html')
  await p.waitForSelector('#liveView')
  const editions=await (await p.request.get(home+'../api/original/draft/archive')).json()
  const [current,...past]=editions.editions
  await p.route('**/api/original/draft/archive',r=>r.fulfill({status:404,body:''}))
  await p.route('**/api/original/draft',r=>r.fulfill({json:{...current,archive:{editions:past}}}))
  await p.reload()
  await p.waitForSelector('#liveView')
  await tab('archive')
  await p.locator('.ac-event').nth(3).waitFor()
  assert.deepEqual(errors,[])
})
