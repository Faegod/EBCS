(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const board = document.querySelector('.mix-grid');
  const replay = document.querySelector('.mix-replay');
  const easing = 'cubic-bezier(.2,.7,.2,1)';
  const chevron = 'M4 20L20 12L36 20V26L20 18L4 26Z';
  const star = 'M20 0L22 6L29 6L24 10L26 16L20 12L14 16L16 10L11 6L18 6Z';
  const insignia = [
    star + ' M3 24L20 15L37 24V30L20 21L3 30Z M6 33L20 26L34 33V38L20 31L6 38Z',
    chevron + ' M7 30L20 23L33 30V35L20 28L7 35Z M10 12L20 7L30 12V7L20 2L10 7Z',
    chevron + ' M7 30L20 23L33 30V35L20 28L7 35Z',
    chevron,
    'M10 20L20 14L30 20L20 26Z'
  ];

  // Uma insígnia por jogador, em quatro colunas fixas de demonstração.
  insignia.forEach((shape, row) => {
    const rank = board.children[row + 1];
    rank.insertAdjacentHTML('beforeend',
      ('<svg aria-hidden="true" viewBox="0 0 40 40"><path d="' + shape + '"/></svg>').repeat(4)
    );
  });

  function distribute() {
    if (reduced.matches) return;
    board.querySelectorAll('svg').forEach((badge, index) => {
      const column = index % 4;
      const row = Math.floor(index / 4);
      const width = badge.parentElement.clientWidth;
      badge.getAnimations().forEach(animation => animation.cancel());
      badge.animate([
        { opacity: 0, transform: 'translateX(' + (-width * (.095 + column * .19)) + 'px) scale(.6)' },
        { opacity: 1, transform: 'translateX(0) scale(1)' }
      ], { duration: 550, delay: 120 * row + 85 * column, easing, fill: 'backwards' });
    });
  }

  if ('animate' in Element.prototype) {
    replay.hidden = reduced.matches;
    reduced.addEventListener("change", () => replay.hidden = reduced.matches);
    replay.addEventListener('click', distribute);
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        observer.disconnect();
        distribute();
      }, { threshold: .35 });
      observer.observe(board);
    }
  }

  const options = document.querySelectorAll('.mix-options button');
  const details = document.querySelector('#mix-details');
  const quadrangular = {};
  const fields = details.querySelectorAll('[data-value]');
  fields.forEach(field => quadrangular[field.dataset.value] = field.textContent);
  const sextangular = {
    players: '30', teams: '6', rounds: '5', prize: 'R$ 600',
    qualify: 'Os dois últimos são eliminados. Os quatro primeiros passam à semifinal.'
  };

  // Cada grupo contém cinco pontos. As duas últimas posições ficam fora do mata-mata.
  const squads = details.querySelector(".mix-squads");
  function drawTeams(total) {
    const players = "<i></i>".repeat(5);
    squads.innerHTML = ("<span>" + players + "</span>").repeat(total);
  }
  drawTeams(4);

  options.forEach((option, index) => {
    option.addEventListener('click', () => {
      if (option.getAttribute('aria-pressed') === 'true') return;
      options.forEach(button => button.setAttribute('aria-pressed', String(button === option)));
      const format = index === 0 ? quadrangular : sextangular;
      drawTeams(Number(format.teams));
      fields.forEach(field => field.textContent = format[field.dataset.value]);

      if (reduced.matches || !details.animate) return;
      details.querySelectorAll('[data-value], .mix-pair, .mix-squads span').forEach((item, i) => {
        item.getAnimations().forEach(animation => animation.cancel());
        item.animate([{ opacity: .2, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
          { duration: 320, delay: i * 32, easing, fill: 'backwards' });
      });
    });
  });
})();
