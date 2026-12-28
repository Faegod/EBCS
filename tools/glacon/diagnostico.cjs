'use strict'
const path=require('node:path')
const {DatabaseSync}=require('node:sqlite')

// Pode rodar ao lado do receptor instalado, inclusive antes de atualizar o painel.
// Sem imprimir mensagens do servidor, endereços, contas Steam ou credenciais.
function diagnostico(arquivo) {
  const db=new DatabaseSync(arquivo,{readOnly:true})
  try {
    db.exec('PRAGMA busy_timeout=1500; BEGIN')
    const jogos=db.prepare(`SELECT m.data FROM servers s JOIN matches m
      ON m.id=json_extract(s.data,'$.matchId') AND s.owner=m.owner
      WHERE json_extract(s.data,'$.draftArena')=1 AND json_extract(m.data,'$.draft') IS NOT NULL`)
      .all().map(r=>JSON.parse(r.data))
    const sinais=db.prepare(`SELECT max(at) AS ultimo,
      max(CASE WHEN instr(message,'"Console<0>"') AND
        (upper(message) LIKE '%LIVE LIVE LIVE%' OR upper(message) LIKE '%BOA SORTE%') THEN at END) AS anuncio,
      max(CASE WHEN instr(message,'World triggered "Match_Start"') THEN at END) AS inicio,
      max(CASE WHEN instr(message,'round_stats') THEN at END) AS stats
      FROM events WHERE server=? AND game=?`)
    const hora=at=>at ? new Date(at).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'}) : 'ausente'
    return jogos.map(m=>{
      const {ultimo,anuncio,inicio,stats}=sinais.get(m.serverId,m.id)
      const {status,liveGate,tracker}=m.state
      const id=Number(m.config.reference.split(' ')[1])
      const vistos=Object.keys(tracker?.seen || {}).length
      const contas=(tracker?.ids || []).filter(Boolean)
      const detectados=contas.filter(conta=>tracker.seen[conta]!=null).length
      const pendente=liveGate==='playing' && m.draft.autoSide && tracker?.first==null &&
        !['finished','interrupted'].includes(status)
      const aviso=status==='finished' ? 'Mapa encerrado. Confira a súmula.' :
        status==='interrupted' ? 'Mapa interrompido. Guarde o log.' :
        !ultimo ? 'Sem sinal desde a vinculação. Confira a arena e o CFG.' :
        liveGate==='announcement' ? 'Falta reconhecer o anúncio LIVE ou BOA SORTE.' :
        liveGate==='match' ? 'Falta reconhecer o Match_Start após o anúncio.' :
        liveGate!=='playing' ? 'Início não confirmado.' :
        !m.draft.autoSide ? 'Início válido. CT manual.' :
        tracker?.first!=null ? 'Início válido. CT identificado.' :
        'Início válido. Confira os capitães ou confirme o CT inicial.'
      return {id,resumo:[
        'Jogo '+id+' | '+aviso,
        ...(pendente ? [
          '  Contas com lado '+vistos+' | Capitães cadastrados '+contas.length+'/2 | Detectados '+detectados+'/2',
          contas.length<2 ? '  Confira os cadastros em Capitães.' :
            !vistos ? '  Ainda não há contas Steam com lado reconhecido nos registros válidos.' :
            detectados===2 ? '  Os dois capitães aparecem do mesmo lado.' :
            '  Confira a arena do confronto e as contas Steam usadas no jogo.'
        ] : []),
        '  Último sinal '+hora(ultimo)+' | round_stats '+hora(stats),
        '  Texto de anúncio '+hora(anuncio)+' | Match_Start '+hora(inicio)
      ].join('\n')}
    }).sort((a,b)=>a.id-b.id).map(j=>j.resumo)
  } finally { db.close() }
}
if(require.main===module) {
  try {
    const resultados=diagnostico(path.join(process.env.LOCALAPPDATA,'EBCS-Glacon','dados','ebcs.sqlite.original.sqlite'))
    console.log('EBCS Glacon | Somente leitura | Recebimento por jogo em Brasília')
    console.log(resultados.join('\n\n') || 'Nenhum jogo vinculado às arenas.')
    console.log('\nOs horários indicam texto nos lotes recebidos, sem validar a ordem dos eventos.')
    console.log('Se o jogo já começou sem início reconhecido, preserve o log completo do CS2.')
  } catch {
    console.error('Não foi possível ler o banco. Confira a conta Windows da instalação e tente novamente.')
    process.exitCode=1
  }
}
module.exports={diagnostico}
