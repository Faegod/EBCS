'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {upload,uploadLive}=require('../live/draft-publish.cjs')
const {github,lerPainel,sincronizador,tokenValido}=require('../tools/glacon/publicar.cjs')
const agenda=require('../draft.json')
const token='github_pat_'+'x'.repeat(82)
const base='https://api.github.com/repos/Faegod/EBCS/contents/'

test('Entrada vazia ou incompleta não ativa publicação. Token só pode ir ao GitHub',async()=>{
  assert.ok(!tokenValido(''))
  assert.ok(!tokenValido('github_pat_'))
  assert.ok(!tokenValido('s'))
  assert.ok(tokenValido(token))
  const local=async (url,options)=>{
    assert.equal(options.redirect,'error')
    assert.equal(new Headers(options.headers).has('authorization'),false)
    assert.equal(options.method??'GET','GET')
    assert.match(String(url),/^http:\/\/127\.0\.0\.1:8770\/api\/original\/draft(?:\/live)?$/)
    return Response.json(String(url).endsWith('/live')?{version:agenda.version,matches:[]}:agenda)
  }
  assert.deepEqual(await lerPainel(false,local),agenda)
  assert.deepEqual(await lerPainel(true,local),{version:agenda.version,matches:[]})
  let calls=0
  const api=github(token,async()=>{calls++})
  await assert.rejects(api(['https://example.org/']))
  await assert.rejects(api(['repos/Faegod/EBCS/contents/admin.json?ref=draft-dados']))
  assert.equal(calls,0)
})

test('Erros de acesso identificam a falha sem repetir a credencial',async()=>{
  for(const status of [401,403,409]) {
    const api=github(token,async()=>Response.json({message:token},{status}))
    await assert.rejects(upload(agenda,api),e=>e.status===status && !e.message.includes(token))
  }
})

test('Somente os dois JSON públicos chegam à API simulada. Divergência bloqueia as escritas',async()=>{
  const requests=[],files=new Map()
  const api=github(token,async (url,opt)=>{
    const file=String(url).split('?')[0]
    assert.ok([base+'draft.json',base+'draft-live.json'].includes(file))
    assert.equal(opt.redirect,'error')
    assert.equal(new Headers(opt.headers).get('authorization'),'Bearer '+token)
    if(opt.method==='PUT'){
      const body=JSON.parse(opt.body)
      assert.equal(body.branch,'draft-dados')
      assert.equal(body.sha,files.get(file)?.sha)
      const data=JSON.parse(Buffer.from(body.content,'base64').toString())
      requests.push(data)
      files.set(file,{sha:String(requests.length),content:body.content})
      return Response.json({content:{sha:String(requests.length)}})
    }
    assert.equal(String(url),file+'?ref=draft-dados')
    return files.has(file)?Response.json(files.get(file)):Response.json({},{status:404})
  })
  const live={version:agenda.version,matches:[]}
  let now=100000,official=agenda
  const tick=sincronizador({upload,uploadLive,api,ler:async partial=>partial?live:official,log:()=>{},agora:()=>now})
  await tick()
  assert.deepEqual(requests,[agenda,live])
  now+=40000
  await tick()
  assert.equal(requests.length,2)
  official={...agenda,version:agenda.version+1}
  now+=40000
  await tick()
  assert.deepEqual(requests,[agenda,live,official])
  await assert.rejects(upload(agenda,api),/diverge/)
  assert.equal(requests.length,3)
})
