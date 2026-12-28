'use strict';
// A senha da organização e o token do PIN ficam no processo local e no controlador da sessão.
// Esta janela recebe apenas a configuração do evento. A credencial do CS2 só existe na emissão.
function createDraftControl({$,text,state,captain,badge,send}) {
  const modal=$('controlDialog'), form=$('controlForm'), fields=$('controlFields');
  const save=$('controlSave'), back=$('controlBack'), close=$('controlClose'), error=$('controlError');
  const config=()=>state().control;
  const serverFor=id=>config().servers.find(s=>s.id===id);
  const requestTime=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',timeStyle:'medium'});
  let submit, pending=false, screen='', origin;

  function clear() {
    submit=null;
    screen='';
    fields.replaceChildren();
    error.textContent='';
    $('controlTitle').textContent='';
  }
  function dismiss() {
    modal.close();
    clear();
    if(origin) document.querySelector(origin)?.focus();
    origin=null;
  }
  modal.oncancel=e=>{e.preventDefault(); if(!pending) dismiss();};
  close.onclick=dismiss;
  back.onclick=()=>servers();
  function show(name,title,body,label,read,goBack=false) {
    screen=name;
    submit=read;
    $('controlTitle').textContent=title;
    error.textContent='';
    fields.innerHTML=body;
    save.textContent=label || '';
    save.hidden=!read;
    back.hidden=!goBack;
    close.textContent=read ? 'Cancelar' : 'Fechar';
    if(!modal.open) modal.showModal();
    $('controlTitle').focus();
    fields.scrollTop=0;
  }
  form.onsubmit=async event=>{
    event.preventDefault();
    if(!submit || pending) return;
    const body=submit();
    if(body.action==='captains') {
      const removed=state().teams.filter(t=>body.previousCaptains[t.id] && !body.captains[t.id]);
      if(removed.length && !confirm('Remover o Steam ID de '+removed.map(t=>captain(t.id)).join(', ')+'?')) return;
    }
    $('steamLookup')?.remove();
    const label=save.textContent;
    const controls=[...form.querySelectorAll(':is(button,input,select):enabled')];
    controls.forEach(c=>c.disabled=true);
    error.textContent='';
    pending=true;
    save.textContent='Salvando…';
    let result;
    try {
      result=await send(body);
    } catch(e) {
      error.textContent=e.message;
      error.focus();
      if (body.action==='captains' && /link numérico do perfil/i.test(e.message)) steamLookup(body.captains);
    } finally {
      pending=false;
      controls.forEach(c=>c.disabled=false);
      save.textContent=label;
    }
    if(!result || !modal.open) return;
    if(result.credential) return credential(body.id,result.credential);
    if(body.action==='server') return servers('Servidor salvo. Gere o CFG para instalar o receptor no CS2.');
    if(body.action==='revoke') return servers('Credencial revogada. Remova o receptor antigo do CS2.');
    dismiss();
    $('message').textContent={
      captains:'Steam IDs dos capitães salvos neste computador.',
      side:'CT inicial do jogo '+body.gameId+' confirmado. Confira a ordem do placar.',
      finish:'Mapa do jogo '+body.gameId+' encerrado. '+resultHint(body.gameId)
    }[body.action];
    $('message').focus();
  };

  // O serviço anterior aceita somente links numéricos. A consulta externa é sempre manual.
  function steamLookup(values) {
    const links=[];
    for (const {id} of state().teams) {
      const slug=/^https:\/\/steamcommunity\.com\/id\/([a-z0-9_-]{1,64})\/?$/i.exec(values[id])?.[1];
      if(slug) links.push(`<a class="text-btn" href="https://steamcommunity.com/id/${slug}/?xml=1" target="_blank" rel="noopener noreferrer">Consultar ${text(captain(id))} na Steam ↗</a>`);
    }
    if(!links.length) return;
    error.textContent='Esta versão exige o ID numérico. Abra o perfil e copie o valor de steamID64 para o campo do capitão.';
    fields.insertAdjacentHTML('beforeend',`<div id="steamLookup">${links.join('<br>')}</div>`);
    $('steamLookup').querySelector('a').focus();
  }

  function captains() {
    const teams=state().teams;
    const previousCaptains={...config().captains};
    show('captains','Steam IDs dos capitães',`
      <p>Cole o link da Steam de cada capitão (/id/apelido ou /profiles/número). Você pode completar os campos em branco depois.</p>
      <div class="captain-list">${teams.map(t=>`
        <label>
          <span class="live-team">${badge(t)}<bdi>${text(captain(t.id))}</bdi></span>
          <input data-steam="${t.id}" value="${text(previousCaptains[t.id])}" ${t.players.length?'':'disabled'}
            maxlength="150" spellcheck="false" autocapitalize="none" placeholder="Link da Steam ou Steam ID">
        </label>`).join('')}</div>
      <p>Também aceita SteamID64, Steam2, Steam3 e AccountID. A foto aparece em MVP e Jogadores. Os IDs e links informados apenas aqui ficam privados. O perfil público salvo em Equipes tem prioridade.</p>`,
      'Salvar capitães',()=>({action:'captains',previousCaptains,captains:Object.fromEntries(
        [...fields.querySelectorAll('[data-steam]')].map(el=>[el.dataset.steam,el.value.trim()]))}));
  }

  function health(s) {
    if(!s.active) return 'Integração desativada';
    if(!s.hasToken) return 'Gere o CFG';
    if(s.error) return 'Falha ao processar os dados';
    if(!s.lastAt) return s.busy ? 'Aguardando dados' : 'CFG emitido';
    return (s.stale?'Sem sinal recente':'Último sinal')+' · '+requestTime.format(s.lastAt);
  }

  function receiver() {
    const {baseUrl,preview}=config();
    if(preview) return 'Prévia local com arenas de teste. Não instale estes arquivos nos servidores da Glacon.';
    return baseUrl ? 'Receptor da organização · '+text(baseUrl) :
      'Receptor desligado. Inicie o painel com EBCS_DRAFT_INGEST=1 na rede da Glacon para gerar os arquivos.';
  }

  function servers(message='') {
    const {servers:list,baseUrl}=config();
    show('servers','Servidores da Glacon',`
      ${message?`<p class="control-success" role="status">${text(message)}</p>`:''}
      <p>${receiver()}</p>
      <p>Cadastre cada instância do CS2 com o IP da máquina e a porta do jogo. Use uma credencial diferente em cada arena.</p>
      <div class="server-list">${list.map(s=>`
        <section aria-label="${text(s.name)}">
          <strong>${text(s.name)}</strong>
          <p>${text(s.ip)} · Porta ${text(s.port)} · <span data-signal="${text(s.id)}">${health(s)}</span></p>
          <div class="server-actions">
            <button type="button" class="btn" data-rotate="${text(s.id)}" ${!baseUrl || !s.active ? 'disabled' : ''}>${s.hasToken?'Substituir CFG':'Gerar CFG'}</button>
            <button type="button" class="btn" data-edit-server="${text(s.id)}" ${s.busy?'disabled':''}>Editar</button>
            ${s.hasToken?`<button type="button" class="text-btn danger" data-revoke="${text(s.id)}">Revogar</button>`:''}
          </div>
        </section>`).join('') || '<p>Nenhum servidor cadastrado neste evento.</p>'}</div>
      <button class="btn" type="button" id="addServer">Cadastrar servidor</button>`);
  }

  function editServer(s) {
    show('server',s?'Editar servidor':'Cadastrar servidor',`
      <label>Nome público da arena<input id="arenaName" required maxlength="40" value="${text(s?.name)}" placeholder="Arena 1"></label>
      <div class="pair">
        <label>IPv4 do servidor CS2<input id="arenaIP" required maxlength="15" spellcheck="false" value="${text(s?.ip)}" placeholder="192.168.1.100"></label>
        <label>Porta do jogo<input type="number" id="arenaPort" required min="1" max="65535" value="${text(s?.port)}" placeholder="27015"></label>
      </div>
      <label class="arena-enabled"><input type="checkbox" id="arenaActive" ${!s || s.active?'checked':''}> Integração ativa</label>
      <p>${receiver()}</p>
      ${s?.hasToken?'<p>Alterar o IP ou a porta invalida a credencial. Nesse caso, gere e instale outro CFG.</p>':''}`,'Salvar servidor',()=>({action:'server',id:s?.id,name:$('arenaName').value.trim(),
        ip:$('arenaIP').value.trim(),port:$('arenaPort').valueAsNumber,active:$('arenaActive').checked}),true);
    $('arenaName').focus();
  }

  function changeKey(s,rotate) {
    const verb=rotate ? s.hasToken?'Substituir CFG':'Gerar CFG' : 'Revogar credencial';
    const warning=s.hasToken?'A credencial atual deixará de funcionar imediatamente.' : '';
    show('key',verb+' · '+s.name,`
      <p>${warning} ${s.busy && s.hasToken ? 'A transmissão desta arena será interrompida.' : ''}</p>
      ${rotate?`<p>${receiver()}</p><p>Confira o endereço antes de gerar o arquivo exclusivo desta arena.</p>`:
        '<p>Remova também o receptor do console do CS2.</p>'}`,
      verb,()=>({action:rotate?'rotate':'revoke',id:s.id}),true);
  }

  function credential(id,cfg) {
    show('credential','CFG · '+serverFor(id).name,`
      <p>${receiver()}</p>
      <p>Baixe e proteja este arquivo. Os comandos ficam disponíveis apenas nesta tela.</p>
      <button type="button" id="cfgDownload" class="btn gold">Baixar ${text(cfg.filename)}</button>
      <p>Salve em <code>game/csgo/cfg/</code>. No console desta instância, execute <code>exec ${text(cfg.filename)}</code>.</p>
      <details><summary>Ver comandos privados</summary>
        <label>Instalar<textarea readonly rows="5" spellcheck="false">${text(cfg.commands)}</textarea></label>
        <label>Remover<textarea readonly rows="3" spellcheck="false">${text(cfg.remove)}</textarea></label>
      </details>`,null,null,true);
    $('cfgDownload').onclick=()=>{
      const file=document.createElement('a');
      file.download=cfg.filename;
      file.href=URL.createObjectURL(new Blob([cfg.commands,'\n'],{type:'text/plain;charset=utf-8'}));
      file.click();
      setTimeout(()=>URL.revokeObjectURL(file.href),1000);
    };
  }

  function gameById(id) {
    return state().games.find(g=>g.id===id) || state().playoffs?.series.flatMap(s=>s.games).find(g=>g.id===id);
  }

  function resultHint(id) {
    const g=gameById(id);
    if (g?.score) return 'Placar salvo · '+g.score.join(' × ')+'.';
    const link=state().bindings.find(b=>b.gameId===id);
    return link?.resultIssue || 'Confira o resultado em '+(g?.series ? 'Mata-mata.' : 'Jogos.');
  }

  function gameAction(gameId,finish) {
    const g=gameById(gameId);
    const link=state().bindings.find(b=>b.gameId===gameId);
    const a=text(captain(g.a)), b=text(captain(g.b));
    const matchup=`<strong>${a} × ${b} · ${text(g.arena)}</strong>`;
    if(finish) {
      show('finish','Encerrar mapa · Jogo '+gameId,matchup+
        '<p>A transmissão termina e a arena fica livre. Com os lados confirmados, o sistema salva o placar válido e as estatísticas dos jogadores identificados.</p>',
        'Encerrar mapa',()=>({action:'finish',gameId}));
      return;
    }
    show('side','CT inicial · Jogo '+gameId,matchup+`
      <label>Quem começou de CT depois da faca?
        <select id="initialCT" required>
          <option value="">Escolha uma equipe</option>
          <option value="0" ${link.ct===0?'selected':''}>${a}</option>
          <option value="1" ${link.ct===1?'selected':''}>${b}</option>
        </select>
      </label>
      <p>A escolha manual define a ordem do placar desde o primeiro round válido, mesmo que as equipes já tenham trocado de lado.</p>
      ${['waiting','warmup','knife'].includes(link.status) ? '<p>O placar só começa quando o receptor registra o anúncio LIVE ou BOA SORTE e, em seguida, o Match_Start.</p>' : ''}`,
      'Confirmar CT',()=>({action:'side',gameId,ct:Number($('initialCT').value)}));
  }

  function open(button) {
    const d=button.dataset;
    if(button.id==='captains') { origin='#captains'; captains(); }
    else if(button.id==='servers') { origin='#servers'; servers(); }
    else if(d.side || d.finish) {
      origin='[data-'+(d.side?'side':'finish')+'="'+Number(d.side || d.finish)+'"]';
      gameAction(Number(d.side || d.finish),!!d.finish);
    }
  }

  fields.onclick=event=>{
    const button=event.target.closest('button');
    if(!button || pending) return;
    const d=button.dataset;
    if(button.id==='addServer') editServer();
    else if(d.editServer) editServer(serverFor(d.editServer));
    else if(d.rotate || d.revoke) changeKey(serverFor(d.rotate || d.revoke),!!d.rotate);
  };
  function refreshSignals() {
    for(const el of fields.querySelectorAll('[data-signal]')) {
      const s=serverFor(el.dataset.signal);
      if(s) el.textContent=health(s);
    }
  }
  return {open,dismiss,refreshSignals,health,editing:()=>modal.open && screen!=='servers'};
}
