'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {mkdtempSync,rmSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const {once} = require('node:events')
const {service} = require('../live/server.cjs')

test('Conector silencioso, revisão, publicação, pausa e persistência por grupo', async t => {
  const pastaListas = mkdtempSync(join(tmpdir(),'ebcs-http-'))
  const admin = crypto.randomUUID(), bot = crypto.randomUUID()
  let server, origem
  async function iniciar() {
    server = service({db:':memory:',admins:{qa:admin},pastaListas,chaveBot:bot}).server
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    origem = 'http://127.0.0.1:'+server.address().port
  }
  const parar = () => new Promise(resolve => server.close(resolve))
  t.after(async () => {
    await parar()
    rmSync(pastaListas,{recursive:true,force:true})
  })
  await iniciar()
  async function api(rota, chave, corpo, esperado = 200) {
    const res = await fetch(origem+'/api/listas/'+rota, {
      method:corpo ? 'POST' : 'GET', body:JSON.stringify(corpo),
      headers:{'Content-Type':'application/json',...(chave && {Authorization:'Bearer '+chave})}
    })
    const dados = await res.json()
    assert.equal(res.status,esperado,dados.error)
    return dados
  }
  await api('admin',bot,undefined,401)
  await api('sessao',null,{usuario:'admin',senha:'admin'},403)
  const config = {acao:'configurar',grupo:'grupo-privado',organizadores:['organizador-privado'],
    apelidos:{'nick-local':0},pausado:false}
  await api('admin',admin,config)
  const mensagem = {id:'id-privado',autor:config.organizadores[0],grupo:config.grupo,
    instante:'2026-10-14T12:00:00-03:00',texto:'SEXTANGULAR\nData: 15/10\nHorário: 19h às 00h\nJogadores\n1 nick-local'}
  await api('receber',admin,mensagem,401)
  assert.equal((await api('receber',bot,{...mensagem,autor:'participante'})).status,'ignorado')
  assert.equal((await api('receber',bot,mensagem)).status,'criado')
  assert.equal((await api('receber',bot,mensagem)).status,'ignorado')
  assert.deepEqual((await api('eventos')).eventos,[])
  const [evento] = (await api('admin',admin)).eventos
  const publicar = {acao:'publicar',id:evento.id,versao:1,publicado:true}
  await api('admin',admin,publicar)
  const copia = {...mensagem,id:'copia',autor:'participante',texto:mensagem.texto+'\n2 Slip\nReservas\n1 Blow'}
  assert.equal((await api('receber',bot,copia)).status,'atualizado')
  await api('admin',admin,publicar,409)
  assert.equal((await api('receber',bot,{...mensagem,id:'outra',corrigir:true})).status,'revisao')
  assert.equal((await api('admin',admin)).atividade.status,'revisao')
  await api('admin',admin,{...config,pausado:true})
  await parar()
  await iniciar()
  await api('receber',bot,copia,409)
  const publico = await api('eventos')
  assert.doesNotMatch(JSON.stringify(publico),/privado|organizadores|apelidos|atividade/)
  assert.equal(publico.eventos[0].jogadores[0].playerId,0)
  assert.equal(publico.eventos[0].vagas,28)
  assert.equal(publico.eventos[0].reservas.length,1)
  assert.equal((await api('admin',admin,{acao:'historico',id:evento.id})).historico.length,2)
  await api('admin',admin,{...config,grupo:'outro'})
  assert.deepEqual((await api('eventos')).eventos,[])
  await api('admin',admin,config)
  await api('admin',admin,{...publicar,versao:2,publicado:false})
  assert.deepEqual((await api('eventos')).eventos,[])
})
