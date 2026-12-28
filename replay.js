import {blindIcon,drawBlindBadge,drawGrenadeEffect} from './replay-fx.js';

const sideColor={CT:'#70d6ff',TR:'#ffbe63'};
const grenades={smoke:'Fumaça',fire:'Incendiária',flash:'Flash',he:'HE',decoy:'Distração'};
const bombEvents={plant:'C4 plantada',defuse:'C4 desarmada',explode:'C4 explodiu',pickup:'Pegou a C4',drop:'Soltou a C4'};
const weapon=w=>({ak47:'AK-47',m4a1_silencer:'M4A1-S',m4a1:'M4A4',glock:'Glock-18',usp_silencer:'USP-S',
  hkp2000:'P2000',deagle:'Desert Eagle',knife:'Faca',hegrenade:'HE',inferno:'Fogo'}[w] || w?.toUpperCase() || '—');
const clock=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
function set(node,value) {
  if (node.textContent!==String(value)) node.textContent=value;
}

// A busca reconstrói o round a partir do placar e dos K/D/A de entrada.
// Os índices são sempre os do elenco, inclusive após a troca de lados.
function timeline({rounds,players}) {
  const score=[0,0],stats=players.map(()=>({k:0,d:0,a:0}));
  let duration=0;
  const parts=rounds.map(round=>{
    const part={...round,start:duration,score:[...score],stats:stats.map(p=>({...p})),tracks:players.map(()=>[])};
    for (const event of round.events) {
      const {p,pos,target,v,t,type}=event;
      if (pos && type!=='grenade') part.tracks[p]?.push({t,pos});
      if (target) part.tracks[v]?.push({t,pos:target});
      count(stats,event);
    }
    reconcile(stats,round);
    score[round.winner]++;
    duration+=round.duration;
    return part;
  });
  function reconcile(rows,round) {
    for (const [i,k,d,a] of round.totals || []) Object.assign(rows[i],{k,d,a});
  }
  function count(rows,{p,v,type}) {
    if (type==='kill') {
      if (rows[p] && players[p].team!==players[v]?.team) rows[p].k++;
      if (rows[v]) rows[v].d++;
    }
    if (type==='death' && rows[p]) rows[p].d++;
    if (type==='assist' && rows[p] && players[p].team!==players[v]?.team) rows[p].a++;
  }
  function sample(at) {
    const index=parts.findLastIndex(r=>r.start<=at),round=parts[index];
    const t=at-round.start;
    const rows=players.map((player,i)=>({...player,...round.stats[i],i,hp:100,side:player.team===round.ct?'CT':'TR'}));
    const events=round.events.filter(e=>e.t<=t);
    let carrier,plant;
    for(const e of events) {
      const {p,v,type}=e,actor=rows[p],victim=rows[v];
      count(rows,e);
      if (actor && e.weapon && !/^(item_|.*grenade|flashbang|molotov|decoy)/i.test(e.weapon)) actor.weapon=e.weapon;
      if (type==='hit' && victim && Number.isFinite(e.hp)) victim.hp=e.hp;
      if (type==='kill' && victim) victim.hp=0;
      if (type==='death' && actor) actor.hp=0;
      if (type==='blind' && victim && e.duration>0)
        victim.blind=Math.max(victim.blind||0,1-(t-e.t)/e.duration);
      if (type==='pickup') carrier=p;
      if (type==='drop' || type==='plant') carrier=undefined;
      if (type==='plant') plant=e;
      if (type==='defuse' || type==='explode') plant=undefined;
    }
    if (at===duration) reconcile(rows,round);
    for (const row of rows) {
      row.c4=!!row.hp && row.i===carrier;
      if (!row.hp) row.blind=0;
      const track=round.tracks[row.i],i=track.findLastIndex(pt=>pt.t<=t);
      const a=track[i],b=track[i+1];
      if (!a) continue;
      row.pos=a.pos;
      row.age=t-a.t;
      // Sem extrapolar antes ou depois da primeira e da última posição registradas.
      if (row.hp && b && b.t-a.t<=4) {
        row.pos=a.pos.map((v,j)=>v+(b.pos[j]-v)*row.age/(b.t-a.t));
        row.age=0;
      }
    }
    return {index,round,t,rows,events,plant,score:at===duration?score:round.score};
  }
  return {parts,duration,sample};
}

function describe({type,p,v,weapon:w,kind,site},rows) {
  const name=rows[p]?.nick || '';
  if (type==='kill') return name+'  ·  '+weapon(w)+'  ·  '+rows[v]?.nick;
  if (type==='death') return name+' morreu';
  if (type==='blind') return name+' cegou '+rows[v]?.nick;
  if (type==='grenade') return name+'  ·  '+grenades[kind];
  if (type==='buy') return name+' comprou '+weapon(w);
  if (bombEvents[type]) return [name,bombEvents[type],site].filter(Boolean).join(' · ');
  return '';
}

