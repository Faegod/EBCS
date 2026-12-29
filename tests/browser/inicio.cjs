'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const http=require('node:http')
const fs=require('node:fs')
const path=require('node:path')
const {once}=require('node:events')
const {chromium}=require('../../tools/lan/node_modules/playwright-core')

const root=path.join(__dirname,'../..')
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.mp4':'video/mp4','.mp3':'audio/mpeg'}
async function open(t,webgl=true) {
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
  const browser=await chromium.launch({channel:'chrome',args:webgl?['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']:['--disable-3d-apis']})
  t.after(async()=>{ await browser.close(); server.close() })
  const errors=[]
  const page=async ({partida,...options}={})=>{
    const p=await browser.newPage(options)
    // A tela Partida encontrada cobre toda abertura. Fora do teste dela, a página abre direto.
    if(!partida) await p.route('**/partida.js*',r=>r.fulfill({contentType:'text/javascript',body:''}))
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
    const cut=await p.evaluate(()=>[...document.querySelectorAll('h1,h2,h3,p,dt,dd,.action,.abas button,.modos button,address span')]
      .filter(el=>el.offsetParent && getComputedStyle(el).visibility!=='hidden')
      .filter(el=>{const r=el.getBoundingClientRect();return r.left<-1||r.right>innerWidth+1||el.scrollWidth>el.clientWidth+2&&getComputedStyle(el).display!=='inline'})
      .map(el=>el.textContent.trim().slice(0,40)))
    assert.deepEqual(cut,[],'texto cortado em '+width+'px')
  }
  // O topo só leva às seções da página, e a entrada da Central não aparece aqui.
  assert.deepEqual(await p.locator('.bar nav a').allTextContents(),['A EBCS','A Glacon','Como funciona','Formatos','Onde jogar'])
  assert.equal(await p.locator('a[href*="login"],a[href*="painel"]').count(),0)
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
  // O que saiu da página não volta por engano.
  const corpo=await p.locator('main').innerText()
  for(const antigo of ['Plantar a bomba','leva a bomba','O que a galera fala','no Acervo']) assert.ok(!corpo.includes(antigo),antigo)
  // Abas da Glacon pelo teclado, nos dois sentidos.
  await p.locator('#aba-arena').press('ArrowRight')
  assert.equal(await p.locator('#painel-arena').isVisible(),false)
  assert.match(await p.locator('#painel-regras').innerText(),/banimento/)
  assert.equal(await p.locator('#painel-regras dt').count(),6)
  await p.locator('#aba-regras').press('ArrowRight')
  assert.ok(await p.locator('#painel-arena').isVisible())
  // Sem movimento: nada toca sozinho e as partículas somem.
  await p.locator('.minuto').scrollIntoViewIfNeeded()
  await p.waitForTimeout(500)
  assert.ok(await p.evaluate(()=>[...document.querySelectorAll('video')].every(v=>v.paused)))
  assert.equal(await p.locator('.faiscas').first().isVisible(),false)
  // Quem quiser ainda pode dar o play.
  const toggle=p.locator('[aria-controls=versus-video]')
  await toggle.press('Enter')
  await p.waitForFunction(()=>!document.querySelector('#versus-video').paused)
  assert.match(await toggle.getAttribute('aria-label'),/^Pausar/)
  assert.deepEqual([errors,missing],[[],[]])
})

