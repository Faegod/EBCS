(() => {
  'use strict';
  const format = document.getElementById('format');
  const search = document.getElementById('search');
  const nav = document.querySelector('.navigation');
  const status = document.getElementById('shared');
  const link = document.getElementById('shareURL');
  const detail = document.getElementById('detail');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  document.getElementById('about').onclick = () => format.showModal();
  format.querySelector('button').onclick = () => format.close();

  // Voltar à primeira linha visível ao mudar de seção com a barra fixa.
  function align(typing = false) {
    const y = nav.closest('main').getBoundingClientRect().top;
    if (y < -1 || (typing && y>1 && matchMedia('(max-width:800px)').matches)) {
      window.scrollBy({top:y,behavior:'instant'});
    }
  }
  nav.addEventListener('click', e => { if (e.target.closest('[data-view]')) align(); });
  search.addEventListener('input',()=>align(!!search.value.trim()));
  document.addEventListener('keydown', e => {
    if (format.open || detail.open || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key==='/' && !e.target.matches('input,textarea')) {
      e.preventDefault();
      search.focus();
      search.select();
      align();
    }
    if (e.key==='Escape' && !link.hidden) {
      status.textContent='';
      link.hidden=true;
      document.getElementById('share').focus();
    }
    const group = e.target.closest('nav,.round-picker');
    if (!group || !['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
    e.preventDefault();
    const buttons = [...group.querySelectorAll('button')];
    const i = buttons.indexOf(e.target);
    const index = e.key==='Home' ? 0 : e.key==='End' ? buttons.length-1 :
      (i + (e.key==='ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[index].focus({preventScroll:true});
    buttons[index].click();
  });

  for (const modal of [format,detail]) {
    modal.addEventListener('click',e => {
      if (e.target!==modal) return;
      const {left,right,top,bottom} = modal.getBoundingClientRect();
      if (e.clientX<left || e.clientX>right || e.clientY<top || e.clientY>bottom)
        modal.querySelector(modal===detail ? '#close' : 'button').click();
    });
  }
  let feedbackTimeout;
  new MutationObserver(()=>{
    clearTimeout(feedbackTimeout);
    if (status.textContent && link.hidden) feedbackTimeout = setTimeout(()=>{status.textContent=''},2300);
  }).observe(status,{childList:true});
  document.addEventListener('click',e=>{
    if (status.textContent && !e.target.closest('.actions')) {
      status.textContent='';
      link.hidden=true;
    }
  });
  document.querySelector('footer a').addEventListener('click',e=>{
    e.preventDefault();
    document.getElementById('about').focus({preventScroll:true});
    window.scrollTo({top:0,behavior:reduced.matches?'instant':'smooth'});
  });
})();
