'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const http=require('node:http')
const fs=require('node:fs')
const path=require('node:path')
const {once}=require('node:events')
const {chromium}=require('../../tools/lan/node_modules/playwright-core')

const root=path.join(__dirname,'../..')
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.mp4':'video/mp4'}
async function open(t) {
  const missing=[]
  const server=http.createServer((req,res)=>{
    const name=decodeURIComponent(new URL(req.url,'http://x').pathname).replace(/^\/EBCS\//,'')||'index.html'
    const file=path.join(root,name)
    if(!file.startsWith(root+path.sep) || !fs.existsSync(file)) {
      if(!/^\/?api\//.test(name) && !name.endsWith('favicon.ico')) missing.push(name)
      return res.writeHead(404).end()
    }
    const body=fs.readFileSync(file)
    const range=/bytes=(\d+)-(\d*)/.exec(req.headers.range||'')
    const head={'Content-Type':types[path.extname(file)]||'application/octet-stream','Accept-Ranges':'bytes'}
    if(!range) return res.writeHead(200,head).end(body)
    const from=Number(range[1]), to=range[2]?Number(range[2]):body.length-1
    res.writeHead(206,{...head,'Content-Range':`bytes ${from}-${to}/${body.length}`}).end(body.subarray(from,to+1))
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const browser=await chromium.launch({channel:'chrome'})
  t.after(async()=>{ await browser.close(); server.close() })
  const errors=[]
  const page=async options=>{
    const p=await browser.newPage(options)
    p.setDefaultTimeout(8000)
    p.on('pageerror',e=>errors.push(e.message))
    await p.route(url=>url.hostname!=='127.0.0.1',route=>route.abort())
    await p.goto('http://127.0.0.1:'+server.address().port+'/EBCS/')
    return p
  }
  return {page,errors,missing}
}

test('Página inicial • larguras, menu, etapas, formatos e movimento reduzido',async t=>{
  const {page,errors,missing}=await open(t)
  const p=await page({reducedMotion:'reduce'})
  for(const width of [320,390,768,1440]) {
    await p.setViewportSize({width,height:844})
    const extra=await p.evaluate(async()=>{
      await document.fonts.ready
      return document.documentElement.scrollWidth-innerWidth
    })
    assert.ok(extra<=0,width+'px excedeu a tela em '+extra+'px')
    const cut=await p.evaluate(()=>[...document.querySelectorAll('h1,h2,h3,p,dt,dd,.action,.lado')]
      .filter(el=>el.offsetParent && getComputedStyle(el).visibility!=='hidden')
      .filter(el=>{const r=el.getBoundingClientRect();return r.left<-1||r.right>innerWidth+1||el.scrollWidth>el.clientWidth+2&&getComputedStyle(el).display!=='inline'})
      .map(el=>el.textContent.trim().slice(0,40)))
    assert.deepEqual(cut,[],'texto cortado em '+width+'px')
  }
  // Todos os links internos do menu e das chamadas levam a uma seção.
  assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('a[href^="#"]')].map(a=>a.hash).filter(h=>!document.querySelector(h))),[])
  // As oito etapas pelo teclado, nos dois sentidos.
  const count=p.locator('.journey-count')
  const captions=new Set()
  for(let i=1;i<=8;i++) {
    assert.equal(await count.textContent(),'Etapa '+i+' de 8')
    captions.add(await p.locator('.journey-caption .current').textContent())
    if(i<8) await p.locator('.journey-next').press('Enter')
  }
  assert.equal(captions.size,8)
  await p.locator('.journey-prev').press('Enter')
  assert.equal(await count.textContent(),'Etapa 7 de 8')
  // Quadrangular → sextangular → quadrangular.
  const prize=p.locator('[data-value=prize]')
  await p.getByRole('button',{name:'Sextangular'}).press('Enter')
  assert.equal(await prize.textContent(),'R$ 450')
  assert.equal(await p.locator('[data-value=players]').textContent(),'30')
  assert.equal(await p.locator('.mix-squads span').count(),6)
  await p.getByRole('button',{name:'Quadrangular'}).press('Enter')
  assert.equal(await prize.textContent(),'R$ 300')
  assert.equal(await p.locator('.mix-squads span').count(),4)
  // Sem movimento: nada toca sozinho, as partículas somem e o placar mostra o resultado.
  await p.locator('.passos').scrollIntoViewIfNeeded()
  await p.waitForTimeout(500)
  assert.ok(await p.evaluate(()=>[...document.querySelectorAll('video')].every(v=>v.paused)))
  assert.equal(await p.locator('.faiscas').first().isVisible(),false)
  assert.equal(await p.locator('.placar-numeros').innerText().then(x=>x.replace(/\s/g,'')),'13×10')
  // Quem quiser ainda pode dar o play.
  const toggle=p.locator('[aria-controls=ataque-video]')
  await toggle.press('Enter')
  await p.waitForFunction(()=>!document.querySelector('#ataque-video').paused)
  assert.match(await toggle.getAttribute('aria-label'),/^Pausar/)
  assert.deepEqual([errors,missing],[[],[]])
})

test('Página inicial • cenas, partículas e placar em movimento',async t=>{
  const {page,errors,missing}=await open(t)
  const p=await page({viewport:{width:1440,height:900}})
  // As brasas chegam aos poucos; espera até aparecerem de fato no canvas.
  await p.waitForFunction(()=>{
    const canvas=document.querySelector('.faiscas')
    const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
    let total=0
    for(let i=3;i<data.length;i+=4) total+=data[i]>0
    return total>500
  },null,{polling:250})
  for(const id of ['versus','ataque','defesa','mix']) {
    await p.locator('#'+id+'-video').scrollIntoViewIfNeeded()
    await p.waitForFunction(id=>{const v=document.querySelector('#'+id+'-video');return !v.paused&&v.currentTime>.2},id)
  }
  // Fora da tela, para de tocar.
  assert.ok(await p.evaluate(()=>document.querySelector('#versus-video').paused))
  await p.locator('.placar').scrollIntoViewIfNeeded()
  await p.waitForFunction(()=>document.querySelector('.placar-numeros b').textContent!=='13')
  // Os três vídeos das etapas existem e carregam.
  assert.deepEqual(await p.evaluate(()=>Promise.all(Object.values(mixStory.videos).map(src=>new Promise(done=>{
    const v=document.createElement('video')
    v.onloadeddata=()=>done(v.videoWidth>0)
    v.onerror=()=>done(src)
    v.muted=true
    v.src=src
  })))),[true,true,true])
  assert.deepEqual([errors,missing],[[],[]])
})
