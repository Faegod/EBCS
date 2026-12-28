'use strict'
const path=require('node:path')
const duplas=[[5,2],[1,4],[6,3]]
const nomes=['','GZK','JNT','PREMIUM','WOLF','LANDIN','AGR']
const owner='glacon'
const hora=at=>at?new Date(at).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'}):'sem sinal'
const contadores=['kills','deaths','assists','damage','hs','mvps','utility','firstKills','openingDeaths',
  'clutches','k2','k3','k4','k5']
const combate=/^".{0,128}?<\d+><[^>]+><(?:CT|TERRORIST|T)>"(?: \[[\d .-]+\])? (?:killed |attacked |(?:flash-)?assisted killing |committed suicide|was killed by the bomb|triggered "(?:MVP|Planted_The_Bomb|Defused_The_Bomb)")/

// Em preparação, o motor oficial ignora as estatísticas. Conferir as contas
// nos blocos brutos em memória, sem promover o aquecimento a partida válida.
function verificar(db,liveDir,m,state) {
  const {account}=require(path.join(liveDir,'draft-steam.cjs'))
  const engine=require(path.join(liveDir,'engine.cjs'))
  const sides=require(path.join(liveDir,'draft-sides.cjs'))
  const s=JSON.parse(db.prepare('SELECT data FROM servers WHERE owner=? AND id=?').get(owner,m.draft.serverId).data)
  const n=['','Arena 1','Arena 2','Arena 3'].indexOf(s.name)
  if(n<1) throw Error('Confira os nomes das arenas da segunda rodada.')
  const par=duplas[n-1]
  const cap=sides.accounts({db},owner,state.teams)
  const times=new Map()
  for(const t of state.teams) for(const [i,p] of t.players.entries()) {
    const id=account(p) || (!i && cap[t.id])
    if(id) times.set(id,t.id)
  }
  function vazio() {
    const bruto=engine.create()
    bruto.tracker=sides.tracker(['',''],true)
    return bruto
  }
  let bruto=vazio(),falha=false
  const valido=m.state.liveGate==='playing'
  const inicio=valido ? engine.create({requireLive:true}) : null
  let ultimo,completo=false,conflito=false,fim=false,bytes=0,linhas=0
  const acoes=new Set(),extras=new Map()
  let anterior=0,sequencia=0
  const lotes=db.prepare('SELECT message FROM events WHERE game=? AND server=? ORDER BY id')
  function registrar(round,ids) {
    if(round<1) return
    const presentes=new Set([...ids,...Object.keys(bruto.tracker.seen)])
    const grupos=new Map(par.map(t=>[t,[]]))
    const outros=[]
    for(const id of presentes) {
      const t=times.get(id)
      const p=bruto.players[id]
      const valores=contadores.map(k=>p[k] ?? null)
      const ativo=valores.some(n=>n>0)
      if(grupos.has(t)) {
        grupos.get(t).push({id,ativo,lado:p.team===bruto.ct?'CT':'TR'})
        continue
      }
      outros.push(id)
      const atual=extras.get(id) || {t,fixo:0,valores:[]}
      // Ausência de coluna não equivale a zero. Qualquer mudança real dos
      // contadores de outro elenco impede tratar o registro como inativo.
      for(const [i,n] of valores.entries()) {
        if(n==null) continue
        if(atual.valores[i]!=null && atual.valores[i]!==n) conflito=true
        atual.valores[i]=n
      }
      atual.positivo ||= ativo
      atual.temDados=p.kills!=null && p.deaths!=null
      extras.set(id,atual)
    }
    const listas=[...grupos.values()]
    const dez=listas.every(l=>l.length===5)
    const opostos=dez && listas.every(l=>l.every(p=>p.lado===l[0].lado)) && listas[0][0].lado!==listas[1][0].lado
    if(dez && !opostos) conflito=true
    if(opostos) completo=true
    ultimo=grupos
    const confirmados=opostos && listas.every(l=>l.every(p=>p.ativo || acoes.has(p.id)))
    if(!confirmados || round<anterior) sequencia=0
    if(confirmados && round!==anterior) sequencia++
    for(const [id,e] of extras) {
      if(!confirmados || !outros.includes(id) || !e.temDados || round<anterior) e.fixo=0
      else if(round>anterior) e.fixo++
    }
    anterior=round
  }
  for(const {message} of lotes.iterate(m.id,m.draft.serverId)) {
    bytes+=Buffer.byteLength(message)
    if(bytes>12*1024*1024) throw Error(s.name+' · Registros acima de 12 MB. Confira o log original.')
    for(const raw of message.split(/\r?\n/)) {
      if(++linhas>200000 || raw.length>65536) throw Error(s.name+' · Confira o volume dos registros.')
      const line=raw.replace(/^\s*(?:L\s+)?(?:\d\d\/\d\d\/\d{4}|\d{4}-\d\d-\d\d)\s+-\s+\d\d:\d\d:\d\d(?:\.\d+)?(?::|\s+-)\s*/,'').trim()
      if(/^(?:Game Over\b|World triggered "(?:Match_End|Game_Over|Match_Interrupted|Match_Aborted)")/i.test(line)) fim=true
      if(inicio && inicio.liveGate!=='playing') {
        engine.feed(inicio,raw)
        continue
      }
      if(combate.test(line)) {
        for(const [,conta] of line.matchAll(/<\d+><([^>]+)><(?:CT|TERRORIST|T)>"/g)) {
          const id=engine.steam(conta)
          if(!id) continue
          acoes.add(id)
          if(!par.includes(times.get(id))) conflito=true
        }
      }
      if(bruto.block!=null || bruto.partial || /^(?:JSON_BEGIN|\{)/.test(line)) {
        if(engine.feed(bruto,raw,registrar).length) falha=true
        // Não herdar contadores ausentes nem posições de um bloco anterior.
        if(bruto.block==null && !bruto.partial) bruto=vazio()
      }
    }
  }
  const ativos=lista=>lista.filter(p=>p.ativo || acoes.has(p.id)).length
  const dezAtivos=ultimo && [...ultimo.values()].every(lista=>ativos(lista)===5)
  const dezEmCombate=dezAtivos && [...ultimo.values()].every(lista=>lista.every(p=>acoes.has(p.id)))
  const sobrando=new Map()
  for(const e of extras.values()) {
    const nome=nomes[e.t] || 'sem cadastro'
    sobrando.set(nome,(sobrando.get(nome)||0)+1)
    if(e.positivo && (valido || sequencia<3 || e.fixo<3)) conflito=true
    if(!e.temDados && !dezEmCombate) conflito=true
  }
  const elenco=ultimo ? [...ultimo].map(([t,l])=>{
    const lado=l.length && l.every(p=>p.lado===l[0].lado) ? ' '+l[0].lado : ''
    return nomes[t]+' '+ativos(l)+'/'+l.length+lado
  }).join(', ') : 'sem round_stats'
  const excedentes=sobrando.size ? ' · extras '+[...sobrando].map(([nome,n])=>nome+' '+n).join(', ') : ''
  const fase=valido?'início reconhecido':m.state.liveGate==='match'?'falta Match_Start':'falta anúncio LIVE ou BOA SORTE'
  const detalhe=s.name+' · '+hora(s.lastAt)+' · '+fase+' · ativos '+elenco+excedentes
  const erro=fim?'Há sinal de fim ou interrupção no CS2.':
    bruto.block!=null || bruto.partial || (falha && !completo)?'Registro incompleto. Confira o próximo envio da arena.':
    conflito?'Os jogadores divergem da escalação informada.':
    (valido || ultimo) && (!completo || !dezAtivos)?'Aguarde um round com os dez jogadores ativos em lados opostos.':''
  return {par,detalhe,erro,cap,valido}
}
function identificar(db,liveDir,m,state) {
  const {par,detalhe,erro,cap,valido}=verificar(db,liveDir,m,state)
  if(erro) throw Error(detalhe+' · '+erro)
  if(valido && !par.every(id=>m.draft.teams.includes(id))) {
    const t=m.state.tracker
    const [a,b]=par.map(id=>t?.seen[cap[id]])
    if(!t?.live || a==null || b==null || a===b) throw Error(detalhe+' · Confira os capitães e os lados.')
  }
  return par
}
module.exports={identificar,verificar}
