'use strict'
// Segunda janela para os pacotes da Glacon que já estão recebendo partidas.
// Só consulta as duas projeções públicas. Não abre o banco nem inicia outro receptor.
const path=require('node:path')
const {setTimeout:esperar}=require('node:timers/promises')
const painel='http://127.0.0.1:8770/api/original/draft'
const destino='repos/Faegod/EBCS/contents/'

class Aviso extends Error {
  constructor(mensagem,status) {
    super(mensagem)
    this.status=status
  }
}

function tokenValido(token) {
  return typeof token==='string' && /^github_pat_[A-Za-z0-9_]+$/.test(token)
}

function github(token,request=fetch) {
  if(!tokenValido(token)) throw new Aviso('Cole o token refinado inteiro, começando por github_pat_.',401)
  return async (args,body)=>{
    const caminho=body ? args[2] : args[0]
    const replay=body ? caminho : caminho?.replace(/\?ref=draft-dados$/,'')
    const permitido=(replay?.startsWith(destino) && /^replays\/[a-f0-9]{64}\.json$/.test(replay.slice(destino.length)) &&
      (body || caminho===replay+'?ref=draft-dados')) || ['draft.json','draft-live.json'].some(nome=>
      caminho===destino+nome+(body?'':'?ref=draft-dados'))
    if(!permitido || (body && (args[1]!=='PUT' || body.branch!=='draft-dados')))
      throw new Aviso('Destino de publicação inválido.')
    const res=await request('https://api.github.com/'+caminho,{
      method:body?'PUT':'GET',redirect:'error',signal:AbortSignal.timeout(20000),
      headers:{Authorization:'Bearer '+token,'User-Agent':'EBCS-Glacon','Content-Type':'application/json'},
      body:body?JSON.stringify(body):undefined
    }).catch(()=>{throw new Aviso('Sem conexão com o GitHub. Verifique a internet.')})
    if(!res.ok) {
      if(!body && res.status===404) return null
      const motivos={
        401:'Token recusado. Confira se está completo e dentro da validade.',
        403:'Confira a permissão Contents de leitura e gravação em Faegod/EBCS e o limite de uso da API.',
        404:'Confira o acesso a Faegod/EBCS e a existência da branch draft-dados.',
        409:'Conflito com outra publicação. Use só uma janela de publicação.',
        422:'O GitHub recusou a atualização. Confira a versão publicada e a branch draft-dados.'
      }
      throw new Aviso('GitHub '+res.status+'. '+(motivos[res.status]||'Falha ao sincronizar.'),res.status)
    }
    const resposta=await res.json().catch(()=>{throw new Aviso('Resposta inválida do GitHub.')})
    if(!body && (!resposta?.sha || !resposta.content)) throw new Aviso('Arquivo público inválido no GitHub.')
    return resposta
  }
}

async function lerPainel(live=false,request=fetch) {
  try {
    const res=await request(painel+(live?'/live':''),{
      method:'GET',redirect:'error',signal:AbortSignal.timeout(5000)
    })
    if(!res.ok) throw Error()
    const dados=await res.json()
    const campos=live?['version','matches']:['version','archive','title','date','kind','updatedAt','teams','games','standings','playoffs','ranking','players']
    if(!Number.isSafeInteger(dados.version) || dados.version<0 ||
      Object.keys(dados).some(k=>!campos.includes(k)) ||
      !(live?['matches']:['games','players','standings','teams','ranking']).every(k=>Array.isArray(dados[k])))
      throw Error()
    return dados
  } catch {
    throw new Aviso('Sem resposta válida do painel na porta 8770. Mantenha o EBCS Glacon aberto.')
  }
}

function sincronizador({upload,uploadLive,api,ler=lerPainel,log=console.log,agora=Date.now}) {
  if(typeof api!=='function') throw new Aviso('Conexão de publicação ausente.')
  let anterior,ultimaParcial,proxima=0,renovar=0
  return async function tick() {
    const dados=await ler(false)
    const atual=JSON.stringify(dados)
    if(atual!==anterior) {
      await upload(dados,api)
      anterior=atual
      log('GitHub confirmado · versão '+dados.version+' · '+dados.games.filter(g=>g.score).length+' jogos da fase de pontos encerrados.')
    }
    if(agora()<proxima) return
    const live=await ler(true)
    if(live.version!==dados.version) return
    const assinatura=JSON.stringify([live.version,live.matches.map(({updatedAt,expiresAt,...jogo})=>jogo)])
    if(assinatura===ultimaParcial && (!live.matches.length || agora()<renovar)) return
    await uploadLive(live,api)
    ultimaParcial=assinatura
    proxima=agora()+15000
    renovar=agora()+35000
    log('Transmissão sincronizada · '+live.matches.length+' partida(s) ao vivo.')
  }
}

async function executar() {
  const app=path.join(process.env.LOCALAPPDATA,'EBCS-Glacon','app')
  const {upload,uploadLive}=require(path.join(app,'live','draft-publish.cjs'))
  // O PowerShell envia a senha pelo pipe privado e nunca pela linha de comando.
  let entrada=''
  for await(const trecho of process.stdin) entrada+=trecho
  const tick=sincronizador({upload,uploadLive,api:github(entrada.trim())})
  console.log('Confira a publicação aqui. O painel original continua em modo local.')
  console.log('Mantenha as duas janelas abertas. Ctrl+C aqui encerra só a publicação.')
  for(;;) {
    try {
      await tick()
    } catch(e) {
      if([401,403].includes(e.status)) throw e
      if(/versão do GitHub|versão do Draft desatualizada/i.test(e.message))
        throw new Aviso('Versão do GitHub mais avançada ou divergente. Publicação interrompida. Confira o histórico.')
      console.log(e instanceof Aviso?e.message:'Falha ao sincronizar os dados públicos.')
      console.log('Nova tentativa em 30 segundos.')
      await esperar(30000)
      continue
    }
    await esperar(5000)
  }
}

if(require.main===module) executar().catch(e=>{
  console.log(e instanceof Aviso?e.message:'Não foi possível iniciar. Confira a instalação do EBCS Glacon.')
  process.exitCode=[401,403].includes(e.status)?2:1
})
module.exports={github,lerPainel,sincronizador,tokenValido}
