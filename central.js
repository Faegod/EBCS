(() => {
  'use strict';
  const M = CentralModel;
  const {players,ranks,impact,category} = MixEngine;
  const {base:archive, embedded, published, stateKey:storageKey} = mixLocal;
  const storage = () => archive ? sessionStorage : localStorage;
  const $ = (q,root=document) => root.querySelector(q);
  const main = $('main'), dialog = $('dialog'), rail = $('#rail');
  const paths = {
    central:'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',
    sorteio:'M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-3m4-6c1-2 2-3 4-3h3m-3-3 3 3-3 3',
    live:'M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M8 7a6.4 6.4 0 0 0 0 10M16 7a6.4 6.4 0 0 1 0 10M5 4a10.6 10.6 0 0 0 0 16M19 4a10.6 10.6 0 0 1 0 16',
    jogadores:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2m10-14a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0m4-3q6 3 0 6m1 4q5 1 5 7',
    acervo:'M3 4h18v4H3zM5 8v12h14V8m-9 4h4',
    historico:'M3 11a9 9 0 1 1 2 7M3 4v7h6m3-4v6l3 2',
    draft:'M6 3h12v6a6 6 0 0 1-12 0zM6 6H2q0 7 5 7m11-7h4q0 7-5 7m-5 2v6m-4 0h8',
    user:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2q0-5 8-5t8 5v2',
    control:'M3 7h4m5 0h9M3 17h9m5 0h4M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
    calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18',
    clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
    pin:'M20 10q0 5-8 12-8-7-8-12a8 8 0 0 1 16 0m-5 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    tv:'M2 4h20v13H2zM8 21h8m-4-4v4',
    back:'M20 12H4l7-7m-7 7 7 7',
    go:'M4 12h16l-7-7m7 7-7 7',
    next:'M9 5l7 7-7 7',
    close:'M6 6l12 12M6 18 18 6',
    check:'M4 12l5 5L20 6',
    search:'M17 10A7 7 0 1 1 3 10a7 7 0 1 1 14 0m-2 5 6 6',
    share:'M8 11l8-5m-8 7 8 5M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0m14-7a3 3 0 1 1-6 0 3 3 0 1 1 6 0m0 14a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.4',
    chat:'M21 11a9 9 0 0 1-13 8l-6 2 2-6a9 9 0 1 1 17-4M8 9h8m-8 4h5',
    play:'M6 4v16l14-8z',
    boxes:'M3 7l9-5 9 5-9 5zM3 12l9 5 9-5M3 17l9 5 9-5',
    crown:'M3 6l5 5 4-8 4 8 5-5-2 11H5zM6 21h12',
    map:'M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15'
  };
  const icon = key=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
  const btn = (key,label,cls='',id='')=>`<button type="button" class="${cls}" data-do="${key}" data-id="${id}">${label}</button>`;
  const line = (key,label)=>`<span class="inline">${icon(key)}${label}</span>`;
  const esc = str=>String(str).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const num = n=>n.toLocaleString('pt-BR');
  const pct = n=>n.toFixed(1).replace('.',',')+'%';
  const grade = n=>n>=97?'Excelente':n>=94?'Muito bom':n>=90?'Bom':n>=85?'Regular':'Revisão recomendada';
  const pad = n=>String(n).padStart(2,'0');
  const pages = {central:'Central do mix',sorteio:'Sorteio',live:'LIVE',jogadores:'Jogadores',historico:'Histórico',draft:'BootCamp'};
  if (window.EBCSAcervo) pages.acervo='Acervo';
  const steps = ['Confirmações','Caixas','Sorteio dos times','Arenas','Mapas'];
  const actions = ['Simular confirmações','Gerar caixas','Aprovar e sortear times','Sortear arenas','Sortear mapas',archive?'Gerar imagem':'Compartilhar resultado'];
  const descriptions = [
    'Simule as respostas dos jogadores pendentes no WhatsApp.',
    'Feche a lista às 18h e distribua os confirmados por rating.',
    'Revise as caixas antes de confirmar os cinco grupos.',
    'Defina uma bancada de cinco computadores para cada time.',
    'Escolha por sorteio um mapa diferente por rodada.',
    'Times, arenas e mapas estão prontos para a apresentação.'
  ];
  let memoryOnly = false;
  function read() {
    try {
      const db = JSON.parse(storage().getItem(storageKey));
      if (db?.events?.[db.size]?.ids) return db;
    } catch { memoryOnly=true; }
    return {size:20,events:{20:M.start(20),30:M.start(30)}, me:null};
  }
  let db = read(), s = db.events[db.size];
  const admin = globalThis.EBCSAcesso?.admin() ?? false;
  let page = 'central', tab = 'lista', view = null, tv = false;
  let posterUrl, query='', filter='all', toastTimer;
  const stage = ()=>s.maps.length?5:s.arenas.length?4:s.teams.length?3:s.boxes.length?2:s.pending.length?0:1;
  const current = ()=>s.log.at(-1).snapshot;
  const teamOf = id=>s.teams.findIndex(team=>team.includes(id));
  const rankOf = id=>s.boxes.findIndex(row=>row.includes(id));
  const logo = '<img src="assets/ebcs-160.webp" alt="EBCS" width="48" height="54">';
  const avatar = id=>{
    if (directoryContext) return `<span class="avatar registered">${PlayerArt.avatar(directoryContext.players[id])}</span>`;
    const slot = (id+7)%10;
    return `<span aria-hidden="true" class="avatar" style="background-position:${(slot%5)*25}% ${slot<5?0:100}%"></span>`;
  };
  const badge = i=>`<span class="rank rank${i}">${ranks[i]}</span>`;
  function status(id) {
    const reserve = s.reserves.includes(id);
    const pending = s.pending.includes(id);
    return `<span class="state ${reserve?'reserve':pending?'pending':''}">${icon(reserve?'jogadores':pending?'clock':'check')}${reserve?'Reserva':pending?'Pendente':'Confirmado'}</span>`;
  }
  function toast(message) {
    const el = $('#notice');
    clearTimeout(toastTimer);
    el.textContent=message;
    toastTimer=setTimeout(()=>el.textContent='',2200);
  }
  function save() {
    try { storage().setItem(storageKey,JSON.stringify(db)); memoryOnly=false; }
    catch { memoryOnly=true; }
  }
  function edition() {
    return `<select id="edition" aria-label="Edição do mix">
      ${[20,30].map(n=>`<option value="${n}" ${s.size===n?'selected':''}>${M.title(n)}${admin?' · '+n+' jogadores':''}</option>`).join('')}</select>`;
  }
  function header() {
    const title = view?'Resultado do mix':pages[page];
    document.title=title+' — EBCS';
    const active=document.activeElement;
    const oldNav=active.closest('#rail') && active.getAttribute('href');
    rail.innerHTML=`<a href="index.html" class="brand">${logo}<strong>EBCS</strong></a>
      <nav aria-label="Central do mix">${Object.keys(pages).map(k=>`<a href="#${k}" ${page===k&&!view?'aria-current="page"':''}>${icon(k)}<span>${k==='central'?'Central':pages[k]}</span></a>`).join('')}</nav>
      <div class="rail-bottom">
        ${btn('tv',icon('tv')+'Modo TV')}
        <a href="index.html">${icon('back')}Voltar ao site</a>
        <img src="brasilia.svg" alt="" width="180" height="142">
      </div>`;
    if (oldNav) [...rail.querySelectorAll('a')].find(a=>a.getAttribute('href')===oldNav)?.focus({preventScroll:true});
    return `<header>
      <a class="mini" aria-label="Voltar ao site" href="index.html">${logo}</a>
      <h1>${title}</h1>
      <div class="tools">
        ${view?'<a href="#central" class="btn">Voltar à central</a>':''}
        ${!view && !admin && page==='central'?edition():''}
        ${admin?'<a class="btn" href="painel.html">Painel</a>':''}
        <a href="login.html" class="text-btn" data-sair>Sair</a>
        <button class="mini" data-do="tv" aria-label="Modo TV">${icon('tv')}</button>
      </div>
      </header>${archive && !['live','acervo'].includes(page)?`<div class="local-history">
        <span>${published?'Estatísticas da Glacon':'Histórico local'} · Presenças e sorteios simulados</span>
        ${page!=='jogadores'?'<a href="#jogadores" class="text-btn">Ver estatísticas</a>':''}
        ${!admin?'':published?(page==='jogadores'?btn('open-history','Abrir histórico local','text-btn'):''):
          embedded?'':btn('remove-history','Fechar histórico local','text-btn')}
      </div>`:''}
      ${memoryOnly?'<p role="alert">Armazenamento indisponível. As mudanças ficam só nesta aba até recarregar.</p>':''}`;
  }
  function banner() {
    const text = ['Confirmações abertas','Lista confirmada','Caixas em revisão','Times definidos','Arenas definidas','Mix pronto'][stage()];
    return `<section class="banner">
      <div class="live">${text}</div>
      <h2>${M.title(s.size)}</h2>
      <div class="details">${line('calendar',M.date(s.size))}${line('clock','19h às 00h')}${line('pin','Glacon · Brasília')}</div>
      <div class="price">${btn('price','Inscrição <b>R$ 57</b>'+icon('info'))}<span>${icon('draft')} Premiação <b>R$ ${15*s.size}</b></span></div>
    </section>`;
  }
  function director() {
    const i=stage();
    return `<section class="director panel">
      <div class="between"><h2>Conduzir simulação</h2>${btn('reset',icon('historico')+'Reiniciar','text-btn')}</div>
      <div class="row">${edition()}
      <p>${descriptions[i]}</p>${btn(i===5?'share':'advance',actions[i]+icon(i===5?'share':'go'),'btn gold')}</div>
      <div class="buttons">
      ${i===0?btn('reminder',icon('chat')+'Simular lembrete das 18h','text-btn'):''}
      ${i>=2?btn('swap',i===2?'Ajustar caixas':'Trocar jogadores','text-btn'):''}
      ${i>=3?btn('redraw','Refazer sorteio','text-btn'):''}
      </div>
    </section>`;
  }
  function participant() {
    const id = db.me, player = players[id];
    if(!player || !(s.ids.includes(id)||s.reserves.includes(id))) {
      return `<div class="panel mine unclaimed"><h2>Minha participação</h2><p>Encontre seu nick para acompanhar sua confirmação, caixa e time.</p>
        ${btn('identify',icon('user')+'Escolher meu nick','btn wide')}</div>`;
    }
    const i=rankOf(id), t=teamOf(id);
    return `<div class="panel mine">
      <div class="between"><h2>Minha participação</h2>${btn('identify','Trocar','text-btn')}</div>
      <div class="person">${avatar(id)}<div><strong>${player.name}</strong>${status(id)}</div></div>
      ${i>=0?`<p>Caixa ${badge(i)}</p>`:''}
      ${t>=0?`<p>Time ${pad(t+1)}${s.arenas.length?' · Bancada '+s.arenas[t]:''}${s.maps.length?' · '+s.maps[0]:''}</p>${btn('myteam','Ver meu time '+icon('go'),'btn wide')}`:''}
    </div>`;
  }
  function progress() {
    const i=stage();
    return `<section class="panel progress"><h2>Andamento do mix</h2><ol>
      ${steps.map((name,j)=>`<li class="${j<i?'done':j===i?'now':''}"><span>${j<i?icon('check'):j+1}</span>${name}${j===i?'<small>Agora</small>':''}</li>`).join('')}</ol>
      <a class="text-btn" href="#historico">Ver histórico ${icon('go')}</a></section>`;
  }
  const norm = str=>str.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const searchNames = players.map(p=>[p.name,...(p.aliases??[])].map(norm));
  const matches = (id,term=query)=>searchNames[id].some(n=>n.includes(norm(term.trim())));
  const nobody = '<p class="empty">Nenhum jogador encontrado.</p>';
  function listRows() {
    const ids=tab==='reservas'?s.reserves:s.ids;
    return ids.map((id,i)=>matches(id)?`<button data-do="player" data-id="${id}" class="entry ${id===db.me?'mine-row':''}">
      <span class="pos">${pad(i+1)}</span>${avatar(id)}<strong>${players[id].name}${id===db.me?'<small>Você</small>':''}</strong>
      ${status(id)}${icon('next')}</button>`:'').join('')||nobody;
  }
  const search = (placeholder='Buscar jogador')=>`<label class="search">${icon('search')}<input id="search" type="search" placeholder="${placeholder}" aria-label="${placeholder}" value="${esc(query)}" autocomplete="off"></label>`;
  function tiers() {
    return s.boxes.map((row,i)=>`<div class="tier"><h3>${badge(i)}</h3>
      ${row.map(id=>`<button class="entry" data-do="player" data-id="${id}">${avatar(id)}<strong>${players[id].name}</strong><span>${num(players[id].rating)}</span>${icon('next')}</button>`).join('')}</div>`).join('');
  }
  function roster() {
    const pending=s.pending.length, total=s.size-pending;
    return `<section class="panel list">
      <div class="between"><h2>Lista de jogadores</h2><div class="count"><b>${total}</b> / ${s.size} <span>confirmados</span></div></div>
      <div class="segments" aria-hidden="true">${s.ids.map(id=>`<i class="${s.pending.includes(id)?'off':''}"></i>`).join('')}</div>
      <div class="sub">${line('clock',s.boxes.length?'Lista encerrada':'Confirme até as 18h')}<span>Atualizado às ${s.log.at(-1).time}</span></div>
      <div class="tabs" role="group" aria-label="Listas do mix">${[['lista','Inscritos',s.size],['reservas','Reservas',s.reserves.length],...(s.boxes.length?[['caixas','Caixas',5]]:[])].map(([k,t,n])=>`<button data-do="tab" data-id="${k}" aria-pressed="${tab===k}">${t} <span>${n}</span></button>`).join('')}</div>
      ${tab==='caixas'?tiers():search()+`<div id="results">${listRows()}</div>`}
    </section>`;
  }
  function home() {
    const ready = s.teams.length>0;
    return `${banner()}${admin?director():''}
      ${ready?`<div class="published">${line('sorteio','Times sorteados')}<a class="btn gold" href="#sorteio">Ver times ${icon('go')}</a></div>`:''}
      <div class="columns ${admin?'managing':''}">${roster()}<div class="side">${participant()}${progress()}</div></div>`;
  }
  const ranking = [...players].sort((a,b)=>b.rating-a.rating);
  const directoryContext = archive && RankingBook.open(archive,published,category,ranks,()=>render());
  let selectedPlayer = null;
  function playersPage() {
    if (!archive) return directory();
    if (selectedPlayer) return PerfilUI.render(directoryContext, selectedPlayer);
    return RankingUI.render(directoryContext);
  }
  function rankRows() {
    return ranking.map((p,i)=>matches(p.id) && (filter==='all'||category(p.id)===Number(filter))?
      `<button class="entry" data-do="player" data-id="${p.id}"><span class="pos">${pad(i+1)}</span>${avatar(p.id)}<strong>${p.name}</strong><span class="role">${p.role}</span>${badge(category(p.id))}<b>${num(p.rating)}</b>${icon('next')}</button>`:'').join('')||nobody;
  }
  function directory() {
    const heading=`<div class="between"><h2>Ranking EBCS</h2>${btn('rules',icon('info')+'Como funciona','text-btn')}</div>
      <p>Perfis e ratings fictícios para a demonstração. Selecione um jogador para ver suas estatísticas.</p>
      ${btn('open-history','Abrir histórico local','text-btn')}`;
    return `<section class="panel ranking">${heading}
      <div class="row">${search()}<select id="tier" aria-label="Caixa habitual"><option value="all">Todas as caixas</option>
      ${ranks.map((name,i)=>`<option value="${i}" ${filter===String(i)?'selected':''}>${name}</option>`).join('')}
      </select></div>
      <div id="results">${rankRows()}</div></section>`;
  }
  function historyPage() {
    return `<section class="panel history">
      <h2>${M.title(s.size)} · ${M.date(s.size)}</h2>
      <p>Registro desta demonstração no navegador. Os horários são simulados. Rever uma versão não altera o sorteio atual.</p>
      <ol>${s.log.map((e,i)=>{
        const snap = e.snapshot;
        const prev = s.log[i-1]?.snapshot;
        const change = prev && snap && prev.balance!==snap.balance;
        return `<li><time>${e.time}</time><div><h3>${e.label}</h3>
          ${e.note?`<p>${e.snapshot||e.label==='Ajuste das caixas'?'Organização · ':''}${esc(e.note)}</p>`:''}
          ${snap?`<div class="sub">Versão ${pad(snap.version)} · Equilíbrio ${change?pct(prev.balance)+' → ':''}${pct(snap.balance)}</div>
          <div class="buttons">${btn('replay',icon('play')+'Rever versão','text-btn',i)}
          ${e.draw || e.seed!==undefined ? btn('verify',icon('check')+'Conferir sorteio','text-btn',i):''}</div>`:''}
        </div></li>`;
      }).reverse().join('')}</ol>
      ${btn('rules','Entender as regras do sorteio','btn')}
    </section>`;
  }
  function draft() {
    return `<section class="panel draft"><img src="assets/taca-poster.webp" alt="Equipe da EBCS erguendo a taça"><div>
      <h2>BootCamp Natalino</h2>
      <a class="btn gold" href="draft.html">Acompanhar campeonato</a>
      <p>No fim do mês, os capitães montam os times da EBCS.</p>
      <ol><li>Os organizadores confirmam os jogadores aptos.</li>
      <li>Uma caixa é sorteada. Os jogadores dela serão os capitães.</li>
      <li>Cada capitão faz os convites pelo WhatsApp e escolhe uma pessoa de cada uma das outras quatro caixas.</li></ol>
      <p>Os critérios de aptidão serão informados pela organização.</p></div></section>`;
  }

  function rounds(snap,animate) {
    if (!snap.maps.length) return '<p class="empty">Os mapas serão sorteados depois das arenas.</p>';
    const games=mixMaps.rounds(snap.teams.length);
    return `<h2 class="section-title">Mapas e confrontos</h2>
      <div class="rounds">${snap.maps.map((name,i)=>`<article class="panel ${animate?'unveil':''}" style="--t:${i*220}ms">
      ${mixMaps.art(name)}
      <div><span>Rodada ${pad(i+1)}</span><h3>${name}</h3>
      ${games[i].map(([a,b])=>`<p>Time ${pad(a+1)} <b>×</b> Time ${pad(b+1)}</p>`).join('')}</div></article>`).join('')}</div>
      <p class="hint">Todos jogam o mesmo mapa por rodada. Nas semifinais MD3 e na final MD1, os capitães vetam os mapas.</p>
      <div class="buttons">
        <a href="placar.html" class="text-btn">Ver transmissões CS2</a>
        ${admin && !view ? `<a class="btn" href="controle.html?size=${snap.teams.length}&amp;maps=${encodeURIComponent(snap.maps.join(','))}&amp;edition=${Number(s.session)||0}">Vincular confrontos no Live Control</a>` : ''}
      </div>`;
  }
  function teams(snap,animate) {
    return `<div class="teams size-${snap.teams.length}">
      ${snap.teams.map((team,i)=>`<article class="panel team ${team.includes(db.me)?'selected':''}">
        <div class="between"><h3>Time ${pad(i+1)}</h3><span class="${animate==='arenas'?'unveil':''}" style="--t:${i*180}ms">${snap.arenas[i]?'Bancada '+snap.arenas[i]:'A definir'}</span></div>
        ${team.map((id,r)=>`<div class="player-line ${animate==='teams'?'unveil':''}" style="--t:${r*520+i*70}ms">
          ${avatar(id)}<strong>${players[id].name} ${r===0?`<span role="img" title="Capitão" aria-label="Capitão">${icon('crown')}</span>`:''}</strong>
          ${badge(r)}</div>`).join('')}
        <div class="between total ${animate==='teams'?'unveil':''}" style="--t:2700ms">Impacto <b>${num(snap.totals[i])}</b></div>
      </article>`).join('')}</div>`;
  }
  function rooms(snap,animate) {
    if (!snap.arenas.length) return '<p class="hint">Aguardando o sorteio das bancadas.</p>';
    return `<h2 class="section-title">Arenas da Glacon</h2>
      <div class="rooms">${[1,2,3].map(n=>`<article class="panel room">
      <h3>Arena ${pad(n)}</h3>${['A','B'].map(letter=>{
        const i=snap.arenas.indexOf(n+letter);
        return `<div class="${i<0?'unused':animate?'unveil':''}" style="--t:${Math.max(0,i)*150}ms"><span>${letter}</span>
        <div class="pcs" aria-hidden="true">${icon('tv').repeat(5)}</div>${i<0?'Livre':'Time '+pad(i+1)}</div>`;
      }).join('')}</article>`).join('')}</div>
      <p class="hint">Identificação ilustrativa. Cada arena tem duas bancadas de cinco PCs.</p>`;
  }
  function drawPage(animate='') {
    const snap = view||current();
    if (!snap) return `<section class="panel"><h2>${s.boxes.length?'Caixas em revisão':'Aguardando o sorteio'}</h2>
      <p>${s.boxes.length?'Cada time terá um jogador de cada caixa. O sorteio começa após aprovação da organização.':
        'A organização vai fechar a lista e revisar as cinco caixas antes de sortear os times.'}</p>
      ${s.boxes.length?`<div class="tierlist">${tiers()}</div>`:'<a class="btn" href="#central">Ver lista</a>'}</section>`;
    const repeated = snap.teams.filter(t=>t.filter(id=>players[id].role==='AWPer').length>1).length;
    return `<div class="score">
       <div><h2>${M.title(snap.teams.length*5)} · Versão ${pad(snap.version)}</h2>
       <p>${snap.date} · Glacon</p></div>
       ${btn('rules',`<b>${pct(snap.balance)}</b> Equilíbrio ${icon('info')}`,'measure')}
       <div class="buttons">${btn('reveal',icon('play')+'Rever','btn')}${!view&&admin&&stage()===5?'':btn('share',icon('share')+(archive?'Gerar imagem':'Compartilhar'),'btn')}</div></div>
       ${repeated?`<p class="warning">Há mais de um AWPer em ${repeated} equipe(s). Confira a distribuição das funções.</p>`:''}
       ${teams(snap,animate)}
       <div class="legend">${line('crown','Capitão')}<span>Um jogador por caixa</span>${btn('stats','Comparar times '+icon('go'),'text-btn')}</div>
       ${rooms(snap,animate==='arenas')}${rounds(snap,animate==='maps')}`;
  }
  const simulations = new Map();
  const livePage = () => `${tv || !admin ? '' : `<div class="buttons live-access">
    <a href="placar.html" class="btn">Placares, frags ao vivo e replays ${icon('go')}</a>
    <a href="controle.html" class="text-btn">Live Control</a>
  </div>`}<div id="live-panel"></div>`;
  let liveSize = db.size;
  let activeLive;
  function switchLiveSize(size) {
    liveSize = size;
    syncLive();
    $(`[data-live-size="${size}"]`).focus({preventScroll:true});
  }
  function syncLive() {
    const root = $('#live-panel');
    if (!root) {
      activeLive?.unmount();
      activeLive = null;
      return;
    }
    const {session,teams,maps} = db.events[liveSize];
    const key = JSON.stringify([session,teams,maps]);
    if (simulations.get(liveSize)?.key !== key) {
      // O sextangular abre com uma rodada completa para mostrar a linha de corte.
      const sim = LiveEngine.create(liveSize/5,maps,liveSize===30 ? 2 : 1);
      simulations.set(liveSize,{key,sim});
    }
    const {sim} = simulations.get(liveSize);
    // TV e troca de perfil mantêm o placar selecionado e o relógio em andamento.
    if (activeLive?.sim === sim) return root.replaceWith(activeLive.root);
    activeLive?.unmount();
    activeLive = {root,sim,unmount:LiveUI.mount(root,sim,switchLiveSize)};
  }
  function tvPage(animate) {
    if(page==='live') return `<div class="between live-tv-heading">
      <div class="row">${logo}<h1>LIVE</h1><span class="demo">Demonstração</span></div>
      ${btn('tv',icon('close')+'Sair da TV','btn')}</div>${livePage()}`;
    const snap = view||current();
    return `<div class="broadcast">
      <div class="between"><div class="row">${logo}<h1>${snap?M.title(snap.teams.length*5):M.title(s.size)}</h1>
      <span class="demo">Demonstração</span></div>${btn('tv',icon('close')+'Sair da TV','btn')}</div>
      ${snap?`${teams(snap,animate)}
        <div class="broadcast-info"><b>${pct(snap.balance)} de equilíbrio</b>
        ${snap.maps.map((n,i)=>`<span class="${animate==='maps'?'unveil':''}" style="--t:${i*250}ms">${mixMaps.art(n)}${pad(i+1)} · ${n}</span>`).join('')}</div>`:
        `<h2>${stage()===2?'Distribuição das caixas':`${s.size-s.pending.length} de ${s.size} confirmados`}</h2>
          <div class="tv-list">${(s.boxes.length?s.boxes:MixEngine.boxes(s.ids)).map((row,i)=>`<div>
          ${s.boxes.length?badge(i):''}${row.map(id=>`<div class="player-line">${avatar(id)}${players[id].name}
          ${s.boxes.length?num(players[id].rating):status(id)}</div>`).join('')}</div>`).join('')}</div>`}
      <div class="buttons">${snap?btn('reveal','Rever sorteio','btn'):''}${admin&&!view&&stage()<5?btn('advance',actions[stage()]+icon('go'),'btn gold'):''}</div></div>`;
  }
  function render(animate='') {
    $('#notice').textContent='';
    const key=document.activeElement.dataset.do;
    const id=document.activeElement.dataset.id;
    rail.hidden=tv;
    document.body.classList.toggle('tv',tv);
    const regular={central:home,sorteio:()=>drawPage(animate),live:livePage,historico:historyPage,jogadores:playersPage,draft,acervo:()=>'<div id="archivePage"></div>'};
    main.innerHTML = tv?tvPage(animate):header()+(admin&&page==='sorteio'&&!view?director():'')+
      (view?drawPage(animate):regular[page]());
    syncLive();
    if (!tv && !view && page==='acervo') EBCSAcervo.mount($('#archivePage'),{context:directoryContext,route:true});
    if (archive && !tv && !view && page==='jogadores') {
      if (selectedPlayer) PerfilUI.mount(directoryContext, selectedPlayer);
      else RankingUI.mount(directoryContext);
    }
    if (key) [...main.querySelectorAll('[data-do]')].find(b=>b.dataset.do===key&&b.dataset.id===id)?.focus({preventScroll:true});
  }
  function navigate(target,animate='') {
    view=null;
    page=target;
    query='';
    tab='lista';
    filter='all';
    history.replaceState(null,'','#'+page);
    render(animate);
    showResult(animate);
  }
  function showResult(animate) {
    const target = { teams:'.score', arenas:'.rooms', maps:'.rounds' }[animate];
    if(!tv && target && $(target)) {
      const block=$(target);
      if (block.getBoundingClientRect().top+scrollY > innerHeight*.42) {
        block.scrollIntoView({block:'start'});
        return;
      }
    }
    window.scrollTo(0,0);
  }
  function modal(title,body) {
    dialog.innerHTML=`<div class="between"><h2 id="modal-title">${title}</h2>
      <button data-do="close" aria-label="Fechar">${icon('close')}</button></div>${body}`;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
    ($('input,select',dialog)||$('button',dialog))?.focus({preventScroll:true});
  }
  const details = rows=>`<dl>${rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  const playerChoices = ids=>ids.map(id=>`<option value="${id}">${players[id].name}</option>`).join('');
  function identify() {
    modal('Escolher meu nick',`<p>${published?'Escolha seu nick para acompanhar a simulação nesta aba.':'Escolha um perfil de demonstração. A seleção vale apenas neste navegador.'}</p>
      <label class="search">${icon('search')}<input aria-label="Buscar meu nick" placeholder="Buscar meu nick" type="search" id="find-me"></label>
      <div class="options">${s.ids.concat(s.reserves).map(id=>`<button class="entry" data-do="pick" data-id="${id}">
        ${avatar(id)}<strong>${players[id].name}</strong>${status(id)}</button>`).join('')}<div hidden>${nobody}</div></div>`);
  }
  function profile(id) {
    const p=players[id], pos=s.ids.indexOf(id), i=rankOf(id), t=teamOf(id);
    const inMix=pos>=0||s.reserves.includes(id);
    modal('Perfil do jogador',`<div class="person">${avatar(id)}<div><strong>${p.name}</strong>${inMix?status(id):'Fora desta lista'}</div></div>
      ${p.rating===null?'<p>Sem rating disponível para estimar a pontuação.</p>':details([
        [archive?'Balanceamento estimado':'Ranking EBCS',`${ranking.indexOf(p)+1}º · ${num(p.rating)} pts`],
        [archive?'Caixa estimada':'Caixa habitual',badge(category(id))],
        ...(i>=0?[['Caixa deste mix',badge(i)]]:[]),
        ...(t>=0?[['Time e bancada',`Time ${pad(t+1)} · ${s.arenas[t]||'A definir'}`]]:[]),
        ['Impacto estimado',num(impact(id))],
        ...(archive?[]:[['Principal / alternativa',p.role+' / '+p.secondary],['Forma recente',p.form+' / 100']])])}
      ${archive?'<a class="text-btn" href="#perfil/'+(directoryContext.players[id].steamId||id)+'">Ver perfil completo</a>'+PlayerStats.profile(p):'<p>Perfil e estatísticas fictícios.</p>'}
      ${inMix?btn('pick',id===db.me?'Remover identificação':'Esse sou eu','btn wide',id):''}
      ${admin&&pos>=0&&!s.boxes.length?`<div class="buttons">
        ${btn('confirm',s.pending.includes(id)?'Confirmar presença':'Marcar pendente','btn gold',id)}
        ${s.reserves.length?btn('replace','Chamar reserva','btn',id):''}</div>`:''}`);
  }
  function rules() {
    if(archive) return modal('Balanceamento e sorteio',PlayerStats.rules());
    modal('Como funciona o sorteio',`<p>O rating EBCS é uma escala experimental. A caixa do mix depende dos inscritos e pode ser diferente da habitual.</p>
      ${details(['2.500 ou mais','2.000 a 2.499','1.500 a 1.999','1.000 a 1.499','500 a 999'].map((v,i)=>[badge(i),v]))}
      <h3>Distribuição</h3><p>Os jogadores são classificados por rating em cinco grupos iguais. A organização pode ajustar as caixas. Cada time recebe uma pessoa de cada caixa. O jogador da alta é o capitão.</p>
      <h3>Critérios experimentais</h3><p>O impacto é 1.000 × (rating ÷ 1.000)¹·⁵. O algoritmo evita repetir AWPers e sorteia entre as melhores combinações encontradas.</p>
      ${details([['Impacto total','55%'],['Funções','20%'],['Dupla mais forte','15%'],['Forma recente','10%']])}
      <p>O equilíbrio mostrado é o menor impacto total dividido pelo maior, em porcentagem. Ele não prevê o vencedor.</p>`);
  }
  function compare() {
    const snap = view||current();
    modal('Equilíbrio das equipes',`<p>Versão ${pad(snap.version)} · ${pct(snap.balance)} de equilíbrio · ${grade(snap.balance)}</p>
      ${snap.teams.map((team,i)=>`<div class="compare">
        <div class="between"><strong>Time ${pad(i+1)}</strong>${num(snap.totals[i])} de impacto</div>
        <meter value="${snap.totals[i]}" min="0" max="${Math.max(...snap.totals)}"></meter>
        <p>${team.map(id=>players[id].name+' · '+(archive?num(players[id].rating)+' pts':players[id].role)).join(' / ')}</p></div>`).join('')}
       ${btn('rules','Como é calculado?','text-btn')}`);
  }
  function verify(i) {
    const {snapshot:snap,draw,seed,label,key,poolVersion=1}=s.log[i];
    let ok;
    if (draw) ok = JSON.stringify(MixEngine.draw(draw.boxes,draw.seed))===JSON.stringify(snap.teams);
    else {
      ok = JSON.stringify(M.extras(key,snap.teams.length,seed,poolVersion))===JSON.stringify(snap[key]);
    }
    modal('Conferência local',`<p>${label} · Versão ${pad(snap.version)}</p>
      <h3>${ok?'O resultado confere':'Resultado divergente'}</h3>
      <p>Semente ${draw?.seed??seed} · ${draw?.rule||'Embaralhamento 1'}</p>
      <p>Repetimos o cálculo com os dados e a semente salvos neste navegador. O registro local pode ser alterado e não vale como auditoria independente.</p>
      ${draw?details(draw.boxes.map((row,i)=>[badge(i),row.map(id=>players[id].name).join(', ')])):''}
      ${btn('rules','Consultar critérios','btn')}`);
  }
  async function share() {
    const snap = view||current();
    const url=archive?'':location.href.split('#')[0]+M.encode(snap);
    modal(archive?'Imagem da simulação':'Compartilhar resultado',`<p>Versão ${pad(snap.version)} · Demonstração</p>
      <div id="poster">Preparando imagem…</div>
      <div class="buttons" id="export"></div>
      ${published?'<p>A escalação é uma simulação com nicks da Glacon.</p>':
        archive?'<p>A imagem inclui os nicks do histórico local. Guarde-a para a apresentação privada.</p>':
        location.protocol==='file:'?'<p>O link está disponível na versão do GitHub Pages.</p>':`<label>Link desta versão<input id="link" readonly value="${esc(url)}"></label>
        ${btn('copy','Copiar link','btn wide')}<p>O link abre uma cópia estática dos times, arenas e mapas.</p>`}`);
    const el=$('#poster'), buttons=$('#export');
    try {
      const blob=await mixPoster(snap);
      if (!el.isConnected||!dialog.open) return;
      posterUrl=URL.createObjectURL(blob);
      const filename=`EBCS-mix-v${pad(snap.version)}.png`;
      el.innerHTML=`<img src="${posterUrl}" alt="Prévia dos times para compartilhamento">`;
      buttons.innerHTML=`<a class="btn gold" href="${posterUrl}" download="${filename}">Baixar PNG</a>`;
      const data={files:[new File([blob],filename,{type:'image/png'})]};
      if(!archive&&navigator.canShare?.(data)) {
        const native=document.createElement('button');
        native.className='btn';
        native.textContent='Enviar imagem';
        native.onclick=()=>navigator.share(data).catch(e=>{
          if(e.name!=='AbortError')native.textContent='Use o download';
        });
        buttons.append(native);
      }
    } catch { el.textContent='Não foi possível gerar a imagem. Tente novamente.'; }
  }
  const reasonField = '<label>Motivo da alteração<input name="reason" required pattern=".*\\S.*" maxlength="100" placeholder="Descreva o motivo sem dados pessoais"></label>';
  function previewSwap() {
    if(!s.teams.length)return;
    const a=Number($('#from').value), b=Number($('#to').value);
    const trial=s.teams.map(team=>team.map(id=>id===a?b:id===b?a:id));
    const {balance}=MixEngine.stats(trial);
    $('#forecast').textContent=`Equilíbrio previsto · ${pct(current().balance)} → ${pct(balance)} · ${grade(balance)}`;
  }
  function swapChoices() {
    const first=Number($('#from').value);
    const choices=s.teams.length?s.boxes[rankOf(first)].filter(id=>id!==first):
      s.boxes.filter(row=>!row.includes(first)).flat();
    $('#to').innerHTML=choices.map(id=>`<option value="${id}">${players[id].name} · ${s.teams.length?'Time '+pad(teamOf(id)+1):ranks[rankOf(id)]}</option>`).join('');
    previewSwap();
  }
  function swapDialog() {
    const teams=s.teams.length;
    modal(teams?'Trocar jogadores':'Ajustar caixas',`<p>${teams?'A troca preserva um jogador por caixa em cada equipe.':'Troque duas pessoas de caixas diferentes antes de aprovar o sorteio.'}</p>
      <form id="swap"><label>Jogador<select id="from" name="first">${s.boxes.flat().map(id=>`<option value="${id}">${players[id].name} · ${teams?'Time '+pad(teamOf(id)+1)+' · ':''}${ranks[rankOf(id)]}</option>`).join('')}</select></label>
      <label>Trocar com<select id="to" name="second"></select></label>
      ${teams?'<output id="forecast"></output>':''}${reasonField}
      <button class="btn gold">Confirmar troca</button></form>`);
    swapChoices();
  }
  function redrawDialog() {
    const options = [['teams','Times'],['arenas','Arenas'],['maps','Mapas']];
    modal('Refazer sorteio',`<p>O registro anterior continuará no histórico. As outras etapas já concluídas serão mantidas.</p>
      <form id="redraw"><label>Etapa<select name="step">${options.filter(([key])=>s[key].length).map(([key,name])=>`<option value="${key}">${name}</option>`).join('')}</select></label>
      ${reasonField}<button class="btn gold">Sortear novamente</button></form>`);
  }
  function advance() {
    const i=stage();
    if(i===5) return;
    if(i===0) {
      for(const id of [...s.pending]) M.inbox(s,id,true);
    } else if(i===1) M.manageBoxes(s);
    else if(i===2) M.sortTeams(s);
    else M.sortExtras(s,i===3?'arenas':'maps');
    save();
    navigate(i<2?'central':'sorteio',['','','teams','arenas','maps'][i]);
    if(i===1){ tab='caixas'; render(); if(!tv) $('.list').scrollIntoView({block:'start'}); }
    if(i===0)toast('Todos confirmaram presença na simulação.');
  }
  function toggleTV() {
    tv=!tv;
    if(tv)document.documentElement.requestFullscreen?.().catch(()=>{});
    else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    render(tv?'teams':'');
    window.scrollTo(0,0);
    main.focus({preventScroll:true});
  }
  function route() {
    if(dialog.open) dialog.close();
    if(tv)toggleTV();
    const hash=location.hash.slice(1);
    if(hash==='conteudo')return;
    // O próprio Acervo troca de tela entre as suas caixas.
    if(page==='acervo' && !view && hash.startsWith('acervo') && $('#archivePage .acervo'))return;
    const profileRoute=archive && /^perfil\/(\d+)(?:\?destaque=month)?$/.exec(hash);
    selectedPlayer=profileRoute ? directoryContext.players.find(p=>String(p.id)===profileRoute[1] || p.steamId===profileRoute[1]) : null;
    page=profileRoute?'jogadores':Object.hasOwn(pages,hash.split('/')[0])?hash.split('/')[0]:'central';
    tab='lista';
    filter='all';
    query='';
    view=archive?null:M.decode(location.hash);
    if(archive&&hash==='revisao'){
      const ref=history.state;
      const event=db.events[ref?.size];
      if(ref?.archive===archive.fingerprint && event?.session===ref?.session){
        view=event?.log[ref.index]?.snapshot??null;
      }
      if(!view)page='historico';
    }
    render();
    if(hash.startsWith('mix1=')&&!view)toast(published?'Este link pertence a outra versão da demonstração.':
      archive?'Link externo indisponível no histórico local.':'Link do mix inválido. Confira o endereço completo.');
    if (profileRoute && !selectedPlayer) toast('Perfil indisponível nesta base.');
    const saved=history.state?.directory;
    if (hash==='jogadores' && saved) {
      window.scrollTo(0,saved.y);
      main.querySelectorAll('[data-profile]')[saved.index]?.focus({preventScroll:true});
    } else {
      window.scrollTo(0,0);
      if (selectedPlayer) main.focus({preventScroll:true});
    }
  }
  function edit(action,id) {
    if (!admin||view) return;
    if(action==='advance') return advance();
    if(action==='swap') return swapDialog();
    if(action==='redraw') return redrawDialog();
    if(action==='reset')return modal('Reiniciar demonstração?',`<p>Isso apaga somente o histórico local do ${M.title(s.size).toLowerCase()} e restaura os participantes desta edição.</p>
      <div class="buttons">${btn('close','Cancelar','btn')}${btn('restart','Reiniciar edição','btn gold')}</div>`);
    if(action==='replace')return modal('Chamar reserva?',`<p>${players[s.reserves[0]].name} entrará na vaga de ${players[id].name} e ficará com a confirmação pendente.</p>
      ${btn('call','Confirmar substituição','btn gold',id)}`);
    if(action==='reminder')return modal('Lembrete pelo WhatsApp',`<p>Prévia para ${s.pending.map(i=>players[i].name).join(', ')}</p>
      <blockquote>Seu nome está na lista do mix da Glacon, das 19h às 00h. Confirme até as 18h. A inscrição de R$ 57 é paga presencialmente.</blockquote>
      <p>Nenhuma mensagem será enviada. A simulação registra o lembrete no histórico.</p>${btn('simulate','Simular envio do lembrete','btn gold')}`);
    if(action==='simulate')M.record(s,'Lembrete simulado',s.pending.map(i=>players[i].name).join(', '));
    if(action==='restart') {
      simulations.delete(s.size);
      s=db.events[s.size]=M.start(s.size);
      tab='lista';
      query='';
    }
    if(action==='confirm') M.inbox(s,id,s.pending.includes(id));
    if(action==='call')M.replace(s,id);
    dialog.close();
    save();
    if(action==='restart')navigate('central');
    else render();
    toast(action==='simulate'?'Lembrete registrado. Nenhuma mensagem enviada.':'Demonstração atualizada.');
  }
  document.addEventListener('click',event=>{
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      const link=event.target.closest('[data-profile]');
      if (link && location.hash==='#jogadores') {
        const index=[...main.querySelectorAll('[data-profile]')].indexOf(link);
        history.replaceState({directory:{index,y:window.scrollY}},'');
        history.pushState({fromDirectory:true},'',link.href);
        event.preventDefault();
        route();
        return;
      }
      if (event.target.closest('[data-back]') && history.state?.fromDirectory) {
        event.preventDefault();
        history.back();
        return;
      }
    }
    const button=event.target.closest('[data-do]');
    if(!button)return;
    const {do:action,id:key}=button.dataset;
    const id=Number(key);
    switch(action) {
      case 'open-history':
        modal('Abrir histórico local',`<p>Escolha o arquivo estatisticas.json exportado pela EBCS. Os dados ficam nesta aba e não são enviados ao site.</p>
          <label>Arquivo de estatísticas<input id="history-file" type="file" accept=".json,application/json"></label>
          <p role="alert" id="history-error"></p>`);break;
      case 'remove-history':
        modal('Fechar histórico local?',`<p>O histórico importado e as simulações desta aba serão removidos. O arquivo original continua no seu dispositivo.</p>
          <div class="buttons">${btn('close','Cancelar','btn')}${btn('forget','Fechar histórico','btn gold')}</div>`);break;
      case 'forget':mixLocal.remove();break;
      case 'tab':tab=key;query='';render();break;
      case 'close':dialog.close();break;
      case 'rules':rules();break;
      case 'player':profile(id);break;
      case 'identify':identify();break;
      case 'myteam':
        navigate('sorteio');
        $('.team.selected')?.scrollIntoView({block:'center'});
        break;
      case 'price':
        modal('Inscrição e premiação',`${details([['Glacon','R$ 40'],['Fundo de premiação','R$ 15'],['Organização','R$ 2'],['Por jogador','R$ 57']])}
        <p>O time campeão recebe R$ ${15*s.size}. O pagamento é presencial na Glacon. A confirmação na lista indica presença.</p>`);break;
      case 'pick':
        db.me=button.closest('.options')||db.me!==id?id:null;
        save();dialog.close();render();
        toast(db.me===null?'Identificação removida.':`Perfil selecionado · ${players[id].name}`);break;
      case 'tv':toggleTV();break;
      case 'verify':verify(id);break;
      case 'replay':
        view=s.log[id].snapshot;
        if(archive){
          const ref={archive:archive.fingerprint,size:s.size,session:s.session,index:id};
          history.pushState(ref,'','#revisao');
        }else history.pushState(null,'',M.encode(view));
        render('teams');window.scrollTo(0,0);break;
      case 'reveal':render('teams');showResult('teams');break;
      case 'stats':compare();break;
      case 'share':share();break;
      case 'copy':{
        const link=$('#link');
        link.select();
        navigator.clipboard?.writeText(link.value).then(()=>button.textContent='Link copiado').catch(()=>button.textContent='Copie o texto selecionado');
        if(!navigator.clipboard)button.textContent='Copie o texto selecionado';
        break;
      }
      default:edit(action,id);
    }
  });
  document.addEventListener('input',({target})=>{
    if(target.id==='search'){
      query=target.value;
      $('#results').innerHTML=page==='central'?listRows():rankRows();
    }
    if(target.id==='find-me'){
      const list=$('.options');
      let visible=0;
      for(const el of list.querySelectorAll('button')) {
        el.hidden=!matches(el.dataset.id,target.value);
        if(!el.hidden)visible++;
      }
      list.lastElementChild.hidden=visible>0;
    }
  });
  document.addEventListener('change',({target})=>{
    if(target.id==='history-file'&&target.files[0]){
      const error=$('#history-error');
      mixLocal.load(target.files[0]).catch(e=>{
        target.value='';
        error.textContent=e instanceof DOMException?'O navegador não conseguiu abrir ou armazenar o histórico.':
          'Escolha um arquivo JSON da EBCS válido de até 4 MB.';
      });
    }
    if(target.id==='tier'){
      filter=target.value;
      $('#results').innerHTML=rankRows();
    }
    if(target.id==='edition'){
      db.size=Number(target.value);s=db.events[db.size];
      liveSize=db.size;
      save();navigate('central');$('#edition').focus({preventScroll:true});
    }
    if(target.id==='from')swapChoices();
    if(target.id==='to')previewSwap();
  });
  dialog.addEventListener('submit',event=>{
    event.preventDefault();
    if(!admin||view)return;
    const form=event.target, fields=new FormData(form);
    const reason=fields.get('reason').trim();
    if(!reason)return;
    let show='';
    if(form.id==='swap'){
      if(!M.swap(s,Number(fields.get('first')),Number(fields.get('second')),reason))return;
    } else {
      show=fields.get('step');
      if(show==='teams')M.sortTeams(s,reason);
      else M.sortExtras(s,show,reason);
    }
    dialog.close(); save();
    navigate(s.teams.length?'sorteio':'central',show);
    if(!s.teams.length){tab='caixas';render();}
    toast('Alteração registrada no histórico.');
  });
  dialog.addEventListener('close',()=>{
    if(posterUrl)URL.revokeObjectURL(posterUrl);
    posterUrl=null;
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&tv&&!dialog.open)toggleTV();
  });
  document.addEventListener('fullscreenchange',()=>{
    if(!document.fullscreenElement&&tv){tv=false;render();}
  });
  window.addEventListener('hashchange',route);
  window.addEventListener('storage',e=>{
    if(e.key!==storageKey)return;
    const previousSize=db.size;
    db=read();s=db.events[db.size];tab='lista';
    if (db.size!==previousSize) liveSize=db.size;
    if(view)return;
    if(dialog.open)dialog.close();
    render(s.teams.length?'teams':'');
  });
  route();
})();
