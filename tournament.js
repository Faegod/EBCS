// Cenas do quadrangular. Cada quadro depende apenas do tempo do player.
(() => {
  const ink = '#f5f3ed';
  const muted = '#b8b8b6';
  const gold = '#d6bf83';
  const rule = '#404144';
  const accent = id => id === 1 ? gold : ink;
  const surface = id => id === 1 ? '#302b20' : '#1c1e21';
  const ease = (t, start, length) => {
    const x = Math.max(0, Math.min(1, (t - start) / length));
    return x * x * (3 - 2 * x);
  };
  const mix = (a, b, amount) => a + (b - a) * amount;

  function layer(ctx, opacity, draw) {
    if (opacity <= 0) return;
    ctx.save();
    ctx.globalAlpha *= opacity;
    draw();
    ctx.restore();
  }

  function label(ctx, text, x, y, size, color = ink, align = 'left', face = 'Barlow Condensed') {
    ctx.fillStyle = color;
    ctx.font = '600 ' + size + 'px "' + face + '", sans-serif';
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  function fill(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  // Três barras da EBCS acompanham o time em todas as etapas.
  function team(ctx, id, x, y, size) {
    const color = accent(id);
    ctx.save();
    ctx.translate(x + size * .25, y);
    ctx.transform(1, 0, -.35, 1, 0, 0);
    for (let n = 0; n < 3; n++) {
      fill(ctx, n * size * .21, -size * .26, size * .13, size * .52, color);
    }
    ctx.restore();
    label(ctx, 'Time ' + id, x + size * 1.1, y, size, color);
  }

  const rounds = [
    { rival: 4, outcome: 'Vitória', points: 3 },
    { rival: 2, outcome: 'Empate', points: 1 },
    { rival: 3, outcome: 'Derrota', points: 0 }
  ];
  // Mesma ordem no término dos grupos e na entrada das semifinais.
  const ranking = [
    { id: 2, won: 2, drawn: 1, lost: 0 },
    { id: 3, won: 2, drawn: 0, lost: 1 },
    { id: 1, won: 1, drawn: 1, lost: 1 },
    { id: 4, won: 0, drawn: 0, lost: 3 }
  ];
  const rankY = rank => 272 + rank * 152;

  function groupMatches(ctx, t) {
    let sum = 0;
    rounds.forEach(({ rival, outcome, points }, i) => {
      const clock = t - 2 * i;
      const reward = ease(clock, .68, .32);
      sum += points * ease(clock, 1.16, .42);
      layer(ctx, .48 + .52 * ease(clock, 0, .4), () => {
        const y = 344 + i * 190;
        fill(ctx, 60, y - 88, 1080, 2, rule);
        label(ctx, (i + 1) + 'ª rodada', 80, y - 32, 46, muted);
        label(ctx, 'Time 1', 80, y + 32, 64, gold);
        label(ctx, '×', 259, y + 32, 54, muted);
        label(ctx, 'Time ' + rival, 332 + 84 * (1 - ease(clock, 0, .44)), y + 32, 64);
        layer(ctx, reward, () => {
          label(ctx, outcome, 644, y + 20 * (1 - reward), 64);
          label(ctx, '+' + points, 1112, y, 88, points ? gold : muted, 'right');
        });
      });
    });
    const points = Math.round(sum);
    label(ctx, points + (points === 1 ? ' ponto' : ' pontos'), 1120, 136, 88, gold, 'right');
  }

  function standings(ctx, arrival, shift) {
    const opacity = arrival * (1 - shift);
    layer(ctx, opacity, () => {
      const headers = [['Pos.', 132], ['Equipe', 352], ['V', 650], ['E', 775], ['D', 900], ['Pts', 1052]];
      for (const [name, x] of headers) label(ctx, name, x, 132, 52, muted, 'center');
    });
    ranking.forEach(({ id, won, drawn, lost }, rank) => {
      const y = rankY(rank);
      layer(ctx, opacity, () => {
        fill(ctx, 60, y - 64, 1080, 128, surface(id));
        [won, drawn, lost, won * 3 + drawn].forEach((value, i) => {
          label(ctx, value, [650, 775, 900, 1052][i], y, i === 3 ? 76 : 60, accent(id), 'center');
        });
      });
    });
  }

  function groups(ctx, t) {
    const arrival = ease(t, 6.12, 1);
    const rowReveal = ease(t, 6.86, .48);
    layer(ctx, 1 - ease(t, 5.9, .55), () => groupMatches(ctx, t));
    standings(ctx, arrival, 0);
    ranking.forEach(({ id }, rank) => {
      const y = rankY(rank);
      layer(ctx, arrival, () => label(ctx, (rank + 1) + 'º', 132, y, 60, muted, 'center'));
      if (id === 1) {
        team(ctx, id, mix(72, 228, arrival), mix(136, y, arrival), mix(104, 72, arrival));
      } else {
        layer(ctx, rowReveal, () => team(ctx, id, 228 + (1 - rowReveal) * 76, y, 72));
      }
    });
  }

  // As posições externas fazem a primeira semi. O 4º usa a pista
  // da direita enquanto os dois times do meio descem para a segunda.
  const bracket = [
    { rank: 0, start: .45, y: 190, wins: [2.88, 3.88] },
    { rank: 3, start: .45, y: 332, wins: [] },
    { rank: 1, start: .93, y: 608, wins: [4.85] },
    { rank: 2, start: .93, y: 750, wins: [5.49, 6.19] }
  ];

  function connect(ctx, y, progress, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    const x = 610;
    for (const sign of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x, y + sign * 71);
      ctx.lineTo(x + 68 * progress, y + sign * 71);
      ctx.lineTo(x + 68 * progress, y + sign * 71 * (1 - progress));
      ctx.stroke();
    }
    fill(ctx, x + 68, y - 2, progress * 72, 4, color);
  }

  function semis(ctx, t) {
    const shift = ease(t, .34, .48);
    standings(ctx, 1, shift);
    const progression = ease(t, 2.1, .44);
    layer(ctx, progression, () => {
      label(ctx, 'Semi 1', 64, 68, 56, muted);
      label(ctx, 'Semi 2', 64, 486, 56, muted);
      label(ctx, 'Final', 772, 68, 56, muted);
      connect(ctx, 261, 1, rule);
      connect(ctx, 679, 1, rule);
      fill(ctx, 950, 332, 3, 276, rule);
      fill(ctx, 948, 426, 7, 90, '#0c0d0e');
      label(ctx, '×', 951, 474, 68, muted, 'center');
    });

    bracket.forEach(({ rank, start, y, wins }) => {
      const id = ranking[rank].id;
      const move = ease(t, start, 1.44);
      const fourth = rank === 3;
      const routeX = fourth ? 564 * (ease(t, .45, .51) - ease(t, 1.63, .48)) : 0;
      const rowY = mix(rankY(rank), y, fourth ? ease(t, .96, .67) : move);
      const rankX = mix(132, 135, move) + routeX;
      const nameX = mix(228, 204, move) + routeX;
      const score = wins.filter(time => t >= time).length;
      const lastPoint = wins[score - 1];
      const pulse = score ? 1 - ease(t, lastPoint, .4) : 0;
      layer(ctx, shift, () => fill(ctx, 60 + routeX, rowY - 64, 550, 128, surface(id)));
      label(ctx, (rank + 1) + 'º', rankX, rowY, 60, muted, 'center');
      team(ctx, id, nameX, rowY, 72);
      layer(ctx, progression, () => {
        label(ctx, score, 544, rowY, 72 + pulse * 22, accent(id), 'center');
      });
      if (score === 2) {
        const advance = ease(t, lastPoint, .52);
        const finalY = y === 190 ? 261 : 679;
        layer(ctx, advance, () => {
          connect(ctx, finalY, advance, accent(id));
          team(ctx, id, 788 - (1 - advance) * 80, finalY, 76);
        });
      }
    });
  }

  function final(ctx, t, video, art) {
    const game = video?.readyState >= 2 ? video : art?.lan;
    const finish = ease(t, 5.45, .5);
    if (game && (game.videoWidth || game.naturalWidth)) {
      const size = 848 - 92 * finish;
      const x = (1200 - size) / 2;
      const y = 130 - 36 * finish;
      ctx.drawImage(game, x, y, size, size);
      // Igual à máscara da bancada na seção da comunidade.
      for (const horizontal of [true, false]) {
        const edge = ctx.createLinearGradient(x, y, x + (horizontal ? size : 0), y + (horizontal ? 0 : size));
        edge.addColorStop(0, '#0c0d0e');
        edge.addColorStop(.06, '#0c0d0e00');
        edge.addColorStop(.92, '#0c0d0e00');
        edge.addColorStop(1, '#0c0d0e');
        fill(ctx, x, y, size, size, edge);
      }
    }
    // Cada dígito indica o vencedor de um round do mapa decisivo.
    const sequence = '211212' + '211121' + '221211' + '21121';
    const played = sequence.slice(0, Math.floor(ease(t, .25, 5.15) * sequence.length));
    const first = played.split('1').length - 1;
    const second = played.length - first;
    team(ctx, 1, 60, 118, 80);
    team(ctx, 2, 816, 118, 80);
    label(ctx, first, 486, 118, 116, gold, 'center');
    label(ctx, '×', 600, 118, 66, muted, 'center');
    label(ctx, second, 714, 118, 116, ink, 'center');
    fill(ctx, 64, 214, 1072, 2, rule);
    const total = first + second;
    if (total) {
      const bar = first / total * 1072;
      fill(ctx, 64, 210, bar, 8, gold);
      fill(ctx, 64 + bar, 210, 1072 - bar, 8, ink);
    }
    const announce = ease(t, 5.93, .32);
    layer(ctx, announce, () => {
      label(ctx, 'Time 1 campeão', 600, 852 + (1 - announce) * 48, 92, gold, 'center');
    });
  }

  window.drawTournament = (ctx, index, elapsed, video, art) => {
    if (index === 4) groups(ctx, elapsed);
    if (index === 5) semis(ctx, elapsed);
    if (index === 6) final(ctx, elapsed, video, art);
  };
})();
