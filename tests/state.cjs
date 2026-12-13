// Execute na raiz com node --test tests/state.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
globalThis.window = globalThis;
require('../central-engine.js');
require('../central-maps.js');
require('../central-state.js');
const {start, inbox, replace, manageBoxes, swap, sortTeams, sortExtras, encode, decode} = CentralModel;
const seats = ['1A', '1B', '2A', '2B', '3A', '3B'];

function assigned(size) {
  const s = start(size);
  for (const id of [...s.pending]) inbox(s, id, true);
  manageBoxes(s);
  assert.deepEqual(s.boxes, MixEngine.boxes(s.ids));
  return s;
}

function unchanged(s, action) {
  const before = structuredClone(s);
  action();
  assert.deepEqual(s, before);
}

test('Confirmações, pendências e reservas respeitam a ordem da fila até o fechamento', () => {
  const s = start(20);
  assert.deepEqual(s.pending, [18, 19]);
  unchanged(s, () => {
    inbox(s, 32, true);
    replace(s, 32);
    manageBoxes(s);
    sortTeams(s);
    sortExtras(s, 'arenas');
    sortExtras(s, 'maps');
  });
  inbox(s, 0, false);
  assert.ok(s.pending.includes(0));
  inbox(s, 0, true);
  assert.ok(!s.pending.includes(0));
  for (const [out, next] of [[18, 30], [0, 31], [19, 32]]) {
    const position = s.ids.indexOf(out);
    replace(s, out);
    assert.equal(s.ids[position], next);
    assert.ok(s.pending.includes(next));
    assert.ok(!s.pending.includes(out));
    assert.ok(!s.reserves.includes(next));
    unchanged(s, () => manageBoxes(s));
    inbox(s, next, true);
  }
  assert.equal(s.reserves.length, 0);
  unchanged(s, () => replace(s, 1));
  manageBoxes(s);
  assert.deepEqual(new Set(s.boxes.flat()), new Set(s.ids));
  assert.ok(s.log.at(-1).time >= '18:00');
  unchanged(s, () => {
    inbox(s, 31, false);
    manageBoxes(s);
    sortExtras(s, 'maps');
  });
});

test('Ajustes motivados preservam as caixas aprovadas e o primeiro sorteio', () => {
  const s = assigned(20);
  const [[a, b], [c]] = s.boxes;
  unchanged(s, () => {
    replace(s, a);
    assert.equal(swap(s, a, c, '   '), false);
    assert.equal(swap(s, a, b, 'Mesma caixa'), false);
    assert.equal(swap(s, 100, c, 'Ausente'), false);
  });
  assert.equal(swap(s, a, c, 'Revisão técnica'), true);
  assert.equal(s.boxes[0][0], c);
  assert.equal(s.boxes[1][0], a);
  assert.match(s.log.at(-1).note, /Revisão técnica/);
  sortTeams(s);
  const first = structuredClone(s.log.at(-1));
  assert.deepEqual(first.draw.boxes, s.boxes);
  const [[captain, mate], [other, second]] = s.teams;
  unchanged(s, () => {
    assert.equal(swap(s, captain, second, 'Caixas diferentes'), false);
    assert.equal(swap(s, captain, mate, 'Mesmo time'), false);
    assert.equal(swap(s, captain, other, ''), false);
    sortTeams(s, ' ');
  });
  assert.equal(swap(s, captain, other, 'Pedido dos capitães'), true);
  assert.equal(s.teams[0][0], other);
  assert.equal(s.teams[1][0], captain);
  assert.deepEqual(s.boxes, first.draw.boxes);
  const update = s.log.at(-1);
  assert.match(update.note, /Pedido dos capitães/);
  assert.deepEqual(update.snapshot.totals, MixEngine.stats(s.teams).totals);
  assert.equal(update.snapshot.balance, MixEngine.stats(s.teams).balance);
  assert.deepEqual(s.log.find(e => e.draw), first);
  assert.deepEqual(MixEngine.draw(first.draw.boxes, first.draw.seed), first.snapshot.teams);
});