// Escala da maquete original do Ângulo. Os efeitos recebem o mesmo relógio do placar.
const K=600/5120;
function paint(canvas,map,{rows,events,t,plant},floor,selected) {
  const ctx=canvas.getContext('2d'),size=canvas.clientWidth;
  if (!size) return [];
  const pixels=Math.round(size*Math.min(2,devicePixelRatio));
  if (canvas.width!==pixels) canvas.width=canvas.height=pixels;
  ctx.setTransform(pixels/size,0,0,pixels/size,0,0);
  ctx.clearRect(0,0,size,size);
  map.draw(ctx,size,floor);
  const project=pos=>map.project(...pos,size);
  const onFloor=pos=>pos && map.floor(pos[2])===floor;
  const radius=Math.min(12,Math.max(8,size/50));
  const markers=[];
  ctx.lineCap='round';
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.font='600 '+Math.round(radius+3)+'px Inter, sans-serif';
  function dot(x,y,r,color) {
    ctx.beginPath();
    ctx.arc(x,y,r,0,2*Math.PI);
    ctx.fillStyle=color;
    ctx.fill();
  }
  function line(a,b,color,width) {
    ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
  }
  for (const e of events) {
    const age=t-e.t;
    if (!onFloor(e.pos)) continue;
    if ((e.type==='hit'||e.type==='kill') && age<.6 && onFloor(e.target)) {
      const a=project(e.pos),b=project(e.target);
      ctx.save();ctx.globalAlpha=1-age/.6;
      line(a,b,'#0a1422',4);line(a,b,sideColor[rows[e.p]?.side] || '#fff',2);
      ctx.restore();
    }
    if (e.type==='grenade' && age<e.duration) {
      const [x,y]=project(e.pos);
      const g={kind:e.kind,land:e.t,expire:e.t+e.duration,path:[[e.t,...e.pos.map(n=>n*K)]]};
      if (g.kind==='decoy') {
        dot(x,y,radius,'#0a1422');ctx.fillStyle='#fff';ctx.fillText('D',x,y);
      } else drawGrenadeEffect(ctx,(u,v,z)=>project([u/K,v/K,z/K]),g,t,x,y);
    }
  }
  if (onFloor(plant?.pos)) {
    const [x,y]=project(plant.pos);
    dot(x,y,13,'#932c20');ctx.fillStyle='#fff';ctx.fillText('C4',x,y);
  }
  const visible=rows.filter(p=>onFloor(p.pos)).sort((a,b)=>
    (a.i===selected)-(b.i===selected) || !!a.hp-!!b.hp || b.age-a.age);
  for (const p of visible) {
    const [x,y]=project(p.pos),r=radius,color=sideColor[p.side];
    markers.push({x,y,i:p.i});
    ctx.save();
    if (p.i===selected) {dot(x,y,r+6,'#0a1422');dot(x,y,r+4,'#fff');}
    else if (p.age>4 && p.hp) ctx.globalAlpha=.65;
    if (!p.hp) {
      dot(x,y,r,'#0a1422');
      for (const d of [-1,1]) line([x-r/2,y-d*r/2],[x+r/2,y+d*r/2],color,2);
    } else {
      if (p.side==='CT') {
        ctx.beginPath();ctx.roundRect(x-r,y-r,2*r,2*r,4);
        ctx.strokeStyle='#0a1422';ctx.lineWidth=4;ctx.stroke();ctx.fillStyle=color;ctx.fill();
      } else {dot(x,y,r+2,'#0a1422');dot(x,y,r,color);}
      ctx.fillStyle='#0a1422';ctx.fillText(p.i+1,x,y);
      if (p.c4) {ctx.fillStyle='#ff6852';ctx.fillRect(x+r-4,y-r-4,8,8);}
    }
    ctx.restore();
  }
  for (const {x,y,i} of markers) {
    if (rows[i].blind) drawBlindBadge(ctx,x,y-radius-10,10,rows[i].blind);
  }
  return markers;
}

