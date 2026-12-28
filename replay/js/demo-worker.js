// Processamento isolado. A única requisição deste worker busca o próprio WASM.
import init,{parseHeader,parseEvents,parseTicks,parseGrenades} from '../demoparser/demoparser.js';

const stride=13;
const bombs={bomb_beginplant:'planting',bomb_begindefuse:'defusing',bomb_pickup:'pickup',bomb_dropped:'drop',bomb_planted:'plant',bomb_defused:'defuse',bomb_exploded:'explode'};
const grenades={smokegrenade_detonate:['smoke',18],inferno_startburn:['fire',7],
  flashbang_detonate:['flash',.6],hegrenade_detonate:['he',.6],decoy_started:['decoy',15]};
const wanted=['round_start','round_freeze_end','round_end','round_officially_ended','player_death','player_hurt','player_blind','weapon_fire',...Object.keys(bombs),...Object.keys(grenades)];
const props=['X','Y','Z','yaw','pitch','health','team_num','active_weapon_name','duck_amount','flash_duration','armor_value','kills_total','deaths_total','assists_total','has_helmet','has_defuser','is_scoped','balance','active_weapon_ammo'];
const step=4,rate=64/step;
const status=progress=>postMessage({progress});
const check=(ok,message)=>{if(!ok)throw new Error(message);};

// Último fim da compra antes de um resultado. Reinícios e round de faca não pontuam.
export function segments(events) {
  const rounds=[];
  let start=-1,items=[],carrier;
  for(const [index,e] of events.entries()) {
    if(e.event_name==='round_start'){
      start=-1;
      // O servidor pode registrar a retirada da bomba antes do início, no mesmo tick.
      if(carrier?.tick!==e.tick)carrier=null;
      continue;
    }
    if(e.event_name==='bomb_pickup')carrier=e;
    if(['bomb_dropped','bomb_planted','round_end'].includes(e.event_name))carrier=null;
    if(e.event_name==='round_freeze_end'){
      start=e.tick;
      items=carrier?[{...carrier,tick:start}]:[];
      continue;
    }
    if(start<0)continue;
    items.push(e);
    if(e.event_name!=='round_end'||!['CT','T','2','3'].includes(String(e.winner)))continue;
    const deaths=items.filter(x=>x.event_name==='player_death');
    const knife=!rounds.length && deaths.length>=3 && deaths.every(x=>/knife|bayonet|world/.test(x.weapon));
    if(!knife && e.tick-start>=192 && e.tick-start<=64*900) {
      // A bomba e o combate podem produzir baixas mesmo após a definição do vencedor.
      let stop=e.tick+5*64;
      for(let j=index+1;j<events.length && events[j].tick<=e.tick+7*64;j++){
        const next=events[j];
        if(next.event_name==='round_start'||next.event_name==='round_freeze_end'){stop=Math.min(stop,next.tick-1);break;}
        if(next.event_name==='round_officially_ended'){stop=next.tick;break;}
      }
      for(let j=index+1;j<events.length && events[j].tick<=stop;j++){
        if(events[j].event_name!=='round_officially_ended')items.push(events[j]);
      }
      const samples=Math.floor((stop-start)/step)+1;
      rounds.push({start,items,samples,end:(e.tick-start)/64,duration:(stop-start)/64,ctWon:['CT','3'].includes(String(e.winner))});
    }
    start=-1;
  }
  return rounds;
}

