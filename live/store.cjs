'use strict'
const {DatabaseSync} = require('node:sqlite')
const {randomUUID, randomBytes} = require('node:crypto')
const {check,hash,serverFields,matchFields,mapFields,timeline,clean} = require('./input.cjs')
const engine = require('./engine.cjs')
const sides = require('./draft-sides.cjs')
const auto = require('./draft-auto.cjs')
const {recover}=require('./draft-recovery.cjs')
const {title:draftTitle,titles:draftTitles}=require('./draft-event.cjs')
require('../central-dados.js')
require('../ranking-data.js')

const directory = globalThis.ebcsPublic.players.map(({id,name}) => ({
  playerId:id,nick:name,steamId:globalThis.EBCSSeason.links.find(row=>row.playerId===id)?.steamId
}))
const bySteam = new Map(directory.filter(p=>p.steamId).map(p=>[p.steamId,p.playerId]))
const json = JSON.stringify
const parse = JSON.parse
const calendar = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'})
const day = time => calendar.format(time)
function identify(m,p) {
  p.playerId = (m.original ? null : bySteam.get(p.steamId)) ?? m.links[p.id] ?? null
  if (p.nick) p.nick = clean(p.nick)
  return p
}

// Somente projeções já liberadas pelo atraso. Cada mapa contribui uma vez.
function dailyFrags(rows) {
  const groups = new Map()
  const matches = []
  function group(owner,m,date) {
    const key=json([owner,m.championship,m.mode==='replay'?m.id:'live',date])
    if (!groups.has(key)) groups.set(key,{entries:[],boards:[]})
    return groups.get(key)
  }
  for (const {owner,data} of rows) {
    const {pastFrags=[],...m}=parse(data)
    if(draftTitles.includes(m.championship)) m.championship=draftTitle
    matches.push(m)
    m.fragsDay ??= day(m.updatedAt)
    group(owner,m,m.fragsDay).boards.push(m)
    for (const {date,players} of [{date:m.fragsDay,players:m.players},...pastFrags]) {
      group(owner,m,date).entries.push(...players)
    }
  }
  for (const {entries,boards} of groups.values()) {
    const sorted=rankFrags(entries)
    for (const m of boards) m.frags=sorted
  }
  return matches
}

