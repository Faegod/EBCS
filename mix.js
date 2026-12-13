(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const board = document.querySelector('.mix-grid');
  const replay = document.querySelector('.mix-replay');
  const easing = 'cubic-bezier(.2,.7,.2,1)';
  function distribute() {
    if (reduced.matches) return;
    board.querySelectorAll('tbody td').forEach(cell => {
      const column = cell.cellIndex - 1;
      const row = cell.parentElement.sectionRowIndex;
      cell.getAnimations().forEach(animation => animation.cancel());
      cell.animate([
        { opacity: 0, transform: 'translateX(-' + (column + .5) * 100 + '%) scale(.8)' },
        { opacity: 1, transform: 'none' }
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
    players: '30', teams: '6', rounds: '5', prize: 'R$ 450',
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
