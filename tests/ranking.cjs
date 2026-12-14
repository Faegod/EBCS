const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../ranking-engine.js');
const {rank, summary, limits} = globalThis.RankingEngine;

const players = Array.from({length: 6}, (_,id) => Object.freeze({id, provisional: id === 5}));
const month = '2026-01';
function games(playerId, n, values = {}) {
  return Array.from({length: n}, (_,i) => Object.freeze({
    playerId, id: 'm' + i, eventId: 'e' + Math.floor(i / 3), date: month + '-01',
    rating: 1, won: i % 2 === 0, ...values
  }));
}

test('Os três componentes, confiança e limites preservam a precisão', () => {
  const matches = games(0, 6, {rating: 1.25, won: true});
  const [r] = rank(players, matches, month);
  assert.equal(r.rating, 1.25);
  assert.equal(r.adjustedRating, 1.15);
  assert.ok(Math.abs(r.individual - 455) < 1e-9);
  assert.equal(r.collective, 160);
  assert.equal(r.regularity, 50);
  assert.equal(r.winRate, 100);
  assert.equal(r.points, 665);
  assert.equal(r.position, 1);
  assert.deepEqual(rank(players, matches.map(m => ({...m, champion:true})), month)[0], r);
  for (const rating of [0, 3]) {
    const [c] = rank(players, games(0, 15, {rating}), month);
    assert.equal(c.individual, rating ? 700 : 0);
    assert.equal(c.regularity, 100);
    assert.ok(c.points >= 0 && c.points <= 1000);
  }
});

test('Período, corte em Brasília e requisitos do início do ano', () => {
  const feb = games(0, 6, {date:'2026-02-15'}).map(m => ({...m, id:m.id+'b', eventId:m.eventId+'b'}));
  const matches = [...games(0, 6), ...feb];
  const [jan] = rank(players, matches, '2026', {asOf:'2026-01-31'});
  assert.equal(jan.goal, 3);
  assert.equal(jan.played, 6);
  assert.equal(jan.eligible, true);
  const [early] = rank(players, matches, '2026', {asOf:'2026-02-14'});
  assert.equal(early.missingEvents, 2);
  assert.equal(early.missingMatches, 6);
  assert.equal(early.eligible, false);
  const [february] = rank(players, matches, '2026', {asOf:'2026-02-15'});
  assert.equal(february.played, 12);
  assert.equal(february.eligible, true);
  assert.equal(february.goal, 6);
  const [closed] = rank(players, matches, '2026', {asOf:'2027-01-15'});
  assert.equal(closed.goal, 36);
  assert.equal(closed.minEvents, 6);
  assert.equal(closed.minMatches, 18);
  assert.equal(rank(players, matches, month)[0].played, 6);
  assert.equal(rank(players, matches, '2025')[0].points, null);
});

test('Regras configuráveis e períodos inválidos', () => {
  const [r] = rank(players, games(0, 3, {rating: 1.5}), month, {
    offered:{[month]:1}, monthlyEvents:1, monthlyMatches:3, confidence:3
  });
  assert.equal(r.regularity, 100);
  assert.equal(r.adjustedRating, 1.25);
  assert.equal(r.eligible, true);
  assert.throws(() => limits(month, {confidence:0}));
  assert.throws(() => limits('2026-13'));
  assert.throws(() => limits('2026', {asOf:'2026-02-29'}));
});

test('Partidas duplicadas, inválidas, simuladas ou sem resultado não entram no cálculo', () => {
  const [m] = games(0, 1);
  const invalid = [{won:null}, {rating:null}, {date:'2026-01-32'}, {date:null},
    {simulated:true}, {official:false}, {eventId:''}, {id:''}, {playerId:null}];
  const [r] = rank(players, [m, {...m}, ...invalid.map((attrs,i) => ({...m,id:'x'+i,...attrs}))], month);
  assert.equal(r.played, 1);
  assert.equal(r.attendance, 1);
  assert.equal(r.missingEvents, 1);
  assert.equal(r.missingMatches, 5);
  assert.equal(r.position, null);
  assert.throws(() => rank(players, [m, {...m,won:false}], month));
});

test('Desempates, posição compartilhada e identidade em confirmação', () => {
  const rows = rank(players, [
    ...games(0,6,{adr:100,kast:90}), ...games(1,6,{adr:100,kast:90}),
    ...games(2,6,{adr:100,kast:80}), ...games(3,6,{adr:90,kast:99}),
    ...games(4,6,{rating:1.000001}), ...games(5,6,{rating:2})
  ], month);
  assert.deepEqual(rows.map(r => [r.id,r.position]), [[4,1],[0,2],[1,2],[2,4],[3,5],[5,null]]);
  assert.equal(Math.round(rows[0].points), Math.round(rows[1].points));
});

test('Resumo mantém ausências, soma contagens e pondera métricas por round', () => {
  const [a,b] = games(0,2);
  const result = summary([
    {...a,kills:10,deaths:6,rounds:10,adr:100,kast:80,hs:5},
    {...b,kills:20,deaths:9,rounds:30,adr:80,kast:60,hs:7}
  ]);
  assert.equal(result.kills,30);
  assert.equal(result.kd,2);
  assert.equal(result.kr,0.75);
  assert.equal(result.adr,85);
  assert.equal(result.kast,65);
  assert.equal(result.hs_pct,40);
  assert.equal(result.clutches,null);
  assert.equal(result.wins,1);
  assert.equal(result.attendance,1);
  assert.equal(summary([]).rating,null);
  assert.equal(summary([{...a,kills:5},b]).kills,null);
  assert.equal(summary([{...a,kills:5,deaths:0}]).kd,null);
});
