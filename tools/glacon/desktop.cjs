'use strict'
// Ponte exclusiva por stdin/stdout do processo filho. Sem porta HTTP de manutenção.
const fs=require('node:fs')
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const {createInterface}=require('node:readline')
const {iniciar,redes,isolado}=require('./iniciar.cjs')
const {copiar,banco}=require('./backup.cjs')
const {restore,validate}=require('./restaurar.cjs')
const {access,pinRecord}=require('./live/draft-access.cjs')
const {publicDraft}=require('./live/draft.cjs')
const {draftLive}=require('./live/draft-live.cjs')
const {check}=require('./live/input.cjs')
const root=path.resolve(__dirname,'..')
const dir=path.join(root,'dados')
const pinFile=path.join(dir,'pin.json')
const netFile=path.join(dir,'rede.json')
const db=path.join(dir,banco)
const backups=path.join(root,'backups')
const read=file=>fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : null
function write(file,value) {
  const temp=file+'.'+randomUUID()+'.tmp'
  try {
    fs.writeFileSync(temp,JSON.stringify(value),{flag:'wx',mode:0o600})
    fs.renameSync(temp,file)
  } finally {fs.rmSync(temp,{force:true})}
}

async function panelRunning(port) {
  try {
    await fetch('http://127.0.0.1:'+port+'/api/original/draft',{redirect:'error',signal:AbortSignal.timeout(2000)})
    return true
  } catch {return false}
}

