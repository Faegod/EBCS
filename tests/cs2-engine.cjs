'use strict';
// Entradas sintéticas unitárias. Não representam partidas ou resultados da EBCS.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {create,feed,project,finish} = require('../live/engine.cjs');

const start = 'World triggered "Match_Start" on "de_mirage"';
const round = 'World triggered "Round_Start"';
const ct = '"Teste<1><[U:1:234]><CT>"';
const tr = '"Teste<2><STEAM_ID_LAN><TERRORIST>"';
const other = '"Outro<3><STEAM_1:1:120><CT>"';
const kill = ct+' [0 0 0] killed '+tr+' [1 2 3] with "ak47" (headshot penetrated)';
const assist = other+' assisted killing '+tr;
const attack = ct+' attacked '+tr+' with "hegrenade" (damage "23")';
const live = '"Console<0>" say ">>> LIVE LIVE LIVE <<<"';
const goodLuck = '"Console<0>" say ">>> BOA SORTE!!!!! <<<"';
const restart = 'World triggered "Restart_Round_(1_second)"';
const won = (a,b) => 'Team "CT" triggered "SFUI_Notice_CTs_Win" (CT "'+a+'") (T "'+b+'")';
const send = (s,...lines)=>assert.deepEqual(feed(s,lines.join('\n')),[]);
const block = data=>'JSON_BEGIN'+JSON.stringify({name:'round_stats',score_ct:'1',score_t:'0',...data})+'JSON_END';

test('datas CS2 e legadas, placar pela equipe e estatísticas no último round',()=>{
  const s=create({ct:1});
  send(s,'12/13/2026 - 22:11:03.400 - '+start,'L 10/10/2026 - 13:34:50: '+round,attack,kill,assist);
  assert.equal(s.map,'de_mirage');
  assert.equal(project(s).players[0].kills,1);
  send(s,won(1,0),'World triggered "Round_End"','Game Over: competitive mg_active de_mirage score 1:0 after 2 min',round);
  const view=project(s),[a,b,c]=view.players;
  assert.equal(view.status,'finished');
  assert.deepEqual(view.score,[0,1]);
  assert.deepEqual(view.rounds,[1]);
  assert.equal(a.steamId,'76561197960265962');
  assert.deepEqual([a.kills,a.hs,a.hsPct,a.damage,a.utility,a.adr],[1,1,100,23,23,23]);
  assert.equal(b.deaths,1);
  assert.equal(b.steamId,null);
  assert.equal(c.assists,1);
  assert.equal(c.steamId,'76561197960265969');
});

test('round_stats nativo em linhas fragmentadas, reinício do processo e dados ausentes',()=>{
  let s=create();
  send(s,start,kill,won(1,0));
  const raw=block({round_number:'2',map:'de_nuke',fields:'accountid, team, kills, deaths, dmg, mvp, ud, hsp, 3k, 4k, 5k',
    players:{player_1:'234, 3, 2, 1, 178, 1, 20, 50.00, 0, 0, 0',player_2:'0,0,0,0,0'}});
  send(s,raw.slice(0,5),raw.slice(5,21));
  s=JSON.parse(JSON.stringify(s));
  send(s,'12/13/2026 - 22:11:03.400 - '+raw.slice(21,-4));
  send(s,raw.slice(-4));
  const p=project(s).players[0];
  assert.deepEqual([s.map,s.round,p.kills,p.kd,p.damage,p.mvps,p.hs,p.adr,p.utility,p.assists],['de_nuke',2,2,2,178,1,1,178,20,null]);
  send(s,kill,won(2,0),'Game Over');
  assert.equal(project(s).players[0].kills,3);
  assert.equal(project(s).players[0].hs,2);
});

test('pausa, aquecimento, faca e reinício não acumulam estatísticas',()=>{
  const s=create();
  for(const [name,state] of [['Warmup_Start','warmup'],['Knife_Round_Start','knife']]) {
    send(s,'World triggered "'+name+'"',round,kill,won(1,0),block({}));
    assert.equal(s.status,state);
    assert.deepEqual(s.score,[0,0]);
    assert.equal(project(s).players.length,0);
  }
  send(s,start,'Match pause is enabled',kill);
  assert.equal(s.status,'paused');
  assert.equal(project(s).players.length,0);
  send(s,'Match unpaused',kill,won(1,0));
  assert.equal(s.status,'live');
  send(s,'World triggered "Restart_Round_(1_second)"',start);
  assert.equal(project(s).players[0].kills,null);
  assert.deepEqual(s.score,[0,0]);
});

test('identidades LAN homônimas, desconexão e reutilização de userid',()=>{
  const s=create();
  send(s,tr+' connected, address "10.0.0.1"',tr.replace('<2>','<5>')+' entered the game',tr+' disconnected (reason "quit")');
  const [a,b]=project(s).players;
  assert.notEqual(a.id,b.id);
  assert.equal(a.connected,false);
  assert.equal(b.connected,true);
  send(s,tr+' entered the game');
  assert.equal(project(s).players.length,3);
  assert.ok(!JSON.stringify(project(s)).includes('10.0.0.1'));
});

