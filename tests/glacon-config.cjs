'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')

// Mesmo arranjo do instalador, com pasta e banco descartáveis. Nenhum arquivo
// da instalação do evento é aberto pelo teste.
function instalar(t) {
  const raiz=fs.mkdtempDisposableSync(path.join(os.tmpdir(),'glacon-config-'))
  t.after(()=>raiz.remove())
  const app=path.join(raiz.path,'app')
  const dados=path.join(raiz.path,'dados')
  fs.mkdirSync(app)
  fs.mkdirSync(dados)
  for(const nome of ['iniciar.cjs','backup.cjs'])
    fs.copyFileSync(path.join(__dirname,'../tools/glacon',nome),path.join(app,nome))
  fs.cpSync(path.join(__dirname,'../live'),path.join(app,'live'),{
    recursive:true,filter:arquivo=>arquivo.endsWith('.cjs') || path.basename(arquivo)==='live'
  })
  for(const nome of ['central-maps.js','central-dados.js','ranking-data.js','replay-data.js'])
    fs.copyFileSync(path.join(__dirname,'..',nome),path.join(app,nome))
  fs.writeFileSync(path.join(dados,'ebcs.sqlite.original.sqlite'),'')
  return {dados,...require(path.join(app,'iniciar.cjs'))}
}

const lista=[{nome:'A',ip:'10.0.0.11'},{nome:'B',ip:'192.168.0.14'}]
const respostas=(...valores)=>async pergunta=>{
  assert.ok(valores.length,'Pergunta inesperada '+pergunta)
  return valores.shift()
}

test('Glacon mantém a rede por IPv4, mesmo se as placas mudarem de ordem, e só publica por opção explícita',async t=>{
  const {configurar,dados}=instalar(t)
  const primeira=await configurar(respostas('0924','0924','inválido','2'),{lista})
  assert.equal(primeira.host,lista[1].ip)
  assert.equal(primeira.token,undefined)
  const simulacao='github_pat_exemplo_apenas_teste'
  const temporaria=await configurar(async(pergunta,oculto)=>{
    assert.match(pergunta,/token/)
    assert.ok(oculto)
    return simulacao
  },{lista,publicar:true})
  assert.equal(temporaria.token,simulacao)
  for(const nome of fs.readdirSync(dados))
    assert.ok(!fs.readFileSync(path.join(dados,nome)).includes(simulacao))
  const geral=path.join(dados,'rede.json')
  assert.deepEqual(JSON.parse(fs.readFileSync(geral,'utf8')),{host:lista[1].ip})
  assert.deepEqual(await configurar(respostas(),{lista:lista.toReversed()}),primeira)
  await assert.rejects(configurar(respostas('inválido'),{lista,publicar:true}),/token de acesso/)
  assert.equal((await configurar(respostas(''),{lista,publicar:true})).token,'')
  assert.deepEqual(await configurar(respostas(),{lista}),primeira)
})

test('Glacon distingue falta temporária de rede do modo local e permite reconfigurar o receptor',async t=>{
  const {configurar,dados,iniciar}=instalar(t)
  const arquivo=path.join(dados,'rede.json')
  const local=await configurar(respostas('0924','0924'),{lista:[]})
  assert.equal(local.host,undefined)
  assert.ok(!fs.existsSync(arquivo))
  const naRede=await configurar(respostas('1'),{lista})
  assert.equal(naRede.host,lista[0].ip)
  assert.deepEqual(await configurar(respostas(),{lista:[]}),local)
  assert.deepEqual(await configurar(respostas(),{lista}),naRede)
  const nova=await configurar(respostas('1'),{lista:lista.slice(1)})
  assert.equal(nova.host,lista[1].ip)
  assert.deepEqual(await configurar(respostas('0'),{lista,reconfigurar:true}),local)
  assert.deepEqual(await configurar(respostas(),{lista}),local)
  const opcoes={portas:[0,0,0],abrir:false,steamRequest:async()=>{throw Error('offline')}}
  const modoLocal=await iniciar(local,opcoes)
  try {
    assert.ok(modoLocal.server.listening)
    assert.ok(!modoLocal.receiver.listening && !modoLocal.lan.listening)
  } finally { await modoLocal.encerrar() }
  assert.deepEqual(await configurar(respostas('1'),{lista,reconfigurar:true}),naRede)
  fs.writeFileSync(arquivo,'{')
  assert.deepEqual(await configurar(respostas('1'),{lista}),naRede)
  fs.writeFileSync(arquivo,JSON.stringify({host:'0.0.0.0',token:'ignorar'}))
  assert.deepEqual(await configurar(respostas('1'),{lista}),naRede)
  const reaberto=await configurar(respostas(),{lista})
  const ativo=await iniciar({...reaberto,host:'127.0.0.1'},opcoes)
  try {
    for(const s of [ativo.server,ativo.receiver,ativo.lan]) assert.equal(s.address().address,'127.0.0.1')
  } finally { await ativo.encerrar() }
})
