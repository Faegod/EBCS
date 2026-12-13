// A base pública de demonstração só é substituída ao abrir um histórico local.
(() => {
  'use strict';

  const ranks = ['Alta', 'Média alta', 'Média', 'Média baixa', 'Baixa'];
  const archive = globalThis.mixLocal?.base;
  const players = archive?.players ?? [
    // Apelido, rating, função principal, alternativa e forma recente (0 a 100).
    ['Nox',   1820, 'Entry',   'Suporte', 74],
    ['Zimo',  2790, 'AWPer',   'Entry',   87],
    ['Juba',  1140, 'Suporte', 'IGL',     61],
    ['Tupi',  2160, 'IGL',     'Suporte', 82],
    ['Mika',   930, 'Lurker',  'Entry',   64],
    ['Kero',  2460, 'Entry',   'Lurker',  90],
    ['Nilo',  1590, 'Lurker',  'Suporte', 68],
    ['Volt',   610, 'Suporte', 'Entry',   57],
    ['Duna',  2980, 'IGL',     'AWPer',   86],
    ['Miro',  1320, 'AWPer',   'Suporte', 78],
    ['Koda',  2680, 'Entry',   'AWPer',   83],
    ['Orbe',   730, 'IGL',     'Suporte', 71],
    ['Lira',  1440, 'Lurker',  'Entry',   70],
    ['Caju',  1950, 'AWPer',   'Lurker',  80],
    ['Risco', 2040, 'Suporte', 'IGL',     76],
    ['Íon',   1030, 'Entry',   'Suporte', 69],
    ['Rumo',  2320, 'AWPer',   'Entry',   85],
    ['Brasa', 2540, 'Lurker',  'AWPer',   69],
    ['Foz',    540, 'Suporte', 'Entry',   72],
    ['Sol',   1690, 'IGL',     'Suporte', 66],
    ['Lume',  2390, 'Suporte', 'IGL',     74],
    ['Ziri',  1760, 'Lurker',  'Entry',   83],
    ['Ás',    2880, 'AWPer',   'Lurker',  90],
    ['Pico',   830, 'Entry',   'Suporte', 54],
    ['Lobo',  1250, 'IGL',     'AWPer',   77],
    ['Jade',  2600, 'Suporte', 'Lurker',  85],
    ['Sabiá', 1510, 'Entry',   'Suporte', 80],
    ['Nero',  2220, 'IGL',     'Entry',   83],
    ['Faro',   680, 'Lurker',  'Suporte', 62],
    ['Zuni',  1370, 'AWPer',   'Entry',   65],
    ['Vox',   1630, 'Suporte', 'IGL',     73],
    ['Cais',  2090, 'Entry',   'Lurker',  65],
    ['Runa',   950, 'Lurker',  'IGL',     68]
  ].map(([name, rating, role, secondary, form], id) => ({id, name, rating, role, secondary, form}));

  const impacts = players.map(p => p.rating === null ? null : Math.round(1000 * (p.rating / 1000) ** 1.5));
  const impact = id => impacts[id];
  const category = id => players[id].rating === null ? -1 :
    [2500, 2000, 1500, 1000, 0].findIndex(min => players[id].rating >= min);
  const total = team => team.reduce((sum, id) => sum + impact(id), 0);

  function stats(teams) {
    const totals = teams.map(total);
    const balance = totals.length ? Math.round(1000 * Math.min(...totals) / Math.max(...totals)) / 10 : 0;
    return {totals, balance};
  }

  function validate(ids) {
    if (![20, 30].includes(ids.length) || ids.some(id => !Number.isInteger(id) || !players[id]?.rating) ||
        new Set(ids).size !== ids.length) {
      throw new Error('O mix precisa de 20 ou 30 jogadores diferentes.');
    }
  }

  function boxes(ids) {
    validate(ids);
    const sorted = [...ids].sort((a, b) => players[b].rating - players[a].rating || a - b);
    const width = ids.length / ranks.length;
    return ranks.map((_, i) => sorted.slice(i * width, (i + 1) * width));
  }

  // Mulberry32 reproduz a mesma sequência para a mesma semente, inclusive zero.
  function generator(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6D2B79F5) >>> 0;
      let n = Math.imul(state ^ state >>> 15, state | 1);
      n ^= n + Math.imul(n ^ n >>> 7, n | 61);
      return ((n ^ n >>> 14) >>> 0) / 4294967296;
    };
  }

  function shuffled(input, random) {
    const array = [...input];
    for (let i = array.length - 1; i > 0; --i) {
      const j = Math.floor(random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }

  const shuffle = (input, seed) => shuffled(input, generator(seed));

  // O custo de uma equipe depende só dos cinco jogadores. Conta as funções
  // principais cobertas e dá crédito parcial a alternativas para as vagas.
  function measure(team) {
    let sum = 0, best = 0, second = 0, form = 0, awpers = 0;
    const roles = new Set();
    for (const id of team) {
      const p = players[id];
      const value = impact(id);
      sum += value;
      form += p.form ?? 0;
      if (value > best) {
        second = best;
        best = value;
      } else if (value > second) second = value;
      roles.add(p.role);
      if (p.role === 'AWPer') awpers++;
    }
    const missing = team.length - roles.size;
    for (const id of team) roles.add(players[id].secondary);
    const roleCost = (missing + team.length - roles.size) / (2 * team.length);
    return {sum, pair:best + second, form, roleCost, extra:Math.max(0, awpers - 1)};
  }

  // Minimiza a diferença relativa entre extremos. Uma repetição de AWPer
  // pesa mais do que toda a escala dos outros critérios juntos.
  function cost(metrics) {
    let min = Infinity, minPair = Infinity, minForm = Infinity;
    let max = 0, maxPair = 0, maxForm = 0, roles = 0, extra = 0;
    for (const m of metrics) {
      min = Math.min(min, m.sum);
      max = Math.max(max, m.sum);
      minPair = Math.min(minPair, m.pair);
      maxPair = Math.max(maxPair, m.pair);
      minForm = Math.min(minForm, m.form);
      maxForm = Math.max(maxForm, m.form);
      roles += m.roleCost;
      extra += m.extra;
    }
    // Os placares não trazem funções ou datas suficientes para inferir forma recente.
    if (archive) return .8 * (1 - min / max) + .2 * (1 - minPair / maxPair);
    return extra + .55 * (1 - min / max) + .20 * roles / metrics.length +
      .15 * (1 - minPair / maxPair) + .10 * (1 - minForm / maxForm);
  }

  function draw(rows, seed) {
    validate(rows.flat());
    if (rows.length !== ranks.length || rows.some(row => row.length !== rows[0].length)) {
      throw new Error('Cada caixa deve ter uma vaga por equipe.');
    }
    const random = generator(seed);
    const trials = new Map();
    // Mantém a primeira caixa como âncora. Cada troca dentro de uma caixa
    // conserva o número de jogadores e a ocupação de todas as equipes.
    for (let attempt = 0; attempt < 48; attempt++) {
      const columns = rows.map(row => shuffled(row, random));
      const teams = rows[0].map((_, i) => columns.map(row => row[i]));
      const metrics = teams.map(measure);
      let score = cost(metrics);
      for (let pass = 0; pass < 5; pass++) {
        const before = score;
        for (let r = 1; r < rows.length; r++) {
          for (let i = 0; i < teams.length; i++) {
            for (let j = i + 1; j < teams.length; j++) {
              const a = teams[i], b = teams[j];
              const oldA = metrics[i], oldB = metrics[j];
              [a[r], b[r]] = [b[r], a[r]];
              metrics[i] = measure(a);
              metrics[j] = measure(b);
              const candidate = cost(metrics);
              if (candidate < score) score = candidate;
              else {
                [a[r], b[r]] = [b[r], a[r]];
                metrics[i] = oldA;
                metrics[j] = oldB;
              }
            }
          }
        }
        if (score === before) break;
      }
      // Reencontrar uma composição em outra ordem não dá bilhetes extras.
      const key = teams.map(team => team.join(',')).sort().join('|');
      trials.set(key, {teams, score, balance:stats(teams).balance});
    }
    // Sorteia entre soluções próximas do melhor custo. Dentro desse grupo
    // prioriza as de equilíbrio excelente sempre que houver alguma.
    const options = [...trials.values()];
    const best = Math.min(...options.map(t => t.score));
    const close = options.filter(t => t.score <= best + .01);
    const excellent = close.filter(t => t.balance >= 97);
    const pool = excellent.length ? excellent : close;
    return shuffled(pool[Math.floor(random() * pool.length)].teams, random);
  }

  globalThis.MixEngine = {players, ranks, impact, category, boxes, draw, stats, shuffle};
})();