test('Página inicial • cenas e partículas em movimento',async t=>{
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
  for(const id of ['versus','mix']) {
    await p.locator('#'+id+'-video').scrollIntoViewIfNeeded()
    await p.waitForFunction(id=>{const v=document.querySelector('#'+id+'-video');return !v.paused&&v.currentTime>.2},id)
  }
  // Fora da tela, para de tocar.
  assert.ok(await p.evaluate(()=>document.querySelector('#versus-video').paused))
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

const pronto=p=>p.waitForFunction(()=>document.querySelector('.palco3d').dataset.estado==='pronto',null,{timeout:30000})
const foco=p=>p.evaluate(()=>document.querySelector('.palco3d').cena3d().estado.foco)
const itens=p=>p.locator('.ponto3d').allTextContents()
const abre=(p,nome)=>p.locator('.ponto3d',{hasText:nome}).evaluate(b=>b.click())

test('Partida encontrada • cinco segundos, aceite, espera do carregamento e toda abertura',async t=>{
  const {page,errors,missing}=await open(t)
  const nova=async options=>{
    const p=await page({partida:true,viewport:{width:390,height:844},...options})
    await p.addInitScript(()=>{
      const toca=AudioBufferSourceNode.prototype.start
      window.sons=[]
      AudioBufferSourceNode.prototype.start=function(q,de){ window.sons.push(de); return toca.apply(this,arguments) }
    })
    return p
  }
  const texto=(p,s)=>p.locator(s).textContent()
  const some=(p,timeout)=>p.waitForSelector('.partida',{state:'detached',timeout})

  await Promise.all([
    // Sem clicar: conta de 5 até 0, aceita sozinha e abre a página. Na volta, aparece de novo.
    // O navegador que bloqueia o som deixa resume() sem resposta, e nada pode travar por isso.
    (async()=>{
      const p=await nova()
      await p.addInitScript(()=>{ AudioContext.prototype.resume=()=>new Promise(()=>{}) })
      await p.goto(p.url(),{waitUntil:'commit'})
      assert.equal(await texto(p,'.partida-tempo'),'0:05')
      const inicio=Date.now()
      await p.waitForSelector('.partida.aceita')
      const passou=Date.now()-inicio
      assert.ok(passou>4200&&passou<6500,'aceitou em '+passou+' ms')
      await some(p,7000)
      assert.equal(await p.evaluate(()=>document.documentElement.classList.contains('na-partida')||[...document.body.children].some(e=>e.inert)),false)
      assert.ok(await p.getByRole('heading',{level:1}).isVisible())
      await p.reload({waitUntil:'commit'})
      await p.waitForSelector('.partida')
    })(),
    // Aceite antes de a página carregar: para em 9 de 10 e só confirma depois.
    (async()=>{
      const p=await nova()
      let solta
      const presa=new Promise(ok=>{solta=ok})
      await p.route('**/ebcs-480.webp*',async r=>{await presa;await r.continue()})
      await p.route('**/ct-brasilia-1200*',async r=>{await presa;await r.continue()})
      await p.goto(p.url(),{waitUntil:'commit'})
      await p.locator('.partida-aceitar').click()
      await p.waitForFunction(()=>document.querySelector('.partida-conta').textContent==='9 de 10 prontos')
      await p.waitForTimeout(1500)
      assert.equal(await texto(p,'.partida-conta'),'9 de 10 prontos')
      assert.equal(await p.locator('.partida-vagas .pronta').count(),9)
      assert.equal(await p.locator('.partida.confirmada').count(),0)
      solta()
      await p.waitForSelector('.partida.confirmada')
      assert.equal(await p.locator('.partida-vagas .pronta').count(),10)
      await p.waitForSelector('.partida.escolha')
      await some(p,4000)
      const sons=await p.evaluate(()=>window.sons)
      assert.equal(sons.filter(s=>s===4.55).length,10,'um toque por jogador')
      assert.ok(sons.includes(4.82),'tique da espera')
      assert.equal(sons.at(-1),5,'confirmação por último')
    })(),
    // Teclado: Enter aceita, Esc pula. O botão de som silencia.
    (async()=>{
      const p=await nova()
      await p.goto(p.url(),{waitUntil:'commit'})
      await p.waitForSelector('.partida')
      await p.keyboard.press('Enter')
      await p.waitForSelector('.partida.aceita')
      await p.keyboard.press('Escape')
      await some(p,2000)
      await p.reload({waitUntil:'commit'})
      const som=p.locator('.partida-som')
      await p.waitForSelector('.partida')
      assert.equal(await som.getAttribute('aria-pressed'),'true','o som vem ligado')
      await som.click()
      assert.equal(await som.getAttribute('aria-pressed'),'false')
      await p.evaluate(()=>{window.sons.length=0})
      await p.locator('.partida-aceitar').click()
      await p.waitForSelector('.partida.confirmada')
      assert.deepEqual(await p.evaluate(()=>window.sons),[])
    })(),
    // Com as animações do sistema desligadas ela também aparece, e ainda se move.
    (async()=>{
      const p=await nova({viewport:{width:1440,height:900},reducedMotion:'reduce'})
      await p.goto(p.url(),{waitUntil:'commit'})
      await p.waitForSelector('.partida')
      assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('.partida-painel')).animationName),'partida-abre')
      await p.locator('.partida-aceitar').click()
      await p.waitForSelector('.partida.escolha')
      await some(p,4000)
      assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('.intro h1')).animationName),'none')
    })(),
    // Link direto para uma seção: mostra a tela e abre no lugar certo.
    (async()=>{
      const p=await nova()
      const inicio=p.url()
      await p.goto('about:blank')
      await p.goto(inicio+'#glacon',{waitUntil:'commit'})
      await p.locator('.partida-aceitar').click()
      await some(p,9000)
      await p.waitForFunction(()=>Math.abs(document.querySelector('#glacon').getBoundingClientRect().top)<120)
    })(),
    // Aberta em segundo plano, a contagem espera a aba aparecer.
    (async()=>{
      const p=await nova()
      await p.addInitScript(()=>{ window.oculta=true; Object.defineProperty(document,'hidden',{get:()=>window.oculta}) })
      await p.goto(p.url(),{waitUntil:'commit'})
      await p.waitForSelector('.partida')
      await p.waitForTimeout(1600)
      assert.equal(await texto(p,'.partida-tempo'),'0:05')
      await p.evaluate(()=>{ window.oculta=false; document.dispatchEvent(new Event('visibilitychange')) })
      await p.waitForFunction(()=>document.querySelector('.partida-tempo').textContent==='0:04')
    })()
  ])
  assert.deepEqual(errors,[])
  assert.deepEqual(missing,[])
})

