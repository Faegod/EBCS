'use strict'
const {check}=require('./input.cjs')

const base='https://steamcommunity.com/'
const canonical=id=>base+'profiles/'+id
const account=p=>p?.steamUrl?.slice((base+'profiles/').length)

function parseSteam(value) {
  check(typeof value==='string' && value.length<=150,'Informe o Steam ID como texto.')
  const text=value.trim()
  if(!text) return ''
  const profile=/^https:\/\/steamcommunity\.com\/profiles\/(\d{17})\/?(?:[?#]\S*)?$/i.exec(text)
  const id=require('./engine.cjs').steam(profile?.[1] || text)
  check(id,'Steam ID inválido. Confira o número ou o link numérico do perfil.')
  return id
}

// A entrada escolhe somente um identificador. O host e o caminho são construídos aqui.
async function resolveProfile(value,request=fetch,photo=true) {
  const slug=typeof value==='string' && value.length<=150 &&
    /^https:\/\/steamcommunity\.com\/id\/([a-z0-9_-]{1,64})\/?(?:[?#]\S*)?$/i.exec(value.trim())?.[1]
  const id=slug ? null : parseSteam(value)
  if(id==='' || (id && !photo)) return {id}
  try {
    const url=(slug ? base+'id/'+slug : canonical(id))+'/?xml=1'
    const response=await request(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(5000)})
    if(!response.ok) throw Error()
    const chunks=[]
    let size=0
    for await(const chunk of response.body) {
      size+=chunk.length
      if(size>512*1024) throw Error()
      chunks.push(chunk)
    }
    const xml=Buffer.concat(chunks).toString('utf8')
    const resolved=parseSteam(/^\s*(?:<\?xml[^>]*>\s*)?<profile>\s*<steamID64>(\d{17})<\/steamID64>/.exec(xml)?.[1])
    if(id && resolved!==id) throw Error()
    const hash=/<avatarFull>\s*(?:<!\[CDATA\[)?https:\/\/avatars(?:\.(?:akamai|fastly|cloudflare))?\.steamstatic\.com\/([a-f0-9]{40})_full\.jpg(?:\]\]>)?\s*<\/avatarFull>/i.exec(xml)?.[1]
    return {id:resolved,avatar:hash ? 'https://avatars.steamstatic.com/'+hash+'_full.jpg' : null}
  } catch {
    // Na LAN sem internet ainda é possível identificar uma conta numérica.
    if(id) return {id}
    check(false,'Não foi possível consultar /id/'+slug+'. Confira o link ou informe o SteamID64.',422)
  }
}

// Somente o serviço local e a consolidação conhecem a chave da Web API.
async function avatars(ids,request=fetch,key=process.env.STEAM_WEB_API_KEY) {
  const photos=new Map()
  const {steam}=require('./engine.cjs')
  const pending=[...new Set(ids.filter(id=>typeof id==='string' && steam(id)===id))]
  if(key) for(let i=0;i<pending.length;i+=100) {
    const batch=pending.slice(i,i+100)
    const query=new URLSearchParams({key,steamids:batch.join(',')})
    try {
      const response=await request('https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?'+query,
        {redirect:'error',credentials:'omit',signal:AbortSignal.timeout(5000)})
      if(!response.ok) continue
      for(const player of (await response.json()).response.players) {
        if(!batch.includes(player.steamid)) continue
        const hash=/^https:\/\/(?:avatars\.(?:(?:fastly|cloudflare|akamai)\.)?steamstatic\.com|steamcdn-a\.akamaihd\.net\/steamcommunity\/public\/images\/avatars\/[a-f0-9]{2})\/([a-f0-9]{40})_full\.jpg$/i.exec(player.avatarfull)?.[1]
        if(hash) photos.set(player.steamid,'https://avatars.steamstatic.com/'+hash+'_full.jpg')
      }
    } catch {
      // Não registrar erros com a URL autenticada. Tentar a Steam Community abaixo.
    }
  }
  const missing=pending.filter(id=>!photos.has(id))
  for(let i=0;i<missing.length;i+=5) {
    await Promise.all(missing.slice(i,i+5).map(async id=>{
      const {avatar}=await resolveProfile(id,request)
      if(avatar) photos.set(id,avatar)
    }))
  }
  return photos
}

async function resolveTeam(players,request,key=process.env.STEAM_WEB_API_KEY) {
  check(Array.isArray(players) && players.length<=5,'Use até cinco jogadores por time.')
  await Promise.all(players.map(async p=>{
    check(p && typeof p==='object','Confira o nick.')
    delete p.avatar
    if(p.steamUrl===undefined) return
    const {id,avatar}=await resolveProfile(p.steamUrl,request,false)
    p.steamUrl=id ? canonical(id) : ''
    p.avatar=avatar
  }))
  // O XML de um link personalizado já inclui a imagem quando disponível.
  const photos=await avatars(players.filter(p=>key || !p.avatar).map(account),request,key)
  for(const p of players) if(photos.has(account(p))) p.avatar=photos.get(account(p))
}

function registration(p,old) {
  const url=p.steamUrl ?? old?.steamUrl
  if(!url) return {}
  const steamUrl=canonical(parseSteam(url))
  const avatar=p.avatar || (old?.steamUrl===steamUrl && old.avatar)
  return {steamUrl,...(typeof avatar==='string' && /^https:\/\/avatars\.steamstatic\.com\/[a-f0-9]{40}_full\.jpg$/i.test(avatar) && {avatar})}
}

module.exports={parseSteam,resolveProfile,resolveTeam,registration,account,avatars}
