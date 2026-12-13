// A imagem é gerada do registro selecionado, inclusive ao rever um sorteio anterior.
(() => {
  const ink = '#f5f3ed';
  const gold = '#e6c279';
  const muted = '#c5c6c8';
  const tones = ['#ffdb53', '#ff857e', '#ff7fe6', '#cf9dff', '#91b4ff'];
  const display = '600 48px "Barlow", sans-serif';
  const title = '400 76px Anton, sans-serif';
  const body = '500 36px Inter, sans-serif';

  async function crest() {
    // Uma imagem file:// pode impedir a leitura do canvas pelo navegador.
    if (location.protocol === 'file:') return null;
    const logo = new Image();
    logo.src = 'assets/ebcs-160.webp';
    try {
      await logo.decode();
      return logo;
    } catch {
      return null;
    }
  }

  window.mixPoster = async function ({teams, arenas = [], maps = [], date, version, balance, totals}) {
    const {players, ranks} = window.MixEngine;
    if (![4, 6].includes(teams?.length) || !date || version == null || !Number.isFinite(balance) ||
      teams.some((team, i) => team.length !== 5 || team.some(id => !players[id]) || !Number.isFinite(totals?.[i]))) {
      throw Error('Conclua a formação dos times antes de gerar a imagem.');
    }
    const [logo] = await Promise.all([
      crest(), ...[title, display, body].map(font => document.fonts.load(font).catch(() => []))
    ]);

    const canvas = document.createElement('canvas');
    const footer = 280 + teams.length / 2 * 552;
    canvas.width = 1200;
    canvas.height = footer + 196;
    const ctx = canvas.getContext('2d');
    const percentage = balance.toLocaleString('pt-BR', {minimumFractionDigits: 1, maximumFractionDigits: 1});
    const format = teams.length === 4 ? 'QUADRANGULAR' : 'SEXTANGULAR';

    function rect(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
    function text(value, x, y, width, font, color = ink, align = 'left') {
      ctx.fillStyle = color;
      ctx.font = font;
      ctx.textBaseline = 'middle';
      ctx.textAlign = align;
      ctx.fillText(value, x, y, width);
    }

    rect(0, 0, canvas.width, canvas.height, '#101113');
    if (logo) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighten';
      ctx.drawImage(logo, 36, 8, 148, 164);
      ctx.restore();
    } else {
      text('EBCS', 36, 92, 148, title, gold);
    }
    text(format, 208, 72, 620, title);
    text(date, 208, 144, 584, body, muted);
    text(percentage + '%', 1164, 72, 284, title, gold, 'right');
    text('Equilíbrio de impacto', 1164, 144, 352, body, muted, 'right');
    rect(36, 192, 1128, 2, '#4b4d51');
    text('Glacon · Brasília', 36, 232, 520, body);
    text('DEMONSTRAÇÃO  /  Versão ' + version, 1164, 232, 568, body, gold, 'right');

    teams.forEach((ids, i) => {
      const x = 36 + i % 2 * 580;
      const y = 280 + Math.floor(i / 2) * 552;
      const arena = arenas[i] ? 'Bancada ' + arenas[i] : 'A definir';
      rect(x, y, 548, 84, '#292b2e');
      text('TIME ' + String(i + 1).padStart(2, '0'), x + 20, y + 42, 200, '400 48px Anton, sans-serif');
      text(arena, x + 528, y + 42, 292, '600 40px "Barlow", sans-serif', gold, 'right');
      ids.forEach((id, row) => {
        const cy = y + 120 + row * 72;
        rect(x, cy - 36, 548, 72, row % 2 ? '#17191b' : '#1d1f22');
        // As duas barras inclinadas têm a cor da caixa usada na tabela de CS Rating.
        ctx.save();
        ctx.transform(1, 0, -.18, 1, x + 20, cy);
        rect(0, -16, 6, 32, tones[row]);
        rect(10, -16, 6, 32, tones[row]);
        ctx.restore();
        const rank = row === 0 ? ranks[row] + ' · Capitão' : ranks[row];
        text(rank, x + 52, cy, 200, '600 42px "Barlow", sans-serif', tones[row]);
        text(players[id].name, x + 528, cy, 268, display, ink, 'right');
      });
      rect(x, y + 444, 548, 2, '#494b4f');
      text('Impacto', x + 20, y + 480, 232, body, muted);
      text(totals[i].toLocaleString('pt-BR'), x + 528, y + 480, 272, display, ink, 'right');
    });

    rect(36, footer, 1128, 2, '#4b4d51');
    text('Mapas da fase de grupos', 36, footer + 52, 644, body, muted);
    text('Prêmio de R$ ' + teams.length * 5 * 15, 1164, footer + 52, 448, body, ink, 'right');
    if (!maps.length) text('Aguardando sorteio', 36, footer + 120, 1128, display);
    maps.forEach((map, i) => {
      const width = 1128 / maps.length;
      const x = 36 + i * width;
      text((i + 1) + 'º', x, footer + 120, 44, display, gold);
      text(map, x + 52, footer + 120, width - 68, display);
    });
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('Não foi possível gerar o PNG.')), 'image/png');
    });
  };
})();
