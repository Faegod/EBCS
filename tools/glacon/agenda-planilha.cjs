'use strict'
const path=require('node:path')
const {ajustar:ajustarOriginal}=require('./ajustar-agenda.cjs')
const owner='glacon'
const nomes=['GZK','JNT','PREMIUM','WOLF','LANDIN','AGR']
const primeira=[[1,5],[2,6],[3,4]]
const anteriores=[
  [[1,3],[2,5],[4,6]], [[1,4],[2,3],[5,6]],
  [[4,5],[1,2],[3,6]], [[1,6],[2,4],[3,5]]
]

// A planilha tem numeração própria. Preservar a ordem A/B e o número do
// jogo em cada rodada ao converter para os IDs fixos do Draft.
const ids=[5,1,2,6,4,3]
const proximas=[
  [[1,3],[2,5],[4,6]], [[1,4],[2,6],[3,5]],
  [[1,5],[2,4],[3,6]], [[1,6],[2,3],[4,5]]
].map(rodada=>rodada.map(par=>par.map(n=>ids[n-1])))

function exigir(ok,msg) {
  if(!ok) throw Error(msg)
}

function ajustar(db,liveDir,aplicar=false) {
  exigir(typeof aplicar==='boolean' && path.isAbsolute(liveDir),'Confira os parâmetros da agenda.')
  const {Store}=require(path.join(liveDir,'store.cjs'))
  const {fixtures}=require(path.join(liveDir,'draft-round.cjs'))
  const store=Object.assign(Object.create(Store.prototype),{db,original:true,timeout:90000})
  const ultima=()=>store.get('SELECT version,data FROM draft_revisions WHERE owner=? ORDER BY version DESC LIMIT 1',owner)
  const atual=ultima()
  exigir(atual && Number.isSafeInteger(atual.version) && atual.version>0,'Versão da agenda da Glacon não encontrada.')
  const inicio=JSON.parse(atual.data).games.find(g=>g.id===1)
  // A rota v16 revalida todos os 15 pares e os logs dentro da própria
  // transação, salvando as duas correções em uma única revisão.
  if(inicio?.a===1 && inicio.b===2) return ajustarOriginal(db,liveDir,aplicar,proximas)

  function executar() {
    const row=ultima()
    exigir(row?.version===atual.version,'A versão mudou. Confira a agenda novamente.')
    const state=JSON.parse(row.data)
    exigir(state.teams.length===6 && nomes.every((nome,i)=>
      state.teams.find(t=>t.id===i+1)?.players[0]?.nick.toUpperCase()===nome),
      'Os capitães não correspondem às equipes da planilha.')
    const jogos=[...state.games].sort((a,b)=>a.id-b.id)
    exigir(jogos.length===15 && jogos.every((g,i)=>g.id===i+1 && g.round===Math.floor(i/3)+1),
      'A ordem dos jogos não corresponde à agenda da Glacon.')
    exigir(primeira.every(([a,b],i)=>jogos[i].a===a && jogos[i].b===b),
      'Os confrontos da primeira rodada não correspondem à correção anterior.')
    const futuros=jogos.slice(3)
    const igual=rodadas=>rodadas.flat().every(([a,b],i)=>futuros[i].a===a && futuros[i].b===b)
    exigir(!igual(proximas),'A agenda já está corrigida conforme a planilha.')
    exigir(igual(anteriores),'As rodadas seguintes diferem da agenda anterior. Confira os confrontos.')
    exigir(futuros.every(g=>g.score===null && Array.isArray(g.stats) && !g.stats.length && !state.importedLogs?.[g.id]),
      'Já há placar, estatísticas ou importação depois da primeira rodada.')
    exigir(fixtures(store,owner).every(m=>jogos.slice(0,3).some(g=>m.config.reference==='Jogo '+g.id)),
      'Já há jogo vinculado depois da primeira rodada. Os vínculos foram preservados.')

    const pares=new Set()
    const resumo=[primeira,...proximas].map((rodada,i)=>{
      exigir(new Set(rodada.flat()).size===6,'Equipe repetida na mesma rodada.')
      const confrontos=rodada.map(([a,b])=>{
        exigir(nomes[a-1] && nomes[b-1] && a!==b,'Par inválido na planilha.')
        pares.add(Math.min(a,b)+'-'+Math.max(a,b))
        return nomes[a-1]+' × '+nomes[b-1]
      })
      return (i+1)+'ª rodada · '+confrontos.join(' | ')
    })
    exigir(pares.size===15,'A agenda deve conter os 15 confrontos distintos.')
    if(aplicar) {
      proximas.flat().forEach(([a,b],i)=>Object.assign(futuros[i],{a,b}))
      const version=row.version+1
      store.run('INSERT INTO draft_revisions(owner,version,active,previous,at,description,reason,data) VALUES (?,?,?,?,?,?,?,?)',
        owner,version,version,null,Date.now(),'Rodadas 2 a 5 conforme a planilha',
        'Primeira rodada e súmulas preservadas.',JSON.stringify(state))
    }
    return resumo
  }
  return aplicar ? store.tx(executar) : executar()
}

module.exports={ajustar}
