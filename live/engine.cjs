'use strict';

// Uma instância por mapa. Apenas tipos serializáveis, inclusive o bloco
// recebido pela metade e os checkpoints anteriores à compra de cada round.
const {randomUUID} = require('node:crypto');
const sides = require('./draft-sides.cjs');
const combat = require('./round-stats.cjs');
const BASE = 76561197960265728n;
const LIMIT = 256;
const stats = ['kills','deaths','assists','damage','hs','mvps','utility',...combat.counts,'kast','rating'];
const sideOf = value => ['CT','3'].includes(value) ? 'CT' : ['TR','T','TERRORIST','2'].includes(value) ? 'TR' : null;
const teamOf = (s, side) => side === 'CT' ? s.ct : side === 'TR' ? 1-s.ct : null;
const pregame = s => ['knife','warmup'].includes(s.status) || ['announcement','match'].includes(s.liveGate);
const decimal = value => Math.round(value*100)/100;
const natural = value => /^\d{1,9}(?:\.0+)?$/.test(String(value).trim()) ? Number(value) : null;

function steam(value) {
  if (typeof value==='number' && !Number.isSafeInteger(value)) return null;
  const id = String(value).trim();
  const legacy = /^STEAM_[01]:([01]):(\d{1,10})$/.exec(id);
  const account = /^\[U:1:(\d{1,10})\]$/.exec(id);
  const n = legacy ? BigInt(legacy[2])*2n + BigInt(legacy[1])
    : account ? BigInt(account[1])
    : /^\d{17}$/.test(id) ? BigInt(id)-BASE
    : /^\d{1,10}$/.test(id) ? BigInt(id) : 0n;
  return n > 0 && n < 4294967296n ? String(BASE+n) : null;
}

function create({map='',ct=0,requireLive=false}={}) {
  return {map,initial:ct,ct,status:'waiting',score:[0,0],round:0,rounds:[],
    players:{},slots:{},departed:{},health:{},checkpoints:{},frags:{},block:null,partial:'',switched:{},
    overtime:false,closed:false,sideChange:-1,totals:{},liveGate:requireLive?'announcement':null,
    restarting:false,combat:combat.fresh()};
}

function player(s, steamId, uid, nick, side) {
  const key = 'u'+uid;
  const id = steamId || (uid != null && s.slots[key]) || 'lan-'+randomUUID();
  const temporary = s.slots[key];
  if (steamId && temporary?.startsWith('lan-') && !s.players[id] && s.players[temporary]) {
    s.players[id]={...s.players[temporary],id,steamId};
    delete s.players[temporary];
    combat.rename(s,temporary,id);
    for (const index of [s.frags,s.health,s.switched]) {
      if (Object.hasOwn(index,temporary)) index[id]=index[temporary];
      delete index[temporary];
    }
  }
  if (!s.players[id] && Object.keys(s.players).length >= 64) throw Error('Limite de participantes');
  if (uid != null) s.slots[key] = id;
  const p = s.players[id] ||= {id, steamId, nick:null, team:null, connected:null};
  if (nick) p.nick = nick.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'')
    .replace(/(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?|(?:[a-f0-9]{0,4}:){2,}[a-f0-9:]+|[\w-]{40,}/ig,'…').slice(0,80);
  if (side) p.team = teamOf(s,side);
  return p;
}

function reset(s,status,liveGate) {
  const {players,slots,departed} = s;
  // Espectadores e bots expulsos antes da partida não integram a escalação.
  for (const [id,p] of Object.entries(players)) {
    if (p.connected===false || p.connected==null || p.team==null) delete players[id];
  }
  for (const [slot,id] of Object.entries(slots)) if (!players[id]) delete slots[slot];
  Object.assign(s,create({map:s.map,ct:s.initial}),{players,slots,departed,status,liveGate});
  if (s.tracker) {
    const roster=!!s.tracker.evidence;
    if (roster) {
      s.map='';
      if (s.rosterBound) s.rosterReset=true;
    }
    s.tracker=sides.tracker(s.tracker.ids,status==='live',roster);
  }
  delete s.previous;
  delete s.regulation;
  for (const p of Object.values(players)) {
    for (const field of [...stats,'adr','hsPct','kd','completeCombat']) delete p[field];
  }
}

