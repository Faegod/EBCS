const menu = document.querySelector('.menu');
const links = document.querySelector('#links');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function toggleMenu(open) {
  menu.setAttribute('aria-expanded',String(open));
  links.classList.toggle('open',open);
  if (open) links.querySelector('a').focus();
}
menu.addEventListener('click', () => toggleMenu(!links.classList.contains('open')));
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) toggleMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && links.classList.contains('open')) {
    toggleMenu(false);
    menu.focus();
  }
});
document.addEventListener('focusin',event => {
  if (!links.contains(event.target) && !menu.contains(event.target)) toggleMenu(false);
});

function setupCommunityVideo() {
  const video = document.querySelector('.lan-video');
  const toggle = document.querySelector('.lan-toggle');
  if (!('IntersectionObserver' in window)) return;

  let inView = false;
  let manualChoice = null;
  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncPlayback();
  });

  function updateControl() {
    toggle.classList.toggle('playing', !video.paused);
    toggle.setAttribute('aria-label', video.paused
      ? 'Reproduzir animação da comunidade'
      : 'Pausar animação da comunidade');
  }

  function syncPlayback() {
    const wantsMotion = manualChoice ?? !reduced.matches;
    if (!inView || document.hidden || !wantsMotion) {
      video.pause();
    } else if (video.paused) {
      video.play().catch(error => {
        // Uma pausa ao sair da tela pode cancelar a promessa de play.
        if (error.name === 'AbortError') return;
        manualChoice = false;
        updateControl();
      });
    }
  }

  function onPreferenceChange() {
    if (reduced.matches && manualChoice) manualChoice = null;
    syncPlayback();
  }

  function showPoster() {
    observer.disconnect();
    document.removeEventListener('visibilitychange', syncPlayback);
    reduced.removeEventListener('change', onPreferenceChange);
    toggle.hidden = true;
    const poster = new Image(video.width, video.height);
    poster.className = 'lan-video';
    poster.alt = '';
    poster.src = video.poster;
    video.replaceWith(poster);
  }

  if (video.error) return showPoster();
  video.addEventListener('error', showPoster, {once:true});
  video.addEventListener('play', updateControl);
  video.addEventListener('pause', updateControl);
  toggle.addEventListener('click', () => {
    manualChoice = video.paused;
    syncPlayback();
  });
  document.addEventListener('visibilitychange', syncPlayback);
  reduced.addEventListener('change', onPreferenceChange);
  toggle.hidden = false;
  observer.observe(video);
}
setupCommunityVideo();

// Revelar ao entrar sem esconder conteúdo quando o script não carregar.
if ('IntersectionObserver' in window && 'animate' in Element.prototype) {
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      reveal.unobserve(entry.target);
      if (reduced.matches) continue;
      const timing = {duration:750,easing:'cubic-bezier(.2,.7,.2,1)'};
      entry.target.animate([{opacity:0,translate:'0 24px'},{opacity:1,translate:'0 0'}],timing);
    }
  }, {threshold:.12});
  document.querySelectorAll('.reveal,.timeline li,.mix-heading').forEach(element => reveal.observe(element));
}

const timeline = document.querySelector('.timeline');
const steps = [...timeline.children];
const scene = document.querySelector('.scene img');
let pending = false;
function updateProgress() {
  const rect = timeline.getBoundingClientRect();
  const progress = (innerHeight * .62 - rect.top) / rect.height;
  if (progress > -.5 && progress < 1.5) {
    timeline.style.setProperty('--progress', reduced.matches ? 1 : Math.min(1,Math.max(0,progress)));
    steps.forEach(step => step.classList.toggle('passed', reduced.matches || step.getBoundingClientRect().top < innerHeight * .62));
  }
  if (scrollY <= innerHeight) {
    scene.style.translate = reduced.matches || innerWidth <= 740 ? 'none' : '0 '+Math.max(0,scrollY * .12)+'px';
  }
  pending = false;
}
function scheduleUpdate() {
  if (!pending) requestAnimationFrame(updateProgress);
  pending = true;
}
window.addEventListener('scroll',scheduleUpdate,{passive:true});
window.addEventListener('resize',scheduleUpdate);
reduced.addEventListener('change',scheduleUpdate);
updateProgress();
