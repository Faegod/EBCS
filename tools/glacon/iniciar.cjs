'use strict'
// Este arquivo é instalado na raiz de app/. Os dados ficam fora da pasta servida.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {randomBytes} = require('node:crypto')
const {spawn} = require('node:child_process')
const {Writable} = require('node:stream')
const readline = require('node:readline/promises')
const {once} = require('node:events')
const {banco} = require('./backup.cjs')
const {service,publicServer} = require('./live/server.cjs')
const {pinRecord} = require('./live/draft-access.cjs')
const {publisher,livePublisher} = require('./live/draft-publish.cjs')

const dados = path.resolve(__dirname,'..','dados')
const painel = 'http://127.0.0.1:8770/EBCS/draft-admin.html'

function redes() {
  return Object.entries(os.networkInterfaces()).flatMap(([nome,lista])=>
    lista.filter(ip=>ip.family==='IPv4' && !ip.internal &&
      /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip.address))
      .map(ip=>({nome,ip:ip.address})))
}

async function escolherRede(perguntar,lista,reconfigurar) {
  const arquivo=path.join(dados,'rede.json')
  let salvo
  try {
    salvo=JSON.parse(fs.readFileSync(arquivo,'utf8'))?.host
  } catch (e) {
    if (!(e instanceof SyntaxError) && e.code!=='ENOENT') throw e
    if (e instanceof SyntaxError) console.log('Configuração de rede inválida. Escolha a rede novamente.')
  }
  if (!reconfigurar && salvo===null) return
  if (!reconfigurar && lista.some(r=>r.ip===salvo)) return salvo
  if (!lista.length) {
    console.log('Nenhum IPv4 privado encontrado. Conecte à rede da Glacon e reabra para receber logs.')
    return
  }
  if (salvo && !lista.some(r=>r.ip===salvo))
    console.log('O endereço anterior não está disponível. Confira o IP do computador da organização.')
  console.log('\nEscolha a rede que alcança os servidores do CS2.')
  lista.forEach(({nome,ip},i)=>console.log('  '+(i+1)+'  '+nome+' • '+ip))
  console.log('  0  Somente painel local, sem receber logs')
  for (;;) {
    const escolha=await perguntar('Número da rede: ')
    if (!/^\d+$/.test(escolha)) continue
    const host=escolha==='0' ? null : lista[Number(escolha)-1]?.ip
    if (host===undefined) continue
    // Somente a escolha de rede fica na instalação. O token é exclusivo da sessão.
    const tmp=arquivo+'.'+randomBytes(8).toString('hex')+'.tmp'
    try {
      fs.writeFileSync(tmp,JSON.stringify({host}),{flag:'wx',mode:0o600})
      fs.renameSync(tmp,arquivo)
    } finally { fs.rmSync(tmp,{force:true}) }
    if (host && host!==salvo)
      console.log('Se o IP mudou, atualize o destino dos logs nos CFGs das arenas.')
    return host ?? undefined
  }
}

async function configurar(perguntar,{lista=redes(),reconfigurar=false,publicar=false}={}) {
  if (!fs.existsSync(path.join(dados,banco))) throw Error('Banco ausente. Execute INSTALAR.cmd na pasta do pendrive.')
  const arquivo = path.join(dados,'pin.json')
  if (!fs.existsSync(arquivo)) {
    console.log('Primeiro uso. Guarde o PIN para entrar no painel. Os números ficam ocultos.')
    for (;;) {
      const pin = await perguntar('Crie um PIN de 4 números: ',true)
      if (/^\d{4}$/.test(pin) && pin===await perguntar('Confirme o PIN: ',true)) {
        fs.writeFileSync(arquivo,JSON.stringify(pinRecord(pin)),{flag:'wx'})
        break
      }
      console.log('Use os mesmos quatro números nos dois campos.')
    }
  }
  const draftPin = JSON.parse(fs.readFileSync(arquivo,'utf8'))
  const host=await escolherRede(perguntar,lista,reconfigurar)
  let token
  if (publicar) {
    console.log('\nAntes de publicar, feche outros painéis da edição.')
    token = await perguntar('Cole o token temporário do GitHub (oculto) ou Enter para ficar local: ',true)
    if (token && !/^github_pat_[A-Za-z0-9_]+$/.test(token))
      throw Error('Use um token de acesso refinado do GitHub para Faegod/EBCS ou abra sem publicação.')
  }
  return {host,draftPin,token}
}

