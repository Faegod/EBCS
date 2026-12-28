'use strict'
const path=require('node:path')
const {identificar}=require('./elencos-segunda.cjs')
const owner='glacon'
const nomes=['GZK','JNT','PREMIUM','WOLF','LANDIN','AGR']
const primeira=[[1,5],[2,6],[3,4]]
const anterior=[
  [[1,3],[2,5],[4,6]], [[1,4],[2,3],[5,6]],
  [[4,5],[1,2],[3,6]], [[1,6],[2,4],[3,5]]
]
const planilha=[
  [[5,2],[1,4],[6,3]], [[5,6],[1,3],[2,4]],
  [[5,4],[1,6],[2,3]], [[5,3],[1,2],[6,4]]
]
const confronto=([a,b])=>nomes[a-1]+' × '+nomes[b-1]
const mesmo=([a,b],g)=>a===g.a && b===g.b
function exigir(ok,msg) {
  if(!ok) throw Error(msg)
}

function ajustar(db,liveDir,aplicar=false,assinatura) {
  exigir(typeof aplicar==='boolean' && path.isAbsolute(liveDir),'Confira os parâmetros da segunda rodada.')
  exigir(!aplicar || typeof assinatura==='string','Confirme a prévia antes de aplicar a correção.')
  const {Store}=require(path.join(liveDir,'store.cjs'))
  const {fixtures}=require(path.join(liveDir,'draft-round.cjs'))
  const {mapKey}=require(path.join(liveDir,'draft-stats.cjs'))
  const sides=require(path.join(liveDir,'draft-sides.cjs'))
  const store=Object.assign(Object.create(Store.prototype),{db,original:true,timeout:90000})

  function executar() {
    const row=store.get('SELECT version,data FROM draft_revisions WHERE owner=? ORDER BY version DESC LIMIT 1',owner)
    exigir(row && Number.isSafeInteger(row.version) && row.version>0,'Agenda da Glacon não encontrada.')
    const state=JSON.parse(row.data)
    const jogos=[...state.games].sort((a,b)=>a.id-b.id)
    exigir(state.teams.length===6 && nomes.every((nome,i)=>
      state.teams.find(t=>t.id===i+1)?.players[0]?.nick.toUpperCase()===nome),'Confira os seis capitães da agenda.')
    exigir(jogos.length===15 && jogos.every((g,i)=>g.id===i+1 && g.round===Math.floor(i/3)+1) &&
      primeira.every((par,i)=>mesmo(par,jogos[i])),'A primeira rodada precisa estar corrigida antes de continuar.')
    const futuros=jogos.slice(3)
    const coincide=rodadas=>rodadas.flat().every((par,i)=>mesmo(par,futuros[i]))
    exigir(coincide(anterior) || coincide(planilha),'A agenda difere das duas versões previstas.')
    exigir(futuros.every(g=>g.score===null && !g.stats.length && !state.importedLogs?.[g.id]),
      'Já há súmula, estatísticas ou importação na segunda rodada ou nas seguintes.')
    const matches=fixtures(store,owner).filter(m=>!/^Jogo [123]$/.test(m.config.reference))
    exigir(matches.length===3 && matches.every(m=>/^Jogo [456]$/.test(m.config.reference)),
      'Só os jogos 4, 5 e 6 podem ter vínculos depois da primeira rodada.')
    const contas=sides.accounts(store,owner,state.teams)
    const planos=futuros.slice(0,3).map(g=>{
      const ref='Jogo '+g.id
      const m=matches.find(item=>item.config.reference===ref)
      const preparando=m && ['waiting','warmup','knife'].includes(m.state.status) &&
        m.state.liveGate!=='playing' && !m.state.rounds.length && m.state.score.every(n=>n===0)
      exigir(m?.owner===owner && m.draft && !m.draft.playoff && !m.draft.resultIssue &&
        !m.draft.fromFile && !m.draft.resultVersion && !m.state.finalReport &&
        m.serverId && m.serverId===m.draft.serverId && m.config.format===1 && m.config.delay===0 &&
        (preparando || m.state.liveGate==='playing' && ['live','halftime','paused'].includes(m.state.status)) &&
        m.state.score.every(n=>n<13) && !m.state.score.every(n=>n===12),
        ref+' sem partida ativa ou com placar final. Confira a segunda rodada.')
      const s=store.owned('servers',owner,m.serverId)
      exigir(s.owner===owner && s.id===m.serverId && s.matchId===m.id && s.draftArena && s.active &&
        s.mode==='live' && s.name===g.arena && g.map && [m.initial.map,m.state.map].every(map=>map && mapKey(map)===mapKey(g.map)),
        ref+' com arena ou mapa divergente.')
      exigir([g.a,g.b].every((id,i)=>m.draft.teams[i]===id && m.config.teams[i]?.name==='Time '+nomes[id-1]),
        ref+' com equipes diferentes da agenda.')

      // Identificar todos os jogos físicos antes de mover qualquer vínculo.
      const [a,b]=identificar(db,liveDir,m,state)
      const indice=planilha[0].findIndex(par=>par[0]===a && par[1]===b)
      exigir(indice!==-1,ref+' sem confronto confirmado na planilha.')
      return {m,g,indice,par:[a,b],arena:s.name,map:g.map,preparando}
    }).sort((x,y)=>x.indice-y.indice)
    exigir(planos.every((p,i)=>p.indice===i) && new Set(planos.map(p=>p.m.serverId)).size===3,
      'As três arenas precisam confirmar três confrontos diferentes.')
    exigir(!coincide(planilha) || planos.some(p=>p.g.id!==p.indice+4),
      'A segunda rodada já está corrigida conforme a planilha.')

    const resumo=planos.map(({m,g,indice,par,arena,map,preparando})=>{
      const [a,b]=par
      const mesmoPar=mesmo(par,g) || (g.a===b && g.b===a)
      const t=m.state.tracker
      const ids=par.map(id=>contas[id])
      if(preparando) {
        m.draft.autoSide=true
        delete m.draft.manualCT
        m.state.tracker=sides.tracker(ids)
      } else if(!mesmoPar) {
        // A identificação antiga pertence a outro confronto. O motor mantém
        // seen por índice da equipe original mesmo depois da troca de lados.
        exigir(t?.live && ids.every(id=>id && [0,1].includes(t.seen[id])) && t.seen[ids[0]]!==t.seen[ids[1]],
          arena+' sem os dois capitães do confronto correto em lados opostos.')
        m.draft.autoSide=true
        delete m.draft.manualCT
        t.first=t.seen[ids[0]]
      } else if(g.a!==a) {
        if(!m.draft.autoSide) m.draft.manualCT=1-sides.initialCT(m)
        if(t && t.first!==null) t.first=1-t.first
      }
      if(t && !preparando) t.ids=ids
      m.config.reference='Jogo '+(4+indice)
      m.config.teams=par.map(id=>({name:'Time '+nomes[id-1],logo:'assets/draft/'+id+'.jpg'}))
      m.draft.teams=par
      const ct=sides.initialCT(m)
      exigir(preparando || ct===0 || ct===1,arena+' ainda sem confirmação do CT inicial.')
      return m.config.reference+' · '+confronto(par)+' · '+arena+' · '+map+
        (preparando ? ' · Aguardando início' : ' · CT inicial '+nomes[par[ct]-1])+' · versão '+row.version
    })
    planilha.slice(1).forEach((rodada,i)=>resumo.push((i+3)+'ª rodada · '+rodada.map(confronto).join(' | ')))
    exigir(assinatura===undefined || assinatura===JSON.stringify(resumo),
      'A prévia mudou. Confira novamente os jogos, arenas e lados antes de aplicar.')
    if(!aplicar) return resumo

    planilha.flat().forEach(([a,b],i)=>Object.assign(futuros[i],{a,b}))
    for(const {m,indice,arena,map} of planos) {
      Object.assign(futuros[indice],{arena,map})
      store.publish(m,m.updatedAt)
    }
    const version=row.version+1
    store.run('INSERT INTO draft_revisions(owner,version,active,previous,at,description,reason,data) VALUES (?,?,?,?,?,?,?,?)',
      owner,version,version,null,Date.now(),'Correção dos vínculos da segunda rodada',
      'Distribuição das arenas informada pela organização. Rodadas 3 a 5 conforme a planilha.',JSON.stringify(state))
    return resumo
  }
  return aplicar ? store.tx(executar) : executar()
}

module.exports={ajustar}
