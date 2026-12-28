'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const {conferir}=require('./conferir-times.cjs')

function consulta(raiz) {
  const db=new DatabaseSync(path.join(raiz,'dados','ebcs.sqlite.original.sqlite'),{readOnly:true})
  let arenas
  try {
    db.exec('PRAGMA busy_timeout=2000; BEGIN')
    arenas=conferir(db,path.join(raiz,'app','live'))
  } finally { db.close() }
  if(!arenas.length) throw Error('Sem arenas da primeira rodada.')
  const base=path.join(raiz,'recuperacao')
  fs.mkdirSync(base,{recursive:true})
  const pasta=fs.mkdtempSync(path.join(base,'conferencia-'))
  const texto=arenas.map(({arena,log,relatorio,id,ok},i)=>{
    const nome=/^Arena [123]$/.test(arena) && arenas.filter(a=>a.arena===arena).length===1 ?
      arena.replace(' ','-') : 'Registro-'+(i+1)
    if(log) fs.writeFileSync(path.join(pasta,nome+'.log'),log,{flag:'wx'})
    const repetido=id && arenas.some((a,j)=>i!==j && a.id===id)
    const acao=repetido ? 'Confronto em mais de uma arena. Não importe.' :
      ok && id && log ? 'Verifique a prévia no Jogo '+id+'.' : 'Não importe sem conferir.'
    return [nome+(log ? '.log' : ' (sem arquivo)'),relatorio,acao].join('\n')
  }).join('\n\n')
  const guia=[
    'EBCS Glacon | 1ª rodada | Conferência em modo de leitura',
    texto,
    'Nenhum vínculo, placar ou cadastro foi alterado.',
    'Se os jogos ainda estiverem em andamento, repita a consulta ao fim do mapa.',
    'Os arquivos são privados. Não envie os logs ou o banco para grupos ou para o site.',
    'O nome Arena-N.log indica a origem, sem presumir o confronto.',
    'Só importe se os jogadores, os lados e o placar final conferirem com o servidor.',
    'Em Jogos, abra o confronto correto, escolha Importar log do CS2 e depois Analisar log.',
    'Confirmar importação substitui a súmula inteira. Preserve as súmulas que já estiverem corretas.',
    'Confira o campo Arena em separado. Se houver divergência, preserve o log original do servidor.'
  ].join('\n\n')
  fs.writeFileSync(path.join(pasta,'CONFERENCIA.txt'),guia,{flag:'wx'})
  return {texto,pasta}
}

if(require.main===module) {
  console.log('EBCS | Primeira rodada | Somente leitura\n')
  try {
    const {texto,pasta}=consulta(path.join(process.env.LOCALAPPDATA,'EBCS-Glacon'))
    console.log(texto)
    console.log('\nNenhuma alteração no painel. Rode novamente ao fim das partidas.')
    console.log('Pasta privada: %LOCALAPPDATA%\\EBCS-Glacon\\recuperacao\\'+path.basename(pasta))
  } catch(e) {
    console.error('Falha na conferência. Confira a instalação, o banco e a extração do ZIP.',e.code || '')
    process.exitCode=1
  }
}
module.exports={consulta}
