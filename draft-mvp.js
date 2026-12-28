(() => {
  'use strict';

  const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18 18 6M6 6h12v12"/></svg>';
  const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1z"/></svg>';

  // O aro e as duas palmas se revelam junto ao retrato na abertura da aba.
  const medal = `<svg class="mvp-medal" viewBox="0 0 224 184" aria-hidden="true">
    <defs>
      <linearGradient id="mvp-material" x1="0" y1="0" x2=".4" y2="1">
        <stop stop-color="#ffeac1"/><stop offset=".42" stop-color="#dfab50"/>
        <stop offset=".7" stop-color="#ffdf99"/><stop offset="1" stop-color="#b67f31"/>
      </linearGradient>
      <path id="mvp-palm" fill="url(#mvp-material)" stroke="none" d="M105 168Q24 155 20 70Q23 152 105 165Z
        M23 91Q7 66 26 40Q30 69 23 91M24 108Q7 97 4 74Q19 81 24 108
        M27 114Q25 96 36 81Q40 102 27 114M38 131Q15 125 7 105Q28 112 38 131
        M39 129Q34 115 44 101Q49 115 39 129M57 149Q29 149 21 132Q43 132 57 149
        M56 145Q44 137 51 118Q64 131 56 145M78 160Q54 168 38 155Q59 149 78 160
        M77 157Q62 154 62 134Q77 141 77 157M96 166Q78 181 58 171Q74 162 96 166
        M97 164Q82 164 81 146Q95 151 97 164"/>
    </defs>
    <circle cx="112" cy="80" r="76" stroke="url(#mvp-material)" stroke-width="3" pathLength="1"/>
    <circle cx="112" cy="80" r="80" stroke="currentColor" stroke-width="1" opacity=".48" stroke-dasharray="1 4"/>
    <use href="#mvp-palm"/><use href="#mvp-palm" transform="translate(224) scale(-1 1)"/>
    <path fill="url(#mvp-material)" stroke="none" d="m112 151 5 10 11 1-8 8 2 11-10-5-10 5 2-11-8-8 11-1z"/>
  </svg>`;

  // Só na revelação do retrato. O polling não deve disparar uma nova comemoração.
  function celebrate(root) {
    const portrait = root.querySelector('.mvp-reveal .mvp-champion .mvp-portrait');
    if (!portrait?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const radius = portrait.clientWidth * .34;
    for (let i=0; i<32; i++) {
      const spark = document.createElement('span');
      spark.className = 'mvp-spark';
      spark.setAttribute('aria-hidden','true');
      portrait.append(spark);
      const angle = i * Math.PI / 16;
      const distance = radius * (1.35 + (i%5)*.12);
      const position = (r,fall,turn) => 'translate('+Math.cos(angle)*r+'px,'+
        (Math.sin(angle)*r+fall)+'px) rotate('+(angle+turn)+'rad)';
      const burst = spark.animate([
        {opacity:0,transform:position(radius,0,0)},
        {opacity:1,offset:.15},
        {opacity:.8,transform:position(distance,4,2),offset:.55},
        {opacity:0,transform:position(distance+8,26,4)}
      ],{delay:210+(i%7)*28,duration:720+(i%3)*105,easing:'ease-out',fill:'backwards'});
      burst.onfinish = burst.oncancel = () => spark.remove();
    }
  }

  function create({avatar,nick,stat,text,name,emblem}) {
    const link = p => `data-player="${text(p.id)}" aria-haspopup="dialog"`;
    const steam = p => p.steamUrl
      ? `<a class="mvp-steam" href="${text(p.steamUrl)}" rel="noopener noreferrer" target="_blank">Perfil Steam ${arrow}</a>` : '';
    const sample = p => `${p.count} mapa${p.count===1 ? '' : 's'}`;
    const kda = p => ['kills','deaths','assists'].map(k => stat(p,k)).join(' / ');
    const metric = (value,label) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;

    function spotlight(p,byKills,tied) {
      const ratio = Number.isFinite(p.hsPct) ? 'hsPct' : 'kast';
      return `<article class="mvp-card" aria-label="Primeiro lugar">
        ${emblem(p.team)}
        <div class="mvp-champion">
          <button id="mvpWinner" ${link(p)}>
            <span class="mvp-portrait">${avatar(p)}${medal}</span>
            <strong>${nick(p)}</strong>
            <small>${name(p.team)}</small>
          </button>
          ${steam(p)}
        </div>
        <div class="mvp-performance">
          <div class="mvp-score">
            <div><strong>${stat(p,byKills ? 'kills' : 'rating')}</strong>
              <span>${byKills ? 'Abates' : 'Rating'} · ${sample(p)}</span>
            </div>
            <span class="mvp-award">${star}${tied ? '1º lugar' : 'MVP'}</span>
          </div>
          <dl class="mvp-metrics">
            ${metric(kda(p),'K/D/A')}${metric(stat(p,'adr'),'ADR')}
            ${metric(stat(p,'kd'),'K/D')}${metric(stat(p,ratio),ratio==='hsPct' ? 'Headshots' : 'KAST')}
          </dl>
        </div>
      </article>`;
    }

    function leaders(rows) {
      const has = key => rows.some(p => Number.isFinite(p[key]));
      const categories = [
        ['kills','Abates'],['damage','Dano'],
        has('kast') ? ['kast','KAST'] : ['assists','Assistências'],
        has('firstKills') ? ['firstKills','Primeiros abates'] : ['adr','ADR']
      ];
      return `<div class="mvp-leaders" role="group" aria-label="Líderes por categoria">${categories.map(([key,label]) => {
        const max = Math.max(...rows.map(p => p[key] ?? -1));
        const winners = rows.filter(p => p[key]===max);
        const first = winners[0];
        if (!first) return `<div class="mvp-missing"><span>Aguardando dados</span><span>${label}</span></div>`;
        return `<button id="mvp-${key}" ${link(first)}>${avatar(first)}
          <span>${nick(first)}${winners.length>1 ? `<small> + ${winners.length-1}</small>` : ''}</span>
          <span><strong>${stat(first,key)}</strong>${label}</span></button>`;
      }).join('')}</div>`;
    }

    function table(rows,byKills) {
      return `<table class="mvp-table" aria-label="Classificação individual">
        <thead><tr><th aria-label="Posição">#</th><th>Jogador</th><th>Mapas</th>
          <th>K/D/A</th><th>ADR</th><th>K/D</th><th>KAST</th><th aria-sort="descending">${byKills ? 'Abates' : 'Rating'}</th>
        </tr></thead><tbody>${rows.map(p => `<tr ${p.rank===1 ? 'class="mvp-first"' : ''}>
          <td>${p.rank}º</td><th scope="row"><button id="mvp-row-${text(p.id)}" ${link(p)}>
            ${avatar(p)}<span>${nick(p)}<small>${name(p.team)}</small></span>
          </button></th>
          <td>${p.count}</td><td>${kda(p)}</td><td>${stat(p,'adr')}</td>
          <td>${stat(p,'kd')}</td><td>${stat(p,'kast')}</td>
          <td><strong>${stat(p,byKills ? 'kills' : 'rating')}</strong></td>
        </tr>`).join('')}</tbody>
      </table>`;
    }

    function render(players,previousLeaderId,title) {
      const rows = MvpEngine.draft(players);
      const leaderId = String(rows[0]?.id ?? '');
      const reveal = previousLeaderId===leaderId ? '' : 'mvp-reveal';
      const section = `<section id="mvp" data-leader="${text(leaderId)}" class="${reveal}" aria-labelledby="mvpTitle">`;
      if (!rows.length) return `${section}
        <div class="mvp-empty">
          <span class="mvp-portrait" aria-hidden="true">${medal}${star}</span>
          <h2 id="mvpTitle">${title ? 'MVP · '+text(title) : 'MVP do BootCamp Natalino'}</h2>
          <p>A classificação começa com a súmula do primeiro mapa encerrado.</p>
        </div>
      </section>`;

      const byKills = rows[0].rating===null;
      const tied = rows[1]?.rank===1;
      const intro = byKills ? 'Classificação provisória por abates. Ainda não há ratings nas súmulas.'
        : 'Rating dos mapas encerrados, ponderado pelos rounds.' + (rows.some(p => p.ratingEstimated) ? ' * Estimativa da EBCS.' : '');
      return `${section}
        <div class="section-head"><h2 id="mvpTitle">${title ? 'MVP · '+text(title) : 'MVP do BootCamp Natalino'}</h2></div>
        ${tied ? '<p class="mvp-tie">Empate na liderança · '+rows.filter(p => p.rank===1).map(nick).join(', ')+'</p>' : ''}
        <div class="mvp-stage">
          ${spotlight(rows[0],byKills,tied)}${leaders(rows)}
        </div>
        <div class="section-head mvp-ranking"><h2>Classificação individual</h2>
          <span>${rows.length} ${rows.length===1 ? 'jogador' : 'jogadores'}</span></div>
        <p class="note">${intro}</p>
        <details class="rules"><summary>Como funciona a classificação</summary>
          <p>Só entram súmulas de mapas encerrados, incluindo o mata-mata. Quando faltam ratings, a estimativa usa 1 + (abates − mortes + assistências ÷ 4) ÷ rounds.
            Empates dividem a posição. Os destaques por categoria consideram os jogadores classificados.</p>
          <p>K/D/A mostra abates, mortes e assistências. K/D é a razão entre abates e mortes. ADR é o dano médio por round.
            KAST mede a porcentagem de rounds com abate, assistência, sobrevivência ou troca. O traço indica um dado ausente.</p>
        </details>
        ${table(rows,byKills)}
      </section>`;
    }

    return {render,celebrate};
  }
  globalThis.DraftMvp = {create};
})();