// Associa cada detonação ao projétil mais próximo do mesmo tipo, no mesmo round.
// Amostrar somente os ticks do radar evita manter centenas de milhares de pontos.
function trajectories(bytes,ticks,spans,rounds) {
  const types={CSmokeGrenadeProjectile:'smoke',CFlashbangProjectile:'flash',
    CMolotovProjectile:'fire',CDecoyProjectile:'decoy',CHEGrenadeProjectile:'he'};
  const paths=new Map(),tracks=new Set();
  for(const row of parseGrenades(bytes,[],false,ticks)) {
    const id=row.get('grenade_entity_id'),kind=types[row.get('grenade_type')];
    const pt=['tick','x','y','z'].map(k=>row.get(k));
    if(!kind||!pt.every(Number.isFinite))continue;
    let track=paths.get(id);
    if(!track || track.kind!==kind || pt[0]-track.points.at(-1)[0]>32) {
      track={kind,points:[]};
      paths.set(id,track);tracks.add(track);
    }
    track.points.push(pt);
  }

  for(const [i,round] of rounds.entries()){
    const start=spans[i].start;
    for(const e of round.events) {
      if(e.type!=='grenade')continue;
      const end=start+Math.round(e.t*64);
      let best,cost=Infinity;
      for(const track of tracks){
        if(track.kind!==e.kind||track.points[0][0]<start||track.points[0][0]>=end)continue;
        const j=track.points.findLastIndex(pt=>pt[0]<=end);
        const [tick,x,y,z]=track.points[j];
        if(end-tick>32)continue;
        const d=Math.hypot(x-e.pos[0],y-e.pos[1],z-e.pos[2]);
        if(d<180 && d<cost){best=track;cost=d;}
      }
      if(best){
        tracks.delete(best);
        e.path=best.points.filter(pt=>pt[0]<end).map(([t,x,y,z])=>[(t-start)/64,x,y,z]);
      }
    }
  }
}

