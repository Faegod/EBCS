'use strict'
// Valida o ZIP final sem acessar o painel de casa, Steam, Pages ou a rede das arenas.
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {DatabaseSync}=require('node:sqlite')
const {randomInt}=require('node:crypto')
const zip=path.resolve(process.argv[2])
const sistema=path.join(process.env.SystemRoot,'System32')

async function testar(dir) {
  const pacote=path.join(dir,path.basename(zip,'.zip'))
  const alvo=path.join(dir,'Instalação isolada')
  const app=path.join(alvo,'app')
  const dados=path.join(alvo,'dados')
  const banco=path.join(dados,'ebcs.sqlite.original.sqlite')
  execFileSync(path.join(sistema,'tar.exe'),['-xf',zip],{cwd:dir})
  const env={...process.env,PATH:sistema,USERPROFILE:dir,LOCALAPPDATA:dir}
  for(const key of Object.keys(env)) if(/^(GH_|GITHUB_|EBCS_|STEAM_|NODE_)/i.test(key)) delete env[key]
  const instalar=()=>execFileSync(path.join(pacote,'app/bin/node.exe'),['instalar.cjs','--testar',alvo],
    {cwd:pacote,env,stdio:'inherit',windowsHide:true})
  instalar()
  for(const nome of ['EBCS Glacon','Backup EBCS'])
    assert.ok(fs.statSync(path.join(alvo,'Desktop',nome+'.lnk')).size)
  assert.ok(!fs.existsSync(path.join(dados,'pin.json')))
  console.log(execFileSync(path.join(app,'bin','gh.exe'),['--version'],{env,cwd:app,encoding:'utf8'}).split('\n')[0])
  const rodar=()=>execFileSync(path.join(app,'bin/node.exe'),[__filename,'--instalado'],{cwd:app,env,stdio:'inherit',windowsHide:true})
  rodar()
  const pin=fs.readFileSync(path.join(dados,'pin.json'))
  const rede=fs.readFileSync(path.join(dados,'rede.json'))
  const copia=fs.readFileSync(banco)
  instalar()
  assert.ok(pin.equals(fs.readFileSync(path.join(dados,'pin.json'))))
  assert.ok(rede.equals(fs.readFileSync(path.join(dados,'rede.json'))))
  assert.ok(copia.equals(fs.readFileSync(banco)))
  console.log('Reinstalação preservou a rede, o PIN e a base com as mudanças do teste.')
}

