'use strict'
// Controle só em loopback, com um servidor separado de leitura para os celulares.
const fs = require('node:fs')
const path = require('node:path')
const {homedir,networkInterfaces} = require('node:os')
const {randomBytes} = require('node:crypto')
const {service,publicServer} = require('../live/server.cjs')
const {pinRecord} = require('../live/draft-access.cjs')
const {publisher,livePublisher} = require('../live/draft-publish.cjs')

const dir = path.join(homedir(),'.ebcs','draft')
fs.mkdirSync(dir,{recursive:true,mode:0o700})
const file=path.join(dir,'pin.json')
if (process.env.EBCS_DRAFT_PIN) {
  fs.writeFileSync(file,JSON.stringify(pinRecord(process.env.EBCS_DRAFT_PIN)),{mode:0o600})
  delete process.env.EBCS_DRAFT_PIN
}
if(!fs.existsSync(file)) throw Error('Defina EBCS_DRAFT_PIN com quatro dígitos na primeira inicialização.')
const draftPin=JSON.parse(fs.readFileSync(file,'utf8'))
const liveKey=randomBytes(32).toString('base64url')
let sync,transmission
const {server,original,receiver} = service({db:path.join(dir,'ebcs.sqlite'),admins:{glacon:liveKey},
  draftOwner:'glacon',draftPin,draftSync:()=>sync && {...sync.status(),failure:sync.status().failure || transmission.status().failure}})
const lan=publicServer(original,'glacon')
const addresses=Object.values(networkInterfaces()).flat().filter(a=>a.family==='IPv4' && !a.internal &&
  /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)).map(a=>a.address)
const host=process.env.EBCS_DRAFT_LAN??addresses[0]
server.on('error',error=>{
  if (error.code!=='EADDRINUSE') throw error
  console.error('A porta local 8770 já está em uso. Confira se o painel do Draft está aberto.')
  server.close()
  process.exitCode=1
})
server.listen(8770,'127.0.0.1',()=>{
  if(fs.existsSync(path.join(dir,'publicar-pages'))) {
    sync=publisher(original,'glacon')
    transmission=livePublisher(original,'glacon',sync)
    server.once('close',sync.stop)
    server.once('close',transmission.stop)
  }
  const keyFile=path.join(fs.mkdtempSync(path.join(dir,'sessao-')),'chave.txt')
  fs.writeFileSync(keyFile,liveKey,{mode:0o600,flag:'wx'})
  console.log('Chave exclusiva do Live Control:',keyFile)
  process.once('exit',()=>{
    fs.rmSync(keyFile,{force:true})
    fs.rmdirSync(path.dirname(keyFile))
  })
  console.log('Painel com PIN em http://127.0.0.1:8770/EBCS/draft-admin.html')
  console.log('Página pública em http://127.0.0.1:8770/EBCS/draft.html')
  if(addresses.includes(host)) {
    lan.on('error',e=>console.error('Rede local indisponível:',e.code))
    lan.listen(8771,host,()=>console.log('Compartilhe na rede local: http://'+host+':8771/EBCS/draft.html'))
    if(process.env.EBCS_DRAFT_INGEST==='1') {
      receiver.on('error',e=>console.error('Receptor de logs indisponível:',e.code))
      receiver.listen(8772,host,()=>console.log('Receptor de logs das arenas cadastradas: http://'+host+':8772'))
    }
  } else console.log('Acesso pela LAN desativado ou sem endereço privado.')
  console.log('Use Ctrl+C para encerrar.')
})
for (const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>{
  if(receiver.listening) receiver.close()
  if(lan.listening) lan.close(()=>server.close())
  else server.close()
})