test('Glacon em 3D • arena, peças, periféricos e teclado',async t=>{
  const {page,errors,missing}=await open(t)
  const p=await page({viewport:{width:1280,height:800},reducedMotion:'reduce'})
  const modelos=[]
  p.on('request',r=>/modelo.*\.bin/.test(r.url())&&modelos.push(r.url().match(/modelo[^?]*/)[0]))
  await p.locator('.palco3d').scrollIntoViewIfNeeded()
  await pronto(p)
  const titulo=p.locator('.painel-texto h4')
  assert.deepEqual(await itens(p),['Computador','Monitor','Periféricos','Ar-condicionado','Vidro acústico','Bebidas e snacks'])
  assert.equal(await p.getByRole('button',{name:'O setup'}).count(),0)
  // O computador abre a ficha e cada peça tem a sua.
  await abre(p,'Computador')
  assert.match(await p.locator('.painel-texto').innerText(),/i5-14400F[\s\S]*RTX 5060 Ti[\s\S]*32 GB DDR4[\s\S]*LE300/)
  assert.deepEqual(await itens(p),['Processador','Placa de vídeo','Memória','Water cooler'])
  for(const [item,texto] of [['cpu','14400F'],['gpu','5060 Ti'],['ram','32 GB'],['cooler','LE300']]) {
    await p.locator('.painel-irmaos [data-item='+item+']').press('Enter')
    assert.equal(await foco(p),item)
    assert.match(await titulo.innerText(),new RegExp(texto,'i'))
  }
  // Esc volta um nível de cada vez.
  await p.keyboard.press('Escape')
  assert.equal(await foco(p),'pc')
  await p.keyboard.press('Escape')
  assert.equal(await foco(p),null)
  assert.equal(await p.locator('.painel3d').isVisible(),false)
  // Periféricos: um clique mostra todos, e cada um abre sozinho.
  await abre(p,'Periféricos')
  assert.match(await p.locator('.painel-texto').innerText(),/próprios periféricos/)
  for(const item of ['teclado','mouse','headset','mousepad','cadeira']) {
    await p.locator('.painel-irmaos [data-item='+item+']').click()
    assert.equal(await foco(p),item)
  }
  await p.locator('.painel-volta').click()
  assert.equal(await foco(p),'perifericos')
  await p.locator('.painel-fecha').click()
  // O que só existe na arena.
  await p.waitForFunction(()=>document.querySelectorAll('.ponto3d').length===6)
  for(const [item,texto] of [['Ar-condicionado',/climatizado/i],['Vidro acústico',/som/i],['Bebidas e snacks',/comprar/i],['Monitor',/310 Hz/i]]) {
    await abre(p,item)
    assert.match(await titulo.innerText(),texto)
    await p.locator('.painel-fecha').click()
  }
  for(const nome of ['Da cadeira','Outro lado','Do fundo','Geral']) {
    const b=p.locator('.vistas').getByRole('button',{name:nome})
    await b.click()
    assert.equal(await b.getAttribute('aria-pressed'),'true')
  }
  // Fora da tela, a cena para de desenhar.
  await p.locator('footer').scrollIntoViewIfNeeded()
  await p.waitForTimeout(400)
  const quadros=()=>p.evaluate(()=>document.querySelector('.palco3d').cena3d().renderer.info.render.frame)
  const antes=await quadros()
  await p.waitForTimeout(400)
  assert.equal(await quadros(),antes)
  // O computador usa um modelo só; os arquivos leves são do celular.
  assert.deepEqual(modelos,['modelo.bin'])
  assert.deepEqual([errors,missing],[[],[]])
})