test('troca de lados por mudança simultânea, também quando empatado',()=>{
  const s=create();
  send(s,start,kill,won(1,0),round,won(1,1),
    '"Teste<1><[U:1:234]>" switched from team <CT> to <TERRORIST>',
    '"Teste<2><STEAM_ID_LAN>" switched from team <TERRORIST> to <CT>');
  assert.equal(s.status,'halftime');
  assert.equal(s.ct,1);
  assert.equal(project(s).players[0].side,'TR');
  send(s,round,'Team "TERRORIST" scored "1" with "5" players','Team "CT" scored "2" with "5" players');
  assert.deepEqual(s.score,[1,2]);
  assert.deepEqual(s.rounds,[0,1,1]);
});

test('restauração explícita e via snapshot descartam somente rounds afetados',()=>{
  const s=create();
  send(s,start,kill,won(1,0),round,kill,won(2,0),round,kill);
  send(s,'World triggered "Round_Restore_2"');
  assert.deepEqual(s.score,[1,0]);
  assert.equal(project(s).players[0].kills,1);
  send(s,kill,won(1,1),round,kill,block({round_number:'2'}));
  assert.equal(project(s).players[0].kills,1);
  assert.deepEqual(s.rounds,[0]);
  send(s,kill,won(2,0));
  assert.deepEqual(s.score,[2,0]);
});

test('prorrogação só após começar novo round, encerramento manual',()=>{
  const s=create();
  send(s,start,won(12,12));
  assert.equal(s.status,'live');
  send(s,round);
  assert.equal(s.status,'overtime');
  assert.equal(s.round,25);
  assert.ok(s.rounds.every(v=>v===null));
  send(s,won(13,12));
  finish(s);
  assert.equal(s.status,'finished');
  assert.deepEqual(s.score,[13,12]);
});

test('mensagens de chat, registros truncados e blocos inválidos não encerram a partida',()=>{
  const s=create();
  send(s,start,ct+' say "Game Over: score 13:0"',ct+' say "JSON_BEGIN"',ct+' killed "Teste',ct+' say "'+kill+'"');
  assert.equal(s.status,'live');
  assert.equal(project(s).players.length,0);
  assert.equal(feed(s,'JSON_BEGIN{invalido}JSON_END').length,1);
  assert.equal(feed(s,'JSON_BEGIN{\n'+won(1,0)).length,1);
  assert.deepEqual(s.score,[1,0]);
});

test('multikills contabilizadas uma única vez, mesmo com placares repetidos',()=>{
  const s=create();
  send(s,start);
  for(const n of [3,4,5]) {
    for(let i=0;i<n;i++) send(s,kill.replace('<2>','<'+(10+i)+'>'));
    send(s,won(n-2,0),won(n-2,0),'World triggered "Round_End"',round);
  }
  const [p]=project(s).players;
  assert.deepEqual([p.k3,p.k4,p.k5],[1,1,1]);
});

test('faca da LAN, reinícios, CSV sem vírgulas e placar residual',()=>{
  const s=create();
  send(s,'"Console<0>" say ">>> --ROUND FACA-- <<<"',start,
    'World triggered "Restart_Round_(3_seconds)"',start,round,kill,won(1,0));
  assert.equal(s.status,'knife');
  assert.deepEqual(s.score,[0,0]);
  send(s,'"Console<0>" say ">>> LIVE LIVE LIVE <<<"','World triggered "Restart_Round_(1_second)"',
    'Team "CT" scored "1" with "5" players','Team "TERRORIST" scored "0" with "5" players',start,
    tr+' entered the game','JSON_BEGIN{','"name":"round_stats","score_ct":"0","score_t":"0",',
    '"fields":"accountid, team, dmg"','"players":{','"player_2":"0,2,0.00"','"player_1":"234,3,0.00"','}}JSON_END',kill);
  assert.deepEqual(s.score,[0,0]);
  const [a,b]=project(s).players;
  assert.equal(a.deaths,1);
  assert.equal(b.damage,0);
});

test('ao vivo ignora preparo e chat de jogador desde o vínculo, mesmo sem marcador de faca',()=>{
  const s=create({requireLive:true,map:'de_mirage'});
  const snapshot=block({map:'de_nuke',players:{player_1:{accountid:234,team:3,kills:8}}});
  send(s,ct+' entered the game',tr+' entered the game',start,round,attack,kill,assist,won(1,0),snapshot,
    ct+' say "!live"',tr+' say_team "!LIVE"',ct+' say ">>> LIVE LIVE LIVE <<<"',
    '"Console<0><[U:1:234]><CT>" say ">>> BOA SORTE!!!!! <<<"',
    'World triggered "Knife_Round_End"',restart,start,round,kill,won(1,0),snapshot,
    'Match pause is enabled','World triggered "Halftime"','World triggered "Match_End"',
    'Game Over: competitive de_nuke score 13:1 after 30 min');
  assert.equal(s.status,'waiting');
  assert.equal(s.round,0);
  assert.deepEqual(s.score,[0,0]);
  assert.equal(s.map,'de_mirage');
  assert.deepEqual(project(s).players.map(p=>[p.connected,p.kills,p.damage,p.deaths]),
    [[true,null,null,null],[true,null,null,null]]);
  send(s,live,live,goodLuck,restart,round,kill,snapshot,won(1,0),'Game Over');
  assert.equal(s.status,'waiting');
  assert.equal(s.round,0);
  assert.deepEqual(s.score,[0,0]);
  send(s,start,round,kill,won(1,0),live,goodLuck);
  assert.equal(s.status,'live');
  assert.deepEqual(s.rounds,[0]);
  assert.equal(project(s).players[0].kills,1);
});

