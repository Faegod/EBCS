(() => {
  const section = document.querySelector('#mix');
  const find = selector => section.querySelector(selector);
  const story = window.mixStory;
  const canvas = find('.journey-stage');
  const rows = [...section.querySelectorAll('.journey-list li')];
  if (!story || !window.drawTournament || story.durations.length !== rows.length || !canvas.getContext('2d') ||
      !('IntersectionObserver' in window)) return;

  const media = find('video');
  const caption = find('.journey-caption');
  const select = find('.journey-select');
  const play = find('.journey-play');
  const prev = find('.journey-prev');
  const next = find('.journey-next');
  const count = find('.journey-count');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const last = rows.length - 1;

  let index = 0;
  let elapsed = 0;
  let playing = !reduced.matches;
  let visible = false;
  let frame = 0;
  let previousTick = 0;
  let waiting = 0;
  let videoFailed = false;

  // Reaproveita a lista de regras do HTML para criar os dois seletores.
  const steps = rows.map((row, position) => {
    const heading = row.querySelector('h3');
    const button = document.createElement('button');
    const description = row.querySelector('p');
    const meter = document.createElement('span');
    const number = String(position + 1).padStart(2, '0');
    button.type = 'button';
    button.textContent = heading.textContent;
    button.dataset.number = number;
    description.id = 'journey-description-' + number;
    button.setAttribute('aria-describedby', description.id);
    button.addEventListener('click', () => openStep(position));
    select.add(new Option(number + '  ' + heading.textContent, position));
    heading.replaceChildren(button);
    caption.append(description);
    find('.journey-progress').append(meter);
    return {button, description, meter};
  });
  section.classList.add('enhanced');
  find('.journey-player').hidden = false;
  find('.journey-picker').hidden = false;

  function draw() {
    story.draw(canvas, index, elapsed, videoFailed ? null : media);
    steps[index].meter.style.setProperty('--played', elapsed / story.durations[index]);
  }

  function tick(now) {
    const dt = Math.min(.2, (now - previousTick) / 1000);
    if (dt < .03) {
      frame = requestAnimationFrame(tick);
      return;
    }
    previousTick = now;
    const duration = story.durations[index];
    // Vídeos usam o próprio relógio. Se a rede parar, a ilustração ainda pode avançar.
    if (story.videos[index] && !videoFailed && !media.ended) {
      waiting = media.currentTime > elapsed ? 0 : waiting + dt;
      elapsed = Math.max(elapsed, media.currentTime);
      if (waiting > 4) skipVideo();
    } else {
      elapsed += dt;
    }
    if (elapsed >= duration) {
      if (index < last) return choose(index + 1);
      elapsed = duration;
      playing = false;
      draw();
      sync();
      return;
    }
    draw();
    frame = requestAnimationFrame(tick);
  }

  function skipVideo() {
    videoFailed = true;
    media.pause();
    draw();
  }

  function sync() {
    cancelAnimationFrame(frame);
    const running = playing && visible && !document.hidden;
    const label = playing ? 'Pausar animação' : finished() ? 'Rever desde o início' : 'Reproduzir animação';
    play.classList.toggle('playing', playing);
    play.setAttribute('aria-label', label);
    play.title = label;
    caption.setAttribute('aria-live', playing ? 'off' : 'polite');
    if (!running) {
      media.pause();
      return;
    }
    if (story.videos[index] && !videoFailed) {
      const current = index;
      media.play().catch(error => {
        if (current === index && error.name !== 'AbortError') skipVideo();
      });
    }
    previousTick = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function finished() {
    return index === last && elapsed >= story.durations[last];
  }

  function choose(position) {
    if (position < 0 || position > last) return;
    index = position;
    // Sem reprodução, a etapa mostra a cena final até o visitante escolher assistir.
    elapsed = playing ? 0 : story.durations[index] - .05;
    steps.forEach(({button, description, meter}, i) => {
      if (i === index) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
      description.classList.toggle('current', i === index);
      meter.style.setProperty('--played', i < index ? 1 : 0);
    });
    select.selectedIndex = index;
    select.setAttribute('aria-describedby', steps[index].description.id);
    canvas.setAttribute('aria-label', 'Exemplo de mix. ' + rows[index].dataset.scene);
    count.textContent = 'Etapa ' + (index + 1) + ' de ' + rows.length;
    prev.setAttribute('aria-disabled', String(index === 0));
    next.setAttribute('aria-disabled', String(index === last));

    media.pause();
    waiting = 0;
    videoFailed = false;
    if (playing && story.videos[index]) {
      if (media.getAttribute('src') === story.videos[index] && media.readyState >= 2 && !media.error) {
        media.currentTime = 0;
      } else {
        media.src = story.videos[index];
        media.load();
      }
    } else if (media.hasAttribute('src')) {
      media.removeAttribute('src');
      media.load();
    }
    draw();
    sync();
  }

  function stageInView() {
    const {top, bottom, height} = canvas.getBoundingClientRect();
    const inView = Math.min(bottom, innerHeight) - Math.max(top, 0);
    return inView >= height * (height > innerHeight ? .25 : .5);
  }

  function showStage() {
    if (!stageInView()) canvas.scrollIntoView({block:'center', behavior:'instant'});
    visible = stageInView();
  }

  function openStep(position) {
    if (position < 0 || position > last) return;
    showStage();
    choose(position);
  }

  play.addEventListener('click', () => {
    playing = !playing;
    if (playing) showStage();
    if (finished()) return choose(0);
    if (playing && elapsed >= story.durations[index] - .05) return choose(index);
    sync();
  });
  find('.journey-repeat').addEventListener('click', () => {
    playing = true;
    openStep(index);
  });
  prev.addEventListener('click', () => openStep(index - 1));
  next.addEventListener('click', () => openStep(index + 1));
  select.addEventListener('change', () => openStep(select.selectedIndex));

  media.addEventListener('loadeddata', draw);
  media.addEventListener('error', skipVideo);
  window.addEventListener('mixstoryready', draw);
  document.fonts.ready.then(draw);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', () => {
    if (reduced.matches) {
      playing = false;
      choose(index);
    }
  });
  const observer = new IntersectionObserver(() => {
    visible = stageInView();
    sync();
  }, {threshold:[.25,.5]});
  choose(0);
  observer.observe(canvas);
})();
