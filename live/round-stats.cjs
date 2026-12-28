'use strict';

// O CS2 publica clutchk (abates em situação de clutch), não o número de
// clutches vencidos. Para este último precisamos dos vivos no instante do ponto.
const counts = ['firstKills','openingDeaths','clutches','k2','k3','k4','k5'];
const fresh = () => ({deaths:[], assists:{}});

function rename(s,from,to) {
  if (!s.combat) return;
  for (const death of s.combat.deaths) {
    if (death.player===from) death.player=to;
    if (death.killer===from) death.killer=to;
  }
  if (s.combat.assists[from]) {
    s.combat.assists[to]=true;
    delete s.combat.assists[from];
  }
}

function death(s,p,killer,at) {
  const round = s.combat ??= fresh();
  if (round.deaths.some(d=>d.player===p.id)) return;
  round.deaths.push({player:p.id,killer:killer?.id ?? null,at});
}

function kast(round,p,kill) {
  const loss = round.deaths.find(d=>d.player===p.id);
  if (kill || round.assists[p.id] || !loss) return 1;
  if (!loss.killer) return 0;
  const trade = round.deaths.find(d=>d.player===loss.killer && d.killer);
  if (!trade || round.deaths.indexOf(trade)<=round.deaths.indexOf(loss)) return 0;
  if (trade.at==null || loss.at==null) return null;
  return Number(trade.at>=loss.at && trade.at-loss.at<=5000);
}

// Um visitante pode aparecer conectado no servidor. Só descarte o excedente
// se os dois quintetos cadastrados estiverem presentes em lados distintos.
function starters(players,lineup) {
  if(!lineup || players.length<=10) return players
  const chosen=[0,1].map(side=>{
    const present=players.filter(p=>p.team===side && lineup[p.steamId])
    const groups=Map.groupBy(present,p=>lineup[p.steamId])
    const full=[...groups.values()].filter(team=>team.length===5)
    return full.length===1 ? full[0] : []
  })
  return chosen.every(team=>team.length===5) ? chosen.flat() : players
}

function clutch(players,deaths,winner) {
  const alive = new Set(players.map(p=>p.id));
  const team = players.filter(p=>p.team===winner);
  // Com apenas parte do 5x5 no log não dá para saber quem ficou sozinho.
  if (team.length!==5 || players.length!==10) return undefined;
  let last;
  for (const d of deaths) {
    alive.delete(d.player);
    const left = team.filter(p=>alive.has(p.id));
    if (left.length===1 && alive.size>1) last=left[0].id;
  }
  return alive.has(last) ? last : null;
}

// Reconstruir a partir do checkpoint torna inofensivos Round_End, placares
// repetidos e os abates entre a vitória e a compra do próximo round.
function confirm(s) {
  const n=s.rounds.length, winner=s.rounds[n-1];
  const previous=s.checkpoints[n-1]?.players ?? {};
  const round=s.combat ??= fresh();
  round.end ??= round.deaths.length;
  const deaths=round.deaths.slice(0,round.end);
  const active=Object.values(s.players).filter(p=>p.team!=null &&
    (p.connected!==false || previous[p.id]?.connected===true || deaths.some(d=>d.player===p.id)));
  const players=starters(active,s.lineup);
  const valid=new Set(players.map(p=>p.id));
  const filtered=players===active ? deaths : deaths.filter(d=>valid.has(d.player) && (!d.killer || valid.has(d.killer)));
  const opening=filtered.find(d=>d.killer);
  const won=clutch(players,filtered,winner);
  for (const p of Object.values(s.players)) {
    const before=previous[p.id];
    const observed=winner!=null && deaths.length>0 && players.includes(p);
    p.completeCombat=observed && (n===1 || !!before?.completeCombat);
    delete p.rating;
    const kills=s.frags[p.id] || 0;
    const delta={firstKills:opening?.killer===p.id,openingDeaths:opening?.player===p.id,
      clutches:won===p.id,k2:kills===2,k3:kills===3,k4:kills===4,k5:kills===5};
    for (const key of counts) {
      const prior=n===1 ? 0 : before?.[key];
      const known=observed && (key!=='clutches' || won!==undefined);
      p[key]=known && prior!=null ? prior+Number(delta[key]) : null;
    }
    const prior=n===1 ? 0 : before?.kast;
    const point=kast(round,p,kills);
    p.kast=observed && prior!=null && point!=null
      ? Math.round(10000*(Math.round(prior*(n-1)/100)+point)/n)/100 : null;
  }
}

module.exports={counts,fresh,rename,death,confirm};
