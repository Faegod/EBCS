'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {mkdtempSync, rmSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const {execFileSync} = require('node:child_process')
const {abrir} = require('../agente/index.cjs')

function preparar(t) {
  const pasta = mkdtempSync(join(tmpdir(), 'ebcs-test-'))
  const config = {pasta, grupo:'grupo-privado', organizadores:['admin-privado'], apelidos:{'óculos 👓':0}}
  let agente = abrir(config)
  t.after(() => {
    agente.fechar()
    rmSync(pasta, {recursive:true, force:true})
  })
  let seq = 0
  return {
    enviar(texto, dados = {}) {
      seq++
      return agente.receber({id:'mensagem-' + seq, grupo:config.grupo, autor:'admin-privado',
        instante:`2026-10-12T14:00:${String(seq).padStart(2,'0')}-03:00`, texto, ...dados})
    },
    reiniciar() { agente.fechar(); agente = abrir(config) },
    site: () => agente.eventos(),
    historico: id => agente.historico(id)
  }
}

const lista = (nomes, reservas = '') => `*Q U A D R A N G U L A R*
Valendo aptidão ao DRAFT OUTUBRO

🗓️ Data: Quinta-feira (15/10)
⏰ Horário: 19h às 00h
💰 Valor: R$ 57,00
🏆 Campeões: R$ 300.00

JOGADORES:

${nomes}

Reservas
${reservas}`
const jogador = {autor:'participante'}

test('CLI importa texto, atualiza por outra execução e consulta as versões locais', t => {
  const pasta = mkdtempSync(join(tmpdir(), 'ebcs-cli-'))
  t.after(() => rmSync(pasta, {recursive:true, force:true}))
  const executar = (args, input) => JSON.parse(execFileSync(process.execPath,
    [join(__dirname,'../agente/cli.cjs'), ...args], {
      env:{...process.env, HOME:pasta, USERPROFILE:pasta}, input, encoding:'utf8'
    }))
  const {evento} = executar(['abrir','-','2026-10-12T14:00:00-03:00'], lista('1 Blow'))
  executar(['copiar','-','2026-10-12T14:01:00-03:00'], lista('1 Blow\n2 Fae','1 reserva_a'))
  assert.equal(executar(['eventos']).eventos[0].vagas,18)
  assert.equal(executar(['historico',evento.id]).length,2)
})

test('Lê o padrão da foto, preserva vagas, convidados e vínculos do cadastro', t => {
  const a = preparar(t)
  const texto = lista('1 Blow\n2 óculos 👓\n3\n4 Premium\n5 sem_cadastro_01 ( convidado )', '1 reserva_a\n2 reserva_b')
  assert.equal(a.enviar(texto.replaceAll('\n','\r\n')).status, 'criado')
  const site = a.site()
  const [e] = site.eventos
  assert.equal(site.schema, 'ebcs-eventos-1')
  assert.deepEqual([e.data,e.inicio,e.fim], ['2026-10-15','19:00','00:00'])
  assert.deepEqual([e.formato,e.capacidade,e.vagas], ['quadrangular',20,16])
  assert.deepEqual([e.valorCentavos,e.premioCentavos], [5700,30000])
  assert.equal(e.descricao, 'Valendo aptidão ao DRAFT OUTUBRO')
  assert.deepEqual(e.jogadores.map(p => p.posicao), [1,2,4,5])
  assert.deepEqual(e.jogadores.map(p => p.playerId), [2,0,47,null])
  assert.match(e.jogadores[2].perfilSteam, /^https:\/\/steamcommunity\.com\/profiles\/\d+$/)
  assert.equal(e.jogadores[3].convidado, true)
  assert.deepEqual(e.reservas.map(p => p.nick), ['reserva_a','reserva_b'])
  assert.doesNotMatch(JSON.stringify(site), /grupo-privado|admin-privado|mensagem-1/)
})

test('Ignora conversa e grupo externo e restringe abertura e mudanças ao organizador', t => {
  const a = preparar(t)
  const texto = lista('1 Blow')
  a.enviar('alguém vai hoje?')
  a.enviar(texto, {grupo:'outro'})
  a.enviar(texto, jogador)
  assert.deepEqual(a.site().eventos, [])
  a.enviar(texto)
  a.enviar(texto.replace('57,00','10,00'), jogador)
  a.enviar(lista('1 Blow\n2 blow'), jogador)
  const [e] = a.site().eventos
  assert.equal(e.valorCentavos,5700)
  assert.equal(e.versao,1)
})

test('Reinício mantém o histórico e impede reentrega, cópia conflitante e perda de reservas', t => {
  const a = preparar(t)
  const inicial = lista('1 Blow')
  const nova = lista('1 Blow\n2 Fae', '1 reserva_a')
  const {evento} = a.enviar(inicial)
  assert.equal(a.enviar(nova,jogador).status,'atualizado')
  a.reiniciar()
  a.enviar(inicial, {id:'mensagem-1'})
  a.enviar(nova,jogador)
  a.enviar(lista('1 Blow\n2 Slip'),jogador)
  a.enviar(lista('1 Blow\n2 Fae'),jogador)
  a.enviar(inicial, {instante:'2026-10-12T13:00:00-03:00'})
  assert.equal(a.historico(evento.id).length,2)
  assert.equal(a.site().eventos[0].reservas.length,1)
  const correcao = lista('1 Fae', '1 reserva_a')
  assert.equal(a.enviar(correcao).status,'revisao')
  assert.equal(a.enviar(correcao,{...jogador,corrigir:true}).status,'revisao')
  assert.equal(a.enviar(correcao,{corrigir:true}).status,'atualizado')
  assert.equal(a.enviar(lista('1 Blow\n2 Fae\n3 Slip','1 reserva_a'),jogador).status,'revisao')
  assert.deepEqual(a.historico(evento.id).map(e => e.jogadores.length),[1,2,1])
})

test('Uma cópia antiga não reinscreve alguém que saiu da última posição', t => {
  const a = preparar(t)
  a.enviar(lista('1 Fae\n2 Blow'))
  a.enviar(lista('1 Fae'), {corrigir:true})
  assert.equal(a.enviar(lista('1 Fae\n2 Blow\n3 Slip'),jogador).status,'revisao')
  assert.equal(a.enviar(lista('1 Fae\n2 Slip'),jogador).status,'atualizado')
})

test('Separa eventos, respeita 30 vagas, datas inválidas e a virada de ano em Brasília', t => {
  const a = preparar(t)
  a.enviar(lista('1 Fae').replace('15/10','31/02'))
  assert.equal(a.site().eventos.length,0)
  a.enviar(lista('1 Fae'))
  const sexta = lista('1 Fae\n30 Slip').replace('Q U A D R A N G U L A R','SEXTANGULAR')
    .replace('Quinta-feira (15/10)','(01/01)')
  a.enviar(sexta, {instante:'2026-12-31T22:10:00-03:00'})
  const eventos = a.site().eventos
  assert.equal(eventos.length,2)
  const e = eventos.find(e => e.formato === 'sextangular')
  assert.deepEqual([e.data,e.capacidade,e.vagas], ['2027-01-01',30,28])
})
