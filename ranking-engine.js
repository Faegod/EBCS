// Classificação oficial da EBCS. Independente da estimativa usada no sorteio.
(() => {
  'use strict';

  const defaults = Object.freeze({
    monthlyGoal: 4, annualStep: 3, confidence: 4,
    monthlyEvents: 2, monthlyMatches: 6, annualEvents: 6, annualMatches: 18
  });
  const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
  const metric = value => Number.isFinite(value) && value >= 0;
  const key = value => typeof value === 'string' && value.trim().length > 0;

  // As datas são dias civis em Brasília. Sem data de corte, calcula o período fechado.
  function limits(period, config = {}) {
    if (!/^\d{4}(-0[1-9]|-1[0-2])?$/.test(period) || typeof period !== 'string')
      throw new Error('Período inválido.');
    const c = {...defaults, ...config};
    if (c.asOf !== undefined && !validDate(c.asOf)) throw new Error('Data de corte inválida.');
    for (const field of Object.keys(defaults)) {
      if (!Number.isSafeInteger(c[field]) || c[field] < 1) throw new Error('Parâmetro inválido: ' + field);
    }
    const monthly = period.length === 7;
    const months = c.asOf?.startsWith(period + '-') ? Number(c.asOf.slice(5, 7)) : 12;
    const target = monthly ? c.monthlyGoal : c.annualStep * months;
    const offered = c.offered?.[period] ?? target;
    if (!Number.isSafeInteger(offered) || offered < 0) throw new Error('Quantidade de encontros inválida.');
    return {
      goal: Math.min(target, offered),
      minEvents: monthly ? c.monthlyEvents : Math.min(c.annualEvents, c.monthlyEvents * months),
      minMatches: monthly ? c.monthlyMatches : Math.min(c.annualMatches, c.monthlyMatches * months),
      confidence: c.confidence
    };
  }

  // Cada linha representa uma partida individual identificada, nunca um recorte de placar.
  function verified(matches, period = '', asOf) {
    const unique = new Map();
    for (const m of matches) {
      if (!m || m.simulated || m.official === false || !key(m.id) || !key(m.eventId)
          || !Number.isSafeInteger(m.playerId) || m.playerId < 0 || typeof m.won !== 'boolean'
          || !metric(m.rating) || !validDate(m.date) || !m.date.startsWith(period)
          || (asOf && m.date > asOf)) continue;
      const id = m.playerId + ':' + m.id;
      const prev = unique.get(id);
      if (prev && ['eventId','date','won','rating'].some(k => m[k] !== prev[k]))
        throw new Error('Resultados divergentes para a mesma partida.');
      if (!prev) unique.set(id, m);
    }
    return [...unique.values()];
  }

  // Não somar dados parciais como se os campos ausentes fossem zeros.
  function aggregate(rows) {
    const played = rows.length;
    const wins = rows.filter(m => m.won).length;
    const attendance = new Set(rows.map(m => m.eventId)).size;
    const total = field => played && rows.every(m => metric(m[field]))
      ? rows.reduce((sum, m) => sum + m[field], 0) : null;
    const stats = {};
    for (const field of ['kills','deaths','assists','damage','first_kills','opening_deaths',
      'clutches','k2','k3','k4','k5','hs','rounds']) stats[field] = total(field);

    // Médias por round quando há denominadores completos, por partida nos demais casos.
    function mean(field, weight) {
      const sample = rows.filter(m => metric(m[field]));
      if (!sample.length) return null;
      if (weight && sample.every(m => metric(m[weight]) && m[weight] > 0)) {
        return sample.reduce((sum,m) => sum + m[field] * m[weight], 0)
          / sample.reduce((sum,m) => sum + m[weight], 0);
      }
      return sample.reduce((sum,m) => sum + m[field], 0) / sample.length;
    }

    return {
      ...stats, played, wins, attendance, winRate: played ? wins / played * 100 : null,
      rating: mean('rating'), amostras_rating: played,
      kd: stats.deaths > 0 && stats.kills !== null ? stats.kills / stats.deaths : null,
      kr: stats.rounds > 0 && stats.kills !== null ? stats.kills / stats.rounds : null,
      adr: stats.rounds > 0 && stats.damage !== null ? stats.damage / stats.rounds : mean('adr', 'rounds'),
      kast: mean('kast', 'rounds'),
      hs_pct: stats.kills > 0 && stats.hs !== null ? stats.hs / stats.kills * 100 : mean('hs_pct', 'kills'),
      amostras_hs: rows.filter(m => metric(m.hs) || metric(m.hs_pct)).length
    };
  }

  function score(player, rows, rules) {
    const {goal, minMatches, minEvents, confidence} = rules;
    const {played, wins, winRate, rating, attendance, kd, adr, hs_pct, kast, kills, first_kills, clutches} = aggregate(rows);
    const missingMatches = Math.max(0, minMatches - played);
    const missingEvents = Math.max(0, minEvents - attendance);
    const eligible = player.provisional === false && !missingMatches && !missingEvents && goal > 0;
    const adjustedRating = played ? 1 + (rating - 1) * played / (played + confidence) : null;
    const individual = played ? Math.max(0, Math.min(700, (adjustedRating - 0.5) * 700)) : null;
    const collective = played ? (wins + confidence / 2) / (played + confidence) * 200 : null;
    const regularity = played && goal ? Math.min(attendance / goal, 1) * 100 : null;
    const points = regularity === null ? null : individual + collective + regularity;
    return {
      id: player.id, position: null, eligible, points, rating, adjustedRating,
      individual, collective, regularity, played, wins, winRate, attendance,
      missingMatches, missingEvents, goal, minEvents, minMatches, kd, adr, hs_pct, kast, kills, first_kills, clutches
    };
  }

  function compare(a, b) {
    if (a.eligible !== b.eligible) return Number(b.eligible) - Number(a.eligible);
    for (const field of ['points','individual','collective','played','adr','kast']) {
      // Nenhum critério aceita números negativos. O valor ausente vem depois de zero.
      const delta = (b[field] ?? -1) - (a[field] ?? -1);
      if (delta) return delta;
    }
    return 0;
  }

  function rank(players, matches, period, config = {}) {
    const rules = limits(period, config);
    const groups = new Map();
    for (const m of verified(matches, period, config.asOf)) {
      if (!groups.has(m.playerId)) groups.set(m.playerId, []);
      groups.get(m.playerId).push(m);
    }
    const rows = players.map(p => score(p, groups.get(p.id) ?? [], rules)).sort(compare);
    rows.forEach((row, i) => {
      if (row.eligible) row.position = i && !compare(row, rows[i-1]) ? rows[i-1].position : i + 1;
    });
    return rows;
  }

  globalThis.RankingEngine = {rank, limits, defaults, summary: matches => aggregate(verified(matches))};
})();
