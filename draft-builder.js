'use strict'

// O rascunho contém apenas inscrições e a agenda. Nunca salva o PIN ou a sessão.
function createDraftBuilder({$,text,edit,state}) {
  const storageKey='ebcs.glacon.inscricoes.v1';
  const logos=Array.from({length:6},(_,i)=>'times/'+(i+1)+'.jpg');
  const logoIndex=t=>Number(/^(?:times|assets\/draft)\/([1-6])\.jpg$/.exec(t.logo)?.[1]) || t.id;
  const badge=t=>`<img src="assets/draft/${logoIndex(t)}.jpg" width="32" height="32" alt="">`;
  const normalize=s=>s.trim().normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
  const steamId=s=>normalize(s).replace(/^https:\/\/steamcommunity\.com\/(profiles|id)\//,'').split(/[/?#]/)[0];
  const count=t=>t.players.filter(p=>p.nick.trim() && p.steamUrl.trim()).length;
  const blankPlayer=()=>({nick:'',steamUrl:''});
  const blank=()=>({
    title:'',kind:'campeonato',date:new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}),
    size:6,semis:1,final:3,maps:Array(5).fill(''),
    teams:logos.map((logo,i)=>({name:'Equipe '+(i+1),logo,players:Array.from({length:5},blankPlayer)}))
  });

  function readDraft() {
    try {
      const draft=JSON.parse(localStorage.getItem(storageKey));
      if ([4,6].includes(draft?.size) && draft.teams.length===6 && draft.maps.length===5 &&
        draft.teams.every(t=>logos.includes(t.logo) && t.players.length===5 &&
          t.players.every(p=>typeof p.nick==='string' && typeof p.steamUrl==='string'))) return draft;
    } catch { /* O navegador pode bloquear o armazenamento. */ }
    return blank();
  }

  function clear() {
    try { localStorage.removeItem(storageKey); } catch { /* Armazenamento indisponível. */ }
    $('newCompetition').textContent='Nova competição';
  }

  function resume() {
    try {
      if(localStorage.getItem(storageKey)) $('newCompetition').textContent='Retomar rascunho';
    } catch { /* Sem armazenamento local. */ }
  }

  function drawMaps(selects) {
    const reserved=new Set(selects.filter(s=>s.disabled).map(s=>s.value));
    const pool=mixMaps.pool.filter(m=>!reserved.has(m));
    for(const select of selects) {
      if(!select.disabled) select.value=pool.splice(Math.floor(Math.random()*pool.length),1)[0];
    }
  }

  function logoPicker(t) {
    return `<fieldset class="badge-picker"><legend>Escudo</legend>
      ${logos.map((logo,i)=>`<label class="live-team">
        <input type="radio" name="logo" value="${logo}" aria-label="Escudo ${i+1}" ${logoIndex(t)===i+1?'checked':''}>
        ${badge({logo})}</label>`).join('')}
    </fieldset>`;
  }

  // O mesmo seletor serve ao criador e à manutenção de elencos.
  function directory(root,players,others,onAdd) {
    const list=(state().directory || []).toSorted((a,b)=>Number(!!b.steamUrl)-Number(!!a.steamUrl));
    if (!list.length) return;
    const search=root.querySelector('[data-find-player]');
    const results=root.querySelector('[data-options]');
    const available=p=>!others.concat(players).some(q=>p.steamUrl
      ? steamId(q.steamUrl || '')===steamId(p.steamUrl)
      : normalize(p.nick)===normalize(q.nick || ''));
    root.hidden=false;
    function update() {
      const query=normalize(search.value);
      const found=list.map((p,i)=>({p,i})).filter(({p})=>
        (normalize(p.nick).includes(query) || p.steamUrl?.includes(query)) && available(p))
        .sort(({p:a},{p:b})=>Number(normalize(b.nick)===query)-Number(normalize(a.nick)===query));
      results.innerHTML=found.slice(0,6).map(({p,i})=>
        `<button type="button" data-add="${i}"><bdi>${text(p.nick)}</bdi><small>${text(p.steamUrl ? steamId(p.steamUrl) : 'Falta Steam')}</small></button>`).join('') ||
        '<p>Nenhum perfil disponível. Preencha o nick e a Steam na vaga.</p>';
    }
    search.oninput=update;
    search.onkeydown=e=>{
      if(e.key==='Enter') {
        e.preventDefault();
        results.querySelector('button')?.click();
      }
    };
    results.onclick=e=>{
      const button=e.target.closest('[data-add]');
      if(!button) return;
      const p=list[Number(button.dataset.add)];
      if(!available(p)) return update();
      const next=onAdd(p);
      if(!next) return;
      search.value='';
      update();
      if(p.steamUrl) search.focus();
      else next.focus();
    };
    update();
    return update;
  }

  const finder=`<div class="roster-search" hidden>
    <label>Buscar na base de jogadores<input type="search" data-find-player placeholder="Nick ou SteamID" autocomplete="off"></label>
    <div data-options></div><p data-search-info role="status"></p>
  </div>`;

  function open() {
    const draft=readDraft();
    const activeTeams=()=>draft.teams.slice(0,draft.size);
    let current=0;
    const bestOf=(label,field)=>`<label>${label}<select id="${field}">
      ${[1,3,5].map(n=>`<option value="${n}" ${n===draft[field]?'selected':''}>MD${n}</option>`).join('')}
    </select></label>`;
    edit('Nova competição',`<div id="builder">
      <div class="builder-settings">
        <label>Nome da competição<input id="competitionTitle" value="${text(draft.title)}" maxlength="80" required></label>
        <label>Data<input type="date" id="competitionDate" value="${text(draft.date)}" required></label>
        <label>Tipo<select id="competitionKind"><option value="campeonato">Campeonato</option>
          <option value="mix" ${draft.kind==='mix'?'selected':''}>Mix</option></select></label>
        <label>Formato<select id="competitionSize"><option value="6">Sextangular · 30 jogadores</option>
          <option value="4" ${draft.size===4?'selected':''}>Quadrangular · 20 jogadores</option></select></label>
        ${bestOf('Semifinais','semis')}${bestOf('Final','final')}
      </div>
      <p id="formatNote"></p>
      <div class="builder-layout">
        <section><h3>Equipes</h3><div id="teamSelection"></div></section>
        <div id="currentTeam"></div>
      </div>
      <div class="heading"><h3>Mapas por rodada</h3><button type="button" id="builderDraw" class="btn">Sortear mapas</button></div>
      <div id="builderMaps"></div>
      <p>A sequência orienta os jogadores. O receptor usa o mapa disputado no servidor.</p>
      <div class="builder-status">
        <p id="saveHint"></p>
        <button type="button" class="text-btn" id="discardDraft">Descartar rascunho</button>
      </div>
      <label class="import-stats"><input type="checkbox" id="archiveConsent" required>
        Arquivar ${text(state().title || 'BootCamp Natalino')} e iniciar esta competição</label>
      </div>`,submit,'Criar competição');
    $('cancel').textContent='Fechar';
    $('editor').addEventListener('close',()=>{$('cancel').textContent='Cancelar';},{once:true});

    function store() {
      try {
        localStorage.setItem(storageKey,JSON.stringify(draft));
        $('saveHint').textContent='Rascunho salvo neste navegador';
      } catch { $('saveHint').textContent='Este navegador não permite salvar. Mantenha a janela aberta.'; }
      $('archiveConsent').checked=false;
      $('newCompetition').textContent='Retomar rascunho';
      $('editError').textContent='';
    }

    function submit() {
      const teams=activeTeams(), ids=new Set(), names=new Set();
      function issue(i,message,selector) {
        selectTeam(i);
        $('editError').textContent=message;
        const field=$('currentTeam').querySelector(selector);
        field.setCustomValidity(message);
        field.reportValidity();
        field.setCustomValidity('');
        return null;
      }
      for(const [i,t] of teams.entries()) {
        const name=normalize(t.name);
        if(!name || names.has(name)) return issue(i,'Use nomes diferentes para cada equipe.','#teamName');
        names.add(name);
        const nicks=new Set();
        for(const [j,p] of t.players.entries()) {
          const id=steamId(p.steamUrl);
          if(nicks.has(normalize(p.nick))) return issue(i,'Use nicks diferentes no mesmo time.','[data-slot="'+j+'"] [name=nick]');
          nicks.add(normalize(p.nick));
          if(!p.nick.trim() || !id || ids.has(id)) return issue(i,ids.has(id)
            ? 'Este perfil Steam já foi escolhido. Confira os dois elencos.'
            : 'Preencha o nick e a Steam dos cinco jogadores de '+t.name+'.',
            '[data-slot="'+j+'"] [name="'+(!p.nick.trim()?'nick':'steamUrl')+'"]');
          ids.add(id);
        }
      }
      const {title,date,kind,semis,final,maps}=draft;
      return {action:'competition',title:title.trim(),date,kind,semis,final,teams,maps:maps.slice(0,draft.size-1)};
    }

    function updateTeamList() {
      const slots=$('teamSelection');
      if(slots.children.length!==draft.size) {
        slots.innerHTML=activeTeams().map((_,i)=>`<button type="button" class="live-team" data-pick-team="${i}"></button>`).join('');
        slots.onclick=e=>{
          const button=e.target.closest('[data-pick-team]');
          if(!button) return;
          selectTeam(Number(button.dataset.pickTeam));
          $('teamName').focus();
          $('teamName').select();
        };
      }
      for(const [i,t] of activeTeams().entries()) {
        const button=slots.children[i];
        button.innerHTML=badge(t)+`<bdi>${text(t.name || 'Equipe '+(i+1))}</bdi><small>${count(t)}/5</small>`;
        button.setAttribute('aria-pressed',String(i===current));
      }
    }

    function selectTeam(index) {
      current=index;
      const t=draft.teams[index];
      updateTeamList();
      $('currentTeam').innerHTML=`<label>Nome da equipe<input id="teamName" maxlength="40" value="${text(t.name)}"></label>
        ${logoPicker(t)}
        ${finder}
        <p>Escolha na base ou cadastre um novo jogador com nick e SteamID64 ou link do perfil. O primeiro é o capitão. Nicks, links e fotos são públicos.</p>
        <div class="slots">${t.players.map((p,i)=>`<div class="slot" data-slot="${i}">
          <label>Jogador ${i+1}<input name="nick" maxlength="40" value="${text(p.nick)}"></label>
          <label>Perfil Steam<input name="steamUrl" maxlength="150" aria-label="Perfil Steam do jogador ${i+1}" autocapitalize="none"
            spellcheck="false" value="${text(p.steamUrl)}"></label>
          <button type="button" class="btn" aria-label="Remover jogador ${i+1}">Remover</button>
        </div>`).join('')}</div>`;
      $('teamName').oninput=e=>{t.name=e.target.value;updateTeamList();store();};
      $('currentTeam').querySelector('.badge-picker').onchange=e=>{t.logo=e.target.value;updateTeamList();store();};
      const slots=Array.from($('currentTeam').querySelectorAll('.slot'));
      const finderRoot=$('currentTeam').querySelector('.roster-search');
      const updateChoices=directory(finderRoot,t.players,activeTeams().filter(team=>team!==t).flatMap(team=>team.players),p=>{
        const i=t.players.findIndex(p=>!p.nick && !p.steamUrl);
        if(i<0) {
          finderRoot.querySelector('[data-search-info]').textContent='Equipe completa. Remova um jogador para liberar uma vaga.';
          return;
        }
        const slot=slots[i];
        slot.querySelector('[name=nick]').value=p.nick;
        slot.querySelector('[name=steamUrl]').value=p.steamUrl || '';
        slot.oninput();
        finderRoot.querySelector('[data-search-info]').textContent=p.nick+' na vaga '+(i+1);
        return slot.querySelector('[name=steamUrl]');
      });
      slots.forEach((slot,i)=>{
        const nick=slot.querySelector('[name=nick]'), steam=slot.querySelector('[name=steamUrl]');
        const button=slot.querySelector('button');
        button.disabled=!nick.value && !steam.value;
        slot.oninput=()=>{
          t.players[i]={nick:nick.value,steamUrl:steam.value};
          button.disabled=!nick.value && !steam.value;
          finderRoot.querySelector('[data-search-info]').textContent='';
          updateChoices?.();
          updateTeamList();
          store();
        };
        button.onclick=()=>{nick.value=steam.value='';slot.oninput();nick.focus();};
      });
    }

    function format() {
      const rounds=draft.size-1;
      $('formatNote').textContent=rounds+' rodadas · '+(rounds*draft.size/2)+' jogos. '+
        (draft.size===4 ? 'Todos avançam às semifinais.' : 'O 5º e o 6º colocados são eliminados.')+' Semifinais entre 1º e 4º, 2º e 3º.';
      $('builderMaps').innerHTML=draft.maps.slice(0,rounds).map((map,i)=>`<label>${i+1}ª rodada<select>
        <option value="">A definir</option>${mixMaps.pool.map(m=>`<option ${m===map?'selected':''}>${text(m)}</option>`).join('')}
      </select></label>`).join('');
      const selects=Array.from($('builderMaps').querySelectorAll('select'));
      $('builderMaps').onchange=()=>{selects.forEach((s,i)=>draft.maps[i]=s.value);store();};
      $('builderDraw').onclick=()=>{drawMaps(selects);$('builderMaps').onchange();};
      selectTeam(Math.min(current,draft.size-1));
    }
    $('competitionSize').onchange=e=>{draft.size=Number(e.target.value);format();store();};
    $('competitionTitle').oninput=e=>{draft.title=e.target.value;store();};
    $('competitionDate').oninput=e=>{draft.date=e.target.value;store();};
    $('competitionKind').onchange=e=>{draft.kind=e.target.value;store();};
    for(const field of ['semis','final']) $(field).onchange=e=>{draft[field]=Number(e.target.value);store();};
    $('discardDraft').onclick=()=>{
      if(confirm('Apagar este rascunho? A competição atual será mantida.')) {
        clear();
        $('editor').close();
      }
    };
    format();
    $('saveHint').textContent='Rascunho automático neste navegador';
    $('competitionTitle').focus({preventScroll:true});
  }

  return {open,clear,resume,drawMaps,badge,logoPicker,directory,finder};
}
