'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {once}=require('node:events')
const {chromium}=require('../../tools/lan/node_modules/playwright-core')
const {service,publicServer}=require('../../live/server.cjs')
require('../../replay-catalog.js')
require('../../replay-partidas.js')

const root=path.resolve(__dirname,'../..')
const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml',
  '.webp':'image/webp','.woff2':'font/woff2','.wasm':'application/wasm'}
// As páginas da LAN abrem o player publicado. O teste entrega a cópia local nesse endereço.
async function pages(context) {
  const seen=[]
  await context.route('https://faegod.github.io/EBCS/**',route=>{
    const name=decodeURIComponent(new URL(route.request().url()).pathname.slice('/EBCS/'.length))
    const file=path.join(root,name)
    seen.push(name)
    if(!fs.statSync(file,{throwIfNoEntry:false})?.isFile()) return route.fulfill({status:404,body:''})
    return route.fulfill({body:fs.readFileSync(file),contentType:types[path.extname(file)] || 'application/octet-stream',
      headers:{'Access-Control-Allow-Origin':'*'}})
  })
  return seen
}
async function player(page) {
  for(let i=0;i<300;i++) {
    const frame=page.frames().find(f=>f.url().includes('/replay/index.html'))
    if(await frame?.evaluate(()=>document.getElementById('espera')?.hidden && document.getElementById('carga').hidden).catch(()=>false)) return frame
    await page.waitForTimeout(100)
  }
  throw Error('O player não abriu')
}
const widths=[320,390,768,1440]

test('Replay do Acervo e da súmula • 3D, 2D, log, arquivo local, teclado e larguras',async t=>{
  const {original,server}=service({db:':memory:',draftOwner:'qa',admins:{qa:crypto.randomUUID()}})
  t.after(()=>server.close())
  const {teams,games}=original.draft.read('qa')
  const catalog=EBCSReplayCatalog
  for(const {replay,...game} of catalog.games) Object.assign(games.find(g=>g.id===game.id),game)
  for(const team of teams) Object.assign(team,catalog.teams.find(t=>t.id===team.id))
  original.draft.record('qa',1,1,null,'Acervo','',{teams,games})
  const lan=publicServer(original,'qa')
  lan.listen(0,'127.0.0.1')
  await once(lan,'listening')
  t.after(()=>lan.close())
  const url='http://127.0.0.1:'+lan.address().port+'/EBCS/draft.html'
  const browser=await chromium.launch({channel:'chrome',args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']})
  t.after(()=>browser.close())
  const context=await browser.newContext({reducedMotion:'reduce',viewport:{width:390,height:844}})
  const seen=await pages(context)
  const page=await context.newPage()
  page.setDefaultTimeout(8000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>m.type()==='error' && errors.push(m.text()))
  const enter=s=>page.locator(s).first().press('Enter')
  const closed=()=>page.waitForSelector('.rp',{state:'detached'})
  const layout=async(frame,name)=>{
    for(const width of widths) {
      await page.setViewportSize({width,height:844})
      await page.waitForTimeout(80)
      const over=await frame.evaluate(()=>Math.max(document.documentElement.scrollWidth-innerWidth,
        ...[...document.querySelectorAll('.top,.ctl,.teams,.cams')].filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect().right-innerWidth)))
      assert.ok(over<=1,name+' em '+width+' px com excesso de '+over)
    }
    await page.setViewportSize({width:390,height:844})
  }

  await page.goto(url+'#acervo')
  await page.waitForSelector('.ac-event')
  await page.fill('#search','2026')
  assert.equal(await page.locator('.ac-list [data-watch="3d"]').count(),EBCSPartidas.length)
  assert.equal(await page.locator('.ac-list [data-watch="2d"]').count(),EBCSPartidas.length+catalog.games.length)
  await page.fill('#search','')
  assert.ok(!seen.length)

  // Partida com demo: no celular o 2D não baixa o mapa 3D.
  await page.fill('#search','Glacon Mirage')
  await enter('.ac-list details:has([data-watch="3d"]) summary')
  await enter('.ac-list details[open] [data-watch="2d"]')
  let frame=await player(page)
  assert.ok(!seen.some(n=>n.endsWith('texturas.bin')))
  assert.equal(await frame.locator('#times button, .teams button').count(),10)
  await layout(frame,'2D')
  await frame.locator('#principal button').first().click()
  await page.waitForTimeout(200)
  frame=await player(page)
  assert.ok(seen.some(n=>n.endsWith('texturas.bin')))
  assert.ok(await frame.locator('#c3').isVisible())
  await layout(frame,'3D')
  const before=await frame.innerText('#tempo')
  await frame.locator('[data-j="5"]').click()
  assert.notEqual(await frame.innerText('#tempo'),before)
  // O botão Voltar fecha o replay e mantém o Acervo.
  await page.goBack()
  await closed()
  assert.match(page.url(),/#acervo$/)
  assert.ok(await page.locator('[data-watch="2d"]:focus').count())

  // Súmula com log: só 2D, com o placar conferido.
  await page.goto(url+'#jogo/11')
  assert.equal(await page.locator('#detail [data-watch="3d"]').count(),0)
  await enter('#detail [data-watch="2d"]')
  frame=await player(page)
  assert.equal(await frame.locator('.rounds button').count(),24)
  assert.ok(await frame.locator('#aviso2d').isVisible())
  assert.ok(await frame.locator('#principal button').first().isDisabled())
  await layout(frame,'log')
  await page.keyboard.press('Escape')
  await closed()
  assert.ok(await page.isVisible('#detail'))
  assert.match(page.url(),/#jogo\/11$/)

  // Arquivo que não é demo: aviso e volta.
  const chooser=page.waitForEvent('filechooser')
  await enter('#detail [data-watch="demo"]')
  await (await chooser).setFiles({name:'invalida.dem',mimeType:'application/octet-stream',buffer:Buffer.from('log do servidor '.repeat(4))})
  await page.waitForTimeout(1500)
  frame=page.frames().find(f=>f.url().includes('/replay/index.html'))
  assert.match(await frame.innerText('#etapa'),/demo \.dem/)
  await frame.locator('#sair').click()
  await closed()
  assert.deepEqual(errors.filter(e=>!/demo \.dem/.test(e)),[])
})
