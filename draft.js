(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const dialog = $('detail');
  const compactTable = matchMedia('(max-width:620px), (min-width:901px) and (max-width:1080px)');
  const labels = {player:'jogador',team:'equipe',game:'jogo'};
  const metrics = {kills:'Abates',deaths:'Mortes',assists:'Assistências',damage:'Dano',hs:'Headshots'};
  const columns = [
    ['kills','K','Abates'],['deaths','D','Mortes'],['assists','A','Assistências'],
    ['damage','Dano','Dano total'],['adr','ADR','Dano médio por round'],
    ['kast','KAST%','Rounds com abate, assistência, sobrevivência ou troca'],
    ['firstKills','FK','Primeiros abates'],['openingDeaths','OpenDeaths','Primeiras mortes'],
    ['clutches','Clutch','Clutches vencidos'],
    ...[2,3,4,5].map(n => ['k'+n,n+'K','Rounds com '+n+' abates']),
    ['hs','HS','Headshots'],['hsPct','HS%','Percentual de headshots'],
    ['kd','K/D','Abates por morte'],['rating','Rating','Rating']
  ];
  const decimal = [1,2].map(n => new Intl.NumberFormat('pt-BR',{minimumFractionDigits:n,maximumFractionDigits:n}));
  const fmt = new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
  const clock = new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});
  const text = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;');
  const metric = value => Number.isFinite(value) ? fmt.format(value) : '—';
  function stat(p,key) {
    const value = p[key];
    if (!Number.isFinite(value)) return '—';
    if (key==='hsPct' || key==='kast') return decimal[0].format(value)+'%';
    if (key==='adr') return decimal[0].format(value);
    if (key==='kd' || key==='rating') return decimal[1].format(value)+(key==='rating' && p.ratingEstimated ? '*' : '');
    return metric(value);
  }
  const normalize = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
  const team = id => data.teams.find(t => t.id===id);
  function teamName(t) {
    const first = t.players[0]?.nick?.trim();
    return data.title ? t.name : first ? 'Time '+first.toUpperCase() : t.name;
  }
  const name = id => `<bdi>${text(teamName(team(id)))}</bdi>`;
  const logo = id => /^(?:times|assets\/draft)\/([1-6])\.jpg$/.exec(team(id)?.logo)?.[1] || id;
  const emblem = id => Number.isInteger(id) && id>=1 && id<=6
    ? `<img class="team-emblem" src="times/${logo(id)}.jpg" alt="" width="64" height="64">` : '';
  const identity = id => `<span class="team-identity">${emblem(id)}${name(id)}</span>`;
  const standing = id => data.standings.find(s => s.id===id);
  const place = row => data.games.some(g => g.score) ? row.rank+'º' : '—';
  const diff = n => n>0 ? '+'+n : String(n);
  const groupGames = id => data.games.filter(g => g.a===id || g.b===id).sort((a,b) => a.round-b.round);
  const playoffGames = () => (data.playoffs?.series || []).flatMap(s => s.games)
    .filter(g => g.available && g.a && g.b).sort((a,b) => a.series-b.series || a.index-b.index);
  const allGames = () => [...data.games,...playoffGames()];
  const teamGames = id => groupGames(id).concat(playoffGames().filter(g => g.a===id || g.b===id));
  const seriesTitle = id => id===3 ? 'Final' : 'Semifinal '+id;
  const stage = g => g.series ? seriesTitle(g.series)+' · Mapa '+g.index : g.round+'ª rodada';
  const roundsList = () => Array.from({length:data.teams.length-1},(_,i)=>i+1);
  const nextRound = games => Math.min(...games.filter(g => !g.score).map(g => g.round),data.teams.length-1);
  const nick = p => `<bdi>${text(p.nick)}</bdi>`;
  const pair = g => `<span class="score-pair">${g.score?.[0] ?? '—'}<span>×</span>${g.score?.[1] ?? '—'}</span>`;
  let data, view = 'live', selectedRound, current, stack = [], opener;
  const pages = location.hostname.endsWith('.github.io');
  const feed = 'https://raw.githubusercontent.com/Faegod/EBCS/refs/heads/draft-dados/draft.json';
  let timer, fetching = false, signature;
  const followKey = 'ebcs.draft.2026-12-27.player';
  let followed = null;
  try { followed = localStorage.getItem(followKey); } catch {}

  const liveStatus = {live:'Ao vivo',halftime:'Intervalo',overtime:'Prorrogação',paused:'Pausa'};
  const signalTime = new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',timeStyle:'medium'});
  let signals, expiration, liveUnavailable=false;

  function setLiveFeed(value) {
    const now = Date.now();
    const matches = Array.isArray(value?.matches) ? value.matches.filter(m =>
      m && typeof m.status==='string' && Object.hasOwn(liveStatus,m.status) && Number.isInteger(m.gameId) &&
      (!m.map || mixMaps.pool.includes(m.map)) &&
      Array.isArray(m.score) && m.score.length===2 && m.score.every(n => Number.isInteger(n) && n>=0) &&
      Number.isFinite(m.updatedAt) && Number.isFinite(m.expiresAt) && m.expiresAt>now && m.updatedAt<m.expiresAt
    ) : [];
    const next = matches.length ? {version:value.version,matches} : null;
    if (JSON.stringify(next)===JSON.stringify(signals)) return;
    signals = next;
    clearTimeout(expiration);
    if (matches.length) {
      const until = Math.min(...matches.map(m => m.expiresAt));
      expiration = setTimeout(() => setLiveFeed(signals),until-now+1);
    }
    if (!data) return;
    if (!normalize($('search').value) && ['live','games','standings','playoffs'].includes(view)) render();
    else updateSignal();
    if (current) drawDetail(true);
  }

  function updateSignal() {
    document.querySelector('[data-view="live"]').toggleAttribute('data-active',allGames().some(signalFor));
  }

  // Fora de #content para que a atualização dos placares não reinicie o vídeo.
  const broadcast = $('broadcast');
  const cover = $('streamCover');
  const streamScreen = cover.parentElement;
  const canEmbed = location.protocol==='https:' || ['localhost','127.0.0.1'].includes(location.hostname);
  function syncBroadcast() {
    broadcast.hidden = view!=='live' || !!normalize($('search').value);
    const externalOnly = broadcast.hidden || !canEmbed || streamScreen.clientWidth<400 || streamScreen.clientHeight<300;
    if ($('streamLink').hidden===externalOnly) return;
    $('streamLink').hidden = externalOnly;
    $('streamAction').textContent = externalOnly ? 'Assistir na Twitch' : 'Assistir aqui';
    if (externalOnly) {
      streamScreen.querySelector('iframe')?.remove();
      cover.hidden = false;
    }
  }
  new ResizeObserver(syncBroadcast).observe(streamScreen);
  cover.onclick = event => {
    if ($('streamLink').hidden || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const player = document.createElement('iframe');
    player.title = 'Transmissão da EBCS na Twitch';
    player.allowFullscreen = true;
    player.allow = 'autoplay';
    player.referrerPolicy = 'origin';
    player.src = 'https://player.twitch.tv/?channel=elitebrasiliense&parent='+encodeURIComponent(location.hostname)+'&autoplay=true';
    cover.hidden = true;
    streamScreen.append(player);
    player.focus();
  };

  function signalFor(g) {
    if (!signals || signals.version!==data.version || g.score) return null;
    return signals.matches.find(m => m.gameId===g.id && m.expiresAt>Date.now() && (!g.map || !m.map || g.map===m.map));
  }

  function liveMatch(g,m) {
    const map = m.map || g.map;
    const round = Number.isInteger(m.round) && m.round>0 ? 'Round '+m.round : '';
    return `<article class="live-match" data-live-game="${g.id}">
      <div class="live-match-head">${mixMaps.art(map)}
        <div><h3>${stage(g)}${map ? ' · '+text(map) : ''}</h3>
          <p>${text([g.arena,round].filter(Boolean).join(' · '))}</p></div>
        <strong>${liveStatus[m.status]}</strong>
      </div>
      <div class="score-summary">
        <button data-team="${g.a}">${identity(g.a)}</button>
        ${pair(m)}
        <button data-team="${g.b}">${identity(g.b)}</button>
      </div>
      <p>Último sinal às ${signalTime.format(m.updatedAt)} · Brasília</p>
    </article>`;
  }

  function picker(round) {
    return `<div class="round-picker" role="group" aria-label="Rodadas">
      ${roundsList().map(n => `<button data-round="${n}" aria-label="${n}ª rodada" aria-pressed="${n===round}">${n}ª</button>`).join('')}
    </div>`;
  }

  function duel(g,live) {
    const map = live?.map || g.map;
    const state = live ? liveStatus[live.status] : g.score ? 'Encerrado' : 'A disputar';
    const round = Number.isInteger(live?.round) && live.round>0 ? 'Round '+live.round : '';
    const label = live ? [stage(g),g.arena,round] : [state,map,g.arena];
    const status = live ? 'live-match' : g.score ? 'finished' : 'scheduled';
    return `<button class="duel ${status}${view==='games'?' match-line':''}" id="duel-${g.id}" data-game="${g.id}" aria-haspopup="dialog"
      ${live ? `data-live-game="${g.id}"` : ''}>
      <span class="duel-art" aria-hidden="true">${mixMaps.art(map) || emblem(g.a)+emblem(g.b)}</span>
      ${live ? `<span class="duel-top"><strong>${state}</strong><span>${text(map)}</span></span>` : ''}
      <span class="duel-body">
        ${identity(g.a)}
        ${live || g.score ? pair(live || g) : '<span class="versus">VS</span>'}
        ${identity(g.b)}
      </span>
      <span class="duel-info">
        <span>${text(label.filter(Boolean).join(' · '))}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>
      </span>
    </button>`;
  }

  function liveView() {
    const active = [];
    for (const g of allGames()) {
      const live = signalFor(g);
      if (live) active.push(duel(g,live));
    }
    if (active.length) return `<section id="liveView" aria-labelledby="liveState">
      <div class="section-head"><h2 id="liveState">${active.length===1 ? '1 partida ao vivo' : active.length+' partidas ao vivo'}</h2></div>
      <div class="match-grid">${active.join('')}</div>
    </section>`;

    const finished = data.games.length>0 && data.games.every(g => g.score);
    const champion = team(data.playoffs?.champion);
    const [state,heading,note] = champion
      ? ['finished',data.title ? 'Competição encerrada' : 'BootCamp encerrado',text(teamName(champion))+' conquistou o título.']
      : finished && !liveUnavailable
      ? ['finished','Fase de pontos encerrada',data.playoffs?.tied ? 'Aguardando o desempate da classificação.' : 'Confira as séries e os placares do mata-mata.']
      : liveUnavailable
        ? ['error','Sinal ao vivo indisponível','Tentando restabelecer a conexão com a Glacon.']
        : ['waiting','Nenhuma partida ao vivo','Os placares aparecem aqui automaticamente quando a Glacon inicia a transmissão.'];
    return `<section id="liveView" aria-labelledby="liveState">
      <div class="live-standby" data-state="${state}">
      <svg class="radio-mark" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="5" fill="currentColor"/>
        <path d="M22 22a14 14 0 0 0 0 20M42 22a14 14 0 0 1 0 20"/>
        <path d="M15 15a24 24 0 0 0 0 34M49 15a24 24 0 0 1 0 34"/>
      </svg>
      <h2 id="liveState">${heading}</h2>
      <p>${note}</p>
      <button type="button" id="viewGames">${finished?'Ver mata-mata':'Ver jogos'}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
      </button>
      </div>
    </section>`;
  }

  function follow(id) {
    followed = id;
    try {
      if (id) localStorage.setItem(followKey,id);
      else localStorage.removeItem(followKey);
    } catch { /* A seleção continua disponível nesta aba. */ }
  }

  function shortcut() {
    const p = data.players.find(player => player.id===followed);
    if (!p) return '';
    const matches = teamGames(p.team);
    const next = matches.find(signalFor) || matches.find(g => !g.score);
    const live = next && signalFor(next);
    const map = live?.map || next?.map;
    const opponent = next && name(next.a===p.team ? next.b : next.a);
    return `<button id="followed" data-player="${text(p.id)}">
      <span><strong>${nick(p)}</strong> · ${name(p.team)}</span>
      <span>${next ? (live ? 'Ao vivo contra ' : 'Próximo jogo contra ')+opponent+(map ? ' · '+text(map) : '') : teamStatus(p.team)}</span>
    </button>`;
  }

  function recentGames(id) {
    const matches = groupGames(id);
    const latest = matches.findLast(g => g.score);
    const dots = matches.map(g => {
      if (!g.score) return `<span class="form-dot" data-result="pending" data-round-number="${g.round}"
        role="img" aria-label="${g.round}ª rodada, a disputar" title="${g.round}ª rodada, a disputar"></span>`;
      const [a,b] = g.score;
      const margin = g.a===id ? a-b : b-a;
      const [result,label,symbol] = margin>0 ? ['win','vitória','✓'] : margin<0 ? ['loss','derrota','×'] : ['draw','empate','−'];
      const description = g.round+'ª rodada, '+label+(g===latest?', último jogo disputado':'');
      const opponent = g.a===id ? g.b : g.a;
      const score = g.a===id ? a+' a '+b : b+' a '+a;
      const title = 'Ver súmula da '+description+' · '+teamName(team(id))+' '+score+' contra '+teamName(team(opponent));
      return `<button type="button" class="form-game" id="form-${id}-${g.id}" data-game="${g.id}"
        aria-haspopup="dialog" aria-label="${text(title)}" title="${text(title)}">
        <span class="form-dot${g===latest?' latest':''}" data-result="${result}" data-round-number="${g.round}"
          aria-hidden="true">${symbol}</span></button>`;
    });
    return '<span class="form-strip">'+dots.join('')+'</span>';
  }

  function lineup(id) {
    const players = team(id).players;
    if (!players.length) return '';
    return '<span class="lineup">'+players.map(p =>
      `<button id="lineup-${text(p.id)}" data-player="${text(p.id)}" aria-haspopup="dialog">${nick(p)}</button>`
    ).join('')+'</span>';
  }

  function standings() {
    const rows = data.standings;
    const compact = compactTable.matches;
    const games = data.games.filter(g => g.score).length;
    const note = rows.length===4 ? 'Todos avançam. A ordem ao fim da 3ª rodada define as semifinais.' : !games ? 'Posições ainda indefinidas. Ao fim da 5ª rodada, o 5º e o 6º são eliminados.'
      : rows[3].rank===rows[4].rank ? 'Empate no corte. As equipes empatadas ainda disputam a classificação.'
      : games===data.games.length ? 'Fase encerrada. O 5º e o 6º colocados estão eliminados.'
      : 'Corte provisório. O 5º e o 6º colocados ao fim da 5ª rodada serão eliminados.';
    return `<section>
        <div class="section-head"><h2>Classificação</h2><span>${games} de ${data.games.length} jogos</span></div>
      <div id="standingsScroll" role="region" tabindex="0" aria-label="Tabela de classificação" aria-describedby="roundLegend">
      <table aria-label="Classificação das equipes" aria-describedby="roundLegend formLegend cut">
        <thead><tr><th>Pos.</th><th>Equipe</th><th>Pts</th><th>J</th>
          <th>V</th><th>E</th><th>D</th>
          <th><abbr title="Rounds pró">RP</abbr></th><th><abbr title="Rounds contra">RC</abbr></th>
          <th><abbr title="Saldo de rounds">SR</abbr></th>${compact?'':'<th class="form-column">Últimos jogos</th>'}</tr></thead>
        <tbody>${rows.map((r,i) => {
          // O painel já aberto e cópias antigas podem enviar apenas o saldo.
          const rp = r.roundsFor ?? groupGames(r.id).reduce((sum,g) => sum + (g.score?.[g.a===r.id ? 0 : 1] ?? 0),0);
          const rc = r.roundsAgainst ?? rp - r.diff;
          return `<tr class="${i>=4?'below':''} ${i===4?'cutoff':''}">
          <td>${place(r)}</td><th scope="row"><button data-team="${r.id}">${identity(r.id)}</button>
            ${lineup(r.id)}${compact ? recentGames(r.id) : ''}</th>
          <td class="points">${r.points}</td><td>${r.played}</td><td>${r.wins}</td>
          <td>${r.draws}</td><td>${r.losses}</td><td>${rp}</td><td>${rc}</td>
          <td class="${r.diff>0?'positive':r.diff<0?'negative':''}">${diff(r.diff)}</td>
          ${compact ? '' : '<td class="form-column">'+recentGames(r.id)+'</td>'}</tr>`;
        }).join('')}</tbody>
      </table>
      </div>
      <p id="roundLegend"><span>RP · Rounds pró</span><span>RC · Rounds contra</span><span>SR · Saldo de rounds</span></p>
      <div id="formLegend">
        <span>1ª → ${rows.length-1}ª rodada</span>
        <span><b data-result="win" aria-hidden="true">✓</b> Vitória</span>
        <span><b data-result="draw" aria-hidden="true">−</b> Empate</span>
        <span><b data-result="loss" aria-hidden="true">×</b> Derrota</span>
      </div>
      <p class="cut-note" id="cut"><strong>${rows.length===4?'Quadrangular':'Zona de rebaixamento'}</strong> ${note}</p>
      ${data.playoffs?.resolved ? '<p class="note">Ordem das equipes empatadas definida pela organização.</p>' : ''}
      <details class="rules">
        <summary>Como funciona a pontuação?</summary>
        <p>Todos se enfrentam uma vez. Só jogos encerrados contam. Vitória vale 3 pontos, empate vale 1 e derrota vale 0.</p>
        <p>O saldo de rounds (SR) desempata. Se o empate persistir, contam os pontos dos confrontos diretos quando todas as equipes empatadas já se enfrentaram.</p>
      </details>
    </section>`;
  }

  function fixture(g, showRound=false, hideMap=false) {
    const live = signalFor(g);
    const map = live?.map || g.map;
    const winner = !g.score || g.score[0]===g.score[1] ? null : g.score[0]>g.score[1] ? g.a : g.b;
    const details = [showRound && stage(g),(!hideMap || map!==g.map) && map,g.arena,live?liveStatus[live.status]:g.score?'Encerrado':'A disputar'];
    return `<button class="match-line" data-game="${g.id}">
      <span class="left ${g.a===winner?'winner':''}">${identity(g.a)}</span>
      ${live || g.score ? pair(live || g) : '<span class="versus">VS</span>'}
      <span class="right ${g.b===winner?'winner':''}">${identity(g.b)}</span>
      <small>${hideMap?'':mixMaps.art(map)}${text(details.filter(Boolean).join(' · '))}</small>
    </button>`;
  }

  function games(compact=false) {
    const round = selectedRound ?? data.games.find(signalFor)?.round ?? nextRound(data.games);
    const list = data.games.filter(g => g.round===round);
    if (!compact) return `<section id="gamesView" aria-labelledby="gamesHeading">
      <div class="section-head">
        <h2 id="gamesHeading">Confrontos<span class="round-word"> da rodada</span></h2>
        ${picker(round)}
      </div>
      <div class="match-grid" role="group" aria-label="${round}ª rodada">
        ${list.map(g => duel(g,signalFor(g))).join('')}
      </div>
    </section>`;
    const map = list[0]?.map && list.every(g => g.map===list[0].map) ? list[0].map : '';
    return `<section class="game-list">
      <div class="section-head"><h2>Jogos</h2><span>${round}ª rodada de ${data.teams.length-1}</span></div>
      ${picker(round)}
      ${map ? `<div class="round-banner">${mixMaps.art(map)}<strong>${text(map)}</strong></div>` : ''}
      ${list.map(g => fixture(g,false,Boolean(map))).join('')}
    </section>`;
  }

  function seriesMap(g,format) {
    const live = signalFor(g);
    const map = live?.map || g.map;
    const state = live ? liveStatus[live.status] : g.score ? 'Encerrado' : 'A disputar';
    const content = `${mixMaps.art(map)}
      <span>Mapa ${g.index}${map ? ' · '+text(map) : ''}
        ${g.arena || live ? '<small>'+text([g.arena,live && state].filter(Boolean).join(' · '))+'</small>' : ''}</span>`;
    if (!g.available || !g.a || !g.b) {
      return `<div class="series-map pending">${content}<small>${g.index>Math.ceil(format/2) ? 'Se necessário' : 'A definir'}</small></div>`;
    }
    const description = [stage(g),map,g.arena,state,live || g.score ? (live || g).score.join(' a ') : ''].filter(Boolean).join(' · ');
    return `<button class="series-map" data-game="${g.id}" aria-haspopup="dialog" aria-label="${text(description)}"
      ${live ? 'data-live-game="'+g.id+'"' : ''}>
      ${content}${live || g.score ? pair(live || g) : '<small>'+state+'</small>'}
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
    </button>`;
  }

  function seriesCard(s) {
    const seeds = s.id===1 ? [1,4] : [2,3];
    const slots = [s.a,s.b].map((id,i) => {
      const placeholder = s.id===3 ? 'Vencedor da semifinal '+(i+1) : seeds[i]+'º colocado';
      const seed = s.id!==3 && id ? '<small>'+seeds[i]+'º</small>' : '';
      return id ? `<button id="series-${s.id}-team-${id}" class="series-team${id===s.winner?' advanced':''}"
          data-team="${id}" aria-haspopup="dialog">${seed}${identity(id)}
          <strong class="series-wins">${s.a && s.b ? s.wins[i] : '—'}</strong></button>`
        : `<div class="series-team pending">${placeholder}</div>`;
    });
    return `<article class="series-card" data-series="${s.id}" aria-labelledby="seriesTitle${s.id}">
      <div class="series-heading"><h3 id="seriesTitle${s.id}">${seriesTitle(s.id)}</h3>
        <span>MD${s.format}</span></div>
      ${slots.join('')}
      ${s.games.map(g => seriesMap(g,s.format)).join('')}
    </article>`;
  }

  function playoffsView() {
    const playoffs = data.playoffs || {};
    const list = playoffs.series || [1,2,3].map(id => ({id,format:id===3?3:1,games:[]}));
    const winner = playoffs.champion;
    const state = winner ? 'Campeonato encerrado'
      : playoffs.tied ? 'Aguardando o desempate da fase de pontos.'
      : !playoffs.ready ? 'A classificação ao fim da fase de pontos define as semifinais.'
      : playoffs.resolved ? 'Desempate definido pela organização.' : 'Os placares das séries indicam vitórias em mapas.';
    return `<section id="playoffsView">
      <div class="section-head"><h2>Mata-mata</h2><span id="playoffState">${state}</span></div>
      <div class="bracket">
        ${list.map(seriesCard).join('')}
        <section class="title-slot">
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 4h16v8a8 8 0 0 1-16 0ZM8 7H3v2c0 4 2 7 6 7M24 7h5v2c0 4-2 7-6 7M16 20v7m-6 1h12"/></svg>
          <h3>${data.title?'Campeão · '+text(data.title):'Campeão do BootCamp Natalino'}</h3>
          ${winner ? `<button id="champion" data-team="${winner}" aria-haspopup="dialog">${identity(winner)}</button>`
            : '<p>Vencedor da final</p>'}
        </section>
      </div>
    </section>`;
  }

  function gameHistory() {
    const finished = allGames().filter(g => g.score);
    const series = [3,2,1].map(id => {
      const maps = finished.filter(g => g.series===id).reverse();
      return maps.length ? `<section><h3>${seriesTitle(id)}</h3>${maps.map(g => fixture(g,true)).join('')}</section>` : '';
    });
    const rounds = roundsList().reverse().map(n => {
      const games = finished.filter(g => !g.series && g.round===n);
      return games.length ? `<section><h3>${n}ª rodada</h3>${games.map(g => fixture(g)).join('')}</section>` : '';
    });
    return `<section class="game-list game-history">
      <div class="section-head"><h2>Histórico</h2><span>${finished.length===1 ? '1 jogo encerrado' : finished.length+' jogos encerrados'}</span></div>
      ${finished.length ? '<p class="note">Selecione um placar para ver a súmula.</p>'+series.join('')+rounds.join('')
        : '<p class="empty">Nenhum jogo encerrado. Os placares e as súmulas aparecerão aqui ao fim das partidas.</p>'}
    </section>`;
  }

  document.addEventListener('error',event => {
    if (event.target.matches?.('.steam-avatar img')) event.target.remove();
  },true);

  function avatar(p) {
    const initials = Array.from(p.nick.trim()).slice(0,2).join('').toUpperCase();
    const photo = /^https:\/\/avatars\.steamstatic\.com\/[a-f0-9]{40}_full\.jpg$/i.test(p.avatar)
      ? `<img src="${text(p.avatar)}" alt="" loading="lazy" width="48" height="48">` : '';
    return `<span class="steam-avatar" aria-hidden="true">${text(initials)}${photo}</span>`;
  }

  function playerButton(p) {
    return `<button data-player="${text(p.id)}" aria-haspopup="dialog">${avatar(p)}${nick(p)}<small>${name(p.team)}</small></button>`;
  }

  function statCell(p,key) {
    let style = '';
    const value = p[key];
    if (!Number.isFinite(value)) style = 'muted';
    else if (key==='kd' || key==='rating') style = value>=1 ? 'positive' : 'negative';
    else if (key==='kills' && Number.isFinite(p.deaths)) style = value>=p.deaths ? 'positive' : 'negative';
    return `<td data-stat="${key}" class="${style}">${stat(p,key)}</td>`;
  }

  let playerOrder,filterArchive;
  function players(query) {
    const order=playerOrder || (data.players.some(p=>Number.isFinite(p.rating))?'rating':'kills');
    const rows=EBCSAcervo.ranked(data.players,order,query,id=>teamName(team(id))+' '+team(id).name);
    const ranked=rows.some(({player:p})=>Number.isFinite(p[order]));
    const label=columns.find(([k])=>k===order)[2].toLowerCase();
    return `<section class="ranking" data-order="${order}">
      <div class="section-head"><h2>Jogadores</h2>${EBCSAcervo.sortOptions(order)}</div>
      <p class="note" role="status">${rows.length} de ${data.players.length} inscritos.
        ${!rows.length ? 'Nenhum jogador encontrado. Confira o nick ou a equipe.' :
          ranked ? 'Ranking por '+label+' em jogos encerrados. O traço indica dado indisponível.' :
          'Sem dados de '+label+' nos jogos encerrados.'}
        ${rows.some(({player:p}) => p.ratingEstimated) ? '* Rating estimado pela EBCS.' : ''}
        <span class="profile-hint">Abra o jogador para ver todas as estatísticas.</span></p>
      <table aria-label="${ranked?'Ranking por '+label:'Jogadores inscritos'}" ${rows.length?'':'hidden'}>
        <thead><tr><th scope="col" aria-label="Posição">#</th><th scope="col">Jogador</th>
        ${columns.map(([key,short,title]) => `<th scope="col" data-stat="${key}" title="${title}" aria-label="${title}"
          ${ranked && key===order ? 'aria-sort="descending"' : ''}>${short}</th>`).join('')}
      </tr></thead><tbody>${rows.map(({player:p,place}) =>
        `<tr><td>${place}</td><th scope="row">${playerButton(p)}</th>
          ${columns.map(([key])=>statCell(p,key)).join('')}</tr>`
      ).join('')}</tbody></table>
    </section>`;
  }

  function results(query) {
    const teams = data.teams.filter(t => normalize(teamName(t)).includes(query) || normalize(t.name).includes(query));
    const found = data.players.filter(p => normalize(p.nick).includes(query) || teams.some(t => t.id===p.team));
    return `<section class="results"><div class="section-head"><h2>Resultados da busca</h2>
      <button id="clear" class="text-btn">Limpar busca</button></div>
      ${teams.map(t => `<button data-team="${t.id}" class="result-team">${identity(t.id)}<span>Ver equipe</span></button>`).join('')}
      <div class="player-results">${found.map(playerButton).join('')}</div>
      ${!teams.length && !found.length ? '<p class="empty">Nenhuma equipe ou jogador encontrado</p>' : ''}
    </section>`;
  }

  function numbers(pairs) {
    return `<dl class="numbers">${pairs.map(([key,value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
  }

  function playerStats(p,extra=[]) {
    return numbers([...columns.map(([key,short,title]) => [
      `<abbr title="${title}">${metrics[key] || short}</abbr>`,stat(p,key)
    ]),...extra]) + (p.ratingEstimated ? '<p class="note">* Rating estimado pela EBCS com a fórmula 1 + (K − D + A ÷ 4) ÷ rounds.</p>' : '');
  }

  function teamStatus(id) {
    if (data.playoffs?.champion===id) return data.title ? 'Equipe campeã' : 'Equipe campeã do BootCamp Natalino';
    if (data.playoffs?.seeds?.length && !data.playoffs.seeds.includes(id)) return 'Eliminada na fase de pontos';
    const series = data.playoffs?.series?.find(s => s.id===3 && [s.a,s.b].includes(id));
    if (series && (!series.a || !series.b)) return 'Na final, aguardando adversário';
    return 'Nenhum jogo previsto para a equipe';
  }

  function nextGame(id) {
    const matches = teamGames(id);
    const live = matches.find(signalFor);
    if (live) return '<h3>Em andamento</h3>'+fixture(live,true);
    const upcoming = matches.find(g => !g.score);
    if (upcoming) return '<h3>Próximo jogo</h3>'+fixture(upcoming,true);
    return '<p>'+teamStatus(id)+'.</p>';
  }

  function teamDetail(t) {
    const row = standing(t.id);
    const matches = teamGames(t.id);
    return `<h2 id="detailTitle">${identity(t.id)}</h2>
      ${numbers([['Posição',place(row)],['Pontos',row.points],['Saldo',diff(row.diff)],['Vitórias',row.wins],['Empates',row.draws],['Derrotas',row.losses]])}
      ${nextGame(t.id)}
      <h3>Elenco</h3>
      ${t.players.map(p => {
        const player = data.players.find(row => row.id===p.id);
        return `<button class="roster-link" data-player="${text(p.id)}">${nick(p)}
          <span>${player?.kills==null ? 'Ver perfil' : player.kills+' abates'}</span></button>`;
      }).join('') || '<p>Elenco ainda não divulgado</p>'}
      <h3>Jogos da equipe</h3>${matches.map(g => fixture(g,true)).join('')}`;
  }

  function playerGame(p,g) {
    const side = g.a===p.team ? 0 : 1;
    const score = g.score[side], against = g.score[1-side];
    const opponent = side===0 ? g.b : g.a;
    const stats = g.stats.find(s => s.id===p.id);
    const result = score>against ? 'Vitória' : score<against ? 'Derrota' : 'Empate';
    const style = score>against ? 'positive' : score<against ? 'negative' : '';
    return `<button class="player-game" data-game="${g.id}" title="Abrir súmula">
      ${mixMaps.art(g.map)}
      <span class="player-duel">
        <small>${stage(g)} · ${text(g.map || 'Mapa não informado')}</small>
        <strong>Contra ${name(opponent)}</strong>
        <span><span class="${style}">${result}</span> · <span class="player-score">${score} × ${against}</span></span>
      </span>
      <span class="player-frags">
        <strong><span data-stat="kills">${metric(stats?.kills)}</span> ${stats?.kills===1?'abate':'abates'}</strong>
        <small><span data-stat="deaths">${metric(stats?.deaths)}</span> ${stats?.deaths===1?'morte':'mortes'}</small>
        <small><span data-stat="assists">${metric(stats?.assists)}</span> ${stats?.assists===1?'assistência':'assistências'}</small>
      </span>
    </button>`;
  }

  function playerDetail(p) {
    const row = standing(p.team);
    const games = teamGames(p.team);
    const matches = games.filter(g => g.score).reverse();
    const live = games.map(signalFor).find(m=>Array.isArray(m?.players) && m.players.some(s=>s?.id===p.id));
    const partial = live?.players.find(s=>s?.id===p.id);
    const steam = /^https:\/\/steamcommunity\.com\/profiles\/\d{17}\/?$/.test(p.steamUrl)
      ? `<a class="steam-link" href="${text(p.steamUrl)}" target="_blank" rel="noopener noreferrer">Perfil Steam</a>` : '';
    return `<div class="profile-head">
        <h2 id="detailTitle" class="player-name">${avatar(p)}${nick(p)}</h2>
        <button class="btn" id="follow">${followed===p.id ? 'Deixar de acompanhar' : 'Acompanhar'}</button>
      </div>
      <div class="profile-meta"><button class="team-link" data-team="${p.team}">${identity(p.team)}</button>
        <span>${row.played ? place(row)+' lugar · ' : ''}${row.points} pts</span>${steam}</div>
      ${partial ? `<h3>Ao vivo · ${text(live.map)} · Parcial</h3>
        ${playerStats({...partial,kd:partial.kd ?? (partial.deaths && partial.kills!=null ? partial.kills/partial.deaths : null)})}
        <h3>Jogos encerrados</h3>` : ''}
      <div class="profile-meta">${p.rank ? p.rank+'º em abates' : 'Sem posição no ranking de abates'}</div>
      ${playerStats(p,[['Jogos',p.games]])}
      <p class="note">${p.reported ? 'Jogos com dados publicados · '+p.reported+' de '+p.games+'. Cada total soma apenas os valores informados. O traço indica uma métrica indisponível.'
        : 'Ainda não há estatísticas publicadas para este jogador.'}</p>
      <section id="playerHistory">
        <h3>Abates por partida</h3>
        ${matches.length ? matches.map(g => playerGame(p,g)).join('') : '<p class="empty">A equipe ainda não encerrou nenhuma partida.</p>'}
      </section>
      ${nextGame(p.team)}`;
  }

  function boxscore(g,id) {
    const rounds = g.score[0]+g.score[1];
    return `<h3>${name(id)}</h3>
      <table class="boxscore" aria-label="Súmula de ${text(teamName(team(id)))}">
        <thead><tr><th>Jogador</th><th aria-label="Abates">K</th><th aria-label="Mortes">D</th>
          <th aria-label="Assistências">A</th><th>Dano</th><th aria-label="Headshots">HS</th>
          <th aria-label="Dano médio por round">ADR</th></tr></thead>
        <tbody>${team(id).players.map(p => {
          const s = g.stats.find(stat => stat.id===p.id);
          const adr = Number.isFinite(s?.damage) && rounds ? s.damage/rounds : s?.adr;
          return `<tr><th scope="row"><button data-player="${text(p.id)}">${nick(p)}</button></th>
            ${Object.keys(metrics).map(k => `<td data-stat="${k}">${metric(s?.[k])}</td>`).join('')}
            <td data-stat="adr">${stat({adr},'adr')}</td></tr>`;
        }).join('')}</tbody></table>`;
  }

  function rosters(g) {
    return `<div class="rosters">${[g.a,g.b].map(id => `<section aria-label="Elenco de ${text(teamName(team(id)))}">
      ${team(id).players.map(p => `<button data-player="${text(p.id)}">${nick(p)}</button>`).join('') || '<p>Elenco a definir</p>'}
    </section>`).join('')}</div>`;
  }

  function liveStats(g,m) {
    const players = Array.isArray(m.players) ? m.players.filter(p =>
      (p?.team===0 || p?.team===1) && typeof p.nick==='string' && p.nick.trim()) : [];
    if (!players.length) return '<p class="note">Aguardando as estatísticas dos jogadores.</p>'+rosters(g);

    const tables = [g.a,g.b].map((id,i) => {
      const side = m.ct===i ? 'CT' : m.ct===1-i ? 'TR' : '';
      const rows = players.filter(p => p.team===i).map(p => `
        <tr><th scope="row">${p.id ? `<button data-player="${text(p.id)}">${nick(p)}</button>` : nick(p)}${p.connected===false ? ' <small>Desconectado</small>' : ''}</th>
          <td data-stat="kills">${metric(p.kills)}</td>
          <td data-stat="deaths">${metric(p.deaths)}</td>
          <td data-stat="assists">${metric(p.assists)}</td>
          <td data-stat="adr">${metric(p.adr)}</td>
        </tr>`).join('');
      return `<table class="boxscore live-team">
        <caption>${name(id)}${side ? ` <strong data-side="${side}">${side}</strong>` : ''}</caption>
        <thead><tr><th scope="col">Jogador</th><th scope="col" aria-label="Abates">K</th>
          <th scope="col" aria-label="Mortes">D</th><th scope="col" aria-label="Assistências">A</th>
          <th scope="col" aria-label="Dano médio por round">ADR</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5" class="note">Aguardando dados da equipe.</td></tr>'}</tbody>
      </table>`;
    });
    return `<div class="live-stats">${tables.join('')}</div>
      <p class="note stat-key"><span>K · Abates</span><span>D · Mortes</span><span>A · Assistências</span>
        <span>ADR · Dano médio por round</span></p>`;
  }

  function gameDetail(g) {
    const live = signalFor(g);
    if (live) return '<h2 id="detailTitle">Placar ao vivo</h2>'+liveMatch(g,live)+liveStats(g,live);
    const fixture = [stage(g),g.map].filter(Boolean).join(' · ');
    const details = g.score ? [fixture,g.arena] : [g.arena,current.wasLive ? 'Aguardando resultado' : 'A disputar'];
    return `<div class="profile-head"><div><h2 id="detailTitle">${g.score ? 'Placar final' : text(fixture)}</h2>
        <p>${text(details.filter(Boolean).join(' · '))}</p></div>
        ${mixMaps.art(g.map)}</div>
      <div class="score-summary"><button data-team="${g.a}">${identity(g.a)}</button>
        ${g.score ? pair(g) : '<span class="versus">VS</span>'}
        <button data-team="${g.b}">${identity(g.b)}</button></div>
      ${g.score ? EBCSAcervo.replayButtons(g.id,EBCSAcervo.match(data,g)) : ''}
      ${g.score ? '<p class="note stat-key"><span><strong>K</strong> · Abates</span><span>D · Mortes</span><span>A · Assistências</span><span>HS · Headshots</span><span>ADR · Dano médio por round</span></p>'
        +boxscore(g,g.a)+boxscore(g,g.b)+'<p class="note">O traço indica um dado ainda não informado.</p>'
        : rosters(g)+'<p class="note">A súmula ainda não foi publicada.</p>'}`;
  }

  function focusKey(node) {
    if (!node) return null;
    if (node.matches('summary')) return 'summary';
    if (node.id) return '#'+CSS.escape(node.id);
    if (node.matches('.match-line')) return '.match-line[data-game="'+CSS.escape(node.dataset.game)+'"]';
    const key = Object.keys(node.dataset)[0];
    return key ? '[data-'+key+'="'+CSS.escape(node.dataset[key])+'"]' : null;
  }

  // Um servidor LAN ainda em execução pode ter a lista antiga de arquivos públicos.
  const mvp = window.MvpEngine && window.DraftMvp?.create({avatar,nick,stat,text,name,emblem});
  if (!mvp) document.querySelector('nav [data-view=mvp]')?.remove();
  function render() {
    syncBroadcast();
    if (!data) return;
    if (followed && !data.players.some(p => p.id===followed)) follow(null);
    const root = $('content');
    const focused = root.contains(document.activeElement) ? focusKey(document.activeElement) : null;
    const rulesOpen = root.querySelector('.rules')?.open;
    const roundsLeft = $('standingsScroll')?.scrollLeft;
    const query = normalize($('search').value);
    updateSignal();
    $('seriesFormat').textContent = 'Semifinais em MD'+(data.playoffs?.semis ?? 1)+' e final em MD'+(data.playoffs?.final ?? 3)+'.';
    document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed',String((!query || ['players','archive'].includes(view)) && b.dataset.view===view)));
    const search=$('search');
    search.placeholder=view==='archive' ? 'Evento, mapa, time ou nick' : 'Buscar nick ou equipe';
    search.setAttribute('aria-label',view==='archive' ? 'Buscar no acervo' : 'Buscar nick ou equipe');
    if (view==='archive') {
      if (!root.querySelector('.acervo')) filterArchive=EBCSAcervo.mount(root,{search,current:data});
      return;
    }
    filterArchive=null;
    root.innerHTML = view==='players' ? players(query) : query ? results(query)
      : view==='mvp' ? mvp.render(data.players,root.querySelector('#mvp')?.dataset.leader,data.title)
      : view==='live' ? shortcut()+liveView() : view==='standings' ? shortcut()+'<div class="overview">'+standings()+games(true)+'</div>'
      : view==='playoffs' ? playoffsView() : view==='games' ? shortcut()+games() : gameHistory();
    if (view==='players') $('playerSort').onchange=e=>{ playerOrder=e.target.value;render(); };
    if (view==='mvp' && !query) mvp.celebrate(root);
    if (roundsLeft && $('standingsScroll')) $('standingsScroll').scrollLeft = roundsLeft;
    if (rulesOpen && root.querySelector('.rules')) root.querySelector('.rules').open = true;
    if (focused) (root.querySelector(focused) || root).focus({preventScroll:true});
  }

  function drawDetail(restore=false) {
    if (!current || !data) return;
    const {kind,id} = current;
    const items = kind==='game' ? allGames() : data[kind+'s'];
    const item = items.find(o => String(o.id)===id);
    // No Pages o sinal pode terminar antes de chegar a súmula.
    const finished = kind==='game' && current.wasLive && item?.score;
    if (finished) current.wasLive = false;
    else if (kind==='game' && item && signalFor(item)) current.wasLive = true;
    const root = $('detailBody');
    const focused = root.contains(document.activeElement) ? focusKey(document.activeElement) : null;
    const previous = dialog.scrollTop;
    root.innerHTML = item ? {player:playerDetail,game:gameDetail,team:teamDetail}[kind](item)
      : '<h2 id="detailTitle">Registro indisponível</h2><p>Confira os dados mais recentes na página do campeonato.</p>';
    $('back').hidden = !stack.length;
    if (!restore) {
      $('shareDetail').textContent = 'Copiar link';
      $('detailShared').textContent = '';
      $('detailURL').hidden = true;
      if (!dialog.open) dialog.showModal();
      root.focus({preventScroll:true});
    } else if (focused) {
      (root.querySelector(focused) || root).focus({preventScroll:true});
    }
    dialog.scrollTop = restore && !finished ? previous : 0;
    if (finished && focused && document.activeElement!==root)
      document.activeElement.scrollIntoView({block:'nearest'});
  }

  function openDetail(next,fromLink=false) {
    current = next;
    const hash = next ? '#'+labels[next.kind]+'/'+encodeURIComponent(next.id) : '';
    if (!fromLink) {
      if (next) history.pushState({draft:true,stack,depth:stack.length+1},'',hash);
      else history.replaceState(null,'',location.pathname+location.search);
    }
    if (current) drawDetail();
    else {
      stack = [];
      dialog.close();
      const target = opener && $('content').querySelector(opener);
      (target || $('search')).focus({preventScroll:true});
      opener = null;
    }
  }

  function readLink() {
    if (/^#(?:mvp\/(?:draft|glacon)|glacon\/\d+)$/.test(location.hash)) history.replaceState(null,'','#mvp');
    const [,slug,id] = location.hash.match(/^#([a-z]+)\/([\w-]+)$/) || [];
    const kind = Object.keys(labels).find(k => labels[k]===slug);
    const previous = stack.at(-1);
    stack = history.state?.draft ? history.state.stack : [];
    if (location.hash==='#acervo' && view!=='archive') {
      view='archive';
      $('search').value='';
      render();
      $('content').scrollIntoView();
    }
    if (mvp && location.hash==='#mvp' && (!dialog.open || view!=='mvp')) {
      view = 'mvp';
      $('search').value = '';
      render();
      $('mvp')?.scrollIntoView();
    }
    if (kind) {
      const direct = !history.state?.draft;
      if (direct) history.replaceState(null,'',location.pathname+location.search);
      openDetail({kind,id},!direct);
      if (previous?.kind===kind && previous.id===id) {
        dialog.scrollTop = previous.top;
        $('detailBody').querySelector(previous.focus)?.focus({preventScroll:true});
      }
    } else if (dialog.open) openDetail(null,true);
  }

  function closeDetails() {
    if (history.state?.draft) {
      history.go(-history.state.depth);
    } else openDetail(null);
  }

  let confirmation;
  async function share() {
    const inside = dialog.open;
    const input = $(inside ? 'detailURL' : 'shareURL');
    const message = $(inside ? 'detailShared' : 'shared');
    const url = location.origin+location.pathname+location.hash;
    try {
      await navigator.clipboard.writeText(url);
      if (inside && location.href!==url) return;
      message.textContent = 'Link copiado';
      input.hidden = true;
      if (inside) {
        clearTimeout(confirmation);
        $('shareDetail').textContent = 'Copiado';
        confirmation = setTimeout(() => {
          $('shareDetail').textContent = 'Copiar link';
          if (input.hidden) message.textContent = '';
        },2200);
      }
    } catch {
      message.textContent = 'Copie o link abaixo';
      input.value = url;
      input.hidden = false;
      input.select();
      if (inside) dialog.scrollTop = 0;
    }
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const d = button.dataset;
    if ((d.replay || d.replay3d) && button.closest('#detailBody')) {
      const game=allGames().find(g=>String(g.id)===(d.replay || d.replay3d));
      if (game?.score) EBCSAcervo.watch(EBCSAcervo.match(data,game),null,null,!!d.replay3d);
      return;
    }
    if (button.id==='viewGames') {
      const target = data.games.every(g => g.score) ? 'playoffs' : 'games';
      const gamesTab = document.querySelector('nav [data-view="'+target+'"]');
      gamesTab.focus({preventScroll:true});
      gamesTab.click();
    } else if (button.id==='follow') {
      follow(followed===current.id ? null : current.id);
      button.textContent = followed ? 'Deixar de acompanhar' : 'Acompanhar';
      render();
    } else if (d.view || button.id==='clear') {
      if (d.view==='mvp') history.replaceState(null,'','#mvp');
      else if (d.view==='archive') history.replaceState(null,'','#acervo');
      else if (d.view && ['mvp','archive'].includes(view)) history.replaceState(null,'',location.pathname+location.search);
      if (d.view==='archive' && view==='archive') $('content').replaceChildren();
      if (d.view) view = d.view;
      if (d.view==='live') selectedRound = undefined;
      $('search').value = '';
      render();
      if (d.view==='mvp') $('mvp')?.scrollIntoView();
      if (!d.view) $('search').focus();
    } else if (d.round) {
      selectedRound = Number(d.round);
      render();
    } else {
      const kind = Object.keys(labels).find(k => d[k]);
      if (!kind) return;
      if (current) stack.push({...current,focus:focusKey(button),top:dialog.scrollTop});
      else opener = focusKey(button);
      openDetail({kind,id:d[kind]});
    }
  });
  $('search').oninput = ()=>filterArchive ? filterArchive() : render();
  compactTable.addEventListener('change',render);
  $('search').onkeydown = event => {
    const query = normalize($('search').value);
    if (event.key!=='Enter' || !query || !data) return;
    if (view==='archive') return $('content').querySelector('summary')?.focus();
    const player = data.players.find(p => normalize(p.nick)===query);
    const exactTeam = data.teams.find(t => normalize(teamName(t))===query || normalize(t.name)===query);
    const target = player ? '[data-player="'+CSS.escape(player.id)+'"]'
      : view==='players' ? '[data-player]' : exactTeam ? '[data-team="'+exactTeam.id+'"]' : '[data-team],[data-player]';
    $('content').querySelector(target)?.click();
  };
  $('close').onclick = closeDetails;
  $('back').onclick = () => history.back();
  dialog.oncancel = event => {
    event.preventDefault();
    closeDetails();
  };
  $('share').onclick = $('shareDetail').onclick = share;
  window.addEventListener('hashchange',readLink);

  const get = (url,headers) => fetch(url,{headers,cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)});
  function showLive(result,backup=false) {
    const previous=liveUnavailable;
    liveUnavailable=!result;
    if (result && (!data || result.version===data.version)) {
      // Uma cópia antiga do GitHub pode chegar enquanto o sinal anterior ainda vale.
      if (backup && signals?.version===result.version) {
        const matches=new Map(result.matches.map(m=>[m.gameId,m]));
        for (const m of signals.matches) {
          const other=matches.get(m.gameId);
          if (!other || other.updatedAt<m.updatedAt) matches.set(m.gameId,m);
        }
        result={...result,matches:[...matches.values()]};
      }
      setLiveFeed(result);
    }
    if (previous!==liveUnavailable && data && view==='live' && !normalize($('search').value)) render();
  }

  function eventInfo() {
    if(!data.title) return;
    const teams=data.teams.length;
    const title=$('event-title');
    const date=document.querySelector('.hero-meta time');
    const day=new Date(data.date+'T12:00:00Z');
    if(Number.isFinite(day.getTime())) {
      date.dateTime=data.date;
      date.replaceChildren(date.querySelector('svg'),day.toLocaleDateString('pt-BR',{dateStyle:'long',timeZone:'America/Sao_Paulo'}));
    }
    title.textContent=data.title;
    title.setAttribute('aria-label',data.title);
    document.querySelector('.hero').classList.add('custom-event');
    document.title=data.title+' · EBCS · Glacon Brasília';
    $('share').title='Copiar link da competição';
    $('share').setAttribute('aria-label',$('share').title);
    $('shareURL').setAttribute('aria-label','Link da competição');
    const facts=[teams+' equipes',teams*5+' jogadores',(teams-1)+' rodadas'];
    document.querySelectorAll('.hero-facts span').forEach((node,i)=>node.textContent=facts[i]);
    $('editionAbout').textContent=data.title+' · '+date.textContent+' · Glacon, Brasília';
    $('editionRules').textContent=(teams===4?'Quadrangular':'Sextangular')+' com '+teams+
      ' equipes de cinco jogadores. Todos se enfrentam uma vez em '+(teams-1)+' rodadas, num total de '+data.games.length+
      ' jogos. '+(teams===4?'Todas as equipes avançam às semifinais.':'O 5º e o 6º colocados são eliminados.');
  }

  function validDraft(d) {
    return Number.isInteger(d?.version) && ['games','teams','players','standings','ranking'].every(k=>Array.isArray(d[k]));
  }
  function validLive(d) {
    return Number.isInteger(d?.version) && Array.isArray(d.matches);
  }
  function showDraft(result,fallback=false) {
    if (!validDraft(result) || (data && result.version<data.version)) throw new Error();
    if (result!==data) {
      if (window.MvpEngine?.profile) for (const p of result.players) {
        Object.assign(p,MvpEngine.profile(p.steamUrl,p.avatar));
      }
      const next = JSON.stringify(result);
      if (next!==signature) {
        const first = !data;
        const top = window.scrollY;
        if(data?.title!==result.title || data?.date!==result.date || data?.teams.length!==result.teams.length) selectedRound=undefined;
        data = result;
        eventInfo();
        render();
        if (first) readLink();
        else if (current) drawDetail(true);
        if (!first) window.scrollTo(0,top);
        signature = next;
      }
    }
    $('connection').textContent = fallback ? 'Cópia local da competição. Aguardando conexão com o painel…' : '';
    $('retry').hidden = !fallback;
    $('updated').textContent = data.updatedAt ? 'Atualizado em '+clock.format(data.updatedAt)+' · Brasília'
      : 'Consulta em '+clock.format(Date.now())+' · Brasília';
    $('detailConnection').hidden = !$('connection').textContent;
    $('detailConnection').textContent = $('connection').textContent;
  }

  // Somente o Pages lê o Supabase. O painel e os celulares da LAN continuam locais.
  const host='ldxcywjjgknvmtqtgsam.supabase.co';
  const apikey='sb_publishable_17mD1dUi0wCaL8naZp3aqQ_TDpyq7T8';
  const cloud={};
  function remember(row) {
    const {tipo,dados,atualizado_em}=row ?? {};
    if (!(tipo==='draft' ? validDraft(dados) : tipo==='live' && validLive(dados))) return;
    const time=Date.parse(atualizado_em);
    const old=cloud[tipo];
    if (!Number.isFinite(time) || (old && (old.time>=time || old.dados.version>dados.version))) return;
    cloud[tipo]={dados,time,stamp:atualizado_em};
  }
  function showCloud() {
    const draft=cloud.draft?.dados, live=cloud.live?.dados;
    if (!draft || (data && draft.version<data.version)) return false;
    // O vencimento das parciais não invalida súmulas e classificação já publicadas.
    if (!live || draft.version!==live.version || Date.now()-cloud.live.time>60000) {
      if (!data || draft.version>data.version) showDraft(draft);
      return false;
    }
    showDraft(draft);
    showLive(live);
    return true;
  }

  // Realtime, protocolo JSON v1. O REST cobre a entrada, reconexão e redes sem WebSocket.
  let socket, heartbeat, retryAt=0, lastReply=0, joined=false;
  function disconnect() {
    clearInterval(heartbeat);
    joined=false;
    socket?.close();
    socket=null;
  }
  function connect() {
    if (socket || Date.now()<retryAt || document.hidden || !window.WebSocket) return;
    retryAt=Date.now()+15000;
    const ws=socket=new WebSocket('wss://'+host+'/realtime/v1/websocket?apikey='+apikey+'&vsn=1.0.0');
    let ref=0;
    const send=(topic,event,payload)=>ws.send(JSON.stringify({topic,event,payload,ref:String(++ref)}));
    lastReply=Date.now();
    ws.onopen=()=>{
      if (ws!==socket) return;
      send('realtime:ebcs_placar','phx_join',{config:{
        postgres_changes:[{event:'*',schema:'public',table:'ebcs_placar'}]
      }});
      heartbeat=setInterval(()=>{
        if (ws.readyState===WebSocket.OPEN) send('phoenix','heartbeat',{});
      },25000);
    };
    ws.onclose=()=>{
      if (ws!==socket) return;
      disconnect();
      poll();
    };
    ws.onmessage=event=>{
      if (ws!==socket) return;
      const msg=JSON.parse(event.data);
      lastReply=Date.now();
      if (msg.event==='phx_error' || msg.event==='phx_close' || msg.payload?.status==='error') {
        ws.close();
      } else if (msg.event==='phx_reply' && msg.ref==='1' && msg.payload.status==='ok') {
        joined=true;
        poll();
      } else if (msg.event==='postgres_changes') {
        remember(msg.payload?.data?.record);
        if (!showCloud()) poll();
      }
    };
  }
  async function refreshCloud() {
    if (socket && Date.now()-lastReply>45000) disconnect();
    const url=new URL('https://'+host+'/rest/v1/ebcs_placar');
    url.searchParams.set('select','tipo,dados,atualizado_em');
    // Evita transferir o histórico inteiro a cada consulta.
    if (cloud.draft) url.searchParams.set('or','(tipo.eq.live,atualizado_em.gt.'+cloud.draft.stamp+')');
    const response=await get(url,{apikey});
    if (!response.ok) return false;
    const rows=await response.json();
    if (!Array.isArray(rows) || !rows.length) return false;
    rows.forEach(remember);
    connect();
    return showCloud();
  }
  async function readLive() {
    const response=await get(pages ? new URL('draft-live.json?v='+Math.floor(Date.now()/10000),feed) : '/api/original/draft/live');
    if (!response.ok && (pages || response.status!==404)) throw new Error();
    const result=response.ok ? await response.json() : {version:0,matches:[]};
    if (!validLive(result)) throw new Error();
    return result;
  }

  async function poll() {
    clearTimeout(timer);
    if (fetching || document.hidden) return;
    fetching = true;
    $('retry').disabled = true;
    let liveRequest;
    try {
      if (pages && await refreshCloud().catch(()=>false)) return;
      liveRequest=readLive().catch(()=>null);
      let response, fallback = false;
      try {
        response = await get(pages ? feed+'?v='+Math.floor(Date.now()/10000) : '/api/original/draft');
        if (!response.ok) throw new Error();
      } catch (error) {
        if (data) throw error;
        response = await get('./draft.json');
        fallback = true;
      }
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!pages || !data || result.version>data.version ||
          (result.version===data.version && cloud.draft?.dados.version!==data.version)) showDraft(result,fallback);
    } catch {
      $('connection').textContent = data ? 'Sem conexão. Exibindo os últimos dados recebidos.'
        : 'Campeonato indisponível. Tentando reconectar…';
      $('retry').hidden = false;
    } finally {
      if (liveRequest) {
        const result=await liveRequest;
        if (!pages || !showCloud()) showLive(result,pages);
      }
      $('detailConnection').hidden = !$('connection').textContent;
      $('detailConnection').textContent = $('connection').textContent;
      fetching = false;
      $('retry').disabled = false;
      if (!document.hidden) timer = setTimeout(poll,pages ? (joined ? 30000 : 10000) : 5000);
    }
  }
  $('retry').onclick = poll;
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden) disconnect();
    poll();
  });
  poll();
})();
