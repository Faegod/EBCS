(() => {
  'use strict';
  const content = document.getElementById('content');
  const dialog = document.getElementById('detail');
  const detail = document.getElementById('detailBody');
  if (!content || !dialog || !detail || !Element.prototype.animate) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const easing = getComputedStyle(document.documentElement).getPropertyValue('--arena-ease').trim() || 'ease-out';
  const tabs = [...document.querySelectorAll('.navigation nav [data-view]')];
  const playing = new Map();

  function animate(node, frames, duration, delay = 0) {
    if (reduced.matches || document.hidden) return;
    playing.get(node)?.cancel();
    const animation = node.animate(frames, {duration, delay, easing, fill: 'backwards'});
    playing.set(node, animation);
    animation.onfinish = animation.oncancel = () => {
      if (playing.get(node) === animation) playing.delete(node);
    };
  }

  function stop() {
    for (const animation of playing.values()) animation.cancel();
    playing.clear();
  }
  reduced.addEventListener('change', stop);
  document.addEventListener('visibilitychange', stop);

  function slide(node, x, delay = 0) {
    animate(node, [
      {opacity: .3, translate: x + 'px 0'},
      {opacity: 1, translate: '0 0'}
    ], 240, delay);
  }

  // O polling substitui os elementos. Só o valor alterado do mesmo jogo recebe ênfase.
  function scores(root, previous) {
    const values = new Map();
    for (const pair of root.querySelectorAll('.score-pair')) {
      const game = pair.closest('[data-game], [data-live-game]');
      const id = game?.dataset.game || game?.dataset.liveGame || location.hash;
      const value = pair.textContent.trim();
      values.set(id, value);
      if (previous?.has(id) && previous.get(id) !== value && /\d/.test(value)) {
        animate(pair, [
          {scale: '.92', opacity: .65},
          {scale: '1.06', opacity: 1, color: '#f2c36b', offset: .34},
          {scale: '1'}
        ], 460);
      }
    }
    return values;
  }

  let tab, round, boardScores;
  function updateBoard() {
    const nextTab = tabs.findIndex(button => button.getAttribute('aria-pressed') === 'true');
    const nextRound = Number(content.querySelector('[data-round][aria-pressed=true]')?.dataset.round || 0);
    if (tab !== undefined && tab !== nextTab) {
      slide(content, nextTab > tab ? 12 : -12);
    } else if (round && nextRound && round !== nextRound) {
      // Não somar os dois deslocamentos caso a rodada mude durante a troca de aba.
      playing.get(content)?.cancel();
      const direction = nextRound > round ? 1 : -1;
      const matches = content.querySelectorAll('.match-grid > .duel, .game-list > .match-line, .round-banner');
      matches.forEach((match, index) => slide(match, 12 * direction, index * 32));
    }
    boardScores = scores(content, nextTab === tab && nextRound === round ? boardScores : null);
    tab = nextTab;
    round = nextRound;
  }

  let hash, depth, detailScores;
  function updateDetail() {
    if (!dialog.open) {
      playing.get(detail)?.cancel();
      hash = detailScores = undefined;
      return;
    }
    const nextDepth = history.state?.depth || 1;
    if (hash && hash !== location.hash) slide(detail, nextDepth < depth ? -12 : 12);
    detailScores = scores(detail, hash === location.hash ? detailScores : null);
    hash = location.hash;
    depth = nextDepth;
  }

  if (content.childElementCount) updateBoard();
  if (dialog.open) updateDetail();
  new MutationObserver(updateBoard).observe(content, { childList: true });
  const details = new MutationObserver(updateDetail);
  details.observe(detail, { childList: true });
  details.observe(dialog, { attributes: true, attributeFilter: ['open'] });
})();
