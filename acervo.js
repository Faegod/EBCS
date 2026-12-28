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
  // O primeiro BootCamp teve súmulas publicadas antes da integração dos logs.
  const catalog=window.EBCSReplayCatalog;
  function sameEdition(event) {
    return catalog && (event.date || '2026-12-27')===catalog.date &&
      (event.title || 'BootCamp Natalino')===catalog.title;
  }
  function replayFor(event,g) {
    if (!g.score || !g.map) return;
    if (typeof g.replay==='string') return g.replay;
    const teams=[g.a,g.b].map(id=>event.teams.find(t=>t.id===id));
    if (!g.series && sameEdition(event)) {
      const match=catalog.games.find(item=>item.id===g.id && item.map===g.map && item.a===g.a &&
        item.b===g.b && item.score.join()===g.score.join());
      if (match && teams.every(t=>t.name===catalog.teams.find(c=>c.id===t.id)?.name)) return match.replay;
    }
    if (teams.every(t=>t.players.some(p=>p.steamUrl)))
      return {teams,score:g.score,map:g.map,date:event.date || '2026-12-27'};
  }
  function match(event,g) {
    const sides=[g.a,g.b].map(id=>event.teams.find(t=>t.id===id));
    const stage=g.series ? (g.series===3?'Final':'Semifinal '+g.series)+' · Mapa '+g.index : g.round+'ª rodada';
    return {title:event.title || 'BootCamp Natalino',kind:event.kind || 'campeonato',date:event.date || '2026-12-27',
      a:sides[0].name,b:sides[1].name,map:g.map,arena:g.arena,score:g.score.join(' × '),stage,
      replay:replayFor(event,g),log:g.log && Number.isInteger(event.id) && Number.isInteger(g.id) ? [event.id,g.id] : null,
      rows:sides.flatMap(t=>t.players.map(p=>({nick:p.nick,team:t.name,...g.stats.find(s=>s.id===p.id)})))};
  }
  function competition(event) {
    return [...event.games,...(event.playoffs?.series||[]).flatMap(s=>s.games)]
      .filter(g=>g.score).map(g=>match(event,g));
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
    const events=[snapshot,...(snapshot.archive?.editions || [])];
    const published=events.flatMap(competition);
    // A cópia estática de abertura pode ser anterior ao último mapa encerrado.
    if (sameEdition(snapshot)) {
      const known=new Set(events.filter(sameEdition).flatMap(e=>e.games.filter(g=>g.score).map(g=>g.id)));
      const missing=catalog.games.filter(g=>!known.has(g.id));
      published.push(...competition({...catalog,games:missing}));
    }
    return published;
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
  const localPlayer='http://127.0.0.1:3217';
  const supported=['ancient','anubis','cache','dust2','inferno','mirage','nuke'];
  const radar=name=>normalize(name).replace(/^de_/,'').replaceAll(' ','').replace(/^dustii$/,'dust2');
  function scoreOf(game) {
    const pair=/^(\d{1,3})\s*[×x:–-]\s*(\d{1,3})$/i.exec(game.score);
    return pair && pair.slice(1).map(Number);
  }
  // O fragmento identifica a demo no computador sem incluir nicks, Steam ou o arquivo.
  function playerURL(game) {
    const map=radar(game.map),score=scoreOf(game);
    if (!score || !supported.includes(map)) return;
    const teams=[game.a,game.b].map(team=>(game.rows || []).filter(p=>p.team===team));
    const complete=game.a!==game.b && teams.every(rows=>rows.length===5 && rows.every(p=>
      [p.kills,p.deaths].every(n=>Number.isSafeInteger(n) && n>=0)));
    const kd=complete ? '&kd='+teams.map(rows=>rows.map(p=>p.kills+'.'+p.deaths).join(',')).join('~') : '';
    return localPlayer+'/#ebcs=1&map=de_'+map+'&score='+score.join('-')+kd;
  }
  function replayButtons(id,game,admin=false) {
    const replay=game.replay || (admin && game.kind==='lan' && game.log && scoreOf(game));
    const hasMap=supported.includes(radar(game.map)) && scoreOf(game);
    if (!replay && !hasMap) return '';
    const button=(mode,path,label)=>`<button class="btn rp-watch${mode}" type="button" data-replay${mode}="${text(id)}" aria-haspopup="dialog">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${label}</button>`;
    return '<div class="rp-actions">'+
      button('','M6 4 20 12 6 20Z','Assistir em 2D')+
      (hasMap ? button('3d','M12 2 21 7V17L12 22 3 17V7Z M3 7 12 12 21 7M12 12V22','Assistir em 3D') : '')+'</div>';
  }
  const loading=label=>`<p class="rp-loading" role="status"><svg aria-hidden="true" viewBox="0 0 32 32">
    <circle cx="16" cy="16" r="13"/><circle cx="16" cy="16" r="7"/><path d="M16 16 26 6"/></svg><span>${label}</span></p>`;
  async function readReplay(game,key,file) {
    if (!window.EBCSReplayData) await script('replay-data.js');
    if (!file) return EBCSReplayData.load(game,key);
    if (!/\.log$/i.test(file.name) || file.size>12*1024*1024) throw Error('Selecione um arquivo .log de até 12 MB.');
    return EBCSReplayData.local(await file.text(),game.replay);
  }
  // O Acervo e a súmula compartilham o mesmo visualizador. O log bruto continua restrito à LAN.
  function watch(game,key,file,threeD=false,preview=false) {
    const controller=new AbortController();
    const {signal}=controller;
    const dialog=document.createElement('dialog');
    dialog.className='rp';
    dialog.setAttribute('aria-labelledby','rp-title');
    dialog.innerHTML=`<div class="rp-head"><h2></h2><button aria-label="Fechar replay">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18M6 18 18 6"/></svg></button></div>
      <div class="rp-body"></div>`;
    const title=dialog.querySelector('h2');
    title.id='rp-title';
    title.textContent=preview?'Prévia da Mirage':(game.map || 'Partida')+' · Replay em '+(threeD?'3D':'2D');
    dialog.querySelector('button').onclick=()=>dialog.close();
    document.body.append(dialog);
    const body=dialog.querySelector('.rp-body');
    const leave=()=>dialog.close();
    window.addEventListener('hashchange',leave);
    dialog.onclose=()=>{
      controller.abort();
      window.removeEventListener('hashchange',leave);
      dialog.remove();
      if (preview) {
        const url=new URL(location.href);
        if (url.searchParams.get('mirage')==='1') {
          url.searchParams.delete('mirage');
          history.replaceState(history.state,'',url);
          document.querySelector('.ac-tools .rp-preview')?.focus({preventScroll:true});
        }
      }
    };
    dialog.showModal();
    if (threeD && !preview && radar(game.map)!=='mirage') return open3D(dialog,body,playerURL(game));
    const direct=typeof game.replay==='string' || (key && game.kind==='lan' && game.log);
    const acceptsLog=!threeD && (!game.map || typeof game.replay==='object');
    function choose(target) {
      const picker=document.createElement('input');
      picker.type='file';
      picker.accept=acceptsLog?'.log,.dem':'.dem';
      picker.hidden=true;
      const pick=document.createElement('button');
      pick.className='btn rp-pick-demo';
      pick.textContent=acceptsLog?'Escolher .log ou .dem':'Escolher demo .dem';
      pick.onclick=()=>picker.click();
      picker.onchange=()=>{
        if (!picker.files[0]) return;
        file=picker.files[0];
        if (target===body) load();
        else {
          dialog.addEventListener('close',()=>watch(game,key,file),{once:true});
          dialog.close();
        }
      };
      target.append(pick,picker);
    }
    function promptFile(message) {
      body.innerHTML='<p></p>';
      const note=body.querySelector('p');
      note.textContent=message || (threeD?'Selecione a demo desta partida. Vamos conferir o mapa, o placar, os abates e as mortes com a súmula.':
        'Selecione o arquivo da partida neste dispositivo.');
      if (message) {
        note.className='rp-error';
        note.setAttribute('role','alert');
      }
      choose(body);
      if (threeD) {
        const other=document.createElement('button');
        other.className='text-btn rp-preview';
        other.textContent='Ver prévia anônima da Mirage';
        other.onclick=()=>{
          preview=true;
          game={};
          file=null;
          title.textContent='Prévia da Mirage';
          load();
        };
        body.append(other);
      }
    }
    if (!preview && !file && (threeD || !direct)) return promptFile();
    async function load() {
      body.innerHTML=loading(preview?'Carregando prévia da Mirage…':'Carregando partida…');
      const progress=body.querySelector('.rp-loading span');
      const onProgress=label=>{progress.textContent=label;};
      const isDemo=preview || /\.dem$/i.test(file?.name);
      try {
        if (file && !isDemo && (!acceptsLog || !/\.log$/i.test(file.name)))
          throw Error(acceptsLog?'Use uma demo .dem ou um log .log.':'Use uma demo .dem desta partida.');
        const source=isDemo ? import('./replay-demo.js').then(m=>m.demo(file,game,signal,onProgress)) :
          readReplay(game,key,file);
        const [player,data]=await Promise.all([import('./replay.js?v=mirage1'),source,
          window.EBCSReplayMaps || script('replay-maps.js')]);
        if (!dialog.open) return;
        if (!data?.rounds?.length) throw Error('O arquivo não tem rounds para reproduzir.');
        if (threeD && data.map!=='mirage') throw Error('Selecione uma demo da Mirage.');
        if (file && data) {
          const mapName=data.map==='dust2'?'Dust II':data.map[0].toUpperCase()+data.map.slice(1);
          title.textContent=mapName+(isDemo?' · Demo':' · Replay em 2D');
        }
        const map=await EBCSReplayMaps.load(data.map);
        if (!dialog.open) return;
        player.start(body,data,map,{signal,threeD,preview});
        if (!file && !isDemo) choose(body.querySelector('.rp-stage'));
      } catch (error) {
        if (!dialog.open) return;
        if (file) return promptFile(error instanceof TypeError ? 'Não foi possível abrir o arquivo. Confira a conexão e tente novamente.' : error.message);
        body.innerHTML='<p class="rp-error" role="alert">Não foi possível carregar o replay deste mapa.</p><button class="btn">Tentar novamente</button>';
        body.querySelector('button').onclick=load;
        if (!preview) choose(body);
      }
    }
    load();
  }
  // Para os demais mapas, o aplicativo de computador abre a demo.
  function open3D(dialog,body,url) {
    if (!url || matchMedia('(max-width:1024px) and (pointer:coarse)').matches) {
      body.innerHTML='<p role="status">Para assistir em 3D, use um computador com a demo <strong>.dem</strong> da partida. Execute <strong>Abrir Replay CS2.cmd</strong> e abra este mapa no histórico da EBCS.</p>';
      return;
    }
    let frame,timeout;
    function disconnect() {
      clearTimeout(timeout);
      frame?.remove();
      frame=null;
      dialog.classList.remove('rp-3d');
    }
    function fallback(error=false) {
      disconnect();
      if (!dialog.open) return;
      body.innerHTML=`<p role="status">${error?'O player não conseguiu abrir a demo. Confira o arquivo .dem desta partida.':
        'O player 3D local não respondeu. No computador, execute <strong>Abrir Replay CS2.cmd</strong> e tente novamente. Tenha a demo <strong>.dem</strong> da partida disponível.'}</p>
        <div class="rp-options"><button type="button" class="btn">Tentar novamente</button>
        <a class="text-btn" target="_blank" rel="noopener noreferrer">Procurar demo em nova aba</a></div>`;
      body.querySelector('button').onclick=connect;
      body.querySelector('a').href=url;
    }
    function receive(event) {
      if (!dialog.open || !frame || event.origin!==localPlayer || event.source!==frame.contentWindow ||
          event.data?.type!=='ebcs3d') return;
      const state=event.data.state;
      if (state==='close') return dialog.close();
      if (state==='error') return fallback(true);
      if (state!=='loading' && state!=='ready') return;
      clearTimeout(timeout);
      frame.classList.toggle('rp-ready',state==='ready');
      if (frame.hidden) {
        body.querySelector('.rp-loading').remove();
        dialog.classList.add('rp-3d');
        frame.hidden=false;
        frame.focus();
      }
    }
    function connect() {
      disconnect();
      body.innerHTML=loading('Abrindo o player de demos…');
      frame=document.createElement('iframe');
      frame.title='Replay em 3D no computador';
      frame.referrerPolicy='no-referrer';
      frame.allowFullscreen=true;
      frame.hidden=true;
      frame.src=url;
      body.append(frame);
      dialog.querySelector('.rp-head button').focus({preventScroll:true});
      timeout=setTimeout(fallback,5000);
    }
    window.addEventListener('message',receive);
    dialog.addEventListener('close',()=>{
      window.removeEventListener('message',receive);
      disconnect();
    },{once:true});
    connect();
  }
  function entry(g,i,admin) {
    const meta=[g.stage,g.map,g.arena].filter(Boolean).join(' · ');
    const desc=g.kind==='table' ? g.title+' · '+g.rows.length+' registros' : meta || 'Partida';
    const log=admin && g.log ? '<button class="btn" type="button" data-log="'+i+'">Baixar log</button><span role="status"></span>'
      : admin ? 'Sem log arquivado' : '';
    const actions=replayButtons(i,g,admin);
    return `<details><summary>
      <span class="ac-meta">${window.mixMaps?.art(g.map)||''}${text(desc)}</span>
      <span class="ac-duel"><bdi>${text(g.a)}</bdi><strong>${text(g.score)}</strong><bdi>${text(g.b)}</bdi></span>
      <span class="ac-more">${actions?'Frags e replay':'Frags'}</span></summary>
      ${actions}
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
        <button type="button" class="btn rp-preview" aria-haspopup="dialog">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 21 7V17L12 22 3 17V7Z M3 7 12 12 21 7M12 12V22"/></svg>
          Ver Mirage em 3D</button>
        <button type="button" class="btn rp-local" title="O arquivo fica neste dispositivo">Abrir .log ou .dem em 2D</button>
        <input type="file" accept=".log,.dem" hidden>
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
    const field=search || section.querySelector('#archiveSearch');
    const file=section.querySelector('[type=file]');
    const preview=section.querySelector('.rp-preview');
    preview.onclick=()=>watch({},null,null,true,true);
    section.querySelector('.rp-local').onclick=()=>file.click();
    file.onchange=()=>{
      if (file.files[0]) watch({},null,file.files[0]);
      file.value='';
    };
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
      const threeD=e.target.closest('[data-replay3d]');
      if (threeD) watch(games[threeD.dataset.replay3d],null,null,true);
      const replay=e.target.closest('[data-replay]');
      if (replay) watch(games[replay.dataset.replay],key);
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
  globalThis.EBCSAcervo={mount,ranked,sortOptions,watch,replayButtons,replayFor,match};
  // A prévia independente não precisa esperar a atualização da classificação.
  if (location.pathname.endsWith('/draft.html') && location.hash==='#acervo' &&
      new URLSearchParams(location.search).get('mirage')==='1') watch({},null,null,true,true);
})();
