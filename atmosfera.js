(() => {
  'use strict';
  const canvas = document.getElementById('atmosfera');
  const hero = canvas?.closest('.hero');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (!hero || reduced.matches || navigator.connection?.saveData) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let frame = 0;
  let visible = true;
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    // O pôster sozinho é o estado final. Libera o buffer do canvas.
    canvas.width = canvas.height = 1;
  }

  function gust(opening) {
    if (frame || !visible || document.hidden || reduced.matches) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const mobile = width < 700;
    const scale = Math.min(devicePixelRatio, mobile ? 1 : 1.5, 1800 / width);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.scale(scale, scale);
    ctx.lineCap = 'round';

    const count = opening ? (mobile ? 18 : 48) : 12;
    const duration = opening ? 4600 : 1550;
    const particles = Array.from({length:count}, (_, i) => {
      const streak = i % 4 === 0;
      const shoulder = i % 3 === 0;
      const depth = 0.4 + Math.random() * 0.6;
      return {
        x: width * (shoulder ? 0.75 + Math.random() * 0.27 : 0.52 + Math.random() * 0.16),
        y: height * (shoulder ? 0.88 + Math.random() * 0.25 : 0.32 + Math.random() * 0.8),
        dx: width * (mobile ? 0.045 : 0.085) * depth,
        dy: height * (shoulder ? 0.25 : 0.53) * depth,
        radius: depth * (mobile ? 1.3 : 1.75),
        tail: streak ? depth * (mobile ? 4 : 9) : 0,
        alpha: depth * (streak ? 0.95 : 0.65),
        delay: Math.random() * 0.27,
        life: 0.42 + Math.random() * 0.31
      };
    });
    const start = performance.now();
    let lastPaint = 0;
    function draw(now) {
      const time = (now - start) / duration;
      if (time >= 1) return stop();
      if (now - lastPaint < 15) {
        frame = requestAnimationFrame(draw);
        return;
      }
      lastPaint = now;
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        const t = (time - p.delay) / p.life;
        if (t <= 0 || t >= 1) continue;
        const x = p.x - p.dx * t;
        const y = p.y - p.dy * t;
        // Recorte suave antes do título e das lentes da máscara.
        const mask = Math.min(1, (x / width - 0.47) * 18, Math.max((0.68 - x / width) * 22, (y / height - 0.6) * 12));
        if (mask <= 0) continue;
        ctx.globalAlpha = Math.sin(t * Math.PI) * p.alpha * mask;
        if (p.tail) {
          ctx.strokeStyle = '#ffae48';
          ctx.lineWidth = p.radius;
          ctx.beginPath();
          ctx.moveTo(x + p.tail, y + p.tail * 0.8);
          ctx.lineTo(x, y);
          ctx.stroke();
        }
        ctx.fillStyle = p.tail ? '#ffedb8' : '#ffd07a';
        ctx.beginPath();
        ctx.arc(x, y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
  }

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) stop();
  }).observe(hero);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  reduced.addEventListener('change', stop);
  window.addEventListener('resize', () => { if (frame) stop(); });
  hero.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') gust(false);
  });
  gust(true);
})();
