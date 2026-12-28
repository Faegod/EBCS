'use strict'
const path=require('node:path')

const owner='glacon'
const times=[['GZK','JNT'],['PREMIUM','WOLF'],['LANDIN','AGR']]

function extrair(db,liveDir) {
  const {Store}=require(path.join(liveDir,'store.cjs'))
  const {Draft}=require(path.join(liveDir,'draft.cjs'))
  const {fixtures}=require(path.join(liveDir,'draft-round.cjs'))
  const {mapKey}=require(path.join(liveDir,'draft-stats.cjs'))
  const {logImports,maxBytes}=require(path.join(liveDir,'draft-log.cjs'))
  // Os construtores criam tabelas e Draft.read abre uma transação de escrita.
  // O chamador fornece o banco já aberto para leitura.
  const store=Object.assign(Object.create(Store.prototype),{db,original:true,timeout:90000})
  const draft=Object.assign(Object.create(Draft.prototype),{store,eventOnly:true})
  const state=draft.readLocked(owner)
  const matches=fixtures(store,owner)
  const lotes=db.prepare('SELECT message FROM events WHERE game=? AND server=? ORDER BY id')
  const imports=logImports()
  const dust=map=>typeof map==='string' && mapKey(map)==='dust2'

  function jogo(numero) {
    const jogos=state.games.filter(g=>g.id===numero)
    const g=jogos[0]
    if(jogos.length!==1 || g.round!==1 || !dust(g.map)) return null
    const nomes=times[numero-1]
    return [g.a,g.b].every((id,i)=>state.teams.find(t=>t.id===id)?.players[0]?.nick.toUpperCase()===nomes[i]) ? g : null
  }

  return [1,2,3].map(id=>{
    const origem=4-id
    const arena='Arena '+origem
    const falha=(aviso,log='')=>({id,arena,log,ok:false,aviso})
    // Antes da retomada os vínculos estão cruzados. Depois, a referência
    // já foi corrigida. O ID físico do servidor continua sendo o mesmo.
    const destino=jogo(id)
    const original=jogo(origem)
    if(!original || !destino) return falha('A agenda diverge da primeira rodada original em Dust II. Confira os vínculos.')
    const g=destino.arena===arena ? destino : original
    if(g.arena!==arena) return falha('Confira a arena do confronto na agenda.')
    const vinculados=matches.filter(m=>m.config.reference==='Jogo '+g.id)
    const m=vinculados[0]
    if(vinculados.length!==1 || m.owner!==owner || !m.draft?.serverId || m.draft.playoff ||
      !dust(m.initial.map) || !dust(m.state.map) ||
      ![g.a,g.b].every((team,i)=>m.draft.teams[i]===team))
      return falha('Não foi possível confirmar o vínculo original deste jogo em Dust II.')

    // Ao reutilizar a arena, match.serverId fica nulo e server.matchId aponta
    // para outro jogo. O vínculo histórico continua em draft.serverId.
    const servidor=m.draft.serverId
    const registro=store.get('SELECT data FROM servers WHERE owner=? AND id=?',owner,servidor)
    const s=registro && JSON.parse(registro.data)
    if(!s?.draftArena || s.name!==arena || s.id!==servidor || s.owner!==owner)
      return falha('A arena original não corresponde ao cadastro. Confira os servidores.')
    const partes=[]
    let bytes=0
    for(const {message} of lotes.iterate(m.id,servidor)) {
      if(!message) continue
      bytes+=Buffer.byteLength(message)+(partes.length ? 1 : 0)
      if(bytes>maxBytes) return falha('Os registros passam de 12 MB. Separe o mapa no log original do CS2.')
      partes.push(message)
    }
    const log=partes.join('\n')
    if(!log.trim()) return falha('Sem registros recebidos para este jogo. Use o log original do CS2.')
    try {
      const previa=imports.prepare(store,owner,'extracao-local',state,{id,version:state.version,log})
      const avisos=['Pronto para importar. Confira o placar e os jogadores na prévia.']
      if(destino.score || destino.stats.length) avisos.push('A importação substituirá a súmula salva.')
      if(previa.stats.length<10) avisos.push('Há jogadores sem estatísticas.')
      return {id,arena,log,ok:true,aviso:avisos.join(' ')}
    } catch(error) {
      // O validador do painel fornece orientações em português. Não imprima
      // exceções internas, nomes de arquivos, contas ou o conteúdo dos lotes.
      return falha(error.status===400 || error.status===409 || error.status===413 ?
        error.message : 'Não foi possível validar o log no painel. Confira o arquivo original do CS2.',log)
    }
  })
}

module.exports={extrair}
