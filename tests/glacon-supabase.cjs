'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {supabase,sincronizador}=require('../tools/glacon/placar-supabase.cjs')
const codigo='ebcs_'+'a'.repeat(64)
const agenda=require('../draft.json')
const vazio={version:agenda.version,matches:[]}

test('Código privado vai apenas no corpo da RPC fixa, sem redirecionamento',async()=>{
  for(const valor of [undefined,'','ebcs_','sb_publishable_abc',codigo+'a',codigo.toUpperCase()])
    assert.throws(()=>supabase(valor),{codigo:'42501'})
  const enviar=supabase(codigo,async(url,opt)=>{
    assert.equal(url,'https://ldxcywjjgknvmtqtgsam.supabase.co/rest/v1/rpc/ebcs_publicar')
    assert.equal(opt.redirect,'error')
    assert.equal(opt.method,'POST')
    assert.match(opt.headers.apikey,/^sb_publishable_/)
    assert.ok(!JSON.stringify(opt.headers).includes(codigo))
    assert.deepEqual(JSON.parse(opt.body),{p_codigo:codigo,p_draft:agenda,p_live:vazio})
    return Response.json(agenda.version)
  })
  await enviar(agenda,vazio)
})

test('A primeira publicação de uma edição antiga preserva a versão e envia os replays na próxima revisão',async()=>{
  const draft=structuredClone(agenda),live=structuredClone(vazio),pedidos=[]
  draft.games[0].replay='gz:teste'
  const tick=sincronizador({
    ler:async parcial=>parcial?live:draft,log:()=>{},
    enviar:async d=>{
      pedidos.push(structuredClone(d))
      if(pedidos.length===1) throw Object.assign(Error(),{codigo:'22023'})
    }
  })
  await tick()
  assert.deepEqual(pedidos[1],agenda)
  live.version=++draft.version
  await tick()
  assert.deepEqual(pedidos[2],draft)
})

test('Falhas de versão, rede ou autorização não mostram o código nem a resposta privada',async()=>{
  for(const code of ['42501','22023','P0002','outro']){
    const enviar=supabase(codigo,async()=>Response.json({code,message:codigo},{status:400}))
    await assert.rejects(enviar(agenda,vazio),e=>
      !e.message.includes(codigo) && (code==='outro' || e.codigo===code))
  }
  const rede=supabase(codigo,async()=>{throw Error(codigo)})
  await assert.rejects(rede(agenda,vazio),e=>!e.message.includes(codigo))
  const divergente=supabase(codigo,async()=>Response.json(agenda.version+1))
  await assert.rejects(divergente(agenda,vazio),/não confirmou/)
})

test('Somente versões consistentes, mudanças e renovação aos 25 segundos, inclusive sem jogos',async()=>{
  let tempo=0,draft=agenda,live=vazio
  const pedidos=[]
  const tick=sincronizador({
    ler:async parcial=>parcial?live:draft,agora:()=>tempo,log:()=>{},
    enviar:async(d,l)=>pedidos.push([d,l])
  })
  assert.equal(await tick(),4000)
  tempo=24000
  assert.equal(await tick(),1000)
  assert.deepEqual(pedidos,[[agenda,vazio]])
  tempo=25000
  await tick()
  assert.deepEqual(pedidos.at(-1),[null,vazio])
  tempo+=4000
  live={...vazio,matches:[{gameId:1,updatedAt:tempo}]}
  await tick()
  assert.deepEqual(pedidos.at(-1),[null,live])
  tempo+=4000
  draft={...agenda,version:agenda.version+1}
  await tick()
  assert.equal(pedidos.length,3)
  live={...vazio,version:draft.version}
  await tick()
  assert.deepEqual(pedidos.at(-1),[draft,live])
})

test('Falha não confirma o envio. P0002 recupera a agenda no mesmo ciclo',async()=>{
  let tempo=0
  const pedidos=[]
  const tick=sincronizador({
    ler:async parcial=>parcial?vazio:agenda,agora:()=>tempo,log:()=>{},
    enviar:async d=>{
      pedidos.push(d)
      if(pedidos.length===1) throw Error('offline')
      if(!d) throw Object.assign(Error('sem dados'),{codigo:'P0002'})
    }
  })
  await assert.rejects(tick(),/offline/)
  await tick()
  tempo=25000
  await tick()
  assert.deepEqual(pedidos,[agenda,agenda,null,agenda])
})