function desktop(options={}) {
  let service,host,auth,automatic,backupStatus='',sync
  if(process.env.EBCS_GLACON_TESTE==='1' && !isolado) throw Error('Pacote de teste incompatível.')
  const networks=isolado ? redes : options.redes || redes
  const ports=isolado ? [18770] : options.portas || [8770,8771,8772]
  const local=isolado ? 'Publicação bloqueada nos testes' : 'Publicação desligada'
  function busy() {
    if(!service) return false
    const state=service.original.draft.read('glacon')
    return state.bindings.some(b=>b.status!=='finished') ||
      service.original.db.prepare("SELECT data FROM servers WHERE owner='glacon'").all().some(({data})=>{
        const scan=JSON.parse(data).scan
        return scan?.state.liveGate==='playing' && !['finished','interrupted'].includes(scan.state.status)
      })
  }
  async function stop() {
    if(sync) {
      clearTimeout(sync.timer)
      sync=null
    }
    await service?.encerrar()
    service=null
  }
  async function start() {
    const draftPin=read(pinFile)
    if(!draftPin) return
    auth=access(draftPin)
    if(isolado) check(fs.existsSync(db),'O banco de teste está ausente. Em Backups, informe o PIN de teste e escolha Carregar backup.')
    validate(db,isolado)
    const saved=read(netFile)?.host
    host=null
    service=await iniciar({draftPin},{abrir:false,portas:ports,steamRequest:options.steamRequest,
      status:()=>sync && {provider:sync.provider,failure:sync.failure || '',published:sync.published??-1}})
    await connect(saved)
  }
  async function connect(saved) {
    if(!service || host || !saved || !networks().some(r=>r.ip===saved)) return
    try {await service.conectar(saved);host=saved} catch {host=null}
  }
  function status() {
    const saved=read(netFile)?.host
    const available=service && host && networks().some(r=>r.ip===host)
    const data=service && publicDraft(service.original,'glacon',false)
    const matches=data && data.games.concat(data.playoffs.series.flatMap(s=>s.games))
    const total=matches?.filter(g=>g.score).length || 0
    return {ready:!!service,configured:fs.existsSync(pinFile),host:saved||'',networks:networks().map(r=>r.ip),
      network:available ? 'Receptor CS2 em '+host+':'+ports[2] : saved ? 'Rede indisponível • confira o IPv4 e as portas' : 'Somente neste PC • receptor desligado',
      address:available ? 'http://'+host+':'+ports[1]+'/EBCS/draft.html' : '',
      event:data ? (data.title || 'BootCamp Natalino')+'  ·  '+data.teams.length+' times  ·  '+total+' mapas encerrados' : 'Configure o painel da organização',
      publishing:sync?.message || local,backup:backupStatus}
  }
  async function autoBackup() {
    if(automatic) return automatic
    automatic=(async()=>{
      try {
        fs.mkdirSync(backups,{recursive:true})
        const stamp=new Date().toISOString().replace(/[:.]/g,'-')
        await copiar(db,path.join(backups,'Auto-'+stamp+'.sqlite'))
        backupStatus='Última cópia automática em '+new Date().toLocaleString('pt-BR')
        const files=fs.readdirSync(backups).filter(f=>/^Auto-\d{4}-[\dT-]+Z\.sqlite$/.test(f)).sort()
        for(const old of files.slice(0,-12)) fs.unlinkSync(path.join(backups,old))
      } catch {backupStatus='Falha na cópia automática. Confira o espaço em disco.'}
    })().finally(()=>{automatic=null})
    return automatic
  }
  function publish(provider,key) {
    check(!isolado || !provider,'Publicação bloqueada nos testes.',403)
    if(sync) clearTimeout(sync.timer)
    sync=null
    if(!provider) return
    check(service && ['GitHub','Supabase'].includes(provider),'Abra o painel e escolha um serviço.')
    const job={provider,message:provider+' • conectando'}
    const ler=async live=>{
      if(sync!==job) throw Error('Publicação encerrada.')
      return live ? draftLive(service.original,'glacon') : publicDraft(service.original,'glacon')
    }
    const log=()=>{job.message=provider+' • última confirmação às '+new Date().toLocaleTimeString('pt-BR')
      job.failure='';job.published=publicDraft(service.original,'glacon').version}
    const api=require('./publicar.cjs')
    const sb=require('./placar-supabase.cjs')
    const tick=provider==='GitHub' ? api.sincronizador({ler,log,api:api.github(key),...require('./live/draft-publish.cjs')}) :
      sb.sincronizador({ler,log,enviar:sb.supabase(key)})
    sync=job
    async function run() {
      let delay
      try {delay=await tick()} catch {
        job.failure=job.message=provider+' • falha ao publicar. Confira a chave e a conexão.'
        delay=30000
      }
      if(sync===job) job.timer=setTimeout(run,delay||5000)
    }
    run()
  }
  return async function dispatch(data) {
    switch(data.action) {
      case 'open':
        process.env.STEAM_WEB_API_KEY=data.steam || ''
        await start()
        if(service) autoBackup()
        break
      case 'auto':
        if(service) await autoBackup()
        break
      case 'save': {
        check(!busy(),'Encerre os mapas em andamento antes de reconfigurar.')
        check(!data.host || networks().some(r=>r.ip===data.host),'Escolha um endereço da rede atual.')
        const existing=read(pinFile)
        if(existing) (auth || access(existing)).login(data.current,'desktop')
        const pin=data.pin || !existing ? pinRecord(data.pin) : existing
        await stop()
        write(pinFile,pin)
        write(netFile,{host:data.host || null})
        process.env.STEAM_WEB_API_KEY=data.steam || ''
        await start()
        autoBackup()
        break
      }
      case 'backup':
        check(path.isAbsolute(data.file) && /\.sqlite$/i.test(data.file),'Escolha um novo arquivo .sqlite.')
        await copiar(db,data.file)
        break
      case 'restore':
        check(!busy(),'Aguarde o fim da partida para restaurar o banco.')
        check(auth,'Configure o PIN antes de restaurar.')
        check(service || !fs.existsSync(db) || !await panelRunning(ports[0]),'Feche o painel já aberto antes de restaurar.')
        auth.login(data.current,'desktop')
        validate(data.file,isolado)
        await automatic
        check(!busy(),'Há uma partida em andamento.')
        await stop()
        try {
          const copy=await restore(root,data.file,start,isolado)
          backupStatus='Cópia preventiva em backups\\'+path.basename(copy)
        } catch(e) {
          if(!service) await start()
          throw e
        }
        break
      case 'keys':
        publish()
        process.env.STEAM_WEB_API_KEY=data.steam || ''
        break
      case 'publish': publish(data.provider,data.key);break
      case 'status':await connect(read(netFile)?.host);break
      case 'exit':await stop();await automatic;return {exit:true}
      default:throw Error('Ação desconhecida.')
    }
    return status()
  }
}

async function main() {
  const dispatch=desktop()
  console.log=()=>{}
  const input=createInterface({input:process.stdin,crlfDelay:Infinity})
  for await(const line of input) {
    let answer,action
    try {
      const data=JSON.parse(line)
      action=data.action
      answer=await dispatch(data)
    } catch(error) {
      answer={error:error.status ? error.message : action==='restore' ?
        'Restauração recusada. Confira o arquivo e as permissões. A cópia original foi preservada.' :
        action==='backup' ? 'Escolha um arquivo novo em uma pasta com espaço disponível.' :
        isolado ? 'Confira a pasta do teste e se a porta 18770 está livre.' :
        'Confira a instalação, a rede e as portas 8770 a 8772. Feche outros painéis da Glacon.'}
    }
    process.stdout.write(JSON.stringify(answer)+'\n')
    if(answer.exit) return
  }
  await dispatch({action:'exit'})
}
if(require.main===module) main().then(()=>process.exit(0),()=>process.exit(1))
module.exports={desktop}
