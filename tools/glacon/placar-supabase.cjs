'use strict'
const {setTimeout:esperar}=require('node:timers/promises')
const {lerPainel}=require('./publicar.cjs')
const destino='https://ldxcywjjgknvmtqtgsam.supabase.co/rest/v1/rpc/ebcs_publicar'
const apikey='sb_publishable_17mD1dUi0wCaL8naZp3aqQ_TDpyq7T8'

class Aviso extends Error {
  constructor(mensagem,codigo) {
    super(mensagem)
    this.codigo=codigo
  }
}

function supabase(codigo,request=fetch) {
  if(typeof codigo!=='string' || !/^ebcs_[0-9a-f]{64}$/.test(codigo))
    throw new Aviso('Cole o código de publicação completo, começando por ebcs_.','42501')
  return async (draft,live)=>{
    let res
    try {
      res=await request(destino,{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
        headers:{apikey,'Content-Type':'application/json'},
        body:JSON.stringify({p_codigo:codigo,p_draft:draft,p_live:live})
      })
    } catch {
      throw new Aviso('Sem conexão com o Supabase. Confira a internet.')
    }
    // O erro da API pode conter detalhes da requisição. Só interpretar códigos conhecidos.
    const resposta=await res.json().catch(()=>null)
    if(!res.ok) {
      switch(resposta?.code) {
        case '42501': throw new Aviso('Código recusado. Confira o código de publicação da EBCS.','42501')
        case '22023': throw new Aviso('Versão antiga ou conflitante. Confira o painel e as outras janelas do Supabase.','22023')
        case 'P0002': throw new Aviso('Dados oficiais ausentes no Supabase.','P0002')
      }
      if(res.status===404) throw new Aviso('Publicação indisponível. Confira se o SQL da EBCS já foi aplicado.')
      throw new Aviso('O Supabase recusou a atualização. HTTP '+res.status+'.')
    }
    if(resposta!==live.version) throw new Aviso('O Supabase não confirmou a versão enviada.')
  }
}

function sincronizador({enviar,ler=lerPainel,agora=Date.now,log=console.log}) {
  let publicado,parcial,renovar=0
  return async function tick() {
    const inicio=agora()
    let draft,live
    try {
      draft=await ler(false)
      live=await ler(true)
    } catch {
      throw new Aviso('Sem resposta válida do painel. Mantenha o EBCS Glacon aberto na porta 8770.')
    }
    if(draft.version!==live.version) {
      log('O painel mudou durante a leitura. Aguardando a mesma versão nos dois arquivos.')
      return 4000
    }
    const atual=JSON.stringify(draft)
    // Os tempos do receptor são renovados mesmo quando o placar continua igual.
    const assinatura=JSON.stringify(live.matches.map(({updatedAt,expiresAt,...jogo})=>jogo))
    if(atual!==publicado || assinatura!==parcial || agora()>=renovar) {
      try {
        await enviar(atual===publicado?null:draft,live)
      } catch(e) {
        if(e.codigo==='P0002' && atual===publicado) {
          publicado=undefined
          await enviar(draft,live)
        } else if(e.codigo==='22023' && publicado===undefined && atual.includes('"replay":')) {
          // Uma edição anterior ao recurso pode já estar publicada com esta
          // versão. O servidor ainda compara a íntegra das súmulas no reenvio.
          const anterior=JSON.parse(atual,(k,v)=>k==='replay'?undefined:v)
          await enviar(anterior,live)
          log('Súmulas confirmadas. Os replays serão enviados na próxima revisão.')
        } else throw e
      }
      publicado=atual
      parcial=assinatura
      renovar=agora()+25000
      log('Supabase confirmado · versão '+live.version+' · jogos ao vivo: '+live.matches.length)
    }
    return Math.max(100,Math.min(4000-(agora()-inicio),renovar-agora()))
  }
}

async function executar() {
  let entrada=''
  for await(const trecho of process.stdin) entrada+=trecho
  const tick=sincronizador({enviar:supabase(entrada.trim())})
  for(;;) {
    try {
      await esperar(await tick())
    } catch(e) {
      if(e instanceof Aviso && ['42501','22023'].includes(e.codigo)) throw e
      console.log(e instanceof Aviso?e.message:'Falha ao sincronizar os placares.')
      console.log('Nova tentativa em 10 segundos.')
      await esperar(10000)
    }
  }
}

if(require.main===module) executar().catch(e=>{
  console.log(e instanceof Aviso?e.message:'Não foi possível iniciar a publicação.')
  process.exitCode=e.codigo==='42501'?2:1
})
module.exports={supabase,sincronizador}
