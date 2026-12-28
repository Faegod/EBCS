'use strict'
const {gzipSync}=require('node:zlib')
const {parse}=require('../replay-data.js')
const {steam}=require('./engine.cjs')
const {mapKey}=require('./draft-stats.cjs')
const {mapsOf}=require('./draft-playoffs.cjs')

// Somente dados de jogo e nicks do cadastro. Nunca publicar o texto da arena.
function build(snapshot,game,log) {
  const date=snapshot.date || '2026-12-27'
  const dates=[date,new Date(Date.parse(date)+86400000).toISOString().slice(0,10)]
  const teams=[game.a,game.b].map(id=>snapshot.teams.find(t=>t.id===id))
  return parse(log,{steam,dates,teams,score:game.score,map:mapKey(game.map)})
}

// O receptor consulta o placar várias vezes por minuto. Reaproveitar somente
// fontes encerradas, invalidando o cache quando a súmula ou o lote mudar.
const caches=new WeakMap()
function attach(store,owner,snapshot,sources,read) {
  if(!caches.has(store)) caches.set(store,new Map())
  const cache=caches.get(store)
  for(const game of snapshot.games.concat(mapsOf(snapshot.playoffs))) {
    const source=sources[game.id]
    if(!source || !game.score) continue
    const last=source.match && store.get('SELECT MAX(id) AS id FROM events WHERE game=? AND server=?',source.match,source.server).id
    const key=JSON.stringify([owner,source,last,snapshot.date,game.map,game.score,
      [game.a,game.b].map(id=>snapshot.teams.find(t=>t.id===id))])
    if(!cache.has(key)) {
      let replay
      try {
        const data=build(snapshot,game,read(store,owner,source))
        replay='gz:'+gzipSync(JSON.stringify(data)).toString('base64')
      } catch {
        // Um log antigo, incompleto ou divergente não invalida a súmula oficial.
      }
      if(cache.size>=512) cache.delete(cache.keys().next().value)
      cache.set(key,replay)
    }
    if(cache.get(key)) game.replay=cache.get(key)
  }
}

module.exports={build,attach}
