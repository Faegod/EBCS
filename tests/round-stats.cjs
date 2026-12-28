'use strict';
// Casos sintéticos apenas em memória, sem publicação de placares.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {create,feed,project,steam}=require('../live/engine.cjs');
const {start,win}=require('./helpers/cs2.cjs');
const begin='World triggered "Round_Start"';
const a='"A<1><[U:1:11]><CT>"', b='"B<2><[U:1:12]><CT>"';
const x='"X<3><[U:1:13]><TERRORIST>"', y='"Y<4><[U:1:14]><TERRORIST>"';
const frag=(killer,victim,when='')=>when+killer+' killed '+victim+' with "ak47"';
const at=ms=>'L 12/13/2026 - 10:00:'+ms+': ';
const send=(s,...lines)=>assert.deepEqual(feed(s,lines.join('\n')),[]);
const stats=(players,ct=0,fields='')=>JSON.stringify({name:'round_stats',score_ct:ct,score_t:0,players,fields});
const player=(s,id)=>project(s,{draft:true}).players.find(p=>p.steamId===steam(id));
const reduceTo2v2=Array.from({length:6},(_,i)=>
  '"Reserva<'+(i+5)+'><[U:1:'+(i+15)+']><'+(i<3?'CT':'TERRORIST')+'>" committed suicide with "world"');

test('1v2, abertura, troca no limite e multikill sobrevivem à repetição de fechamento',()=>{
  let s=create();
  send(s,start,...reduceTo2v2,frag(x,b,at('00.500')));
  s=JSON.parse(JSON.stringify(s));
  send(s,frag(a,x,at('05.500')),frag(a,y,at('08')),win,win,'World triggered "Round_End"','Game Over');
  const p=player(s,11),q=player(s,12),r=player(s,13),t=player(s,14);
  assert.deepEqual([p.clutches,p.k2,p.k3,p.k4,p.k5,p.firstKills,p.openingDeaths,p.hs,p.assists,p.deaths],
    [1,1,0,0,0,0,0,0,0,0]);
  assert.deepEqual([r.firstKills,q.openingDeaths,q.kills,t.clutches],[1,1,0,0]);
  assert.deepEqual([p.kast,q.kast,r.kast,t.kast],[100,100,100,0]);
  assert.equal(p.rating,null);
});

test('Sexto jogador conectado não impede a contagem de clutch dos titulares',()=>{
  const s=create();
  s.lineup=Object.fromEntries([11,12,15,16,17,13,14,18,19,20].map((id,i)=>[steam(id),i<5?1:2]));
  s.lineup[steam(21)]=3;
  send(s,start,'"Extra<22><[U:1:21]><CT>" entered the game',...reduceTo2v2,frag(x,b),frag(a,x),frag(a,y),win);
  assert.equal(player(s,11).clutches,1);
  assert.equal(player(s,13).firstKills,1);
  assert.equal(player(s,21).clutches,null);
});

test('KAST usa o tempo do servidor e considera assistência, sobrevivência e restauração',()=>{
  const s=create();
  send(s,start,...reduceTo2v2,frag(x,b,at('00.500')),frag(a,x,at('05.501')),frag(a,y,at('10')),win);
  assert.equal(player(s,12).kast,0);
  const second=win.replace('(CT "1")','(CT "2")');
  send(s,begin,frag(b,y,at('20')),frag(b,x,at('21')),second);
  assert.deepEqual([player(s,12).kast,player(s,12).k2,player(s,11).kast],[50,1,100]);
  send(s,'World triggered "Round_Restore_2"',...reduceTo2v2,frag(y,b,at('24')),frag(a,x,at('30')),
    b+' flash-assisted killing '+x,frag(a,y,at('32')),second);
  assert.deepEqual([player(s,12).kast,player(s,12).k2,player(s,12).openingDeaths],[50,0,2]);
  assert.deepEqual([player(s,11).clutches,player(s,11).k2],[2,2]);
  send(s,start);
  assert.equal(player(s,11).clutches,null);
});

