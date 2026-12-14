// Simulação local do mix. Não lê jogadores nem grava resultados.
(() => {
  'use strict';

  function match([a, b]) {
    const lineup = () => Array.from({length:5}, () => ({kills:0, deaths:0, assists:0}));
    return {a, b, score:[0, 0], stats:[lineup(), lineup()], finished:false};
  }

  function play(game, random, knockout) {
    const alive = game.stats.map(team => team.slice());
    // Cada eliminação tira a vítima do round, inclusive da lista de possíveis autores.
    while (alive[0].length && alive[1].length) {
      const side = random(2);
      const allies = alive[side], enemies = alive[1 - side];
      const killer = allies[random(allies.length)];
      const [victim] = enemies.splice(random(enemies.length), 1);
      killer.kills++;
      victim.deaths++;
      const helper = allies[random(allies.length)];
      if (helper !== killer && random(2)) helper.assists++;
    }
    const winner = alive[0].length ? 0 : 1;
    const {score} = game;
    // Cada bloco de seis rounds empatado abre outra prorrogação MR3.
    const played = score[0] + score[1];
    const target = played < 24 ? 13 : 16 + 3 * Math.floor((played - 24) / 6);
    score[winner]++;
    game.finished = score[winner] === target || (!knockout && played === 23);
  }

  function standings(count, rounds) {
    const rows = Array.from({length:count}, (_, i) => ({
      team:i + 1, points:0, played:0, wins:0, draws:0, losses:0, diff:0
    }));
    for (const {games} of rounds) {
      for (const {a, b, score, finished} of games) {
        if (!finished) continue;
        [a, b].forEach((team, i) => {
          const row = rows[team - 1];
          const margin = score[i] - score[1 - i];
          row.played++;
          row.diff += margin;
          row[margin > 0 ? 'wins' : margin < 0 ? 'losses' : 'draws']++;
          row.points = 3 * row.wins + row.draws;
        });
      }
    }
    return rows.sort((a, b) => b.points - a.points || b.diff - a.diff || a.team - b.team);
  }

  function dailyFrags(count, rounds) {
    // O mesmo número de jogador identifica uma vaga fixa dentro de cada time.
    const rows = Array.from({length:count * 5}, (_, i) => ({
      team:Math.floor(i / 5) + 1, slot:i % 5 + 1, kills:0
    }));
    for (const {games} of rounds) {
      for (const {a,b,stats} of games) {
        stats.forEach((players, side) => {
          const offset = ((side ? b : a) - 1) * 5;
          players.forEach((player, i) => rows[offset + i].kills += player.kills);
        });
      }
    }
    rows.sort((a,b) => b.kills - a.kills);
    rows.forEach((row,i) => {
      row.rank = i && row.kills === rows[i-1].kills ? rows[i-1].rank : i + 1;
    });
    return rows;
  }

  function create(count, maps = [], openingRound = 1) {
    const schedule = mixMaps.rounds(count).map((pairs, i) => ({
      round:i + 1,
      map:mixMaps.pool.includes(maps[i]) || maps[i] === 'Overpass' ? maps[i] : mixMaps.pool[i],
      pairs:pairs.map(([a, b]) => [a + 1, b + 1])
    }));
    const total = schedule.length;
    if (!Number.isInteger(openingRound) || openingRound < 1 || openingRound > total) {
      throw new RangeError('Rodada inicial inválida.');
    }
    const playoffs = [...mixMaps.pool].sort((a, b) =>
      Number(schedule.some(r => r.map === a)) - Number(schedule.some(r => r.map === b)));
    let seed, current, results, semis, champion, table;
    // Gerador de Park–Miller. Reiniciar repete a apresentação inteira.
    function random(limit) {
      seed = seed * 16807 % 2147483647;
      return Math.floor(seed / 2147483647 * limit);
    }

    function start({round, map, pairs, phase = 'points', mapNumber = null}) {
      return {round, map, phase, mapNumber, games:pairs.map(match)};
    }

    function snapshot() {
      const rounds = [...results, current];
      return structuredClone({
        ...current, total, done:champion !== null, results, semis, champion,
        standings:table ?? standings(count, rounds),
        frags:dailyFrags(count, rounds),
        upcoming:schedule.slice(current.round)
      });
    }

    function nextStage() {
      const round = current.round + 1;
      results.push(current);
      if (round <= total) return start(schedule[round - 1]);
      if (current.phase === 'points') {
        table = standings(count, results);
        semis = [0, 1].map(i => ({
          a:table[i].team, b:table[3 - i].team, score:[0, 0], winner:null
        }));
      }
      const active = semis.filter(series => !series.winner);
      if (active.length) {
        const mapNumber = round - total;
        return start({phase:'semis', round, mapNumber, map:playoffs[mapNumber - 1],
          pairs:active.map(({a,b}) => [a,b])});
      }
      return start({phase:'final', round, mapNumber:1, map:playoffs[3],
        pairs:[semis.map(series => series.winner)]});
    }

    function advance() {
      for (const game of current.games) {
        if (game.finished) continue;
        play(game, random, current.phase !== 'points');
        if (!game.finished || current.phase === 'points') continue;
        const side = game.score[0] > game.score[1] ? 0 : 1;
        const winner = side === 0 ? game.a : game.b;
        if (current.phase === 'final') {
          champion = winner;
          return;
        }
        const series = semis.find(s => s.a === game.a);
        series.score[side]++;
        if (series.score[side] === 2) series.winner = winner;
      }
      if (current.games.every(game => game.finished)) current = nextStage();
    }

    function reset() {
      // Na primeira rodada, o 20º round decide um jogo e outro segue até o empate.
      seed = 591;
      results = [];
      current = start(schedule[0]);
      champion = null;
      semis = [];
      table = null;
      while (current.round < openingRound) advance();
      for (let i = 0; i < 19; i++) advance();
      return snapshot();
    }

    function step() {
      if (!champion) advance();
      return snapshot();
    }

    function finishRound() {
      const round = current.round;
      while (!champion && current.round === round) advance();
      return snapshot();
    }

    reset();
    return {snapshot, reset, step, finishRound};
  }

  window.LiveEngine = {create};
})();
