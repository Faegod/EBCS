'use strict'
// Emissor exclusivo de teste. Não usa credenciais de administrador.
const fs=require('node:fs')
const {setTimeout:wait}=require('node:timers/promises')
const {origin,clean,check}=require('../live/input.cjs')

async function sendLog(file,base,token,interval=100,mode='demonstracao') {
  check(['original','demonstracao'].includes(mode),'EBCS_MODO precisa ser original ou demonstracao')
  const url=origin(base)+(mode==='original'?'/api/original':'/api')+'/cs2/ingest/'+token
  check(/^[\w-]{43}$/.test(token),'Defina EBCS_TOKEN com a credencial de uma arena sandbox')
  check(Number.isInteger(interval) && interval>=0,'Intervalo inválido')
  check(file && /\.log$/i.test(file) && fs.statSync(file).size<=16*1024*1024,'Informe um .log de até 16 MiB')
  const lines=clean(fs.readFileSync(file,'utf8')).split('\n')
  let accepted=0, duplicates=0
  for(let i=0;i<lines.length;i+=100) {
    const body=lines.slice(i,i+100).join('\n')+'\n'
    const response=await fetch(url,{method:'POST',redirect:'error',body,
      headers:{'Content-Type':'text/plain; charset=utf-8','X-EBCS-Fixture':'sandbox'},
      signal:AbortSignal.timeout(15000)})
    check(response.ok,'HTTP '+response.status+' no lote '+(1+i/100)+'. Confira credencial, origem e modo sandbox.')
    if((await response.json()).duplicate) duplicates++
    else accepted++
    if(interval) await wait(interval)
  }
  return {accepted,duplicates}
}
if(require.main===module) {
  const env=process.env
  sendLog(process.argv[2],env.EBCS_API,env.EBCS_TOKEN,Number(env.EBCS_INTERVAL_MS ?? 100),env.EBCS_MODO)
    .then(console.log).catch(error=>{
      console.error(error.status ? error.message : 'Verifique o arquivo, a origem da API e a conexão')
      process.exitCode=1
    })
}
module.exports={sendLog}
