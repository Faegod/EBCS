'use strict'
const path=require('node:path')
const pares=[[1,5],[2,6],[3,4]]

// Só confirma o confronto. A súmula depende da validação completa do log pelo admin.
function validarElencos(db,liveDir) {
  const engine=require(path.join(liveDir,'engine.cjs'))
  const sides=require(path.join(liveDir,'draft-sides.cjs'))
  const {account}=require(path.join(liveDir,'draft-steam.cjs'))
  const {fixtures}=require(path.join(liveDir,'draft-round.cjs'))
  const {mapKey}=require(path.join(liveDir,'draft-stats.cjs'))
  const owner='glacon'
  const {teams}=JSON.parse(db.prepare('SELECT data FROM draft_revisions WHERE owner=? ORDER BY version DESC LIMIT 1').get(owner).data)
  const cap=sides.accounts({db},owner,teams)
  const contas=new Map()
  for(const t of teams) for(const [i,p] of t.players.entries()) {
    const id=account(p) || (!i && cap[t.id])
    if(!id || contas.has(id)) throw Error('Confira os vínculos Steam dos elencos.')
    contas.set(id,t.id)
  }
  const partidas=fixtures({db},owner)
  const lotes=db.prepare('SELECT message FROM events WHERE game=? AND server=? ORDER BY id')
  for(const [index,par] of pares.entries()) {
    const jogo=index+1
    const m=partidas.find(p=>p.config.reference==='Jogo '+jogo)
    const recusar=msg=>{throw Error('Arena '+jogo+' · '+msg)}
    const estado=engine.create({requireLive:true,map:m.initial.map})
    estado.tracker=sides.tracker(['',''])
    let completas=0,conflito=false,bytes=0,linhas=0
    function analisar(n,ids) {
      if(n<1) return
      const jogadores=new Set([...ids,...Object.keys(estado.tracker.seen)])
      const lado=new Map()
      for(const id of jogadores) {
        const time=contas.get(id)
        if(!time) continue
        const atual=estado.players[id]?.team
        if(!par.includes(time) || (lado.has(time) && lado.get(time)!==atual)) conflito=true
        lado.set(time,atual)
      }
      if(jogadores.size===10 && [...jogadores].every(id=>par.includes(contas.get(id))) &&
        lado.size===2 && new Set(lado.values()).size===2) completas++
    }
    for(const {message} of lotes.iterate(m.id,m.draft.serverId)) {
      bytes+=Buffer.byteLength(message)
      if(bytes>12*1024*1024) recusar('Volume de registros acima de 12 MB.')
      for(const linha of message.split(/\r?\n/)) {
        if(++linhas>200000 || linha.length>65536) recusar('Registros acima do limite.')
        const anterior=estado.tracker
        if(estado.status==='finished' && /"Console<0>"\s+say\s+">>>\s*(LIVE\s+LIVE\s+LIVE|BOA\s+SORTE)/i.test(linha))
          recusar('Há mais de uma partida no mesmo vínculo.')
        engine.feed(estado,linha,analisar)
        if(completas && anterior!==estado.tracker) recusar('Há outro início após os rounds.')
        if(estado.liveGate==='playing' && mapKey(estado.map)!=='dust2') recusar('Mapa divergente.')
        if(conflito) recusar('Os elencos dos rounds divergem do confronto previsto.')
      }
    }
    if(!completas) recusar('Falta um round com os dez jogadores identificados em lados opostos.')
  }
  return true
}
module.exports={validarElencos}
