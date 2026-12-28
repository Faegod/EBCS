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
  // Demos já convertidas para o site por tools/replay-web/partida.py.
  const published=window.EBCSPartidas || [];
  const mixes=()=>published.filter(d=>!d.jogo).map(d=>({...d,kind:'mix',demo:d.id}));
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
      replay:replayFor(event,g),demo:published.find(d=>d.jogo===g.id && radar(d.map)===radar(g.map) && d.date===(event.date || '2026-12-27'))?.id,
      log:g.log && Number.isInteger(event.id) && Number.isInteger(g.id) ? [event.id,g.id] : null,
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
    if (context) return [...mixes(),...legacy(context.players),...official(context.players,context.book.matches)];
    if (!window.ebcsPublic) await script('central-dados.js');
    if (!window.EBCSSeason) await script('ranking-data.js');
    const {players,fingerprint}=ebcsPublic;
    return [...mixes(),...legacy(players),...official(players,EBCSSeason.fingerprint===fingerprint ? EBCSSeason.matches : [])];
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
    const found=events.flatMap(competition);
    // A cópia estática de abertura pode ser anterior ao último mapa encerrado.
    if (sameEdition(snapshot)) {
      const known=new Set(events.filter(sameEdition).flatMap(e=>e.games.filter(g=>g.score).map(g=>g.id)));
      const missing=catalog.games.filter(g=>!known.has(g.id));
      found.push(...competition({...catalog,games:missing}));
    }
    return found;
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
  const supported=['ancient','anubis','cache','dust2','inferno','mirage','nuke'];
  const radar=name=>normalize(name).replace(/^de_/,'').replaceAll(' ','').replace(/^dustii$/,'dust2');
  function scoreOf(game) {
    const pair=/^(\d{1,3})\s*[×x:–-]\s*(\d{1,3})$/i.exec(game.score);
    return pair && pair.slice(1).map(Number);
  }
  function replayButtons(id,game,admin=false) {
    // Um objeto em game.replay só confere um log aberto à mão: ainda não há o que assistir.
    const log=typeof game.replay==='string' || (admin && game.kind==='lan' && game.log && scoreOf(game));
    if (!game.demo && !log && !(supported.includes(radar(game.map)) && scoreOf(game))) return '';
    const button=(mode,path,label,extra='')=>`<button class="btn" type="button" data-watch="${mode}" data-partida="${text(id)}" ${extra}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${label}</button>`;
    return '<div class="rp-actions">'+
      (game.demo ? button('3d','M12 2 21 7V17L12 22 3 17V7Z M3 7 12 12 21 7M12 12V22','Assistir em 3D','aria-haspopup="dialog"') : '')+
      (game.demo || log ? button('2d','M6 4 20 12 6 20Z','Assistir em 2D','aria-haspopup="dialog"') : '')+
      (game.demo ? '' : button('demo','M12 16V4M7 9l5-5 5 5M4 20h16','Abrir demo .dem','title="O arquivo fica neste dispositivo"')+
        '<p>O 3D desta partida precisa do arquivo .dem gravado pelo servidor.</p>')+'</div>';
  }
  async function record(game,key,file) {
    if (!window.EBCSReplayData) await script('replay-data.js');
    if (!file) return EBCSReplayData.load(game,key);
    if (file.size>12*1024*1024) throw Error('Selecione um arquivo .log de até 12 MB.');
    return EBCSReplayData.local(await file.text(),typeof game.replay==='object' ? game.replay : undefined);
  }
  function pick(done) {
    const input=document.createElement('input');
    input.type='file';
    input.accept='.dem,.log';
    input.onchange=()=>input.files[0] && done(input.files[0]);
    input.click();
  }
  // O player abre num quadro próprio. Ao fechar, o navegador devolve a memória do mapa 3D.
  // As páginas da LAN usam o player publicado. Os arquivos locais não saem do dispositivo.
  const player=location.hostname.endsWith('.github.io') ? new URL('replay/index.html',location.href).href :
    'https://faegod.github.io/EBCS/replay/index.html';
  function watch(game,key,mode='3d',file=null) {
    const isDemo=/\.dem$/i.test(file?.name);
    const dialog=document.createElement('dialog');
    dialog.className='rp';
    dialog.setAttribute('aria-label','Replay da partida');
    dialog.innerHTML='<div class="rp-wait"><p role="status">Abrindo o replay…</p><button type="button" class="btn">Fechar</button></div>';
    const wait=dialog.querySelector('.rp-wait');
    const say=message=>{
      if (!dialog.open) return;
      frame.remove();
      wait.hidden=false;
      wait.firstChild.textContent=message;
      wait.lastChild.focus();
    };
    const frame=document.createElement('iframe');
    frame.title='Player de replay';
    frame.allow='fullscreen';
    frame.referrerPolicy='no-referrer';
    frame.src=player+(game.demo && !file ? '#r='+game.demo : '#espera=1')+'&v='+(file && !isDemo ? '2d' : mode);
    wait.lastChild.onclick=()=>dialog.close();
    const timeout=setTimeout(()=>say('O player não respondeu. Confira a internet e tente novamente.'),20000);
    // Fora do quadro só se prepara o que ele não consegue ler: o log do servidor.
    const source=game.demo && !file ? null : isDemo ? Promise.resolve({file}) :
      record(game,key,file).then(data=>({record:data,title:file ? file.name.replace(/\.log$/i,'') : [game.title,game.stage].filter(Boolean).join(' · ')}));
    source?.catch(error=>say(file && !(error instanceof TypeError) ? error.message : 'Não foi possível carregar o replay desta partida. Tente novamente.'));
    const receive=event=>{
      if (event.source!==frame.contentWindow || event.data?.type!=='ebcs-replay') return;
      if (event.data.state==='close') return dialog.close();
      clearTimeout(timeout);
      wait.hidden=true;
      frame.focus();
      if (event.data.state==='waiting') source?.then(data=>frame.contentWindow?.postMessage({type:'ebcs-replay',...data},new URL(player).origin),()=>{});
    };
    // O botão Voltar do celular fecha o replay e mantém a página.
    const leave=()=>dialog.close();
    window.addEventListener('message',receive);
    history.pushState({replay:true},'');
    window.addEventListener('popstate',leave);
    dialog.onclose=()=>{
      clearTimeout(timeout);
      window.removeEventListener('message',receive);
      window.removeEventListener('popstate',leave);
      dialog.remove();
      if (history.state?.replay) history.back();
    };
    dialog.append(frame);
    document.body.append(dialog);
    dialog.showModal();
  }
  function open(button,game,key) {
    const mode=button.dataset.watch;
    if (mode==='demo') pick(file=>watch(game,key,'3d',file));
    else watch(game,key,mode);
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
        <button type="button" class="btn rp-local" title="O arquivo fica neste dispositivo">Abrir demo ou log</button>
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
    section.querySelector('.rp-local').onclick=()=>pick(file=>watch({},null,'3d',file));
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
      const replay=e.target.closest('[data-watch]');
      if (replay) open(replay,games[replay.dataset.partida],key);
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
  globalThis.EBCSAcervo={mount,ranked,sortOptions,open,replayButtons,match};
})();
