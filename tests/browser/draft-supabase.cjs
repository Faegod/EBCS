'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const {chromium}=require('../../tools/lan/node_modules/playwright-core')
const draft=require('../../draft.json')
const root=path.resolve(__dirname,'../..')

// Toda a rede é interceptada, incluindo o WebSocket e o GitHub.
function row(tipo,dados,at=Date.now()){
  return {tipo,dados,atualizado_em:new Date(at).toISOString()}
}
function partial(n,version=draft.version,at=Date.now()) {
  return {version,matches:[{gameId:1,status:'live',round:1,score:[n,0],updatedAt:at,expiresAt:at+90000}]}
}

async function setup(t) {
  const browser=await chromium.launch({channel:'chrome'})
  t.after(()=>browser.close())
  const p=await browser.newPage()
  p.setDefaultTimeout(5000)
  const state={reads:[],errors:[],raw:0,sockets:[],rows:[],backup:partial(1)}
  p.on('pageerror',e=>state.errors.push(e.message))
  await p.routeWebSocket('**/*',ws=>{
    assert.equal(new URL(ws.url()).hostname,'ldxcywjjgknvmtqtgsam.supabase.co')
    ws.onMessage(raw=>{
      const {event,ref,topic,payload}=JSON.parse(raw)
      if (event==='phx_join') {
        assert.equal(payload.config.postgres_changes[0].table,'ebcs_placar')
        state.sockets.push(ws)
      }
      ws.send(JSON.stringify({event:'phx_reply',ref,topic,payload:{status:'ok'}}))
    })
  })
  await p.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url())
    assert.equal(req.method(),'GET')
    if(url.hostname==='ldxcywjjgknvmtqtgsam.supabase.co') {
      assert.equal(url.pathname,'/rest/v1/ebcs_placar')
      assert.equal(url.searchParams.get('select'),'tipo,dados,atualizado_em')
      assert.match(req.headers().apikey,/^sb_publishable_/)
      state.reads.push(url)
      if (!state.rows) return route.abort()
      return route.fulfill({json:state.rows})
    }
    if(url.hostname==='raw.githubusercontent.com') {
      state.raw++
      if(!state.backup) return route.abort()
      return route.fulfill({json:url.pathname.endsWith('draft-live.json')?state.backup:draft})
    }
    if(url.hostname==='faegod.github.io' && url.pathname.startsWith('/EBCS/'))
      return route.fulfill({path:path.join(root,url.pathname.slice(6))})
    return route.abort()
  })
  const load=()=>p.goto('https://faegod.github.io/EBCS/draft.html')
  const ready=()=>p.waitForSelector('#retry:enabled',{state:'attached'})
  const refresh=async()=>{
    await ready()
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
    await ready()
  }
  const score=n=>p.waitForFunction(n=>document.querySelector('.live-match .score-pair')?.textContent===n+'×0',n)
  const push=record=>state.sockets.at(-1).send(JSON.stringify({
    event:'postgres_changes',topic:'realtime:ebcs_placar',payload:{data:{record}}
  }))
  return {p,state,load,refresh,score,push}
}

test('Pages usa REST e Realtime, sincroniza versões e preserva placares em falha temporária',async t=>{
  const {state,load,refresh,score,push,p}=await setup(t)
  const start=Date.now()
  state.rows=[row('draft',draft,start),row('live',partial(2),start)]
  await load()
  await score(2)
  await p.waitForSelector('#retry:enabled',{state:'attached'})
  assert.equal(state.raw,0)
  assert.ok(state.sockets.length)
  push(row('live',partial(3),start+1000))
  await score(3)
  const next={...draft,version:draft.version+1}
  state.rows=[row('live',partial(4,next.version),start+2000)]
  push(state.rows[0])
  await score(3)
  push(row('draft',next,start+2000))
  await score(4)
  state.rows=null
  state.backup=null
  await refresh()
  await score(4)
  assert.match(state.reads.at(-1).searchParams.get('or'),/atualizado_em.gt./)
  state.rows=[row('live',partial(5,next.version),start+3000)]
  await state.sockets.at(-1).close()
  await score(5)
  assert.deepEqual(state.errors,[])
})

test('Pages conserva a alternativa do GitHub quando a tabela está vazia ou desatualizada',async t=>{
  const {state,load,refresh,score}=await setup(t)
  await load()
  await score(1)
  state.rows=[row('draft',draft),row('live',partial(2),Date.now()-120000)]
  state.backup=partial(3)
  await refresh()
  await score(3)
  state.rows=[row('live',partial(4))]
  await refresh()
  await score(4)
  assert.deepEqual(state.errors,[])
})

test('Primeiro acesso preserva classificação mais recente mesmo após expirar o sinal do Supabase',async t=>{
  const {state,p,load,refresh,score}=await setup(t)
  const next={...draft,version:draft.version+1}
  const old=Date.now()-120000
  state.rows=[row('draft',next,old),row('live',partial(2,next.version,old),old)]
  state.backup=partial(3,next.version)
  await load()
  await score(3)
  assert.equal(await p.textContent('#connection'),'')
  state.rows=null
  state.backup=partial(4,draft.version)
  await refresh()
  await score(3)
  assert.deepEqual(state.errors,[])
})

test('Primeiro acesso usa a cópia estática se as duas fontes estiverem indisponíveis',async t=>{
  const {state,p,load}=await setup(t)
  state.rows=null
  state.backup=null
  await load()
  await p.waitForSelector('#liveView')
  assert.match(await p.textContent('#connection'),/Cópia local/)
  assert.deepEqual(state.errors,[])
})