function checkpoint(s) {
  const {players,slots,departed,ct,score,overtime,sideChange} = s;
  s.checkpoints[s.rounds.length] = structuredClone({players,slots,departed,ct,score,overtime,sideChange});
}

function restore(s,n) {
  if (!s.checkpoints[n]) {
    s.status = 'interrupted';
    throw Error('Round sem checkpoint');
  }
  Object.assign(s, structuredClone(s.checkpoints[n]), {
    round:n+1,closed:false,switched:{},totals:{},frags:{},health:{},combat:combat.fresh()
  });
  s.status = s.overtime ? 'overtime' : 'live';
  s.rounds.length = n;
  for (const key in s.checkpoints) if (+key>n) delete s.checkpoints[key];
}

function swap(s) {
  if (s.sideChange === s.rounds.length) return;
  s.ct = 1-s.ct;
  s.sideChange = s.rounds.length;
  s.switched = {};
  s.totals = {};
}

function begin(s) {
  if (pregame(s)) return;
  if (!s.closed && s.round === s.rounds.length+1 && s.checkpoints[s.rounds.length]) return;
  s.closed = false;
  s.combat = combat.fresh();
  s.frags = {};
  s.health = {};
  s.round = s.rounds.length+1;
  if (s.score.every(x=>x>=12)) s.overtime = true;
  if (s.status !== 'paused') s.status = s.overtime ? 'overtime' : 'live';
  checkpoint(s);
}

function closeRound(s) {
  for (const p of Object.values(s.players)) if (p.damage!=null) delete p.adr;
  s.closed = true;
}

// O placar é indexado pela equipe cadastrada, nunca pelo lado atual.
function reconcile(s,ct,t) {
  if (ct == null || t == null || ct+t>LIMIT || pregame(s)) return;
  const n = ct+t;
  if (n<s.rounds.length) restore(s,n);
  let score = s.ct ? [t,ct] : [ct,t];
  const valid = (v) => v.every((x,i)=>x>=s.score[i]);
  if (!valid(score) && valid([...score].reverse()) && s.sideChange!==s.rounds.length) {
    swap(s);
    score.reverse();
  }
  if (!valid(score)) throw Error('Placar inconsistente');
  if (n>s.rounds.length) {
    if (n===s.rounds.length+1) s.rounds.push(score[0]>s.score[0] ? 0 : 1);
    while (s.rounds.length<n) s.rounds.push(null);
    s.score = score;
    s.round = n;
    combat.confirm(s);
    closeRound(s);
    // No Draft a fase de pontos termina em MR12. A tabela do último
    // round pode vir depois do ponto, até em outro POST do servidor.
    if (s.groupStage && (ct===12 && t===12 || Math.max(ct,t)===13 && Math.min(ct,t)<=11))
      s.regulation={ct,t,stats:false};
    if (s.status==='waiting') s.status='live';
  }
}

function increment(p,key,delta=1) {
  p[key] = (p[key] || 0)+delta;
  if (key==='kills' || key==='deaths') delete p.kd;
  if (key==='kills') delete p.hsPct;
  if (key==='damage') delete p.adr;
}

const columns = {kills:'kills',deaths:'deaths',assists:'assists',dmg:'damage',damage:'damage',
  hs:'hs',headshots:'hs',mvp:'mvps',mvps:'mvps',ud:'utility',utilitydamage:'utility',
  firstk:'firstKills',fk:'firstKills',firstkills:'firstKills',openingkills:'firstKills',
  firstd:'openingDeaths',od:'openingDeaths',opendeaths:'openingDeaths',openingdeaths:'openingDeaths',
  clutch:'clutches',clutches:'clutches',clutcheswon:'clutches',
  '2k':'k2','3k':'k3','4k':'k4','5k':'k5',k2:'k2',k3:'k3',k4:'k4',k5:'k5'};