async function escutar(servidor,porta,ip) {
  servidor.listen(porta,ip)
  try { await once(servidor,'listening') }
  catch(e) { throw Error('Não foi possível abrir '+ip+':'+porta+' ('+e.code+'). Confira a rede e se o painel já está aberto.') }
}

async function iniciar({host,draftPin,token},{portas=[8770,8771,8772],steamRequest,abrir=true,status}={}) {
  let sync,transmissao
  const {server,original,receiver}=service({
    db:path.join(dados,'ebcs.sqlite'),admins:{glacon:randomBytes(32).toString('base64url')},
    draftOwner:'glacon',draftPin,steamRequest,
    draftSync:status || (()=>sync && {...sync.status(),failure:sync.status().failure || transmissao.status().failure})
  })
  const lan=publicServer(original,'glacon')
  const encerrar=async()=>{
    sync?.stop()
    transmissao?.stop()
    for (const s of [receiver,lan,server]) if(s.listening) await new Promise(done=>s.close(done))
  }
  const conectar=async ip=>{
    try {
      await escutar(lan,portas[1],ip)
      await escutar(receiver,portas[2],ip)
    } catch(error) {
      if(lan.listening) await new Promise(done=>lan.close(done))
      throw error
    }
  }
  try {
    await escutar(server,portas[0],'127.0.0.1')
    if(host) await conectar(host)
  } catch(e) {
    if(!server.listening) server.close()
    await encerrar()
    throw e
  }
  if (abrir) {
    console.log('\nPainel     '+painel)
    if (host) {
      console.log('Jogadores  http://'+host+':8771/EBCS/draft.html')
      console.log('Logs CS2   http://'+host+':8772 • receptor ativo')
    } else console.log('Receptor desligado.')
    console.log('Para trocar a rede, encerre o painel e execute ABRIR.cmd --configurar.')
    const navegador=spawn(path.join(process.env.SystemRoot,'explorer.exe'),[painel],{detached:true,stdio:'ignore'})
    navegador.on('error',()=>console.log('Abra o endereço do painel no navegador.'))
    navegador.unref()
  }
  if (token) {
    // O token é usado só na sessão atual, sem executar gh auth login na máquina da LAN.
    process.env.GH_TOKEN=token
    process.env.GH_HOST='github.com'
    process.env.GH_PROMPT_DISABLED='1'
    process.env.GH_NO_UPDATE_NOTIFIER='1'
    process.env.GH_CONFIG_DIR=path.join(dados,'gh')
    process.chdir(path.join(__dirname,'bin'))
    process.env.PATH=process.cwd()+path.delimiter+process.env.PATH
    sync=publisher(original,'glacon')
    transmissao=livePublisher(original,'glacon',sync)
    console.log('Publicação solicitada. Confira a confirmação no painel.')
  } else if (abrir) console.log('Publicação no GitHub desativada.')
  return {server,lan,receiver,original,encerrar,conectar}
}

async function executar() {
  console.log('EBCS  |  BootCamp Natalino  |  Glacon')
  const args=process.argv.slice(2)
  if (args.some(arg=>!['--publicar','--configurar'].includes(arg)))
    throw Error('Uso: ABRIR.cmd [--configurar] [--publicar]')
  let oculto=false
  const output=new Writable({write(text,encoding,done){
    if(!oculto) process.stdout.write(text)
    done()
  }})
  const terminal=readline.createInterface({input:process.stdin,output,terminal:true,historySize:0})
  terminal.on('SIGINT',()=>process.exit(0))
  const perguntar=async(texto,senha=false)=>{
    oculto=senha
    if (senha) process.stdout.write(texto)
    const resposta=await terminal.question(senha?'':texto)
    if (senha) process.stdout.write('\n')
    return resposta.trim()
  }
  const opcoes=await configurar(perguntar,{
    reconfigurar:args.includes('--configurar'),publicar:args.includes('--publicar')
  }).finally(()=>terminal.close())
  const {encerrar}=await iniciar(opcoes)
  console.log('Mantenha esta janela aberta. Use Ctrl+C para encerrar.')
  process.once('SIGINT',()=>encerrar().then(()=>process.exit(0)))
}

if (require.main===module) executar().catch(e=>{
  console.error('Falha ao iniciar.',e.message)
  process.exit(1)
})
module.exports={iniciar,configurar,redes}
