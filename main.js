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

// As três cenas usam os mesmos dez marcadores.
const board = document.querySelector('.board');
const players = board.querySelector('.players');
const stages = document.querySelectorAll('.stages button');
const text = document.querySelector('#explain');
const messages = [
  text.textContent,
  'O ataque tenta cumprir o objetivo em uma de duas áreas do mapa. A defesa tenta impedir até o tempo acabar. Avisar os colegas do que acontece faz diferença.',
  'No tempo normal, vence quem chega a 13 rounds. Na fase de grupos, 12 a 12 é empate. Nas semifinais e na final, o empate leva à prorrogação.'
];
const spread = [[134,259],[205,294],[220,210],[161,170],[185,313],[339,154],[295,187],[253,227],[306,280],[359,253]];
const markers = spread.map(() => {
  const dot = document.createElementNS('http://www.w3.org/2000/svg','circle');
  dot.setAttribute('r',10);
  players.append(dot);
  return dot;
});
function positionMarkers(stage) {
  markers.forEach((dot,i) => {
    const [x,y] = stage === 1 ? spread[i] : [i < 5 ? 140 : 360, 150 + (i % 5)*35];
    dot.style.transform = 'translate('+x+'px,'+y+'px)';
  });
}
positionMarkers(0);
stages.forEach((button,index) => button.addEventListener('click',() => {
  stages.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
  text.textContent = messages[index];
  board.dataset.stage = index;
  positionMarkers(index);
}));

// Revelar ao entrar sem esconder conteúdo quando o script não carregar.
if ('IntersectionObserver' in window && 'animate' in Element.prototype) {
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      reveal.unobserve(entry.target);
      if (reduced.matches) continue;
      const timing = {duration:750,easing:'cubic-bezier(.2,.7,.2,1)'};
      entry.target.animate([{opacity:0,translate:'0 24px'},{opacity:1,translate:'0 0'}],timing);
      if (entry.target === board) {
        markers.forEach((dot,i) => dot.animate([{translate:(i<5?110:-110)+'px 0'},{translate:'0 0'}],
          {...timing,delay:i%5*65,fill:'backwards'}));
      }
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