test('ambos os anúncios sobrevivem a lotes, reinícios consecutivos e blocos truncados',()=>{
  for (const [marker,broken] of [[live,'JSON_BEGIN{'],[goodLuck,'JSON_B']]) {
    let s=create({requireLive:true});
    assert.deepEqual(feed(s,broken+'\nL 12/13/2026 - 10:20:11: '+marker),['Bloco incompleto']);
    s=JSON.parse(JSON.stringify(s));
    send(s,restart,'Team "TERRORIST" scored "1"','Team "CT" scored "0"',round,block({}),start);
    assert.equal(s.status,'live');
    send(s,restart,round,kill,block({}),'Game Over');
    assert.equal(s.status,'waiting');
    assert.deepEqual(s.score,[0,0]);
    assert.equal(project(s).players.length,0);
    send(s,start,attack,kill,won(1,0),'Game Over');
    assert.equal(s.status,'finished');
    assert.deepEqual(s.score,[1,0]);
    assert.equal(project(s).players[0].damage,23);
  }
});

test('voltar ao aquecimento ou à faca exige novo anúncio, inclusive em replay da Glacon',()=>{
  for (const marker of ['"Console<0>" say ">>> WARMUP <<<"','"Console<0>" say ">>> --ROUND FACA-- <<<"']) {
    const s=create();
    send(s,marker,start,round,kill,won(1,0),restart,start,block({}));
    assert.deepEqual(s.score,[0,0]);
    send(s,live,start,kill,won(1,0));
    assert.deepEqual(s.score,[1,0]);
    send(s,marker,'World triggered "Warmup_End"','World triggered "Game_Commencing"',
      'World triggered "Knife_Round_End"',restart,start,round,kill,won(1,0),block({}),'Game Over');
    assert.equal(s.round,0);
    assert.deepEqual(s.score,[0,0]);
    assert.equal(project(s).players[0].kills,null);
    send(s,goodLuck,start,kill,won(1,0));
    assert.equal(project(s).players[0].kills,1);
  }
});

test('quem saiu no aquecimento não é reativado por suicídio, snapshot ou troca de lado',()=>{
  const s=create();
  send(s,ct+' disconnected (reason "quit")',ct+' [0 0 0] committed suicide with "world"',start,
    block({fields:'accountid,team,kills',players:{player_1:'234,3,0'}}),
    '"Teste<1><STEAM_ID_LAN>" switched from team <CT> to <TERRORIST>');
  assert.equal(project(s).players.length,0);
});

// Fixtures privadas extraídas de manha.rar. Os totais aqui são por equipe
// inicial CT/TR, enquanto o Game Over do servidor mostra os lados finais.
if (process.env.EBCS_LOG_DIR) {
  const fs=require('node:fs');
  const path=require('node:path');
  const {clean}=require('../live/input.cjs');
  const games=[
    ['095553',6,13],['095643',6,13],['105856',10,13],['105859',13,9],
    ['115639',13,8],['115642',13,10],['123949',13,8],['123957',13,15],
    ['132647',13,1],['132833',12,14],['141716',13,5],['142035',11,13]
  ];
  for (const [file,a,b] of games) test('Arena · '+file,()=>{
    const raw = fs.readFileSync(path.join(process.env.EBCS_LOG_DIR,'2026_12_13_'+file+'.log'),'utf8');
    const s=create({requireLive:true});
    let announced=false;
    for (const line of clean(raw).split('\n')) {
      assert.deepEqual(feed(s,line),[]);
      if (line.endsWith(live)) announced=true;
      if (!announced) {
        assert.ok(['waiting','warmup','knife'].includes(s.status));
        assert.equal(s.round,0);
      }
    }
    const v=project(s);
    assert.deepEqual(v.score,[a,b]);
    assert.equal(v.rounds.length,a+b);
    assert.equal(v.rounds.filter(n=>n===0).length,a);
    assert.equal(v.rounds.filter(n=>n===1).length,b);
    assert.equal(v.players.filter(p=>p.kills>0).length,10);
    if (a+b>24) {
      assert.equal(v.status,'interrupted');
      assert.ok(s.overtime);
      assert.ok(!raw.includes('Game Over:'));
    } else {
      assert.equal(v.status,'finished');
      assert.equal(v.ct,1);
      assert.ok(raw.includes('score '+b+':'+a+' after'));
      assert.equal(v.players.length,10);
      assert.equal(v.players.filter(p=>p.team===0).length,5);
      assert.ok(v.players.every(p=>p.steamId && p.nick && p.damage>0 && p.deaths>0));
    }
  });
}
