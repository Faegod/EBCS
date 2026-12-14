'use strict';

// Uma instância por mapa. Apenas tipos serializáveis, inclusive o bloco
// recebido pela metade e os checkpoints anteriores à compra de cada round.
const {randomUUID} = require('node:crypto');
const BASE = 76561197960265728n;
const LIMIT = 256;
const stats = ['kills','deaths','assists','damage','hs','mvps','utility','k3','k4','k5'];
const sideOf = value => ['CT','3'].includes(value) ? 'CT' : ['TR','T','TERRORIST','2'].includes(value) ? 'TR' : null;
const teamOf = (s, side) => side === 'CT' ? s.ct : side === 'TR' ? 1-s.ct : null;
const pregame = s => ['knife','warmup'].includes(s.status);
const decimal = value => Math.round(value*100)/100;
const natural = value => /^\d{1,9}(?:\.0+)?$/.test(String(value).trim()) ? Number(value) : null;

function steam(value) {
  const id = String(value).trim();
  const legacy = /^STEAM_[01]:([01]):(\d{1,10})$/.exec(id);
  const account = /^\[U:1:(\d{1,10})\]$/.exec(id);
  const n = legacy ? BigInt(legacy[2])*2n + BigInt(legacy[1])
    : account ? BigInt(account[1])
    : /^\d{17}$/.test(id) ? BigInt(id)-BASE
    : /^\d{1,10}$/.test(id) ? BigInt(id) : 0n;
  return n > 0 && n < 4294967296n ? String(BASE+n) : null;
}

function create({map='',ct=0}={}) {
  return {map,initial:ct,ct,status:'waiting',score:[0,0],round:0,rounds:[],
    players:{},slots:{},departed:{},health:{},checkpoints:{},frags:{},block:null,partial:'',switched:{},
    overtime:false,closed:false,sideChange:-1,totals:{},knifeConfig:false,restarting:false};
}

