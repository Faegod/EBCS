(() => {
  'use strict';
  if (!EBCSAcesso.admin()) return;
  document.getElementById('conteudo').hidden = false;
  const {origin,configure,request,status,date} = EBCSLive;
  const $ = id => document.getElementById(id);
  const buttons = document.querySelectorAll('[data-view]');
  const empty = {
    matches:['Nenhuma partida em andamento', 'Vincule uma partida no Live Control para acompanhar a transmissão após o atraso de publicação.'],
    players:['Nenhum jogador recebido', 'Os jogadores aparecem quando o servidor envia os primeiros eventos da partida.'],
    history:['Nenhuma partida encerrada', 'As partidas finalizadas e interrompidas ficam disponíveis aqui.']
  };
  let matches = null, view = 'matches', signature = '', failed = false;

  function message(state, text) {
    $('connection').dataset.state = state;
    if ($('connection').textContent !== text) $('connection').textContent = text;
  }

  function record(title, info, id) {
    const el = document.createElement(id ? 'a' : 'div');
    el.className = id ? 'record' : 'blank';
    if (id) el.href = 'placar.html?modo=original&id=' + encodeURIComponent(id);
    const heading = document.createElement(id ? 'strong' : 'h2');
    heading.textContent = title;
    const detail = document.createElement(id ? 'span' : 'p');
    detail.textContent = info;
    el.append(heading,detail);
    return el;
  }

  function draw() {
    const list = [];
    if (!matches) {
      if (!origin) list.push(record('Aguardando conexão', 'Conecte a API da EBCS para consultar partidas, jogadores e resultados desta integração.'));
      else if (failed) list.push(record('Dados indisponíveis', 'Confira a origem da API e a permissão de acesso ao serviço. A Central vai tentar de novo automaticamente.'));
    } else {
      for (const match of matches) {
        const name = match.teams.map(t => t.name).join(' × ');
        if (view === 'players') {
          for (const p of match.players) {
            const info = [match.teams[p.team]?.name,match.reference,match.map,p.steamId || 'Identidade temporária'];
            list.push(record(p.nick || 'Sem nick',info.filter(Boolean).join(' · '),match.id));
          }
          continue;
        }
        const ended = ['finished','interrupted'].includes(match.status);
        if (ended !== (view === 'history')) continue;
        const info = [match.championship,match.reference,match.map,status[match.status],
          match.stale && !ended ? 'Sem comunicação recente' : '',date(match.updatedAt)];
        list.push(record(name + ' · ' + match.score.join(' × '),info.filter(Boolean).join(' · '),match.id));
      }
      if (!list.length) list.push(record(...empty[view]));
    }
    const focus = $('results').contains(document.activeElement) && document.activeElement.href;
    $('results').replaceChildren(...list);
    if (focus) list.find(el => el.href === focus)?.focus({preventScroll:true});
  }

  buttons.forEach(button => button.onclick = () => {
    view = button.dataset.view;
    buttons.forEach(b => b.setAttribute('aria-pressed',String(b === button)));
    draw();
  });
  function change(value) {
    try {
      configure(value);
      location.reload();
    } catch (error) {
      $('error').textContent = error.message;
      $('api').focus();
    }
  }
  $('connect').onsubmit = event => {
    event.preventDefault();
    change($('api').value.trim());
  };
  $('reset').onclick = () => change('');
  $('api').value = origin;
  $('settings').open = !origin;
  $('actions').hidden = !origin;
  if (!origin) {
    message('idle','API ainda não configurada');
    draw();
    return;
  }

  async function poll() {
    try {
      const data = await request();
      const next = data.matches.filter(m => m.mode === 'live');
      const key = JSON.stringify(next);
      if (signature !== key) {
        matches = next;
        draw();
        signature = key;
      }
      message('success','API conectada · ' + origin);
    } catch {
      message('error','Sem conexão com ' + origin + ' · Tentando reconectar…');
      if (!failed && !matches) {
        $('settings').open = true;
        failed = true;
        draw();
      }
    } finally {
      setTimeout(poll,2000);
    }
  }
  poll();
})();
