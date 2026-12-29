// Partida encontrada: cobre a primeira visita enquanto a abertura da página carrega.
// As vagas acendem conforme o carregamento real e a tela sai sozinha em até dois segundos.
(() => {
  'use strict';
  const chave = 'ebcs.partida', raiz = document.documentElement;
  const pedida = new URLSearchParams(location.search).has('partida');   // ?partida mostra de novo
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || location.hash || document.hidden) return;
  try {
    if (localStorage.getItem(chave) && !pedida) return;
    localStorage.setItem(chave,'1');
  } catch { return; }                                                    // sem memória, ela voltaria sempre

  const rostos = new Image();
  rostos.fetchPriority = 'high';                                          // antes das outras imagens da página
  rostos.src = 'assets/partida.webp';

  const tela = document.createElement('div');
  tela.className = 'partida';
  tela.setAttribute('aria-hidden','true');                               // leitores de tela seguem direto para a página
  tela.innerHTML = `<div class="partida-caixa">
    <p class="partida-local">Mix na Glacon, Brasília</p>
    <p class="partida-titulo">Partida encontrada</p>
    <div class="partida-vagas">${Array.from({length:10},(_,i) => `<i style="--i:${i}"></i>`).join('')}</div>
    <button type="button" tabindex="-1">Aceitar</button>
    <p class="partida-conta"><b>0</b> de 10 prontos</p>
  </div>`;
  document.body.prepend(tela);
  raiz.classList.add('na-partida');

  const vagas = tela.querySelectorAll('i'), conta = tela.querySelector('b'), botao = tela.querySelector('button');
  const ordem = [6,1,8,3,0,5,9,2,7,4], ritmo = [90,150,70,120,60,160,80,110,70,130];
  let prontos = 0, liberados = 4, passo = 0, fim = false;

  const libera = () => { liberados += 2; };
  document.fonts.ready.then(libera,libera);
  document.addEventListener('DOMContentLoaded',() => {
    libera();
    const foto = document.querySelector('.scene img');
    (foto ? foto.decode() : Promise.resolve()).then(libera,libera);
  },{once:true});

  function acende() {
    vagas[ordem[prontos++]].className = 'pronta';
    conta.textContent = prontos;
  }
  function segue() {
    if (prontos < Math.min(10,liberados)) acende();
    if (prontos === 10) entra(320);
    else passo = setTimeout(segue,ritmo[prontos]);
  }
  function entra(espera) {
    if (fim) return;
    fim = true;
    clearTimeout(passo);
    clearTimeout(limite);
    while (prontos < 10) acende();
    tela.classList.add('completa');
    for (const nome of sinais) removeEventListener(nome,aceita,true);
    setTimeout(() => {
      raiz.classList.remove('na-partida');                               // a abertura da página começa junto com a saída
      tela.classList.add('sai');
      setTimeout(() => tela.remove(),420);
    },espera);
  }
  function aceita() {
    botao.textContent = 'Aceito';
    botao.classList.add('aceito');
    entra(260);
  }
  const sinais = ['pointerdown','keydown','wheel'];
  for (const nome of sinais) addEventListener(nome,aceita,{capture:true,passive:true});
  const limite = setTimeout(() => entra(320),1650);
  passo = setTimeout(segue,260);
})();
