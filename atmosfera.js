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

    clearZone = Array.from(labels, label => {
      const rect = label.getBoundingClientRect();
      return {right:rect.right - box.left + 20, top:rect.top - box.top - 12, bottom:rect.bottom - box.top + 12};
    });
    const start = width * (mobile ? .5 : .38);
    const count = Math.min(mobile ? 18 : 64, Math.ceil(width / 22));
    flakes = Array.from({length:count}, (_, i) => {
      const depth = Math.random();
      return {
        x:start + (width - start) * (i + Math.random()) / count,
        y:Math.random() * height,
        phase:Math.random() * Math.PI * 2,
        speed:(mobile ? 9 : 12) * (1 + 1.6 * depth),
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
      const x = flake.x + Math.sin(flake.phase) * flake.speed * .5;
      const y = flake.y;
      let fade = Math.min(1, y / 12, (height - y) / 12);
      for (const area of clearZone) {
        const distance = Math.max(x - area.right, area.top - y, y - area.bottom);
        fade = Math.min(fade, distance / 24);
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
