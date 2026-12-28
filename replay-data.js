// O mesmo leitor atende o arquivo local no navegador e a projeção pública no receptor.
(() => {
  'use strict';
  const stamp=/^\s*(?:L\s+)?(\d\d\/\d\d\/\d{4}|\d{4}-\d\d-\d\d)\s+-\s+(\d\d):(\d\d):(\d\d(?:\.\d+)?)(?::|\s+-)\s*/;
  const actor=/^"(.{0,128}?)<(\d+)><([^>]{1,40})><(CT|TERRORIST|T|TR)>"\s*/;
  const point=/^\[(-?\d{1,5}) (-?\d{1,5}) (-?\d{1,5})\]\s*/;
  const coords=m=>m && m.slice(1,4).map(Number);
  const types={smokegrenade:['smoke',18],hegrenade:['he',.68],flashbang:['flash',.68],
    incgrenade:['fire',5.5],molotov:['fire',7],decoy:['decoy',15]};
  const bombs={Got_The_Bomb:'pickup',Dropped_The_Bomb:'drop',Planted_The_Bomb:'plant',Defused_The_Bomb:'defuse'};
  const weapons=new Set(('ak47 aug awp bizon cz75a deagle elite famas fiveseven g3sg1 galilar glock hkp2000 '+
    'm249 m4a1 m4a1_silencer mac10 mag7 mp5sd mp7 mp9 negev nova p250 p90 revolver sawedoff scar20 sg556 '+
    'ssg08 tec9 ump45 usp_silencer xm1014 taser knife inferno c4 world').split(' '));
  const gun=w=>w.startsWith('knife')?'knife':weapons.has(w)?w:undefined;
  const invalid='O log não tem uma partida completa com posições e placar final. Confira o arquivo.';
  const maps=['ancient','anubis','cache','dust2','inferno','mirage','nuke'];
  function check(ok,msg=invalid) {
    if (!ok) throw Error(msg);
  }

  function parse(text,official) {
    check(typeof text==='string' && text.length<=12*1024*1024 && !text.includes('\0'));
    const lines=text.split(/\r?\n/);
    check(lines.length<=200000);
    let live=false,match,round,queue=[],day=0,last=0,closed=false,fields;
    const announce=/^"Console<0>"\s+say\s+">>>\s*(?:LIVE\s+LIVE\s+LIVE|BOA\s+SORTE!+)\s*<<<"$/i;
    // A Glacon reinicia a partida várias vezes, inclusive após a faca.
    for (const row of lines) {
      const m=stamp.exec(row);
      if (!m) continue;
      const line=row.slice(m[0].length).trim();
      const now=+m[2]*3600 + +m[3]*60 + +m[4];
      if (last-now>43200) day+=86400;
      last=now;
      const time=day+now;
      if (announce.test(line)) {live=true;continue;}
      const start=/^World triggered "Match_Start" on "(?:de_)?(\w+)"/.exec(line);
      if (start && live) {
        check(!match?.rounds.length,'O arquivo contém mais de uma partida.');
        const date=m[1].replace(/^(\d\d)\/(\d\d)\/(\d{4})$/,'$3-$1-$2');
        match={map:start[1].toLowerCase(),rounds:[],date};
        queue=[];
        round=null;
        continue;
      }
      if (!match) continue;
      const previous=match.rounds.at(-1);
      const complete=official && match.rounds.length===official.score[0]+official.score[1];
      if (complete && (line.includes('JSON_END') || line==='World triggered "Round_Start"')) break;
      if (!round && previous) {
        // Os totais oficiais saem no início da compra seguinte. A C4 ainda
        // pode matar depois do Round_End. Não descartar esses eventos.
        if (line.startsWith('JSON_BEGIN')) fields=null;
        const header=/^"fields"\s*:\s*"([^"]+)"/.exec(line);
        if (header) fields=header[1].split(',').map(x=>x.trim());
        const stats=fields && /^"player_(\d+)"\s*:\s*"([^"]+)"/.exec(line);
        if (stats) {
          const values=stats[2].split(',').map(x=>x.trim());
          const result=['kills','deaths','assists'].map(k=>values[fields.indexOf(k)]);
          if (result.every(v=>/^\d{1,3}$/.test(v)) && values[fields.indexOf('accountid')]!=='0')
            (previous.stats??=new Map()).set(stats[1],result.map(Number));
          continue;
        }
        if (time-previous.end<=7 && line.length<1024 && actor.test(line) &&
            / (?:attacked|killed|committed suicide|(?:flash-)?assisted killing) /.test(line)) {
          previous.rows.push([time,line]);
          continue;
        }
      }
      if (/^(?:Game Over\b|World triggered "(?:Game_Over|Match_End)")/.test(line)) {
        const score=/\bscore (\d+):(\d+)/.exec(line);
        if (score) check(+score[1]+ +score[2]===match.rounds.length);
        closed=true;
        break;
      }
      if (/^World triggered "(?:Match_Interrupted|Match_Aborted|Warmup_Start)"/.test(line)) break;
      const restore=/^(?:World triggered "Round_Restore(?:d)?[_ "]+|Restoring round\s+)(\d+)/i.exec(line);
      if (restore) {
        check(+restore[1]>=1 && +restore[1]<=match.rounds.length+1);
        match.rounds.length=+restore[1]-1;
        round=null;
        queue=[];
        continue;
      }
      if (line==='World triggered "Round_Start"') {
        round={start:time,rows:queue};
        queue=[];
        continue;
      }
      const win=/^Team "(CT|TERRORIST|T)" triggered "([^"]+)" \(CT "(\d+)"\) \(T "(\d+)"\)/.exec(line);
      if (win && round) {
        check(+win[3]+ +win[4]===match.rounds.length+1 && time>=round.start);
        Object.assign(round,{end:time,side:win[1],reason:win[2],scores:[+win[3],+win[4]]});
        match.rounds.push(round);
        round=null;
        fields=null;
      } else if (line.startsWith('"') && line.length<1024) {
        if (round) round.rows.push([time,line]);
        else if (line.includes(' purchased ') || line.includes('_The_Bomb"')) queue.push([time,line]);
      }
    }
    check(match?.rounds.length);
    check(maps.includes(match.map),'Ainda não há radar para este mapa.');
    const final=match.rounds.at(-1).scores;
    check(official || closed || final.every(n=>n===12));
    return project(match,official);
  }

  function project(match,official) {
    const players=[],slots=new Map(),ids=new Map(),rounds=[],score=[0,0];
    const teams=official?.teams.map(t=>t.name) || ['CT inicial','TR inicial'];
    let ct=0,hasPositions=false;
    function player(m) {
      const id=official ? official.steam(m[3]) : m[3]==='STEAM_ID_LAN' || m[3]==='BOT'?null:m[3];
      const slot=m[2];
      let index=ids.get(id) ?? slots.get(slot);
      if (index==null || (id && players[index].id && players[index].id!==id)) {
        check(players.length<64);
        index=players.length;
        players.push({id,nick:m[1].slice(0,64),team:m[4]==='CT'?ct:1-ct});
      }
      if (id) {
        players[index].id=id;
        ids.set(id,index);
      }
      slots.set(slot,index);
      return index;
    }
    for (const r of match.rounds) {
      const events=[];
      // MR12. Na prorrogação, os lados mudam a cada três rounds.
      const n=rounds.length;
      if (n===12 || (n>=27 && n%3===0)) ct=1-ct;
      const winner=r.side==='CT'?ct:1-ct;
      score[winner]++;
      check(r.scores[0]===score[ct] && r.scores[1]===score[1-ct]);
      let defuser;
      for (const [time,line] of r.rows) {
        const m=actor.exec(line);
        if (!m) continue;
        const t=Math.max(0,Math.round((time-r.start)*1000)/1000);
        const rest=line.slice(m[0].length);
        const pos=point.exec(rest);
        const msg=rest.slice(pos?.[0].length||0);
        const combat=/^(attacked|killed|(?:flash-)?assisted killing|blinded for ([\d.]+) by) /.exec(msg);
        if (combat) {
          const other=msg.slice(combat[0].length), victim=actor.exec(other);
          if (!victim) continue;
          const p=player(m),v=player(victim);
          if (combat[2]) {
            const duration=Number(combat[2]);
            if (duration>0 && duration<=10) events.push({t,type:'blind',p:v,v:p,duration});
          } else if (combat[1].endsWith('assisted killing')) {
            events.push({t,type:'assist',p,v});
          } else {
            const tail=other.slice(victim[0].length),target=point.exec(tail);
            if (!pos || !target) continue;
            const type=combat[1]==='killed'?'kill':'hit';
            const weapon=gun(/with "(\w+)"/.exec(tail)?.[1]||'');
            const hp=type==='kill'?0:Number(/\(health "(\d+)"\)/.exec(tail)?.[1]);
            events.push({t,type,p,v,pos:coords(pos),target:coords(target),weapon,hp:Number.isFinite(hp)?hp:undefined});
            hasPositions=true;
          }
          continue;
        }
        const grenade=/^threw (\w+) /.exec(msg);
        const purchase=/^purchased "(\w+)"/.exec(msg);
        const bomb=/^triggered "(\w+)"(?: at bombsite ([AB]))?/.exec(msg);
        if (grenade && Object.hasOwn(types,grenade[1])) {
          const land=point.exec(msg.slice(grenade[0].length));
          const [kind,duration]=types[grenade[1]];
          if (land) events.push({t,type:'grenade',p:player(m),pos:coords(land),kind,duration});
        } else if (purchase && gun(purchase[1])) {
          events.push({t,type:'buy',p:player(m),weapon:gun(purchase[1])});
        } else if (bomb && Object.hasOwn(bombs,bomb[1])) {
          events.push({t,type:bombs[bomb[1]],p:player(m),site:bomb[2]});
        } else if (bomb?.[1].startsWith('Begin_Bomb_Defuse')) {
          defuser=player(m);
        } else if (pos && msg.startsWith('committed suicide')) {
          events.push({t,type:'death',p:player(m),pos:coords(pos)});
        }
      }
      const end=Math.round((r.end-r.start)*1000)/1000;
      if (r.reason.endsWith('Target_Bombed')) events.push({t:end,type:'explode'});
      if (r.reason.endsWith('Bomb_Defused') && !events.some(e=>e.type==='defuse'))
        events.push({t:end,type:'defuse',p:defuser});
      events.sort((a,b)=>a.t-b.t);
      const totals=[];
      for (const [slot,values] of r.stats || []) {
        if (slots.has(slot)) totals.push([slots.get(slot),...values]);
      }
      rounds.push({ct,winner,duration:Math.max(end,events.at(-1)?.t||0)+1,events,totals});
    }
    check(hasPositions);
    if (official) {
      check(official.map===match.map && official.dates.includes(match.date),'O mapa ou a data do arquivo não confere com a súmula.');
      const known=new Set(),order=new Set();
      let anonymous=0;
      for (const player of players) {
        const side=official.teams.findIndex(team=>team.players.some(p=>p.steamUrl?.endsWith('/'+player.id)));
        if (side<0) {
          player.nick='Jogador '+(++anonymous);
          continue;
        }
        const entry=official.teams[side].players.find(p=>p.steamUrl?.endsWith('/'+player.id));
        player.nick=entry.nick;
        known.add(side);
        order.add(side===player.team);
      }
      check(known.size===2 && order.size===1,'As equipes do arquivo não conferem com a súmula.');
      if (order.has(false)) {
        for (const p of players) p.team=1-p.team;
        for (const r of rounds) {r.ct=1-r.ct;r.winner=1-r.winner;}
        score.reverse();
      }
      check(score.every((s,i)=>s===official.score[i]),'O placar do arquivo não confere com a súmula.');
    }
    return {map:match.map,teams,players:players.map(({nick,team})=>({nick,team})),rounds};
  }

  function local(text,game) {
    if (!game) return parse(text);
    const {date,teams,score}=game;
    const dates=[date,new Date(Date.parse(date)+86400000).toISOString().slice(0,10)];
    const map=game.map.toLowerCase().replace(/^de_/,'').replaceAll(' ','').replace(/^dustii$/,'dust2');
    const steam=value=>{
      const id=/^\[U:1:(\d{1,10})\]$/.exec(value);
      return id ? String(76561197960265728n+BigInt(id[1])) : /^\d{17}$/.test(value)?value:null;
    };
    return parse(text,{dates,teams,score,steam,map});
  }

  async function load({replay,log},key) {
    const options={credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)};
    if (!replay && key && log?.length===2 && log.every(Number.isSafeInteger)) {
      const response=await fetch('/api/original/draft/archive/'+log.join('/')+'/log',{
        ...options,mode:'same-origin',headers:{Authorization:'Bearer '+key}
      });
      check(response.ok);
      return parse(await response.text());
    }
    if (/^gz:/.test(replay)) {
      const bytes=Uint8Array.from(atob(replay.slice(3)),c=>c.charCodeAt(0));
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Response(stream).json();
    }
    check(/^(gh|local):[a-f0-9]{64}$/.test(replay));
    const [source,id]=replay.split(':');
    const base=source==='gh'?'https://raw.githubusercontent.com/Faegod/EBCS/refs/heads/draft-dados/replays/':'assets/replays/';
    const response=await fetch(base+id+'.json',options);
    check(response.ok);
    return response.json();
  }
  if (typeof module==='object') module.exports={parse,local};
  else globalThis.EBCSReplayData={local,load};
})();
