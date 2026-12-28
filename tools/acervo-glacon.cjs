'use strict'
// Apenas para o pacote privado. Não gerar JSON ou cópias dos logs no Pages.
const fs=require('node:fs')
const path=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const {clean,hash,check}=require('../live/input.cjs')
const {create,feed,project}=require('../live/engine.cjs')
const {publicStats,mapKey}=require('../live/draft-stats.cjs')
const {pool}=require('../central-maps.js')
const {schema}=require('../live/draft-archive.cjs')

function collect(folder,target) {
  const db=new DatabaseSync(target)
  try {
    schema({db})
    db.exec('BEGIN')
    const insert=db.prepare('INSERT OR IGNORE INTO draft_legacy(owner,digest,summary,content) VALUES (?,?,?,?)')
    let count=0
    for(const file of fs.readdirSync(folder).sort()) {
      if(!/^\d{4}_\d{2}_\d{2}_\d{6}\.log$/.test(file)) continue
      const log=clean(fs.readFileSync(path.join(folder,file),'utf8'))
      const state=create({requireLive:true})
      const errors=feed(state,log)
      const m=project(state,{draft:true})
      const stamp=/^L (\d\d)\/(\d\d)\/(\d{4}) - (\d\d:\d\d:\d\d)(?:\.\d+)?: World triggered "Match_Start"/m.exec(log)
      const map=pool.find(name=>mapKey(name)===mapKey(m.map))
      check(stamp && map && !errors.length && ['finished','interrupted'].includes(m.status),
        'Revise o arquivo antes de incluir no acervo privado. '+file)
      const closed=m.status==='finished' && !!state.finalReport
      const rows=m.players.filter(p=>p.team!=null && p.steamId && p.kills!=null).map(p=>({
        ...publicStats({...p,id:undefined}),nick:p.nick,team:p.team===0?'CT inicial':'TR inicial'
      }))
      const summary={title:'Glacon · registros do servidor',date:stamp[3]+'-'+stamp[1]+'-'+stamp[2],
        kind:'lan',stage:stamp[4]+(closed?' · Encerrado':' · Interrompido, frags parciais'),map,
        a:'CT inicial',b:'TR inicial',score:closed?m.score.join(' × '):'—',rows}
      count+=insert.run('glacon',hash(log),JSON.stringify(summary),log).changes
    }
    db.exec('COMMIT')
    console.log(count+' registros privados da LAN incluídos no acervo.')
  } finally {db.close()}
}
module.exports={collect}
