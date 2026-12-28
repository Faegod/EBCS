'use strict'
// Exercita uma extração descartável. Não abre o banco da instalação oficial.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const {DatabaseSync}=require('node:sqlite')
const {randomInt}=require('node:crypto')

function prepare(exe,tmp) {
  // O PowerShell do Windows usa o mesmo .NET Framework do aplicativo.
  const shell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
  execFileSync(shell,['-NoProfile','-NonInteractive','-Command',
    '$ErrorActionPreference="Stop"; $app=[Reflection.Assembly]::LoadFile($env:EXE_TESTE); '+
    '$app.GetType("PacoteTeste").GetMethod("Preparar").Invoke($null,$null)'],
    {cwd:tmp,env:{...process.env,LOCALAPPDATA:tmp,EXE_TESTE:exe},windowsHide:true})
}

async function verify(file,tmp) {
  const unico=path.extname(file).toLowerCase()==='.exe'
  const exe=path.join(tmp,'Teste.exe')
  if(unico) {
    fs.copyFileSync(file,exe)
    prepare(exe,tmp)
  } else execFileSync(path.join(process.env.SystemRoot,'System32','tar.exe'),['-xf',file],{cwd:tmp})
  const root=path.join(tmp,unico?'EBCS-Glacon-Teste':path.basename(file,'.zip'))
  const app=path.join(root,'app')
  const files=fs.readdirSync(root,{recursive:true})
  assert.equal(files.includes(path.join('app','EBCS Glacon Teste.exe')),!unico)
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
    if(unico) {
      await request({action:'exit'})
      const node=path.join(app,'bin','node.exe')
      const script=path.join(app,'desktop.cjs')
      const scriptOk=fs.readFileSync(script)
      fs.unlinkSync(node)
      fs.writeFileSync(script,'incompleto')
      const saved=path.join(root,'backups','Manual.sqlite')
      fs.copyFileSync(backup,saved)
      prepare(exe,tmp)
      execFileSync(node,['--version'],{windowsHide:true})
      assert.deepEqual(fs.readFileSync(script),scriptOk)
      assert.deepEqual(fs.readFileSync(saved),fs.readFileSync(backup))
      assert.ok((await request({action:'open'})).ready)
      assert.deepEqual((await post('/session',{pin})).games[0].score,[13,7])
    }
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
    if(unico) {
      await request({action:'exit'})
      const dbFile=path.join(root,'dados','ebcs.sqlite.original.sqlite')
      fs.unlinkSync(dbFile)
      prepare(exe,tmp)
      assert.ok(!fs.existsSync(dbFile))
      await assert.rejects(request({action:'open'}),/Carregar backup/)
      assert.ok((await request({action:'restore',file:backup,current:pin})).ready)
      assert.equal((await post('/session',{pin})).version,state.version)
    }
    console.log('Teste portátil aprovado. Porta 18770, 30 cadastros, PIN, súmula, backup, restauração e bloqueios verificados.')
  } finally {await request({action:'exit'})}
}

const tmp=fs.mkdtempDisposableSync(path.join(os.tmpdir(),'EBCS teste portátil '))
verify(path.resolve(process.argv[2]),tmp.path).finally(()=>tmp.remove()).catch(error=>{
  console.error(error.message)
  process.exitCode=1
})
