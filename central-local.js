// O arquivo incorporado e a importação da aba têm prioridade sobre o ranking público.
(() => {
  'use strict';
  const source = document.getElementById('private-history');
  const key = 'ebcs.arquivo.1';
  const maxBytes = 4 * 1024 * 1024;
  const text = s => typeof s === 'string' && s.length <= 160 && !/[<>&\u0000-\u001f]/.test(s);
  const positive = n => Number.isSafeInteger(n) && n > 0;
  const metric = n => n === null || (Number.isFinite(n) && n >= 0);
  const fields = ['kills','deaths','assists','damage','adr','kast','first_kills','opening_deaths',
    'clutches','k2','k3','k4','k5','hs','hs_pct','rating'];
  const hasStats = row => row && fields.every(k => metric(row[k]));
  const report = r => hasStats(r) && text(r.nick) && positive(r.relatorio) && positive(r.linha)
    && Array.isArray(r.fotos) && r.fotos.length > 0 && r.fotos.every(positive)
    && metric(r.kd_fonte) && (r.observacao === null || text(r.observacao));
  const box = b => b && positive(b.foto) && positive(b.faixa) && b.faixa <= 5
    && metric(b.marca) && metric(b.time_num) && (b.nome_time === null || text(b.nome_time));

  function parse(raw) {
    const data = JSON.parse(raw);
    const valid = data?.schema === 'ebcs-1' && typeof data.fingerprint === 'string'
      && /^[0-9a-f]{16}$/.test(data.fingerprint) && Array.isArray(data.players)
      && data.players.length >= 33 && data.players.length <= 2000
      && data.players.every((p, i) => p?.id === i && text(p.name) && p.name.trim()
        && Array.isArray(p.aliases) && p.aliases.every(text) && typeof p.provisional === 'boolean'
        && Array.isArray(p.boxes) && p.boxes.every(box)
        && Array.isArray(p.reports) && p.reports.every(report) && hasStats(p.summary)
        && metric(p.summary.kd) && p.summary.tabelas === p.reports.length
        && p.summary.amostras_rating === p.reports.filter(r => r.rating !== null).length
        && p.summary.amostras_hs === p.reports.filter(r => r.hs !== null).length
        && (p.summary.amostras_rating ? positive(p.rating) && p.rating <= 50000 : i >= 33 && p.rating === null));
    if (!valid) throw new Error('Arquivo de histórico incompatível.');
    return data;
  }

  let base = null;
  if (source) base = parse(source.textContent);
  else {
    try {
      const raw = sessionStorage.getItem(key);
      if (raw) base = parse(raw);
    } catch { /* A demonstração pública também funciona sem armazenamento. */ }
  }
  const published = !base && !!globalThis.ebcsPublic;
  if (published) base = parse(JSON.stringify(globalThis.ebcsPublic));
  const stateKey = published ? 'ebcs.publico.' + base.fingerprint :
    base ? key + '.' + base.fingerprint : 'ebcs.central.1';
  function remove() {
    if (published || source || !base) return;
    sessionStorage.removeItem(stateKey);
    sessionStorage.removeItem(key);
    location.reload();
  }
  async function load(file) {
    if (file.size > maxBytes) throw new Error('Escolha um arquivo de até 4 MB.');
    const raw = await file.text();
    parse(raw);
    sessionStorage.setItem(key,raw);
    location.reload();
  }
  globalThis.mixLocal = {base, published, embedded:!!source, load, remove, stateKey};
})();