const ratios = {adr:'adr',hsp:'hsPct',hspct:'hsPct',kdr:'kd',kd:'kd',
  kast:'kast',kastpct:'kast',rating:'rating'};
const fieldName = value => value.trim().toLowerCase().replace(/_/g,'').replace(/%$/,'pct');

function snapshot(s,data,onSnapshot) {
  if (data?.name !== 'round_stats' || pregame(s)) return;
  const ct = natural(data.score_ct), t = natural(data.score_t);
  if (s.regulation) {
    const last=s.regulation;
    if (last.stats || ct!==last.ct || t!==last.t) return;
  }
  if (ct==null || t==null || ct+t>LIMIT) throw Error('Placar inválido');
  if (typeof data.map==='string' && /^[\w/-]{1,39}$/.test(data.map)) {
    if (s.tracker?.evidence && s.map && s.map!==data.map) {
      (s.tracker.maps??=[]).push(s.map);
    }
    s.map = data.map;
  }
  reconcile(s,ct,t);
  const fields = String(data.fields||'').split(',').map(fieldName);
  const rows = Object.entries(data.players || {}).slice(0,128);
  const reported=onSnapshot && new Set();
  if (s.tracker?.live && s.tracker.first===null) s.tracker.seen={};
  for (const [slot,row] of rows) {
    const record = typeof row==='string'
      ? Object.fromEntries(row.split(',').map((v,i)=>[fields[i],v.trim()]))
      : Object.fromEntries(Object.entries(row ?? {}).map(([key,v])=>[fieldName(key),v]));
    const side = sideOf(String(record.team).trim());
    if (!side) continue; // slots vazios e espectadores
    const sid = steam(record.accountid) || steam(record.steamid64) || steam(record.steamid);
    // Nas duas Arenas a chave player_N acompanha o userid N da conexão.
    // Uma desconexão invalida esse vínculo, inclusive para STEAM_ID_LAN.
    const uid = natural(record.userid ?? /^player_(\d+)$/.exec(slot)?.[1]);
    // Há snapshots e trocas de lado até para quem saiu no aquecimento.
    if (uid!=null && s.departed['u'+uid]) continue;
    // Sem conta Steam, não juntar automaticamente pessoas por nickname.
    if (!sid && uid==null && !/^player_\d+$|^\d+$/.test(slot)) continue;
    const p = player(s,sid,uid ?? (sid ? null : 'slot'+slot),
      typeof record.name==='string' ? record.name : null,side);
    if (reported && p.steamId && natural(record.kills)!=null) reported.add(p.steamId);
    sides.observe(s,sid,p.team);
    for (const [source,key] of Object.entries(columns)) {
      const v = natural(record[source]);
      if (v!=null) p[key] = v;
    }
    let headshotRate;
    for (const [source,key] of Object.entries(ratios)) {
      const v = String(record[source]).trim().replace(/%$/,'');
      if (!/^\d{1,6}(\.\d+)?$/.test(v) || (['hsPct','kast'].includes(key) && +v>100)) continue;
      p[key] = +v;
      if (key==='hsPct') headshotRate=v;
    }
    if (headshotRate!=null && p.kills!=null && record.hs==null && record.headshots==null) {
      const count = p.kills*p.hsPct/100;
      // Só deduzir HS quando há uma única contagem compatível com a precisão publicada.
      const precision = headshotRate.split('.')[1]?.length ?? 0;
      const tolerance = p.kills/200/10**precision + 1e-8;
      if (tolerance<0.5 && Math.abs(count-Math.round(count))<=tolerance) p.hs=Math.round(count);
    }
  }
  if (reported) onSnapshot(ct+t,reported);
  if (s.regulation) {
    s.regulation.stats=true;
    if (ct===12 && t===12) finish(s);
    return;
  }
  begin(s);
  checkpoint(s);
}