test('troca sem horário fica indeterminada e abate após o ponto permanece no round anterior',()=>{
  const s=create();
  send(s,start,frag(x,b),frag(a,x),win,'World triggered "Round_End"',frag(a,y));
  assert.equal(player(s,12).kast,null);
  assert.equal(player(s,11).clutches,null);
  assert.equal(player(s,11).k2,1);
  assert.equal(player(s,11).firstKills,0);
  send(s,begin,frag(a,y),win.replace('(CT "1")','(CT "2")'));
  assert.deepEqual([player(s,11).k2,player(s,11).firstKills],[1,1]);
});

test('round_stats é cumulativo, aceita decimais, aliases e zeros e não confunde clutchk com vitórias',()=>{
  const s=create();
  const fields='accountid,team,kills,deaths,assists,dmg,hsp,firstk,opening_deaths,clutchk,2K,3K,4K,5K,KAST%,Rating';
  const csv=stats({player_1:'11,3,13,12,0,1400,38,3,1,4,2,1,0,0,76.92,1.21'},13,fields);
  send(s,start,csv,csv);
  const p=player(s,11);
  assert.deepEqual([p.assists,p.hs,p.firstKills,p.openingDeaths,p.clutches,p.k2,p.k3,p.k4,p.k5,p.kast,p.rating],
    [0,5,3,1,null,2,1,0,0,76.92,1.21]);
  send(s,stats({player_1:{accountid:'11',team:3,FK:2,OpenDeaths:3,Clutch:1,k2:4,kast:'70%',rating:0}},13));
  const q=player(s,11);
  assert.deepEqual([q.firstKills,q.openingDeaths,q.clutches,q.k2,q.kast,q.rating],[2,3,1,4,70,0]);
});

test('placar parcial sem eventos não fabrica zeros ou mantém taxas de um round anterior',()=>{
  const s=create();
  send(s,start,stats({player_1:{accountid:11,team:3,kills:3,clutchk:2,kast:110}},2));
  const p=player(s,11);
  assert.deepEqual([p.k2,p.kast,p.firstKills,p.openingDeaths,p.clutches,p.assists,p.hs],
    [null,null,null,null,null,null,null]);
  send(s,stats({player_1:{accountid:11,team:3,kast:100,rating:1.1}},2),
    stats({player_1:{accountid:11,team:3,kills:4}},5));
  assert.deepEqual([player(s,11).rating,player(s,11).kast],[null,null]);
});

test('SteamID64 numérico preserva todos os dígitos e a troca de nick mantém o vínculo',()=>{
  const s=create();
  const raw=stats({player_1:{steamid64:steam(11),team:3,name:'Outro nick',kills:5,'HS%':40}},3)
    .replace('"'+steam(11)+'"',steam(11));
  send(s,start,a+' entered the game',raw);
  assert.equal(project(s).players.length,1);
  assert.equal(player(s,11).nick,'Outro nick');
  assert.equal(player(s,11).hs,2);
  assert.equal(steam(Number(steam(11))),null);
});

if (process.env.EBCS_LOG_DIR) test('logs privados da Glacon com fim confirmado contêm dez súmulas completas por mapa',()=>{
  const fs=require('node:fs'), path=require('node:path');
  const {clean}=require('../live/input.cjs');
  const dir=process.env.EBCS_LOG_DIR;
  let completed=0;
  for (const file of fs.readdirSync(dir).filter(f=>/^2026_12_13_\d+\.log$/.test(f))) {
    const s=create();
    send(s,clean(fs.readFileSync(path.join(dir,file),'utf8')));
    if (s.status!=='finished') continue;
    completed++;
    const rows=project(s,{draft:true}).players;
    assert.equal(rows.length,10);
    for (const p of rows) {
      for (const key of ['kills','deaths','assists','damage','hs','firstKills','openingDeaths','clutches','k2','k3','k4','k5'])
        assert.ok(Number.isInteger(p[key]) && p[key]>=0,key);
      assert.ok(p.hs<=p.kills && p.kast!=null && p.kast>=0 && p.kast<=100);
    }
    for (const key of ['firstKills','openingDeaths'])
      assert.equal(rows.reduce((sum,p)=>sum+p[key],0),s.rounds.length);
  }
  assert.equal(completed,10);
});
