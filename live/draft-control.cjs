'use strict'
const {randomBytes,randomUUID}=require('node:crypto')
const {isIPv4}=require('node:net')
const {check,hash,serverFields}=require('./input.cjs')
const {finish}=require('./engine.cjs')
const {accounts,updateCaptains}=require('./draft-sides.cjs')
const {fixtures}=require('./draft-round.cjs')

const {parseSteam,resolveProfile,account}=require('./draft-steam.cjs')

async function resolveCaptains(values,request=fetch,size=6) {
  check(values && typeof values==='object' && !Array.isArray(values),'Confira os capitães.')
  const entries=await Promise.all([1,2,3,4,5,6].slice(0,size).map(async team=>
    [team,(await resolveProfile(values[team],request,false)).id]))
  return Object.fromEntries(entries)
}

function saveCaptains(store,owner,state,values) {
  check(values && typeof values==='object' && !Array.isArray(values),'Confira os capitães.')
  const rows=[],ids=new Set()
  const roster=new Set(state.teams.flatMap(t=>t.players.map(account)).filter(Boolean))
  for(const team of state.teams) {
    const sid=parseSteam(values[team.id])
    const linked=account(team.players[0])
    check(!linked || sid===linked,'Altere o perfil Steam deste capitão em Equipes.')
    if(!sid) continue
    check(team.players[0],'Adicione o primeiro jogador da equipe antes de informar o Steam ID.')
    check(!ids.has(sid),'O mesmo Steam ID foi informado para dois capitães.')
    ids.add(sid)
    if(!linked) {
      check(!roster.has(sid),'Esse perfil Steam já está vinculado a outro jogador.')
      rows.push([team.players[0].id,sid])
    }
  }
  store.run('DELETE FROM draft_captains WHERE owner=?',owner)
  for(const [player,id] of rows) store.run('INSERT INTO draft_captains VALUES (?,?,?)',owner,player,id)
  const updated=accounts(store,owner,state.teams)
  for(const m of fixtures(store,owner)) {
    if(m.draft && updateCaptains(m,updated)) store.publish(m,m.updatedAt)
  }
}

// Somente arenas criadas pelo painel deste evento. Nunca enviar digest, logs ou chave administrativa.
function servers(store,owner) {
  return store.db.prepare(`SELECT s.data, s.digest IS NOT NULL AS ready,
    json_extract(m.data,'$.state.status') AS status FROM servers s
    LEFT JOIN matches m ON m.owner=s.owner AND m.id=json_extract(s.data,'$.matchId')
    WHERE s.owner=? AND json_extract(s.data,'$.draftArena')=1`).all(owner)
    .map(row=>{
      const {id,name,ip,port,active,lastAt,error,matchId}=JSON.parse(row.data)
      return {id,name,ip,port,active,hasToken:!!row.ready,lastAt,
        stale:!!lastAt && Date.now()-lastAt>store.timeout,error,busy:!!matchId && row.status!=='finished'}
    }).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR',{numeric:true}))
}

function control(store,owner,state,baseUrl,preview) {
  return {baseUrl,preview,captains:accounts(store,owner,state.teams),servers:servers(store,owner)}
}

function configure(store,owner,data,baseUrl) {
  const {action,id}=data
  const current=servers(store,owner)
  const entry=current.find(s=>s.id===id)
  check((action==='server' && !id) || entry,'Arena do evento não encontrada.',404)
  const s=entry ? store.owned('servers',owner,id) :
    {id:randomUUID(),owner,draftArena:true,matchId:null,lastAt:null,error:null}
  if(action==='server') {
    check(!entry?.busy,'Encerre o mapa antes de editar esta arena.',409)
    const fields=serverFields({name:data.name,ip:data.ip,port:data.port,active:data.active,
      baseUrl:baseUrl || 'http://127.0.0.1:8772',organization:'Glacon'})
    check(isIPv4(fields.ip) && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|127\.0\.0\.1$)/.test(fields.ip),
      'Informe o IPv4 privado da máquina com o CS2.')
    check(fields.name.length<=40 && !/[:/\\]|(?:\d{1,3}\.){3}\d{1,3}/.test(fields.name),
      'Use um nome público de até 40 caracteres, sem endereços.')
    check(!current.some(a=>a.id!==id && (a.name.toLowerCase()===fields.name.toLowerCase() ||
      a.ip===fields.ip && a.port===fields.port)),'Nome de arena ou endereço e porta já cadastrados.')
    if(entry && (fields.ip!==s.ip || fields.port!==s.port)) {
      store.run('UPDATE servers SET digest=NULL WHERE owner=? AND id=?',owner,id)
      s.lastAt=null
      s.error=null
    }
    if(!fields.active || fields.ip!==s.ip || fields.port!==s.port) {
      delete s.scan
      delete s.autoStatus
    }
    store.save(Object.assign(s,fields))
    return
  }
  if(action==='revoke') {
    store.run('UPDATE servers SET digest=NULL WHERE owner=? AND id=?',owner,id)
    delete s.scan
    delete s.autoStatus
    store.save(s)
    return
  }
  check(action==='rotate' && baseUrl && s.active,'Ative a arena e o receptor antes de gerar a configuração.')
  const token=randomBytes(32).toString('base64url')
  store.run('UPDATE servers SET digest=? WHERE owner=? AND id=?',hash(token),owner,id)
  store.save({...s,baseUrl,lastAt:null,error:null})
  const url=baseUrl+'/api/original/cs2/ingest/'+token
  return {url,commands:'log on\nlogaddress_add_http "'+url+'"\nlogaddress_list_http',
    remove:'logaddress_del_http "'+url+'"',filename:'ebcs_'+s.port+'_'+id.slice(0,8)+'.cfg'}
}

function change(store,owner,state,data,baseUrl) {
  return store.tx(()=>{
    check(data && state.version===data.version,'A agenda mudou. Atualize o painel.',409)
    if(data.action==='captains') {
      const current=accounts(store,owner,state.teams)
      if(data.previousCaptains!==undefined) check(state.teams.every(t=>current[t.id]===data.previousCaptains?.[t.id]),
        'Os capitães mudaram em outra aba. Atualize o painel e confira os IDs.',409)
      return saveCaptains(store,owner,state,data.captains)
    }
    if(['server','rotate','revoke'].includes(data.action)) return configure(store,owner,data,baseUrl)
    check(['side','finish'].includes(data.action),'Ação inválida.')
    const game=state.games.find(g=>g.id===data.gameId) ||
      state.playoffs?.series.flatMap(s=>s.games).find(g=>g.id===data.gameId)
    const match=fixtures(store,owner).find(m=>m.draft && m.config.reference==='Jogo '+game?.id)
    check(game && match && match.serverId && match.state.status!=='finished','Confira o vínculo do jogo.',409)
    if(data.action==='side') {
      check(data.ct===0 || data.ct===1,'Selecione a equipe que começou de CT.')
      match.draft.autoSide=false
      match.draft.manualCT=data.ct
      store.publish(match,match.updatedAt)
    } else {
      finish(match.state)
      store.publish(match,Date.now())
      store.draft.finalize(match)
    }
  })
}
module.exports={control,change,parseSteam,resolveCaptains}