const person = /^"(.{0,128}?)<(\d{1,10})><([^>]{0,64})>(?:<([^>]{0,16})>)?"(?: \[[\d .-]+\])? (.*)$/;
function participant(s,m) {
  const p = player(s,steam(m[3]),m[2],m[1],sideOf(m[4]));
  p.connected = true;
  if (sideOf(m[4]) && !/^(switched|disconnected)/.test(m[5])) sides.observe(s,steam(m[3]),p.team);
  return p;
}

function action(s,m,at) {
  const msg = m[5];
  const moved = /^switched from team <(\w+)> to <(\w+)>/.exec(msg);
  if (moved) {
    if (s.departed['u'+m[2]]) return;
    const p = participant(s,m);
    const old = sideOf(moved[1]), next = sideOf(moved[2]);
    // Uma mudança de lado invalida a observação anterior até o próximo evento válido.
    sides.observe(s,p.steamId,null);
    if (old && next && old!==next && s.rounds.length && s.sideChange!==s.rounds.length) {
      s.switched[p.id] = old;
      const votes = Object.values(s.switched);
      if (votes.includes('CT') && votes.includes('TR')) {
        for (const [id,side] of Object.entries(s.switched)) s.players[id].team=teamOf(s,side);
        swap(s);
        s.status='halftime';
        return;
      }
    }
    p.team = teamOf(s,next);
    return;
  }
  if (/^(connected|disconnected|entered the game|STEAM USERID validated)\b/.test(msg)) {
    const p = participant(s,m);
    if (msg.startsWith('disconnected')) {
      sides.observe(s,p.steamId,null);
      p.connected=false;
      delete s.slots['u'+m[2]];
      s.departed['u'+m[2]]=p.id;
    } else delete s.departed['u'+m[2]];
    return;
  }
  if (pregame(s) || s.status==='paused' || s.status==='interrupted') return;
  if (/^(committed suicide|was killed by the bomb|triggered "MVP")/.test(msg)) {
    if (!s.closed) begin(s);
    // O servidor ainda emite a morte por "world" logo após a desconexão.
    const departed=s.departed['u'+m[2]];
    const p=departed ? s.players[departed] : participant(s,m);
    if (p) {
      const mvp=msg.startsWith('triggered');
      increment(p,mvp?'mvps':'deaths');
      if (!mvp) {
        combat.death(s,p,null,at);
        if (s.closed && s.combat.end!=null) combat.confirm(s);
      }
    }
    return;
  }
  const hit = /^(attacked|killed|(?:flash-)?assisted killing) (.*)$/.exec(msg);
  if (!hit) return;
  const victim = person.exec(hit[2]+' ');
  if (!victim) return;
  const detail = victim[5];
  const damage = /\(damage "(\d{1,5})"\)/.exec(detail);
  if (hit[1]==='attacked' && !damage) return;
  if (!s.closed) begin(s);
  const a = participant(s,m), b = participant(s,victim);
  const previousHP=s.health[b.id]??100;
  const remaining=/\(health "(\d+)"\)/.exec(detail);
  if (remaining) s.health[b.id]=+remaining[1];
  if (hit[1]==='killed') {
    increment(b,'deaths');
    combat.death(s,b,a!==b && a.team!==b.team ? a : null,at);
  }
  if (a===b || (a.team!=null && a.team===b.team)) {
    if (hit[1]==='killed' && s.closed && s.combat.end!=null) combat.confirm(s);
    return;
  }
  if (hit[1]==='killed') {
    increment(a,'kills');
    s.frags[a.id]=(s.frags[a.id]||0)+1;
    if (/\bheadshot\b/.test(detail)) increment(a,'hs');
  } else if (hit[1]==='attacked') {
    const dealt=remaining && +remaining[1]===0 ? Math.min(previousHP,+damage[1]) : +damage[1];
    increment(a,'damage',dealt);
    if (/with "(hegrenade|inferno|molotov|incgrenade|decoy|flashbang|smokegrenade)"/.test(detail)) {
      increment(a,'utility',dealt);
    }
  } else {
    increment(a,'assists');
    (s.combat ??= combat.fresh()).assists[a.id]=true;
  }
  if (s.closed && s.combat?.end!=null && hit[1]!=='attacked') combat.confirm(s);
}

