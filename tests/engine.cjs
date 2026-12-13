// Execute na raiz com node --test tests/engine.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../central-engine.js');
const {players, ranks, impact, category, boxes, draw, stats, shuffle} = globalThis.MixEngine;
const ids = players.map(p => p.id);

test('Amostra separa pontuação, impacto e caixa habitual', () => {
  assert.equal(players.length, 33);
  assert.equal(new Set(players.map(p => p.name)).size, players.length);
  assert.equal(ranks[category(0)], 'Média');
  players.forEach((p, index) => {
    assert.equal(p.id, index);
    assert.equal(impact(p.id), Math.round(1000 * (p.rating / 1000) ** 1.5));
    assert.equal(category(p.id), Math.max(0, 5 - Math.floor(p.rating / 500)));
    assert.ok(p.form >= 0 && p.form <= 100);
    assert.notEqual(p.role, p.secondary);
  });
  const a = impact(0), b = impact(1);
  assert.deepEqual(stats([[0], [1]]), {totals:[a, b], balance:Math.round(a / b * 1000) / 10});
});

test('Dados incompletos ou repetidos não viram sorteios', () => {
  assert.throws(() => boxes(ids.slice(1, 20)));
  assert.throws(() => boxes([...ids.slice(0, 19), 0]));
  assert.throws(() => boxes([...ids.slice(0, 19), 77]));
  const rows = boxes(ids.slice(0, 20));
  rows[0].push(rows[1].pop());
  assert.throws(() => draw(rows, 42));
});

test('Embaralhamento reproduzível preserva a lista de entrada', () => {
  const maps = Object.freeze(['Mirage', 'Dust II', 'Inferno', 'Nuke', 'Ancient']);
  const result = shuffle(maps, 0);
  assert.deepEqual(result, shuffle(maps, 0));
  assert.deepEqual(result.slice().sort(), maps.slice().sort());
  assert.notDeepEqual(result, shuffle(maps, 1));
});

for (const size of [20, 30]) {
  test('Sorteio de ' + size + ' confirmados com 100 sementes', () => {
    const input = Object.freeze(ids.slice(0, size));
    const rows = Object.freeze(boxes(input).map(row => Object.freeze(row)));
    assert.deepEqual(rows.flat(), [...input].sort((a,b) => players[b].rating - players[a].rating));
    rows.forEach((row, r) => assert.ok(row.every(id => category(id) === r)));
    const lineups = new Set();
    for (let seed = 0; seed < 100; seed++) {
      const teams = draw(rows, seed);
      assert.equal(teams.length, size / 5);
      assert.deepEqual(new Set(teams.flat()), new Set(input));
      for (const team of teams) {
        assert.equal(team.length, 5);
        team.forEach((id, i) => assert.ok(rows[i].includes(id)));
        assert.equal(team.filter(id => players[id].role === 'AWPer').length, 1);
      }
      assert.ok(stats(teams).balance >= 97, 'Semente ' + seed);
      lineups.add(teams.map(team => team.join(',')).sort().join('|'));
    }
    assert.ok(lineups.size > 1);
    assert.deepEqual(draw(rows, 1234), draw(rows, 1234));
  });
}

test('Trocar reservas ou ajustar caixas não troca o rating do jogador', () => {
  const snapshot = JSON.stringify(players);
  const rows = boxes([...ids.slice(1, 20), 31]);
  [rows[0][2], rows[1][1]] = [rows[1][1], rows[0][2]];
  const teams = draw(rows, 0xffffffff);
  assert.ok(teams.flat().includes(31));
  assert.ok(!teams.flat().includes(0));
  teams.forEach(team => team.forEach((id, i) => assert.ok(rows[i].includes(id))));
  assert.equal(JSON.stringify(players), snapshot);
});
