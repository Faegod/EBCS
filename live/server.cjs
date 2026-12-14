'use strict'
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const {homedir} = require('node:os')
const {Store} = require('./store.cjs')
const {check,hash,origin} = require('./input.cjs')
const root = path.resolve(__dirname,'..')
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.webp':'image/webp',
  '.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.mp4':'video/mp4','.jpg':'image/jpeg'}
function site(req,res,url) {
  if(url==='/' || url==='/EBCS') return res.writeHead(302,{Location:'/EBCS/'}).end()
  const name=url==='/EBCS/' ? 'index.html' : url.slice(6)
  check(url.startsWith('/EBCS/') && /^(?:assets\/(?:[\w-]+\/)*)?[\w-]+\.\w+$/.test(name),'Página não encontrada',404)
  const type=types[path.extname(name)]
  const file=path.join(root,name)
  check(type && fs.statSync(file,{throwIfNoEntry:false})?.isFile(),'Página não encontrada',404)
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
function service({db,admins,origins=[],timeout,proxy=false}) {
  const keys=new Map()
  for(const [owner,key] of Object.entries(admins)) {
    check(owner && typeof key==='string' && /^[\w-]{32,128}$/.test(key) && !keys.has(hash(key)),
      'Use chaves distintas com 32 a 128 caracteres base64url')
    keys.set(hash(key),owner)
  }
  check(keys.size,'Informe pelo menos um administrador')
  const allowed=new Set(origins.map(origin))
  const showcase=new Store(db,timeout)
  const original=new Store(db===':memory:' ? db : db+'.original.sqlite',timeout,true)
  const limit=limiter()
  const queues=new Map()
  const loop=setInterval(()=>{
    for(const store of [showcase,original]) {
      try {store.tick()} catch {console.error('Falha ao processar replay. Confira o banco.')}
    }
  },200)
  const server=http.createServer({requestTimeout:30000,headersTimeout:10000},async(req,res)=>{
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
      if(url==='/api/live' && req.method==='GET') {
        limit('public'+client,300)
        return send(res,200,store.public())
      }
      if(url==='/api/admin') {
        limit('admin'+client,120)
        const owner=keys.get(hash(/^Bearer ([\w-]+)$/.exec(h.authorization)?.[1] || ''))
        check(owner,'Chave administrativa inválida',401)
        if(req.method==='GET') return send(res,200,store.admin(owner))
        check(req.method==='POST','Método inválido',405)
        const text=await body(req,20*1024*1024)
        let data
        try {data=JSON.parse(text)} catch {check(false,'JSON inválido')}
        return send(res,200,store.action(owner,data))
      }
      check(req.method==='POST' && url.startsWith('/api/cs2/ingest/'),'Rota não encontrada',404)
      limit('source'+client,3000)
      const digest=hash(url.slice('/api/cs2/ingest/'.length))
      const s=store.authenticate(digest)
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
  })
  server.on('close',()=>{clearInterval(loop);showcase.db.close();original.db.close()})
  return {server,store:showcase,original}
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
  const {server}=service({db,admins,origins:(env.EBCS_ORIGINS || '').split(',').filter(Boolean),timeout,proxy})
  server.listen(port,host,()=>console.log('EBCS Live na porta',server.address().port,'· /EBCS/controle.html'))
  for(const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>server.close())
}
module.exports={service}
