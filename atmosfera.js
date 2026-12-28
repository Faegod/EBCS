(() => {
  'use strict';
  const canvas = document.getElementById('atmosfera');
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const connection = navigator.connection;
  const hero = canvas.closest('.hero');
  const labels = hero.querySelectorAll('.hero-kicker, h1, .hero-meta, .hero-facts');
  let visible = false;
  let timer;
  let width, height, interval, clearZone, flakes, lastPaint;

  // Só medimos a área de leitura quando muda o tamanho do banner ou dos textos.
  function layout() {
    const box = canvas.getBoundingClientRect();
    width = box.width;
    height = box.height;
    const mobile = width < 700;
    const scale = Math.min(devicePixelRatio, mobile ? 1 : 1.25, 1600 / width);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#eff8ff';
    interval = 1000 / (mobile ? 18 : 24);

    const contentTop = hero.querySelector('.wrap').getBoundingClientRect().top - box.top;
    clearZone = Array.from(labels, label => {
      const rect = label.getBoundingClientRect();
      // offsetTop ignora a translação de entrada e protege a posição final do texto.
      const top = contentTop + label.offsetTop;
      return {
        title:label.id === 'event-title',
        left:rect.left - box.left, right:rect.right - box.left,
        top, bottom:Math.max(top + rect.height, rect.bottom - box.top)
      };
    });
    const count = Math.min(mobile ? 18 : 64, Math.ceil(width / 22));
    // Dois flocos alternados cabem até na margem de 16 px do celular.
    const edgeDepth = Math.random();
    const edgeY = Math.random() * height;
    flakes = Array.from({length:count}, (_, i) => {
      const edge = i < 2;
      const depth = edge ? edgeDepth : Math.random();
      const speed = (mobile ? 9 : 12) * (1 + 1.6 * depth);
      return {
        x:edge ? 8 : 16 + (width - 16) * (i - 2 + Math.random()) / (count - 2),
        y:edge ? (edgeY + i * height / 2) % height : Math.random() * height,
        drift:edge ? 3 : speed * .5,
        phase:Math.random() * Math.PI * 2,
        speed,
        radius:.9 + depth * (mobile ? 1.2 : 1.6),
        opacity:.4 + .38 * depth
      };
    });
  }

  function draw() {
    const now = performance.now();
    const dt = Math.min((now - lastPaint) / 1000, .15);
    lastPaint = now;
    ctx.clearRect(0, 0, width, height);
    for (const flake of flakes) {
      flake.y = (flake.y + dt * flake.speed) % height;
      flake.phase += dt * .85;
      const x = flake.x + Math.sin(flake.phase) * flake.drift;
      const y = flake.y;
      let fade = Math.min(1, y / 12, (height - y) / 12);
      for (const area of clearZone) {
        const distance = Math.max(area.left - x, x - area.right, area.top - y, y - area.bottom);
        // As letras opacas já encobrem a neve. Deixe-a aparecer nos vãos.
        fade = Math.min(fade, area.title ? Math.max(.65, 1 + distance / 24) : (distance - 3) / 6);
      }
      if (fade <= 0) continue;
      ctx.globalAlpha = fade * flake.opacity;
      ctx.beginPath();
      ctx.arc(x, y, flake.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    timer = setTimeout(draw, interval);
  }

  function sync() {
    clearTimeout(timer);
    if (!visible || document.hidden || reduced.matches || connection?.saveData) {
      canvas.width = canvas.height = 1;
      return;
    }
    layout();
    lastPaint = performance.now();
    draw();
  }

  const sizes = new ResizeObserver(sync);
  sizes.observe(canvas);
  for (const label of labels) sizes.observe(label);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(hero);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  connection?.addEventListener?.('change', sync);
})();
