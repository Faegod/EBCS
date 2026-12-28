'use strict'
const {randomUUID} = require('node:crypto')
const {readFileSync, existsSync} = require('node:fs')
const {join} = require('node:path')
const {abrir, pastaLocal} = require('./index.cjs')

const ajuda = `Agente silencioso da EBCS • simulação local
  node agente/cli.cjs abrir arquivo.txt [instante ISO]      Simula o organizador
  node agente/cli.cjs corrigir arquivo.txt [instante ISO]   Autoriza substituir a lista
  node agente/cli.cjs copiar arquivo.txt [instante ISO]     Simula a cópia de um jogador
  node agente/cli.cjs eventos                               Mostra o JSON para o site
  node agente/cli.cjs historico ID                          Mostra as versões aceitas
Use - para ler a lista em UTF-8 pela entrada padrão.
Dados locais em ${pastaLocal}`

function executar([comando, argumento, instante = new Date().toISOString()]) {
  if (!comando || comando === '--help') return console.log(ajuda)
  if (!['abrir', 'corrigir', 'copiar', 'eventos', 'historico'].includes(comando) ||
      (comando !== 'eventos' && !argumento)) throw new Error(ajuda)
  const arquivo = join(pastaLocal, 'apelidos.json')
  const apelidos = existsSync(arquivo) ? JSON.parse(readFileSync(arquivo,'utf8').replace(/^\uFEFF/,'')) : {}
  const grupo = 'simulacao-local'
  const agente = abrir({grupo, organizadores:['organizador'], apelidos})
  try {
    let resultado
    if (comando === 'eventos') resultado = agente.eventos()
    else if (comando === 'historico') resultado = agente.historico(argumento)
    else {
      if (!/(Z|[+-]\d\d:\d\d)$/.test(instante) || !Number.isFinite(Date.parse(instante))) {
        throw new Error('Use um instante ISO com fuso, como 2026-10-12T16:00:00-03:00.')
      }
      const texto = readFileSync(argumento === '-' ? 0 : argumento, 'utf8').replace(/^\uFEFF/,'')
      resultado = agente.receber({id:randomUUID(), grupo, instante, texto,
        corrigir: comando === 'corrigir',
        autor: comando === 'copiar' ? 'participante' : 'organizador'})
    }
    console.log(JSON.stringify(resultado, null, 2))
  } finally {
    agente.fechar()
  }
}

try {
  executar(process.argv.slice(2))
} catch (erro) {
  console.error(erro instanceof SyntaxError ? 'Confira o JSON de apelidos.' : erro.message)
  process.exitCode = 1
}
