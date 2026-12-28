// Protótipo de navegação por aba. As APIs validam suas próprias credenciais.
(() => {
  'use strict';
  const restrito = document.currentScript.dataset.requer === 'admin';
  const chave = 'ebcs.acesso';
  function admin() {
    try { return sessionStorage.getItem(chave) === 'admin'; }
    catch { return false; }
  }
  function limpar() {
    for (const nome of Object.keys(sessionStorage)) {
      if ([chave, 'ebcs.listas.chave', 'ebcs.listas.origem', 'ebcs.controle.local', 'ebcs.original.api.1', 'ebcs.arquivo.1'].includes(nome)
          || nome.startsWith('ebcs.arquivo.1.')) sessionStorage.removeItem(nome);
    }
  }
  globalThis.EBCSAcesso = {admin};
  const inicial = admin();
  function conferir() {
    if (restrito && !admin()) {
      document.documentElement.hidden = true;
      location.replace('login.html');
    } else if (inicial !== admin()) {
      location.reload();
    }
  }
  conferir();
  window.addEventListener('pageshow', event => {
    if (event.persisted) conferir();
  });
  document.addEventListener('click', event => {
    const alvo = event.target.closest('[data-sair], [data-visitante]');
    if (!alvo) return;
    event.preventDefault();
    try {
      limpar();
      if (alvo.hasAttribute('data-visitante')) sessionStorage.setItem(chave,'visitante');
    } catch { /* A visita também funciona sem armazenamento. */ }
    location.replace(alvo.hasAttribute('data-visitante') ? 'jogador.html' : 'login.html');
  });
  async function iniciarListas(usuario, senha) {
    if (!['localhost','127.0.0.1'].includes(location.hostname)) return;
    try {
      const resposta = await fetch('/api/listas/sessao', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({usuario,senha}), redirect:'error', credentials:'omit',
        signal:AbortSignal.timeout(3000)
      });
      if (!resposta.ok) return;
      const dados = await resposta.json();
      if (typeof dados.chave === 'string' && dados.chave) {
        sessionStorage.setItem('ebcs.listas.origem',location.origin);
        sessionStorage.setItem('ebcs.listas.chave',dados.chave);
        if (dados.controleLocal) sessionStorage.setItem('ebcs.controle.local',dados.controleLocal);
      }
    } catch { /* A gestão local pode ser aberta com o serviço desligado. */ }
  }
  document.addEventListener('DOMContentLoaded', () => {
    if (inicial) {
      for (const link of document.querySelectorAll('[data-entrada]')) {
        link.href = 'painel.html';
        link.querySelector('span').textContent = 'Painel';
      }
    }
    const form = document.getElementById('acesso');
    if (!form) return;
    const liveDraft = new URLSearchParams(location.search).get('destino') === 'live-draft';
    const destino = liveDraft ? 'controle.html?modo=original' : 'painel.html';
    if (liveDraft && inicial) return location.replace(destino);
    const erro = document.getElementById('erro-acesso');
    const enviar = form.querySelector('button');
    const visitante = document.querySelector('[data-visitante]');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (enviar.disabled) return;
      const usuario = form.elements.usuario.value.trim();
      const senha = form.elements.senha.value;
      form.elements.senha.value = '';
      if (usuario !== 'admin' || senha !== 'admin') {
        erro.textContent = 'Usuário ou senha incorretos. Tente novamente.';
        form.elements.senha.focus();
        return;
      }
      erro.textContent = '';
      enviar.disabled = visitante.disabled = true;
      enviar.textContent = 'Entrando…';
      try {
        limpar();
        sessionStorage.setItem(chave,'admin');
        if (!liveDraft) await iniciarListas(usuario, senha);
        location.replace(destino);
      } catch {
        enviar.disabled = visitante.disabled = false;
        enviar.textContent = 'Entrar';
        erro.textContent = 'Permita o armazenamento nesta aba para entrar no painel.';
      }
    });
  });
})();