function rankFrags(entries) {
  // Propagar apenas vínculos inequívocos dentro da mesma edição e dia.
  const linked=new Map()
  for (const {steamId,playerId} of entries) {
    if (!steamId || playerId==null) continue
    const conflict=linked.has(steamId) && linked.get(steamId)!==playerId
    linked.set(steamId,conflict ? null : playerId)
  }
  const totals=new Map()
  for (const p of entries) {
    if (!Number.isInteger(p.kills)) continue
    const playerId=p.playerId ?? linked.get(p.steamId) ?? null
    const key=playerId!=null ? 'ebcs:'+playerId : p.steamId || p.id
    // As versões vêm da mais recente para a mais antiga. IDs LAN são UUIDs por mapa.
    if (!totals.has(key)) totals.set(key,{nick:p.nick || 'Sem nick',kills:0,playerId})
    totals.get(key).kills+=p.kills
  }
  const sorted=[...totals.values()].sort((a,b)=>b.kills-a.kills || a.nick.localeCompare(b.nick,'pt-BR'))
  sorted.forEach((p,i)=>{
    const prev=sorted[i-1]
    p.rank=prev?.kills===p.kills ? prev.rank : i+1
  })
  return sorted
}
function results(m) {
  const maps = [...m.maps]
  if (m.state.status === 'finished') maps.push(sides.orient(m,engine.project(m.state)))
  const series = [0,0]
  for (const {score:[a,b]} of maps) {
    if (a !== b) series[Number(b>a)]++
  }
  return {series,maps}
}
function view(m) {
  const {id,config,updatedAt,replay} = m
  const draft=draftTitles.includes(config.championship)
  const data = sides.orient(m,engine.project(m.state,{draft}))
  if(draft) data.championship=draftTitle
  for (const p of data.players) identify(m,p)
  const {maps,series} = results(m)
  return {id,...config,updatedAt,replay,...data,series,maps:maps.map(({map,score})=>({map,score}))}
}
function stale(at,now,timeout) {
  return !!at && now-at > timeout
}
function replayState(total) {
  return {total,position:0,speed:1,playing:false,elapsed:0}
}
// Sem horário nem offsets, o mesmo texto pode ser legítimo após o anúncio.
// Registrar o lote na fase que ele abriu também impede repetir o próprio início.
function receipt(m,fingerprint,byPhase) {
  return byPhase ? (m.maps?.length??0)+':'+(m.logPhase||0)+':'+fingerprint : fingerprint
}
class Store {
  constructor(path, timeout=90000, original=false) {
    this.original=original
    this.timeout = timeout
    this.db = new DatabaseSync(path)
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000; PRAGMA synchronous=FULL')
    check(this.get('PRAGMA user_version').user_version <= 1,'Banco mais recente que o serviço')
    this.db.exec(`
      BEGIN;
      CREATE TABLE IF NOT EXISTS servers(id TEXT PRIMARY KEY, owner TEXT, digest TEXT UNIQUE, data TEXT);
      CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY, owner TEXT, data TEXT);
      CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, server TEXT, game TEXT, at INTEGER,
        fingerprint TEXT, message TEXT, error TEXT, UNIQUE(server,game,fingerprint));
      CREATE INDEX IF NOT EXISTS receipt ON events(server,id DESC);
      CREATE INDEX IF NOT EXISTS batches ON events(server,fingerprint);
      CREATE TABLE IF NOT EXISTS versions(id INTEGER PRIMARY KEY, game TEXT, publish INTEGER, data TEXT);
      CREATE INDEX IF NOT EXISTS release ON versions(game,publish DESC,id DESC);
      CREATE TABLE IF NOT EXISTS replay(game TEXT, seq INTEGER, ms INTEGER, line TEXT, PRIMARY KEY(game,seq));
      PRAGMA user_version=1;
      COMMIT;
    `)
    this.running = new Set()
    for (const row of this.db.prepare("SELECT data FROM matches WHERE json_extract(data,'$.replay.playing')=1").all()) {
      const m = parse(row.data)
      m.replay.playing=false
      this.publish(m,Date.now())
    }
  }
  get(sql,...params) { return this.db.prepare(sql).get(...params) }
  run(sql,...params) { return this.db.prepare(sql).run(...params) }
  tx(fn) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result=fn()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }
  owned(table,owner,id) {
    check(typeof id==='string','Identificador ausente')
    const row=this.get('SELECT data FROM '+table+' WHERE owner=? AND id=?',owner,id)
    check(row,'Registro não encontrado',404)
    return parse(row.data)
  }
  authenticate(digest) {
    const row=this.get('SELECT data FROM servers WHERE digest=?',digest)
    const server=row && parse(row.data)
    check(server?.active,'Credencial inválida ou inativa',401)
    return server
  }
  save(item) {
    const table=item.config ? 'matches' : 'servers'
    this.run('INSERT INTO '+table+' (id,owner,data) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',
      item.id,item.owner,json(item))
  }
  publish(m,now) {
    if (['live','halftime','overtime','finished'].includes(m.state.status) ||
        Object.values(m.state.players).some(p=>p.kills!=null)) m.mapDay ??= day(now)
    m.updatedAt=now
    this.save(m)
    if(m.draft) this.draft?.schedule(m,now)
    if (m.config.mode==='sandbox') return
    if (sides.initialCT(m)===null || m.draft?.rosterAuto && m.draft.resultIssue) {
      this.run('DELETE FROM versions WHERE game=?',m.id)
      return
    }
    const version=view(m)
    version.fragsDay=m.mapDay ?? day(now)
    version.pastFrags=m.maps.map(map=>({
      date:map.date ?? version.fragsDay,
      players:map.players.map(({id,steamId,nick,kills})=>identify(m,{id,steamId,nick,kills}))
    })).reverse()
    this.run('INSERT INTO versions(game,publish,data) VALUES (?,?,?)',m.id,now+m.config.delay*1000,json(version))
    // Conservar a versão visível e as versões ainda sob atraso.
    this.run('DELETE FROM versions WHERE game=? AND id < (SELECT id FROM versions WHERE game=? AND publish<=? ORDER BY publish DESC,id DESC LIMIT 1)',m.id,m.id,now)
  }
  public(now=Date.now()) {
    const rows=this.db.prepare(`SELECT m.owner,v.data FROM matches m JOIN versions v ON v.id=(
      SELECT id FROM versions WHERE game=m.id AND publish<=? ORDER BY publish DESC,id DESC LIMIT 1)
      WHERE json_type(m.data,'$.draft') IS NULL ORDER BY v.id DESC`).all(now)
    const matches=dailyFrags(rows)
    for (const m of matches) {
      m.stale=m.mode==='live' && !['finished','interrupted'].includes(m.status) &&
        stale(m.updatedAt+m.delay*1000,now,this.timeout)
    }
    return {matches}
  }
  admin(owner,now=Date.now()) {
    const servers=this.db.prepare('SELECT data,digest IS NOT NULL AS hasToken FROM servers WHERE owner=?').all(owner).map(row=>{
      const s=parse(row.data)
      delete s.owner
      delete s.scan
      const logs=this.db.prepare('SELECT at,substr(message,-4000) AS text,error FROM events WHERE server=? AND id>? ORDER BY id DESC LIMIT 30').all(s.id,s.historyFrom || 0)
      delete s.historyFrom
      return {...s,hasToken:!!row.hasToken,logs,stale:stale(s.lastAt,now,this.timeout)}
    })
    const matches=this.db.prepare('SELECT data FROM matches WHERE owner=? ORDER BY rowid DESC').all(owner).map(row=>{
      const m=parse(row.data)
      return {...view(m),serverId:m.serverId,stale:servers.find(s=>s.id===m.serverId)?.stale}
    })
    return {servers,matches,players:this.original ? [] : directory}
  }
  receive(digest,raw,offset,expected) {
    return this.tx(()=>{
      const s=this.authenticate(digest)
      const m=s.matchId && this.owned('matches',s.owner,s.matchId)
      // Um lote já na fila pode ter sido precedido pela identificação automática.
      check(s.matchId===expected || (m?.draft?.rosterAuto && m.draft.previous===expected &&
        m.draft.serverId===s.id),'Vínculo alterado durante o envio',409)
      check(m?.config.mode!=='replay','Este servidor está em replay',409)
      const automatic=this.draft && s.draftArena && (!s.mode || s.mode==='live')
      const parts=automatic ? engine.splitGames(raw,!!m?.state.regulation) : [raw]
      let processed=false
      for(const [i,part] of parts.entries()) {
        const current=i ? s.matchId && this.owned('matches',s.owner,s.matchId) : m
        const fingerprint=hash(offset+'\n'+part)
        const native=/^[^|]+\|\d+\|\d+$/.test(offset)
        const timed=engine.hasTimestamp(part)
        const acrossGames=native || (automatic && timed)
        if(acrossGames && this.get('SELECT 1 FROM events WHERE server=? AND fingerprint=?',s.id,fingerprint)) continue
        if(automatic && current?.state.regulation && current.state.status!=='finished' && engine.hasPreparation(part)) {
          engine.finish(current.state)
          this.publish(current,current.updatedAt)
          this.draft.finalize(current)
        }
        // Depois de um encerramento antecipado no painel, os últimos rounds
        // ainda pertencem ao histórico antigo até a preparação seguinte.
        const monitoring=automatic && (!current || current.state.status==='finished' &&
          (s.scan || engine.hasPreparation(part)))
        if(monitoring && (!s.scan || ['finished','interrupted'].includes(s.scan.state.status))) s.scan=auto.scan()
        const target=monitoring ? s.scan : current
        const byPhase=(monitoring || current?.config.mode==='live') && !native && !timed
        if(!acrossGames && this.get('SELECT 1 FROM events WHERE server=? AND fingerprint=? AND game=?',
          s.id,receipt(target,fingerprint,byPhase),target?.id || '')) continue
        this.process(s,target,clean(part),fingerprint,Date.now(),byPhase)
        processed=true
      }
      return processed ? {ok:true} : {duplicate:true}
    })
  }
  process(s,m,text,fingerprint,now,byPhase=false) {
    s.lastAt=now
    s.error=null
    if (m && m===s.scan) {
      const gate=m.state.liveGate
      // As semifinais são liberadas apenas após as 15 súmulas. Um único
      // lote pode conter o jogo inteiro antes da identificação dos elencos.
      if(gate!=='playing' || m.state.groupStage===undefined)
        m.state.groupStage=this.draft.groupsPending(s.owner)
      if(gate!=='playing' || !m.state.lineup) m.state.lineup=this.draft.roster(s.owner)
      const errors=engine.feed(m.state,text)
      if(gate!==m.state.liveGate) m.logPhase++
      s.error=errors.join(' · ') || null
      if(m.state.liveGate!=='playing') {
        delete m.issue
        s.autoStatus=m.state.liveGate==='match' ? 'Aguardando Match_Start' : 'Aguardando início oficial'
      } else {
        if(errors.length || m.state.status==='interrupted') m.issue='Log incompleto. Confira a partida.'
        if(!m.issue && m.state.status==='finished') m.issue=auto.checkLog(this,s,m,text)
        const result=m.issue ? {issue:m.issue} : this.draft.discover(s,now)
        if(result.game) {
          s.matchId=m.id
          s.mode='live'
          delete s.scan
          delete s.autoStatus
          if(m.state.status==='finished') {
            this.draft.finalize(this.owned('matches',s.owner,m.id))
          }
        } else {
          m.issue=result.issue
          s.autoStatus=result.issue || result.waiting
          if(m.state.status==='finished') s.autoStatus='Sem vínculo · '+s.autoStatus
        }
      }
    } else if (m && !['finished','interrupted'].includes(m.state.status)) {
      // Vínculos de versões anteriores ainda na preparação também aguardam
      // o anúncio. Uma partida já em curso continua sem perder os rounds.
      if (m.config.mode==='live' && m.state.liveGate===undefined) {
        m.state.liveGate=['waiting','warmup','knife'].includes(m.state.status) ? 'announcement' : 'playing'
      }
      const previousGate=m.state.liveGate
      if(m.draft) m.state.groupStage=!m.draft.playoff
      const errors=engine.feed(m.state,text)
      if(m.config.mode==='live' && previousGate!==m.state.liveGate) m.logPhase=(m.logPhase||0)+1
      s.error=errors.join(' · ') || null
      if(m.draft?.rosterAuto) {
        m.draft.resultIssue ||= auto.verify(m) || (errors.length ? 'Log incompleto. Confira a partida.' : undefined)
        if(m.state.status==='finished') m.draft.resultIssue ||= auto.checkLog(this,s,m,text)
        if(m.state.status==='interrupted' || m.state.rosterReset) engine.finish(m.state)
      }
      if(!m.replay) this.publish(m,now)
      if(m.state.status==='finished') this.draft?.finalize(m)
    }
    if(m?.replay) this.publish(m,now)
    this.run('INSERT INTO events(server,game,at,fingerprint,message,error) VALUES(?,?,?,?,?,?)',
      s.id,m?.id || '',now,receipt(m,fingerprint,byPhase),text,s.error)
    this.save(s)
    if(this.draft && m && !m.state.regulation && ['finished','interrupted'].includes(m.state.status) &&
      /JSON_END|round_stats|Game Over:/i.test(text)) {
      // O reconhecimento e um encerramento prematuro podem chegar juntos.
      const bound=m.draft ? m : s.matchId===m.id && this.owned('matches',s.owner,m.id)
      if(bound?.draft) recover(this.draft,bound)
    }
  }
  // Usado dentro da transação do Live Control ou da rodada completa do Draft.
  bind(owner,b,now,draft,probe) {
    const {id}=b
    const s=this.owned('servers',owner,b.serverId)
    const m=id ? this.owned('matches',owner,id) : {id:probe?.id??randomUUID(),owner,original:this.original,config:matchFields(b),maps:[],links:{},initial:mapFields(b)}
    if (id) {
      check(!m.serverId || m.serverId===s.id,'Partida já vinculada a outro servidor',409)
      if(m.serverId===s.id) return {ok:true,id}
    } else {
      m.state=probe?.state??engine.create({...m.initial,requireLive:m.config.mode==='live'})
      if(probe) {
        m.logPhase=probe.logPhase
        m.logDigest=probe.logDigest
        m.state.rosterBound=true
      }
      if(draft) {
        const {captains,...metadata}=draft
        m.draft=metadata
        if(!probe && this.draft) m.state.lineup=this.draft.roster(owner)
        if(draft.autoSide) m.state.tracker=sides.tracker(captains)
      }
      if(m.config.mode==='replay') m.replay=replayState(0)
      const {championship,reference}=m.config
      const names=draftTitles.includes(championship) ? draftTitles : [championship,championship]
      const duplicate=this.get(`SELECT id FROM matches WHERE owner=? AND json_extract(data,'$.archived') IS NULL AND json_extract(data,'$.config.championship') IN (?,?)
        AND json_extract(data,'$.config.reference')=? AND json_extract(data,'$.config.mode')='live'`,owner,...names,reference)
      check(m.config.mode!=='live' || !duplicate,'Confronto já cadastrado. Selecione a partida existente.',409)
    }
    this.detach(s,now)
    if((s.mode && s.mode!==m.config.mode) || (!s.mode && m.config.mode==='replay')) {
      this.run('UPDATE servers SET digest=NULL WHERE id=?',s.id)
      s.lastAt=null
      s.historyFrom=this.get('SELECT max(id) AS id FROM events WHERE server=?',s.id).id
    }
    s.mode=m.config.mode
    s.matchId=m.id
    delete s.scan
    delete s.autoStatus
    if(draft) s.lastAt=null
    s.error=null
    m.serverId=s.id
    this.save(s)
    this.publish(m,now)
    return {ok:true,id:m.id}
  }
  action(owner,b,now=Date.now()) {
    check(b && typeof b==='object')
    return this.tx(()=>{
      const {action,id}=b
      const server=key=>this.owned('servers',owner,key)
      const match=key=>this.owned('matches',owner,key)
      if (action==='server') {
        const s=id ? server(id) : {owner,id:randomUUID(),lastAt:null,error:null,matchId:null}
        Object.assign(s,serverFields(b))
        this.save(s)
        return {ok:true,id:s.id}
      }
      if (['rotate','revoke','delete','detach'].includes(action)) {
        const s=server(id)
        if(action==='detach') {
          this.detach(s,now)
          s.matchId=null
          s.error=null
          this.save(s)
          return {ok:true}
        }
        if(action==='delete') {
          this.detach(s,now)
          this.run('DELETE FROM servers WHERE id=?',id)
          return {ok:true}
        }
        const token=action==='rotate' ? randomBytes(32).toString('base64url') : null
        this.run('UPDATE servers SET digest=? WHERE id=?',token && hash(token),id)
        return {ok:true,token}
      }
      if (action==='bind') return this.bind(owner,b,now)
      const m=match(id)
      if (action==='link') {
        check(!this.original,'O modo Original não utiliza cadastros da demonstração')
        const p=view(m).players.find(p=>p.id===b.identity)
        check(p && !bySteam.has(p.steamId),'Identidade não editável')
        check(b.playerId===null || directory.some(row=>row.playerId===b.playerId),'Cadastro desconhecido')
        check(b.playerId===null || !view(m).players.some(q=>q.id!==p.id && q.playerId===b.playerId),'Cadastro já vinculado')
        m.links[p.id]=b.playerId
      } else if(action==='next') {
        const {series,maps}=results(m)
        check(m.state.status==='finished' && maps.length<m.config.format && Math.max(...series)<m.config.format/2,'Série encerrada ou mapa ainda aberto')
        maps.at(-1).date=m.mapDay ?? day(m.updatedAt)
        m.maps=maps
        delete m.mapDay
        m.initial=mapFields(b)
        m.state=engine.create({...m.initial,requireLive:m.config.mode==='live'})
        if (m.replay) m.replay=replayState(0)
      } else if(action==='resume') {
        check(m.serverId && m.state.status==='interrupted','Vincule uma partida interrompida')
        m.state.status=m.previous || (m.state.overtime?'overtime':'live')
      } else if(action==='finish' || action==='interrupt') {
        check(m.state.status!=='finished','Mapa encerrado')
        if(action==='finish') engine.finish(m.state)
        else this.interrupt(m)
        if(m.replay) m.replay.playing=false
      } else if(action==='import' || action==='replay') {
        check(m.replay && m.serverId,'Vincule um servidor de replay')
        this.control(m,b,now)
      } else check(false,'Ação inválida')
      this.publish(m,now)
      if(action==='finish') this.draft?.finalize(m)
      return {ok:true,id}
    })
  }
  interrupt(m) {
    if(!['interrupted','finished'].includes(m.state.status)) {
      m.previous=m.state.status
      m.state.status='interrupted'
    }
  }
  detach(s,now) {
    if(!s.matchId) return
    const m=this.owned('matches',s.owner,s.matchId)
    m.serverId=null
    if(m.replay) m.replay.playing=false
    this.interrupt(m)
    this.publish(m,now)
  }
  control(m,b,now) {
    const r=m.replay
    if(b.action==='import') {
      check(typeof b.text==='string' && Buffer.byteLength(b.text)<=16*1024*1024,'Limite de 16 MiB')
      const rows=timeline(b.text)
      this.run('DELETE FROM replay WHERE game=?',m.id)
      const insert=this.db.prepare('INSERT INTO replay VALUES(?,?,?,?)')
      rows.forEach(([ms,line],i)=>insert.run(m.id,i,ms,line))
      m.replay=replayState(rows.length)
      delete m.mapDay
      m.state=engine.create(m.initial)
      m.links={}
      return
    }
    check(r.total,'Importe um arquivo primeiro')
    if(r.playing) r.elapsed+=Math.max(0,now-r.anchor)*r.speed
    r.anchor=now
    switch(b.command) {
      case 'start': r.playing=r.position<r.total; break
      case 'pause': r.playing=false; break
      case 'speed': check([1,2,5,10].includes(b.speed)); r.speed=b.speed; break
      case 'restart':
        delete m.mapDay
        m.state=engine.create(m.initial)
        m.links={}
        m.replay={...replayState(r.total),speed:r.speed}
        break
      case 'step': r.playing=false; this.advance(m,now,true); break
      default: check(false)
    }
    if(m.replay.playing) this.running.add(m.id)
  }
  advance(m,now,step) {
    const r=m.replay
    const elapsed=r.elapsed+(step?0:Math.max(0,now-r.anchor)*r.speed)
    const rows=this.db.prepare('SELECT line,ms FROM replay WHERE game=? AND seq>=? ORDER BY seq LIMIT 512').all(m.id,r.position)
    const ready=rows.filter(row=>row.ms<=(step?rows[0]?.ms:elapsed))
    if(!ready.length) return
    r.position+=ready.length
    r.elapsed=step ? ready[0].ms : elapsed
    r.anchor=now
    if(r.position===r.total) r.playing=false
    const s=this.owned('servers',m.owner,m.serverId)
    this.process(s,m,ready.map(row=>row.line).join('\n')+'\n',null,now)
    if(!r.playing) this.running.delete(m.id)
  }
  tick(now=Date.now()) {
    this.draft?.tick(now)
    for(const id of this.running) {
      const m=parse(this.get('SELECT data FROM matches WHERE id=?',id).data)
      if(!m.replay.playing || !m.serverId) this.running.delete(id)
      else this.tx(()=>this.advance(m,now,false))
    }
  }
}
module.exports={Store}
