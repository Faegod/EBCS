(() => {
  'use strict';
  if (!EBCSAcesso.admin()) return;
  document.getElementById('conteudo').hidden = false;
  const {status, modes, date, request, origin, mapId, original, api} = EBCSLive;
  const $ = id => document.getElementById(id);
  const workspace = document.querySelector('.workspace');
  const params = new URLSearchParams(location.search);
  const server = $('server').elements, bind = $('bind').elements, link = $('link').elements;
  if (original) {
    $('public').removeAttribute('target');
    bind.fixture.closest('label').hidden = true;
  }
  if (origin) {
    $('destination').textContent = 'Confira o destino da chave antes de entrar. API em ' + origin;
  } else {
    $('login').hidden = true;
    $('missing-api').hidden = false;
  }
  let key, data, selected, timer, busy = false, revision = 0;
  const current = () => data.servers.find(s => s.id === selected);
  const match = () => data.matches.find(m => m.id === current()?.matchId);
  const label = m => m.teams.map(t => t.name).join(' × ');
  const message = value => $('message').textContent = value;
  const clearCommands = () => {
    $('generated').hidden = true;
    $('commands').value = $('remove').textContent = '';
  };
  const addChoices = (el, choices) => {
    const signature = JSON.stringify(choices);
    if (signature === el.dataset.options) return;
    const value = el.value;
    el.replaceChildren(...choices.map(([text,id]) => new Option(text,id)));
    if (value && choices.some(([,id]) => String(id) === value)) el.value = value;
    el.dataset.options = signature;
  };

  function health(s) {
    if (s.error) return 'Erro de processamento';
    if (s.mode === 'replay') {
      const r = data.matches.find(m => m.id === s.matchId)?.replay;
      if (!r?.total) return 'Aguardando arquivo .log';
      if (r.position === r.total) return 'Fim do arquivo';
      return r.playing ? 'Reproduzindo arquivo' : 'Replay parado';
    }
    if (!s.active) return 'Integração desativada';
    if (!s.hasToken) return 'Sem credencial ativa';
    if (!s.lastAt) return 'Aguardando conexão';
    return s.stale ? 'Sem comunicação recente' : 'Recebendo dados';
  }

  function monitor() {
    const ids = JSON.stringify(data.servers.map(s => s.id));
    if ($('servers').dataset.ids !== ids) {
      $('servers').replaceChildren(...data.servers.map(s => {
        const button = document.createElement('button');
        button.className = 'fixture';
        button.onclick = () => choose(s.id);
        button.innerHTML = '<strong></strong><small></small><span></span>';
        return button;
      }));
      $('servers').dataset.ids = ids;
    }
    data.servers.forEach((s,i) => {
      const m = data.matches.find(game => game.id === s.matchId);
      const button = $('servers').children[i];
      button.setAttribute('aria-pressed', String(selected === s.id));
      button.children[0].textContent = s.name;
      button.children[1].textContent = health(s);
      button.children[2].textContent = m ? `${modes[m.mode]} · ${status[m.status]} · ${m.score.join(' × ')}` : 'Sem partida';
    });
    const s = current();
    if (!s) return;
    const m = match();
    $('heading').textContent = m ? `${label(m)} · ${m.score.join(' × ')}` : s.name;
    $('health').textContent = [s.name,health(s),modes[m?.mode],status[m?.status],m?.map,
      m ? 'Série ' + m.series.join(' × ') : '',date(s.lastAt)].filter(Boolean).join(' · ');
    $('issue').textContent = s.error || (s.mode !== 'replay' && s.stale ? 'A falta de eventos não confirma que o servidor está desligado.' : '');
    $('match-actions').hidden = !m;
    $('public').hidden = m?.mode === 'sandbox';
    $('public').href = 'placar.html?' + (original ? 'modo=original&' : '') + 'id=' + encodeURIComponent(m?.id);
    $('finish').hidden = !m || m.status === 'finished';
    $('interrupt').hidden = $('finish').hidden || m.status === 'interrupted';
    $('resume').hidden = m?.status !== 'interrupted';
    $('token-status').textContent = s.hasToken
      ? 'Credencial emitida. Para recuperar os comandos perdidos, gere uma nova e substitua a URL no CS2.'
      : 'Sem credencial. Confira a origem da API no cadastro antes de gerar a configuração.';
    $('rotate').textContent = s.hasToken ? 'Regenerar credencial' : 'Gerar credencial';
    $('revoke').hidden = !s.hasToken;
    if (!s.hasToken) clearCommands();
    const lines = s.logs.map(l => `${date(l.at)} · ${l.error || ''}\n${l.text}`).join('\n\n');
    if ($('logs').textContent !== lines) $('logs').textContent = lines;
    $('latest').textContent = s.logs.length ? 'Último evento · ' + date(s.logs[0].at) : 'Nenhum evento registrado';
    addChoices(bind.existing, [['Criar a partir da agenda ou preencher manualmente',''],
      ...data.matches.filter(x => !x.serverId).map(x =>
        [`${modes[x.mode]} · ${x.championship} · ${x.reference} · ${label(x)} · ${status[x.status]}`, x.id])]);
    bind.existing.onchange();
    for (const [el,items] of [[$('teams'),data.matches.flatMap(x => x.teams.map(t => t.name))],
      [$('championships'),data.matches.map(x => x.championship)]]) {
      addChoices(el,[...new Set(items)].map(name => [name,name]));
    }
    $('next').hidden = !(m?.status === 'finished' && Math.max(...m.series) < Math.ceil(m.format/2) && m.maps.length < m.format);
    if (m) addChoices($('next').elements.ct, m.teams.map((t,i) => [t.name,i]));
    $('replay').hidden = m?.mode !== 'replay';
    if (m?.mode === 'replay') {
      const r = m.replay;
      $('progress').textContent = r?.total ? `${r.playing ? 'Reproduzindo':'Parado'} · ${r.position} de ${r.total} eventos` : 'Importe um arquivo para começar';
      $('speed').value = (r?.speed || 1) + 'x';
      for (const button of document.querySelectorAll('[data-command],#speed')) button.disabled = !r?.total;
    }
    $('participants').hidden = !m;
    if (!m) return;
    const roster = m.players.map(p => {
      const registered = data.players.find(x => x.playerId === p.playerId);
      const stats = [['K',p.kills],['A',p.assists],['D',p.deaths],['K/D',p.kd],['ADR',p.adr],['HS',p.hs],
        ['HS%',p.hsPct],['Dano',p.damage],['Utilitários',p.utility],['MVPs',p.mvps],['3K',p.k3],['4K',p.k4],['Aces',p.k5]];
      return [p.nick, m.teams[p.team]?.name, p.side, p.id, registered && 'EBCS · '+registered.nick]
        .filter(Boolean).join(' · ') + '\n' + stats.map(([name,value]) => name+' '+(value ?? '—')).join(' · ');
    }).join('\n\n') || 'Aguardando jogadores';
    if ($('roster').textContent !== roster) $('roster').textContent = roster;
    const provisional = m.players.filter(p => !p.steamId || !data.players.some(x => x.steamId === p.steamId));
    $('link').hidden = !provisional.length || !data.players.length;
    const old = link.identity.dataset.options;
    addChoices(link.identity, provisional.map(p => [`${p.nick} · ${p.side || '—'} · ${p.id}`, p.id]));
    addChoices(link.playerId,[['Sem associação',''],...data.players.map(p => [`${p.nick} · #${p.playerId}`,p.playerId])]);
    if (old !== link.identity.dataset.options) link.identity.onchange();
  }

  link.identity.onchange = () => {
    link.playerId.value = match()?.players.find(p => p.id === link.identity.value)?.playerId ?? '';
  };
  bind.existing.onchange = () => {
    $('new-match').hidden = !!bind.existing.value;
    for (const input of $('new-match').querySelectorAll('input, select')) input.disabled = !!bind.existing.value;
  };

  function choose(id) {
    clearCommands();
    message('');
    selected = id;
    const s = current();
    $('summary').hidden = $('bound').hidden = $('delete').hidden = !s;
    $('registration').open = !s;
    $('setup').open = !!s && !s.hasToken && match()?.mode !== 'replay';
    $('binding').open = !!s && !s.matchId;
    $('participants').open = false;
    $('server').reset();
    $('bind').reset();
    $('import').reset();
    $('next').reset();
    for (const field of ['name','ip','organization','description','port','baseUrl']) {
      server[field].value = s?.[field] ?? (field === 'baseUrl' ? origin : '');
    }
    server.active.checked = s?.active ?? true;
    monitor();
    if (!original && params.has('size')) {
      bind.fixture.value = params.get('size') + '-1-1';
      bind.fixture.onchange();
    }
    (s ? $('heading') : server.name).focus({preventScroll:innerWidth >= 900});
  }

  const fixtures = new Map();
  for (const count of original ? [] : [4,6]) {
    const championship = count === 4 ? 'Quadrangular' : 'Sextangular';
    const local = Number(params.get('size')) === count;
    const edition = local && Number(params.get('edition'));
    const maps = local && params.get('maps')?.split(',');
    mixMaps.rounds(count).forEach((round,i) => round.forEach(([a,b],j) => {
      const team = n => 'Time ' + String(n+1).padStart(2,'0');
      const reference = `${i+1}ª rodada · ${team(a)} × ${team(b)}`;
      fixtures.set(`${count}-${i+1}-${j+1}`, {championship:championship + (edition ? ' · ' + edition : ''),
        reference,a:team(a),b:team(b),map:mixMaps.pool.includes(maps?.[i]) ? mapId(maps[i]) : ''});
    }));
  }
  addChoices(bind.fixture, [['Preencher manualmente',''],...[...fixtures].map(([id,f]) =>
    [f.championship + ' · ' + f.reference + (f.map ? ' · ' + f.map : ''),id])]);
  addChoices($('maps'),mixMaps.pool.map(name => [name,mapId(name)]));
  bind.fixture.onchange = () => {
    const f = fixtures.get(bind.fixture.value);
    if (f) for (const [name,value] of Object.entries(f)) bind[name].value = value;
  };

  async function refresh(selectId) {
    const seq = ++revision;
    clearTimeout(timer);
    try {
      const result = await request(key);
      if (seq !== revision) return;
      const first = !data;
      data = result;
      $('login').hidden = true;
      $('exit').hidden = workspace.hidden = false;
      $('connection').textContent = '';
      if (first || selectId !== undefined || (selected && !current())) choose(selectId || data.servers[0]?.id);
      else monitor();
    } catch (error) {
      if (seq !== revision) return;
      if (error.code === 401 || error.code === 403) {
        if (data) return location.reload();
        key = '';
        $('secret').focus();
        $('connection').textContent = 'Chave inválida. Confira o acesso da organização.';
      } else {
        $('connection').textContent = 'Falha ao consultar a API. ' + (data ? 'Tentando reconectar…' : 'Confira o endereço e tente novamente.');
      }
    } finally {
      if (seq === revision && data) timer = setTimeout(refresh, 1500);
    }
  }
  $('login').onsubmit = async e => {
    e.preventDefault();
    key = $('secret').value.trim();
    $('secret').value = '';
    if (key) await refresh();
  };
  $('login').hidden = !origin;
  if (origin === location.origin && ['localhost','127.0.0.1'].includes(location.hostname)) {
    key = sessionStorage.getItem('ebcs.controle.local');
    if (key) refresh();
  }
  $('exit').onclick = () => {
    sessionStorage.removeItem('ebcs.controle.local');
    location.reload();
  };
  $('new').onclick = () => choose();
  window.addEventListener('pagehide', () => {clearCommands(); key = '';});
  window.addEventListener('pageshow', e => {if (e.persisted) location.reload();});

  async function send(action, fields, done, success = 'Alterações salvas') {
    if (busy) return;
    busy = true;
    clearTimeout(timer);
    revision++;
    const focus = document.activeElement;
    workspace.inert = true;
    message('Salvando…');
    try {
      const result = await request(key,{action,...fields});
      const reselect = action === 'server' ? result.id || selected : action === 'delete' ? null : undefined;
      if (action === 'rotate') done(result);
      await refresh(reselect);
      if (action !== 'rotate') done?.(result);
      message(success);
    } catch (error) {
      message(error.code ? error.message : 'Falha de comunicação. Confira o estado do servidor antes de tentar novamente.');
      timer = setTimeout(refresh, 1500);
    } finally {
      workspace.inert = false;
      busy = false;
      if (focus?.isConnected && focus.offsetWidth) focus.focus({preventScroll:true});
      else if (selected) $('heading').focus();
    }
  }

  $('server').onsubmit = e => {
    e.preventDefault();
    send('server',{...Object.fromEntries(new FormData(e.target)),id:selected,port:+server.port.value,active:server.active.checked});
  };
  $('delete').onclick = () => {
    if (confirm('Excluir este servidor e invalidar a credencial?')) send('delete',{id:selected});
  };
  $('revoke').onclick = () => {
    if (confirm('Revogar a credencial agora?')) send('revoke',{id:selected},clearCommands);
  };
  $('rotate').onclick = () => {
    const s = current();
    if (s.hasToken && !confirm('Invalidar a credencial anterior e gerar uma nova?')) return;
    if (!confirm('Confirme a origem da API antes de instalar o receptor no CS2.\n' + s.baseUrl)) return;
    send('rotate',{id:selected},({token}) => {
      const url = s.baseUrl + api + '/cs2/ingest/' + token;
      $('commands').value = `log on\nlogaddress_add_http "${url}"\nlogaddress_list_http`;
      $('remove').textContent = `logaddress_del_http "${url}"`;
      $('generated').hidden = false;
    },'Credencial gerada. Guarde os comandos antes de sair.');
  };
  $('hide').onclick = clearCommands;
  $('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('commands').value);
      message('Comandos copiados');
    } catch {
      $('commands').select();
      message('Use Ctrl+C para copiar os comandos selecionados');
    }
  };
  $('download').onclick = () => {
    const a = document.createElement('a');
    a.download = 'ebcs_live.cfg';
    a.href = URL.createObjectURL(new Blob([$('commands').value+'\n'],{type:'text/plain'}));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href),1000);
  };
  $('bind').onsubmit = e => {
    e.preventDefault();
    if (match() && !confirm('Substituir o vínculo atual deste servidor?')) return;
    const fields = bind.existing.value ? {id:bind.existing.value} : {
      championship:bind.championship.value,reference:bind.reference.value,mode:bind.mode.value,
      teams:[{name:bind.a.value,logo:bind.logoA.value},{name:bind.b.value,logo:bind.logoB.value}],
      delay:+bind.delay.value,map:bind.map.value,ct:+bind.ct.value,format:+bind.format.value.slice(2)
    };
    send('bind',{serverId:selected,...fields},() => {
      $('binding').open = false;
      $('setup').open = !current().hasToken && match()?.mode !== 'replay';
      $('heading').scrollIntoView({block:'center'});
    },'Partida vinculada');
  };
  for (const action of ['finish','interrupt']) $(action).onclick = () => {
    if (confirm(action === 'finish' ? 'Encerrar este mapa com o placar atual?' : 'Interromper esta partida?')) send(action,{id:match().id});
  };
  $('resume').onclick = () => send('resume',{id:match().id});
  $('detach').onclick = () => {
    if (confirm('Liberar esta partida para outro servidor? O placar será preservado e a partida em andamento ficará interrompida.'))
      send('detach',{id:selected},() => {$('binding').open = true;},'Servidor desvinculado');
  };
  $('next').onsubmit = e => {
    e.preventDefault();
    const f = e.target.elements;
    send('next',{id:match().id,map:f.map.value,ct:+f.ct.value},() => e.target.reset());
  };
  $('link').onsubmit = e => {
    e.preventDefault();
    send('link',{id:match().id,identity:link.identity.value,playerId:link.playerId.value ? Number(link.playerId.value) : null});
  };
  $('import').onsubmit = async e => {
    e.preventDefault();
    const file = e.target.querySelector('input').files[0];
    if (!file || file.size > 16*1024*1024 || !/\.log$/i.test(file.name)) return message('Escolha um .log de até 16 MiB');
    const id = match().id;
    if (match().replay?.total && !confirm('Substituir o replay atual?')) return;
    try {
      const text = await file.text();
      if (match()?.id === id) send('import',{id,text},null,'Arquivo importado');
    } catch {message('Não foi possível ler o arquivo.');}
  };
  for (const button of document.querySelectorAll('[data-command]')) {
    button.onclick = () => send('replay',{id:match().id,command:button.dataset.command});
  }
  $('speed').onchange = () => send('replay',{id:match().id,command:'speed',speed:parseInt($('speed').value,10)});
})();
