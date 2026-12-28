(() => {
  'use strict';
  const {status, modes, date, request, text, mapId, original, origin} = EBCSLive;
  const listURL = original ? 'placar.html?modo=original' : 'placar.html';
  const matchURL = id => listURL + (original ? '&' : '?') + 'id=' + encodeURIComponent(id);
  const board = document.querySelector('#board');
  const fixtures = document.querySelector('#fixtures');
  const championship = document.querySelector('#championship');
  const connection = document.querySelector('#connection');
  const number = new Intl.NumberFormat('pt-BR', {maximumFractionDigits:2});
  const metric = value => Number.isFinite(value) ? number.format(value) : '—';
  const names = match => match.teams.map(t => t.name).join(' × ');
  const requested = () => new URLSearchParams(location.search).get('id');
  let matches = [], previous, signature;

  function logo(team) {
    const path = team.logo || '';
    return /^(https:\/\/|(?:\.\/)?assets\/)[^\s\\]+$/i.test(path)
      ? `<img class="crest" src="${text(path)}" alt="" width="56" height="56">`
      : `<span class="crest" aria-hidden="true">${text(Array.from(team.name).slice(0,2).join('').toUpperCase())}</span>`;
  }

  function teamBlock(match, i) {
    const team = match.teams[i];
    return `<div class="lineup">
      ${logo(team)}
      <h3>${text(team.name)}</h3>
      <span class="${match.ct === i ? 'ct' : 'tr'}">${match.ct === i ? 'CT' : 'TR'}</span>
    </div>`;
  }

  function roster(name, players, group) {
    const best = Math.max(0, ...players.map(p => p.kills ?? 0));
    return `<section class="roster"><h3>${text(name)}</h3>${players.length ?
      `<table aria-label="Estatísticas de ${text(name)}"><thead><tr>
        <th scope="col">Jogador</th>
        <th scope="col"><abbr title="Abates">K</abbr></th>
        <th scope="col"><abbr title="Assistências">A</abbr></th>
        <th scope="col"><abbr title="Mortes">D</abbr></th>
        <th scope="col" class="extra">K/D</th>
        <th scope="col"><abbr title="Dano médio por round">ADR</abbr></th>
        <th scope="col" class="extra">HS%</th>
      </tr></thead><tbody>${players.map((p, i) => {
        const id = 'p-' + group + '-' + i;
        const peak = best > 0 && p.kills === best;
        const identity = !original && p.playerId != null
          ? `<a class="text-btn" href="jogador.html#perfil/${encodeURIComponent(p.playerId)}">Perfil EBCS</a>` : '';
        const details = [['K/D',p.kd],['Dano',p.damage],['Dano utilitário',p.utility],['MVPs',p.mvps],
          ['Headshots',p.hs],['HS%',p.hsPct],['3K',p.k3],['4K',p.k4],['Aces',p.k5]];
        return `<tr class="${peak?'leader':''}">
          <th scope="row"><button aria-expanded="false" aria-controls="${id}" data-player="${text(p.id)}">
            <bdi>${text(p.nick)}</bdi>${p.connected === false ? ' · saiu' : ''}
          </button></th>
          <td>${metric(p.kills)}</td><td>${metric(p.assists)}</td><td>${metric(p.deaths)}</td>
          <td class="extra">${metric(p.kd)}</td><td>${metric(p.adr)}</td><td class="extra">${metric(p.hsPct)}</td>
        </tr>
        <tr id="${id}" hidden><td colspan="7">
          <div class="row-info">${text(p.side)} · ${text(p.steamId || 'Identidade temporária')} ${identity}</div>
          <dl>${details.map(([title, value]) => `<div><dt>${title}</dt><dd>${metric(value)}</dd></div>`).join('')}</dl>
        </td></tr>`;
      }).join('')}</tbody></table>` : '<p>Aguardando jogadores</p>'}</section>`;
  }

  function renderMatch(m) {
    const mapName = mixMaps.pool.find(name => mapId(name) === m.map || name === m.map);
    const updated = previous?.id === m.id;
    const roundHistory = m.rounds.map((team, i) => {
      const label = `Round ${i+1} · ${m.teams[team]?.name ?? 'Sem registro'}`;
      return `<li data-win="${team === 0 ? 'a' : team === 1 ? 'b' : ''}" title="${text(label)}" aria-label="${text(label)}">${i+1}</li>`;
    }).join('');
    const score = i => `<strong class="${updated && previous.score[i] !== m.score[i] ? 'changed' : ''}">${metric(m.score[i])}</strong>`;
    return `<div class="match-title">
        ${mapName ? mixMaps.art(mapName) : ''}
        <div><p>${text(m.championship)} · ${text(m.reference)}</p>
        <h2>${text(mapName || m.map)} · MD${metric(m.format)}</h2></div>
        <div class="mode"><span>${modes[m.mode]}</span><br><strong>${status[m.status]}</strong></div>
      </div>
      <section class="scoreboard" aria-label="${text(names(m))}">
        <p>Round ${metric(m.round)} · Série ${m.series.map(metric).join(' × ')}</p>
        <div class="versus">
          ${teamBlock(m,0)}
          <div class="digits" aria-label="Placar de rounds">${score(0)}<span>×</span>${score(1)}</div>
          ${teamBlock(m,1)}
        </div>
        ${m.maps.length ? `<p>${m.maps.map(x => `${text(x.map)} ${x.score.map(metric).join(' × ')}`).join(' · ')}</p>` : ''}
        ${roundHistory ? `<div class="track"><span>${text(m.teams[0].name)}</span>
          <ol aria-label="Histórico de rounds">${roundHistory}</ol><span>${text(m.teams[1].name)}</span></div>`
          : '<p>Nenhum round registrado</p>'}
      </section>
      <div class="stamp"><p>Atualização · ${date(m.updatedAt)}</p>
        ${m.delay ? `<p>Publicação com ${metric(m.delay)} s de atraso</p>` : ''}
        ${m.stale && !['finished','interrupted'].includes(m.status) ?
          '<p class="warning">Sem comunicação recente. O placar pode estar desatualizado.</p>' : ''}
      </div>
      <details class="day-frags"></details>
      <div class="rosters">
        ${m.teams.map((team,i) => roster(team.name, m.players.filter(p => p.team === i), i)).join('')}
        ${m.players.some(p => ![0,1].includes(p.team)) ? roster('Sem equipe', m.players.filter(p => ![0,1].includes(p.team)),2) : ''}
      </div>
      <p class="hint">Selecione um nick para ver os detalhes. O destaque indica quem tem mais abates na equipe. O traço indica uma métrica indisponível.</p>`;
  }

  function expand(button, state) {
    button.setAttribute('aria-expanded', state);
    document.getElementById(button.getAttribute('aria-controls')).hidden = !state;
  }
  board.addEventListener('click', event => {
    const button = event.target.closest('[data-player]');
    if (button) expand(button, button.getAttribute('aria-expanded') !== 'true');
  });

  function repaint() {
    const filter = championship.value;
    const visible = matches.filter(m => !filter || m.championship === filter);
    const id = requested();
    const current = id ? visible.find(m => m.id === id)
      : visible.find(m => m.id === previous?.id) ?? visible[0];
    const list = visible.map(m => `<a href="${text(matchURL(m.id))}" class="fixture" ${m.id === current?.id ? 'aria-current="page"' : ''}>
      <small>${modes[m.mode]} · ${status[m.status]}</small>
      <strong>${text(names(m))}</strong>
      <span>${text(m.map)} · ${m.score.map(metric).join(' × ')}</span>
      <small>${text(m.championship)} · ${text(m.reference)}</small></a>`).join('');
    if (fixtures.dataset.signature !== list) {
      const focused = fixtures.contains(document.activeElement) && document.activeElement.href;
      fixtures.innerHTML = list;
      fixtures.dataset.signature = list;
      if (focused) [...fixtures.children].find(a => a.href === focused)?.focus({preventScroll:true});
    }
    const next = JSON.stringify(current || id || null);
    if (signature === next) return;
    signature = next;
    const expanded = new Set(updatedPlayers());
    function updatedPlayers() {
      return previous?.id === current?.id
        ? [...board.querySelectorAll('button[aria-expanded=true]')].map(b => b.dataset.player) : [];
    }
    const focused = document.activeElement.dataset.player;
    const frags = board.querySelector('.day-frags');
    const fragsFocused = frags?.contains(document.activeElement);
    const profile = board.contains(document.activeElement) && document.activeElement.href;
    board.innerHTML = current ? renderMatch(current) :
      `<div class="quiet"><h2>${id ? 'Partida ainda indisponível' : 'Nenhuma transmissão publicada'}</h2>
      <p>As partidas aparecem automaticamente após o atraso de publicação.</p>
      ${id ? '<a class="text-btn" href="'+listURL+'">Ver todas</a>' : original
        ? (EBCSAcesso.admin() ? '<a class="text-btn" href="controle.html?modo=original">Vincular uma partida</a>' : '')
        : '<a class="text-btn" href="jogador.html#live">Abrir simulação local</a>'}</div>`;
    if (current) {
      const panel = board.querySelector('.day-frags');
      const day = current.fragsDay?.split('-').reverse().join('/');
      const context = current.mode === 'replay' ? 'Demonstração · Replay' : current.championship;
      const scope = current.mode === 'replay' ? 'Somente esta série' : 'Inclui partidas em andamento';
      LiveFrags.render(panel, current.frags, current.frags
        ? `${context} · ${day} (Brasília) · ${scope}`
        : 'A transmissão ainda não informou o ranking desta edição.');
      panel.open = !!frags?.open;
      if (fragsFocused) panel.querySelector('summary').focus({preventScroll:true});
    }
    for (const b of board.querySelectorAll('[data-player]')) {
      if (expanded.has(b.dataset.player)) expand(b,true);
      if (focused === b.dataset.player) b.focus({preventScroll:true});
    }
    if (profile) [...board.querySelectorAll('a')].find(a => a.href === profile)?.focus({preventScroll:true});
    previous = current;
  }

  championship.onchange = () => {
    history.replaceState(null,'',listURL);
    repaint();
  };
  fixtures.onclick = event => {
    const link = event.target.closest('a');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.pushState(null,'',link.href);
    repaint();
    board.tabIndex = -1;
    board.focus();
  };
  window.onpopstate = () => {championship.value = ''; repaint();};

  async function poll() {
    try {
      const data = await request();
      matches = data.matches;
      const options = [...new Set(matches.map(m => m.championship))].sort();
      if (championship.dataset.keys !== JSON.stringify(options)) {
        const selected = championship.value;
        championship.replaceChildren(new Option('Todos',''), ...options.map(s => new Option(s,s)));
        if (options.includes(selected)) championship.value = selected;
        championship.dataset.keys = JSON.stringify(options);
      }
      repaint();
      const label = previous ? `${status[previous.status]} · ${names(previous)} · ${previous.score.map(metric).join(' a ')}` : '';
      if (connection.textContent !== label) connection.textContent = label;
      connection.className = 'audible';
    } catch {
      connection.className = 'warning';
      connection.textContent = 'Sem conexão com a API. Tentando reconectar automaticamente…';
      if (signature === undefined) board.innerHTML = '<div class="quiet"><h2>Placar indisponível</h2><p>Confira sua conexão ou volte à Central do mix.</p></div>';
    } finally {
      setTimeout(poll, 1500);
    }
  }
  if (origin) poll();
  else {
    connection.textContent = '';
    board.innerHTML = '<div class="quiet"><h2>Placar indisponível</h2><p>O placar será atualizado quando o serviço Live estiver conectado.</p>' +
      (original && EBCSAcesso.admin() ? '<a class="btn" href="original.html">Configurar API</a>' : '<a class="btn" href="jogador.html#live">Abrir a simulação</a>') + '</div>';
  }
})();
