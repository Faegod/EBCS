'use strict'
const {DatabaseSync} = require('node:sqlite')
const {randomUUID} = require('node:crypto')
const {join} = require('node:path')
const {mkdirSync} = require('node:fs')
const {abrir} = require('./index.cjs')
const {check} = require('../live/input.cjs')

const inicial = {grupo:'simulacao-local', organizadores:['organizador'], apelidos:{}, pausado:false}
const identificador = s => typeof s === 'string' && s.trim() === s && s.length > 0 && s.length <= 180

function gestao(pasta) {
  mkdirSync(pasta, {recursive:true, mode:0o700})
  const db = new DatabaseSync(join(pasta, 'painel.sqlite'))
  db.exec(`CREATE TABLE IF NOT EXISTS preferencias (id INTEGER PRIMARY KEY, config TEXT);
    CREATE TABLE IF NOT EXISTS publicados (evento TEXT PRIMARY KEY)`)
  const salvo = db.prepare('SELECT config FROM preferencias WHERE id=1').get()
  let config = salvo ? JSON.parse(salvo.config) : inicial
  let agente = abrir({...config, pasta})
  const publicado = db.prepare('SELECT 1 FROM publicados WHERE evento=?')
  let atividade = null
  function configurar({grupo,organizadores,apelidos,pausado}) {
    check(identificador(grupo) && Array.isArray(organizadores) && organizadores.length &&
      organizadores.every(identificador), 'Informe o grupo e os organizadores.')
    check(typeof pausado === 'boolean' && apelidos && typeof apelidos === 'object' &&
      !Array.isArray(apelidos), 'Confira a pausa e os apelidos.')
    const nova = {grupo,organizadores:[...new Set(organizadores)],apelidos,pausado}
    let proximo
    try { proximo = abrir({...nova, pasta}) }
    catch (erro) {
      if (erro.code) throw erro
      check(false, erro.message)
    }
    try {
      db.prepare('INSERT OR REPLACE INTO preferencias VALUES (1,?)').run(JSON.stringify(nova))
    } catch (erro) {
      proximo.fechar()
      throw erro
    }
    agente.fechar()
    if (config.grupo !== grupo) atividade = null
    config = nova
    agente = proximo
  }
  function receber({id, grupo, autor, instante, texto}, corrigir = false) {
    check(!config.pausado, 'Sincronização pausada. Retome o agente para receber listas.',409)
    return agente.receber({id, grupo, autor, instante, texto, corrigir})
  }
  function executar(dados) {
    let resultado, historico
    if (dados !== undefined) {
      check(dados && typeof dados === 'object', 'Ação inválida.')
      const {acao,id,modo,texto,instante} = dados
      if (acao === 'configurar') configurar(dados)
      else if (acao === 'importar') {
        check(['abrir','copiar','corrigir'].includes(modo) && typeof texto === 'string' && texto.trim(),
          'Informe a lista completa e o tipo de importação.')
        const autor = modo === 'copiar' ? randomUUID() : config.organizadores[0]
        resultado = receber({id:randomUUID(),grupo:config.grupo,autor,texto,
          instante:instante || new Date().toISOString()}, modo === 'corrigir')
      } else if (acao === 'historico' || acao === 'publicar') {
        check(identificador(id), 'Evento inválido.')
        const evento = agente.eventos().eventos.find(e => e.id === id)
        check(evento, 'Evento não encontrado neste grupo.',404)
        if (acao === 'historico') historico = agente.historico(id)
        else {
          check(typeof dados.publicado === 'boolean','Selecione a visibilidade do evento.')
          check(evento.versao === dados.versao, 'A lista mudou. Atualize e confira a nova versão.',409)
          db.prepare(dados.publicado ? 'INSERT OR IGNORE INTO publicados VALUES (?)' :
            'DELETE FROM publicados WHERE evento=?').run(id)
        }
      } else check(false,'Ação desconhecida.')
    }
    const eventos = agente.eventos().eventos.map(e => ({...e,publicado:!!publicado.get(e.id)}))
    return {config,eventos,resultado,historico,atividade}
  }
  return {
    executar,
    receber(mensagem) {
      const {status,motivo} = receber(mensagem)
      if (status !== 'ignorado') atividade = {status,motivo,instante:new Date().toISOString()}
      return {status,motivo}
    },
    publicos() {
      const dados = agente.eventos()
      dados.eventos = dados.eventos.filter(e => publicado.get(e.id))
      return dados
    },
    fechar() { agente.fechar(); db.close() }
  }
}
module.exports = {gestao}
