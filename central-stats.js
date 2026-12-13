(() => {
  'use strict';

  const tiers = ['Alta', 'Média alta', 'Média', 'Média baixa', 'Baixa'];
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => entities[c]);
  const formats = [0, 1, 2].map(digits => new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: digits, maximumFractionDigits: digits
  }));
  const num = (n, digits = 0, suffix = '') => Number.isFinite(n) ? formats[digits].format(n) + suffix : '—';
  const count = (n, unit) => `${num(n)} ${unit}${n === 1 ? '' : 's'}`;

  function heading(players) {
    const withStats = players.filter(p => p.reports.length);
    const tables = new Set(withStats.flatMap(p => p.reports.map(r => r.relatorio)));
    return `<div class="between">
        <h2>Ranking EBCS</h2>
        <button type="button" class="text-btn" data-do="rules">Como funciona</button>
      </div>
      <p>${num(withStats.length)} de ${num(players.length)} ${players.length === 1 ? 'jogador' : 'jogadores'} com estatísticas em ${count(tables.size, 'tabela')}.
        Alguns recortes estão incompletos. A ordem segue a pontuação estimada da EBCS.</p>`;
  }

  function row(p, position) {
    const s = p.summary;
    const rated = Number.isFinite(p.rating);
    return `<button type="button" class="entry stats-row" data-do="player" data-id="${escape(p.id)}">
      <span class="stats-position">${rated ? num(position, 0, 'º') : '—'}</span>
      <span class="stats-name"><strong><bdi>${escape(p.name)}</bdi></strong>
        <span>${s.tabelas ? count(s.tabelas, 'tabela') : 'Sem estatísticas'}</span>
      </span>
      <span class="stats-extra">K/D <b>${num(s.kd, 2)}</b></span>
      <span class="stats-extra">ADR <b>${num(s.adr, 1)}</b></span>
      <span>Rating <b>${num(s.rating, 2)}</b></span>
      <span class="stats-points">EBCS <b>${num(p.rating)}</b></span>
    </button>`;
  }

  function metrics(r, total) {
    const kd = total ? r.kd : r.kd_fonte ?? (r.deaths > 0 && Number.isFinite(r.kills) ? r.kills / r.deaths : null);
    const lead = [
      ['Rating', num(r.rating, 2)], ['K/D', num(kd, 2)],
      ['ADR', num(r.adr, 2)], ['KAST', num(r.kast, 1, '%')]
    ];
    const stats = [
      ['Kills', r.kills], ['Mortes', r.deaths], ['Assist.', r.assists], ['Dano', r.damage],
      ['FK', r.first_kills], ['OD', r.opening_deaths], ['Clutches', r.clutches], ['HS', r.hs],
      ['2K', r.k2], ['3K', r.k3], ['4K', r.k4], ['5K', r.k5]
    ];
    const cell = ([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
    const hasHS = total ? r.amostras_hs > 0 : Number.isFinite(r.hs);
    return `<dl class="stats-metrics">
        ${lead.map(cell).join('')}
        ${stats.map(([label, value]) => cell([label, label === 'HS' && !hasHS ? '—' : num(value)])).join('')}
      </dl>
      ${hasHS ? `<p class="stats-note">HS ${num(r.hs_pct, 1, '%')}${total ? ` em ${count(r.amostras_hs, 'tabela')}` : ''}</p>` : ''}`;
  }

  function report(r) {
    const source = `${r.fotos.length === 1 ? 'Foto' : 'Fotos'} ${r.fotos.map(f => num(f)).join(', ')}`;
    return `<details>
      <summary>
        <span><bdi>${escape(r.nick)}</bdi><span class="stats-source">${source} · linha ${num(r.linha)}</span></span>
        <span class="stats-score">Rating <b>${num(r.rating, 2)}</b></span>
      </summary>
      ${metrics(r, false)}
      ${r.observacao ? `<p class="stats-note">${escape(r.observacao)}</p>` : ''}
    </details>`;
  }

  function box(b) {
    const tier = Number.isInteger(b.faixa) && b.faixa >= 1 && b.faixa <= tiers.length ? b.faixa - 1 : null;
    const team = [Number.isFinite(b.time_num) ? `Time ${num(b.time_num)}` : '', escape(b.nome_time)].filter(Boolean);
    return `<li>
      <span>Foto ${num(b.foto)}</span>
      ${tier === null ? '—' : `<span class="rank rank${tier}">${tiers[tier]}</span>`}
      ${Number.isFinite(b.marca) ? `<span>Nº ${num(b.marca)}</span>` : ''}
      ${team.length ? `<span class="stats-team">${team.join(' · ')}</span>` : ''}
    </li>`;
  }

  function profile(p) {
    const s = p.summary;
    const names = [...new Set([...p.aliases, ...p.reports.map(r => r.nick)])].filter(n => n && n !== p.name);
    return `<section class="stats-profile">
      ${names.length ? `<p>Outros nicks nas fotos<br>${names.map(n => `<bdi>${escape(n)}</bdi>`).join(' · ')}</p>` : ''}
      ${p.provisional ? '<p class="stats-caution">A organização ainda precisa confirmar a identificação deste jogador.</p>' : ''}
      ${p.reports.length ? `
        <h3>Desempenho em ${count(s.tabelas, 'tabela')}</h3>
        ${metrics(s, true)}
        <p class="stats-note">${s.amostras_rating ? `Rating médio com ${count(s.amostras_rating, 'registro')}` : 'Nenhum rating visível'}. ADR e KAST são médias por tabela. O traço indica dado indisponível.</p>
        <details class="stats-guide">
          <summary>Siglas do placar</summary>
          <p>K/D divide kills por mortes. ADR é o dano médio por round. KAST mostra a porcentagem de rounds com kill, assistência, sobrevivência ou troca.</p>
          <p>FK e OD são a primeira kill e a primeira morte do round. HS conta kills com tiro na cabeça. De 2K a 5K, cada número indica quantos rounds tiveram aquela quantidade de kills.</p>
        </details>` : '<p>Os recortes enviados não trazem estatísticas deste jogador.</p>'}
      ${p.boxes.length ? `<details class="stats-boxes">
        <summary>Caixas nas fotos</summary>
        <ul>${p.boxes.map(box).join('')}</ul>
        ${p.boxes.some(b => Number.isFinite(b.marca)) ? '<p class="stats-note">Os números ao lado das caixas reproduzem as marcações das fotos e ficam fora do cálculo do rating.</p>' : ''}
      </details>` : ''}
      ${p.reports.length ? `<h3>Por tabela</h3>
        <p class="stats-note">Uma tabela pode reunir várias partidas. As fotos não indicam a ordem dos jogos.</p>
        ${p.reports.map(report).join('')}` : ''}
    </section>`;
  }

  function rules() {
    const thresholds = [2500, 2000, 1500, 1000, 500];
    return `<h3>Do placar ao ranking EBCS</h3>
      <p>O rating observado é a média simples dos valores visíveis nas tabelas do jogador. Cada tabela conta uma vez, mesmo que apareça em mais de uma foto. Sem rating visível, o jogador fica sem pontuação.</p>
      <p>A estimativa EBCS parte de 1.750 pontos. Quanto menos valores disponíveis, mais perto dessa base fica a estimativa. Na fórmula, n é a quantidade de ratings visíveis.</p>
      <p class="stats-formula">1.750 + 2.500 × (rating médio − 1) × n ÷ (n + 2)</p>
      <p>O resultado é arredondado para o inteiro mais próximo, com mínimo de 500 pontos.</p>
      <h3>Caixa estimada</h3>
      <dl>${tiers.map((name, i) => `<div>
        <dt class="rank rank${i}">${name}</dt><dd>${num(thresholds[i])}${i ? ' a ' + num(thresholds[i - 1] - 1) : ' ou mais'}</dd>
      </div>`).join('')}</dl>
      <p>A caixa do mix depende de quem está presente. O sorteio ordena os jogadores pela pontuação EBCS e divide a lista em cinco grupos de mesmo tamanho. Cada time recebe um jogador de cada caixa. O jogador da Caixa Alta é o capitão.</p>
      <h3>Equilíbrio dos times</h3>
      <p>O impacto individual é 1.000 × (pontos EBCS ÷ 1.000)<sup>1,5</sup>, arredondado ao inteiro mais próximo.</p>
      <p>O equilíbrio do impacto total de cada time pesa 80% no sorteio. Os outros 20% comparam as duplas de maior impacto de cada equipe. As fotos não definem funções nem forma recente.</p>`;
  }

  window.PlayerStats = { profile, heading, row, rules };
})();