function player(s, steamId, uid, nick, side) {
  const key = 'u'+uid;
  const id = steamId || (uid != null && s.slots[key]) || 'lan-'+randomUUID();
  const temporary = s.slots[key];
  if (steamId && temporary?.startsWith('lan-') && !s.players[id] && s.players[temporary]) {
    s.players[id]={...s.players[temporary],id,steamId};
    delete s.players[temporary];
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

function reset(s,status) {
  const {players,slots,departed} = s;
  // Espectadores e bots expulsos antes da partida não integram a escalação.
  for (const [id,p] of Object.entries(players)) {
    if (p.connected===false || p.connected==null || p.team==null) delete players[id];
  }
  for (const [slot,id] of Object.entries(slots)) if (!players[id]) delete slots[slot];
  Object.assign(s,create({map:s.map,ct:s.initial}),{players,slots,departed,status});
  for (const p of Object.values(players)) {
    for (const field of [...stats,'adr','hsPct','kd']) delete p[field];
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
    round:n+1,closed:false,switched:{},totals:{},frags:{},health:{}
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
  s.health = {};
  s.round = s.rounds.length+1;
  if (s.score.every(x=>x>=12)) s.overtime = true;
  if (s.status !== 'paused') s.status = s.overtime ? 'overtime' : 'live';
  checkpoint(s);
}

function closeRound(s) {
  for (const [id,count] of Object.entries(s.frags)) {
    if (count>=3 && count<=5) increment(s.players[id],'k'+count);
  }
  s.frags = {};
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
    closeRound(s);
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
  hs:'hs',headshots:'hs',mvp:'mvps',mvps:'mvps',ud:'utility',utility_damage:'utility',
  '3k':'k3','4k':'k4','5k':'k5'};

function snapshot(s,data) {
  if (data?.name !== 'round_stats' || pregame(s)) return;
  const ct = natural(data.score_ct), t = natural(data.score_t);
  if (ct==null || t==null || ct+t>LIMIT) throw Error('Placar inválido');
  if (typeof data.map==='string' && /^[\w/-]{1,39}$/.test(data.map)) s.map = data.map;
  reconcile(s,ct,t);
  const fields = String(data.fields||'').split(',').map(x=>x.trim().toLowerCase());
  const rows = Object.entries(data.players || {}).slice(0,128);
  for (const [slot,row] of rows) {
    const record = typeof row==='string'
      ? Object.fromEntries(row.split(',').map((v,i)=>[fields[i],v.trim()])) : row;
    if (!record || typeof record!=='object') continue;
    const side = sideOf(String(record.team).trim());
    if (!side) continue; // slots vazios e espectadores
    const sid = steam(record.accountid ?? record.steamid);
    // Nas duas Arenas a chave player_N acompanha o userid N da conexão.
    // Uma desconexão invalida esse vínculo, inclusive para STEAM_ID_LAN.
    const uid = natural(record.userid ?? /^player_(\d+)$/.exec(slot)?.[1]);
    // Há snapshots e trocas de lado até para quem saiu no aquecimento.
    if (uid!=null && s.departed['u'+uid]) continue;
    // Sem conta Steam, não juntar automaticamente pessoas por nickname.
    if (!sid && uid==null && !/^player_\d+$|^\d+$/.test(slot)) continue;
    const p = player(s,sid,uid ?? (sid ? null : 'slot'+slot),
      typeof record.name==='string' ? record.name : null,side);
    for (const [source,key] of Object.entries(columns)) {
      const v = natural(record[source]);
      if (v!=null) p[key] = v;
    }
    for (const [source,key] of [['adr','adr'],['hsp','hsPct'],['kdr','kd']]) {
      const v = record[source];
      if (/^\d{1,6}(\.\d+)?$/.test(v) && (key!=='hsPct' || +v<=100)) p[key] = +v;
    }
    if (p.hsPct!=null && p.kills!=null && record.hs==null && record.headshots==null) {
      const count = p.kills*p.hsPct/100;
      if (Math.abs(count-Math.round(count))<0.01) p.hs=Math.round(count);
    }
  }
  begin(s);
  checkpoint(s);
}

const person = /^"(.{0,128}?)<(\d{1,10})><([^>]{0,64})>(?:<([^>]{0,16})>)?"(?: \[[\d .-]+\])? (.*)$/;
function participant(s,m) {
  const p = player(s,steam(m[3]),m[2],m[1],sideOf(m[4]));
  p.connected = true;
  return p;
}

function action(s,m) {
  const msg = m[5];
  const moved = /^switched from team <(\w+)> to <(\w+)>/.exec(msg);
  if (moved) {
    if (s.departed['u'+m[2]]) return;
    const p = participant(s,m);
    const old = sideOf(moved[1]), next = sideOf(moved[2]);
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
      p.connected=false;
      delete s.slots['u'+m[2]];
      s.departed['u'+m[2]]=p.id;
    } else delete s.departed['u'+m[2]];
    return;
  }
  if (pregame(s) || s.status==='paused' || s.status==='interrupted') return;
  if (/^(committed suicide|was killed by the bomb|triggered "MVP")/.test(msg)) {
    begin(s);
    // O servidor ainda emite a morte por "world" logo após a desconexão.
    const departed=s.departed['u'+m[2]];
    const p=departed ? s.players[departed] : participant(s,m);
    if (p) increment(p,msg.startsWith('triggered')?'mvps':'deaths');
    return;
  }
  const hit = /^(attacked|killed|(?:flash-)?assisted killing) (.*)$/.exec(msg);
  if (!hit) return;
  const victim = person.exec(hit[2]+' ');
  if (!victim) return;
  const detail = victim[5];
  const damage = /\(damage "(\d{1,5})"\)/.exec(detail);
  if (hit[1]==='attacked' && !damage) return;
  begin(s);
  const a = participant(s,m), b = participant(s,victim);
  const previousHP=s.health[b.id]??100;
  const remaining=/\(health "(\d+)"\)/.exec(detail);
  if (remaining) s.health[b.id]=+remaining[1];
  if (hit[1]==='killed') increment(b,'deaths');
  if (a===b || (a.team!=null && a.team===b.team)) return;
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
  } else increment(a,'assists');
}

function finish(s) {
  closeRound(s);
  s.status='finished';
}

function event(s,line) {
  let m;
  // Somente o emissor do console sem userid/Steam/lado de jogador.
  if (line==='"Console<0>" say ">>> WARMUP <<<"') {
    if (s.overtime && s.rounds.length>=24) {
      s.status='interrupted';
      return;
    }
    return reset(s,'warmup');
  }
  if (line==='"Console<0>" say ">>> --ROUND FACA-- <<<"') {
    reset(s,'knife');
    s.knifeConfig=true;
    return;
  }
  if (line==='"Console<0>" say ">>> LIVE LIVE LIVE <<<"') {
    s.knifeConfig=false;
    return reset(s,'live');
  }
  if (s.knifeConfig && /^World triggered "(?:Match_Start|Restart_Round_)/.test(line)) return;
  if ((m=person.exec(line))) return action(s,m);
  if (/^World triggered "Warmup_Start"/i.test(line)) return reset(s,'warmup');
  if (/^World triggered "(?:Restart_Round_|Match_Restart)/i.test(line)) {
    reset(s,'waiting');
    s.restarting=true;
    return;
  }
  if (/^World triggered "(?:Warmup_End|Knife_Round_End|Game_Commencing)/i.test(line)) return reset(s,'waiting');
  if (/^World triggered "Knife_?Round(?:_Start)?"/i.test(line)) return reset(s,'knife');
  if ((m=/^World triggered "Match_Start"(?: on "([\w/-]{1,39})")?/.exec(line))) {
    reset(s,'live');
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
  if ((m=/^Game Over:.*?score (\d+):(\d+)/i.exec(line))) {
    if (+m[1]+ +m[2]>s.rounds.length) reconcile(s,+m[1],+m[2]);
  }
  if (/^(?:Game Over\b|World triggered "(?:Game_Over|Match_End)")/i.test(line)) return finish(s);
}

function feed(s,text) {
  const errors = new Set();
  for (let raw of text.split(/\r?\n/)) {
    if (s.status==='finished' || s.status==='interrupted') break;
    raw = s.partial + raw;
    s.partial = '';
    const line = raw.replace(/^\s*(?:L\s+)?(?:\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})\s+-\s+\d\d:\d\d:\d\d(?:\.\d+)?(?:\:|\s+-)\s*/,'').trim();
    if (!line) continue;
    try {
      if ('JSON_BEGIN'.startsWith(line) && line!=='JSON_BEGIN') { s.partial=line; continue; }
      if (line.startsWith('JSON_BEGIN')) {
        if (s.block!=null) errors.add('Bloco incompleto');
        s.block = line.slice(10);
      } else if (s.block!=null) {
        if (/^(?:World triggered |Team "|Game Over:|".{0,128}<\d+><)/.test(line)) {
          s.block=null;
          errors.add('Bloco incompleto');
        } else s.block += line;
      } else if (line.startsWith('{')) {
        snapshot(s,JSON.parse(line));
        continue;
      }
      if (s.block!=null) {
        if (s.block.length>131072) { s.block=null; throw Error('Bloco muito grande'); }
        if (s.block.endsWith('JSON_END')) {
          const json = s.block.slice(0,-8);
          s.block=null;
          // O CS2 grava objetos player_N consecutivos sem a vírgula exigida
          // pelo JSON. Corrigir só essa fronteira, nunca executar o conteúdo.
          snapshot(s,JSON.parse(json.replace(/"\s*"(players|player_\d+)"\s*:/g,'","$1":')));
        }
      } else if (line.length<=4096) event(s,line);
    } catch (error) {
      errors.add(error.constructor===Error ? error.message : 'Bloco JSON inválido');
    }
  }
  return [...errors];
}

function project(s) {
  const {status,score,ct,round,map,rounds} = s;
  return {status,score:[...score],ct,round,map,rounds:[...rounds],players:Object.values(s.players).map(p=>{
    const result={...p,side:p.team==null ? null : p.team===ct ? 'CT' : 'TR'};
    for (const field of stats) result[field] ??= null;
    result.kd ??= p.deaths && p.kills!=null ? decimal(p.kills/p.deaths) : null;
    result.adr ??= rounds.length && p.damage!=null ? decimal(p.damage/rounds.length) : null;
    result.hsPct ??= p.kills && p.hs!=null ? decimal(p.hs*100/p.kills) : null;
    return result;
  })};
}

module.exports = {create,feed,project,finish};