test('Glacon em 3D • clique direto no objeto, celular e tela cheia',async t=>{
  const {page,errors,missing}=await open(t)
  const p=await page({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  await p.locator('.palco3d').evaluate(e=>e.scrollIntoView({behavior:'instant'}))
  await pronto(p)
  // O celular recebe a cena leve: poucos desenhos por quadro e poucos triângulos.
  await p.waitForTimeout(3500)
  const peso=await p.evaluate(()=>{const c=document.querySelector('.palco3d').cena3d();return {leve:c.estado.leve,...c.renderer.info.render}})
  assert.ok(peso.leve&&peso.calls<=30&&peso.triangles<=200000,JSON.stringify(peso))
  // Toque no próprio computador, longe do ponto e do rótulo. Um toque abre só um nível.
  const alvo=await p.locator('.ponto3d',{hasText:'Computador'}).locator('i').boundingBox()
  await p.touchscreen.tap(alvo.x+alvo.width/2+4,alvo.y+alvo.height+18)
  await p.waitForFunction(()=>document.querySelector('.palco3d').cena3d().estado.foco==='pc')
  await p.waitForTimeout(1200)
  // A ficha não cobre o topo nem sai da tela.
  const caixa=await p.locator('.painel3d').boundingBox()
  assert.ok(caixa.x>=0&&caixa.x+caixa.width<=390)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await p.locator('.palco-cheia').tap()
  await p.waitForFunction(()=>document.querySelector('.palco3d').getBoundingClientRect().height>=innerHeight-1)
  await p.locator('.palco-cheia').tap()
  await p.waitForFunction(()=>!document.querySelector('.palco3d').classList.contains('cheia'))
  assert.deepEqual([errors,missing],[[],[]])
})

test('Glacon no celular • as peças abrem mesmo se o segundo arquivo não chegar',async t=>{
  const {page}=await open(t)
  const p=await page({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  await p.route('**/modelo-leve.bin*',r=>r.abort())
  await p.locator('.palco3d').evaluate(e=>e.scrollIntoView({behavior:'instant'}))
  await pronto(p)
  await abre(p,'Computador')
  await p.waitForFunction(()=>document.querySelectorAll('.pontos.dentro .ponto3d:not(.fora)').length===4)
  assert.equal(await foco(p),'pc')
})

test('Glacon sem 3D • a ficha em texto continua disponível',async t=>{
  const {page,errors}=await open(t,false)
  const p=await page({viewport:{width:1280,height:800}})
  await p.locator('.palco3d').scrollIntoViewIfNeeded()
  await p.waitForFunction(()=>document.querySelector('.palco3d').dataset.estado==='falha',null,{timeout:20000})
  assert.ok(await p.locator('.palco-capa').isVisible())
  assert.ok(await p.locator('.fichas [data-ficha=pc]').isVisible())
  assert.deepEqual(errors,[])
})
