const {test} = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
require('../central-maps.js');
require('../live-engine.js');

test('Sextangular abre a segunda rodada com saldos, pontos e resultados reproduzíveis', () => {
  const sim = LiveEngine.create(6, [], 2);
  const initial = sim.snapshot();
  assert.equal(initial.round, 2);
  assert.equal(initial.results.length, 1);
  assert.ok(initial.games.every(g => g.score[0] + g.score[1] === 19));
  assert.ok(initial.standings.every(row => row.played === 1));
  assert.ok(initial.standings.some(row => row.points === 3 && row.diff > 0));
  assert.ok(initial.standings.some(row => row.points === 0 && row.diff < 0));
  sim.finishRound();
  assert.deepEqual(sim.reset(), initial);
  assert.throws(() => LiveEngine.create(6, [], 6), RangeError);
});

function checkStats({score, stats, finished}) {
  const rounds = score[0] + score[1];
  assert.ok(Math.max(...score) <= 13 && rounds <= 24);
  assert.equal(finished, Math.max(...score) === 13 || rounds === 24);
  const sum = (team, field) => team.reduce((total, p) => total + p[field], 0);
  stats.forEach((team, i) => {
    assert.equal(team.length, 5);
    assert.ok(team.every(player => player.deaths <= rounds));
    assert.equal(sum(team, 'kills'), sum(stats[1 - i], 'deaths'));
    assert.ok(sum(team, 'assists') <= sum(team, 'kills'));
    assert.ok(sum(team, 'kills') >= score[i] * 5);
  });
}

