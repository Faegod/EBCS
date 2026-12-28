// Origem do backend (sem /api). Deixe vazio quando o próprio serviço entrega /EBCS/.
globalThis.EBCS_API = '';

globalThis.EBCSLive = (() => {
  const status = {
    waiting:'Aguardando', warmup:'Aquecimento', knife:'Round de faca', live:'Ao vivo',
    paused:'Pausada', halftime:'Intervalo', overtime:'Prorrogação', finished:'Finalizada', interrupted:'Interrompida'
  };
  const modes = {live:'Servidor real', replay:'Demonstração · Replay', sandbox:'Demonstração · Sandbox'};
  const date = value => value ? new Date(value).toLocaleString('pt-BR') : 'Sem eventos';
  const original = location.pathname.endsWith('/original.html') || new URLSearchParams(location.search).get('modo') === 'original';
  const api = original ? '/api/original' : '/api';
  const storageKey = 'ebcs.original.api.1';
  function validate(value) {
    if (!value) return '';
    const message = 'Informe apenas a origem HTTPS da API ou HTTP em localhost ou 127.0.0.1.';
    if (!/^https?:\/\/[\w.\[\]:-]+\/?$/i.test(value) || !URL.canParse(value)) throw new Error(message);
    const url = new URL(value);
    if (url.protocol !== 'https:' && !['127.0.0.1','localhost','[::1]'].includes(url.hostname)) throw new Error(message);
    return url.origin;
  }
  function configure(value) {
    const endpoint = validate(value.trim());
    if (endpoint) sessionStorage.setItem(storageKey,endpoint);
    else sessionStorage.removeItem(storageKey);
  }
  let selected = '';
  if (original) {
    try { selected = validate(sessionStorage.getItem(storageKey)); } catch {}
  }
  const origin = selected || EBCS_API.replace(/\/+$/, '') ||
    (location.hostname.endsWith('.github.io') || location.protocol === 'file:' ? '' : location.origin);
  const admin = globalThis.EBCSAcesso?.admin();
  const controle = document.querySelector('header a[href="controle.html"]');
  if (admin && controle) controle.hidden = false;
  if (original && !location.pathname.endsWith('/original.html')) {
    for (const link of document.querySelectorAll('header a[href]')) {
      if (admin && link.pathname.endsWith('/jogador.html')) {
        link.href = 'original.html';
        link.textContent = 'Partidas ao vivo';
      } else if (/\/(placar|controle)\.html$/.test(link.pathname)) {
        link.search = '?modo=original';
        link.removeAttribute('target');
      }
    }
  }
  async function request(key, data) {
    if (!origin || location.protocol === 'file:')
      throw new Error('Configure a origem da API ou abra o site pelo serviço Live.');
    const response = await fetch(origin + api + (key ? '/admin' : '/live'), {
      cache:'no-store', credentials:'omit', redirect:'error', referrerPolicy:'no-referrer',
      headers:{...(key && {Authorization:'Bearer ' + key}), ...(data && {'Content-Type':'application/json'})},
      method:data ? 'POST' : 'GET', body: data ? JSON.stringify(data) : undefined,
      signal:AbortSignal.timeout(data ? 60000 : 8000)
    });
    const json = await response.json().catch(() => null);
    if (!response.ok || !json) {
      const error = new Error(json?.error || 'API indisponível. Confira a origem em live-config.js.');
      error.code = response.status;
      throw error;
    }
    return json;
  }
  const text = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const mapId = name => 'de_' + (name === 'Dust II' ? 'dust2' : name.toLowerCase());
  return {status, modes, date, request, origin, text, mapId, original, api, configure};
})();
