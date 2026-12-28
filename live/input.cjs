const {isIP} = require('node:net')
const {createHash} = require('node:crypto')
const hash = value => createHash('sha256').update(value).digest('hex')
function check(condition, message = 'Dados inválidos', status = 400) {
  if (!condition) throw Object.assign(new Error(message), {status})
}
function label(value, limit = 100, optional = false) {
  check(typeof value === 'string' && (optional || value.trim()) && value.length <= limit &&
    !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(value), 'Confira os campos de texto')
  return value.trim()
}
function integer(value, min, max) {
  check(Number.isInteger(value) && value >= min && value <= max, 'Número fora do intervalo permitido')
  return value
}
function local(host) {
  return /^(localhost|\[::1\])$/.test(host) ||
    (isIP(host) === 4 && /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host))
}
function origin(value) {
  label(value, 300)
  check(/^https?:\/\/[a-zA-Z0-9.:\[\]-]+\/?$/.test(value) && URL.canParse(value), 'Informe apenas protocolo, domínio e porta da API')
  const url = new URL(value)
  check(url.protocol === 'https:' || local(url.hostname), 'Use HTTPS fora da rede local')
  return url.origin
}
function serverFields(body) {
  const ip = label(body.ip)
  check(isIP(ip), 'IP inválido')
  check(typeof body.active === 'boolean')
  return {
    name:label(body.name), description:label(body.description ?? '', 500, true),
    organization:label(body.organization), ip, port:integer(body.port,1,65535),
    active:body.active, baseUrl:origin(body.baseUrl)
  }
}
function mapFields(body) {
  const map = label(body.map, 64)
  check(/^[\p{L}0-9 _.-]+$/u.test(map) && !/(?:\d{1,3}\.){3}\d{1,3}/.test(map), 'Mapa inválido')
  return {map, ct:integer(body.ct,0,1)}
}
function matchFields(body) {
  check(['live','sandbox','replay'].includes(body.mode) && [1,3,5].includes(body.format))
  check(Array.isArray(body.teams) && body.teams.length === 2)
  const teams = body.teams.map(team => {
    const logo = label(team?.logo ?? '', 400, true)
    check(!logo || /^times\/[1-6]\.jpg$/.test(logo) || /^(?:\.\/)?assets\/[\w/.-]+\.(?:png|webp|svg|jpe?g)$/i.test(logo) && !logo.includes('..') ||
      (/^https:\/\/[^\\\s]+$/i.test(logo) && URL.canParse(logo) && !new URL(logo).username &&
       !new URL(logo).password && !local(new URL(logo).hostname)), 'Use uma imagem de assets/ ou URL HTTPS pública')
    return {name:label(team?.name), logo:logo.replace(/^\.\//,'')}
  })
  check(teams[0].name !== teams[1].name, 'Escolha duas equipes distintas')
  const championship=label(body.championship), reference=label(body.reference,150)
  for(const value of [championship,reference,body.map,...teams.flatMap(t=>[t.name,t.logo])]) {
    check(!/\/api\/(?:original\/)?cs2\/ingest\/|(?:\d{1,3}\.){3}\d{1,3}/i.test(value),'Não use IP ou endereço de ingestão em campos públicos')
  }
  return {mode:body.mode, championship, reference,
    teams, format:body.format, delay:integer(body.delay,0,86400)}
}

// Os primeiros lotes incluem a lista de cvars. Nunca armazenar o corpo original.
function clean(text) {
  return text.replace(/\0/g,'').split(/\r?\n/).filter(line =>
    !/(?:server_cvar:|"\s*=\s*"|logaddress_|rcon_password|sv_password|tv_password|sv_setsteamaccount)/i.test(line)
  ).map(line => line.replace(/\/api\/(?:original\/)?cs2\/ingest\/[^\s"']*/gi,'/[oculto]')
    .replace(/[A-Za-z0-9_-]{43,}/g,'[oculto]')
    .replace(/(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?/g,'[IP]')
    .replace(/address "[^"]*"/gi,'address "[oculto]"')).join('\n')
}
function timeline(text) {
  const entries = []
  let start, time = 0
  for (const line of clean(text).split('\n')) {
    if (!line.trim()) continue
    check(line.length <= 65536 && entries.length < 200000, 'Arquivo excede os limites do replay')
    const m = /^(?:L\s+)?(\d\d)\/(\d\d)\/(\d{4}) - (\d\d):(\d\d):(\d\d)(?:\.(\d{1,3}))?/.exec(line)
    if (m) {
      const date = Date.UTC(+m[3],m[1]-1,+m[2],+m[4],+m[5],+m[6],+(m[7]||'').padEnd(3,'0'))
      start ??= date
      time = Math.max(time,date-start)
    }
    entries.push([time,line])
  }
  check(entries.length && start !== undefined, 'Selecione um .log do CS2 com datas e horários')
  return entries
}
module.exports = {hash,check,serverFields,matchFields,mapFields,timeline,clean,origin}
