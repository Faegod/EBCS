// Partículas, luz e placar da página inicial. Tudo para fora da tela, em segundo plano,
// com movimento reduzido ou com economia de dados.
(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = () => reduced.matches || navigator.connection?.saveData;
  const random = (a,b) => a + Math.random() * (b - a);
  const watch = 'IntersectionObserver' in window;

  // Uma brasa pronta, desenhada uma vez, custa bem menos que um gradiente por partícula.
  function ember(color) {
    const image = document.createElement('canvas');
    image.width = image.height = 32;
    const c = image.getContext('2d');
    const glow = c.createRadialGradient(16,16,0,16,16,16);
    glow.addColorStop(0,'#fff7e0');
    glow.addColorStop(.18,color);
    glow.addColorStop(1,color + '00');
    c.fillStyle = glow;
    c.fillRect(0,0,32,32);
    return image;
  }
  const sprites = ['#ffb04a','#ff7a2a','#d6bf83'].map(ember);

  function particles(canvas, {density, limit, rise, size, alpha, lenses}) {
    const c = canvas.getContext('2d');
    if (!c || !watch) return;
    let width, height, dots, visible = false, frame = 0, last = 0, time = 0;
    let pull = 0, aim = 0;

    function reset(dot, anywhere) {
      const depth = Math.random();
      return Object.assign(dot, {
        x:random(-.05,1.05) * width, y:anywhere ? random(0,height) : height + 20, depth,
        speed:random(.5,1.3) * rise * (.4 + depth), size:random(.5,1) * size * (.35 + depth),
        phase:random(0,6.3), sway:random(6,26), life:random(.45,1), sprite:sprites[Math.floor(random(0,3))]
      });
    }
    function layout() {
      const box = canvas.getBoundingClientRect();
      const scale = Math.min(devicePixelRatio,1.5);
      width = box.width;
      height = box.height;
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      c.setTransform(scale,0,0,scale,0,0);
      const count = Math.min(limit, Math.round(width * height / density));
      dots = Array.from({length:count}, () => reset({},true));
    }
    function draw(now) {
      frame = requestAnimationFrame(draw);
      if (now - last < 30) return;
      const dt = Math.min(.08,(now - last) / 1000);
      last = now;
      time += dt;
      pull += (aim - pull) * Math.min(1,dt * 3);
      c.clearRect(0,0,width,height);
      c.globalCompositeOperation = 'lighter';
      lenses?.(c,time);
      for (const dot of dots) {
        dot.y -= dot.speed * dt;
        dot.x += (dot.depth * 10 + 3) * dt;
        const climb = 1 - dot.y / height;
        if (climb > dot.life || dot.x > width * 1.06) { reset(dot,false); continue; }
        const x = dot.x + Math.sin(time * .9 + dot.phase) * dot.sway - pull * dot.depth * 26;
        const flicker = .65 + .35 * Math.sin(time * 6 * dot.depth + dot.phase * 5);
        c.globalAlpha = alpha * flicker * Math.min(1,(dot.life - climb) * 5,Math.max(0,climb * 8));
        const s = dot.size * 4;
        c.drawImage(dot.sprite,x - s / 2,dot.y - s / 2,s,s);
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    }
    function sync() {
      cancelAnimationFrame(frame);
      if (!visible || document.hidden || calm()) {
        if (calm()) canvas.width = canvas.height = 1;
        return;
      }
      layout();
      last = performance.now();
      frame = requestAnimationFrame(draw);
    }
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(canvas);
    let resizing;
    addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(sync,160); });
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener('change', sync);
    navigator.connection?.addEventListener?.('change', sync);
    return {move:value => { aim = value; }};
  }

  // O fogo refletido nas lentes acompanha o recorte da foto em qualquer tela.
  const hero = document.querySelector('.hero');
  const photo = hero.querySelector('.scene img');
  function photoPoint(u,v) {
    const box = photo.getBoundingClientRect(), base = hero.getBoundingClientRect();
    const ratio = photo.naturalWidth / photo.naturalHeight;
    const w = Math.max(box.width,box.height * ratio), h = w / ratio;
    const [px,py] = getComputedStyle(photo).objectPosition.split(' ').map(n => parseFloat(n) / 100);
    return [box.left - base.left + (box.width - w) * px + u * w, box.top - base.top + (box.height - h) * py + v * h, w];
  }
  function lenses(c,t) {
    if (!photo.naturalWidth) return;
    for (const [u,v,r,seed] of [[.648,.305,.036,0],[.752,.312,.045,2.1],[.545,.68,.075,4]]) {
      const [x,y,w] = photoPoint(u,v);
      const force = .30 + .12 * Math.sin(t * 2.3 + seed) + .09 * Math.sin(t * 7.1 + seed * 3);
      const glow = c.createRadialGradient(x,y,0,x,y,w * r);
      glow.addColorStop(0,'rgba(255,170,70,' + force + ')');
      glow.addColorStop(1,'rgba(255,110,20,0)');
      c.fillStyle = glow;
      c.fillRect(x - w * r,y - w * r,w * r * 2,w * r * 2);
    }
  }
  const [heroSparks, footerSparks] = document.querySelectorAll('.faiscas');
  const sparks = particles(heroSparks,{density:7600,limit:170,rise:50,size:3.8,alpha:.9,lenses});
  particles(footerSparks,{density:7000,limit:70,rise:34,size:3,alpha:.75});
  particles(document.querySelector('.poeira'),{density:34000,limit:46,rise:14,size:2,alpha:.4});

  // A foto e as brasas se deslocam de leve com o mouse.
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  hero.addEventListener('pointermove', event => {
    if (!fine.matches || calm()) return;
    const x = event.clientX / innerWidth - .5;
    sparks?.move(x);
    photo.style.transform = 'translateX(' + (-x * 14).toFixed(1) + 'px)';
  });
  photo.style.transition = 'transform .5s cubic-bezier(.2,.7,.2,1)';

  // Luz que segue o mouse nos cartões.
  document.querySelectorAll('.cartao,.tipo,.glossario div').forEach(card => {
    card.addEventListener('pointermove', event => {
      if (!fine.matches) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty('--mx',event.clientX - box.left + 'px');
      card.style.setProperty('--my',event.clientY - box.top + 'px');
    });
  });

  // Os cartões entram um depois do outro.
  if (watch && 'animate' in Element.prototype) {
    const groups = new IntersectionObserver(entries => {
      for (const {isIntersecting,target} of entries) {
        if (!isIntersecting) continue;
        groups.unobserve(target);
        if (calm()) continue;
        [...target.children].forEach((card,i) => card.animate(
          [{opacity:0,translate:'0 40px'},{opacity:1,translate:'0 0'}],
          {duration:700,delay:i * 90,easing:'cubic-bezier(.2,.7,.2,1)',fill:'backwards'}));
      }
    }, {rootMargin:'0px 0px -12% 0px'});
    document.querySelectorAll('.passos,.tipos,.glossario,.prices').forEach(group => groups.observe(group));
  }

  // Placar de exemplo: o HTML já traz o resultado, a animação só conta como se chega nele.
  const board = document.querySelector('.placar');
  const sequence = '12112212112122112112211'.split('');
  const pips = board.querySelector('.placar-rounds');
  const numbers = board.querySelectorAll('.placar-numeros b');
  pips.innerHTML = '<i></i>'.repeat(24);
  let step = sequence.length, clock;
  function score(count) {
    const played = sequence.slice(0,count);
    [...pips.children].forEach((pip,i) => { pip.className = i < count ? (played[i] === '1' ? 'um' : 'dois') : ''; });
    numbers.forEach(number => {
      const total = String(played.filter(side => side === number.dataset.lado).length);
      if (number.textContent === total) return;
      number.textContent = total;
      number.classList.remove('bate');
      void number.offsetWidth;
      number.classList.add('bate');
    });
  }
  score(step);
  function run() {
    step = step >= sequence.length ? 0 : step + 1;
    score(step);
    clock = setTimeout(run, step === sequence.length ? 4200 : step === 12 ? 1100 : 300);
  }
  if (watch) {
    let seen = false;
    const sync = () => {
      clearTimeout(clock);
      if (seen && !document.hidden && !calm()) clock = setTimeout(run,600);
      else { step = sequence.length; score(step); }
    };
    new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; sync(); },{threshold:.3}).observe(board);
    document.addEventListener('visibilitychange',sync);
    reduced.addEventListener('change',sync);
  }

  // Confete quando o visitante troca o formato e o prêmio muda.
  const prize = document.querySelector('.mix-prize strong');
  document.querySelectorAll('.mix-options button').forEach(option => option.addEventListener('click', () => {
    if (calm() || !prize.animate) return;
    const box = prize.getBoundingClientRect();
    for (let i = 0; i < 26; i++) {
      const bit = document.createElement('i');
      bit.className = 'confete';
      bit.setAttribute('aria-hidden','true');
      bit.style.cssText = 'left:' + (box.left + box.width / 2) + 'px;top:' + (box.top + box.height / 2) + 'px;background:' + ['#d6bf83','#ffb04a','#f5f3ed'][i % 3];
      document.body.append(bit);
      const x = random(-150,150), y = random(-150,-40);
      bit.animate([
        {transform:'translate(-50%,-50%) rotate(0)',opacity:1},
        {transform:'translate(' + x + 'px,' + y + 'px) rotate(' + random(200,500) + 'deg)',opacity:1,offset:.45,easing:'ease-in'},
        {transform:'translate(' + x * 1.25 + 'px,' + (y + 230) + 'px) rotate(' + random(600,1000) + 'deg)',opacity:0}
      ],{duration:random(900,1400),easing:'cubic-bezier(.1,.7,.3,1)'}).onfinish = () => bit.remove();
    }
  }));
})();
