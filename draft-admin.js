(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const form = $('editForm');
  const dialog = $('editor');
  const metrics = {kills:'K', deaths:'D', assists:'A', damage:'Dano', hs:'HS'};
  const advanced = {adr:'ADR',kast:'KAST%',firstKills:'FK',openingDeaths:'OpenDeaths',clutches:'Clutch',
    k2:'2K',k3:'3K',k4:'4K',k5:'5K',hsPct:'HS%',rating:'Rating'};
  const time = new Intl.DateTimeFormat('pt-BR', {timeZone:'America/Sao_Paulo', dateStyle:'short', timeStyle:'short'});
  const text = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;');
  const team = id => data.teams.find(t => t.id === id);
  const name = id => '<bdi>' + text(team(id).name) + '</bdi>';
  const roundsList = () => Array.from({length:data.teams.length-1},(_,i)=>i+1);
  const builder = createDraftBuilder({$,text,edit,state:()=>data});
  const played = g => g.score || g.stats.length;
  const automatic = g => data.bindings?.find(b => b.gameId===g.id && b.automatic);
  const fixed = g => played(g) || automatic(g);
  const number = input => input.value === '' ? null : input.valueAsNumber;
  const api = '/api/original/draft/';
  const localTest = () => location.port==='18770' && data?.control?.preview;
  let syncTimer;
  async function checkSync() {
    clearTimeout(syncTimer);
    const current=session;
    if (!key || !data || document.hidden) return;
    try {
      const response=await fetch(api+'sync',{headers:{Authorization:'Bearer '+key},redirect:'error',
        mode:'same-origin',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(8000)});
      if (!response.ok) throw Error();
      const status=await response.json();
      if (current!==session) return;
      $('sync').hidden=!!status.disabled;
      if (status.disabled) { syncTimer=setTimeout(checkSync,8000);return; }
      const provider=status.provider==='Supabase'?'Supabase':'GitHub Pages';
      $('sync').textContent=status.failure || (status.published>=data.version
        ? provider+' · Versão '+status.published+' publicada'
        : 'Salvo neste computador · Sincronizando com '+provider+'…');
    } catch {
      if (current!==session) return;
      $('sync').hidden=false;
      $('sync').textContent='Não foi possível verificar a publicação.';
    }
    syncTimer=setTimeout(checkSync,8000);
  }
  document.addEventListener('visibilitychange',checkSync);
  let key = '', data, view = 'games', round = 1, busy = false, readEdit, session = 0;

  function focusPanel(body) {
    if (!data) return $('secret').focus();
    const selector = {team:'[data-team="'+body?.id+'"]', game:'[data-game="'+body?.id+'"]',
      importLog:(view==='playoffs'?'[data-playoff="':'[data-game="')+body?.id+'"]',
      formats:'#formats',seeds:'#seeds',playoff:'[data-playoff="'+body?.id+'"]',bindPlayoff:'[data-playoff="'+body?.id+'"]',
      swap:'#swap', swapTeams:'#swapTeams', maps:'#roundMaps', undo:'#undo'}[body?.action];
    (selector && document.querySelector(selector) || document.querySelector('[data-view="'+view+'"]')).focus();
  }

  function leave() {
    session++;
    closeLog();
    control.dismiss();
    clearTimeout(controlTimer);
    monitor++;
    clearTimeout(syncTimer);
    $('sync').hidden=true;
    $('sync').textContent='';
    if (key) fetch(api+'logout',{method:'POST',mode:'same-origin',credentials:'omit',redirect:'error',
      headers:{Authorization:'Bearer '+key},keepalive:true}).catch(()=>{});
    key = '';
    data = readEdit = null;
    view = 'games';
    $('edition').textContent='EBCS Glacon';
    $('editionInfo').textContent='Glacon · Brasília';
    $('newCompetition').textContent='Nova competição';
    if (dialog.open) dialog.close();
    $('fields').replaceChildren();
    $('view').replaceChildren();
    for (const id of ['title','message','error','editError','stamp','loginError']) $(id).textContent = '';
    form.elements.reason.value = '';
    $('workspace').hidden = $('session').hidden = true;
    $('access').hidden = false;
    $('secret').value = '';
    $('secret').focus();
  }

  async function request(body,pin) {
    if (busy) return;
    monitor++;
    busy = true;
    const writing = Boolean(body);
    const binding = body?.action==='bindRound';
    const importing = body?.action==='importLog';
    const save = $(importing ? 'confirmLog' : 'save');
    const saveLabel = save.textContent;
    const entering = !data;
    const current = session;
    const alert = $(entering ? 'loginError' : importing ? 'logError' : writing && !binding ? 'editError' : 'error');
    alert.textContent = '';
    $('message').textContent = entering || writing ? '' : 'Atualizando…';
    $('enter').textContent = entering ? 'Entrando…' : 'Entrar';
    if (binding) $('bindGames').textContent = 'Vinculando…';
    else if (writing) save.textContent = 'Salvando…';
    const controls = document.querySelectorAll('main :is(button,select):not(:disabled), #editor :is(button,input,select):not(:disabled)');
    controls.forEach(control => control.disabled = true);
    try {
      const response = await fetch(api+(entering ? 'session' : 'admin'), {
        method:entering || writing ? 'POST' : 'GET', mode:'same-origin', credentials:'omit', redirect:'error', cache:'no-store',
        headers:{...(!entering && {Authorization:'Bearer ' + key}), ...((entering || writing) && {'Content-Type':'application/json'})},
        body:entering ? JSON.stringify({pin}) : writing ? JSON.stringify(body) : undefined,
        signal:AbortSignal.timeout(body?.action==='competition' ? 75000 : body?.action==='team' ? 30000 : 10000)
      });
      const result = await response.json().catch(() => null);
      if (current!==session) return;
      if (response.status === 401) {
        leave();
        $('loginError').textContent = entering ? 'PIN incorreto. Tente novamente.' : 'Sessão encerrada. Entre com seu PIN.';
        return;
      }
      if (!response.ok || !result?.games) {
        alert.textContent = result?.error || 'Não foi possível abrir a competição. Confira o servidor da organização.';
        if (response.status === 409) alert.textContent += binding ? ' Selecione Atualizar e confira a rodada.' : ' Cancele a edição e selecione Atualizar.';
        return;
      }
      if (entering) {
        key = result.token;
        delete result.token;
        builder.resume();
      }
      const picks = !entering && !writing && result.version===data.version ? captureChoices() : null;
      data = result;
      checkSync();
      if (importing) closeLog();
      if (body?.action==='competition') { builder.clear(); view='games'; }
      if (entering || body?.action==='competition') round = Math.min(...data.games.filter(g => !g.score).map(g => g.round), data.teams.length-1);
      if (dialog.open) dialog.close();
      $('access').hidden = true;
      $('workspace').hidden = $('session').hidden = false;
      $('error').textContent = '';
      render(picks);
      $('message').textContent = binding ? 'Os '+data.teams.length/2+' jogos da '+round+'ª rodada foram vinculados às arenas.'
        : writing ? data.history[0].description + ' · Salvo' : entering ? '' : 'Painel atualizado';
    } catch {
      alert.textContent = binding ? 'Sem confirmação do servidor. Atualize o painel e confira os vínculos antes de tentar de novo.'
        : writing ? 'Sem confirmação do servidor. Cancele e atualize o painel antes de tentar de novo.'
        : 'Servidor indisponível. Confira a conexão e tente novamente.';
    } finally {
      controls.forEach(control => control.disabled = false);
      busy = false;
      $('enter').textContent = 'Entrar';
      if (binding && $('bindGames') && alert.textContent) $('bindGames').textContent = 'Vincular os '+data.teams.length/2+' jogos';
      save.textContent = saveLabel;
      if (entering && !data) key = '';
      if (alert.textContent) {
        $('message').textContent = '';
      }
      if (binding && data) (alert.textContent ? alert : $('message')).focus();
      else if (dialog.open) alert.focus();
      else if (entering || writing || !data) focusPanel(body);
      else $('refresh').focus();
    }
  }

  function classification() {
    const rows = data.standings;
    const finished = data.games.filter(g => g.score).length;
    const complete = finished === data.games.length;
    const unresolved = rows[3].rank === rows[4]?.rank;
    const note = rows.length===4 ? 'Todos avançam. A classificação define os confrontos das semifinais.' : !finished ? 'Quatro equipes avançam. A tabela considera apenas jogos encerrados.'
      : unresolved ? 'Empate na linha de corte. A classificação das equipes empatadas segue em aberto.'
      : complete ? 'Fase encerrada. As equipes em 5º e 6º estão eliminadas.'
      : 'Corte provisório. As quatro primeiras avançam ao fim das cinco rodadas.';
    return `<section>
      <div class="heading"><h2>Classificação</h2><p>${finished} de ${data.games.length} jogos</p></div>
      <div id="standingsScroll" role="region" tabindex="0" aria-label="Tabela de classificação" aria-describedby="roundLegend">
      <table aria-label="Classificação por equipe" aria-describedby="roundLegend cut">
        <thead><tr><th scope="col">Pos.</th><th scope="col">Equipe</th><th scope="col">Pts</th>
          <th scope="col">J</th><th scope="col">V</th><th scope="col">E</th><th scope="col">D</th>
          <th scope="col"><abbr title="Rounds pró">RP</abbr></th>
          <th scope="col"><abbr title="Rounds contra">RC</abbr></th>
          <th scope="col"><abbr title="Saldo de rounds">SR</abbr></th>
        </tr></thead>
        <tbody>${rows.map(r => {
          // Compatibilidade com o servidor em execução antes da atualização.
          const rp = r.roundsFor ?? data.games.filter(g => g.a===r.id || g.b===r.id)
            .reduce((sum,g) => sum + (g.score?.[g.a===r.id ? 0 : 1] ?? 0),0);
          const rc = r.roundsAgainst ?? rp - r.diff;
          return `<tr class="${r.rank > 4 ? 'cut' : ''}">
          <td>${finished ? r.rank+'º' : '—'}</td><th scope="row">${name(r.id)}</th>
          <td><strong>${r.points}</strong></td><td>${r.played}</td>
          <td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td>${rp}</td><td>${rc}</td>
          <td class="${r.diff>0?'positive':r.diff<0?'negative':''}">${r.diff>0?'+':''}${r.diff}</td></tr>`;
        }).join('')}</tbody>
      </table>
      </div>
      <p id="roundLegend"><span>RP · Rounds pró</span><span>RC · Rounds contra</span><span>SR · Saldo de rounds</span></p>
      <p id="cut">${note}</p>
      <p>Vitória vale 3 pontos e empate vale 1. Desempate por saldo de rounds e confronto direto.</p>
    </section>`;
  }

  function roundMap(n) {
    const maps = new Set(data.games.filter(g => g.round===n).map(g => g.map));
    return maps.size===1 ? [...maps][0] : null;
  }

  function resultReview(g,link=automatic(g)) {
    if (link?.resultIssue && !g.score) return link.resultIssue;
    if (!link?.automatic || link.status!=='finished') return '';
    if (!g.score) return 'Placar não confirmado. Confira o resultado.';
    const roster=[...team(g.a).players,...team(g.b).players];
    const missing=roster.filter(p=>!g.stats.some(s=>s.id===p.id)).length;
    return missing ? `Sem estatísticas para ${missing} de ${roster.length} jogadores. Confira os perfis Steam em Equipes.` : '';
  }

  function rounds() {
    return `<div class="rounds" role="group" aria-label="Selecionar rodada">
      ${roundsList().map(n => `<button type="button" data-round="${n}" aria-label="${n}ª rodada" aria-pressed="${n===round}">${n}ª</button>`).join('')}
    </div>`;
  }

  function games() {
    const available = openRounds();
    const map = roundMap(round);
    return `<div class="schedule"><section>
      <div class="heading">
        <div class="round-title">${mixMaps.art(map)}<h2>${round}ª rodada${map ? ' · '+text(map) : ''}</h2></div>
        <button class="btn" id="roundMaps">Mapas das rodadas</button>
      </div>
      ${rounds()}
      ${data.games.filter(g => g.round===round).map(g => `<button class="fixture" data-game="${g.id}">
        ${map ? '' : mixMaps.art(g.map)}
        <span class="match">${name(g.a)}<b>${g.score?.[0] ?? '—'}</b>${name(g.b)}<b>${g.score?.[1] ?? '—'}</b>
        <small>${text([map ? '' : g.map,g.arena,g.score ? 'Encerrado' : g.stats.length ? 'Estatísticas salvas · Falta o placar' : 'Sem resultado',resultReview(g)].filter(Boolean).join(' · '))}</small></span>
      </button>`).join('')}
      <div class="buttons round-actions">
        ${available.length > 1 ? '<button class="text-btn" id="swap">Trocar rodadas</button>' : ''}
        ${data.games.some(fixed) ? '' : '<button class="text-btn" id="swapTeams">Trocar equipes</button>'}
      </div>
      <p>Selecione um jogo para editar o confronto, o placar e as estatísticas.</p>
    </section>${classification()}</div>`;
  }

  const liveStatus = {waiting:'Aguardando início',warmup:'Aquecimento',knife:'Round de faca',live:'Ao vivo',
    halftime:'Intervalo',overtime:'Prorrogação',paused:'Pausado',finished:'Encerrado',interrupted:'Interrompido'};
  const captain = id => {
    const first = team(id).players[0]?.nick.trim();
    return data.title ? team(id).name : first ? 'Time '+first.toUpperCase() : team(id).name;
  };
  const playoffMaps = () => data.playoffs.series.flatMap(s=>s.games);
  const control=createDraftControl({$,text,captain,badge:builder.badge,state:()=>data,send:updateControl});
  const watching = () => view==='live' || view==='games' || view==='playoffs' && !!data?.playoffs ||
    data?.bindings?.some(b=>b.automatic);
  const gameReviews = () => view==='games' && JSON.stringify(data.games.map(g=>resultReview(g)));
  let controlTimer, monitor=0;
  function captureChoices() {
    if (!$('manualRound')?.open || $('liveMap').disabled) return null;
    return {map:$('liveMap').value,rows:[...$('bindRound').querySelectorAll('[data-server]')].map(el=>({
      id:el.dataset.server,server:el.value,ct:document.querySelector('[data-ct="'+el.dataset.server+'"]').value
    }))};
  }
  function watchControl() {
    clearTimeout(controlTimer);
    if (!watching() || !data?.control || document.hidden) return;
    controlTimer=setTimeout(async()=>{
      if (busy || dialog.open || control.editing()) return watchControl();
      try { await updateControl(); }
      catch (e) { if ($('monitorError')) $('monitorError').textContent=e.message; }
      watchControl();
    },5000);
  }
  document.addEventListener('visibilitychange',watchControl);
  async function updateControl(body) {
    const current=++monitor;
    let response, result;
    try {
      response=await fetch(api+'control',{method:body?'POST':'GET',mode:'same-origin',credentials:'omit',
        cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),
        headers:{Authorization:'Bearer '+key,...(body && {'Content-Type':'application/json'})},
        body:body ? JSON.stringify({...body,version:data.version}) : undefined});
      result=await response.json();
      // O encerramento de um mapa gera uma revisão completa, inclusive do ranking.
      if (current===monitor && response.ok && result.version>data.version) {
        const {credential,version}=result;
        response=await fetch(api+'admin',{mode:'same-origin',credentials:'omit',redirect:'error',
          cache:'no-store',headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(8000)});
        result=await response.json();
        if (response.ok && (!result.games || !(result.version>=version))) throw Error();
        result.credential=credential;
      }
    } catch {
      if (current!==monitor) return;
      throw Error(body?'Sem confirmação da alteração. Feche esta janela e atualize o painel antes de tentar de novo.'
        :'Sem sinal do painel. Os dados podem estar desatualizados.');
    }
    if (current!==monitor || !data || (!body && (!watching() || busy || dialog.open || control.editing()))) return;
    if (response.status===401) {
      leave();
      $('loginError').textContent='Sessão encerrada. Entre com seu PIN.';
      return;
    }
    if (!response.ok || !result.control) throw Error(result.error || 'Não foi possível consultar o controle do evento.');
    if (result.version<data.version) return;
    const revised=data.version!==result.version;
    const picks=revised ? null : captureChoices();
    if (!body && picks && document.activeElement.tagName==='SELECT') return;
    const previous=JSON.stringify([data.arenas,data.bindings,data.control,data.receiver]);
    const reviews=gameReviews();
    const {credential,...snapshot}=result;
    Object.assign(data,snapshot);
    if ($('monitorError')) $('monitorError').textContent='';
    if (revised) checkSync();
    const changed=previous!==JSON.stringify([data.arenas,data.bindings,data.control,data.receiver]);
    if (body || revised || reviews!==gameReviews() || (changed && (view==='live' || view==='playoffs'))) {
      const focused=document.activeElement;
      const field=['side','finish','playoff','bind-playoff','game','team','round','server','ct'].find(key=>focused.hasAttribute('data-'+key));
      render(picks);
      control.refreshSignals();
      if (!body && !focused.isConnected) {
        const target=field ? document.querySelector('[data-'+field+'="'+focused.getAttribute('data-'+field)+'"]') : $(focused.id);
        const fallback=$('manualSummary') || document.querySelector('[data-view="'+view+'"]');
        (target && !target.disabled ? target : fallback).focus({preventScroll:true});
      }
    }
    return {credential};
  }
  function liveMap(value) {
    const key = s => s.toLowerCase().replace(/^de_/,'').replaceAll(' ','').replace(/^dustii$/,'dust2');
    return mixMaps.pool.find(m => key(m)===key(value || '')) || '';
  }

  function liveHint(g,link) {
    if (link.status==='interrupted') return 'Recepção interrompida. Guarde o log do CS2 e confira a súmula.';
    if (link.rosterAuto) return 'Equipes identificadas pelos perfis Steam';
    // O último sinal pode ser do aquecimento ou até do jogo anterior na mesma arena.
    if (link.liveGate==='announcement') return 'Aguardando anúncio LIVE ou BOA SORTE do console';
    if (link.liveGate==='match') return 'Aguardando Match_Start do servidor';
    if (!link.liveGate && ['waiting','warmup','knife'].includes(link.status))
      return 'Início ainda não confirmado pelo receptor';
    if (!link.autoSide) return 'CT manual';
    if (link.identified) return 'CT identificado';
    const missing=[g.a,g.b].filter(id=>!data.control.captains[id]);
    if (missing.length) return (missing.length===2 ? 'Faltam os Steam IDs dos capitães' :
      'Falta o Steam ID do capitão do '+captain(missing[0]))+'. Confira em Capitães ou confirme o CT inicial.';
    const [a,b]=link.detected || [];
    if (a && b) return 'Capitães no mesmo lado. Confira o CT inicial.';
    if (a || b) return 'Aguardando '+captain(a ? g.b : g.a)+' ou confirmação do CT inicial';
    return 'Capitães não identificados. Confira os Steam IDs ou confirme o CT inicial.';
  }

  function arenaMonitor(arenas) {
    if (!data.control) return '';
    const games=data.games.concat(data.playoffs ? playoffMaps() : []);
    const five=data.title || data.teams.every(t=>t.players.length===5 && t.players.every(p=>p.steamUrl));
    const incomplete=data.teams.filter(t=>t.players.filter((p,i)=>p.steamUrl || (!i && data.control.captains[t.id])).length<(five?5:3));
    const pending=(data.bindings || []).filter(b=>b.status==='finished' && b.resultIssue);
    const row=a=>{
      const signal=data.control.servers.find(s=>s.id===a.id);
      const link=data.bindings?.find(b=>b.serverId===a.id && b.status!=='finished');
      const g=link && games.find(game=>game.id===link.gameId);
      const hint=g ? link.resultIssue || liveHint(g,link) : a.autoStatus || a.reason || 'Aguardando dados do CS2';
      const match=g && !link.resultIssue ? `<div class="arena-match">
        <strong>${name(g.a)} <span>${link.score ? text(link.score.join(' × ')) : '×'}</span> ${name(g.b)}</strong>
        <small>${g.series ? playoffLabel(g) : g.round+'ª rodada · Jogo '+g.id} · ${text(link.map || g.map)} · ${text(liveStatus[link.status])}</small>
      </div>` : '';
      const side=match && link.rosterAuto && link.ct!=null && link.status!=='interrupted' ? 'CT inicial '+name(link.ct===0 ? g.a : g.b) : '';
      return `<div class="arena-row">
        <div><strong>${text(a.name)}</strong>${signal ? '<small>'+text(control.health(signal))+'</small>' : ''}</div>
        ${match}
        <p class="${link?.resultIssue || signal?.error ? 'offline' : ''}">${side || text(hint)}</p>
      </div>`;
    };
    return `<p>Após o início oficial, o painel identifica o mapa e os times pelos perfis Steam. ${five ? 'O receptor aguarda os cinco titulares de cada equipe.' : 'São necessários 3 jogadores do mesmo time por lado.'}</p>
      ${incomplete.length ? `<p class="offline">Confira os perfis Steam em Equipes. Menos de ${five?5:3} cadastrados em ${incomplete.map(t=>name(t.id)).join(', ')}.</p>` : ''}
      ${arenas.length ? `<div id="arenaMonitor" aria-live="polite">${arenas.map(row).join('')}</div>`
        : '<p>Em Servidores, cadastre as arenas e gere um CFG para cada servidor do CS2.</p>'}
      ${pending.map(b=>`<p class="offline">Jogo ${b.gameId} · Súmula pendente. ${text(b.resultIssue)}</p>`).join('')}`;
  }

  function live(picks) {
    const arenas = data.arenas || [];
    const free = arenas.filter(a => a.available);
    const rows = data.games.filter(g => g.round===round).map(g => {
      const link = data.bindings?.find(b => b.gameId===g.id);
      const finished = link?.status==='finished' || !!g.score;
      return {g,link,finished,map:liveMap(finished ? g.map || link?.map : link?.map || g.map)};
    });
    const bound = rows.filter(r => r.link).length;
    const ended = rows.every(r => r.finished);
    const interrupted = rows.some(r => !r.finished && r.link && (!r.link.serverId || r.link.status==='interrupted'));
    const closed = rows.some(r => played(r.g));
    const locked = bound>0 || closed || free.length<rows.length || !data.control;
    const saved = rows.every(r => r.map===rows[0].map) ? rows[0].map : '';
    const individual = !saved && rows.every(r => r.map);
    const common = !locked && picks ? picks.map : saved;
    // Reserve primeiro as arenas da agenda, mesmo quando só o último jogo tem arena.
    const used = new Set();
    for (const row of rows) {
      const arena = row.g.arena.trim().toLocaleLowerCase('pt-BR');
      row.server = row.finished && row.g.arena ? undefined : row.link ? arenas.find(a => a.id===row.link.serverId)
        : free.find(a => !used.has(a.id) && a.name.toLocaleLowerCase('pt-BR')===arena);
      if (row.server) used.add(row.server.id);
    }
    for (const row of rows) {
      if (!row.server && !row.g.arena && !row.link && !bound && !closed) {
        row.server = free.find(a => !used.has(a.id));
        if (row.server) used.add(row.server.id);
      }
    }
    const badge = (id,score,side) => `<span class="live-team">${builder.badge(team(id))}<bdi>${text(captain(id))}</bdi>
      ${side ? '<small>'+text(side)+'</small>' : ''}${score!=null ? '<strong>'+text(score)+'</strong>' : ''}</span>`;
    const rowHtml = ({g,link,map,server}) => {
      const choice=!locked && picks?.rows.find(r=>Number(r.id)===g.id);
      if(choice) server=free.find(a=>a.id===choice.server);
      const status = g.score ? 'Encerrado' : link ? liveStatus[link.status] || 'Vinculado' : '';
      const selected=link ? link.ct ?? 'auto' : choice ? choice.ct : 'auto';
      const score=g.score || (!link?.resultIssue ? link?.score : null);
      const review=resultReview(g,link);
      const detected=link?.autoSide ? link.detected : null;
      const signal=data.control?.servers.find(s=>s.id===server?.id);
      return `<div class="live-game" role="group" aria-labelledby="game${g.id}">
        <div class="game-meta"><strong id="game${g.id}">Jogo ${g.id}</strong>
          <span data-map="${text(map)}">${text(common && common!=='keep' ? common : map || g.map || 'Sem mapa')}</span>
          ${status ? `<span>${status}</span>` : ''}
        </div>
        <div class="live-pair">${badge(g.a,score?.[0],detected?.[0])}${badge(g.b,score?.[1],detected?.[1])}</div>
        <label>Arena<select data-server="${g.id}" required ${locked ? 'disabled' : ''}>
          <option value="">${g.arena ? text(g.arena)+(bound || closed ? '' : ' · indisponível') : 'Selecionar'}</option>
          ${arenas.map(a => `<option value="${text(a.id)}" ${server===a ? 'selected' : ''} ${!a.available ? 'disabled' : ''}>${text(a.name)}</option>`).join('')}
        </select></label>
        <label>CT inicial<select data-ct="${g.id}" ${locked ? 'disabled' : ''}>
          <option value="auto" ${selected==='auto'?'selected':''}>Automático</option>
          ${[g.a,g.b].map((id,i) => `<option value="${i}" ${String(selected)===String(i) ? 'selected' : ''}>${text(captain(id))}</option>`).join('')}
        </select></label>
        ${review ? `<div class="live-tools">
          <p class="offline">${text(review)}</p>
          <button type="button" class="btn" data-game="${g.id}">Conferir súmula</button>
        </div>` : ''}
        ${link?.automatic && link.serverId && link.status!=='finished' && data.control ? `<div class="live-tools">
          <p>${signal ? text(control.health(signal)) : ''}${!link.resultIssue ? (signal ? ' · ' : '')+text(liveHint(g,link)) : ''}</p>
          <button type="button" class="btn" data-side="${g.id}">${link.ct==null?'Confirmar':'Corrigir'} CT</button>
          <button type="button" class="text-btn" data-finish="${g.id}">Encerrar mapa</button>
        </div>` : ''}
      </div>`;
    };
    const reason = !data.control ? 'Abra o painel no computador da organização com o serviço do evento atualizado.'
      : ended ? 'Confira os placares finais e as estatísticas em Jogos.'
      : interrupted ? 'Partida interrompida. Confira o sinal do servidor.'
      : bound===rows.length ? 'Se o jogo já começou e o painel ainda aguarda o início, guarde o log do CS2. Confirmar o CT só define os lados.'
      : bound ? 'Esta rodada já tem jogos vinculados.'
      : closed ? 'Esta rodada já tem placar ou estatísticas. Selecione uma rodada sem resultados.'
      : free.length<rows.length ? `${free.length} de ${rows.length} arenas disponíveis. Cadastre as arenas e gere os arquivos CFG em Servidores.`
      : '';
    const unavailable = bound || closed ? [] : arenas.filter(a => !a.available);
    return `<section aria-label="Transmissão das arenas">
      <div class="heading">
        <h2>Arenas ao vivo</h2>
        ${data.control?`<div class="buttons control-links">
          <button class="btn" id="servers">Servidores · ${data.control.servers.length}</button>
          <button class="btn" id="captains">Capitães</button>
        </div>`:''}
      </div>
      <p id="monitorError" role="alert"></p>
      ${localTest() ? '<p>Teste local · A recepção de logs das arenas e a publicação estão bloqueadas. Para testar uma partida, abra Jogos e preencha a súmula ou importe um log do CS2.</p>' :
        (data.receiver===false ? '<p class="offline">Receptor desligado. Ligue a recepção de logs na porta 8772 para acompanhar as arenas.</p>' : '')+arenaMonitor(arenas)}
      <details id="manualRound" ${$('manualRound')?.open ? 'open' : ''}>
      <summary id="manualSummary">Controles manuais da fase de pontos</summary>
      ${rounds()}
      <form id="bindRound">
        <div class="live-settings">
          <div id="liveArt">${mixMaps.art(common)}</div>
          <label>Mapa da rodada<select id="liveMap" required ${locked ? 'disabled' : ''}>
            ${individual ? '<option value="keep">Manter mapas dos jogos</option>' : '<option value="">Escolha um mapa</option>'}
            ${mixMaps.pool.map(m => `<option ${m===common ? 'selected' : ''}>${text(m)}</option>`).join('')}
          </select></label>
          <p>${text(data.title || 'BootCamp Natalino')} · MD1 · Sem atraso adicional</p>
        </div>
        ${rows.map(rowHtml).join('')}
        ${unavailable.map(a => `<p class="unavailable">${text(a.name)} · ${text(a.reason || 'Indisponível')}</p>`).join('')}
        <div class="bind-actions">
          <p id="bindHint" role="status">${localTest()?'As arenas estão desconectadas no teste local.':reason}</p>
          <button id="bindGames" class="btn gold" aria-describedby="bindHint" ${locked ? 'disabled' : ''}>${ended ? 'Rodada encerrada' : interrupted ? 'Rodada interrompida' : bound===rows.length ? 'Rodada vinculada' : 'Vincular os '+data.teams.length/2+' jogos'}</button>
        </div>
      </form>
      </details>
    </section>`;
  }

  function prepareRound() {
    const panel = $('bindRound'), choice = $('liveMap'), submit = $('bindGames');
    panel.onsubmit = event => event.preventDefault();
    if (choice.disabled) return;
    const rows = [...panel.querySelectorAll('.live-game')].map(row => ({
      server:row.querySelector('[data-server]'), ct:row.querySelector('[data-ct]'), map:row.querySelector('[data-map]')
    }));
    function update() {
      const servers = rows.map(r => r.server.value);
      const problem = !choice.value ? 'Escolha o mapa da rodada.'
        : servers.includes('') ? 'Selecione uma arena para cada jogo.'
        : new Set(servers).size!==rows.length ? 'Use uma arena diferente em cada jogo.' : '';
      submit.disabled = !!problem;
      const auto=rows.filter(r=>r.ct.value==='auto').map(r=>data.games.find(g=>g.id===Number(r.ct.dataset.ct)));
      const missing=auto.some(g=>!data.control.captains[g.a] || !data.control.captains[g.b]);
      $('bindHint').textContent = problem || (missing ? 'No vínculo manual sem os dois capitães cadastrados, confirme o CT inicial após a faca.'
        : auto.length ? 'No vínculo manual, o CT automático usa a conta Steam de cada capitão.'
        : 'Confira as arenas e os lados iniciais. O vínculo salva os mapas e as arenas na agenda.');
    }
    choice.onchange = () => {
      $('liveArt').innerHTML = mixMaps.art(choice.value);
      for (const {map} of rows) map.textContent = choice.value==='keep' ? map.dataset.map : choice.value || 'Sem mapa';
    };
    panel.onchange = update;
    panel.onsubmit = event => {
      event.preventDefault();
      if (submit.disabled || busy) return;
      request({action:'bindRound',version:data.version,round,games:rows.map(({server,ct,map}) => ({
        id:Number(server.dataset.server),serverId:server.value,ct:ct.value==='auto'?'auto':Number(ct.value),
        map:choice.value==='keep' ? map.dataset.map : choice.value
      }))});
    };
    update();
  }

  const seriesTitle = id => id===3 ? 'Grande final' : 'Semifinal '+id;
  const playoffLabel = g => seriesTitle(g.series)+' · Mapa '+g.index;
  const playoffTeam = id => '<bdi>'+text(captain(id))+'</bdi>';

  function playoffMap(g,format) {
    const link=automatic(g);
    const score=g.score || (!link?.resultIssue ? link?.score : null);
    const status=g.score ? 'Encerrado' : link ? liveStatus[link.status] || 'Vinculado'
      : g.available ? 'A disputar' : g.index>Math.ceil(format/2) ? 'Se necessário'
      : g.a && g.b ? 'Aguardando mapa anterior' : 'Aguardando equipes';
    const meta=[g.arena,status,resultReview(g,link)].filter(Boolean).join(' · ');
    const canBind=data.control && g.available && !fixed(g);
    return `<div class="playoff-map">
      <button class="fixture" data-playoff="${g.id}">
        ${mixMaps.art(g.map)}
        <span class="match">
          <span>Mapa ${g.index} · ${text(g.map || (g.score ? 'Sem mapa informado' : 'A definir'))}</span>
          <b>${score ? score.join(' × ') : ''}</b>
          <small>${text(meta)}</small>
        </span>
      </button>
      ${canBind ? '<button class="text-btn" data-bind-playoff="'+g.id+'">Vincular arena manualmente</button>' : ''}
      ${link?.serverId && link.status!=='finished' && data.control ? `<div class="buttons">
        <button class="btn" data-side="${g.id}">${link.ct==null?'Confirmar':'Corrigir'} CT</button>
        <button class="text-btn" data-finish="${g.id}">Encerrar mapa</button>
      </div>` : ''}
    </div>`;
  }

  function playoffs() {
    const p=data.playoffs;
    if (!p) return '<h2>Mata-mata</h2><p>Reinicie o servidor da organização com a versão atualizada do painel.</p>';
    const tie=p.tied || p.resolved;
    const status=!p.ready ? 'Os confrontos serão definidos após os '+data.games.length+' jogos da fase de pontos. Os mapas já podem ser escolhidos.'
      : p.tied ? 'Há posições empatadas na classificação. Confirme a ordem das equipes para definir as semifinais.'
      : p.champion ? '' : 'Os mapas vinculados salvam o placar válido ao terminar. Quem vencer a série avança automaticamente.';
    function series(s) {
      const slots=s.id===3 ? ['Vencedor da semifinal 1','Vencedor da semifinal 2']
        : [s.id+'º colocado',(5-s.id)+'º colocado'];
      return `<section class="playoff-series" data-series="${s.id}">
        <div class="heading"><h3>${seriesTitle(s.id)}</h3><span>MD${s.format}</span></div>
        ${[s.a,s.b].map((id,i)=>`<div class="series-team${id && id===s.winner?' won':''}">
          ${id ? `<span class="live-team">${builder.badge(team(id))}${playoffTeam(id)}</span>`
            : '<span>'+slots[i]+'</span>'}
          <strong>${id && s.a && s.b ? s.wins[i] : '—'}</strong>
        </div>`).join('')}
        <p>${s.winner ? 'Vencedor · '+playoffTeam(s.winner) : s.format===1 ? 'Mapa único' : 'Vence quem ganhar '+Math.ceil(s.format/2)+' mapas'}</p>
        ${s.games.map(g=>playoffMap(g,s.format)).join('')}
      </section>`;
    }
    return `<section id="playoffs">
      <div class="heading"><h2>Mata-mata</h2><div class="buttons">
        ${tie ? '<button class="btn" id="seeds">'+(p.resolved?'Rever desempate':'Definir desempate')+'</button>' : ''}
        <button class="btn" id="formats">Alterar formatos</button>
      </div></div>
      <p role="alert" id="monitorError"></p>
      ${p.champion ? '<h3 id="champion">Campeão · '+playoffTeam(p.champion)+'</h3>' : '<p>'+status+'</p>'}
      <div class="playoff-grid">${p.series.map(series).join('')}</div>
    </section>`;
  }

  function editFormats() {
    const choose=(label,key)=>`<label>${label}<select name="${key}">${[1,3,5].map(n=>
      `<option value="${n}" ${data.playoffs[key]===n ? 'selected' : ''}>MD${n} · ${n===1?'1 mapa':'até '+n+' mapas'}</option>`
    ).join('')}</select></label>`;
    edit('Formatos do mata-mata',`<div class="pair">${choose('Semifinais','semis')}${choose('Grande final','final')}</div>
      <p>As duas semifinais usam o mesmo formato. A série termina assim que uma equipe vence a maioria dos mapas.</p>`,
      ()=>({action:'formats',semis:Number(form.elements.semis.value),final:Number(form.elements.final.value)}));
    const update=()=>{
      const {semis,final}=readEdit();
      $('save').disabled=semis===data.playoffs.semis && final===data.playoffs.final;
    };
    form.elements.semis.onchange=form.elements.final.onchange=update;
    update();
  }

  function editSeeds() {
    const p=data.playoffs, rows=p.rawStandings || data.standings;
    const selects=rows.slice(0,4).map(({rank},i)=>{
      const choices=rows.filter(r=>r.rank===rank);
      const current=p.seeds[i] || (choices.length===1 ? choices[0].id : null);
      return `<label>${i+1}º colocado<select name="seed" required ${choices.length===1?'disabled':''}>
        <option value="">Selecionar equipe</option>
        ${choices.map(({id})=>`<option value="${id}" ${current===id?'selected':''}>${text([...new Set([captain(id),team(id).name])].join(' · '))}</option>`).join('')}
      </select></label>`;
    }).join('');
    edit('Desempate da classificação',`<p>Ordene apenas as equipes empatadas. O 1º enfrenta o 4º e o 2º enfrenta o 3º.</p>${selects}`,
      ()=>({action:'seeds',seeds:[...form.querySelectorAll('[name=seed]')].map(s=>Number(s.value))}), 'Confirmar ordem');
    form.elements.reason.required=true;
    $('reasonLabel').textContent='Motivo do desempate';
    const orders=[...form.querySelectorAll('[name=seed]')];
    for(const el of orders) el.onchange=()=>{
      for(const field of orders) field.setCustomValidity(field.value && orders.some(s=>s!==field && s.value===field.value)
        ? 'Escolha uma equipe diferente para cada posição.' : '');
    };
  }

  function bindPlayoff(g) {
    const options=data.arenas.filter(a=>a.available);
    const auto=data.control.captains[g.a] && data.control.captains[g.b];
    edit('Vincular arena · '+playoffLabel(g),`
      <strong>${playoffTeam(g.a)} × ${playoffTeam(g.b)}</strong>
      ${!options.length ? '<p>Sem arena disponível. Confira os servidores em Ao vivo e atualize o painel.</p>' : ''}
      ${localTest() ? '<p>Teste local · O receptor das arenas fica desligado.</p>' :
        data.receiver===false ? '<p class="offline">O receptor está desligado. O placar só chegará quando ele estiver ligado.</p>' : ''}
      <label>Servidor da arena<select name="serverId" required>
        <option value="">Selecionar arena</option>
        ${options.map(a=>`<option value="${text(a.id)}" ${a.name===g.arena?'selected':''}>${text(a.name)}</option>`).join('')}
      </select></label>
      <label>Mapa<select name="map" required><option value="">Selecionar mapa</option>
        ${mixMaps.pool.map(m=>`<option ${m===liveMap(g.map)?'selected':''}>${text(m)}</option>`).join('')}
      </select></label>
      <label>CT inicial<select name="ct" required>
        ${auto ? '<option value="auto">Automático</option>' : '<option value="">Selecionar equipe</option>'}
        ${[g.a,g.b].map((id,i)=>`<option value="${i}">${text(captain(id))}</option>`).join('')}
      </select></label>
      ${!auto ? '<p>No vínculo manual sem os capitães cadastrados, confirme o CT inicial após a faca.</p>' : ''}`,
    ()=>({action:'bindPlayoff',id:g.id,serverId:form.elements.serverId.value,map:form.elements.map.value,
      ct:form.elements.ct.value==='auto'?'auto':Number(form.elements.ct.value)}),'Vincular arena');
    $('save').disabled=!options.length;
  }

  function teams() {
    return `<section><div class="heading"><h2>Equipes e elencos</h2>
      ${data.games.some(fixed) ? '' : '<button class="btn" id="swapTeams">Trocar equipes na agenda</button>'}
      </div><p>Abra uma equipe para editar nicks e vincular os perfis da Steam.</p>
      ${data.teams.map(t => `<button class="club" data-team="${t.id}">
        <span class="live-team club-logo">${builder.badge(t)}</span><span><strong>${name(t.id)}</strong><small>${t.players.map(p => `<bdi>${text(p.nick)}</bdi>`).join(' · ') || 'Sem jogadores'}</small></span>
        <span>${t.players.length}/5<small>Steam · ${t.players.filter(p=>p.steamUrl).length} de ${t.players.length}</small></span></button>`).join('')}</section>`;
  }

  function ranking() {
    return `<section><div class="ac-tools">
      <h2>Jogadores</h2>
      <input id="playerQuery" type="search" placeholder="Buscar nick ou equipe" aria-label="Buscar nick ou equipe">
      ${EBCSAcervo.sortOptions('kills')}</div>
      <div id="playerResults"></div></section>`;
  }

  function filterPlayers() {
    const order=$('playerSort').value;
    const rows=EBCSAcervo.ranked(data.players || data.ranking,order,$('playerQuery').value,id=>team(id).name);
    const metric={kills:'Abates',firstKills:'FK',clutches:'Clutches',rating:'Rating',kd:'K/D',adr:'ADR'}[order];
    const ranked=rows.some(({player:p})=>Number.isFinite(p[order]));
    $('playerResults').innerHTML=`<p role="status">${!rows.length?'Nenhum jogador encontrado.':ranked?
      'Somente jogos encerrados. Empates dividem a posição. Traço indica dado ausente.':
      'Sem dados de '+metric+' para estes jogadores.'}</p>
      ${ranked?`<table aria-label="Ranking de ${metric}">
        <thead><tr><th>Pos.</th><th>Jogador</th><th>Equipe</th><th aria-sort="descending">${metric}</th></tr></thead>
        <tbody>${rows.map(({player:p,place})=>`<tr><td>${place}</td><th scope="row"><bdi>${text(p.nick)}</bdi></th>
          <td>${name(p.team)}</td><td><strong>${p[order]?.toLocaleString('pt-BR')??'—'}${order==='rating' && p.ratingEstimated?'*':''}</strong></td></tr>`).join('')}</tbody></table>
          ${order==='rating' && rows.some(({player:p})=>p.ratingEstimated)?'<p>* Rating estimado pela EBCS.</p>':''}`
      :rows.map(({player:p})=>`<p><bdi>${text(p.nick)}</bdi> · ${name(p.team)}</p>`).join('')}`;
  }

  function historyView() {
    return `<section><div class="heading"><h2>Histórico de alterações</h2>
      ${data.canUndo ? '<button class="btn" id="undo">Desfazer última edição</button>' : ''}</div>
      ${data.history.map(h => `<article class="record"><div><strong>${text(h.description)}</strong>
        <time>Versão ${h.version} · ${time.format(h.at)}</time></div>${h.reason ? `<p>${text(h.reason)}</p>` : ''}</article>`).join('') ||
        '<p>Nenhuma alteração registrada</p>'}
    </section>`;
  }

  function render(picks) {
    round=Math.min(round,data.teams.length-1);
    $('edition').textContent=data.title || 'BootCamp Natalino';
    $('editionInfo').textContent=[localTest()?'Teste local':'',data.date?.split('-').reverse().join('/'),'Glacon · Brasília',data.teams.length===4?'Quadrangular':'Sextangular'].filter(Boolean).join(' · ');
    const roundsLeft = $('standingsScroll')?.scrollLeft;
    document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view===view)));
    if (view==='archive') EBCSAcervo.mount($('view'),{key});
    else $('view').innerHTML = {games,live,playoffs,teams,ranking,history:historyView}[view](picks);
    if (view==='ranking') {
      $('playerSort').onchange=$('playerQuery').oninput=filterPlayers;
      filterPlayers();
    }
    if (roundsLeft && $('standingsScroll')) $('standingsScroll').scrollLeft = roundsLeft;
    if (view==='live') prepareRound();
    watchControl();
    $('stamp').textContent = 'Organização · Versão ' + data.version + ' · Horário de Brasília';
  }

  function edit(title, fields, read, submitLabel='Salvar') {
    $('title').textContent = title;
    $('fields').innerHTML = fields;
    form.elements.reason.value = '';
    form.elements.reason.required = false;
    $('reasonLabel').textContent = 'Motivo da alteração (opcional)';
    $('editError').textContent = '';
    $('save').disabled = false;
    $('save').textContent = submitLabel;
    readEdit = read;
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  function editTeam(t) {
    const used = data.games.concat(data.playoffs ? playoffMaps() : [])
      .filter(g=>[g.a,g.b].includes(t.id) && fixed(g));
    const slots = Array.from({length:5}, (_,i) => {
      const p = t.players[i];
      return `<div class="slot"><label>Jogador ${i+1}
        <input name="nick" maxlength="40" data-id="${text(p?.id)}" value="${text(p?.nick)}" placeholder="Adicionar nick"></label>
        <label>Perfil Steam
          <input name="steamUrl" aria-label="Perfil Steam do jogador ${i+1}" value="${text(p?.steamUrl)}"
            inputmode="url" maxlength="150" autocapitalize="none" spellcheck="false" placeholder="Link da Steam ou SteamID64"></label>
        <button class="btn" type="button" aria-label="Remover jogador ${i+1}">Remover</button></div>`;
    });
    edit('Editar equipe', `<label>Nome da equipe<input name="name" maxlength="40" required value="${text(t.name)}"></label>
      ${builder.logoPicker(t)}
      ${builder.finder}
      <p>Use o link da Steam (/id/apelido ou /profiles/número) para identificar o jogador mesmo se ele mudar de nick. Salvar a equipe atualiza as fotos. Links e fotos são públicos.</p>
      <p>Corrigir o nick mantém as estatísticas. Para substituir alguém, remova o jogador antes de preencher a vaga.</p>
      <div class="slots">${slots.join('')}</div>`, () => ({
        action:'team', id:t.id, name:form.elements.namedItem('name').value.trim(),
        logo:form.elements.logo.value,
        players:[...form.querySelectorAll('[name=nick]')].filter(input => input.value.trim())
          .map(input => ({id:input.dataset.id || undefined, nick:input.value.trim(),
            steamUrl:input.closest('.slot').querySelector('[name=steamUrl]').value.trim()}))
      }));
    const rows=Array.from(form.querySelectorAll('.slot'));
    const selected=rows.map(slot=>({steamUrl:slot.querySelector('[name=steamUrl]').value,nick:slot.querySelector('[name=nick]').value}));
    const finder=form.querySelector('.roster-search');
    const update=builder.directory(finder,selected,data.teams.filter(team=>team!==t).flatMap(team=>team.players),p=>{
      const slot=rows.find(row=>!row.querySelector('[name=nick]').value && !row.querySelector('[name=steamUrl]').value);
      if(!slot) {
        finder.querySelector('[data-search-info]').textContent='Remova um jogador para liberar uma vaga.';
        return;
      }
      const nick=slot.querySelector('[name=nick]'), steam=slot.querySelector('[name=steamUrl]');
      nick.value=p.nick;
      steam.value=p.steamUrl || '';
      nick.oninput();
      return steam;
    });
    rows.forEach((slot,i) => {
      const input = slot.querySelector('[name=nick]');
      const steam = slot.querySelector('[name=steamUrl]');
      const remove = slot.querySelector('button');
      const locked = !!(used.length && steam.value && input.dataset.id);
      steam.readOnly=locked;
      function validate() {
        selected[i]={nick:input.value,steamUrl:steam.value};
        remove.disabled = locked || (!input.value && !steam.value);
        steam.required = !!input.value.trim() && (!!data.title || !input.dataset.id);
        input.required = !!data.title;
        input.setCustomValidity(steam.value.trim() && !input.value.trim() ? 'Informe o nick deste jogador.' : '');
        update?.();
      }
      input.oninput = steam.oninput = validate;
      validate();
      remove.onclick = () => {
        input.value = input.dataset.id = steam.value = '';
        validate();
        input.focus();
      };
    });
  }

  function statistics(g, id) {
    return `<div><h3>${name(id)}</h3>${team(id).players.map(p => {
      const row = g.stats.find(s => s.id===p.id);
      return `<div class="stat-row" data-id="${text(p.id)}"><bdi>${text(p.nick)}</bdi>
        ${Object.entries(metrics).map(([field,label]) => `<label><span>${label}</span>
          <input type="number" inputmode="numeric" min="0" max="${field==='damage' ? 99999 : 999}" name="${field}"
            aria-label="${text(p.nick)} · ${label}" value="${row?.[field] ?? ''}"></label>`).join('')}</div>`;
    }).join('') || '<p>Adicione os jogadores em Equipes.</p>'}</div>`;
  }

  function reviewStats(rows) {
    const players = data.teams.flatMap(t=>t.players);
    const details = rows.map(row=>{
      const values = Object.entries(advanced).filter(([field])=>Number.isFinite(row[field]))
        .map(([field,label])=>`<span>${label} <strong>${row[field].toLocaleString('pt-BR')}</strong></span>`);
      const player = players.find(p=>p.id===row.id);
      return player && values.length ? `<p><bdi>${text(player.nick)}</bdi>${values.join('')}</p>` : '';
    }).join('');
    return details ? `<details class="review-stats"><summary>Dados avançados do servidor</summary>${details}</details>` : '';
  }

  function logSummary(g, preview) {
    const {stats,score,map,warnings=[]} = preview;
    const sides = [team(g.a),team(g.b)];
    const total = sides[0].players.length + sides[1].players.length;
    return `<h3 id="logHeading" tabindex="-1">Prévia · ${text(map)}</h3>
      <div class="log-score">${name(g.a)}<strong>${text(score.join(' × '))}</strong>${name(g.b)}</div>
      <p>${stats.length} de ${total} jogadores com dados.</p>
      ${warnings.map(note=>'<p class="danger">'+text(note)+'</p>').join('')}
      ${sides.map(t=>`<table>
        <caption>${name(t.id)}</caption>
        <thead><tr><th scope="col">Jogador</th>${Object.values(metrics).map(label=>'<th scope="col">'+label+'</th>').join('')}</tr></thead>
        <tbody>${t.players.map(p=>{
          const row=stats.find(s=>s.id===p.id);
          return `<tr><th scope="row"><bdi>${text(p.nick)}</bdi></th>${Object.keys(metrics).map(field=>'<td>'+text(row?.[field] ?? '—')+'</td>').join('')}</tr>`;
        }).join('')}</tbody></table>`).join('')}
      ${reviewStats(stats)}`;
  }

  // A prévia tem controles próprios. Voltar mantém a edição manual intacta.
  let logController;
  function closeLog() {
    logController?.abort();
    logController = null;
    $('logImport').replaceChildren();
    $('logImport').hidden = true;
    form.hidden = false;
  }

  function openLog(g) {
    const panel = $('logImport');
    const title = $('title').textContent;
    const version = data.version;
    form.hidden = true;
    $('title').textContent = 'Importar log do CS2';
    panel.innerHTML = `
      <p>${name(g.a)} × ${name(g.b)}${g.map?' · '+text(g.map):''}</p>
      <label>Arquivo .log de um mapa completo (até 12 MB)
        <input id="logFile" type="file" accept=".log">
      </label>
      <label>Quem começou de CT após a faca?
        <select id="logCT"><option value="auto">Detectar automaticamente</option>
          ${[g.a,g.b].map((id,i)=>'<option value="'+i+'">'+text(team(id).name)+'</option>').join('')}
        </select>
      </label>
      <p>Confira a prévia antes de confirmar. O painel usará os dados do arquivo e descartará alterações manuais ainda não salvas.</p>
      <div id="logPreview"></div>
      <p id="logError" role="alert" tabindex="-1"></p>
      <div class="buttons">
        <button class="btn gold" type="button" id="readLog" disabled>Analisar log</button>
        <button class="btn gold" type="button" id="confirmLog" hidden>Confirmar importação</button>
        <button class="btn" type="button" id="cancelLog">Cancelar</button>
      </div>`;
    panel.hidden = false;
    dialog.scrollTop = 0;
    const file = $('logFile'), ct = $('logCT'), read = $('readLog'), confirm = $('confirmLog');
    const preview = $('logPreview'), error = $('logError');
    $('cancelLog').onclick = () => {
      closeLog();
      $('title').textContent = title;
      $('openLog').focus();
    };
    file.onchange = ct.onchange = () => {
      confirm.hidden = true;
      confirm.onclick = null;
      preview.replaceChildren();
      const selected = file.files[0];
      error.textContent = !selected ? '' : !/\.log$/i.test(selected.name) || !selected.size
        ? 'Escolha um arquivo .log com dados do CS2.' : selected.size>12*1024*1024 ? 'O arquivo excede o limite de 12 MB.' : '';
      read.hidden = false;
      read.disabled = !selected || !!error.textContent;
    };
    read.onclick = async () => {
      const controller = logController = new AbortController();
      file.disabled = ct.disabled = read.disabled = true;
      read.textContent = 'Analisando…';
      error.textContent = '';
      try {
        const log = await file.files[0].text();
        if (controller.signal.aborted) return;
        const response = await fetch(api+'log', {
          method:'POST',mode:'same-origin',credentials:'omit',redirect:'error',cache:'no-store',
          headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
          body:JSON.stringify({id:g.id,version,log,ct:ct.value==='auto'?'auto':Number(ct.value)}),
          signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30000)])
        });
        const result = await response.json().catch(()=>null);
        if (controller.signal.aborted) return;
        if (response.status===401) {
          leave();
          $('loginError').textContent = 'Sessão encerrada. Entre com seu PIN.';
          return;
        }
        if (!response.ok || !result?.logToken) {
          error.textContent = result?.error || 'Não foi possível analisar o arquivo. Confira o log e a versão do painel.';
          return;
        }
        preview.innerHTML = logSummary(g,result);
        read.hidden = true;
        confirm.hidden = false;
        confirm.onclick = () => request({action:'importLog',id:g.id,version,logToken:result.logToken});
        $('logHeading').focus();
      } catch {
        if (!controller.signal.aborted) error.textContent = 'Não foi possível ler o log. Confira o arquivo e a conexão com o painel.';
      } finally {
        file.disabled = ct.disabled = read.disabled = false;
        read.textContent = 'Analisar log';
        if (error.textContent) error.focus();
      }
    };
    file.focus();
  }

  function editGame(g) {
    const link = automatic(g);
    const active = link && link.status!=='finished';
    const report = !active && !link?.resultIssue && link?.stats?.length ? link.stats : [];
    const useReport = report.length>0 && !g.stats.length;
    const hasBasicStats = row => Object.keys(metrics).some(field=>row[field]!=null);
    let saved = g.stats;
    const playoff = !!g.series;
    const side = (id,field,idx) => `<label data-team-id="${id}">${playoff ? playoffTeam(id) : name(id)}
      <input name="${field}" type="number" min="0" max="${playoff?999:13}" inputmode="numeric" placeholder="—" value="${g.score?.[idx] ?? ''}"></label>`;
    const settings = `
      ${link?.resultIssue ? '<p class="offline">'+text(link.resultIssue)+'</p>' : ''}
      ${active ? '<p>Partida vinculada. Mapa e arena podem ser corrigidos após o encerramento no Live Control.</p>' : ''}
      <div class="pair"><label>Mapa<input name="map" list="maps" maxlength="40" value="${text(g.map)}" ${active ? 'readonly' : ''}></label>
        <label>Arena<input name="arena" maxlength="40" value="${text(g.arena)}" ${active ? 'readonly' : ''}></label></div>
      <datalist id="maps">${mixMaps.pool.map(m => `<option value="${text(m)}"></option>`).join('')}</datalist>`;
    const config = ()=>({map:form.elements.map.value.trim(), arena:form.elements.arena.value.trim()});
    if (playoff && !g.available) {
      edit(playoffLabel(g),`${settings}<p>O placar e os frags ficam disponíveis quando as equipes estiverem definidas e os mapas anteriores forem concluídos.</p>`,
        ()=>({action:'playoff',id:g.id,...config(),score:null,stats:[]}));
      return;
    }
    edit(playoff ? playoffLabel(g) : 'Editar jogo · ' + g.round + 'ª rodada', `<div class="score-edit">${side(g.a,'scoreA',0)}${side(g.b,'scoreB',1)}</div>
      <p>${playoff ? 'Informe o placar final do mapa, incluindo prorrogações. Não há empate no mata-mata.'
        : 'Vitória com 13 rounds contra até 11, ou empate em 12 a 12.'} Sem placar, as estatísticas ficam salvas fora do ranking.</p>
      <div class="score-actions">
        ${playoff ? '' : '<button type="button" id="invert" '+(link ? 'disabled' : '')+'>Inverter lados</button>'}
        <button type="button" id="clearScore" class="danger">Limpar placar</button>
      </div>
      ${settings}
      ${data.control ? '<button type="button" id="openLog" class="btn">Importar log do CS2</button>' : ''}
      ${report.length ? `<label class="import-stats"><input type="checkbox" id="importStats" ${useReport?'checked':''}>
        Importar estatísticas do servidor · ${report.length} de ${team(g.a).players.length+team(g.b).players.length} jogadores</label>
        <p>Confira o placar e os dados abaixo. A importação preenche campos vazios e inclui as estatísticas avançadas dos perfis Steam vinculados.</p>`
        : link && !active ? '<p>Sem estatísticas para importar. Confira os vínculos da Steam em Equipes, o mapa e os lados da partida.</p>' : ''}
      <details id="stats"><summary>Estatísticas individuais</summary>
        <p>K, D e A indicam abates, mortes e assistências. HS conta abates na cabeça. Sem importar, apagar todos os valores de uma linha preenchida remove também os dados avançados do jogador.</p>
        ${statistics(g,g.a)}${statistics(g,g.b)}
        <section id="reviewStats">${reviewStats(g.stats)}</section>
        ${g.stats.length ? '<button type="button" id="clearStats" class="danger">Limpar estatísticas do jogo</button>' : ''}
      </details>`, () => {
        const sides = [...form.querySelectorAll('[data-team-id]')];
        const score = sides.map(label => number(label.querySelector('input')));
        const importStats = !!$('importStats')?.checked;
        const source = importStats ? report : saved;
        const stats = [...form.querySelectorAll('.stat-row')].map(row => {
          const entry = {id:row.dataset.id};
          for (const input of row.querySelectorAll('input')) entry[input.name] = number(input);
          return entry;
        }).filter(row => hasBasicStats(row) || source.some(s=>s.id===row.id && (importStats || !hasBasicStats(s))));
        const result={id:g.id,...config(),score:score.every(n => n===null) ? null : score,stats,importStats};
        if (playoff) return {action:'playoff',...result};
        return {action:'game',...result,round:g.round,a:Number(sides[0].dataset.teamId),b:Number(sides[1].dataset.teamId)};
      });
    if ($('openLog')) $('openLog').onclick = () => openLog(g);
    if (report.length) {
      const toggle = $('importStats');
      const fill = (input,value) => {
        if (toggle.checked && !input.value && value!=null) {
          input.value = value;
          input.dataset.imported = 'true';
          input.oninput = () => delete input.dataset.imported;
        } else if (!toggle.checked && input.dataset.imported) {
          input.value = '';
          delete input.dataset.imported;
        }
      };
      toggle.onchange = () => {
        fill(form.elements.scoreA,link.score?.[0]);
        fill(form.elements.scoreB,link.score?.[1]);
        for (const row of form.querySelectorAll('.stat-row')) {
          const entry = report.find(p=>p.id===row.dataset.id);
          if (entry) for (const field of row.querySelectorAll('input')) fill(field,entry[field.name]);
        }
        $('reviewStats').innerHTML = reviewStats(toggle.checked ? report : saved);
      };
      toggle.onchange();
    }
    if ($('clearStats')) $('clearStats').onclick = () => {
      saved = [];
      if ($('importStats')) $('importStats').checked = false;
      for (const input of form.querySelectorAll('.stat-row input')) input.value = '';
      $('reviewStats').replaceChildren();
      $('clearStats').hidden = true;
      $('stats').querySelector('summary').focus();
    };
    if (!playoff) $('invert').onclick = () => {
      const sides = form.querySelector('.score-edit');
      sides.append(sides.firstElementChild);
      $('stats').append($('stats').querySelector('div'));
    };
    $('clearScore').onclick = () => {
      form.elements.scoreA.value = form.elements.scoreB.value = '';
      form.querySelector('.score-edit input').focus();
    };
  }

  function openRounds() {
    return roundsList().filter(n => !data.games.some(g => g.round===n && fixed(g)));
  }

  function editMaps() {
    const available = openRounds();
    const initial = roundsList().map(roundMap);
    const rows = initial.map((map,i) => {
      const n = i+1;
      const locked = !available.includes(n);
      const keep = map!=='' && !mixMaps.pool.includes(map);
      const arrow = up => `<button type="button" class="btn" data-map-${up ? 'up' : 'down'}="${n}"
        aria-label="${up ? 'Subir' : 'Descer'} mapa da ${n}ª rodada" disabled>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="${up ? 'M12 20V4m-7 7 7-7 7 7' : 'M12 4v16m-7-7 7 7 7-7'}"/></svg>
      </button>`;
      return `<div class="map-row">
        <label for="map${n}">${n}ª rodada${locked ? ' · Bloqueada' : ''}</label>
        <select id="map${n}" name="roundMap" data-map-round="${n}" ${locked ? 'disabled' : ''}>
          ${keep ? '<option value="keep">'+(map===null ? 'Manter mapas dos jogos' : 'Manter '+text(map))+'</option>' : ''}
          <option value="">Sem mapa</option>
          ${mixMaps.pool.map(m => `<option ${map===m ? 'selected' : ''}>${text(m)}</option>`).join('')}
        </select>
        ${arrow(true)}${arrow(false)}
      </div>`;
    });
    edit('Mapas das rodadas', `<p>A agenda é uma previsão. O receptor salva o mapa disputado. As setas trocam os mapas de rodadas vizinhas.</p>
      <button type="button" class="btn" id="drawMaps" ${available.length?'':'disabled'}>Sortear mapas</button>
      <div id="mapOrder">${rows.join('')}</div>
      ${available.length<initial.length ? '<p>Rodadas com vínculos, resultados ou estatísticas ficam bloqueadas aqui. Corrija o mapa no próprio jogo após o encerramento.</p>' : ''}
      <p id="mapStatus" role="status"></p>`, () => ({action:'maps', maps:selects.map((s,i) =>
        s.disabled || s.value==='keep' || s.value===initial[i] ? null : s.value)}));
    const selects = Array.from(form.querySelectorAll('[data-map-round]'));
    const movable = s => s && !s.disabled && s.value!=='keep';
    const moves = Array.from($('mapOrder').querySelectorAll('button'), button => {
      const i = Number(button.dataset.mapUp || button.dataset.mapDown)-1;
      const j = i+(button.dataset.mapUp ? -1 : 1);
      button.onclick = () => {
        [selects[i].value,selects[j].value] = [selects[j].value,selects[i].value];
        update();
        selects[j].focus();
        $('mapStatus').textContent = 'Mapas trocados entre a '+(i+1)+'ª e a '+(j+1)+'ª rodada.';
      };
      return {button,i,j};
    });
    function update() {
      for (const {button,i,j} of moves) {
        button.disabled = !movable(selects[i]) || !movable(selects[j]) || selects[i].value===selects[j].value;
      }
      $('save').disabled = !readEdit().maps.some(m => m!==null);
    }
    $('drawMaps').onclick = () => {
      builder.drawMaps(selects);
      update();
      $('mapStatus').textContent='Mapas sorteados para as rodadas livres. Selecione Salvar para confirmar.';
    };
    $('mapOrder').onchange = () => {
      $('mapStatus').textContent = '';
      update();
    };
    update();
  }

  function swap(byTeam) {
    const options = byTeam ? data.teams : openRounds().map(id => ({id, name:id+'ª rodada'}));
    const select = (field,idx) => `<select name="${field}">${options.map((o,i) =>
      `<option value="${o.id}" ${idx===i ? 'selected' : ''}>${text(o.name)}</option>`).join('')}</select>`;
    edit(byTeam ? 'Trocar equipes na agenda' : 'Trocar rodadas', `<p>${byTeam
      ? 'As duas equipes trocam de posição em todas as rodadas. Os elencos permanecem iguais.'
      : 'Todos os confrontos das duas rodadas trocam de ordem. Só aparecem rodadas sem placares ou estatísticas.'}</p>
      <div class="pair"><label>Trocar${select('first',0)}</label><label>Por${select('second',1)}</label></div>
      ${byTeam ? '<div id="preview" aria-live="polite" aria-atomic="true"></div>' : ''}`,
      () => ({action:byTeam ? 'swapTeams' : 'swap', first:Number(form.elements.first.value), second:Number(form.elements.second.value)}));
    if (!byTeam) return;
    function preview() {
      const {first,second} = readEdit();
      const after = id => name(id===first ? second : id===second ? first : id);
      $('preview').innerHTML = first===second ? '<p>Escolha duas equipes diferentes.</p>' :
        `<strong>Prévia da ${round}ª rodada</strong>` + data.games.filter(g => g.round===round)
          .map(g => `<div>${after(g.a)}<span>×</span>${after(g.b)}</div>`).join('');
    }
    form.elements.first.onchange = form.elements.second.onchange = preview;
    preview();
  }

  $('destination').textContent = 'Servidor · ' + location.origin;
  const staticSite = location.protocol==='file:' || location.hostname.endsWith('.github.io');
  if (staticSite) {
    $('destination').textContent = 'Abra o painel pelo servidor Live da organização para entrar.';
    $('secret').disabled = $('enter').disabled = true;
  }
  $('login').onsubmit = event => {
    event.preventDefault();
    if (busy || staticSite) return;
    const pin = $('secret').value.trim();
    $('secret').value = '';
    if (!/^[0-9]{4}$/.test(pin)) {
      $('loginError').textContent = 'Informe os quatro dígitos do PIN.';
      $('secret').focus();
      return;
    }
    request(undefined,pin);
  };
  $('newCompetition').onclick = builder.open;
  $('refresh').onclick = () => request();
  $('exit').onclick = leave;
  window.addEventListener('pagehide', leave);
  dialog.oncancel = event => {
    if (busy || !$('logImport').hidden) event.preventDefault();
    if (!busy && !$('logImport').hidden) $('cancelLog').click();
  };
  $('cancel').onclick = () => dialog.close();
  form.addEventListener('invalid', event => {
    const section = event.target.closest('details');
    if (section) section.open = true;
  }, true);
  form.onsubmit = event => {
    event.preventDefault();
    for (const row of form.querySelectorAll('.stat-row')) {
      const kills = number(row.querySelector('[name=kills]'));
      const hs = row.querySelector('[name=hs]');
      if (kills !== null && number(hs) > kills) {
        $('stats').open = true;
        $('editError').textContent = 'HS não pode superar os abates de ' + row.querySelector('bdi').textContent + '.';
        hs.focus();
        return;
      }
    }
    const body=readEdit();
    if(body) request({...body, version:data.version, reason:form.elements.reason.value.trim()});
  };
  $('workspace').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || busy) return;
    const d = button.dataset;
    $('message').textContent = '';
    if (d.view || d.round) $('error').textContent = '';
    if (d.view) {
      view = d.view;
      render();
    } else if (d.round) {
      round = Number(d.round);
      render();
      document.querySelector('[data-round="' + round + '"]').focus({preventScroll:true});
    } else if (d.team) editTeam(team(Number(d.team)));
    else if (d.game) editGame(data.games.find(g => g.id===Number(d.game)));
    else if (button.id==='formats') editFormats();
    else if (button.id==='seeds') editSeeds();
    else if (d.playoff) editGame(playoffMaps().find(g=>g.id===Number(d.playoff)));
    else if (d.bindPlayoff) bindPlayoff(playoffMaps().find(g=>g.id===Number(d.bindPlayoff)));
    else if(button.id==='captains' || button.id==='servers' || d.side || d.finish) control.open(button);
    else if (button.id==='roundMaps') editMaps();
    else if (button.id==='swap' || button.id==='swapTeams') swap(button.id==='swapTeams');
    else if (button.id==='undo') edit('Desfazer esta edição?',
      `<strong>${text(data.undoDescription)}</strong>
      <p>O painel voltará ao estado anterior a essa alteração. O histórico será preservado.</p>`,
      () => ({action:'undo'}), 'Desfazer');
  });
})();