export function convert(bytes,report=status) {
  const map=String(parseHeader(bytes).get('map_name')).toLowerCase().replace(/^de_/,'');
  check(['mirage','nuke','cache','anubis','dust2','ancient','inferno'].includes(map),'Mapa da demo sem radar na EBCS.');
  report('Lendo os rounds e as granadas…');
  const events=parseEvents(bytes,wanted).map(e=>Object.fromEntries(e)).sort((a,b)=>a.tick-b.tick);
  const spans=segments(events);
  check(spans.length && spans.length<=100,'Não há uma partida válida com rounds completos nesta demo.');
  const ticks=spans.flatMap(r=>Array.from({length:r.samples},(_,i)=>r.start+i*step));
  check(ticks.length<=85000,'A partida excede o tempo suportado pelo navegador.');
  report('Lendo posições e miras · '+spans.length+' rounds…');
  const fields=parseTicks(bytes,props,ticks,null,true);
  const col=Object.fromEntries(fields);
  const tally=new Map();
  for(let i=0;i<col.tick.length;i++){
    const id=col.steamid[i];
    if(!id||id==='0'||![2,3].includes(col.team_num[i]))continue;
    tally.set(id,(tally.get(id)||0)+1);
  }
  check(tally.size>=2 && tally.size<=32,'A demo não tem um elenco compatível.');
  const players=[...tally.keys()].map(()=>({team:null,nick:''})),slots=new Map([...tally.keys()].map((id,i)=>[id,i]));
  const ix=new Map(ticks.map((tick,i)=>[tick,i]));
  const width=players.length*stride,weapons=[''],frames=new Int16Array(width*ticks.length);
  const sides=new Uint8Array(ticks.length*players.length);
  const lastSamples=new Map(spans.map(r=>[ix.get(r.start)+r.samples-1,r]));
  for(const span of spans)span.totals=[];
  report('Organizando jogadores e estatísticas…');
  for(let i=0;i<col.tick.length;i++){
    const p=slots.get(col.steamid[i]), j=ix.get(col.tick[i]);
    if(p===undefined||j===undefined||![2,3].includes(col.team_num[i])||col.X[i]==null)continue;
    const span=lastSamples.get(j);
    if(span){
      const stats=[col.kills_total[i],col.deaths_total[i],col.assists_total[i]];
      if(stats.every(Number.isInteger))span.totals.push([p,...stats]);
    }
    players[p].nick ||= String(col.name[i]||'J'+(p+1)).slice(0,64);
    const gun=col.active_weapon_name[i]||'';
    let w=weapons.indexOf(gun);
    if(w<0)w=weapons.push(gun)-1;
    const a=j*width+stride*p;
    sides[j*players.length+p]=col.team_num[i];
    frames[a]=col.X[i]*4; frames[a+1]=col.Y[i]*4; frames[a+2]=col.Z[i]*4;
    frames[a+3]=((col.yaw[i]+540)%360-180)*100;frames[a+4]=col.pitch[i]*100;
    frames[a+5]=col.health[i];frames[a+6]=w;frames[a+7]=col.duck_amount[i]*100;
    frames[a+8]=col.flash_duration[i]*40;frames[a+9]=col.armor_value[i];
    frames[a+10]=(col.has_helmet[i]?2:0)|(col.has_defuser[i]?4:0)|(col.is_scoped[i]?8:0);frames[a+11]=col.balance[i];frames[a+12]=Math.min(255,Math.max(0,col.active_weapon_ammo[i]||0));
  }
  const rounds=spans.map(({start,duration,samples,end,ctWon,items,totals})=>{
    const begin=ix.get(start),team=[];
    let votes=0;
    // Completa lacunas curtas dos pacotes de rede sem usar posições de outro round.
    for(const [p,player] of players.entries()) {
      let prev=-1;
      for(let i=0;i<samples;i++) {
        const s=sides[(begin+i)*players.length+p],a=(begin+i)*width+stride*p;
        if(!s){frames[a+5]=-1;continue;}
        team[p]??=s===3?0:1;
        if(prev>=0 && i-prev<=rate+1) for(let j=prev+1;j<i;j++)
          frames.copyWithin((begin+j)*width+p*stride,(begin+prev)*width+p*stride,(begin+prev)*width+(p+1)*stride);
        prev=i;
      }
      if(team[p]!=null && player.team!=null)votes+=team[p]===player.team?1:-1;
    }
    const ct=votes<0?1:0;
    team.forEach((s,p)=>players[p].team??=s===0?ct:1-ct);
    const list=[];
    for(const e of items) {
      const t=(e.tick-start)/64, name=e.event_name, user=slots.get(e.user_steamid),p=slots.get(e.attacker_steamid);
      const weapon=e.weapon?.replace(/^weapon_/,'');
      if(name==='player_death' && user!=null) {
        list.push(p==null||p===user?{t,type:'death',p:user}:{t,p,v:user,type:'kill',weapon,hs:!!e.headshot});
        const a=slots.get(e.assister_steamid);
        if(a!=null)list.push({t,p:a,v:user,type:'assist'});
      } else if(name==='player_hurt'&&user!=null&&p!=null) list.push({t,p,v:user,type:'hit',weapon,hp:e.health});
      else if(name==='weapon_fire'&&user!=null)list.push({t,type:'shot',p:user,weapon});
      else if(name==='player_blind'&&user!=null)list.push({t,type:'blind',p,v:user,duration:e.blind_duration});
      else if(bombs[name])list.push({t,p:user,type:bombs[name]});
      else if(grenades[name] && [e.x,e.y,e.z].every(Number.isFinite)) {
        const [kind,duration]=grenades[name];
        list.push({t,p:user,type:'grenade',kind,duration,pos:[e.x,e.y,e.z]});
      }
    }
    return {ct,winner:ctWon?ct:1-ct,duration,end,samples,events:list,totals};
  });
  check(players.every(p=>p.team!=null),'Não foi possível identificar as equipes desta demo.');
  report('Traçando as granadas…');
  trajectories(bytes,ticks,spans,rounds);
  return {map,teams:['Equipe A','Equipe B'],players,weapons,rate,frames,rounds,stride};
}

if(typeof self!=='undefined')self.onmessage=async ({data:file})=>{
  try {
    status('Preparando o leitor de demos…');
    await init();
    const bytes=new Uint8Array(await file.arrayBuffer());
    const result=convert(bytes);
    postMessage({result},[result.frames.buffer]);
  } catch(e) {
    const reason=e instanceof Error && /^(A demo|A partida|Mapa da demo|Não )/.test(e.message)?e.message:
      'Não foi possível processar esta demo. Confira se está completa ou tente em um aparelho com mais memória.';
    postMessage({error:reason});
  }
};
