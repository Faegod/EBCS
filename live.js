(() => {
  'use strict';

  const pad = n => String(n).padStart(2, '0');
  const team = n => 'Time ' + pad(n);
  const ratio = new Intl.NumberFormat('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2});
  const column = (label, description) =>
    `<th scope="col"><abbr title="${description}">${label}</abbr></th>`;

  function stats(game) {
    return game.stats.map((players, side) => {
      const name = team(side ? game.b : game.a);
      return `<table aria-label="Estatísticas do ${name}">
        <thead><tr><th scope="col">${name}</th>${column('K','Abates')}${column('A','Assistências')}
          ${column('D','Mortes')}${column('KDR','Abates por morte')}</tr></thead>
        <tbody>${players.map(({kills, assists, deaths}, index) =>
          `<tr><th scope="row">Jogador ${pad(index + 1)}</th><td>${kills}</td><td>${assists}</td>
          <td>${deaths}</td><td><b>${deaths ? ratio.format(kills / deaths) : '—'}</b></td></tr>`
        ).join('')}</tbody></table>`;
    }).join('');
  }

  function classification(rows, done) {
    const sextangular = rows.length === 6;
    const legend = done
      ? 'Fim da fase de pontos. O 5º e o 6º colocados estão eliminados.'
      : 'Zona de rebaixamento provisória. O 5º e o 6º colocados saem ao fim da fase de pontos.';
    return `<table aria-label="Classificação por pontos" ${sextangular ? 'aria-describedby="live-cut"' : ''}>
      <thead><tr><th scope="col">Equipe</th>${column('Pts','Pontos')}${column('J','Jogos')}
        ${column('V','Vitórias')}${column('E','Empates')}${column('D','Derrotas')}${column('SR','Saldo de rounds')}</tr></thead>
      <tbody>${rows.map(({team:id,points,played,wins,draws,losses,diff},i) =>
        `<tr${sextangular && i >= 4 ? ' class="live-relegation"' : ''}>
          <th scope="row"><span>${i+1}º</span> ${team(id)}</th><td><b>${points}</b></td>
          <td>${played}</td><td>${wins}</td><td>${draws}</td><td>${losses}</td>
          <td><b class="${diff > 0 ? 'live-positive' : diff < 0 ? 'live-negative' : ''}">${diff > 0 ? '+' : ''}${diff}</b></td></tr>`
      ).join('')}</tbody></table>
      ${sextangular ? `<p id="live-cut">${legend}</p>` : ''}`;
  }

  function schedule(rounds) {
    if (!rounds.length) return '<p>Não há outras rodadas previstas.</p>';
    return rounds.map(({round,map,pairs}) => `<div class="live-fixture">
      <h3>${mixMaps.art(map)}${round}ª rodada · ${map}</h3>
      <div>${pairs.map(([a,b])=>`<div>${team(a)} <span>×</span> ${team(b)}</div>`).join('')}</div>
    </div>`).join('');
  }

  function stage({phase, round, mapNumber}) {
    if (phase === 'semis') return `Semifinais · Mapa ${mapNumber}`;
    if (phase === 'final') return 'Final · MD1';
    return `${round}ª rodada`;
  }

  function overtime(phase, game) {
    return phase !== 'points' && game.score.every(n => n >= 12);
  }

  function result(entry, semis) {
    const {round,map,games,phase} = entry;
    return `<article class="live-record">
      <h3>${mixMaps.art(map)}<span>${stage(entry)}<strong>${map}</strong></span></h3>
      ${games.map((game,i) => {
        const {a,b,score:[left,right]} = game;
        const winner = left === right ? null : left > right ? a : b;
        const series = phase === 'semis' && semis.find(s => s.a === a);
        const decisive = series && series.winner && entry.mapNumber === series.score[0]+series.score[1];
        const outcome = !winner ? 'Empate' : phase === 'final' ? team(winner)+' campeão'
          : decisive ? team(winner)+' na final · 2 a '+(entry.mapNumber-2)
          : team(winner)+(series ? ' venceu o mapa' : ' venceu');
        return `<details>
          <summary data-result="${round}-${i}" class="${phase === 'final' ? 'title-match' : ''}">
            <span class="${winner===a?'won':''}">${team(a)}</span>
            <b>${left} × ${right}</b>
            <span class="${winner===b?'won':''}">${team(b)}</span>
            <span class="outcome ${winner?'won':''}">${outcome}${overtime(phase,game)?' · Prorrogação':''}</span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
          </summary>
          ${stats(game)}</details>`;
      }).join('')}</article>`;
  }

  function bracket({semis, phase, games, champion}) {
    function slot(id, seed, score, winner) {
      const won = id && winner === id;
      return `<div class="live-slot${won ? ' live-winner' : ''}">
        ${seed ? `<span class="live-seed">${seed}º</span>` : ''}
        <span>${id ? team(id) : seed ? 'Colocado' : 'A definir'}</span>
        ${won ? '<svg role="img" aria-label="Vencedor" viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg>' : ''}
        <b>${score ?? '–'}</b></div>`;
    }
    const final = phase === 'final' ? games[0] : null;
    return `<div class="live-tree-title"><h2>Mata-mata</h2>
        ${champion ? `<div class="live-champion">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 3h12v6a6 6 0 0 1-12 0zM6 6H2q0 7 5 7m11-7h4q0 7-5 7m-5 2v6m-4 0h8"/></svg>
          Campeão <strong>${team(champion)}</strong></div>` : ''}
      </div>
      <div class="live-tree">
        ${[0,1].map(i => {
          const series = semis[i];
          return `<section class="live-semi${series?.winner ? ' live-through' : ''}">
            <h3>Semifinal ${i+1}<span>MD3 · Mapas</span></h3>
            ${slot(series?.a, i+1, series?.score[0], series?.winner)}
            ${slot(series?.b, 4-i, series?.score[1], series?.winner)}
          </section>`;
        }).join('')}
        <section class="live-final">
          <h3>Final<span>MD1 · Rounds</span></h3>
          ${[0,1].map(i => slot(semis[i]?.winner, null, final?.score[i], champion)).join('')}
        </section>
      </div>`;
  }

  function mount(root, sim, onSize) {
    let data = sim.snapshot(), selected = 0, timer = null, shownRound = 0;
    const size = data.standings.length * 5;
    const find = selector => root.querySelector(selector);
    root.classList.add('live-panel');
    root.innerHTML = `
      <section class="live-banner">
        <div class="live-map"></div>
        <span>Glacon · Brasília</span>
        <h2></h2>
        <p role="status"></p>
        <div class="switch live-size" role="group" aria-label="Formato do mix">
          ${[20,30].map(n => `<button data-live-size="${n}" aria-pressed="${size === n}">${CentralModel.title(n)}</button>`).join('')}
        </div>
      </section>
      <div class="live-controls" role="group" aria-label="Simulação local">
        <button class="btn gold" data-live="play"></button>
        <button class="btn" data-live="step">Próximo round</button>
        <button class="btn" data-live="finish">Encerrar rodada</button>
        <button class="btn" data-live="reset">Reiniciar</button>
        <button class="btn" data-live="skip">Simular fase de pontos</button>
      </div>
      <section class="live-bracket"></section>
      <div class="live-columns">
        <section class="live-current">
          <h2>Placar da rodada</h2>
          <p>Selecione uma partida para ver as estatísticas.</p>
          <div class="live-games"></div>
          <details class="day-frags"></details>
          <div class="live-stats" id="live-stats"></div>
          <p>KDR é a média de abates por morte. O traço indica que o jogador ainda não morreu.</p>
        </section>
        <div>
          <section class="live-ranking">
            <h2>Classificação</h2>
            <p>Somente partidas encerradas</p>
            <div class="live-standings"></div>
            <p>Vitória vale 3 pontos, empate vale 1 e derrota vale 0. Na simulação, o saldo de rounds (SR) desempata.</p>
          </section>
          <section><h2>Próximos confrontos</h2><div class="live-upcoming"></div></section>
        </div>
      </div>
      <section class="live-results"><h2>Histórico de partidas</h2>
        <p>Abra um placar para ver as estatísticas do mapa.</p><div></div></section>`;
    const play = find('[data-live="play"]');
    const gameList = find('.live-games');
    const games = gameList.children;
    const tree = find('.live-bracket');
    const skip = find('[data-live="skip"]');
    const finish = find('[data-live="finish"]');
    const results = find('.live-results div');

    function pause() {
      clearInterval(timer);
      timer = null;
    }

    function announceStage() {
      const {done,round,total,phase,champion,semis} = data;
      const state = done ? 'encerrada' : timer ? 'em andamento' : 'pausada';
      const label = phase === 'points' ? `Rodada ${round} de ${total}` : stage(data);
      const finalists = semis.filter(s => s.winner).map(s => team(s.winner));
      const outcome = champion ? team(champion)+' campeão' : finalists.length ? finalists.join(' e ')+' na final' : '';
      const message = [label, 'Simulação '+state, outcome].filter(Boolean).join(' · ');
      const status = find('[role="status"]');
      if (status.textContent !== message) status.textContent = message;
    }

    function controls() {
      const {done,phase} = data;
      if (done) pause();
      announceStage();
      const points = phase === 'points';
      play.textContent = timer ? 'Pausar' : 'Iniciar simulação';
      finish.textContent = points ? 'Encerrar rodada' : 'Encerrar mapa';
      if (!points && document.activeElement === skip) finish.focus({preventScroll:true});
      skip.hidden = !points;
      const reset = find('[data-live="reset"]');
      if (done && document.activeElement.matches('[data-live]')) reset.focus({preventScroll:true});
      for (const button of root.querySelectorAll('[data-live]')) {
        button.disabled = done && button !== reset;
        button.classList.toggle('gold', done ? button === reset : button === play);
      }
    }

    function select(index) {
      selected = index;
      Array.from(games).forEach((button,i) => button.setAttribute('aria-pressed',i === selected));
      find('.live-stats').innerHTML = stats(data.games[selected]);
    }

    function updateMatches() {
      const count = data.games.length;
      selected = Math.min(selected,count - 1);
      while (games.length > count) {
        if (document.activeElement === gameList.lastElementChild) games[selected].focus({preventScroll:true});
        gameList.lastElementChild.remove();
      }
      while (games.length < count) {
        gameList.insertAdjacentHTML('beforeend',`<button data-game="${games.length}" aria-controls="live-stats"></button>`);
      }
      find('.live-current p').hidden = count === 1;
      data.games.forEach((game,i) => {
        const {a,b,score,finished} = game;
        const extra = overtime(data.phase, game);
        const status = finished ? (extra ? 'Fim após prorrogação' : 'Encerrada') : extra ? 'Prorrogação' : 'Em jogo';
        games[i].innerHTML = `<span>${team(a)}</span><b class="live-score">${score.join(' × ')}</b><span>${team(b)}</span>
          <small>${status}</small>`;
      });
      select(selected);
    }

    function render() {
      const points = data.phase === 'points';
      if (shownRound !== data.round) {
        find('.live-map').innerHTML = mixMaps.art(data.map);
        find('.live-banner h2').textContent = data.map;
        find('.live-current h2').textContent = points ? 'Placar da rodada' : 'Placar do mapa';
        find('.live-ranking h2').textContent = points ? 'Classificação' : 'Classificação final da fase de pontos';
        find('.live-ranking p').hidden = !points;
        find('.live-upcoming').parentElement.hidden = !data.upcoming.length;
        if (data.upcoming.length) find('.live-upcoming').innerHTML = schedule(data.upcoming);
        if (points) find('.live-ranking').parentElement.append(tree);
        else find('.live-columns').before(tree);
        find('.live-results').hidden = !data.results.length;
        if (shownRound >= data.round) results.replaceChildren();
        for (const previous of data.results) {
          if (!find(`[data-result="${previous.round}-0"]`)) {
            results.insertAdjacentHTML('afterbegin', result(previous,data.semis));
          }
        }
        shownRound = data.round;
        controls();
      } else if (data.done) controls();
      else if (data.phase === 'semis') announceStage();
      // A final permanece no placar principal depois que o campeão é definido.
      if (data.done && !find(`[data-result="${data.round}-0"]`)) {
        results.insertAdjacentHTML('afterbegin', result(data,data.semis));
      }
      updateMatches();
      LiveFrags.render(find('.day-frags'), data.frags.map(row => ({
        ...row, nick:'Jogador ' + pad(row.slot) + ' · ' + team(row.team)
      })), 'Simulação local · Todas as partidas, inclusive as que estão em andamento');
      find('.live-standings').innerHTML = classification(data.standings, !points);
      tree.innerHTML = bracket(data);
    }

    function step() {
      data = sim.step();
      render();
    }

    function click(event) {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.hasAttribute('data-live-size')) {
        const next = Number(button.dataset.liveSize);
        if (next !== size) onSize(next);
        return;
      }
      if (button.hasAttribute('data-game')) return select(Number(button.dataset.game));
      switch (button.dataset.live) {
        case 'play':
          if (timer) pause();
          else timer = setInterval(step,3000);
          controls();
          break;
        case 'step': step(); break;
        case 'skip':
          pause();
          while (data.phase === 'points') data = sim.finishRound();
          render();
          break;
        case 'finish':
          data = sim.finishRound();
          render();
          break;
        case 'reset':
          pause();
          selected = shownRound = 0;
          results.replaceChildren();
          data = sim.reset();
          render();
          break;
      }
    }

    render();
    root.addEventListener('click',click);
    return () => {
      pause();
      root.removeEventListener('click',click);
    };
  }

  window.LiveUI = {mount};
})();
