'use strict'
// Ponto de entrada exclusivo da cópia portátil. Sem publicador ou listeners da LAN.
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const {once}=require('node:events')
const {service}=require('./live/server.cjs')

async function iniciar({draftPin},{steamRequest}={}) {
  const {server,original}=service({
    db:path.join(__dirname,'..','dados','ebcs.sqlite'),
    admins:{glacon:randomUUID()},draftOwner:'glacon',draftPin,draftPreview:true,steamRequest
  })
  try {
    server.listen(18770,'127.0.0.1')
    await once(server,'listening')
  } catch(error) {
    server.close()
    throw error
  }
  return {original,encerrar:()=>new Promise(resolve=>server.close(resolve))}
}

module.exports={iniciar,redes:()=>[],isolado:true}
