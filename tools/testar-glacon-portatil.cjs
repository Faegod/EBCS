'use strict'
// Exercita uma extração descartável. Não abre o banco da instalação oficial.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const {DatabaseSync}=require('node:sqlite')
const {randomInt}=require('node:crypto')

async function verify(zip,tmp) {
  execFileSync(path.join(process.env.SystemRoot,'System32','tar.exe'),['-xf',zip],{cwd:tmp})
  const root=path.join(tmp,path.basename(zip,'.zip'))
  const app=path.join(root,'app')
  const files=fs.readdirSync(root,{recursive:true})
  assert.ok(files.includes(path.join('app','EBCS Glacon Teste.exe')))
  assert.ok(!files.some(f=>/instalar|publicar|draft-publish|supabase|gh\.exe|\.dpapi|pin\.json|\.log$/i.test(f)))
  const {desktop}=require(path.join(app,'desktop.cjs'))
  const request=desktop({steamRequest:async()=>new Response('',{status:404})})
  const api='http://127.0.0.1:18770/api/original/draft'
  const pin=String(randomInt(1000,10000))
  const post=async(route,body,token)=>{
    const res=await fetch(api+route,{method:'POST',headers:{'Content-Type':'application/json',
      Authorization:'Bearer '+(token || '')},body:JSON.stringify(body)})
    assert.equal(res.status,200)
    return res.json()
  }
  try {
    assert.equal((await request({action:'open'})).configured,false)
    await assert.rejects(request({action:'save',host:'192.168.1.100',pin}),/endereço/)
    const status=await request({action:'save',host:'',pin})
    assert.equal(status.ready,true)
    assert.deepEqual(status.networks,[])
    assert.equal(status.address,'')
    for(const provider of ['GitHub','Supabase'])
      await assert.rejects(request({action:'publish',provider,key:'teste'}),/bloqueada/)
    const state=await post('/session',{pin})
    assert.ok(state.control.preview && !state.receiver)
    assert.equal(state.control.servers.length,0)
    assert.equal(state.players.length,30)
    assert.ok(state.games.every(g=>!g.score))
    const backup=path.join(tmp,'copia.sqlite')
    await request({action:'backup',file:backup})
    const next=await post('/admin',{...state.games[0],action:'game',score:[13,7],version:state.version},state.token)
    assert.deepEqual(next.games[0].score,[13,7])
    const incompatible=path.join(tmp,'outra-versao.sqlite')
    fs.copyFileSync(backup,incompatible)
    const db=new DatabaseSync(incompatible)
    db.exec('PRAGMA application_id=0')
    db.close()
    await assert.rejects(request({action:'restore',file:incompatible,current:pin}),/separados/)
    await request({action:'restore',file:backup,current:pin})
    const restored=await post('/session',{pin})
    assert.ok(restored.games.every(g=>!g.score))
    assert.equal(restored.version,state.version)
    console.log('Teste portátil aprovado. Porta 18770, 30 cadastros, PIN, súmula, backup, restauração e bloqueios verificados.')
  } finally {await request({action:'exit'})}
}

const tmp=fs.mkdtempDisposableSync(path.join(os.tmpdir(),'EBCS teste portátil '))
verify(path.resolve(process.argv[2]),tmp.path).finally(()=>tmp.remove()).catch(error=>{
  console.error(error.message)
  process.exitCode=1
})