for (const count of [4, 6]) {
  test(`Frags dos ${count} times incluem fase de pontos, semifinais e final`,()=>{
    const sim=LiveEngine.create(count)
    const initial=sim.snapshot()
    let state=initial
    while (!state.done) state=sim.finishRound()
    assert.equal(state.frags.length,count*5)
    const games=[...state.results,state].flatMap(r=>r.games)
    state.frags.forEach(({team,slot,kills,rank},i)=>{
      const total=games.reduce((sum,g)=>{
        const side=[g.a,g.b].indexOf(team)
        return sum+(side<0?0:g.stats[side][slot-1].kills)
      },0)
      assert.equal(total,kills)
      assert.equal(rank,1+state.frags.filter(p=>p.kills>kills).length)
      if(i) assert.ok(state.frags[i-1].kills>=kills)
    })
    assert.deepEqual(sim.reset().frags,initial.frags)
  })
  test(`LIVE com ${count} times contabiliza só os jogos encerrados e preserva as estatísticas`, () => {
    const sim = LiveEngine.create(count, []);
    let state = sim.snapshot();
    assert.equal(state.map, mixMaps.pool[0]);
    assert.equal(state.round, 1);
    assert.ok(state.games.every(game => !game.finished));
    assert.ok(state.standings.every(row => row.played === 0));
    state = sim.step();
    const decided = state.games.find(game => game.finished);
    assert.ok(decided && state.games.some(game => !game.finished));
    assert.equal(state.standings[0].points, 3);
    assert.equal(state.standings.at(-1).points, 0);
    assert.equal(state.standings[0].diff, -state.standings.at(-1).diff);
    assert.equal(state.standings.filter(row => row.played).length, 2);
    state = sim.finishRound();
    assert.deepEqual(state.results[0].games.find(game => game.a === decided.a), decided);
    assert.ok(state.standings.some(row => row.points === 1 && row.draws === 1));
    assert.ok(state.games.every(game => game.score.every(n => n === 0)));
    assert.equal(state.round, 2);
  });

  test(`LIVE com ${count} times respeita o sorteio, o turno único e o reinício`, () => {
    const maps = Object.freeze(mixMaps.pool.slice().reverse().slice(0, count - 1));
    const sim = LiveEngine.create(count, maps);
    const initial = sim.snapshot();
    assert.deepEqual([initial.map, ...initial.upcoming.map(r => r.map)], maps);
    const expected = mixMaps.rounds(count).map(pairs => pairs.map(([a,b]) => [a+1,b+1]));
    assert.deepEqual(initial.upcoming.map(r => r.pairs), expected.slice(1));
    let state = initial;
    for (let i = 0; i < 24 * (count - 1) && state.phase === 'points'; i++) {
      state.games.forEach(checkStats);
      state = sim.step();
    }
    assert.equal(state.phase, 'semis');
    assert.equal(state.round, count);
    assert.deepEqual(state.upcoming, []);
    const rounds = state.results;
    assert.deepEqual(rounds.map(r => r.map), maps);
    assert.deepEqual(rounds.map(r => r.games.map(g => [g.a, g.b])), expected);
    const games = rounds.flatMap(r => r.games);
    assert.ok(games.every(game => game.finished));
    games.forEach(checkStats);
    state.standings.forEach((row, i, all) => {
      const margins = games.filter(g => [g.a,g.b].includes(row.team))
        .map(g => (g.score[0] - g.score[1]) * (g.a === row.team ? 1 : -1));
      assert.equal(row.played, count - 1);
      assert.equal(row.wins, margins.filter(n => n > 0).length);
      assert.equal(row.draws, margins.filter(n => n === 0).length);
      assert.equal(row.losses, margins.filter(n => n < 0).length);
      assert.equal(row.points, row.wins * 3 + row.draws);
      assert.equal(row.diff, margins.reduce((a,b) => a+b, 0));
      if (i) {
        const prev = all[i-1];
        assert.ok(prev.points > row.points || (prev.points === row.points && prev.diff >= row.diff));
      }
    });
    assert.deepEqual(sim.reset(), initial);
    for (let i = 1; i < count; i++) sim.finishRound();
    assert.deepEqual(sim.snapshot(), state);
  });

  test(`LIVE com ${count} times avança só vencedores de MD3 e decide o título em MD1`, () => {
    const sim = LiveEngine.create(count);
    const initial = sim.snapshot();
    let state = initial;
    for (let i = 1; i < count; i++) state = sim.finishRound();
    const table = state.standings;
    const top = table.map(row => row.team);
    assert.deepEqual(state.semis.map(s => [s.a,s.b]), [[top[0],top[3]],[top[1],top[2]]]);
    const wins = [[0,0],[0,0]];
    for (let tick = 0; tick < 200 && state.phase === 'semis'; tick++) {
      const previous = state;
      state = sim.step();
      assert.deepEqual(state.standings, table);
      assert.equal(state.champion, null);
      const completed = state.round === previous.round ? state : state.results.at(-1);
      completed.games.forEach((game,j) => {
        const i = state.semis.findIndex(s => s.a === game.a && s.b === game.b);
        if (game.finished && !previous.games[j].finished) {
          const [a,b] = game.score;
          assert.notEqual(a,b);
          assert.ok(!previous.semis[i].winner);
          wins[i][a > b ? 0 : 1]++;
        }
      });
      state.semis.forEach(({a,b,score,winner},i) => {
        assert.deepEqual(score,wins[i]);
        assert.equal(winner,score[0] === 2 ? a : score[1] === 2 ? b : null);
      });
    }
    assert.equal(state.phase,'final');
    assert.equal(state.games.length,1);
    assert.deepEqual([state.games[0].a,state.games[0].b],state.semis.map(s => s.winner));
    const maps = state.results.filter(r => r.phase === 'semis');
    assert.ok(maps.length === 2 || maps.length === 3);
    assert.equal(new Set([...maps,state].map(r => r.map)).size,maps.length+1);
    if (count === 6) assert.equal(maps[2].games.length,1);
    const extra = maps.flatMap(r => r.games).filter(g => Math.min(...g.score) >= 12);
    assert.ok(extra.length);
    for (const game of extra) {
      assert.equal((Math.max(...game.score)-16)%3,0);
      assert.ok(Math.abs(game.score[0]-game.score[1]) >= 2);
    }
    const end = sim.finishRound();
    const {a,b,score} = end.games[0];
    assert.ok(end.done);
    assert.notEqual(score[0],score[1]);
    assert.equal(end.champion,score[0]>score[1]?a:b);
    assert.deepEqual(end.standings,table);
    assert.deepEqual(sim.step(),end);
    assert.deepEqual(sim.finishRound(),end);
    assert.deepEqual(sim.reset(),initial);
    for (let i=0;i<end.round;i++) state=sim.finishRound();
    assert.deepEqual(state,end);
  });
}
