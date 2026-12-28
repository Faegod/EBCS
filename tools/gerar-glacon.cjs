'use strict'
// Rode com Node 26 no Windows. A saída privada fica fora da raiz do Pages.
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const {execFileSync}=require('node:child_process')
const {createHash}=require('node:crypto')
const {copiar,banco}=require('./glacon/backup.cjs')
const raiz=path.dirname(__dirname)
const recursos=path.join(__dirname,'glacon')
const privado=path.join(os.homedir(),'.ebcs')
const agora = new Date()
const rotulo = [agora.getFullYear(),agora.getMonth()+1,agora.getDate(),agora.getHours(),agora.getMinutes(),agora.getSeconds()]
  .map(n=>String(n).padStart(2,'0')).join('')
const teste=process.argv[2]==='--teste'
const pasta=path.resolve(process.argv[teste?3:2] || path.join(os.homedir(),'Desktop','EBCS-Glacon-'+(teste?'Teste-':'')+rotulo))
const app=path.join(pasta,'app')
const sistema=path.join(process.env.SystemRoot,'System32')

function copiarArquivo(de,para) {
  fs.mkdirSync(path.dirname(para),{recursive:true})
  if (/\.cmd$/i.test(para)) {
    fs.writeFileSync(para,fs.readFileSync(de,'utf8').replace(/\r?\n/g,'\r\n'))
  } else fs.copyFileSync(de,para)
}

function prepararTeste() {
  const {Store}=require('../live/store.cjs')
  const {Draft}=require('../live/draft.cjs')
  const {teams}=require('../draft.json')
  const store=new Store(path.join(pasta,'dados',banco),90000,true)
  try {
    const draft=new Draft(store,true)
    draft.read('glacon',{action:'competition',version:0,title:'Teste local da Glacon',
      date:new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}),teams})
    store.db.exec('PRAGMA application_id=1161970516; PRAGMA journal_mode=DELETE')
  } finally {store.db.close()}
  copiarArquivo(path.join(recursos,'iniciar-teste.cjs'),path.join(app,'iniciar.cjs'))
  copiarArquivo(path.join(recursos,'TESTE.txt'),path.join(pasta,'LEIA-ME.txt'))
}

