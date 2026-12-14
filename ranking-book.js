(() => {
  'use strict';

  function open(archive,published,category,ranks,refresh) {
    const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
    const year = today.slice(0,4), month = today.slice(0,7);
    const data = published && EBCSSeason.fingerprint === archive.fingerprint ? EBCSSeason : {};
    const players = archive.players.map(p => {
      const link = data.links?.find(l => l.playerId === p.id);
      const aliases = link?.nick ? [...p.aliases,p.name] : p.aliases;
      return {...p, aliases, name:link?.nick || p.name, steamId:link?.steamId, avatar:link?.avatar, previewPhoto:null};
    });
    const matches = (data.matches || []).filter(m => m.date <= today);
    const periods = [...new Set([year,month,...matches.flatMap(m => [m.date.slice(0,4),m.date.slice(0,7)])])].sort().reverse();
    const cache = new Map();
    function rank(period) {
      if (!cache.has(period)) {
        const saved = data.closed?.[period];
        const rows = saved ? [...saved,...RankingEngine.rank(players,[],period,data.config)
          .filter(row=>!saved.some(s=>s.id===row.id))]
          : RankingEngine.rank(players,matches,period,{...data.config,asOf:today});
        cache.set(period,rows);
      }
      return cache.get(period);
    }
    const book = {year,month,periods,rank,matches,medals:data.medals || [],config:data.config};
    return {players,book,category,ranks,refresh};
  }
  globalThis.RankingBook = {open};
})();
