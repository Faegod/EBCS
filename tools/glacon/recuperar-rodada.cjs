'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const {extrair}=require('./extrair-logs.cjs')

function recuperar(raiz) {
  const db=new DatabaseSync(path.join(raiz,'dados','ebcs.sqlite.original.sqlite'),{readOnly:true})
  let jogos
  try {
    db.exec('PRAGMA busy_timeout=2000; BEGIN')
    jogos=extrair(db,path.join(raiz,'app','live'))
  } finally { db.close() }
  const destino=path.join(raiz,'recuperacao')
  fs.mkdirSync(destino,{recursive:true})
  const pasta=fs.mkdtempSync(path.join(destino,'rodada-1-'))
  const pares=['','GZK-JNT','PREMIUM-WOLF','LANDIN-AGR']
  const resumo=jogos.map(({id,arena,log,ok,aviso})=>{
    const nome='Jogo-'+id+'-'+pares[id]+'-'+arena.replace(' ','-')+(ok ? '' : '-REVISAR')+'.log'
    if(log) fs.writeFileSync(path.join(pasta,nome),log,{flag:'wx'})
    return [log ? nome : 'Jogo '+id+' sem arquivo',aviso].join('\n')
  }).join('\n\n')
  const texto=[resumo,
    'Nenhuma súmula foi alterada. Guarde os arquivos em privado.',
    'Se o CS2 ainda estiver em andamento, rode de novo após o fim do mapa.',
    'Em Jogos, escolha o confronto indicado no nome do arquivo e use Importar log do CS2.',
    'Confira a prévia antes de confirmar. A importação substitui a súmula inteira.',
    'Se a súmula já estiver correta, mantenha como está. Confira o campo Arena separadamente.',
    'Se faltar algum trecho, peça o .log completo ao técnico da arena.'
  ].join('\n\n')
  fs.writeFileSync(path.join(pasta,'LEIA-ME.txt'),texto,{flag:'wx'})
  return {pasta,texto}
}

if(require.main===module) {
  try {
    const {pasta,texto}=recuperar(path.join(process.env.LOCALAPPDATA,'EBCS-Glacon'))
    console.log(texto+'\n\nPasta privada de recuperação\n'+pasta)
    require('node:child_process').spawn(path.join(process.env.SystemRoot,'explorer.exe'),[pasta],
      {detached:true,windowsHide:true,stdio:'ignore'}).on('error',()=>console.log('Abra a pasta acima.')).unref()
  } catch(e) {
    console.error('Falha ao extrair. Confira se está no PC da organização e se extraiu o ZIP completo.')
    console.error(e.code || 'Confira a agenda e a instalação do painel.')
    process.exitCode=1
  }
}
module.exports={recuperar}
