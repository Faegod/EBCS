'use strict'
const {DatabaseSync} = require('node:sqlite')
const {mkdirSync} = require('node:fs')
const {join} = require('node:path')
const {homedir} = require('node:os')
const {criarAgente} = require('./engine.cjs')
require('../central-dados.js')
require('../ranking-data.js')

const players = globalThis.ebcsPublic.players
const perfis = new Map(players.map(p => [p.id, p.name]))
const steam = new Map(globalThis.EBCSSeason.links.map(link => [link.playerId, link]))
const pastaLocal = join(homedir(), '.ebcs', 'listas')

function inscricao({posicao, nick, convidado, playerId}) {
  const link = steam.get(playerId)
  return {
    posicao, nick, convidado, playerId,
    nomeCadastro: perfis.get(playerId) ?? null,
    avatar: link?.avatar ?? null,
    perfilSteam: link ? 'https://steamcommunity.com/profiles/' + link.steamId : null
  }
}

// Contrato de leitura do site. Não repassar o envelope de transporte nem o histórico.
function projetar({id, versao, atualizadoEm, formato, capacidade, descricao, data,
  inicio, fim, valorCentavos, premioCentavos, jogadores, reservas}) {
  return {
    id, versao, atualizadoEm, formato, capacidade, descricao, data, inicio, fim,
    valorCentavos, premioCentavos, local: 'Glacon', fuso: 'America/Sao_Paulo',
    vagas: capacidade - jogadores.length,
    jogadores: jogadores.map(inscricao), reservas: reservas.map(inscricao)
  }
}

function abrir({grupo, organizadores, apelidos = {}, pasta = pastaLocal}) {
  if (typeof grupo !== 'string' || !grupo.trim() || !Array.isArray(organizadores) ||
      !organizadores.length || organizadores.some(id => typeof id !== 'string' || !id.trim())) {
    throw new Error('Informe o grupo e os identificadores dos organizadores.')
  }
  if (!apelidos || typeof apelidos !== 'object' || Array.isArray(apelidos) ||
      Object.entries(apelidos).some(([nick, id]) => !nick.trim() || !perfis.has(id))) {
    throw new Error('Cada apelido deve indicar um ID numérico do cadastro da EBCS.')
  }
  mkdirSync(pasta, {recursive:true, mode:0o700})
  const db = new DatabaseSync(join(pasta, 'eventos.sqlite'))
  try {
    const agente = criarAgente(db, {grupo, organizadores, players, apelidos})
    return {
      receber: mensagem => agente.receber(mensagem),
      historico: id => agente.historico(id),
      eventos: () => ({schema:'ebcs-eventos-1', eventos:agente.listar().map(projetar)}),
      fechar: () => db.close()
    }
  } catch (erro) {
    db.close()
    throw erro
  }
}

module.exports = {abrir, pastaLocal}
