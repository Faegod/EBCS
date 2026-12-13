// Modelo local da apresentação. Cada alteração publicada cria um registro independente.
(() => {
  const { players, boxes, shuffle, draw, stats } = MixEngine;
  const seats = ['1A', '1B', '2A', '2B', '3A', '3B'];
  const poolVersion = 2;
  // A ordem original é necessária para conferir sorteios salvos antes da troca de mapas.
  const firstPool = ['Inferno', 'Dust II', 'Mirage', 'Nuke', 'Ancient', 'Overpass', 'Anubis'];
  const date = size => size === 20 ? 'Segunda-feira, 12 de outubro' : 'Quinta-feira, 15 de outubro';
  const title = size => size === 20 ? 'Quadrangular' : 'Sextangular';
  const random = () => crypto.getRandomValues(new Uint32Array(1))[0];

  function start(size) {
    const ids = players.slice(0, size).map(player => player.id);
    return {
      ...(globalThis.mixLocal?.base ? {session:random()} : {}),
      size, ids, reserves:[30, 31, 32], pending:ids.slice(-2), boxes:[], teams:[], arenas:[], maps:[],
      log:[{ time:'17:30', label:'Lista recebida', note:`${size-2} confirmações e 2 pendências · WhatsApp simulado` }]
    };
  }

  // O relógio é o do roteiro da apresentação, em minutos desde o início do dia.
  function record(s, label, note='', extra={}, minTime=0) {
    const [h,m] = s.log.at(-1).time.split(':').map(Number);
    const time = Math.max(minTime, h*60+m+1);
    const clock = [Math.floor(time/60)%24,time%60].map(n=>String(n).padStart(2,'0')).join(':');
    const entry = { time:clock, label, note, ...extra };
    if (s.teams.length) {
      entry.snapshot = structuredClone({
        teams:s.teams, arenas:s.arenas, maps:s.maps, date:date(s.size),
        version:1 + s.log.filter(e=>e.snapshot).length, ...stats(s.teams)
      });
    }
    s.log.push(entry);
  }

  function inbox(s, id, confirm) {
    if (s.boxes.length || !s.ids.includes(id)) return;
    const name = players[id].name;
    s.pending = s.pending.filter(x=>x!==id);
    if (!confirm) s.pending.push(id);
    record(s, confirm ? `${name} confirmou presença` : `Confirmação de ${name} pendente`, 'WhatsApp simulado');
  }

  function replace(s, id) {
    if (s.boxes.length || !s.ids.includes(id) || !s.reserves.length) return;
    const next = s.reserves.shift();
    s.ids[s.ids.indexOf(id)] = next;
    s.pending = s.pending.filter(x=>x!==id).concat(next);
    record(s, 'Reserva chamado', `${players[next].name} entrou no lugar de ${players[id].name} e precisa confirmar.`);
  }

  function manageBoxes(s) {
    if (s.pending.length || s.boxes.length) return;
    s.boxes = boxes(s.ids);
    record(s,'Lista encerrada e caixas sugeridas','Ordem de rating dos confirmados',{},1080);
  }

  function swap(s, first, second, reason='') {
    const teams = s.teams.length > 0;
    const rows = teams ? s.teams : s.boxes;
    const a = rows.find(r=>r.includes(first));
    const b = rows.find(r=>r.includes(second));
    if (!a || !b || a === b || !reason.trim()) return false;
    const i = a.indexOf(first);
    const j = b.indexOf(second);
    if (teams && i !== j) return false;
    a[i] = second;
    b[j] = first;
    record(s, teams ? 'Troca entre equipes' : 'Ajuste das caixas',
      `${players[first].name} ↔ ${players[second].name} · ${reason.trim()}`);
    return true;
  }

  function sortTeams(s, reason='') {
    if (!s.boxes.length || (s.teams.length && !reason.trim())) return;
    const seed = random();
    const count = s.log.filter(e=>e.draw).length + 1;
    s.teams = draw(s.boxes,seed);
    // Os lugares e os mapas pertencem aos números dos times e às rodadas.
    record(s,`Sorteio de times #${count}`,reason || 'Caixas aprovadas pela organização',
      {draw:{seed, boxes:structuredClone(s.boxes), rule:globalThis.mixLocal?.base?'EBCS local 1':'EBCS 1'}},1155);
  }

  function extras(key, count, seed, version = poolVersion) {
    return key==='arenas' ? shuffle(seats,seed).slice(0,count)
      : shuffle(version===1 ? firstPool : mixMaps.pool,seed).slice(0,count-1);
  }

  function sortExtras(s, key, reason='') {
    if (key!=='arenas' && key!=='maps') return;
    if (key==='maps' && !s.arenas.length) return;
    if (!s.teams.length || (s[key].length && !reason.trim())) return;
    const seed = random();
    const arena = key==='arenas';
    s[key] = extras(key,s.teams.length,seed);
    record(s,arena?'Sorteio das arenas':'Sorteio dos mapas',reason,
      arena ? {seed,key} : {seed,key,poolVersion});
  }

  // O fragmento transporta apenas a escalação e os sorteios públicos, sem notas administrativas.
  function encode(snapshot) {
    const { version, teams, arenas, maps } = snapshot;
    return '#mix1=' + btoa(JSON.stringify([version,teams.flat(),arenas,maps]));
  }

  function decode(hash) {
    if (!hash.startsWith('#mix1=') || hash.length>1000) return null;
    try {
      const [version,ids,arenas,maps] = JSON.parse(atob(hash.slice(6)));
      const unique = (items,pool,n) => Array.isArray(items) && (items.length===0 || items.length===n)
        && new Set(items).size===items.length && items.every(item=>pool.includes(item));
      const count = ids.length/5;
      if (!Number.isSafeInteger(version) || version<1 || ![4,6].includes(count)
          || !unique(ids,players.map(p=>p.id),count*5) || !unique(arenas,seats,count)
          || !(unique(maps,mixMaps.pool,count-1) || unique(maps,firstPool,count-1))) return null;
      const teams = Array.from({length:count},(_,i)=>ids.slice(i*5,i*5+5));
      return {version,teams,arenas,maps,date:date(ids.length),...stats(teams)};
    } catch { return null; }
  }

  window.CentralModel = { title,date,start,inbox,replace,manageBoxes,swap,sortTeams,sortExtras,extras,record,encode,decode };
})();
