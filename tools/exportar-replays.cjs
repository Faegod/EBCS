'use strict'
// Migração de súmulas públicas anteriores à integração com o receptor.
const fs=require('node:fs')
const path=require('node:path')
const {build}=require('../live/draft-replay.cjs')
const {hash,check}=require('../live/input.cjs')
const {publicStats}=require('../live/draft-stats.cjs')

function exportar(snapshot,files,root) {
  const games=[]
  const folder=path.join(root,'assets','replays')
  const output=new Map()
  for(const [id,file] of files) {
    const g=snapshot.games.find(game=>game.id===id)
    check(g?.score && !games.some(item=>item.id===id),'Confira os jogos encerrados.')
    const replay=build(snapshot,g,fs.readFileSync(file,'utf8'))
    const totals=replay.players.map((_,i)=>[i,0,0,0])
    for(const round of replay.rounds) {
      for(const {type,p,v} of round.events) {
        if(type==='kill') {
          if(replay.players[p].team!==replay.players[v].team) totals[p][1]++
          totals[v][2]++
        }
        if(type==='death') totals[p][2]++
        if(type==='assist' && replay.players[p].team!==replay.players[v].team) totals[p][3]++
      }
      for(const row of round.totals) totals[row[0]]=[...row]
    }
    check(totals.length===10,'Faltam jogadores.')
    for(const [i,k,d,a] of totals) {
      const p=replay.players[i]
      const team=snapshot.teams.find(t=>t.name===replay.teams[p.team])
      const entry=team.players.find(x=>x.nick===p.nick)
      const row=g.stats.find(x=>x.id===entry?.id)
      check(row && row.kills===k && row.deaths===d && row.assists===a,'Divergência na súmula do jogo '+id)
    }
    const text=JSON.stringify(replay)+'\n'
    const digest=hash(text)
    output.set(digest,text)
    const {a,b,map,round,arena,score}=g
    games.push({id,a,b,map,round,arena,score,stats:g.stats.map(publicStats),replay:'local:'+digest})
  }
  const teams=snapshot.teams.filter(t=>games.some(g=>g.a===t.id || g.b===t.id))
    .map(({id,name,players})=>({id,name,players:players.map(({id,nick})=>({id,nick}))}))
  const catalog={title:snapshot.title || 'BootCamp Natalino',date:snapshot.date || '2026-12-27',teams,games}
  fs.mkdirSync(folder,{recursive:true})
  for(const [digest,text] of output) fs.writeFileSync(path.join(folder,digest+'.json'),text)
  fs.writeFileSync(path.join(root,'replay-catalog.js'),'// Gerado por tools/exportar-replays.cjs\nglobalThis.EBCSReplayCatalog='+JSON.stringify(catalog,null,2)+';\n')
}

if(require.main===module) {
  const [, ,source,...args]=process.argv
  check(source && args.length && args.length%2===0,'Use um instantâneo público e pares de ID e caminho .log.')
  const files=[]
  for(let i=0;i<args.length;i+=2) files.push([Number(args[i]),args[i+1]])
  exportar(JSON.parse(fs.readFileSync(source,'utf8')),files,path.resolve(__dirname,'..'))
}
module.exports={exportar}
