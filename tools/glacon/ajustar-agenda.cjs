'use strict'
const path=require('node:path')
const {validarElencos}=require('./validar-elencos.cjs')

const owner='glacon'
const nomes=['GZK','JNT','PREMIUM','WOLF','LANDIN','AGR']
// A revisão do banco pode avançar com cadastros e vínculos. Reconhecer a
// agenda v16 pelos IDs e pares originais de cada rodada, não pelo contador.
const original=[
  [[1,2],[3,4],[5,6]], [[1,3],[2,5],[4,6]], [[1,4],[2,6],[3,5]],
  [[1,5],[2,4],[3,6]], [[1,6],[2,3],[4,5]]
]
const corrigida=[
  [[1,5],[2,6],[3,4]], [[1,3],[2,5],[4,6]], [[1,4],[2,3],[5,6]],
  [[4,5],[1,2],[3,6]], [[1,6],[2,4],[3,5]]
]

function exigir(ok,msg) {
  if(!ok) throw Error(msg)
}

function ajustar(db,liveDir,aplicar=false,proximas) {
  exigir(typeof aplicar==='boolean' && path.isAbsolute(liveDir),'Confira os parâmetros da correção da agenda.')
  const {Store}=require(path.join(liveDir,'store.cjs'))
  const {fixtures}=require(path.join(liveDir,'draft-round.cjs'))
  const {mapKey}=require(path.join(liveDir,'draft-stats.cjs'))
  const sides=require(path.join(liveDir,'draft-sides.cjs'))
  const store=Object.assign(Object.create(Store.prototype),{db,original:true,timeout:90000})
  const dust=map=>typeof map==='string' && mapKey(map)==='dust2'

  function executar() {
    const row=store.get('SELECT version,data FROM draft_revisions WHERE owner=? ORDER BY version DESC LIMIT 1',owner)
    exigir(row,'Agenda da Glacon não encontrada.')
    const state=JSON.parse(row.data)
    exigir(state.teams.length===6 && nomes.every((nome,i)=>
      state.teams.find(t=>t.id===i+1)?.players[0]?.nick.toUpperCase()===nome),
      'Os capitães da agenda não correspondem às seis equipes esperadas.')
    const jogos=[...state.games].sort((a,b)=>a.id-b.id)
    exigir(jogos.length===15 && original.flat().every(([a,b],i)=>{
      const g=jogos[i]
      return g.id===i+1 && g.round===Math.floor(i/3)+1 && g.a===a && g.b===b
    }),'A agenda já foi corrigida ou difere da original v16. Confira os 15 confrontos.')
    exigir(!Object.keys(state.importedLogs || {}).length &&
      jogos.every(g=>g.score===null && Array.isArray(g.stats) && !g.stats.length) &&
      Object.values(state.bracket?.maps || {}).every(g=>!g.score && !g.stats?.length),
      'Já há placar, estatísticas ou importação. Preserve as súmulas e confira o histórico.')

    const matches=fixtures(store,owner)
    exigir(matches.length===3,'A correção exige apenas os três jogos da primeira rodada vinculados.')
    const encerrados=jogos.slice(0,3).map(g=>{
      const ref='Jogo '+g.id
      const m=matches.find(m=>m.config.reference===ref)
      exigir(m?.owner===owner && m.state.status==='finished' && m.draft &&
        !m.draft.playoff && !m.draft.fromFile && !m.draft.resultVersion &&
        m.config.format===1 && m.config.delay===0 && m.serverId && m.draft.serverId===m.serverId,
        ref+' precisa estar encerrado no painel, sem resultado salvo e com o vínculo original.')
      exigir([g.a,g.b].every((id,i)=>m.draft.teams[i]===id && m.config.teams[i]?.name==='Time '+nomes[id-1]),
        'Equipes diferentes do vínculo original no '+ref+'.')
      const s=store.owned('servers',owner,m.serverId)
      exigir(s.owner===owner && s.draftArena && s.id===m.serverId && s.matchId===m.id &&
        s.name==='Arena '+g.id && g.arena===s.name && [g.map,m.initial.map,m.state.map].every(dust),
        ref+' fora da arena original ou de Dust II.')
      return m
    })
    const agenda=proximas ? [corrigida[0],...proximas] : corrigida
    const pares=new Set()
    const resumo=agenda.map((rodada,i)=>{
      exigir(new Set(rodada.flat()).size===6,'Equipe repetida na mesma rodada.')
      const confrontos=rodada.map(([a,b])=>{
        exigir(nomes[a-1] && nomes[b-1] && a!==b,'Par inválido na nova agenda.')
        pares.add(Math.min(a,b)+'-'+Math.max(a,b))
        return nomes[a-1]+' × '+nomes[b-1]
      })
      return (i+1)+'ª rodada · '+confrontos.join(' | ')
    })
    exigir(pares.size===15,'A nova agenda deve conter os 15 confrontos distintos.')
    validarElencos(db,liveDir)
    if(!aplicar) return resumo

    const contas=sides.accounts(store,owner,state.teams)
    agenda.flat().forEach(([a,b],i)=>Object.assign(jogos[i],{a,b}))
    for(const [i,m] of encerrados.entries()) {
      const {a,b}=jogos[i]
      m.draft.teams=[a,b]
      m.config.teams=[a,b].map(id=>({name:'Time '+nomes[id-1],logo:'assets/draft/'+id+'.jpg'}))
      m.draft.autoSide=true
      delete m.draft.manualCT
      // O fim no painel pode ter antecedido o fim real. Sem CT atribuído,
      // o admin não oferece estatísticas parciais e o Live retira as versões.
      m.state.tracker=sides.tracker([contas[a],contas[b]])
      m.draft.resultIssue='Confira o log completo do CS2 e importe a súmula em Jogos.'
      store.publish(m,m.updatedAt)
    }
    const version=row.version+1
    store.run('INSERT INTO draft_revisions(owner,version,active,previous,at,description,reason,data) VALUES (?,?,?,?,?,?,?,?)',
      owner,version,version,null,Date.now(),proximas ? 'Correção da primeira rodada e agenda da planilha' : 'Correção dos confrontos das rodadas 1, 3, 4 e 5',
      'Elencos confirmados nos registros das três arenas. Súmulas pendentes de importação.',JSON.stringify(state))
    return resumo
  }
  return aplicar ? store.tx(executar) : executar()
}

module.exports={ajustar}
