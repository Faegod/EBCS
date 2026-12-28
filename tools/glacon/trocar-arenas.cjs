'use strict'
const path=require('node:path')

const owner='glacon'
const jogos=[
  {id:1,arena:'Arena 1',nicks:['GZK','JNT']},
  {id:3,arena:'Arena 3',nicks:['LANDIN','AGR']}
]

class Recusa extends Error {}
function conferir(ok,mensagem) {
  if(!ok) throw new Recusa(mensagem)
}

// O banco e a cópia de segurança ficam a cargo do chamador. A prévia opera
// apenas nos objetos lidos, e a confirmação repete todas as verificações.
function trocar(db,liveDir,aplicar=false) {
  conferir(typeof aplicar==='boolean','Escolha a prévia ou a aplicação da troca.')
  conferir(path.isAbsolute(liveDir),'Informe o diretório absoluto do serviço da Glacon.')
  const {Store}=require(path.join(liveDir,'store.cjs'))
  const {fixtures}=require(path.join(liveDir,'draft-round.cjs'))
  const {mapKey}=require(path.join(liveDir,'draft-stats.cjs'))
  const sides=require(path.join(liveDir,'draft-sides.cjs'))
  const store=Object.assign(Object.create(Store.prototype),{db,original:true,timeout:90000})

  function executar() {
    const row=store.get('SELECT version,data FROM draft_revisions WHERE owner=? ORDER BY version DESC LIMIT 1',owner)
    conferir(row,'Agenda da Glacon não encontrada.')
    const state=JSON.parse(row.data)
    const contas=sides.accounts(store,owner,state.teams)
    const matches=fixtures(store,owner)
    const meio=state.games.find(g=>g.id===2)
    conferir(meio?.round===1 && meio.arena==='Arena 2' &&
      [meio.a,meio.b].every((id,i)=>state.teams.find(t=>t.id===id)?.players[0]?.nick.toUpperCase()===['PREMIUM','WOLF'][i]),
      'A agenda do Jogo 2 diverge da Arena 2 esperada. Confira a rodada.')
    const pares=jogos.map(({id,arena,nicks})=>{
      const ref='Jogo '+id
      const agenda=state.games.filter(g=>g.id===id)
      const g=agenda[0]
      conferir(agenda.length===1 && g.round===1 && g.score===null && g.stats.length===0,
        ref+' fora da primeira rodada ou com súmula já registrada.')
      conferir(g.arena===arena,'A agenda já foi trocada ou as arenas são diferentes das esperadas.')
      const vinculados=matches.filter(m=>m.config.reference===ref)
      const m=vinculados[0]
      conferir(vinculados.length===1 && m.owner===owner && m.draft && !m.draft.playoff && !m.draft.fromFile &&
        m.serverId && m.draft.serverId===m.serverId && m.config.format===1 && m.config.delay===0 &&
        m.state.liveGate==='playing' && ['live','halftime','paused','overtime'].includes(m.state.status),
        ref+' sem vínculo ativo e único da rodada.')
      conferir([g.map,m.initial.map,m.state.map].every(map=>map && mapKey(map)==='dust2'),
        ref+' com mapa diferente de Dust II.')
      const s=store.owned('servers',owner,m.serverId)
      conferir(s.owner===owner && s.id===m.serverId && s.name===arena && s.matchId===m.id &&
        s.active && s.draftArena && s.mode==='live',arena+' sem vínculo ativo com o '+ref+'.')
      const ids=[g.a,g.b]
      conferir(ids.every((team,i)=>team===m.draft.teams[i] &&
        state.teams.find(t=>t.id===team)?.players[0]?.nick.toUpperCase()===nicks[i] &&
        m.config.teams[i]?.name==='Time '+nicks[i]),'Equipes divergentes no '+ref+'.')
      const tracker=m.state.tracker
      conferir(tracker && tracker.seen && tracker.ids?.length===2,
        ref+' sem histórico de identificação automática. Não é seguro trocar.')
      conferir(![meio.a,meio.b].some(id=>contas[id] && tracker.seen[contas[id]]!=null),
        'Há capitão do Jogo 2 na '+arena+'. Confira os jogos antes de continuar.')
      conferir(tracker.first===null && ![...tracker.ids,...ids.map(id=>contas[id])].some(id=>id && tracker.seen[id]!=null),
        'Há capitão da escalação original identificado na '+arena+'. Confira os jogos antes de continuar.')
      return {m,g,arena,nicks}
    })

    // As arenas continuam recebendo os mesmos eventos nos mesmos IDs. Apenas
    // o confronto que dá nome e orientação aos dados de cada arena muda.
    const [a,b]=pares
    ;[a.g.arena,b.g.arena]=[b.g.arena,a.g.arena]
    ;[a.m.config.reference,b.m.config.reference]=[b.m.config.reference,a.m.config.reference]
    ;[a.m.config.teams,b.m.config.teams]=[b.m.config.teams,a.m.config.teams]
    ;[a.m.draft.teams,b.m.draft.teams]=[b.m.draft.teams,a.m.draft.teams]
    const resumo=pares.map(({m,arena},i)=>{
      m.draft.autoSide=true
      delete m.draft.manualCT
      sides.updateCaptains(m,contas)
      const situacao=sides.initialCT(m)===null ? 'capitães ainda não reconhecidos' : 'capitães reconhecidos'
      return arena+' · '+m.config.reference+' · '+pares[1-i].nicks.join(' × ')+' · '+situacao
    })
    if(aplicar) {
      for(const {m} of pares) store.publish(m,m.updatedAt)
      // Desfazer apenas a agenda deixaria os vínculos dos servidores invertidos.
      const version=row.version+1
      store.run('INSERT INTO draft_revisions(owner,version,active,previous,at,description,reason,data) VALUES (?,?,?,?,?,?,?,?)',
        owner,version,version,null,Date.now(),'Correção das arenas dos jogos 1 e 3','Primeira rodada · Dust II',JSON.stringify(state))
    }
    return resumo
  }
  try {
    return aplicar ? store.tx(executar) : executar()
  } catch(error) {
    if(error instanceof Recusa) throw error
    throw new Error('Não foi possível validar ou gravar a troca. Confira o banco e a instalação da Glacon.')
  }
}

module.exports={trocar}
