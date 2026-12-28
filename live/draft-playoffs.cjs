'use strict'
const {check}=require('./input.cjs')

// Cada série reserva cinco IDs fixos, inclusive quando o formato é menor.
// Guardamos só a configuração e as súmulas. Vagas e vencedores vêm dos resultados.
const names=['Semifinal 1','Semifinal 2','Grande final']
const mapsOf=playoffs=>playoffs.series.flatMap(s=>s.games)
const labelFor=g=>names[g.series-1]+' · mapa '+g.index
function validOrder(rows,seeds) {
  return Array.isArray(seeds) && seeds.length===4 && new Set(seeds).size===4 &&
    seeds.every((id,i)=>rows.some(row=>row.id===id && row.rank===rows[i].rank))
}

function bracket(state,rows,expose=false) {
  const {semis=1,final=3,maps={},order}=state.bracket || {}
  const ready=state.games.every(g=>g.score)
  const tie=ready && rows.slice(0,4).some(r=>r.tied)
  const resolved=tie && validOrder(rows,order)
  const seeds=!ready ? [] : !tie ? rows.slice(0,4).map(r=>r.id) : resolved ? order : []
  const series=[]
  function add(id,format,a=null,b=null) {
    const games=[], wins=[0,0]
    let winner=null
    for(let i=0;i<format && !winner;i++){
      const gameId=16+(id-1)*5+i
      const {map='',arena='',score=null,stats=[]}=maps[gameId] || {}
      const available=!!(a && b && (!i || games[i-1].score))
      games.push({id:gameId,series:id,index:i+1,a,b,map,arena,available,score,
        stats:!expose || score ? stats : []})
      if(score) {
        const side=Number(score[1]>score[0])
        if(++wins[side]>format/2) winner=side ? b : a
      }
    }
    series.push({id,format,a,b,games,wins,winner})
  }
  add(1,semis,seeds[0],seeds[3])
  add(2,semis,seeds[1],seeds[2])
  add(3,final,series[0].winner,series[1].winner)
  return {semis,final,ready,tied:tie && !resolved,resolved,seeds,series,champion:series[2].winner,
    ...(!expose && {rawStandings:rows})}
}

function ordered(rows,playoffs) {
  if(!playoffs.resolved) return rows
  const first=playoffs.seeds.map(id=>rows.find(r=>r.id===id))
  const rest=rows.filter(r=>!playoffs.seeds.includes(r.id))
  return first.map((r,i)=>({...r,rank:i+1,tied:false})).concat(rest.map((r,i)=>({
    ...r,rank:Math.max(5,r.rank),tied:rest.some((other,j)=>i!==j && other.rank===r.rank)
  })))
}

function configure(state,body,playoffs) {
  const config=state.bracket??={}
  if(body.action==='seeds'){
    check(playoffs.tied || playoffs.resolved,'Não há empate para resolver nas vagas do mata-mata.')
    check(body.reason?.trim(),'Informe o critério usado no desempate.')
    check(validOrder(playoffs.rawStandings,body.seeds),'Mantenha as posições já definidas e selecione equipes distintas entre as empatadas.')
    config.order=body.seeds
    return 'Desempate · '+body.seeds.map(id=>state.teams.find(t=>t.id===id).name).join(', ')
  }
  const {semis,final}=body
  check([1,3,5].includes(semis) && [1,3,5].includes(final),'Escolha MD1, MD3 ou MD5.')
  check(semis!==playoffs.semis || final!==playoffs.final,'Não há alterações para salvar.')
  Object.assign(config,{semis,final})
  return 'Semifinais MD'+semis+' · final MD'+final
}

function saveMap(state,g) {
  const config=state.bracket??={}
  const maps=config.maps??={}
  const {map,arena,score,stats}=g
  maps[g.id]={map,arena,score,stats}
}

function validateMap(score) {
  if(score===null) return
  check(Array.isArray(score) && score.length===2 && score.every(n=>Number.isInteger(n) && n>=0 && n<=999),
    'Preencha os dois placares do mapa.')
  const high=Math.max(...score), low=Math.min(...score)
  check(high===13 && low<=11 || high>=16 && (high-13)%3===0 && high-low>=2 && high-low<=4,
    'O mapa precisa de vencedor. Use 13 a 0–11 ou prorrogação, como 16 a 12–14 ou 19 a 15–17.')
}

// Impede que uma correção atribua frags ou vitórias a outros participantes.
function protect(before,after) {
  const next=mapsOf(after)
  for(const old of mapsOf(before).reverse()){
    if(!old.score && !old.stats.length) continue
    const g=next.find(item=>item.id===old.id)
    if(g && !g.score && !g.stats.length) continue
    check(g?.available && g.a===old.a && g.b===old.b,
      'Limpe primeiro o placar e as estatísticas de '+labelFor(old)+'. A alteração afetaria esse confronto.')
  }
}
module.exports={bracket,ordered,configure,saveMap,validateMap,protect,mapsOf,labelFor}
