'use strict'
const {randomBytes,scryptSync,timingSafeEqual}=require('node:crypto')
const {hash,check}=require('./input.cjs')

function pinRecord(pin) {
  check(typeof pin==='string' && /^\d{4}$/.test(pin),'Use quatro dígitos no PIN do Draft.')
  const salt=randomBytes(16).toString('hex')
  return {salt,digest:scryptSync(pin,salt,32).toString('hex')}
}

// A sessão autoriza apenas o Draft. O painel e o Live Control não compartilham tokens.
function access({salt,digest},now=Date.now) {
  check(/^[a-f0-9]{32}$/.test(salt) && /^[a-f0-9]{64}$/.test(digest),'Configuração inválida do PIN do Draft.')
  const expected=Buffer.from(digest,'hex')
  const sessions=new Map()
  let attempts=[]
  function login(pin,client) {
    const at=now()
    attempts=attempts.filter(a=>at-a.at<60000)
    check(attempts.length<25 && attempts.filter(a=>a.client===client).length<5,
      'Muitas tentativas. Aguarde um minuto antes de tentar novamente.',429)
    attempts.push({at,client})
    check(typeof pin==='string' && /^\d{4}$/.test(pin) && timingSafeEqual(expected,scryptSync(pin,salt,32)),
      'PIN incorreto.',401)
    attempts=attempts.filter(a=>a.client!==client)
    for(const [id,expires] of sessions) if(expires<=at) sessions.delete(id)
    if(sessions.size>=32) sessions.delete(sessions.keys().next().value)
    const token=randomBytes(32).toString('base64url')
    sessions.set(hash(token),at+8*3600000)
    return token
  }
  function valid(token) {
    return (sessions.get(hash(token))??0)>now()
  }
  return {login,valid,logout:token=>sessions.delete(hash(token))}
}

module.exports={pinRecord,access}
