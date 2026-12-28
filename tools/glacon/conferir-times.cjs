'use strict'
const path=require('node:path')
const owner='glacon'

function conferir(db,liveDir) {
  const {Store}=require(path.join(liveDir,'store.cjs'))
  const {Draft}=require(path.join(liveDir,'draft.cjs'))
  const {fixtures}=require(path.join(liveDir,'draft-round.cjs'))
  const {account}=require(path.join(liveDir,'draft-steam.cjs'))
  const {logImports,maxBytes}=require(path.join(liveDir,'draft-log.cjs'))
  const engine=require(path.join(liveDir,'engine.cjs'))
  const sides=require(path.join(liveDir,'draft-sides.cjs'))
  // Evitar os construtores e Draft.read, que solicitam acesso de escrita.
  const store=Object.assign(Object.create(Store.prototype),{db,original:true,timeout:90000})
  const state=Draft.prototype.readLocked.call({store,eventOnly:true},owner)
  const jogos=state.games.filter(g=>g.round===1)
  const partidas=fixtures(store,owner).filter(m=>m.draft && !m.draft.playoff &&
    jogos.some(g=>m.config.reference==='Jogo '+g.id))
  const cap=sides.accounts(store,owner,state.teams)
  const times=new Map()
  const nomes=new Map()
  for(const t of state.teams) {
    const nome=t.name.replace(/^Time\s+/i,'').toUpperCase()
    nomes.set(t.id,/^(GZK|JNT|PREMIUM|WOLF|LANDIN|AGR)$/.test(nome) ? nome : 'Time '+t.id)
    for(const [i,p] of t.players.entries()) {
      const conta=account(p) || (!i && cap[t.id])
      if(conta) times.set(conta,t.id)
    }
  }
  const lotes=db.prepare('SELECT message FROM events WHERE game=? AND server=? ORDER BY id')
  const imports=logImports()
  const capitaes=ids=>state.teams.filter(t=>ids.has(cap[t.id])).map(t=>nomes.get(t.id)).join(', ') || 'nenhum'

  function analisar(m,arena) {
    let log=''
    const texto=[arena+' · vínculo '+m.config.reference]
    const resultado=(msg,id=null,ok=false)=>({arena,log,id,ok,relatorio:[...texto,msg].join('\n')})
    const incerto=motivo=>resultado('Inconclusivo · '+motivo)
    try {
      const partes=[]
      let bytes=0
      for(const {message} of lotes.iterate(m.id,m.draft.serverId)) {
        if(!message) continue
        bytes+=Buffer.byteLength(message)+(partes.length ? 1 : 0)
        if(bytes>maxBytes) return incerto('Acima de 12 MB. Use o log original.')
        partes.push(message)
      }
      log=partes.join('\n')
      const replay=engine.create({requireLive:true})
      // Não fixar um par antecipadamente. Cada round_stats renova os lados
      // observados, inclusive para linhas que trazem contas sem abates.
      replay.tracker=sides.tracker(['',''])
      const vistos=new Set()
      const formacoes=new Set()
      const lados=new Map()
      let primeiro,ultimo,conflito=false,erros=false
      function registrar(conta) {
        vistos.add(conta)
        if(times.has(conta)) formacoes.add(times.get(conta))
      }
      function rodada(n,reportados) {
        const contagem=new Map()
        const presentes=new Set([...reportados,...Object.keys(replay.tracker.seen)])
        for(const conta of presentes) {
          registrar(conta)
          const time=times.get(conta)
          if(!time) continue
          const lado=replay.players[conta]?.team
          if(lado==null) continue
          // O motor acompanha a troca de lados. O índice da equipe é estável.
          if(lados.has(time) && lados.get(time)!==lado) conflito=true
          lados.set(time,lado)
          contagem.set(time,(contagem.get(time)||0)+1)
        }
        ultimo=state.teams.filter(t=>contagem.has(t.id)).map(t=>nomes.get(t.id)+' '+contagem.get(t.id)).join(', ') || 'sem identificados'
        primeiro??=ultimo
        if(contagem.size!==2) conflito=true
      }
      let linhas=0
      for(const linha of log.split(/\r?\n/)) {
        if(++linhas>200000 || linha.length>65536) return incerto('Volume de registros acima do limite.')
        // O motor ignora tudo após o encerramento. Uma nova transmissão
        // concatenada ao arquivo não deve herdar o confronto anterior.
        if(['finished','interrupted'].includes(replay.status) &&
          /(?:^|:\s+| - )"Console<0>"\s+say\s+">>>\s*(LIVE\s+LIVE\s+LIVE|BOA\s+SORTE)/i.test(linha)) conflito=true
        const antes=replay.tracker
        if(engine.feed(replay,linha,rodada).length) erros=true
        if(primeiro && antes!==replay.tracker) conflito=true
        if(replay.liveGate==='playing') {
          for(const conta of Object.keys(replay.tracker.seen)) registrar(conta)
        }
      }
      const painel=new Set(Object.keys(m.state.tracker?.seen || {}))
      texto.push('Jogadores no primeiro registro · '+(primeiro || 'sem round_stats'),
        'Jogadores no último registro · '+(ultimo || 'sem round_stats'),
        'Capitães · painel '+capitaes(painel)+' | log '+capitaes(vistos))
      if([...painel].some(conta=>times.has(conta) && !formacoes.has(times.get(conta))))
        return incerto('O elenco do painel diverge dos registros recebidos.')
      if(!primeiro || formacoes.size<2) return incerto('Faltam dados das duas equipes.')
      if(erros || replay.partial || replay.block!=null) return incerto('Registros incompletos ou inválidos.')
      const candidatos=jogos.filter(g=>formacoes.has(g.a) && formacoes.has(g.b))
      if(conflito || formacoes.size!==2 || candidatos.length!==1 || new Set(lados.values()).size!==2)
        return incerto('Escalações conflitantes entre os registros ou fora da rodada.')
      const {id,a,b}=candidatos[0]
      const confronto='Jogo '+id+' · '+nomes.get(a)+' × '+nomes.get(b)+' · '
      try {
        const previa=imports.prepare(store,owner,'conferencia-local',state,{id,version:state.version,log})
        return resultado(confronto+'prévia '+previa.score.join(' × ')+' · estatísticas de '+previa.stats.length+'/10 jogadores',id,true)
      } catch(e) {
        if(/mais de uma partida|mais de um início/.test(e.message)) return incerto('Há mais de uma partida.')
        const motivo=[400,409,413].includes(e.status) ? e.message : 'Prévia indisponível. Confira o arquivo original.'
        return resultado(confronto+motivo,id)
      }
    } catch {
      return incerto('Falha de leitura nesta arena. Confira o arquivo original.')
    }
  }

  // Use a identificação física mantida no vínculo mesmo após liberar a
  // arena. A agenda e a referência atual não determinam o destino do log.
  return partidas.map(m=>{
    const row=store.get("SELECT json_extract(data,'$.name') AS nome FROM servers WHERE owner=? AND id=?",owner,m.draft.serverId)
    const arena=/^Arena [1-3]$/.test(row?.nome) ? row.nome : 'Arena sem nome'
    return analisar(m,arena)
  }).sort((a,b)=>a.arena.localeCompare(b.arena))
}

module.exports={conferir}