const icon=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const play=icon('M6 4 20 12 6 20Z'),pause=icon('M8 4V20M16 4V20');
const areas=['Superior','Inferior'];
function roster(node,{teams,players}) {
  const items=[];
  const headers=teams.map((name,index)=>{
    const group=document.createElement('section');
    group.innerHTML=`<div class="rp-line"><strong></strong><span>HP</span><span>K</span><span>D</span><span>A</span></div>`;
    group.querySelector('strong').textContent=name;
    for (const [i,player] of players.entries()) {
      if (player.team!==index) continue;
      const button=document.createElement('button');
      button.className='rp-line';
      button.dataset.slot=i;
      button.innerHTML=`<span class="rp-id"><b>${i+1}</b><bdi></bdi>${icon(blindIcon)}</span><span></span><span></span><span></span><span></span>`;
      button.querySelector('bdi').textContent=player.nick;
      items[i]=button;
      group.append(button);
    }
    node.append(group);
    return group;
  });
  return ({rows,round},selected,nuke,map)=>{
    for (const [team,group] of headers.entries()) {
      const side=round.ct===team?'CT':'TR';
      group.dataset.side=side;
      set(group.querySelector('strong'),side+' · '+teams[team]);
    }
    for (const row of rows) {
      const button=items[row.i];
      const status=[row.nick,row.hp?row.hp+' HP':'Eliminado',row.blind?'Cego':'',row.c4?'C4':'',
        row.pos && nuke ? areas[map.floor(row.pos[2])]:'',weapon(row.weapon),
        row.k+' abates',row.d+' mortes',row.a+' assistências'].filter(Boolean).join(' · ');
      button.title=status;
      button.setAttribute('aria-label',status);
      button.setAttribute('aria-pressed',String(selected===row.i));
      button.toggleAttribute('data-dead',!row.hp);
      button.toggleAttribute('data-blind',!!row.blind);
      button.toggleAttribute('data-c4',!!row.c4);
      button.firstElementChild.dataset.level=nuke && row.pos ? ['↑','↓'][map.floor(row.pos[2])] : '';
      [row.hp,row.k,row.d,row.a].forEach((v,i)=>set(button.children[i+1],v));
    }
  };
}

