// Os dois modos usam a mesma amostra da demo, inclusive após avançar ou trocar de câmera.
const stride=10;
const check=(condition,message)=>{if(!condition)throw Error(message);};
export async function unpack(name,signal) {
  const response=await fetch(new URL('./assets/mirage/'+name+'.bin',import.meta.url),{signal});
  if(!response.ok)throw Error('Recurso indisponível. Tente novamente.');
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
async function preview(signal) {
  const bytes=await unpack('preview',signal);
  const length=new DataView(bytes).getUint32(0,true);
  const data=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,length)));
  data.frames=new Int16Array(bytes,4+length+length%2);
  return data;
}
async function read(file,signal,progress) {
  check(/\.dem$/i.test(file.name) && file.size>=32 && await file.slice(0,7).text()==='PBDEMS2',
    'Escolha uma demo .dem válida de CS2. Extraia arquivos compactados antes de abrir.');
  check(file.size<=768*1024*1024,'Esta demo supera o limite de 768 MB do leitor do navegador.');
  signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./replay-dem-worker.js',import.meta.url),{type:'module'});
    const stop=()=>{worker.terminate();signal.removeEventListener('abort',abort);};
    const abort=()=>{stop();reject(signal.reason);};
    signal.addEventListener('abort',abort,{once:true});
    worker.onmessage=({data})=>{
      if(data.progress)return progress(data.progress);
      stop();
      if(data.error)reject(Error(data.error));
      else resolve(data.result);
    };
    worker.onerror=()=>{
      stop();
      reject(Error('O navegador não conseguiu abrir a demo. Tente novamente com mais memória disponível.'));
    };
    worker.postMessage(file);
  });
}

// O Acervo também pode abrir arquivos avulsos. Em uma súmula, confira os dois lados
// independentemente da ordem de entrada de CT e TR.
export function verify(data,game) {
  if(!game?.map)return;
  const mismatch='O mapa, o placar ou os abates e mortes desta demo não conferem com a súmula.';
  const map=game.map.toLowerCase().replace(/^de_/,'').replaceAll(' ','').replace(/^dustii$/,'dust2');
  check(data.map===map,mismatch);
  const score=[0,0],stats=data.players.map(()=>({kills:0,deaths:0}));
  for(const r of data.rounds){
    score[r.winner]++;
    for(const e of r.events) {
      if(e.type==='death') stats[e.p].deaths++;
      if(e.type!=='kill')continue;
      stats[e.v].deaths++;
      if(data.players[e.v].team!==data.players[e.p].team)stats[e.p].kills++;
    }
    // O placar do servidor inclui baixas que podem faltar no fluxo de eventos.
    for(const [i,kills,deaths] of r.totals || [])Object.assign(stats[i],{kills,deaths});
  }
  const expected=String(game.score).match(/\d+/g);
  const groups=[game.a,game.b].map(name=>game.rows?.filter(p=>p.team===name)||[]);
  check(expected?.length===2 && groups.every(g=>g.length===5 && g.every(p=>Number.isInteger(p.kills)&&Number.isInteger(p.deaths))),
    'Súmula incompleta. Abra a demo como arquivo avulso no Acervo.');
  const key=(score,list)=>score+':'+list.map(s=>s.kills+'.'+s.deaths).sort().join(',');
  const actual=score.map((s,i)=>key(s,stats.filter((_,j)=>data.players[j].team===i)));
  check(actual.sort().join('|')===groups.map((g,i)=>key(expected[i],g)).sort().join('|'),mismatch);
  data.teams=actualTeamNames();
  function actualTeamNames() {
    const first=key(score[0],stats.filter((_,i)=>!data.players[i].team));
    return first===key(expected[0],groups[0])?[game.a,game.b]:[game.b,game.a];
  }
}

export function prepare(data) {
  const {frames,players,rounds,rate,weapons}=data;
  const width=players.length*stride;
  let offset=0;
  const offsets=rounds.map(r=>{const a=offset;offset+=r.samples*width;return a;});
  check(offset===frames.length,'As posições da partida estão incompletas.');
  function samplePlayer(index,t,row) {
    const r=rounds[index],f=Math.min(r.samples-1,Math.max(0,t*rate)),i=Math.floor(f);
    const a=offsets[index]+i*width+stride*row.i;
    if(frames[a+5]<0){row.pos=null;row.hp=0;return;}
    const b=i+1<r.samples && frames[a+width+5]>=0?a+width:a;
    const dx=frames[b]-frames[a],dy=frames[b+1]-frames[a+1],dz=frames[b+2]-frames[a+2];
    const k=dx*dx+dy*dy+dz*dz>640000?0:f-i;
    row.pos=[(frames[a]+dx*k)/4,(frames[a+1]+dy*k)/4,(frames[a+2]+dz*k)/4];
    row.yaw=(frames[a+3]+((frames[b+3]-frames[a+3]+54000)%36000-18000)*k)/100;
    row.pitch=frames[a+4]/100;
    row.hp=row.hp===0?0:frames[a+5];
    row.weapon=weapons[frames[a+6]]||row.weapon;
    row.duck=frames[a+7]/100;
    row.armor=frames[a+9];
    row.speed=Math.min(300,Math.hypot(dx,dy)*rate/4);
    row.blind=row.hp?Math.max(row.blind||0,Math.min(1,frames[a+8]/80)):0;
    row.c4=!!row.hp && (row.c4 || row.weapon==='C4' || row.weapon==='C4 Explosive');
    row.age=0;
  }
  for(const [i,r] of rounds.entries()) {
    const point=(p,t)=>{const row={i:p};samplePlayer(i,t,row);return row.pos;};
    for(const e of r.events) {
      if(e.type==='grenade')continue;
      if(e.p!=null && ['hit','kill','plant','death'].includes(e.type))e.pos=point(e.p,e.t);
      if(e.v!=null && ['hit','kill'].includes(e.type))e.target=point(e.v,e.t);
    }
  }
  data.sample=(index,t,rows)=>{for(const row of rows)samplePlayer(index,t,row);};
  return data;
}
export async function demo(file,game,signal,onProgress=()=>{}) {
  onProgress(file?'Conferindo a demo…':'Abrindo a partida de demonstração…');
  const data=file?await read(file,signal,onProgress):await preview(signal);
  signal.throwIfAborted();
  if(file)verify(data,game);
  return prepare(data);
}
