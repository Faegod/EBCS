'use strict'

const calendario = new Intl.DateTimeFormat('sv-SE', {timeZone: 'America/Sao_Paulo'})
const formatos = new Map([['quadrangular', 20], ['sextangular', 30]])
const rotulos = new Map([
  ['data','data'], ['horario','hora'], ['valor','valor'], ['inscricao','valor'],
  ['campeoes','premio'], ['premiacao','premio']
])

function validar(ok, motivo) {
  if (!ok) throw new RangeError(motivo)
}

function normalizar(valor) {
  return valor.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
}

function dataLocal(valor, instante) {
  const partes = valor.match(/^[\p{L}\s-]*\(?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\)?$/u)
  validar(partes, 'Data inválida.')
  const hoje = calendario.format(new Date(instante))
  const diaMes = partes[2].padStart(2,'0') + '-' + partes[1].padStart(2,'0')
  const ano = partes[3] ?? Number(hoje.slice(0,4)) + Number(diaMes < hoje.slice(5))
  const data = ano + '-' + diaMes
  const dia = new Date(data + 'T00:00:00Z')
  validar(Number.isFinite(dia.getTime()) && dia.toISOString().startsWith(data), 'Data inexistente.')
  return data
}

function intervalo(valor) {
  const partes = valor.match(/^(\d{1,2})(?:h|:(?=\d))(\d\d)?\s*(?:[aà]s?|[-–])\s*(\d{1,2})(?:h|:(?=\d))(\d\d)?$/i)
  validar(partes, 'Horário inválido.')
  function hora(h, m = '00') {
    validar(+h < 24 && +m < 60, 'Horário fora dos limites.')
    return h.padStart(2,'0') + ':' + m
  }
  const inicio = hora(partes[1], partes[2])
  const fim = hora(partes[3], partes[4])
  validar(inicio !== fim, 'Horários de início e término iguais.')
  return {inicio, fim}
}

function centavos(valor) {
  if (valor === undefined) return null
  const partes = valor.match(/^(?:R\$\s*)?(\d{1,8}|\d{1,3}(?:\.\d{3}){1,2})(?:[.,](\d{2}))?$/i)
  validar(partes, 'Valor monetário inválido.')
  return Number(partes[1].replaceAll('.','')) * 100 + Number(partes[2] ?? 0)
}

function inscricoes(linhas, limite) {
  const lista = []
  let anterior = 0
  for (const linha of linhas) {
    const item = linha.match(/^(\d{1,3})(?:\s*[.)\-:–]\s*|\s+|$)(.*)$/)
    const marcador = linha.match(/^[-•]\s*(.*)$/)
    validar(item || marcador, 'Linha de inscrição não reconhecida.')
    const posicao = item ? Number(item[1]) : anterior + 1
    validar(posicao > anterior && posicao <= limite, 'Posição repetida, fora de ordem ou acima do limite.')
    anterior = posicao
    const nome = (item ? item[2] : marcador[1]).trim()
    if (!nome) continue
    const sufixo = /\s*\(\s*convidad[oa]\s*\)$/i
    const nick = nome.replace(sufixo, '').trim()
    validar(nick.length && nick.length <= 80, 'Nick vazio ou longo demais.')
    lista.push({posicao, nick, convidado: sufixo.test(nome)})
  }
  return lista
}

function interpretar(texto, instante) {
  const linhas = texto.split(/\r?\n/).map(l => l.replace(/[\u200e\u200f]/g,'').trim()
    .replace(/^\*(.*)\*$/, '$1').trim()).filter(Boolean)
  if (!linhas.length) return null
  const formato = normalizar(linhas[0]).replace(/[^\p{L}\d]/gu, '')
  const capacidade = formatos.get(formato)
  const titulares = linhas.findIndex(l => /^jogadores\s*:?$/i.test(l.replaceAll('*','')))
  if (!capacidade || titulares < 1) return null
  const campos = new Map()
  const descricao = []
  for (const linha of linhas.slice(1, titulares)) {
    const rotulo = linha.replaceAll('*','').match(/^[^\p{L}\d]*([\p{L}]+)\s*:\s*(.*)$/u)
    const chave = rotulo && rotulos.get(normalizar(rotulo[1]).normalize('NFD').replace(/\p{M}/gu, ''))
    if (!chave) {
      validar(!campos.size && descricao.length < 3 && linha.length <= 160, 'Cabeçalho inesperado.')
      descricao.push(linha)
      continue
    }
    validar(!campos.has(chave), 'Campo repetido no cabeçalho.')
    campos.set(chave, rotulo[2])
  }
  validar(campos.has('data') && campos.has('hora'), 'Data e horário são obrigatórios.')
  const banco = linhas.findIndex(l => /^reservas?\s*:?$/i.test(l.replaceAll('*','')))
  validar(banco === -1 || banco > titulares, 'Reservas fora de ordem.')
  return {
    formato, capacidade, descricao: descricao.join('\n'),
    data: dataLocal(campos.get('data'), instante),
    ...intervalo(campos.get('hora')),
    valorCentavos: centavos(campos.get('valor')),
    premioCentavos: centavos(campos.get('premio')),
    jogadores: inscricoes(linhas.slice(titulares + 1, banco < 0 ? undefined : banco), capacidade),
    reservas: banco < 0 ? [] : inscricoes(linhas.slice(banco + 1), 999)
  }
}

module.exports = {interpretar, normalizar}
