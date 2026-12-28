(() => {
  'use strict';

  const api='/api/original/draft/archive';
  const text=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;');
  const normalize=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const format=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
  const number=n=>Number.isFinite(n) ? format.format(n) : '—';
  const counters={rating:'Maior rating',kills:'Mais abates',firstKills:'Mais first kills',clutches:'Mais clutches',kd:'Maior K/D',adr:'Maior ADR'};
  function sortOptions(selected) {
    return '<select id="playerSort" aria-label="Ordenar jogadores">'+Object.entries(counters)
      .map(([key,label])=>`<option value="${key}" ${selected===key?'selected':''}>${label}</option>`).join('')+'</select>';
  }
  function ranked(players,key,term,team) {
    const query=normalize(term);
    const rows=[...players].sort((a,b)=>(b[key]??-Infinity)-(a[key]??-Infinity) || a.nick.localeCompare(b.nick,'pt-BR'));
    let place;
    return rows.map((player,i)=>{
      if (player[key]!==rows[i-1]?.[key]) place=i+1;
      return {player,place:Number.isFinite(player[key]) ? place+'º' : '—'};
    }).filter(({player:p})=>!query || [p.nick,p.steamUrl,team(p.team)].some(v=>normalize(v).includes(query)));
  }

  // Os recortes da Glacon podem reunir várias partidas, sem data nem confronto conhecidos.
  function legacy(players) {
    const tables=new Map();
    for (const p of players) for (const row of p.reports) {
      const id=row.relatorio;
      if (!tables.has(id)) tables.set(id,{title:'Tabela '+id,kind:'table',rows:[]});
      tables.get(id).rows.push({...row,firstKills:row.first_kills,aliases:[p.name,...p.aliases]});
    }
    return [...tables.values()].sort((a,b)=>a.title.localeCompare(b.title,'pt-BR',{numeric:true}));
  }
  function official(players,matches) {
    const games=new Map();
    for (const row of matches) {
      if (row.simulated || row.official===false || !players[row.playerId]) continue;
      const p=players[row.playerId];
      if (!games.has(row.id)) games.set(row.id,{kind:'mix',date:row.date,title:row.eventId,
        stage:row.format || 'Mix',map:row.map,a:row.team,b:row.opponent,score:row.score,rows:[]});
      games.get(row.id).rows.push({...row,nick:p.name,aliases:p.aliases,firstKills:row.first_kills});
    }
    return [...games.values()];
  }
  function competition(event) {
    const {teams,games,playoffs}=event;
    return [...games,...(playoffs?.series||[]).flatMap(s=>s.games)].filter(g=>g.score).map(g=>{
      const sides=[g.a,g.b].map(id=>teams.find(t=>t.id===id));
      const stage=g.series ? (g.series===3?'Final':'Semifinal '+g.series)+' · Mapa '+g.index : g.round+'ª rodada';
      return {title:event.title || 'BootCamp Natalino',kind:event.kind || 'campeonato',date:event.date || '2026-12-27',
        a:sides[0].name,b:sides[1].name,map:g.map,arena:g.arena,score:g.score.join(' × '),stage,
        log:g.log && Number.isInteger(event.id) && Number.isInteger(g.id) ? [event.id,g.id] : null,
        rows:sides.flatMap(t=>t.players.map(p=>({nick:p.nick,team:t.name,...g.stats.find(s=>s.id===p.id)})))};
    });
  }

  // O histórico pesado só é carregado ao abrir o Acervo. Não participa do cálculo do MVP.
  function script(name) {
    return new Promise((resolve,reject)=>{
      const tag=document.createElement('script');
      tag.src=name;
      tag.onload=resolve;
      tag.onerror=reject;
      document.head.append(tag);
    });
  }
  async function tables(context) {
    if (context) return [...legacy(context.players),...official(context.players,context.book.matches)];
    if (!window.ebcsPublic) await script('central-dados.js');
    if (!window.EBCSSeason) await script('ranking-data.js');
    const {players,fingerprint}=ebcsPublic;
    return [...legacy(players),...official(players,EBCSSeason.fingerprint===fingerprint ? EBCSSeason.matches : [])];
  }
  const options=key=>({headers:key?{Authorization:'Bearer '+key}:{},cache:'no-store',
    mode:'same-origin',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
  async function editions(key,current) {
    if (!location.hostname.endsWith('.github.io') && location.protocol!=='file:') {
      const response=await fetch(api,options(key));
      if (response.ok) {
        const data=await response.json();
        return data.editions.flatMap(competition).concat(key && data.records || []);
      }
      if (key || response.status!==404) throw Error();
    }
    if (!current && location.hostname.endsWith('.github.io')) {
      const feed='https://raw.githubusercontent.com/Faegod/EBCS/refs/heads/draft-dados/draft.json';
      try {
        const response=await fetch(feed,{cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(8000)});
        if (response.ok) current=await response.json();
      } catch { /* Em caso de falha, o site estático inclui uma cópia local. */ }
    }
    const snapshot=current || await (await fetch('./draft.json')).json();
    return [snapshot,...(snapshot.archive?.editions || [])].flatMap(competition);
  }

  const columns={kills:'K',deaths:'D',assists:'A',firstKills:'FK',clutches:'Clutch',adr:'ADR',rating:'Rating'};
  function stats(game) {
    const groups=new Map();
    for (const row of game.rows) {
      if (!groups.has(row.team)) groups.set(row.team,[]);
      groups.get(row.team).push(row);
    }
    return [...groups].map(([team,rows])=>`<table>
      <caption>${text(team || 'Frags')}</caption>
      <thead><tr><th scope="col">Jogador</th>${Object.entries(columns).map(([key,label])=>
        `<th scope="col" class="ac-${key}">${label}</th>`).join('')}</tr></thead>
      <tbody>${[...rows].sort((a,b)=>(b.kills??-1)-(a.kills??-1)).map(r=>
        `<tr><th scope="row"><bdi>${text(r.nick)}</bdi></th>${Object.keys(columns).map(key=>
          `<td class="ac-${key}">${number(r[key])}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>`).join('');
  }
  const kindName={campeonato:'Campeonato',mix:'Mix',lan:'LAN',table:'Tabela antiga'};
  const date=g=>g.date?.slice(0,10).split('-').reverse().join('/');
  function entry(g,i,admin) {
    const meta=[g.stage,g.map,g.arena].filter(Boolean).join(' · ');
    const desc=g.kind==='table' ? g.title+' · '+g.rows.length+' registros' : meta || 'Partida';
    const log=admin && g.log ? '<button class="btn" type="button" data-log="'+i+'">Baixar log</button><span role="status"></span>'
      : admin ? 'Sem log arquivado' : '';
    return `<details><summary>
      <span class="ac-meta">${window.mixMaps?.art(g.map)||''}${text(desc)}</span>
      <span class="ac-duel"><bdi>${text(g.a)}</bdi><strong>${text(g.score)}</strong><bdi>${text(g.b)}</bdi></span>
      <span class="ac-more">Frags</span></summary>
      <div class="ac-sheet" data-sheet="${i}"></div>
      <div class="ac-log">${log}</div>
    </details>`;
  }
  async function download(button,[event,game],key) {
    const status=button.nextElementSibling;
    button.disabled=true;
    status.textContent='Preparando log…';
    try {
      const response=await fetch(api+'/'+event+'/'+game+'/log',options(key));
      if (!response.ok) throw Error();
      const blob=await response.blob();
      if (!button.isConnected || !blob.size) throw Error();
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download='ebcs-'+event+'-jogo-'+game+'.log';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      status.textContent='Download solicitado';
    } catch {
      status.textContent='Falha ao baixar o log. Confira a sessão e tente novamente.';
    } finally { button.disabled=false; }
  }
  function mount(root,{key,current,context,search}={}) {
    root.innerHTML=`<section class="acervo" aria-label="Acervo de partidas">
      <div class="ac-tools">
        <h2>Campeonatos e mixes</h2>
        ${search?'':'<input id="archiveSearch" type="search" aria-label="Buscar no acervo" placeholder="Evento, data, mapa, time ou nick">'}
        <select aria-label="Tipo de registro" id="archiveType">
          <option value="">Todos os registros</option>
          <option value="campeonato">Campeonatos</option>
          <option value="mix">Mixes</option>
          ${key?'<option value="lan">Logs da LAN</option>':''}
          <option value="table">Tabelas antigas</option>
        </select>
      </div>
      <p role="status" class="ac-count">Consultando acervo…</p>
      <div class="ac-warning" role="alert"></div>
      <div class="ac-list"></div>
    </section>`;
    const section=root.querySelector('.acervo');
    const field=search || section.querySelector('input');
    const type=section.querySelector('select');
    const count=section.querySelector('.ac-count');
    const list=section.querySelector('.ac-list');
    const warning=section.querySelector('.ac-warning');
    let games;
    function update() {
      if (!games) return;
      const query=normalize(field.value).split(/\s+/);
      const found=games.filter(g=>(!type.value || type.value===g.kind) && query.every(q=>g.search.includes(q)));
      count.textContent=found.length ? found.length+' '+(found.length===1?'registro':'registros')+' · K, D e A são abates, mortes e assistências. FK indica o primeiro abate. Traço indica dado ausente.'
        : 'Nenhum registro encontrado. Tente outro termo ou tipo.';
      let last;
      list.innerHTML=found.map(g=>{
        const kind=kindName[g.kind];
        const heading=g.kind==='table' ? 'Tabelas antigas da Glacon' :
          [date(g),normalize(g.title).startsWith(normalize(kind))?'':kind,g.title].filter(Boolean).join(' · ');
        const first=last!==heading;
        last=heading;
        const note=g.kind==='table' ? '<p>Sem data confirmada. Uma tabela pode reunir várias partidas.</p>' : '';
        return (first?'<h3>'+text(heading)+'</h3>'+note:'')+entry(g,g.index,!!key);
      }).join('');
    }
    list.addEventListener('toggle',e=>{
      if (!e.target.open) return;
      const sheet=e.target.querySelector('[data-sheet]');
      if (!sheet.hasChildNodes()) sheet.innerHTML=stats(games[sheet.dataset.sheet]);
    },true);
    list.addEventListener('click',e=>{
      const button=e.target.closest('[data-log]');
      if (key && button) download(button,games[button.dataset.log].log,key);
    });
    const load=async()=>{
      warning.replaceChildren();
      count.textContent='Consultando acervo…';
      const sources=await Promise.allSettled([editions(key,current),tables(context)]);
      if (!section.isConnected) return;
      if (sources.some(s=>s.status==='rejected')) {
        warning.innerHTML='Parte do acervo está indisponível. <button class="text-btn" type="button">Tentar novamente</button>';
        warning.querySelector('button').onclick=load;
      }
      games=sources.flatMap(s=>s.value || []).sort((a,b)=>(b.date || '').localeCompare(a.date || ''));
      games.forEach((g,i)=>{
        g.index=i;
        g.search=normalize([g.title,g.date,date(g),g.stage,g.map,g.arena,g.a,g.b,
          ...g.rows.flatMap(r=>[r.nick,...(r.aliases || [])])].join(' '));
      });
      if (!search) field.oninput=update;
      type.onchange=update;
      update();
    };
    load();
    return update;
  }
  globalThis.EBCSAcervo={mount,ranked,sortOptions};
})();