export function start(body,data,map) {
  const dialog=body.closest('dialog');
  const {parts,duration,sample}=timeline(data);
  const nuke=data.map==='nuke';
  body.innerHTML=`<div class="rp-stage">
    <div class="rp-score"><bdi></bdi><strong></strong><bdi></bdi></div>
    <div class="rp-floor" ${nuke?'':'hidden'}>
      <button data-floor="auto">Automático</button><button data-floor="0">Superior</button><button data-floor="1">Inferior</button>
    </div>
    <canvas role="img" aria-label="Posições registradas no radar. Selecione um jogador nas estatísticas."></canvas>
    <div class="rp-event"><span></span><button class="rp-jump" hidden>Ir à primeira ação</button></div>
    <div class="rp-track"><span></span><input type="range" aria-label="Tempo da partida" min="0" max="${duration}" step="0.1"><span>${clock(duration)}</span></div>
    <div class="rp-controls">
      <button class="rp-prev" title="Round anterior" aria-label="Round anterior">${icon('M5 5V19M19 5 8 12 19 19Z')}</button>
      <button class="rp-play"></button>
      <button class="rp-next" title="Próximo round" aria-label="Próximo round">${icon('M19 5V19M5 5 16 12 5 19Z')}</button>
      <select class="rp-round" aria-label="Round">${parts.map((r,i)=>`<option value="${i}">Round ${i+1}</option>`).join('')}</select>
      <select class="rp-rate" aria-label="Velocidade de reprodução">
        ${[.5,1,2,4,8].map(n=>`<option value="${n}" ${n===1?'selected':''}>${String(n).replace('.',',')}×</option>`).join('')}
      </select>
    </div>
    <div class="rp-player"></div>
    <p>O radar usa a última posição registrada. Trajetos e duração dos efeitos são estimativas.</p>
    </div>
    <aside class="rp-stats" id="rp-stats" aria-label="Estatísticas durante o replay">
      <div class="rp-roster"></div>
      <p>Selecione um jogador para ver os detalhes. K, D e A são abates, mortes e assistências.${nuke?' ↑ Superior · ↓ Inferior':''}</p>
    </aside>`;
  const $=selector=>dialog.querySelector(selector);
  const toggle=document.createElement('button');
  toggle.textContent='Estatísticas';
  toggle.setAttribute('aria-controls','rp-stats');
  toggle.setAttribute('aria-expanded','true');
  $('.rp-head').insertBefore(toggle,$('.rp-head button'));
  const showStats=roster($('.rp-roster'),data);
  const canvas=$('canvas'),range=$('input'),round=$('.rp-round'),rate=$('.rp-rate'),btn=$('.rp-play');
  const score=$('.rp-score'),floorButtons=[...body.querySelectorAll('[data-floor]')];
  const jump=$('.rp-jump');
  let at=0,selected=-1,level='auto',playing=false,last=0,frame,markers=[],prevInfo='';
  function render() {
    const state=sample(at);
    const {index,rows,events,t}=state,player=rows[selected];
    const lastPos=events.findLast(e=>e.pos)?.pos;
    const current=player?.pos || lastPos;
    const floor=level!=='auto'?Number(level):current?map.floor(current[2]):0;
    markers=paint(canvas,map,state,floor,selected);
    const info=[index,events.length,selected,floor,level,Math.floor(t),at===duration,
      ...rows.map(p=>[!!p.blind,p.pos && map.floor(p.pos[2])])].join('|');
    range.value=at;
    if (info===prevInfo) return;
    prevInfo=info;
    range.setAttribute('aria-valuetext','Round '+(index+1)+', '+clock(at)+' de '+clock(duration));
    round.value=index;
    $('.rp-prev').disabled=index===0;
    $('.rp-next').disabled=index===parts.length-1;
    set(range.previousElementSibling,clock(at));
    for (const [i,name] of data.teams.entries()) {
      const side=state.round.ct===i?'CT':'TR';
      const team=score.children[i*2];
      team.dataset.side=side;
      set(team,i===0?name+' · '+side:side+' · '+name);
    }
    set(score.children[1],state.score.join(' × '));
    if (nuke) for (const [i,b] of floorButtons.entries()) {
      b.setAttribute('aria-pressed',String(level===b.dataset.floor));
      b.toggleAttribute('data-current',i===floor+1);
    }
    const latest=events.findLast(e=>describe(e,rows));
    const first=state.round.events.find(e=>e.pos && e.type!=='grenade');
    jump.hidden=!first || first.t<=t;
    if (!jump.hidden) jump.onclick=()=>seek(state.round.start+first.t);
    set($('.rp-event span'),at===duration?'Fim da partida':latest ? clock(state.round.start+latest.t)+' · '+describe(latest,rows) :
      lastPos?'Round '+(index+1):'Sem posições até aqui');
    const detail=$('.rp-player');
    detail.hidden=!player;
    if (player) set(detail,[player.nick,player.hp?player.hp+' HP':'Eliminado',player.c4?'C4':'',
      player.blind?'Cego':'',player.weapon?'Última arma · '+weapon(player.weapon):'',
      player.pos ? [nuke?areas[map.floor(player.pos[2])]:'',player.age>=1?'Posição há '+Math.floor(player.age)+' s':''].filter(Boolean).join(' · ') :
        'Sem posição registrada'].filter(Boolean).join(' · '));
    showStats(state,selected,nuke,map);
  }
  function seek(value) {
    at=Math.max(0,Math.min(duration,value));
    if (at===duration && playing) playback(false);
    render();
  }
  function tick(now) {
    if (!playing || !dialog.open) return;
    frame=requestAnimationFrame(tick);
    if (now-last<1000/30) return;
    const elapsed=(now-last)/1000;
    last=now;
    seek(at+elapsed*Number(rate.value));
  }
  function playback(value) {
    playing=value;
    cancelAnimationFrame(frame);
    if (playing) {
      if (at===duration) seek(0);
      last=performance.now();
      frame=requestAnimationFrame(tick);
    }
    btn.innerHTML=playing?pause:play;
    btn.title=playing?'Pausar':'Reproduzir';
    btn.setAttribute('aria-label',btn.title);
  }
  function select(i) {
    selected=selected===i?-1:i;
    level='auto';
    render();
  }
  toggle.onclick=()=>{
    const stats=$('.rp-stats');
    stats.hidden=!stats.hidden;
    toggle.setAttribute('aria-expanded',String(!stats.hidden));
    render();
  };
  $('.rp-roster').onclick=e=>{
    const button=e.target.closest('button');
    if (!button) return;
    select(Number(button.dataset.slot));
    if (selected>=0 && matchMedia('(max-width: 840px)').matches && e.detail)
      dialog.scrollTop=0;
  };
  canvas.onclick=e=>{
    const marker=markers.findLast(p=>Math.hypot(e.offsetX-p.x,e.offsetY-p.y)<18);
    if (marker) select(marker.i);
  };
  for (const b of floorButtons) b.onclick=()=>{level=b.dataset.floor;render();};
  btn.onclick=()=>playback(!playing);
  $('.rp-prev').onclick=()=>seek(parts[Number(round.value)-1].start);
  $('.rp-next').onclick=()=>seek(parts[Number(round.value)+1].start);
  round.onchange=()=>seek(parts[Number(round.value)].start);
  range.oninput=()=>seek(Number(range.value));
  dialog.onkeydown=e=>{
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.matches('select')) return;
    if (e.key===' ' && !e.target.matches('button')) playback(!playing);
    else if (['ArrowLeft','ArrowRight'].includes(e.key))
      seek(at+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?1:5));
    else return;
    e.preventDefault();
  };
  const observer=new ResizeObserver(render);
  observer.observe(canvas);
  const hide=()=>{if(document.hidden) playback(false);};
  document.addEventListener('visibilitychange',hide);
  dialog.addEventListener('close',()=>{
    cancelAnimationFrame(frame);
    observer.disconnect();
    document.removeEventListener('visibilitychange',hide);
  });
  render();
  playback(!matchMedia('(prefers-reduced-motion: reduce)').matches);
  btn.focus({preventScroll:true});
}
