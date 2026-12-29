// Partida encontrada: aparece a cada abertura da página, no ritmo do CS2.
// 5 segundos para aceitar, dez vagas, confirmação e escolha de mapa. A última vaga só
// acende quando a página termina de carregar.
(() => {
  'use strict';
  const raiz = document.documentElement;
  const TEMPO = 5, LIMITE = 12000;                                       // segundos para aceitar; espera máxima pela página
  const mapas = ['Mirage','Inferno','Dust II','Ancient','Anubis','Cache','Nuke'];
  for (const nome of ['partida.webp','partida-mapas.webp']) {
    const imagem = new Image();
    imagem.fetchPriority = 'high';
    imagem.src = 'assets/' + nome;
  }

  /* Som. Vem ligado, mas o navegador só libera áudio depois de um toque, clique ou tecla. */
  const trechos = {achou:[.12,3.25], bipe:[3.43,1.05], pessoa:[4.55,.2], tique:[4.82,.1], valeu:[5,2.1]};
  let audio, volume, gravacao, mudo = false, avisou = false;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    volume = audio.createGain();
    volume.gain.value = .5;
    volume.connect(audio.destination);
    fetch('assets/partida.mp3').then(r => r.arrayBuffer()).then(b => audio.decodeAudioData(b,d => { gravacao = d; },() => {})).catch(() => {});
  } catch { audio = null; }
  function toca(nome) {
    if (!gravacao || mudo || audio.state !== 'running') return;
    const fonte = audio.createBufferSource();
    fonte.buffer = gravacao;
    fonte.connect(volume);
    fonte.start(0,...trechos[nome]);
    avisou = true;
  }
  // Com o áudio bloqueado, resume() pode nunca responder. A tela não espera mais que isto.
  const libera = () => audio && audio.state !== 'running'
    ? Promise.race([audio.resume().catch(() => {}),new Promise(ok => setTimeout(ok,120))]) : Promise.resolve();

  const tela = document.createElement('div');
  tela.className = 'partida';
  tela.tabIndex = -1;
  tela.setAttribute('role','dialog');
  tela.setAttribute('aria-modal','true');
  tela.setAttribute('aria-label','Partida encontrada');
  tela.innerHTML = `<button type="button" class="partida-som" aria-label="Som" aria-pressed="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path class="ondas" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/><path class="corte" d="m16.5 9.5 5 5m0-5-5 5"/></svg></button>
    <div class="partida-painel">
      <p class="partida-titulo">Partida encontrada</p>
      <p class="partida-local">Mix na Glacon, Brasília</p>
      <div class="partida-meio">
        <div class="partida-convite"><button type="button" class="partida-aceitar">Aceitar</button><p class="partida-tempo" role="timer">0:0${TEMPO}</p></div>
        <div class="partida-prontos"><div class="partida-vagas" aria-hidden="true">${Array.from({length:10},(_,i) => `<i style="--i:${i}"></i>`).join('')}</div><p class="partida-conta" aria-live="polite"></p></div>
      </div>
    </div>
    <div class="partida-mapas" aria-hidden="true"><p>Escolha de mapa</p><div class="partida-roda"><img src="assets/ebcs-160.webp" alt="" width="160" height="179">${mapas.map((m,i) => `<span style="--i:${i}"><i></i>${m}</span>`).join('')}</div></div>`;
  document.body.prepend(tela);
  raiz.classList.add('na-partida');
  tela.focus({preventScroll:true});

  const pega = s => tela.querySelector(s);
  const aceitar = pega('.partida-aceitar'), tempo = pega('.partida-tempo'), conta = pega('.partida-conta'), som = pega('.partida-som');
  const vagas = tela.querySelectorAll('.partida-vagas i');
  const ordem = [6,1,8,3,0,5,9,2,7,4], ritmo = [0,340,130,200,90,240,110,170,90,210];
  let restam = TEMPO, prontos = 0, aceita = false, saiu = false, relogio = 0;
  let carregada = document.readyState === 'complete';
  addEventListener('load',() => { carregada = true; },{once:true});
  let limite = 0;

  // A página que carrega por baixo não recebe foco nem leitura enquanto a tela está aberta.
  const isola = sim => { for (const e of document.body.children) if (e !== tela && e.tagName !== 'SCRIPT') e.inert = sim; };
  document.addEventListener('DOMContentLoaded',() => { if (!saiu) isola(true); },{once:true});

  if (!audio) som.remove();
  // Primeiro toque ainda no começo da contagem: solta o aviso de chegada que o navegador segurou.
  const desperta = () => libera().then(() => { if (!avisou && !aceita && restam > 2) toca('achou'); });

  function conta1() {
    restam--;
    tempo.textContent = '0:0' + restam;
    if (restam <= 0) return aceitou();
    toca('bipe');
    relogio = setTimeout(conta1,1000);
  }
  function acende() {
    vagas[ordem[prontos++]].className = 'pronta';
    conta.textContent = prontos + ' de 10 prontos';
    toca('pessoa');
  }
  function aceitou() {
    if (aceita || saiu) return;
    aceita = true;
    clearTimeout(relogio);
    tela.classList.add('aceita');
    if (tela.contains(document.activeElement)) tela.focus({preventScroll:true});
    libera().then(acende);
    relogio = setTimeout(proximo,ritmo[1]);
  }
  // Nove entram logo. O décimo espera a página: até lá, fica 9 de 10 e um tique por segundo.
  let espera = 0;
  function proximo() {
    if (prontos === 0) return void (relogio = setTimeout(proximo,60));
    if (prontos === 9 && !carregada) {
      if (espera++ % 10 === 9) toca('tique');
      relogio = setTimeout(proximo,100);
      return;
    }
    acende();
    relogio = prontos === 10 ? setTimeout(confirma,280) : setTimeout(proximo,ritmo[prontos]);
  }
  function confirma() {
    clearTimeout(limite);
    toca('valeu');
    tela.classList.add('confirmada');
    conta.textContent = 'Todos prontos';
    relogio = setTimeout(() => {
      tela.classList.add('escolha');
      relogio = setTimeout(sai,1500);
    },520);
  }
  function sai() {
    if (saiu) return;
    saiu = true;
    clearTimeout(relogio);
    clearTimeout(limite);
    removeEventListener('keydown',tecla,true);
    isola(false);
    raiz.classList.remove('na-partida');                                 // a abertura da página começa junto com a saída
    tela.classList.add('sai');
    setTimeout(() => tela.remove(),650);
    if (audio) setTimeout(() => audio.close(),2600);
  }
  function tecla(e) {
    if (e.key === 'Escape') return sai();
    if ((e.key === 'Enter' || e.key === ' ') && document.activeElement !== som) { e.preventDefault(); aceitou(); }
    else desperta();
  }

  aceitar.addEventListener('click',aceitou);
  som.addEventListener('click',() => {
    mudo = !mudo;
    volume.gain.value = mudo ? 0 : .5;
    som.setAttribute('aria-pressed',!mudo);
    if (!mudo) desperta();
  });
  tela.addEventListener('click',e => { if (!som.contains(e.target)) desperta(); });
  addEventListener('keydown',tecla,true);
  function comeca() {
    limite = setTimeout(() => { carregada = true; },LIMITE);
    libera();
    setTimeout(() => { if (!avisou) toca('achou'); },250);
    relogio = setTimeout(conta1,1000);
  }
  // Aberta em segundo plano ou adiantada pelo navegador, a contagem espera a pessoa chegar.
  if (document.hidden) document.addEventListener('visibilitychange',comeca,{once:true});
  else comeca();
})();
