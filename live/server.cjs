'use strict'
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const {homedir} = require('node:os')
const {Store} = require('./store.cjs')
const {Draft,publicDraft,refreshAvatars} = require('./draft.cjs')
const {draftLive} = require('./draft-live.cjs')
const {logImports,maxBytes}=require('./draft-log.cjs')
const archive=require('./draft-archive.cjs')
const eventControl = require('./draft-control.cjs')
const {resolveTeam}=require('./draft-steam.cjs')
const {access,pinRecord} = require('./draft-access.cjs')
const {check,hash,origin} = require('./input.cjs')
const root = path.resolve(__dirname,'..')
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.webp':'image/webp',
  '.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.mp4':'video/mp4','.jpg':'image/jpeg'}
function site(req,res,url) {
  if(url==='/' || url==='/EBCS') return res.writeHead(302,{Location:'/EBCS/'}).end()
  const name=url==='/EBCS/' ? 'index.html' : url.slice(6)
  check(url.startsWith('/EBCS/') && (/^(?:assets\/(?:[\w-]+\/)*)?[\w-]+\.\w+$/.test(name) ||
    /^times\/[1-6](?:\.jpg|-alpha\.png)$/.test(name)),'Página não encontrada',404)
  const type=/^assets\/mirage\/(map|preview)\.bin$/.test(name) ? 'application/octet-stream' :
    name==='assets/mirage/demoparser_bg.wasm' ? 'application/wasm' :
    name==='draft.json' || /^assets\/replays\/[a-f0-9]{64}\.json$/.test(name) ? 'application/json' : types[path.extname(name)]
  const file=path.join(root,name)
  check(type && fs.statSync(file,{throwIfNoEntry:false})?.isFile(),'Página não encontrada',404)
  if(name==='draft-admin.html') {
    res.setHeader('X-Robots-Tag','noindex, nofollow')
    res.setHeader('Content-Security-Policy',
      "default-src 'self'; frame-src http://127.0.0.1:3217; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'")
  }
  if(name==='controle.html') res.setHeader('Content-Security-Policy',
    "default-src 'self'; connect-src 'self' https: http:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'")
  res.writeHead(200,{'Content-Type':type})
  fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res)
}
function send(res,status,data) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify(data))
}
async function body(req,limit) {
  check(!(Number(req.headers['content-length'])>limit),'Lote muito grande',413)
  let length=0
  const chunks=[]
  for await(const chunk of req.iterator({destroyOnReturn:false})) {
    length+=chunk.length
    check(length<=limit,'Lote muito grande',413)
    chunks.push(chunk)
  }
  check(length,'Envie um corpo não vazio')
  return Buffer.concat(chunks).toString('utf8')
}
function limiter() {
  const counts=new Map()
  let window=0
  return (key,limit)=>{
    const now=Math.floor(Date.now()/10000)
    if(now!==window) { window=now; counts.clear() }
    const count=(counts.get(key)||0)+1
    check(count<=limit,'Muitas requisições',429)
    counts.set(key,count)
  }
}
// O endereço compartilhado na LAN entrega exclusivamente o Draft e a consulta pública.
function publicServer(original,owner) {
  const limit=limiter()
  const files=new Set(['draft.html','draft.css','draft.js','central-maps.js','central.css','brasilia.svg',
    'replay.js','replay-demo.js','replay-dem-worker.js','replay-3d.js','replay-fx.js','replay-data.js','replay-maps.js','replay.css','replay-catalog.js',
    'acervo.js','acervo.css','central-dados.js','ranking-data.js','draft-mvp.js','draft-mvp.css','mvp-engine.js',
    'arena.css','partidas.css','motion.css','arena.js','motion.js','atmosfera.js','assets/ct-brasilia.webp',
    'assets/ebcs-160.webp','assets/anton.woff2','assets/display.woff2','assets/inter.woff2'])
  return http.createServer((req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    const url=req.url.split('?')[0]
    try {
      check(req.method==='GET','Somente leitura.',405)
      if(url==='/' || url==='/EBCS/' || url==='/EBCS') return res.writeHead(302,{Location:'/EBCS/draft.html'}).end()
      if(url==='/api/original/draft/archive') {
        limit(req.socket.remoteAddress,30)
        return send(res,200,archive.editions(original,owner))
      }
      if(url==='/api/original/draft/live') {
        limit(req.socket.remoteAddress,300)
        return send(res,200,draftLive(original,owner))
      }
      if(url==='/api/original/draft') {
        limit(req.socket.remoteAddress,300)
        return send(res,200,publicDraft(original,owner))
      }
      const name=url.slice(6)
      check(files.has(name) || /^assets\/mirage\/(?:(?:map|preview)\.bin|(?:three|demoparser)\.js|demoparser_bg\.wasm)$/.test(name) || /^assets\/radar\/[a-z0-9]+\.(jpg|webp)$/.test(name) || /^assets\/replays\/[a-f0-9]{64}\.json$/.test(name) ||
        /^assets\/draft\/[1-6](?:\.jpg|-alpha\.png)$/.test(name) || /^assets\/maps\/[a-z0-9]+\.webp$/.test(name) ||
        /^times\/[1-6](?:\.jpg|-alpha\.png)$/.test(name),'Página não encontrada.',404)
      return site(req,res,url)
    } catch(error) {
      if(!res.headersSent) send(res,error.status||500,{error:error.status?error.message:'Draft indisponível.'})
      req.resume()
    }
  })
}
function service({db,admins,origins=[],timeout,proxy=false,pastaListas,prototipo=false,chaveBot,draftOwner,draftPin,draftSync,draftPreview=false,steamRequest}) {
  const controleLocal=prototipo && !proxy && !admins ? require('node:crypto').randomUUID() : undefined
  if(controleLocal) admins={local:controleLocal}
  const keys=new Map()
  for(const [owner,key] of Object.entries(admins)) {
    check(owner && typeof key==='string' && /^[\w-]{32,128}$/.test(key) && !keys.has(hash(key)),
      'Use chaves distintas com 32 a 128 caracteres base64url')
    keys.set(hash(key),owner)
  }
  check(keys.size,'Informe pelo menos um administrador')
  if(draftOwner || draftPin) check(!controleLocal && draftOwner && Object.hasOwn(admins,draftOwner),
    'Configure a organização do Draft no serviço Live.')
  const sessions=draftPin ? access(draftPin) : null
  const allowed=new Set(origins.map(origin))
  const listas=pastaListas && require('../agente/gestao.cjs').gestao(pastaListas)
  const chaveLocal=prototipo && !proxy ? require('node:crypto').randomUUID() : null
  if(chaveBot) check(/^[\w-]{32,128}$/.test(chaveBot) && !keys.has(hash(chaveBot)), 'Use uma chave exclusiva para o bot')
  const showcase=new Store(db,timeout)
  const original=new Store(db===':memory:' ? db : db+'.original.sqlite',timeout,true)
  const draft=controleLocal ? null : new Draft(original,!!sessions)
  const logs=logImports()
  function syncPhotos() {
    return refreshAvatars(original,draftOwner,steamRequest)
      .catch(()=>console.error('Não foi possível atualizar as fotos da Steam.'))
  }
  if(draftOwner && draft) syncPhotos()
  function receiverUrl() {
    const address=receiver.address()
    return address ? 'http://'+address.address+':'+address.port : ''
  }
  function readDraft(owner,data,local,logEntry) {
    const state=draft.read(owner,data,logEntry)
    state.receiver=receiver.listening
    if(local && sessions && owner===draftOwner) {
      state.control=eventControl.control(original,owner,state,receiverUrl(),draftPreview)
      state.directory=archive.directory(original,owner,state.teams)
    }
    return state
  }
  const limit=limiter()
  const queues=new Map()
  const loop=setInterval(()=>{
    for(const store of [showcase,original]) {
      try {store.tick()} catch {console.error('Falha ao processar replay. Confira o banco.')}
    }
  },200)
  async function handle(req,res,fromArena=false) {
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Frame-Options','DENY')
    const h=req.headers
    const client=proxy ? h['x-real-ip'] || req.socket.remoteAddress : req.socket.remoteAddress
    const pathName=req.url.split('?')[0]
    const isOriginal=pathName.startsWith('/api/original/')
    const store=isOriginal ? original : showcase
    const url=isOriginal ? pathName.replace('/api/original/','/api/') : pathName
    try {
      check(!proxy || h['x-forwarded-proto']==='https','HTTPS obrigatório',403)
      if(req.method==='GET' && !url.startsWith('/api/')) return site(req,res,url)
      if(h.origin && allowed.has(h.origin)) {
        res.setHeader('Access-Control-Allow-Origin',h.origin)
        res.setHeader('Vary','Origin')
        res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type')
        res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS')
        if(h['access-control-request-private-network']==='true')
          res.setHeader('Access-Control-Allow-Private-Network','true')
      }
      if(req.method==='OPTIONS') return res.writeHead(204).end()
      const localDraft=!proxy && req.socket.remoteAddress==='127.0.0.1' &&
        ['127.0.0.1','localhost'].some(host=>h.host===host+':'+server.address().port) &&
        (!h.origin || h.origin==='http://'+h.host)
      if(pathName.startsWith('/api/original/draft/archive')) {
        check(draftOwner,'Acervo indisponível.',404)
        check(req.method==='GET','Método inválido',405)
        limit('archive'+client,40)
        const token=/^Bearer ([\w-]+)$/.exec(h.authorization)?.[1] || ''
        const admin=localDraft && !!sessions?.valid(token)
        if(pathName==='/api/original/draft/archive') return send(res,200,archive.editions(original,draftOwner,admin))
        const match=/^\/api\/original\/draft\/archive\/(\d+)\/(\d+)\/log$/.exec(pathName)
        check(match,'Log não encontrado.',404)
        check(admin,'Use o painel local para baixar o log.',403)
        const text=archive.download(original,draftOwner,Number(match[1]),Number(match[2]))
        res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8',
          'Content-Disposition':'attachment; filename="EBCS-'+match[1]+'-jogo-'+match[2]+'.log"'})
        return res.end(text)
      }
      if(pathName==='/api/original/draft/control') {
        check(localDraft,'Controle disponível somente no computador da organização.',403)
        const token=/^Bearer ([\w-]+)$/.exec(h.authorization)?.[1] || ''
        check(sessions?.valid(token),'Sessão inválida.',401)
        limit('event-control'+client,100)
        check(['GET','POST'].includes(req.method),'Método inválido',405)
        let credential
        if(req.method==='POST') {
          check(h['content-type']?.split(';')[0]==='application/json','Use JSON.',415)
          const text=await body(req,4096)
          let data
          try {data=JSON.parse(text)} catch {check(false,'JSON inválido')}
          if(data?.action==='captains') {
            check(sessions.valid(token),'Sessão inválida.',401)
            data.captains=await eventControl.resolveCaptains(data.captains,steamRequest,draft.read(draftOwner).teams.length)
          }
          check(sessions.valid(token),'Sessão inválida.',401)
          credential=eventControl.change(original,draftOwner,draft.read(draftOwner),data,receiverUrl())
          if(data.action==='captains') syncPhotos()
        }
        const {version,arenas,bindings,control,receiver:enabled}=readDraft(draftOwner,undefined,true)
        return send(res,200,{version,arenas,bindings,control,receiver:enabled,credential})
      }
      if(pathName==='/api/original/draft/sync') {
        const token=/^Bearer ([\w-]+)$/.exec(h.authorization)?.[1] || ''
        check(sessions?.valid(token),'Sessão inválida.',401)
        check(req.method==='GET','Método inválido',405)
        return send(res,200,draftSync?.()??{disabled:true})
      }
      if(pathName==='/api/original/draft/live') {
        check(draftOwner,'Draft indisponível.',404)
        check(req.method==='GET','Método inválido',405)
        limit('draft-live'+client,300)
        return send(res,200,draftLive(original,draftOwner))
      }
      if(pathName==='/api/original/draft') {
        check(draftOwner,'Draft indisponível.',404)
        check(req.method==='GET','Método inválido',405)
        limit('draft-public'+client,300)
        return send(res,200,publicDraft(original,draftOwner))
      }
      if(pathName==='/api/original/draft/session' || pathName==='/api/original/draft/logout') {
        check(sessions,'O PIN do Draft ainda não foi configurado neste servidor.',403)
        check(req.method==='POST','Método inválido',405)
        limit('draft-session'+client,30)
        if(pathName.endsWith('/logout')) {
          sessions.logout(/^Bearer ([\w-]+)$/.exec(h.authorization)?.[1] || '')
          return send(res,200,{ok:true})
        }
        check(h['content-type']?.split(';')[0]==='application/json','Use JSON.',415)
        const text=await body(req,256)
        let data
        try {data=JSON.parse(text)} catch {check(false,'JSON inválido')}
        const token=sessions.login(data?.pin,client)
        return send(res,200,{token,...readDraft(draftOwner,undefined,localDraft)})
      }
      if(listas && pathName.startsWith('/api/listas/')) {
        limit('listas'+client,120)
        if(pathName==='/api/listas/eventos' && req.method==='GET') return send(res,200,listas.publicos())
        const token=/^Bearer ([\w-]+)$/.exec(h.authorization)?.[1] || ''
        const local=chaveLocal && req.socket.remoteAddress==='127.0.0.1' &&
          ['127.0.0.1','localhost'].some(host=>h.host===host+':'+server.address().port) &&
          (!h.origin || h.origin==='http://'+h.host)
        const login=pathName==='/api/listas/sessao'
        const bot=pathName==='/api/listas/receber'
        if(login) check(local && h.origin, 'Acesso disponível apenas no protótipo local.',403)
        else if(bot) check(chaveBot && hash(token)===hash(chaveBot),'Chave do conector inválida.',401)
        else {
          check(pathName==='/api/listas/admin','Rota não encontrada',404)
          check(keys.has(hash(token)) || (local && token===chaveLocal),'Confira a chave administrativa da API.',401)
          if(req.method==='GET') return send(res,200,{...listas.executar(),conectorConfigurado:!!chaveBot})
        }
        check(req.method==='POST','Método inválido',405)
        const text=await body(req,128*1024)
        let data
        try {data=JSON.parse(text)} catch {check(false,'JSON inválido')}
        check(data && typeof data==='object','Envie um objeto JSON.')
        if(login) {
          check(data.usuario==='admin' && data.senha==='admin','Credenciais inválidas.',401)
          return send(res,200,{chave:chaveLocal,controleLocal})
        }
        if(bot) return send(res,200,listas.receber(data))
        return send(res,200,{...listas.executar(data),conectorConfigurado:!!chaveBot})
      }
      if(url==='/api/live' && req.method==='GET') {
        limit('public'+client,300)
        return send(res,200,store.public())
      }
      if(pathName==='/api/original/draft/log') {
        check(localDraft,'Importação disponível apenas no computador da organização.',403)
        const token=/^Bearer ([\w-]+)$/.exec(h.authorization)?.[1] || ''
        check(sessions?.valid(token),'Sessão inválida.',401)
        check(req.method==='POST','Método inválido',405)
        limit('draft-log'+client,8)
        check(h['content-type']?.split(';')[0]==='application/json','Use JSON.',415)
        const raw=await body(req,maxBytes*2+4096)
        let data
        try {data=JSON.parse(raw)} catch {check(false,'JSON inválido')}
        check(data && sessions.valid(token),'Sessão inválida.',401)
        return send(res,200,logs.prepare(original,draftOwner,token,draft.read(draftOwner),data))
      }
      const draftAdmin=pathName==='/api/original/draft/admin'
      if(url==='/api/admin' || draftAdmin) {
        limit('admin'+client,120)
        if(draftAdmin) check(draft,'Inicie o serviço Live com uma chave administrativa para usar o Draft.',403)
        const token=/^Bearer ([\w-]+)$/.exec(h.authorization)?.[1] || ''
        const owner=draftAdmin && sessions ? sessions.valid(token) && draftOwner : keys.get(hash(token))
        check(owner,'Chave administrativa inválida',401)
        if(req.method==='GET') return send(res,200,draftAdmin ? readDraft(owner,undefined,localDraft) : store.admin(owner))
        check(req.method==='POST','Método inválido',405)
        const text=await body(req,draftAdmin ? 64*1024 : 20*1024*1024)
        let data
        try {data=JSON.parse(text)} catch {check(false,'JSON inválido')}
        if(draftAdmin && data?.action==='importLog') {
          check(localDraft && sessions?.valid(token),'Use a sessão local da organização.',403)
          return send(res,200,readDraft(owner,data,true,logs.confirm(owner,token,data)))
        }
        if(draftAdmin && data?.action==='competition') {
          check(localDraft,'Crie a competição no painel local.',403)
          check(Array.isArray(data.teams) && [4,6].includes(data.teams.length),'Confira as equipes.')
          for(const team of data.teams) {
            check(Array.isArray(team?.players) && team.players.length===5,'Escolha cinco jogadores por equipe.')
            await Promise.all(team.players.map(async player=>{
              check(player?.steamUrl,'Informe o perfil Steam de cada jogador.')
              delete player.avatar
              const {id,avatar}=await require('./draft-steam.cjs').resolveProfile(player.steamUrl,steamRequest,false)
              check(id,'Informe o perfil Steam de cada jogador.')
              player.steamUrl='https://steamcommunity.com/profiles/'+id
              if(avatar) player.avatar=avatar
            }))
          }
          if(sessions) check(sessions.valid(token),'Sessão inválida.',401)
          const result=readDraft(owner,data,localDraft)
          if(draftOwner===owner) syncPhotos()
          return send(res,200,result)
        }
        if(draftAdmin && data?.action==='team') {
          await resolveTeam(data.players,steamRequest)
          if(sessions) check(sessions.valid(token),'Sessão inválida.',401)
        }
        return send(res,200,draftAdmin ? readDraft(owner,data,localDraft) : store.action(owner,data))
      }
      check(req.method==='POST' && url.startsWith('/api/cs2/ingest/'),'Rota não encontrada',404)
      limit('source'+client,3000)
      const digest=hash(url.slice('/api/cs2/ingest/'.length))
      const s=store.authenticate(digest)
      if(fromArena) {
        check(s.owner===draftOwner && s.ip===req.socket.remoteAddress &&
          (s.mode==='live' && s.matchId || s.draftArena && (!s.mode || s.mode==='live')),
          'Arena não autorizada.',403)
      }
      if(h['x-ebcs-fixture']) check(s.mode==='sandbox','Vincule uma partida sandbox para o teste',409)
      limit(s.id,600)
      // Reservar a ordem na chegada dos cabeçalhos. Um corpo lento só retém sua arena.
      const prev=queues.get(s.id)
      let release
      const slot=new Promise(resolve=>{release=resolve})
      queues.set(s.id,slot)
      try {
        await prev
        const raw=await body(req,256*1024)
        const offset=['x-server-instance-token','x-logbytes-beginoffset','x-logbytes-endoffset'].map(k=>h[k]||'').join('|')
        return send(res,200,store.receive(digest,raw,offset,s.matchId))
      } finally {
        release()
        if(queues.get(s.id)===slot) queues.delete(s.id)
      }
    } catch(error) {
      if(!error.status) console.error('Erro interno no Live',error.code || 'processamento')
      if(!res.headersSent) send(res,error.status || 500,{error:error.status?error.message:'Erro interno no Live'})
      req.resume()
    }
  }
  const server=http.createServer({requestTimeout:30000,headersTimeout:10000},handle)
  server.on('close',()=>{clearInterval(loop);showcase.db.close();original.db.close();listas?.fechar()})
  // Apenas o POST autenticado de uma arena cadastrada pode entrar pela porta do CS2.
  const receiver=http.createServer({requestTimeout:30000,headersTimeout:10000},(req,res)=>{
    if(!draftOwner || req.method!=='POST' || !/^\/api\/original\/cs2\/ingest\/[\w-]{43}$/.test(req.url)) {
      req.resume()
      return send(res,404,{error:'Rota não encontrada'})
    }
    handle(req,res,true)
  })
  return {server,store:showcase,original,receiver}
}
if(require.main===module) {
  const env=process.env
  const host=env.EBCS_HOST || '127.0.0.1'
  const port=Number(env.PORT || 8765)
  const proxy=env.EBCS_PROXY==='1'
  check(!proxy || ['127.0.0.1','::1'].includes(host),'Use proxy no mesmo host, com backend em loopback')
  const db=path.resolve(env.EBCS_DB || path.join(homedir(),'.ebcs','live.sqlite'))
  check(!db.startsWith(root+path.sep),'Mantenha o banco fora do site')
  fs.mkdirSync(path.dirname(db),{recursive:true,mode:0o700})
  let admins
  try {admins=JSON.parse(env.EBCS_ADMINS)} catch {throw Error('Configure EBCS_ADMINS conforme live/README.md')}
  const timeout=Number(env.EBCS_STALE_SECONDS || 90)*1000
  check(Number.isFinite(timeout) && timeout>0,'Intervalo inválido')
  const {server}=service({db,admins,origins:(env.EBCS_ORIGINS || '').split(',').filter(Boolean),timeout,proxy,
    pastaListas:path.join(path.dirname(db),'listas','servico'),chaveBot:env.EBCS_BOT_KEY,
    draftOwner:env.EBCS_DRAFT_OWNER,draftPin:env.EBCS_DRAFT_PIN && pinRecord(env.EBCS_DRAFT_PIN)})
  server.listen(port,host,()=>console.log('EBCS Live na porta',server.address().port,'· /EBCS/controle.html'))
  for(const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>server.close())
}
module.exports={service,publicServer}