function finish(s) {
  closeRound(s);
  s.status='finished';
}

// Na Glacon há Match_Start até no aquecimento. Só o anúncio do console
// autoriza o próximo Match_Start, nunca o !live ou a frase no chat de um jogador.
const announcement = /^"Console<0>"\s+say\s+">>>\s*(WARMUP|--ROUND\s+FACA--|LIVE\s+LIVE\s+LIVE|BOA\s+SORTE!+)\s*<<<"$/i;
function event(s,line,at) {
  let m;
  const marker=announcement.exec(line)?.[1].toUpperCase();
  if (s.regulation) {
    // O fim da prorrogação não substitui um empate. Se já houve outra
    // ação de combate, nem uma tabela tardia com o mesmo placar é segura.
    const end=/^(?:Game Over\b|World triggered "(?:Game_Over|Match_End)")/i.test(line);
    if (marker || /^World triggered "(?:Warmup_Start|Round_Start|Match_Start|Match_Aborted|Match_Interrupted|Overtime)/i.test(line) ||
        /" (?:killed|attacked|assisted killing|flash-assisted killing|committed suicide)\b/.test(line))
      return finish(s);
    if (!end) return;
    if (s.regulation.ct===12 && s.regulation.t===12) return finish(s);
  }
  if (marker==='WARMUP') {
    if (s.overtime && s.rounds.length>=24) {
      s.status='interrupted';
      return;
    }
    return reset(s,'warmup','announcement');
  }
  if (marker?.startsWith('--ROUND')) return reset(s,'knife','announcement');
  if (marker) {
    if (s.liveGate==='match' || s.liveGate==='playing') return;
    return reset(s,'waiting','match');
  }
  if ((m=person.exec(line))) return action(s,m,at);
  if (/^World triggered "Warmup_Start"/i.test(line)) return reset(s,'warmup',s.liveGate?'announcement':null);
  if (/^World triggered "Knife_?Round(?:_Start)?"/i.test(line)) return reset(s,'knife',s.liveGate?'announcement':null);
  if (s.liveGate==='announcement') return;
  // Pode haver vários reinícios consecutivos. Entre eles o servidor imprime
  // o placar anterior e até Round_Start, antes do Match_Start definitivo.
  const nextGate=s.liveGate?'match':null;
  if (/^World triggered "(?:Restart_Round_|Match_Restart)/i.test(line)) {
    reset(s,'waiting',nextGate);
    s.restarting=true;
    return;
  }
  if (/^World triggered "(?:Knife_?Round_End|Warmup_End|Game_Commencing)/i.test(line)) return reset(s,'waiting',nextGate);
  if ((m=/^World triggered "Match_Start"(?: on "([\w/-]{1,39})")?/.exec(line))) {
    reset(s,'live',s.liveGate?'playing':null);
    if (s.tracker?.evidence && at!=null) s.startedAt=at;
    if (m[1]) s.map=m[1];
    return begin(s);
  }
  if (pregame(s)) return;
  if ((m=/^(?:World triggered "Round_Restore(?:d)?[_ "]+|Restoring round\s+)(\d+)/i.exec(line))) {
    return restore(s,Math.max(0,+m[1]-1));
  }
  if (/^World triggered "(?:Match_Interrupted|Match_Aborted)"/.test(line)) s.status='interrupted';
  if (/^(?:Match pause is enabled|World triggered "Match_Paused")/.test(line)) {
    if (s.status!=='paused') s.previous=s.status;
    s.status='paused';
  }
  if (/^(?:Match pause is disabled|Match unpaused|World triggered "Match_Unpaused")/.test(line)) s.status=s.previous||'live';
  if (/^World triggered "(?:Switch_Sides|Teams_Switched|Halftime|Half_Time)"/i.test(line)) {
    swap(s);
    s.status='halftime';
  }
  if (/^World triggered "Overtime(?:_Start)?"/i.test(line)) {
    s.overtime=true;
    s.status='overtime';
  }
  if (/^World triggered "Round_Start"/.test(line)) return begin(s);
  if (/^World triggered "Round_End"/.test(line)) return closeRound(s);
  if ((m=/^Team "(CT|TERRORIST|T)" triggered "[^"]+" \(CT "(\d+)"\) \(T "(\d+)"\)/.exec(line))) {
    return reconcile(s,+m[2],+m[3]);
  }
  if ((m=/^Team "(CT|TERRORIST|T)" scored "(\d+)"/.exec(line))) {
    if (s.restarting) return; // placar anterior ainda é impresso após Restart_Round
    s.totals[sideOf(m[1])] = +m[2];
    if (s.totals.CT!=null && s.totals.TR!=null) {
      const pair=s.totals;
      s.totals={};
      reconcile(s,pair.CT,pair.TR);
    }
  }
  if ((m=/^Game Over:(.*?)\bscore (\d+):(\d+)/i.exec(line))) {
    const ct=+m[2],tr=+m[3];
    if (!s.regulation && ct+tr>s.rounds.length) reconcile(s,ct,tr);
    // Manter a declaração final para comparar com os rounds antes de lançar a súmula.
    s.finalReport={ct,tr,map:/\bde_[a-z0-9_]+\b/i.exec(m[1])?.[0]};
  }
  if (/^(?:Game Over\b|World triggered "(?:Game_Over|Match_End)")/i.test(line)) return finish(s);
}

// Um SteamID64 numérico perde dígitos em Number. Conservar a grafia original
// antes de comparar o ID com o cadastro, mesmo se o emissor omitir aspas.
function parseSnapshot(text) {
  return JSON.parse(text,(key,value,context)=>typeof value==='number' && !Number.isSafeInteger(value) &&
    /^(?:account_?id|steam_?id(?:64)?)$/i.test(key) ? context?.source : value);
}

const timestamp=/^\s*(?:L\s+)?(?:(\d{2})\/(\d{2})\/(\d{4})|(\d{4})-(\d{2})-(\d{2}))\s+-\s+(\d\d):(\d\d):(\d\d)(?:\.(\d+))?(?::|\s+-)\s*/;
// O CS2 pode entregar o fim de um mapa e a preparação seguinte no mesmo POST.
function splitGames(text,regulation=false) {
  const parts=[]
  let closed=regulation, lines=[]
  for(const raw of text.split(/\r?\n/)) {
    const line=raw.replace(timestamp,'').trim()
    if(closed && lines.length && announcement.test(line)) {
      parts.push(lines.join('\n'))
      lines=[]
      closed=false
    }
    // O corte por placar pode dispensar Game Over. Só há separação quando
    // aparece outro anúncio de preparação, nunca dentro do JSON.
    if(/^(?:Game Over\b|Team "|World triggered "(?:Game_Over|Match_End|Match_Aborted|Match_Interrupted)")/i.test(line)
      || line.endsWith('JSON_END') || line.startsWith('{') && line.includes('round_stats')) closed=true
    lines.push(raw)
  }
  return [...parts,lines.join('\n')]
}
function hasPreparation(text) {
  return text.split(/\r?\n/).some(raw=>{
    const line=raw.replace(timestamp,'').trim()
    return announcement.test(line) || /^World triggered "(?:Warmup_Start|Knife_?Round)/i.test(line)
  })
}
function feed(s,text,onSnapshot) {
  const errors = new Set();
  for (let raw of text.split(/\r?\n/)) {
    if (s.status==='finished' || s.status==='interrupted') break;
    if (s.partial) {
      const joined=s.partial+raw;
      if ('JSON_BEGIN'.startsWith(joined) || joined.startsWith('JSON_BEGIN')) raw=joined;
      else errors.add('Bloco incompleto');
      s.partial='';
    }
    const stamp=timestamp.exec(raw);
    const at=stamp && Date.UTC(stamp[3]??stamp[4],(stamp[1]??stamp[5])-1,stamp[2]??stamp[6],
      stamp[7],stamp[8],stamp[9],(stamp[10]??'').padEnd(3,'0').slice(0,3));
    if (s.startedAt!=null && at!=null && at<s.startedAt) continue;
    const line = raw.slice(stamp?.[0].length ?? 0).trim();
    if (!line) continue;
    try {
      if ('JSON_BEGIN'.startsWith(line) && line!=='JSON_BEGIN') { s.partial=line; continue; }
      if (line.startsWith('JSON_BEGIN')) {
        if (s.block!=null) errors.add('Bloco incompleto');
        s.block = line.slice(10);
      } else if (s.block!=null) {
        if (/^(?:World triggered |Team "|Game Over:|"Console<0>"\s+say\s+|".{0,128}<\d+><)/i.test(line)) {
          s.block=null;
          errors.add('Bloco incompleto');
        } else s.block += line;
      } else if (line.startsWith('{')) {
        snapshot(s,parseSnapshot(line),onSnapshot);
        continue;
      }
      if (s.block!=null) {
        if (s.block.length>131072) { s.block=null; throw Error('Bloco muito grande'); }
        if (s.block.endsWith('JSON_END')) {
          const json = s.block.slice(0,-8);
          s.block=null;
          // O CS2 grava objetos player_N consecutivos sem a vírgula exigida
          // pelo JSON. Corrigir só essa fronteira, nunca executar o conteúdo.
          snapshot(s,parseSnapshot(json.replace(/"\s*"(players|player_\d+)"\s*:/g,'","$1":')),onSnapshot);
        }
      } else if (line.length<=4096) {
        event(s,line,at);
      }
    } catch (error) {
      errors.add(error.constructor===Error ? error.message : 'Bloco JSON inválido');
    }
  }
  return [...errors];
}

function project(s,{draft=false}={}) {
  const {status,score,ct,round,map,rounds} = s;
  // No Draft, o dano do round em andamento só entra na média quando o placar o confirma.
  const baseline = draft && round>rounds.length ? s.checkpoints[rounds.length]?.players : null;
  return {status,score:[...score],ct,round,map,rounds:[...rounds],players:Object.values(s.players).map(p=>{
    // Na virada, as duas direções da troca podem chegar em lotes diferentes.
    const team = draft && s.closed && s.switched[p.id] ? teamOf(s,s.switched[p.id]) : p.team;
    const {completeCombat,...fields}=p;
    const result={...fields,team,side:team==null ? null : team===ct ? 'CT' : 'TR'};
    if (draft && p.steamId && completeCombat) {
      for (const key of ['kills','deaths','assists','hs']) result[key] ??= 0;
    }
    for (const field of stats) result[field] ??= null;
    result.kd ??= result.deaths && result.kills!=null ? decimal(result.kills/result.deaths) : null;
    const source = baseline ? baseline[p.id] : p;
    result.adr = source?.adr ?? (rounds.length && source?.damage!=null ? decimal(source.damage/rounds.length) : null);
    result.hsPct ??= result.kills && result.hs!=null ? decimal(result.hs*100/result.kills) : null;
    return result;
  })};
}

function hasTimestamp(text) {
  return text.split('\n').some(line=>timestamp.test(line));
}

module.exports = {create,feed,project,finish,steam,hasTimestamp,splitGames,hasPreparation};
