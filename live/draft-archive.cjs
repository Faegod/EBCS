'use strict'
const {check,clean}=require('./input.cjs')
const {fixtures}=require('./draft-round.cjs')
const {mapsOf}=require('./draft-playoffs.cjs')
const {title}=require('./draft-event.cjs')
const {attach}=require('./draft-replay.cjs')

function schema(store) {
  store.db.exec(`
    CREATE TABLE IF NOT EXISTS draft_archive (
      owner TEXT, version INTEGER, snapshot TEXT NOT NULL, sources TEXT NOT NULL,
      PRIMARY KEY(owner,version));
    CREATE TABLE IF NOT EXISTS draft_legacy (
      id INTEGER PRIMARY KEY, owner TEXT, digest TEXT, summary TEXT NOT NULL, content TEXT NOT NULL,
      UNIQUE(owner,digest));
    CREATE TABLE IF NOT EXISTS draft_files (
      owner TEXT, digest TEXT, content TEXT NOT NULL, PRIMARY KEY(owner,digest));
    CREATE INDEX IF NOT EXISTS events_game ON events(game,id);
  `)
}

function directory(store,owner,teams) {
  const entries=new Map()
  for(const p of globalThis.ebcsPublic.players) {
    const link=globalThis.EBCSSeason.links.find(l=>l.playerId===p.id)
    const steamUrl=link ? 'https://steamcommunity.com/profiles/'+link.steamId : ''
    entries.set(steamUrl || p.name,{nick:p.name,steamUrl,avatar:link?.avatar})
  }
  function add({nick,steamUrl,avatar}) {
    if(steamUrl) entries.set(steamUrl,{nick,steamUrl,avatar})
  }
  for(const row of store.db.prepare('SELECT snapshot FROM draft_archive WHERE owner=? ORDER BY version').iterate(owner))
    JSON.parse(row.snapshot).players.forEach(add)
  for(const t of teams) t.players.forEach(add)
  const linked=new Set([...entries.values()].filter(p=>p.steamUrl).map(p=>p.nick.toLowerCase()))
  return [...entries.values()].filter(p=>p.steamUrl || !linked.has(p.nick.toLowerCase()))
    .sort((a,b)=>a.nick.localeCompare(b.nick,'pt-BR'))
}

// Os arquivos importados e os lotes das arenas nunca fazem parte do instantâneo público.
function current(store,owner) {
  const snapshot=require('./draft.cjs').publicDraft(store,owner,false)
  const row=store.get('SELECT data FROM draft_revisions WHERE owner=? AND version=?',owner,snapshot.version)
  const files=row && JSON.parse(row.data).files
  return {snapshot,sources:sourcesFor(store,owner,snapshot,files)}
}

function sourcesFor(store,owner,snapshot,files) {
  const matches=fixtures(store,owner)
  const sources={}
  for(const game of snapshot.games.concat(mapsOf(snapshot.playoffs))) {
    if(!game.score) continue
    const m=matches.find(m=>m.draft && m.config.reference==='Jogo '+game.id)
    if(files?.[game.id]) sources[game.id]={file:files[game.id]}
    else if(m && store.get('SELECT 1 FROM events WHERE game=? AND server=? LIMIT 1',m.id,m.draft.serverId))
      sources[game.id]={match:m.id,server:m.draft.serverId}
  }
  return sources
}

function replays(store,owner,snapshot,files) {
  attach(store,owner,snapshot,sourcesFor(store,owner,snapshot,files),read)
}

function archive(store,owner) {
  const matches=fixtures(store,owner)
  check(matches.every(m=>m.state.status==='finished'),'Encerre os jogos em andamento antes de trocar de competição.',409)
  const {snapshot,sources}=current(store,owner)
  for(const {data} of store.db.prepare('SELECT data FROM servers WHERE owner=?').all(owner)) {
    const arena=JSON.parse(data)
    const bound=matches.some(m=>m.id===arena.matchId)
    if(!bound && !arena.draftArena) continue
    check(!arena.scan || arena.scan.state.liveGate!=='playing' ||
      ['finished','interrupted'].includes(arena.scan.state.status),'Há uma partida em identificação na arena '+arena.name+'.',409)
    if(bound) arena.matchId=null
    delete arena.scan
    delete arena.autoStatus
    store.save(arena)
  }
  if(snapshot.version) store.run('INSERT INTO draft_archive VALUES(?,?,?,?)',owner,snapshot.version,
    JSON.stringify(snapshot),JSON.stringify(sources))
  for(const m of matches) {
    m.archived=snapshot.version
    m.serverId=null
    store.save(m)
  }
  store.run('DELETE FROM draft_captains WHERE owner=?',owner)
}

function editions(store,owner,privateView=false,includeCurrent=true) {
  const editions=[]
  function append({snapshot,sources}) {
    const games=snapshot.games.concat(mapsOf(snapshot.playoffs))
    if(!games.some(g=>g.score)) return
    attach(store,owner,snapshot,sources,read)
    for(const game of games) game.log=privateView && !!sources[game.id]
    editions.push({...snapshot,id:snapshot.version,title:snapshot.title || title,
      date:snapshot.date || '2026-12-27',kind:snapshot.kind || 'campeonato'})
  }
  if(includeCurrent) append(current(store,owner))
  for(const row of store.db.prepare('SELECT snapshot,sources FROM draft_archive WHERE owner=? ORDER BY version DESC').iterate(owner))
    append({snapshot:JSON.parse(row.snapshot),sources:JSON.parse(row.sources)})
  if(!privateView) return {editions}
  const records=store.db.prepare('SELECT id,summary FROM draft_legacy WHERE owner=? ORDER BY id').all(owner)
    .map(row=>({...JSON.parse(row.summary),log:[0,row.id]}))
  return {editions,records}
}

function download(store,owner,version,game) {
  if(version===0) {
    const row=store.get('SELECT content FROM draft_legacy WHERE owner=? AND id=?',owner,game)
    check(row,'Registro da LAN indisponível.',404)
    return clean(row.content)
  }
  const archived=store.get('SELECT sources FROM draft_archive WHERE owner=? AND version=?',owner,version)
  const source=archived ? JSON.parse(archived.sources)[game] :
    store.get('SELECT max(version) AS v FROM draft_revisions WHERE owner=?',owner).v===version &&
    current(store,owner).sources[game]
  check(source,'Log indisponível. Atualize o acervo.',404)
  return read(store,owner,source)
}

function read(store,owner,source) {
  const text=source.file ? store.get('SELECT content FROM draft_files WHERE owner=? AND digest=?',owner,source.file)?.content :
    store.db.prepare('SELECT message FROM events WHERE game=? AND server=? ORDER BY id')
      .all(source.match,source.server).map(r=>r.message).join('\n')
  check(text,'O log não está disponível.',404)
  return clean(text)
}

module.exports={schema,directory,archive,editions,download,replays}
