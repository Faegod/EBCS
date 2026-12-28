// Converte APENAS uma gravação escolhida para demonstração, sem publicar o .dem.
// node tools/previa-mirage.mjs <pasta do Replay CS2> <pasta da demo importada>
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const [root,dir]=process.argv.slice(2)
const {Replay,weaponInfo}=await import(pathToFileURL(resolve(root,'public/js/replay.js')))
const meta=JSON.parse(readFileSync(resolve(dir,'replay.json')))
const bytes=readFileSync(resolve(dir,'tracks.bin'))
const replay=new Replay(meta,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length))
if(meta.map!=='de_mirage'||meta.players.length!==10)throw Error('Selecione uma partida 5 × 5 da Mirage.')
// Lista explícita de campos. Nenhum objeto original de jogador, arquivo ou servidor é serializado.
const players=meta.players.map(({team},i)=>({nick:'J'+(i+1),team:Number(team==='B')}))
const weapons=meta.weapons.map(w=>weaponInfo(w)?.name || '')
const rate=16,blocks=[]
const rounds=replay.rounds.filter(r=>!r.knife).map(r=>{
  const ct=Number(r.ct==='B'), winner=r.winner==='CT'?ct:1-ct
  const duration=r.seconds-r.liveAt, samples=Math.ceil(duration*rate)+1
  const frames=new Int16Array(samples*players.length*10)
  for(let i=0;i<samples;i++)for(let p=0;p<players.length;p++){
    const a=replay.at(r,p,r.liveAt+i/rate)
    frames.set([a.x*4,a.y*4,a.z*4,a.yaw*100,a.pitch*100,a.present?a.hp:-1,a.weapon,a.duck*100,a.flash*40,a.armor],(i*players.length+p)*10)
  }
  blocks.push(Buffer.from(frames.buffer))
  const events=[]
  const time=t=>Math.max(0,Math.round((t-r.liveAt)*1000)/1000)
  for(const {t,a:p,v,s,w} of r.kills){
    const weapon=/^[a-z0-9_]{1,30}$/.test(w)?w:undefined
    events.push(p==null||p===v?{type:'death',p:v,t:time(t)}:{type:'kill',p,v,t:time(t),weapon})
    if(s!=null)events.push({type:'assist',p:s,v,t:time(t)})
  }
  for(const [t,p,v] of r.hurts)if(p!=null&&v!=null)events.push({t:time(t),p,v,type:'hit'})
  for(const [t,p] of r.shots)events.push({t:time(t),p,type:'shot'})
  for(const {t,p,type} of r.bomb)if(['pickup','drop','plant','defuse','explode'].includes(type))events.push({t:time(t),p,type})
  for(const {p,kind,land,at,gone,path} of r.grenades){
    if(!at||land==null||!['smoke','fire','he','flash','decoy'].includes(kind))continue
    const duration=['smoke','fire','decoy'].includes(kind)?(gone-land || (kind==='fire'?7:18)):.65
    events.push({t:time(land),type:'grenade',p,kind,pos:at.map(Math.round),duration,
      path:path.filter((_,i)=>i%4===0).map(([t,x,y,z])=>[time(t),Math.round(x),Math.round(y),Math.round(z)])})
  }
  return {ct,winner,duration,samples,events:events.filter(e=>e.t<=duration).sort((a,b)=>a.t-b.t)}
})
const startAt=rounds.reduce((s,r)=>s+r.duration,0)>460?450:0
const header=Buffer.from(JSON.stringify({map:'mirage',players,teams:['Equipe A','Equipe B'],rounds,rate,weapons,startAt}))
const size=Buffer.alloc(4)
size.writeUInt32LE(header.length)
const compressed=gzipSync(Buffer.concat([size,header,Buffer.alloc(header.length%2),...blocks]),{level:9})
writeFileSync('assets/mirage/preview.bin',compressed)
console.log('Rounds',rounds.length,'bytes',compressed.length)
