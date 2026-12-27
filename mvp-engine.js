(() => {
  'use strict';

  function profile(steamUrl, avatar) {
    // Um capitão pode ter foto pública sem divulgar o ID ou o link de sua conta.
    if (!/^https:\/\/steamcommunity\.com\/profiles\/7656\d{13}\/?$/.test(steamUrl)) steamUrl=null;
    const hash = /^https:\/\/(?:avatars\.(?:(?:fastly|cloudflare|akamai)\.)?steamstatic\.com|steamcdn-a\.akamaihd\.net\/steamcommunity\/public\/images\/avatars\/[a-f0-9]{2})\/([a-f0-9]{40})_full\.jpg$/i.exec(avatar)?.[1];
    return {steamUrl, avatar:hash ? 'https://avatars.steamstatic.com/'+hash+'_full.jpg' : null};
  }

  function rank(rows, field) {
    rows.sort((a,b) => b[field]-a[field] || a.nick.localeCompare(b.nick,'pt-BR'));
    rows.forEach((row,i) => {
      row.rank = i && rows[i-1][field]===row[field] ? rows[i-1].rank : i+1;
    });
    return rows;
  }

  // A projeção pública já consolida apenas mapas encerrados, incluindo o mata-mata.
  // Versões anteriores da súmula só trazem abates. Nunca comparar abates com ratings.
  function draft(players) {
    const rows = players.filter(p => p.games>0 && p.reported>0);
    const field = rows.some(p => Number.isFinite(p.rating)) ? 'rating' : 'kills';
    return rank(rows.filter(p => Number.isFinite(p[field])).map(p => ({
      ...p, ...profile(p.steamUrl,p.avatar), count:p.reported,
      rating:p.rating ?? null, kast:p.kast ?? null, firstKills:p.firstKills ?? null
    })),field);
  }

  globalThis.MvpEngine = {draft,profile};
})();
