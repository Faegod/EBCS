(() => {
  'use strict';

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const num = (n, digits = 0, suffix = '') => Number.isFinite(n)
    ? n.toLocaleString('pt-BR', {minimumFractionDigits:digits, maximumFractionDigits:digits}) + suffix : '—';
  const date = key => key ? esc(key.split('-').reverse().join('/')) : '—';
  const nick = p => `<bdi>${esc(p?.name || '—')}</bdi>`;
  const result = m => m.won ? '<span class="pf-result pf-win">Vitória</span>' : '<span class="pf-result">Derrota</span>';
  const fields = items => items.map(([label,value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
  const numbers = (items,main=false) => `<dl class="pf-numbers${main?' pf-main':''}">${fields(items)}</dl>`;
  const tabs = ['Visão geral','Estatísticas','Partidas','Conquistas'];
  const ranges = {all:'Todo o histórico', ten:'Últimas 10 partidas', thirty:'Últimas 30 partidas', month:'Mês atual', year:'Ano atual'};
  const rank = (book,p,period) => book.rank(period).find(r => r.id === p.id);

  function breakdown(row,period) {
    if (!row) return '';
    const status = row.eligible ? num(row.position,0,'º lugar') : 'Ranking provisório';
    const missing = [
      row.missingEvents && num(row.missingEvents,0,row.missingEvents===1?' encontro':' encontros'),
      row.missingMatches && num(row.missingMatches,0,row.missingMatches===1?' partida':' partidas')
    ].filter(Boolean);
    return `<h3 class="pf-block">${date(period)} · ${status}</h3>
      ${missing.length ? `<p class="pf-caption">Para se classificar, participe de mais ${missing.join(' e ')}.</p>` : ''}
      ${numbers([['Pontos EBCS',num(row.points)],['Rating médio',num(row.rating,2)],
        ['Rating ajustado',num(row.adjustedRating,3)],['Individual',num(row.individual,2)],
        ['Coletivo',num(row.collective,2)],['Regularidade',num(row.regularity,2)]])}`;
  }

  function previewIdentity(p,tier,steam) {
    const mode = location.hash.endsWith('?destaque=month') ? 'month' : 'year';
    return `<div class="pf-id pf-preview">
      ${PlayerArt.avatar(p,mode)}
      <div>
        <h2 tabindex="-1">${nick(p)}</h2>
        <p class="pf-first">1º por rating histórico · Prévia ${mode==='month'?'mensal':'anual'}</p>
        ${tier ? `<p>Caixa estimada · ${esc(tier)}</p>` : ''}
        ${steam ? `<p>${steam}</p>` : ''}
      </div>
      <div class="pf-showcase">
        <p>Vitrine de demonstração</p>
        <div>${PlayerArt.showcase.map(({key,title},i) =>
          `<button type="button" data-pf-tab="3" data-prize="${i}" aria-label="Ver conquista de demonstração · ${esc(title)}" title="${esc(title)}">${PlayerArt.prize(key)}</button>`
        ).join('')}</div>
      </div>
    </div>`;
  }

  function previewAwards() {
    return `<h3>Conquistas de demonstração</h3>
      <p class="pf-caption">Estas peças ilustram a vitrine da EBCS. Não têm valor oficial e não contam para o ranking.</p>
      <div class="pf-collection">${PlayerArt.showcase.map(({key,title,description}) =>
        `<article tabindex="-1">${PlayerArt.prize(key)}<h4>${esc(title)}</h4><p>${esc(description)}</p></article>`
      ).join('')}</div>`;
  }

  function identity({book,ranks,category},p,all,medals) {
    const steam = /^\d{17}$/.test(p.steamId) ? `<a href="https://steamcommunity.com/profiles/${p.steamId}/" target="_blank" rel="noopener noreferrer">Perfil Steam</a>` : '';
    if (book.previewId===p.id) return previewIdentity(p,ranks[category(p.id)],steam);
    const year = rank(book,p,book.year), month = rank(book,p,book.month);
    const mode = year?.position === 1 ? 'year' : month?.position === 1 ? 'month' : '';
    const meta = [ranks[category(p.id)] && `Caixa estimada · ${esc(ranks[category(p.id)])}`, steam].filter(Boolean);
    const mixes = new Set(all.map(m => m.eventId)).size;
    const badges = medals.slice(0,3).map(m => PlayerArt.medal(m)).join('');
    return `<div class="pf-id">
      ${PlayerArt.avatar(p,mode)}
      <div>
        <h2 tabindex="-1">${nick(p)}</h2>
        ${meta.length ? `<p>${meta.join(' · ')}</p>` : ''}
        ${all.length ? `<p>Estreia em ${date(all[0].date)} · ${mixes} ${mixes === 1 ? 'mix' : 'mixes'}</p>` : ''}
        ${badges ? `<div class="pf-badges">${badges}<button class="text-btn" data-pf-tab="3">Ver conquistas (${medals.length})</button></div>` : ''}
        ${p.provisional ? '<p>Identificação em análise pela organização</p>' : ''}
      </div>
      <dl class="pf-places">${fields([
        ['Pontos no ano', num(year?.points)], ['Ranking do ano', num(year?.position,0,'º')], ['Ranking do mês', num(month?.position,0,'º')]
      ])}</dl>
    </div>
    <details class="pf-detail pf-block"><summary>Pontuação e requisitos do ranking</summary>
      ${breakdown(year,book.year)}${breakdown(month,book.month)}
    </details>`;
  }

  function chart(label,records,precision) {
    const data = records.filter(r => Number.isFinite(r.value));
    if (data.length < 2) return '';
    const values = data.map(r => r.value);
    const low = Math.min(...values), high = Math.max(...values);
    const coords = values.map((v,i) => [4 + i * 592 / (data.length-1), high === low ? 66 : 120 - 108 * (v-low)/(high-low)]);
    const rows = data.map(r => `<tr><td>${date(r.date)}</td><td>${num(r.value,precision)}</td></tr>`).join('');
    return `<section class="pf-block"><h3>${label}</h3>
      <p class="pf-caption">Mínimo ${num(low,precision)} · Máximo ${num(high,precision)}</p>
      <svg class="pf-chart" viewBox="0 0 600 132" preserveAspectRatio="none" aria-hidden="true">
        ${[12,66,120].map(y => `<line x1="0" x2="600" y1="${y}" y2="${y}"/>`).join('')}
        <polyline stroke-width="2" vector-effect="non-scaling-stroke" points="${coords.join(' ')}"/>
        ${coords.map(([x,y]) => `<circle cx="${x}" cy="${y}" r="2" fill="currentColor"/>`).join('')}
      </svg>
      <p class="pf-legend"><span>${date(data[0].date)}</span><span>${date(data.at(-1).date)}</span></p>
      <details class="pf-detail"><summary>Dados do gráfico</summary>
        <table><thead><tr><th>Período</th><th>${label}</th></tr></thead><tbody>${rows}</tbody></table>
      </details></section>`;
  }

  function scoreboard(ctx,m) {
    const group = ctx.book.matches.filter(r => r.id === m.id && r.eventId === m.eventId);
    if (group.length < 2) return '';
    const rows = group.map(row => `<tr><td>${nick(ctx.players[row.playerId])}</td><td>${esc(row.team || '—')}</td>
      <td>${num(row.kills)}/${num(row.deaths)}/${num(row.assists)}</td><td>${num(row.rating,2)}</td></tr>`).join('');
    return `<table><caption>Placar individual disponível</caption><thead><tr><th>Jogador</th><th>Equipe</th><th>K/D/A</th><th>Rating</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function match(ctx,m) {
    const teams = [m.team,m.opponent].filter(Boolean).map(esc).join(' × ');
    return `<details class="pf-detail"><summary>
      ${date(m.date)} · ${result(m)} ${esc(m.score)} ${m.map ? '· '+esc(m.map) : ''}
    </summary>
      <p>${[esc(m.format),teams].filter(Boolean).join(' · ')}</p>
      ${numbers([['Rating',num(m.rating,2)],['K/D/A',[m.kills,m.deaths,m.assists].map(v=>num(v)).join('/')],
        ['ADR',num(m.adr,1)],['HS',num(m.hs_pct,1,'%')],['KAST',num(m.kast,1,'%')]])}
      ${scoreboard(ctx,m)}
    </details>`;
  }

  function stats(s,full=false) {
    const items = [['Rating',num(s.rating,2)],['K/D',num(s.kd,2)],['ADR',num(s.adr,1)],
      ['HS',num(s.hs_pct,1,'%')],['KAST',num(s.kast,1,'%')]];
    if (s.played) items.push(['Vitórias',num(s.winRate,1,'%')]);
    if (full) items.push(['K/R',num(s.kr,2)],['Eliminações',num(s.kills)],['Mortes',num(s.deaths)],['Assistências',num(s.assists)],
      ['Dano',num(s.damage)],['Aberturas',num(s.first_kills)],['Mortes iniciais',num(s.opening_deaths)],
      ['Clutches',num(s.clutches)],['2K',num(s.k2)],['3K',num(s.k3)],['4K',num(s.k4)],['ACE',num(s.k5)],
      ['Partidas',num(s.played)],['Presenças',num(s.attendance)]);
    return numbers(items,!full);
  }

  function award(ctx,p,m) {
    const isMix = m.type === 'mix';
    const title = isMix ? 'Campeão do mix' : m.title || (m.type === 'year' ? 'Ranking anual' : 'Ranking mensal');
    const details = isMix ? [m.eventId, m.format, m.team, m.score].filter(Boolean).map(esc).join(' · ')
      : `${num(m.position,0,'º')} lugar · ${num(m.points)} pontos`;
    const mates = (m.teammates || []).filter(id => id !== p.id).map(id => nick(ctx.players[id])).join(', ');
    const matches = ctx.book.matches.filter(r => r.playerId === p.id && (isMix ? r.eventId === m.eventId : r.date.startsWith(m.period)));
    return `<details><summary>${PlayerArt.medal(m)}${esc(title)}<span>${date(m.period)}</span></summary>
      <p>${details}</p>${mates ? `<p>Companheiros de equipe · ${mates}</p>` : ''}
      ${matches.length ? stats(RankingEngine.summary(matches),true) : ''}
    </details>`;
  }

  function overview(ctx,p,rows,medals) {
    const {book} = ctx;
    const history = [...new Set(rows.map(r => r.date.slice(0,7)))].map(period =>
      ({date:period,...rank(book,p,period)}));
    const recent = rows.slice(-5).reverse();
    const positions = history.slice().reverse().map(r =>
      `<tr><td>${date(r.date)}</td><td>${num(r.position,0,'º')}</td><td>${num(r.points)}</td></tr>`).join('');
    return `<div class="pf-columns"><div>
      ${chart('Rating por partida',rows.map(r => ({date:r.date,value:r.rating})),2)}
      ${chart('Pontuação mensal',history.map(r => ({date:r.date,value:r.points})),0)}
      <section class="pf-block"><h3>Últimas partidas</h3>${recent.map(m => match(ctx,m)).join('')}</section>
    </div><div>
      <table class="pf-block"><caption>Histórico mensal</caption><thead><tr><th>Mês</th><th>Posição</th><th>Pontos</th></tr></thead><tbody>${positions}</tbody></table>
      ${medals.length ? `<section class="pf-block"><h3>Conquistas recentes</h3><div class="pf-awards">${medals.slice(0,2).map(m=>award(ctx,p,m)).join('')}</div></section>` : ''}
    </div></div>`;
  }

  function contents(ctx,p,all,medals,tab,range) {
    if (tab === 3 && ctx.book.previewId===p.id) return previewAwards();
    if (tab === 3) return `<h3>Conquistas</h3>${medals.length
      ? `<div class="pf-awards">${medals.map(m=>award(ctx,p,m)).join('')}</div>`
      : '<p class="pf-caption">Nenhuma medalha registrada. Títulos de mix e colocações no Top 5 mensal ou anual ficam guardados aqui.</p>'}`;
    const rows = range === 'all' ? all : range === 'ten' ? all.slice(-10) : range === 'thirty' ? all.slice(-30)
      : all.filter(r => r.date.startsWith(ctx.book[range]));
    const selector = Object.entries(ranges).map(([k,name]) => `<option value="${k}" ${k===range?'selected':''}>${name}</option>`).join('');
    const title = tab===0 ? 'Desempenho' : tabs[tab];
    let html = `<div class="pf-heading"><h3>${title}</h3><select aria-label="Período das partidas" data-pf-range>${selector}</select></div>`;
    if (rows.length) {
      const summary = RankingEngine.summary(rows);
      html += `<p class="pf-caption">${rows.length} ${rows.length === 1 ? 'partida' : 'partidas'} · ${num(summary.wins)} vitórias · ${rows.length-summary.wins} derrotas</p>`;
      if (tab === 2) return html + rows.slice().reverse().map(m => match(ctx,m)).join('');
      html += stats(summary,tab===1);
      if (tab === 0) html += overview(ctx,p,rows,medals);
    } else if (tab===0 && range==='all' && p.reports.length) {
      html += `<p class="pf-caption">Glacon · ${p.reports.length} ${p.reports.length===1?'tabela':'tabelas'} sem data confirmada</p>
        ${stats(p.summary)}
        <p>Uma tabela pode reunir várias partidas. Esses registros ficam fora do ranking e da evolução por período.</p>
        <button class="text-btn" data-pf-tab="1">Consultar tabelas da Glacon</button>`;
    } else {
      html += '<p class="pf-caption">Nenhuma partida com data confirmada neste período.</p>';
      if (range!=='all') html += '<button class="text-btn" data-pf-all>Ver todo o histórico</button>';
      else if (tab===2 && p.reports.length) html += '<button class="text-btn" data-pf-tab="1">Consultar tabelas da Glacon</button>';
    }
    if (range==='all' && tab===1) html += `<h3 class="pf-block">Arquivo da Glacon</h3>${PlayerStats.profile(p)}`;
    return html;
  }

  function render(ctx,p) {
    const all = ctx.book.matches.filter(r=>r.playerId===p.id);
    const medals = ctx.book.medals.filter(m=>m.playerId===p.id).sort((a,b)=>b.period.localeCompare(a.period));
    return `<section class="perfil">
      <a class="text-btn" href="#jogadores" data-back><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>Voltar aos jogadores</a>
      <div class="panel">
        ${identity(ctx,p,all,medals)}
        <div class="pf-tabs" role="group" aria-label="Seções do perfil">
          ${tabs.map((name,i)=>`<button data-pf-tab="${i}" aria-pressed="${i===0}">${name}</button>`).join('')}
        </div>
        <div class="pf-content">${contents(ctx,p,all,medals,0,'all')}</div>
      </div>
    </section>`;
  }

  function mount(ctx,p) {
    const root = document.querySelector('.perfil');
    const content = root.querySelector('.pf-content');
    const buttons = root.querySelectorAll('.pf-tabs button');
    let tab = 0, range = 'all';
    function update(focusRange=false) {
      const all = ctx.book.matches.filter(r=>r.playerId===p.id);
      const medals = ctx.book.medals.filter(m=>m.playerId===p.id).sort((a,b)=>b.period.localeCompare(a.period));
      content.innerHTML = contents(ctx,p,all,medals,tab,range);
      buttons.forEach((button,i)=>button.setAttribute('aria-pressed',i===tab));
      (focusRange ? content.querySelector('select') : buttons[tab]).focus({preventScroll:true});
    }
    root.addEventListener('click',e=>{
      const btn = e.target.closest('[data-pf-tab]');
      if (btn) {
        tab = Number(btn.dataset.pfTab);
        update();
        if (btn.hasAttribute('data-prize')) {
          const piece = content.querySelectorAll('.pf-collection article')[Number(btn.dataset.prize)];
          piece.focus({preventScroll:true});
          piece.scrollIntoView({block:'nearest'});
        }
      } else if (e.target.closest('[data-pf-all]')) {
        range = 'all';
        update(true);
      }
    });
    root.addEventListener('change',e=>{
      if (!e.target.matches('[data-pf-range]')) return;
      range = e.target.value;
      update(true);
    });
  }

  window.PerfilUI = {render,mount};
})();