async function gerar() {
  if (process.arch!=='x64' || process.platform!=='win32' || !process.version.startsWith('v26.'))
    throw Error('Gere o pacote com Node 26 para Windows x64.')
  if (!path.relative(raiz,pasta).startsWith('..'+path.sep) && !path.isAbsolute(path.relative(raiz,pasta)))
    throw Error('Escolha uma pasta privada fora do repositório.')
  if (fs.existsSync(pasta) || fs.existsSync(pasta+'.zip') || (teste && fs.existsSync(pasta+'.exe')))
    throw Error('Escolha um novo destino.')
  if(teste && process.argv[4]) throw Error('A cópia de teste usa somente os cadastros públicos.')
  const licencaNode=path.join(privado,'node-'+process.version+'-LICENSE.txt')
  if(!fs.existsSync(licencaNode)) {
    const res=await fetch('https://raw.githubusercontent.com/nodejs/node/'+process.version+'/LICENSE')
    if(!res.ok) throw Error('Confira a licença do Node '+process.version)
    fs.mkdirSync(privado,{recursive:true})
    fs.writeFileSync(licencaNode,await res.text())
  }
  fs.mkdirSync(path.join(pasta,'dados'),{recursive:true})
  if(teste) prepararTeste()
  else {
    const gh=execFileSync(path.join(sistema,'where.exe'),['gh.exe'],{encoding:'utf8'}).split(/\r?\n/)[0]
    const licencaGH=path.resolve(path.dirname(gh),'..','LICENSE')
    if (!fs.existsSync(licencaGH)) throw Error('Use o GitHub CLI portátil com a licença no diretório acima de bin.')
    copiarArquivo(gh,path.join(app,'bin','gh.exe'))
    copiarArquivo(licencaGH,path.join(app,'bin','GitHub-CLI-LICENSE.txt'))
    await copiar(path.join(privado,'draft',banco),path.join(pasta,'dados',banco),true)
    if(process.argv[3]) require('./acervo-glacon.cjs').collect(path.resolve(process.argv[3]),path.join(pasta,'dados',banco))
    for(const nome of ['instalar.cjs','LEIA-ME.txt']) copiarArquivo(path.join(recursos,nome),path.join(pasta,nome))
    for(const nome of ['publicar.cjs','placar-supabase.cjs','iniciar.cjs','diagnostico.cjs','LEIA-ME.txt'])
      copiarArquivo(path.join(recursos,nome),path.join(app,nome))
  }
  for(const nome of ['desktop.cjs','restaurar.cjs','backup.cjs'])
    copiarArquivo(path.join(recursos,nome),path.join(app,nome))
  for(const [arquivo,nome] of [[process.execPath,'node.exe'],[licencaNode,'Node-LICENSE.txt']])
    copiarArquivo(arquivo,path.join(app,'bin',nome))
  const compiler=path.join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319','csc.exe')
  const exe=path.join(app,teste?'EBCS Glacon Teste.exe':'EBCS Glacon.exe')
  const opcoes=['/nologo','/target:winexe','/codepage:65001','/reference:System.Security.dll',
    '/reference:System.Web.Extensions.dll']
  const fonte=path.join(recursos,'Glacon.cs')
  execFileSync(compiler,[...opcoes,...(teste?['/define:GLACON_TESTE']:[]),'/out:'+exe,fonte],{stdio:'inherit'})
  if(!teste) copiarArquivo(exe,path.join(pasta,'Instalar EBCS.exe'))
  const arquivos=['draft-builder.js','acervo.css','acervo.js','draft.html','draft.js','draft.css','draft-admin.html','draft-admin.js','draft-admin.css',
    'replay.js','replay-demo.js','replay-dem-worker.js','replay-3d.js','replay-fx.js','replay-data.js','replay-maps.js','replay.css','replay-catalog.js',
    'draft-control.js','draft-mvp.css','draft-mvp.js','mvp-engine.js','central-maps.js','central-dados.js',
    'central.css','ranking-data.js','arena.css','arena.js','atmosfera.js','motion.css','motion.js','partidas.css',
    'brasilia.svg','OFL.txt','assets/ct-brasilia.webp','assets/ebcs-160.webp','assets/avatares.webp',
    'assets/anton.woff2','assets/inter.woff2','assets/display.woff2','assets/Inter-LICENSE.txt','assets/Anton-LICENSE.txt']
  for(const [dir,regra] of [['assets/mirage',/\.(bin|wasm|js|txt)$/],['assets/radar',/\.(jpg|webp)$/],['assets/replays',/^[a-f0-9]{64}\.json$/],
      ['live',/\.cjs$/],['assets/maps',/\.webp$/],['assets/draft',/\.(jpg|png)$/],['times',/\.(jpg|png)$/]]) {
    for(const nome of fs.readdirSync(path.join(raiz,dir)).filter(n=>regra.test(n))) arquivos.push(path.join(dir,nome))
  }
  for(const nome of arquivos) {
    if(teste && path.basename(nome)==='draft-publish.cjs') continue
    copiarArquivo(path.join(raiz,nome),path.join(app,nome))
  }
  const manifesto={}
  for(const item of fs.readdirSync(pasta,{recursive:true,withFileTypes:true})) {
    if(!item.isFile()) continue
    const arquivo=path.join(item.parentPath,item.name)
    manifesto[path.relative(pasta,arquivo)]=createHash('sha256').update(fs.readFileSync(arquivo)).digest('hex')
  }
  fs.writeFileSync(path.join(pasta,'arquivos.json'),JSON.stringify(manifesto,null,2))
  execFileSync(path.join(sistema,'tar.exe'),['-a','-cf',path.basename(pasta)+'.zip',path.basename(pasta)],
    {cwd:path.dirname(pasta),stdio:'inherit'})
  console.log(pasta+'\n'+pasta+'.zip')
  if(teste) {
    // O executável avulso contém o mesmo pacote de teste que acabamos de gerar.
    execFileSync(compiler,[...opcoes,'/define:GLACON_TESTE;GLACON_UNICO','/reference:System.IO.Compression.dll',
      '/resource:'+path.basename(pasta)+'.zip,Glacon.zip','/out:'+pasta+'.exe',
      fonte,path.join(recursos,'PacoteTeste.cs')],{cwd:path.dirname(pasta),stdio:'inherit'})
    console.log('Arquivo único para levar à Glacon: '+pasta+'.exe')
  }
}
gerar().catch(e=>{console.error(e.message);process.exitCode=1})
