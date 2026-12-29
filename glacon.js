// Abas da Glacon e controles do palco 3D. A cena em si só é baixada perto da tela.
(() => {
  'use strict';
  const abas = [...document.querySelectorAll('.abas [role=tab]')];
  function abre(aba,foca) {
    for (const outra of abas) {
      const sim = outra === aba;
      outra.setAttribute('aria-selected',sim);
      outra.tabIndex = sim ? 0 : -1;
      document.getElementById(outra.getAttribute('aria-controls')).hidden = !sim;
    }
    if (foca) aba.focus();
  }
  abas.forEach((aba,i) => {
    aba.addEventListener('click',() => abre(aba));
    aba.addEventListener('keydown',e => {
      const vai = {ArrowRight:i + 1,ArrowLeft:i - 1,Home:0,End:abas.length - 1}[e.key];
      if (vai === undefined) return;
      e.preventDefault();
      abre(abas[(vai + abas.length) % abas.length],true);
    });
  });

  const palco = document.querySelector('.palco3d');
  const acha = s => palco.querySelector(s);
  const canvas = acha('canvas'), painel = acha('.painel3d'), textoPainel = acha('.painel-texto'), irmaos = acha('.painel-irmaos');
  const aviso = acha('.palco-aviso p'), topo = acha('.palco-topo'), base = acha('.palco-base'), vistas = acha('.vistas');
  const reduzido = matchMedia('(prefers-reduced-motion: reduce)');
  const economia = () => navigator.connection?.saveData;
  const pai = {cpu:'pc',gpu:'pc',ram:'pc',cooler:'pc',teclado:'perifericos',mouse:'perifericos',headset:'perifericos',mousepad:'perifericos',cadeira:'perifericos'};
  const ficha = id => document.querySelector('[data-ficha="' + id + '"]');
  const nome = id => ficha(id).querySelector('.ficha-tipo').textContent;
  let cena, atual = null, visivel = false, origem;

  // A ficha ocupa um lado da tela; a câmera desvia para o objeto ficar no espaço que sobra.
  function desvia() {
    if (!cena || painel.hidden) return;
    const largo = palco.clientWidth, alto = palco.clientHeight;
    if (innerWidth <= 740) cena.painel(0,painel.offsetHeight / alto / 2 - .03);
    else cena.painel((painel.offsetWidth + largo * .06) / largo / 2,0);
  }
  function mostra(id) {
    const abria = painel.hidden, focado = painel.contains(document.activeElement);
    atual = id;
    painel.hidden = !id;
    if (!id) { origem?.isConnected ? origem.focus({preventScroll:true}) : focado && canvas.focus({preventScroll:true}); origem = null; return; }
    textoPainel.replaceChildren(...[...ficha(id).cloneNode(true).children]);
    [...textoPainel.children].forEach((el,i) => el.style.setProperty('--i',i));
    const grupo = pai[id] || id, filhos = Object.keys(pai).filter(k => pai[k] === grupo);
    acha('.painel-volta span').textContent = pai[id] ? nome(pai[id]) : 'Voltar';
    irmaos.replaceChildren(...filhos.map(k => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = nome(k);
      b.dataset.item = k;
      if (k === id) b.setAttribute('aria-current','true');
      b.addEventListener('click',() => escolhe(k));
      return b;
    }));
    painel.scrollTop = 0;
    if (abria || focado) acha(focado && pai[id] ? '[data-item=' + id + ']' : '.painel-fecha').focus({preventScroll:true});
    desvia();
  }
  function escolhe(id) {
    if (!cena || id === atual) return;
    cena.focaliza(id);
    mostra(id);
  }
  function volta() { escolhe(pai[atual] ?? null); }
  acha('.painel-volta').addEventListener('click',volta);
  acha('.painel-fecha').addEventListener('click',() => escolhe(null));

  function marca(grupo,botao) { grupo.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed',b === botao)); }
  acha('.modos').addEventListener('click',e => {
    const b = e.target.closest('button');
    if (!b || !cena) return;
    marca(acha('.modos'),b);
    mostra(null);
    cena.modo(b.dataset.modo);
    vistas.hidden = b.dataset.modo !== 'arena';
    marca(vistas,vistas.firstElementChild);
  });
  vistas.addEventListener('click',e => {
    const b = e.target.closest('button');
    if (!b) return;
    marca(vistas,b);
    mostra(null);
    cena.vista(b.dataset.vista);
  });

  const botaoCheia = acha('.palco-cheia');
  function cheia(sim) {
    palco.classList.toggle('cheia',sim);
    botaoCheia.setAttribute('aria-pressed',sim);
    botaoCheia.setAttribute('aria-label',sim ? 'Sair da tela cheia' : 'Tela cheia');
    botaoCheia.title = botaoCheia.getAttribute('aria-label');
    requestAnimationFrame(desvia);
  }
  botaoCheia.addEventListener('click',() => {
    const sim = !palco.classList.contains('cheia');
    if (!sim && document.fullscreenElement) document.exitFullscreen();
    cheia(sim);
    if (sim) palco.requestFullscreen?.().catch(() => {});
  });
  document.addEventListener('fullscreenchange',() => cheia(document.fullscreenElement === palco));
  palco.addEventListener('keydown',e => {
    if (e.key !== 'Escape') return;
    if (atual) volta();
    else if (palco.classList.contains('cheia')) cheia(false);
  });
  canvas.addEventListener('wheel',e => {
    if (!e.ctrlKey && !palco.classList.contains('cheia')) return;
    e.preventDefault();
    cena?.aproxima(Math.exp(Math.max(-60,Math.min(60,e.deltaY)) * .004));
  },{passive:false});

  const liga = () => cena?.ativa(visivel && !document.hidden);
  async function carrega() {
    if (palco.dataset.estado !== 'espera') return;
    palco.dataset.estado = 'carregando';
    aviso.textContent = 'Ligando as máquinas…';
    try {
      const {cria} = await import('./glacon/cena.js?v=glacon1');
      canvas.hidden = false;
      cena = await cria({canvas,pontos:acha('.pontos'),reduzido:() => reduzido.matches,aoTocar:id => { origem = document.activeElement?.closest?.('.ponto3d') && canvas; escolhe(id); }});
      palco.dataset.estado = 'pronto';
      aviso.textContent = '';
      topo.hidden = base.hidden = false;
      liga();
      canvas.addEventListener('webglcontextlost',() => falha());
    } catch (erro) {
      console.warn('3D indisponível:',erro);
      falha();
    }
  }
  // Sem 3D, a imagem fica e a ficha em texto se abre com as mesmas informações.
  function falha() {
    cena?.ativa(false);
    cena = null;
    mostra(null);
    palco.dataset.estado = 'falha';
    canvas.hidden = topo.hidden = base.hidden = true;
    acha('.pontos').replaceChildren();
    aviso.textContent = 'O 3D não abriu neste navegador. A ficha completa está logo abaixo.';
    document.querySelector('.fichas').open = true;
  }
  acha('.palco-liga').addEventListener('click',carrega);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { if (e.isIntersecting && !economia()) carrega(); },{rootMargin:'700px 0px'}).observe(palco);
    new IntersectionObserver(([e]) => { visivel = e.isIntersecting; liga(); }).observe(palco);
  } else visivel = true;
  document.addEventListener('visibilitychange',liga);
  new ResizeObserver(desvia).observe(palco);
  // Para conferir a cena nos testes.
  palco.cena3d = () => cena;
})();
