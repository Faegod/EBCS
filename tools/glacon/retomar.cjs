'use strict'
const path=require('node:path')
const owner='glacon'
const times=[['GZK','JNT'],['PREMIUM','WOLF'],['LANDIN','AGR']]
const dataHora=/^\s*(?:L\s+)?(?:\d\d\/\d\d\/\d{4}|\d{4}-\d\d-\d\d)\s+-\s+\d\d:\d\d:\d\d(?:\.\d+)?(?::|\s+-)\s*/
const fim=/^(?:Game Over\b|(?:World triggered ")?(?:Game_Over|Match_End|Match_Interrupted|Match_Aborted)\b)/i
const atividade=/^World triggered "(?:Round_Start|Round_End|Halftime|Half_Time|Match_Paused|Match_Unpaused)"|^".{0,128}<\d+><[^>]*><(?:CT|TERRORIST|T)>"(?: \[[\d .-]+\])? (?:killed|attacked) "/
class Recusa extends Error {}

function retomar(db,liveDir,aplicar=false,permitirDois=true) {
  if(typeof aplicar!=='boolean' || typeof permitirDois!=='boolean' || !path.isAbsolute(liveDir)) throw Error('Confira os parâmetros da retomada.')
  const {Store}=require(path.join(liveDir,'store.cjs'))
  const {fixtures}=require(path.join(liveDir,'draft-round.cjs'))
  const {mapKey}=require(path.join(liveDir,'draft-stats.cjs'))
  const sides=require(path.join(liveDir,'draft-sides.cjs'))
  const engine=require(path.join(liveDir,'engine.cjs'))
  const store=Object.assign(Object.create(Store.prototype),{db,original:true,timeout:90000})
  const dust=map=>typeof map==='string' && mapKey(map)==='dust2'

  function executar() {
    const row=store.get('SELECT version,data FROM draft_revisions WHERE owner=? ORDER BY version DESC LIMIT 1',owner)
    if(!row) throw new Recusa('Agenda da Glacon não encontrada.')
    const state=JSON.parse(row.data)
    const contas=sides.accounts(store,owner,state.teams)
    const matches=fixtures(store,owner)
    const eventos=db.prepare('SELECT at,message,error FROM events WHERE server=? AND game=? ORDER BY id')
    const agenda=id=>state.games.find(g=>g.id===id)

    function simular(origem) {
      const arena='Arena '+origem
      const validar=(ok,msg)=>{if(!ok) throw new Recusa(arena+' · '+msg)}
      const g=agenda(origem)
      const destino=4-origem
      const alvo=agenda(destino)
      validar(g?.round===1 && alvo?.round===1 && g.arena===arena && dust(g.map) &&
        g.score===null && !g.stats.length && !state.importedLogs?.[origem],
        'Agenda diferente da original ou súmula já registrada.')
      const lista=matches.filter(m=>m.config.reference==='Jogo '+origem)
      const m=lista[0]
      validar(lista.length===1 && m.owner===owner && m.config.format===1 && m.config.delay===0 &&
        m.state.status==='finished' && m.draft?.resultIssue && !m.draft.resultVersion &&
        !m.draft.playoff && !m.draft.fromFile && !m.state.finalReport && dust(m.initial.map) && dust(m.state.map) &&
        m.serverId && m.serverId===m.draft.serverId,'Não há encerramento pendente elegível em Dust II.')
      validar([g.a,g.b].every((id,i)=>m.draft.teams[i]===id &&
        state.teams.find(t=>t.id===id)?.players[0]?.nick.toUpperCase()===times[origem-1][i] &&
        m.config.teams[i]?.name==='Time '+times[origem-1][i]),'Equipes divergentes.')
      const servidor=store.get('SELECT data FROM servers WHERE owner=? AND id=?',owner,m.serverId)
      const s=servidor && JSON.parse(servidor.data)
      validar(s?.owner===owner && s.id===m.serverId && s.name===arena && s.matchId===m.id &&
        s.active && s.draftArena && s.mode==='live','Vínculo original do servidor alterado.')
      const ids=[contas[alvo.a],contas[alvo.b]]
      validar(ids.every(Boolean) && ids[0]!==ids[1],'Confira o cadastro dos dois capitães.')
      const outros=Object.values(contas).filter(id=>id && !ids.includes(id))
      if(origem!==2) {
        const t=m.state.tracker
        validar(t?.first==null && ![g.a,g.b].some(id=>contas[id] && t?.seen?.[contas[id]]!=null),
          'Há indício da escalação original nesta arena. Confira os servidores.')
      }
      const replay=engine.create({...m.initial,requireLive:true})
      replay.tracker=sides.tracker(ids)
      let bytes=0,linhas=0,ultimo=0,recente=0,mapa=false
      for(const {at,message,error} of eventos.iterate(m.serverId,m.id)) {
        bytes+=Buffer.byteLength(message)
        validar(!error && bytes<=12*1024*1024,'Registros com erro ou acima de 12 MB.')
        ultimo=at
        // Inspecione também transições dentro do mesmo lote. O motor mantém
        // os blocos JSON parciais entre as linhas, como na recepção normal.
        for(const raw of message.split(/\r?\n/)) {
          validar(++linhas<=200000 && raw.length<=65536,'Volume de registros acima do limite.')
          const linha=raw.replace(dataHora,'').trim()
          validar(!fim.test(linha),'Há encerramento ou interrupção no log do CS2.')
          const anterior=replay.tracker
          const rounds=replay.rounds.length
          let stats=false
          const erros=engine.feed(replay,raw,()=>{stats=true})
          validar(!erros.length && !['finished','interrupted'].includes(replay.status),'Log interrompido ou inconsistente.')
          validar(!rounds || (anterior===replay.tracker && replay.rounds.length>=rounds &&
            !/^"Console<0>"\s+say\s+">>>\s*(LIVE\s+LIVE\s+LIVE|BOA\s+SORTE)/i.test(linha)),
            'Há reinício ou outra partida após os rounds.')
          if(replay.liveGate!=='playing') continue
          validar(!outros.some(id=>replay.tracker.seen[id]!=null || replay.players[id]?.team!=null),
            'Há capitão de outro confronto nos registros da partida.')
          validar(dust(replay.map),'O servidor registrou outro mapa.')
          if(/^World triggered "Match_Start" on "/.test(linha) || stats && /"map"\s*:\s*"de_dust2"/i.test(linha)) mapa=true
          validar(replay.score.every(n=>n<13) && !replay.score.every(n=>n===12),'O placar já é final.')
          if(at>m.updatedAt && (stats || replay.rounds.length>rounds || atividade.test(linha))) recente=at
        }
      }
      const agora=Date.now()
      validar(recente && recente<=agora && agora-recente<store.timeout && ultimo>=recente && ultimo<=agora,
        'Sem evento de jogo nos últimos 90 segundos após o encerramento no painel.')
      validar(mapa && replay.liveGate==='playing' && ['live','halftime','paused'].includes(replay.status) &&
        !replay.partial && replay.block==null,'Início ou continuidade de Dust II sem confirmação.')
      validar(replay.tracker.first!==null && ids.every(id=>replay.tracker.seen[id]!=null) &&
        replay.tracker.seen[ids[0]]!==replay.tracker.seen[ids[1]],'Os capitães esperados não foram identificados em lados opostos.')
      m.state=replay
      m.draft.autoSide=true
      delete m.draft.manualCT
      delete m.draft.resultIssue
      const placar=sides.reversed(m) ? [...replay.score].reverse() : replay.score
      const resumo=arena+' · Jogo '+destino+' · '+times[destino-1][0]+' '+placar.join(' × ')+' '+times[destino-1][1]
      return {m,g,ultimo,resumo}
    }

    const a=simular(1),b=simular(3)
    const jogos=[a,b]
    let meio
    try {
      if(!permitirDois) throw new Recusa('Fora da prévia')
      const opcional=simular(2)
      jogos.push(opcional)
      meio=opcional.resumo
    } catch(e) {
      if(!(e instanceof Recusa)) throw e
      meio='Jogo 2 sem alteração · '+e.message
    }
    if(aplicar) {
      ;[a.g.arena,b.g.arena]=[b.g.arena,a.g.arena]
      ;[a.m.config.reference,b.m.config.reference]=[b.m.config.reference,a.m.config.reference]
      ;[a.m.config.teams,b.m.config.teams]=[b.m.config.teams,a.m.config.teams]
      ;[a.m.draft.teams,b.m.draft.teams]=[b.m.draft.teams,a.m.draft.teams]
      for(const {m,ultimo} of jogos) store.publish(m,ultimo)
      const version=row.version+1
      store.run('INSERT INTO draft_revisions(owner,version,active,previous,at,description,reason,data) VALUES (?,?,?,?,?,?,?,?)',
        owner,version,version,null,Date.now(),'Retomada dos jogos '+(jogos.length===3?'1, 2 e 3':'1 e 3'),
        'Dust II · Correção das arenas 1 e 3 após encerramento no painel',JSON.stringify(state))
    }
    return [a.resumo,meio,b.resumo]
  }
  try {
    return aplicar ? store.tx(executar) : executar()
  } catch(error) {
    if(error instanceof Recusa) throw error
    throw Error('Não foi possível validar ou gravar a retomada. Confira a instalação da Glacon.')
  }
}
module.exports={retomar}
