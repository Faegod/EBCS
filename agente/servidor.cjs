'use strict'
const {service} = require('../live/server.cjs')
const {pastaLocal} = require('./index.cjs')
const {join} = require('node:path')
const {mkdirSync} = require('node:fs')
mkdirSync(pastaLocal,{recursive:true,mode:0o700})
const admins = process.env.EBCS_ADMINS ? JSON.parse(process.env.EBCS_ADMINS) : undefined
const {server} = service({
  db:join(pastaLocal,'prototipo.sqlite'), admins, pastaListas:join(pastaLocal,'painel'),
  prototipo:true, chaveBot:process.env.EBCS_BOT_KEY
})
server.listen(Number(process.env.PORT || 8765),'127.0.0.1',() => {
  console.log('EBCS local em http://127.0.0.1:'+server.address().port+'/EBCS/')
})
for (const sinal of ['SIGTERM','SIGINT']) process.once(sinal,()=>server.close())
