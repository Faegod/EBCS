// Entrada privada completa. Somente os campos públicos abaixo chegam ao Pages.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
require('../ranking-engine.js');
const hash = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const label = s => typeof s==='string' && s.trim() && s.length<=160 && !/[<>&\x00-\x1f]/.test(s);
const validDate = s => typeof s==='string' && /^\d{4}-\d\d-\d\d$/.test(s)
  && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
const numFields = ['kills','deaths','assists','damage','rounds','first_kills','opening_deaths',
  'clutches','k2','k3','k4','k5','hs','adr','kast','hs_pct'];
const unique = list => new Set(list).size===list.length;

function compile(input,base,previous={},today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date())) {
  assert(input.fingerprint===base.fingerprint,'Confira a versão e os identificadores da base.');
  const {players}=base;
  const known=id=>Number.isSafeInteger(id) && players[id]?.id===id;
  const confirmed=id=>known(id) && players[id].provisional===false;
  const savedLinks=previous.fingerprint===base.fingerprint ? previous.links || [] : [];
  const links=(input.links ?? savedLinks.map(link=>({...link,confirmed:true}))).map(({playerId,confirmed:ok,steamId,nick,avatar})=>{
    assert(confirmed(playerId) && ok===true && typeof steamId==='string' && /^7656\d{13}$/.test(steamId),'Vínculo inválido');
    assert(!nick || label(nick));
    assert(!avatar || /^https:\/\/(avatars\.((akamai|fastly)\.)?steamstatic\.com|steamcdn-a\.akamaihd\.net)\/[\w./-]+$/.test(avatar));
    return {playerId,steamId,nick,avatar};
  });
  assert(unique(links.map(l=>l.playerId)) && unique(links.map(l=>l.steamId)),'Vínculo repetido');
  const config={...RankingEngine.defaults,offered:{}};
  for(const key of Object.keys(RankingEngine.defaults)) config[key]=input.config?.[key]??config[key];
  for(const [period,n] of Object.entries(input.config?.offered||{})){
    config.offered[period]=n;
    RankingEngine.limits(period,config);
  }
  RankingEngine.limits(today.slice(0,4),config);
  const matches=[], medals=[], matchIds=new Set();
  assert(unique(input.events.map(e=>e.id)),'Evento repetido');
  for(const e of input.events){
    assert(e.official===true && !e.simulated && label(e.id) && validDate(e.date) && e.date<=today,'Evento inválido');
    assert(!e.format || label(e.format));
    const participants=new Map();
    for(const game of e.matches){
      assert(label(game.id) && !matchIds.has(game.id) && game.confirmed===true && !game.simulated,'Partida repetida ou sem confirmação');
      matchIds.add(game.id);
      assert(unique(game.rows.map(r=>r.playerId)) && game.rows.length,'Participante repetido ou ausente');
      for(const r of game.rows){
        const {playerId,won,rating}=r;
        assert(known(playerId) && typeof won==='boolean' && Number.isFinite(rating) && rating>=0,'Resultado incompleto');
        if(r.team){
          assert(!participants.get(playerId) || participants.get(playerId)===r.team,'Equipe divergente no evento');
          participants.set(playerId,r.team);
        } else if(!participants.has(playerId)) participants.set(playerId,null);
        const m={id:game.id,eventId:e.id,date:e.date,format:e.format,playerId,won,rating};
        for(const [key,value] of Object.entries({map:game.map,team:r.team,opponent:r.opponent,score:r.score})){
          if(value!=null){assert(label(value));m[key]=value;}
        }
        for(const field of numFields){
          if(r[field]==null) continue;
          assert(Number.isFinite(r[field]) && r[field]>=0);
          if(['kast','hs_pct'].includes(field)) assert(r[field]<=100);
          else if(field!=='adr') assert(Number.isSafeInteger(r[field]));
          m[field]=r[field];
        }
        matches.push(m);
      }
    }
    if(e.champion){
      const {team,roster,score}=e.champion;
      assert(label(team) && (!score || label(score)) && Array.isArray(roster) && roster.length && unique(roster));
      for(const [id,side] of participants){
        if(side) assert((side===team)===roster.includes(id),'Escalação incompatível com a equipe campeã');
      }
      for(const playerId of roster){
        assert(confirmed(playerId) && participants.has(playerId),'Campeão sem participação confirmada');
        medals.push({type:'mix',period:e.date,eventId:e.id,format:e.format,team,score,playerId,
          teammates:roster.filter(id=>id!==playerId),title:'Campeão do mix'});
      }
    }
  }
  matches.sort((a,b)=>a.date.localeCompare(b.date));
  const closed={};
  for(const period of new Set(matches.flatMap(m=>[m.date.slice(0,4),m.date.slice(0,7)]))){
    if(period>=today.slice(0,period.length)) continue;
    const annual=period.length===4;
    const rows=RankingEngine.rank(players,matches,period,config);
    closed[period]=rows.filter(r=>r.played);
    const titles=annual?['Jogador do Ano','Vice-campeão anual','Terceiro colocado anual','Elite EBCS']:
      ['Ouro mensal','Prata mensal','Bronze mensal','Top 5 mensal'];
    for(const r of rows.filter(r=>r.position && r.position<=5)){
      medals.push({playerId:r.id,type:annual?'year':'month',period,position:r.position,
        points:r.points,title:titles[Math.min(3,r.position-1)]});
    }
  }
  const audit=[...(previous.audit||[])];
  const changes=[];
  for(const [period,rows] of Object.entries(previous.closed||{})){
    const records=list=>list.filter(m=>m.date.startsWith(period));
    if(hash(rows)!==hash(closed[period]||[]) ||
      hash(records(previous.matches))!==hash(records(matches))) changes.push(period);
  }
  for(const old of previous.medals||[]){
    if(old.type==='mix' && !medals.some(m=>hash(m)===hash(old))) changes.push(old.eventId);
  }
  if(changes.length){
    assert(label(input.correction),'Correção de histórico exige motivo público em correction.');
    audit.push({date:today,reason:input.correction,affected:[...new Set(changes)],previous:hash(previous)});
  }
  return {fingerprint:base.fingerprint,links,config,matches,closed,medals,audit};
}

async function publish(input){
  require('../central-dados.js');
  require('../ranking-data.js');
  const refresh = input==='--avatares';
  const result=refresh ? EBCSSeason : compile(JSON.parse(fs.readFileSync(input,'utf8')),ebcsPublic,EBCSSeason);
  if(refresh || process.env.STEAM_WEB_API_KEY){
    assert(result.fingerprint===ebcsPublic.fingerprint,'Confira a versão da base antes de sincronizar.');
    const {avatars}=require('../live/draft-steam.cjs');
    const photos=await avatars(result.links.map(link=>link.steamId));
    for(const link of result.links){
      if(photos.has(link.steamId)) link.avatar=photos.get(link.steamId);
    }
    console.log('Avatares da Steam recebidos: %d de %d',photos.size,result.links.length);
  }
  fs.writeFileSync(path.join(__dirname,'../ranking-data.js'),'globalThis.EBCSSeason = '+JSON.stringify(result)+';\n');
}
if(require.main===module) publish(process.argv[2]).catch(error=>{
  console.error(error.message);
  process.exitCode=1;
});
module.exports=compile;
