// A classificação do Draft e as tabelas históricas são amostras independentes.
(() => {
  'use strict';

  function profile(steamUrl, avatar) {
    if (!/^https:\/\/steamcommunity\.com\/profiles\/7656\d{13}\/?$/.test(steamUrl))
      return {steamUrl:null, avatar:null};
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

  function history(base=globalThis.ebcsPublic, season=globalThis.EBCSSeason) {
    if (!base) return [];
    const links = base.fingerprint && base.fingerprint===season?.fingerprint ? season.links : [];
    const byId = new Map(links?.map(link => [link.playerId,link]));
    const rows = [];
    for (const {id,name,provisional,summary:s} of base.players) {
      if (provisional!==false || !(s?.amostras_rating>=4) || !Number.isFinite(s.rating)) continue;
      const link = byId.get(id);
      rows.push({
        id, nick:link?.nick || name, team:null, count:s.amostras_rating,
        ...profile('https://steamcommunity.com/profiles/'+link?.steamId,link?.avatar),
        rating:s.rating, kills:s.kills, deaths:s.deaths, assists:s.assists, damage:s.damage,
        kd:s.kd, adr:s.adr, kast:s.kast, hsPct:s.hs_pct, firstKills:s.first_kills
      });
    }
    return rank(rows,'rating');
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

  globalThis.MvpEngine = {history,draft};
})();