async function instalado() {
  const app=process.cwd()
  assert.equal(app,path.resolve(process.env.USERPROFILE,'Instalação isolada','app'))
  assert.match(path.basename(process.env.USERPROFILE),/^EBCS Glacón [a-zA-Z0-9]{6}$/)
  const {configurar,iniciar}=require(path.join(app,'iniciar.cjs'))
  const {copiar,banco}=require(path.join(app,'backup.cjs'))
  const dados=path.resolve(app,'..','dados')
  const pin=String(randomInt(1000,10000))
  const respostas=[pin,pin,'1']
  const lista=[{nome:'Teste',ip:'192.168.1.100'}]
  const opcoes=await configurar(async()=>respostas.shift(),{lista})
  assert.equal(opcoes.host,lista[0].ip)
  assert.deepEqual(await configurar(()=>assert.fail('Reabertura deve ser automática'),{lista}),opcoes)
  assert.ok(!opcoes.token)
  const {server,lan,receiver,encerrar}=await iniciar({...opcoes,host:'127.0.0.1'},
    {portas:[0,0,0],abrir:false,steamRequest:async()=>{throw Error('Teste sem internet')}})
  const url=s=>'http://127.0.0.1:'+s.address().port
  const log=async(res,esperado=200)=>{assert.equal(res.status,esperado);return res.json()}
  const api='/api/original/draft'
  const enviar=(caminho,body,token)=>fetch(url(server)+api+caminho,{method:'POST',body:JSON.stringify(body),
    headers:{'Content-Type':'application/json',...(token && {Authorization:'Bearer '+token})}}).then(r=>log(r))
  try {
    const sessao=await enviar('/session',{pin})
    assert.equal(sessao.receiver,true)
    assert.equal(sessao.control.baseUrl,url(receiver))
    assert.equal(sessao.teams.length,6)
    const publico=await log(await fetch(url(lan)+api))
    assert.equal(publico.version,sessao.version)
    assert.ok(!publico.records && !publico.archive?.records)
    const dbRead=new DatabaseSync(path.join(dados,banco),{readOnly:true})
    const records=dbRead.prepare("SELECT COUNT(*) AS n FROM draft_legacy").get().n
    dbRead.close()
    if(records) {
      const route=api+'/archive'
      const auth={headers:{Authorization:'Bearer '+sessao.token}}
      const priv=await log(await fetch(url(server)+route,auth))
      assert.equal(priv.records.length,records)
      assert.equal((await log(await fetch(url(lan)+route))).records,undefined)
      assert.equal((await log(await fetch(url(server)+route))).records,undefined)
      const download=route+'/'+priv.records[0].log.join('/')+'/log'
      assert.equal((await fetch(url(server)+download)).status,403)
      assert.equal((await fetch(url(lan)+download,auth)).status,404)
      const content=await (await fetch(url(server)+download,auth)).text()
      assert.match(content,/Match_Start/)
      assert.doesNotMatch(content,/logaddress_|rcon_password|sv_setsteamaccount/i)
      console.log(records+' registros privados • download local com PIN e isolamento da LAN conferidos.')
    }
    assert.equal(publico.players.length,30)
    console.log('Banco da instalação • versão %d • %d perfis com Steam',publico.version,publico.players.filter(p=>p.steamUrl).length)
    for(const [s,pagina] of [[server,'draft-admin.html'],[lan,'draft.html']]) {
      const res=await fetch(url(s)+'/EBCS/'+pagina)
      assert.equal(res.status,200)
      for(const [,arquivo] of (await res.text()).matchAll(/(?:src|href)="((?:assets\/)?[\w.-]+\.(?:css|js|webp|woff2|svg))\b/g))
        assert.equal((await fetch(url(s)+'/EBCS/'+arquivo)).status,200,arquivo)
    }
    assert.equal((await fetch(url(lan)+'/EBCS/draft-admin.html')).status,404)
    assert.equal((await fetch(url(receiver)+api)).status,404)
    const mudar=acao=>enviar('/control',{version:sessao.version,...acao},sessao.token)
    const credenciais=[]
    for(let i=1;i<=3;i++) {
      const nome='Teste local '+i
      const estado=await mudar({action:'server',name:nome,active:true,ip:'127.0.0.1',port:27014+i})
      const {id}=estado.control.servers.find(s=>s.name===nome)
      const {credential}=await mudar({action:'rotate',id})
      assert.ok(credential.url.startsWith(url(receiver)+'/api/original/cs2/ingest/'))
      credenciais.push({id,url:credential.url})
    }
    assert.equal(new Set(credenciais.map(s=>s.url)).size,3)
    const games=sessao.games.filter(g=>g.round===1).map(({id},i)=>({id,serverId:credenciais[i].id,ct:0,map:'Mirage'}))
    await enviar('/admin',{action:'bindRound',version:sessao.version,round:1,games},sessao.token)
    const emitir=async body=>log(await fetch(credenciais[0].url,{method:'POST',body}))
    const inicio='World triggered "Match_Start" on "de_mirage"'
    const ponto='Team "CT" triggered "SFUI_Notice_CTs_Win" (CT "1") (T "0")'
    await emitir(['"Console<0>" say ">>> --ROUND FACA-- <<<"',inicio,ponto].join('\n'))
    const sinal=()=>fetch(url(lan)+api+'/live').then(r=>log(r))
    assert.equal((await sinal()).matches.length,0)
    await emitir(['"Console<0>" say ">>> BOA SORTE!!!!! <<<"',inicio,ponto].join('\n'))
    assert.deepEqual((await sinal()).matches[0].score,[1,0])
    const arquivo=path.join(dados,'backup-teste.sqlite')
    await copiar(path.join(dados,banco),arquivo)
    const db=new DatabaseSync(arquivo,{readOnly:true})
    assert.equal(db.prepare('SELECT count(*) n FROM events').get().n,2)
    db.close()
    const antes=fs.readdirSync(dados)
    await assert.rejects(copiar(arquivo,path.join(dados,'proibido.sqlite'),true),/base inicial/)
    assert.deepEqual(fs.readdirSync(dados),antes)
    console.log('Painel, PIN, LAN, CFGs, receptor, faca, início e backup passaram em loopback.')
  } finally {await encerrar()}
}

async function main() {
  if(process.argv[2]==='--instalado') return instalado()
  const dir=fs.mkdtempDisposableSync(path.join(os.tmpdir(),'EBCS Glacón '))
  try {await testar(dir.path)} finally {dir.remove()}
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
