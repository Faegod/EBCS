(() => {
  'use strict';

  // O estado permanece em memória ao abrir um perfil e voltar pelo navegador.
  const state = {mode:'year', query:'', tier:'all', sort:'', rules:false};
  const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;');
  const norm = name => name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const formats = [0,1,2].map(n => new Intl.NumberFormat('pt-BR',{minimumFractionDigits:n,maximumFractionDigits:n}));
  const num = (value, digits=0, suffix='') => Number.isFinite(value) ? formats[digits].format(value)+suffix : '—';
  const option = (v,label,selected) => `<option value="${v}"${v===selected?' selected':''}>${label}</option>`;
  const profile = (p,monthlyPreview=false) => `href="#perfil/${p.steamId || p.id}${monthlyPreview?'?destaque=month':''}" data-profile="${p.id}"`;
  const periodLabel = key => key.length===4 ? key :
    new Date(key+'-01T12:00:00').toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
  const metrics = {
    position:['Posição',0,'º'], played:['Partidas'], tabelas:['Tabelas'],
    kd:['K/D',2], adr:['ADR',1], hs_pct:['HS%',1,'%'], winRate:['Vitórias',1,'%'],
    rating:['Rating',2], points:['Pontos'], kast:['KAST',1,'%'], kills:['Abates'],
    first_kills:['FK'], clutches:['Clutches']
  };
  const print = (row,k) => num(row[k],metrics[k][1],metrics[k][2]);

  function rules(row,confidence) {
    return `<details class="rk-rules" ${state.rules?'open':''}>
      <summary>Como funciona o ranking?</summary>
      <p>Para entrar no Top 5 neste período, é preciso ter identidade confirmada, pelo menos
        ${num(row.minEvents)} encontros e ${num(row.minMatches)} partidas válidas. Até lá, a pontuação é provisória.</p>
      <dl>
        <div><dt>Individual · 700 pontos</dt><dd>O ajuste reduz o peso de amostras pequenas. Com N partidas com rating,
          o rating ajustado é 1 + (média − 1) × N ÷ (N + ${confidence}). Subtraímos 0,50 desse valor e multiplicamos por 700, com limites de 0 e 700.</dd></div>
        <div><dt>Coletivo · 200 pontos</dt><dd>Usamos a taxa de vitórias ajustada pela quantidade de jogos.
          A parcela vale (vitórias + ${confidence/2}) ÷ (partidas + ${confidence}) × 200.</dd></div>
        <div><dt>Regularidade · 100 pontos</dt><dd>Cada encontro conta uma vez. Dividimos as presenças pela meta
          de ${num(row.goal)} encontros e multiplicamos por 100, até o máximo de 100 pontos.</dd></div>
      </dl>
      <p>Somamos as três parcelas sem arredondar. Cada ano considera todas as partidas válidas daquele ano.
        Em caso de empate, comparamos a pontuação individual, a taxa ajustada de vitórias, o número de partidas, o ADR e o KAST, nessa ordem. Se o empate persistir, os jogadores dividem a posição.</p>
      <p>O título do mix rende uma medalha permanente, sem bônus de pontos. A distribuição das caixas usa um cálculo separado.</p>
      <button class="text-btn" type="button" data-do="rules">Ver cálculo das caixas</button>
    </details>`;
  }

  // A prévia é apenas visual. Não altera a classificação, as medalhas ou os placares.
  function podium(players,rows,period,previewIds) {
    const preview = previewIds?.length;
    const top = preview ? previewIds.map((id,i)=>({...players[id].summary,id,position:i+1}))
      : rows.filter(r => r.position>0 && r.position<=5);
    if (!top.length) return `<div class="rk-empty">
      <div><h2>Top 5 de ${periodLabel(period)}</h2>
      <p>${rows.some(r=>r.played)
        ? 'Ninguém atingiu os requisitos de classificação neste período. Confira as pontuações provisórias abaixo.'
        : 'Ainda não há partidas oficiais com data confirmada neste período.'}</p></div>
      <img src="brasilia.svg" alt="" width="520" height="410">
    </div>`;
    const leader = r => {
      const p=players[r.id];
      const fields=preview?['kd','adr','kast','kills','tabelas']:['rating','kd','adr','winRate','played'];
      return `<a class="rk-first" ${profile(p,preview && state.mode==='month')}>
        ${PlayerArt.avatar(p,state.mode)}
        <div><span>1º · ${preview?'Demonstração':'Líder do ranking'}</span><h3><bdi>${escape(p.name)}</bdi></h3>
          <strong>${preview?'Rating '+print(r,'rating'):print(r,'points')+' pontos'}</strong></div>
        <dl>${fields.map(k =>
          `<div><dt>${metrics[k][0]}</dt><dd>${print(r,k)}</dd></div>`).join('')}</dl>
      </a>`;
    };
    const next = top.filter(r=>r.position>1);
    const title=preview?`<div class="rk-title"><h2>Top 5 · Demonstração</h2>
      <p>Sem partidas oficiais em ${periodLabel(period)}. A prévia usa o rating médio de pelo menos quatro tabelas da Glacon, sem filtro de data.</p></div>`
      :`<h2 class="rk-title">Top 5 de ${periodLabel(period)}</h2>`;
    return `${title}<div class="rk-podium${preview?' rk-preview':''}">
      ${top.filter(r=>r.position===1).map(leader).join('')}
      ${next.length?`<div class="rk-next">${next.map(r=>{
        const p=players[r.id];
        return `<a ${profile(p)}><span class="rk-place${r.position}">${print(r,'position')}</span>
          ${PlayerArt.avatar(p)}<bdi>${escape(p.name)}</bdi>
          ${preview?`<span>K/D ${print(r,'kd')}</span><strong>Rating ${print(r,'rating')}</strong>`:
            `<span>Rating ${print(r,'rating')}</span><strong>${print(r,'points')} pts</strong>`}</a>`;
      }).join('')}</div>`:''}
    </div>`;
  }

  function results(ctx,rows,keys) {
    const term=norm(state.query.trim());
    const list=rows.filter(({id})=>{
      const p=ctx.players[id];
      return (state.tier==='all'||ctx.category(id)===Number(state.tier))
        && (!term || [p.name,...p.aliases,p.steamId || ''].some(name=>norm(name).includes(term)));
    });
    const sort = state.sort;
    if (sort==='name') list.sort((a,b)=>ctx.players[a.id].name.localeCompare(ctx.players[b.id].name,'pt-BR'));
    else if (sort!=='position') list.sort((a,b)=>(b[sort]??-Infinity)-(a[sort]??-Infinity));
    const selected=sort==='position'?'points':sort==='name'?'rating':sort;
    if (!keys.includes(selected)) keys=[...keys.filter(k=>k!=='rating'),selected];
    const column=k=>`class="rk-${k}${k===selected?' rk-selected':''}"`;
    const table=`<table aria-label="Estatísticas dos jogadores">
      <thead><tr>${keys.map(k=>`<th scope="col" ${column(k)} ${k===sort?'aria-sort="'+(['position','name'].includes(sort)?'ascending':'descending')+'"':''}>${k==='name'?'Jogador':k==='position'?'#':metrics[k][0]}</th>`).join('')}</tr></thead>
      <tbody>${list.map(r=>{
        const p=ctx.players[r.id];
        return `<tr>${keys.map(k=>k==='name'?
          `<th scope="row" class="rk-name"><a ${profile(p)}>${PlayerArt.avatar(p)}<span><bdi>${escape(p.name)}</bdi>
            ${!r.position && r.played?'<small>Ranking provisório</small>':''}</span></a></th>`:
          `<td ${column(k)}>${print(r,k)}</td>`).join('')}</tr>`;
      }).join('')}</tbody>
    </table>`;
    return `<p role="status" class="rk-count">${list.length} ${list.length===1?'jogador':'jogadores'}</p>
      ${list.length?table:'<p class="empty">Nenhum jogador encontrado. Tente outro nick ou altere o filtro de caixa.</p>'}`;
  }

  let directory;
  function render(ctx) {
    const {book,players,ranks}=ctx;
    const period=state[state.mode]??book[state.mode];
    const periods=[...new Set([book[state.mode],...book.periods.filter(p=>p.length===period.length)])].sort().reverse();
    const official=book.rank(period);
    const archive=!official.some(r=>r.played);
    const rows=archive?players.map(p=>({...p.summary,id:p.id})):official;
    const keys=archive?['name','tabelas','kd','adr','hs_pct','rating']:
      ['position','name','played','kd','adr','hs_pct','winRate','rating','points'];
    const choices=[...keys,'kills','first_kills','clutches'];
    const labels={first_kills:'Mais first kills',clutches:'Mais clutches',kills:'Mais abates',rating:'Maior rating'};
    if (state.archive!==archive || !choices.includes(state.sort)) state.sort=archive?'rating':'position';
    state.archive=archive;
    directory=()=>results(ctx,rows,keys);
    return `<section id="rk">
      <div class="rk-tabs" role="group" aria-label="Período do ranking">
        <button id="rk-year" aria-pressed="${state.mode==='year'}">Ranking do Ano</button>
        <button id="rk-month" aria-pressed="${state.mode==='month'}">Ranking do Mês</button>
        ${periods.length>1?`<select id="rk-period" aria-label="Consultar período">
          ${periods.map(key=>option(key,periodLabel(key),period)).join('')}</select>`:''}
      </div>
      <div class="rk-filters">
          <label class="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
            <input type="search" id="rk-search" aria-label="Buscar nick ou variação" placeholder="Buscar nick ou variação" value="${escape(state.query)}"></label>
          <select id="rk-tier" aria-label="Caixa estimada">
            ${option('all','Todas as caixas',state.tier)}${ranks.map((name,i)=>option(String(i),name,state.tier)).join('')}
            ${option('-1','Sem caixa',state.tier)}
          </select>
          <select id="rk-sort" aria-label="Ordenar por">
            ${choices.map(k=>option(k,labels[k] || 'Por '+(k==='name'?'nick':metrics[k][0]),state.sort)).join('')}
          </select>
      </div>
      <div id="rk-highlights">
        ${podium(players,official,period,archive && period===book[state.mode]?book.previewIds:null)}
        ${rules(official[0],book.config?.confidence??4)}
      </div>
      <section class="panel rk-list">
        <h2>${archive?'Todos os jogadores':'Classificação completa'}</h2>
        ${archive?'<p>Histórico geral da Glacon. As tabelas podem reunir várias partidas e ficam fora do ranking.</p>':''}
        <div id="rk-results">${directory()}</div>
      </section>
    </section>`;
  }

  function mount(ctx) {
    const byId=id=>document.getElementById('rk-'+id);
    if(!byId('results'))return;
    function change(mode,control,period) {
      state.mode=mode;
      if(period) state[mode]=period;
      ctx.refresh();
      byId(control).focus({preventScroll:true});
    }
    for(const mode of ['year','month']) byId(mode).onclick=()=>change(mode,mode);
    if(byId('period')) byId('period').onchange=e=>change(state.mode,'period',e.target.value);
    document.querySelector('.rk-rules').ontoggle=e=>{state.rules=e.target.open;};
    function showList() {
      byId('highlights').hidden=!!state.query.trim() || state.tier!=='all' || state.sort!==(state.archive?'rating':'position');
    }
    showList();
    for(const [id,key] of [['search','query'],['tier','tier'],['sort','sort']]) {
      byId(id)[id==='search'?'oninput':'onchange']=e=>{
        state[key]=e.target.value;
        showList();
        byId('results').innerHTML=directory();
      };
    }
  }
  globalThis.RankingUI={render,mount};
})();
