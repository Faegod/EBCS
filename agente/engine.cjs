'use strict'

const {createHash, randomUUID} = require('node:crypto')
const {isDeepStrictEqual: iguais} = require('node:util')
const {interpretar, normalizar} = require('./parser.cjs')

const hash = valor => createHash('sha256').update(valor).digest('hex')
const identificador = valor => typeof valor === 'string' && valor.trim().length > 0
const ignorar = motivo => ({status:'ignorado', motivo})
const revisar = motivo => ({status:'revisao', motivo})

function diretorio(players, apelidos) {
  const porNome = new Map()
  const ids = new Set()
  for (const {id, name, aliases = []} of players) {
    ids.add(id)
    for (const nome of [name, ...aliases]) {
      const chave = normalizar(nome)
      // Um apelido compartilhado não prova identidade.
      const ambiguo = porNome.has(chave) && porNome.get(chave) !== id
      porNome.set(chave, ambiguo ? null : id)
    }
  }
  for (const [nome, id] of Object.entries(apelidos)) {
    if (!ids.has(id) || !identificador(nome)) throw new TypeError('Apelido ou ID de jogador inválido.')
    porNome.set(normalizar(nome), id)
  }
  return porNome
}

function vincular(dados, porNome) {
  const nomes = new Set()
  const ids = new Set()
  for (const inscrito of [...dados.jogadores, ...dados.reservas]) {
    const chave = normalizar(inscrito.nick)
    const id = porNome.get(chave) ?? null
    if (nomes.has(chave) || ids.has(id)) throw new RangeError('Inscrição duplicada na lista.')
    nomes.add(chave)
    if (id !== null) ids.add(id)
    inscrito.playerId = id
  }
}

function preservaLista(anterior, nova) {
  return anterior.every(item => nova.some(outro => item.posicao === outro.posicao &&
    normalizar(item.nick) === normalizar(outro.nick) && item.convidado === outro.convidado))
}

function identidades({jogadores, reservas}) {
  const chaves = new Set()
  for (const {nick, playerId} of [...jogadores, ...reservas]) {
    chaves.add(normalizar(nick))
    if (playerId !== null) chaves.add(playerId)
  }
  return chaves
}

function criarAgente(db, {grupo, organizadores, players = [], apelidos = {}}) {
  if (!identificador(grupo) || !Array.isArray(organizadores) || !organizadores.length ||
      !organizadores.every(identificador)) throw new TypeError('Informe o grupo e os organizadores.')
  const permitidos = new Set(organizadores)
  const escopo = hash(grupo)
  const porNome = diretorio(players, apelidos)
  db.exec(`
    CREATE TABLE IF NOT EXISTS agente_versoes (
      escopo TEXT NOT NULL, abertura TEXT NOT NULL, evento TEXT NOT NULL,
      versao INTEGER NOT NULL, dados TEXT NOT NULL,
      PRIMARY KEY (escopo, abertura, versao)
    );
    CREATE TABLE IF NOT EXISTS agente_mensagens (
      escopo TEXT NOT NULL, chave TEXT NOT NULL, PRIMARY KEY (escopo, chave)
    );
  `)
  const registrar = db.prepare('INSERT OR IGNORE INTO agente_mensagens VALUES (?, ?)')
  const ultima = db.prepare(`SELECT dados FROM agente_versoes WHERE escopo=? AND abertura=?
    ORDER BY versao DESC LIMIT 1`)
  const salvar = db.prepare('INSERT INTO agente_versoes VALUES (?, ?, ?, ?, ?)')
  const vigentes = db.prepare(`SELECT dados FROM agente_versoes WHERE escopo=?
    AND (abertura,versao) IN (SELECT abertura, MAX(versao) FROM agente_versoes WHERE escopo=?
      GROUP BY abertura) ORDER BY abertura`)
  const versoes = db.prepare('SELECT dados FROM agente_versoes WHERE escopo=? AND evento=? ORDER BY versao')

  function aplicar(id, instante, organizador, corrigir, dados) {
    const abertura = dados.data + 'T' + dados.inicio
    const linha = ultima.get(escopo, abertura)
    if (!linha && !organizador) return ignorar('Apenas organizadores abrem eventos.')
    if (!registrar.run(escopo, hash(id)).changes) return ignorar('Mensagem já processada.')
    const anterior = linha ? JSON.parse(linha.dados) : null
    if (anterior) {
      if (Date.parse(instante) < Date.parse(anterior.atualizadoEm)) return ignorar('Mensagem antiga.')
      const {id, versao, atualizadoEm, ...conteudo} = anterior
      if (iguais(conteudo, dados)) return ignorar('Lista sem alterações.')
      const {jogadores, reservas, ...cabecalho} = conteudo
      const {jogadores: novos, reservas: novosReservas, ...novoCabecalho} = dados
      if (!organizador && !iguais(cabecalho, novoCabecalho)) return revisar('Alteração do evento exige organizador.')
      const autorizado = organizador && corrigir === true
      if (!autorizado && (!preservaLista(jogadores, novos) || !preservaLista(reservas, novosReservas))) {
        return revisar('Conflito de listas. Um organizador deve confirmar a correção.')
      }
      if (!autorizado && anterior.versao > 1) {
        const atuais = identidades(anterior)
        const inclusoes = [...identidades(dados)].filter(chave => !atuais.has(chave))
        for (const linha of versoes.iterate(escopo, anterior.id)) {
          const passadas = identidades(JSON.parse(linha.dados))
          if (inclusoes.some(chave => passadas.has(chave))) {
            return revisar('Retorno de inscrição removida exige confirmação do organizador.')
          }
        }
      }
    }
    const evento = {
      id: anterior?.id ?? randomUUID(), versao: (anterior?.versao ?? 0) + 1,
      atualizadoEm: instante, ...dados
    }
    salvar.run(escopo, abertura, evento.id, evento.versao, JSON.stringify(evento))
    return {status: anterior ? 'atualizado' : 'criado', evento}
  }

  function receber({id, grupo: origem, autor, instante, texto, corrigir = false}) {
    if (grupo !== origem) return ignorar('Grupo não monitorado.')
    if (![id, autor, texto, instante].every(identificador) || texto.length > 16000 ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(instante) ||
        !Number.isFinite(Date.parse(instante))) return ignorar('Mensagem inválida.')
    let dados
    try {
      dados = interpretar(texto, instante)
      if (!dados) return ignorar('Mensagem sem lista.')
      vincular(dados, porNome)
    } catch (erro) {
      if (erro instanceof RangeError) return revisar(erro.message)
      throw erro
    }
    // A deduplicação e a comparação precisam enxergar a mesma versão.
    db.exec('BEGIN IMMEDIATE')
    try {
      const resultado = aplicar(id, instante, permitidos.has(autor), corrigir, dados)
      db.exec('COMMIT')
      return resultado
    } catch (erro) {
      db.exec('ROLLBACK')
      throw erro
    }
  }
  const ler = linha => JSON.parse(linha.dados)
  return {
    receber,
    listar: () => vigentes.all(escopo, escopo).map(ler),
    historico: eventoId => versoes.all(escopo, eventoId).map(ler)
  }
}

module.exports = {criarAgente}