for (const size of [20, 30]) {
  test('Sorteios, histórico reproduzível e link para ' + size + ' participantes', () => {
    const s = assigned(size);
    const count = size / 5;
    sortTeams(s);
    const events = structuredClone(s.log);
    for (const [key, pool, length] of [['arenas', seats, count], ['maps', mixMaps.pool, count - 1]]) {
      sortExtras(s, key);
      unchanged(s, () => sortExtras(s, key, ' '));
      sortExtras(s, key, 'Correção');
      for (const entry of s.log.slice(-2)) {
        if (key === 'maps') assert.equal(entry.poolVersion, 2);
        assert.deepEqual(entry.snapshot[key], MixEngine.shuffle(pool, entry.seed).slice(0, length));
        assert.equal(new Set(entry.snapshot[key]).size, length);
      }
    }
    const previous = structuredClone(s.log.at(-1).snapshot);
    sortTeams(s, 'Novo sorteio aprovado');
    assert.deepEqual(s.arenas, previous.arenas);
    assert.deepEqual(s.maps, previous.maps);
    assert.deepEqual(s.log.slice(0, events.length), events);
    assert.equal(s.log.filter(e => e.draw).length, 2);
    let version = 0;
    for (const {draw, snapshot} of s.log.filter(e => e.snapshot)) {
      assert.equal(snapshot.version, ++version);
      if (draw) assert.deepEqual(MixEngine.draw(draw.boxes, draw.seed), snapshot.teams);
      const link = encode(snapshot);
      assert.deepEqual(decode(link), snapshot);
      assert.ok(!atob(link.slice(6)).includes('Correção'));
    }
  });

  test('Todos os ' + size / 5 + ' times jogam uma vez por rodada e contra cada rival uma vez', () => {
    const n = size / 5;
    const rounds = mixMaps.rounds(n);
    const matches = new Set();
    assert.equal(rounds.length, n - 1);
    for (const pairs of rounds) {
      assert.equal(pairs.length, n / 2);
      assert.deepEqual(pairs.flat().sort(), Array.from({length:n}, (_, i) => i));
      for (const [a,b] of pairs) matches.add([a,b].sort().join('-'));
    }
    assert.equal(matches.size, n * (n - 1) / 2);
  });
}

test('Cada mapa da lista ativa tem uma foto local própria', () => {
  assert.deepEqual(mixMaps.pool, ['Ancient', 'Anubis', 'Cache', 'Dust II', 'Inferno', 'Mirage', 'Nuke']);
  const paths = new Set();
  for (const name of mixMaps.pool) {
    const image = mixMaps.art(name);
    assert.match(image, /alt=""/);
    const [, src] = image.match(/src="(assets\/maps\/[a-z0-9]+\.webp)"/);
    paths.add(src);
    const file = readFileSync(join(__dirname, '..', src));
    assert.equal(file.toString('ascii', 8, 12), 'WEBP');
  }
  assert.equal(paths.size, mixMaps.pool.length);
  assert.equal(mixMaps.art('Overpass'), '');
});

test('A semente 1 reproduz cada versão do histórico de mapas na ordem original', () => {
  const oldMaps = ['Dust II', 'Overpass', 'Anubis', 'Nuke', 'Mirage'];
  const activeMaps = ['Anubis', 'Mirage', 'Nuke', 'Dust II', 'Cache'];
  assert.deepEqual(CentralModel.extras('maps', 6, 1, 1), oldMaps);
  assert.deepEqual(CentralModel.extras('maps', 6, 1, 2), activeMaps);
  assert.deepEqual(CentralModel.extras('maps', 6, 1), activeMaps);
});

test('Links antigos com Overpass ainda abrem sem alterar o sorteio', () => {
  const maps = ['Overpass', 'Inferno', 'Dust II'];
  const link = '#mix1=' + btoa(JSON.stringify([1, start(20).ids, [], maps]));
  assert.deepEqual(decode(link).maps, maps);
});

test('Links malformados, ids, arenas e mapas inválidos são recusados', () => {
  const ids = start(20).ids;
  for (const payload of [
    null, {}, [], [1, ids], [0, ids, [], []], [1.5, ids, [], []],
    [1, ids.slice(1), [], []], [1, [...ids.slice(1), 1], [], []],
    [1, [...ids.slice(1), 99], [], []], [1, ids, seats, []],
    [1, ids, ['1A', '1A', '2A', '2B'], []], [1, ids, ['1A', '1B', '2A', '4A'], []],
    [1, ids, [], ['Mirage']], [1, ids, [], ['Mirage', 'Inferno', 'Mirage']],
    [1, ids, [], ['Overpass', 'Cache', 'Inferno']],
    [1, ids, [], ['Mirage', 'Inferno', 'Fora da lista']]
  ]) {
    assert.equal(decode('#mix1=' + btoa(JSON.stringify(payload))), null);
  }
  for (const hash of ['#outro', '#mix1=', '#mix1=***', '#mix1=' + 'A'.repeat(1001)]) {
    assert.equal(decode(hash), null);
  }
  assert.throws(() => mixMaps.rounds(5), RangeError);
});
