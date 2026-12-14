(() => {
  'use strict';
  const placeholder = 'assets/steam-default.png';
  document.addEventListener('error',e => {
    const image = e.target;
    if (image.matches?.('img[data-steam-photo]')) {
      image.removeAttribute('data-steam-photo');
      image.src = placeholder;
    }
  },true);

  // Repete a sequência apenas após a entrada, sem interromper o fogo em andamento.
  function replayLeader(event) {
    const target=event.target.closest('.rk-first,.pf-id');
    if (!target || target.contains(event.relatedTarget)) return;
    const portrait=target.querySelector('.blazing');
    if (!portrait) return;
    const effects=portrait.getAnimations({subtree:true});
    if (effects.every(effect=>effect.playState==='finished')) {
      effects.forEach(effect=>effect.play());
    }
  }
  document.addEventListener('pointerover',replayLeader);
  document.addEventListener('focusin',replayLeader);

  function fire() {
    const tips = [44,22,34,6,28,17,40];
    return `<svg viewBox="0 0 140 116" class="player-fire" aria-hidden="true">
      ${tips.map((y,i) => `<g transform="translate(${17+i*17} ${y}) scale(${i%2?-1:1} ${(106-y)/100})">
        <g class="flame-tip" style="animation-delay:-${i*.29}s;animation-duration:${.88+i*.05}s">
          <path fill="var(--ember)" d="M0 0C-4 32 27 29 16 76Q10 101 0 100C-28 96-22 49-12 39C-16 54-9 51-7 44S-16 19 0 0"/>
          <path fill="var(--heat)" d="M-3 29C2 47-21 63-8 91Q0 102 9 88C21 64 0 47-3 29"/>
          <path fill="#ffefac" d="M0 50Q8 62 6 89H-6Q-11 75 0 50"/>
        </g></g>`).join('')}
      ${tips.map((y,i)=>`<circle class="cinder" cx="${10+i*20}" cy="${y+10}" r="1.5" fill="var(--heat)" style="animation-delay:${.12+i*.17}s;--drift:${i%2?8:-6}px"/>`).join('')}
    </svg>`;
  }

  function crest() {
    const id='leader-'+(++serial);
    const wing='M1 9 42 15V31L28 29 20 23 36 25 15 20 10 16 35 20 6 15Z';
    const silhouette=`<path d="${wing}"/><path d="${wing}" transform="translate(120 0) scale(-1 1)"/>
      <path d="M39 6 51 12 60 1 69 12 81 6 76 30 60 44 44 30Z"/>`;
    return `<svg class="leader-crest" viewBox="0 0 120 46" aria-hidden="true">
      <defs>
        <linearGradient id="${id}" x2=".2" y2="1">
          <stop stop-color="#fff7ce"/><stop offset=".36" stop-color="var(--heat)"/>
          <stop offset=".52" stop-color="var(--ember)"/><stop offset=".65" stop-color="#ffeaad"/>
          <stop offset="1" stop-color="var(--heat)"/>
        </linearGradient>
        <clipPath id="${id}-clip">${silhouette}</clipPath>
      </defs>
      <g fill="url(#${id})" stroke="#271c11" stroke-width="3" paint-order="stroke">${silhouette}</g>
      <path fill="#1a1917" d="M45 14 52 17 60 9 68 17 75 14 72 28 60 39 48 28Z"/>
      <path fill="url(#${id})" d="M54 21 60 16H63V29H66V32H54V29H58V22L54 24Z"/>
      <g clip-path="url(#${id}-clip)">
        <path class="crest-glint" fill="#fff9df" d="M0 0H14L-6 46H-20Z"/>
      </g>
    </svg>`;
  }

  function avatar(p,mode) {
    const hot = mode==='year'||mode==='month';
    const source = p.steamId ? p.avatar : p.previewPhoto;
    const url = (hot && source==='assets/ebcs-160.webp') || /^https:\/\/(?:avatars\.(?:steamstatic\.com|(?:akamai|fastly)\.steamstatic\.com)|steamcdn-a\.akamaihd\.net)\/[\w./-]+$/.test(source) ? source : '';
    return `<span class="player-portrait${hot?' blazing '+mode:''}" aria-hidden="true">
      ${hot?fire():''}<img alt="" referrerpolicy="no-referrer" ${url?'data-steam-photo':''} src="${url||placeholder}" loading="lazy">${hot?crest():''}</span>`;
  }

  let serial = 0;
  function medal(m) {
    const id = 'metal-'+(++serial);
    const shades = m.type==='mix'?['#daffff','#68bcb8','#255659']:
      m.position===1?['#fff1b0','#ecb850','#825321']:m.position===2?['#fff','#c1ccd6','#5a6772']:
      m.position===3?['#ffd1a0','#cf8956','#713f2e']:['#ccd6ec','#8295b4','#394861'];
    const title=m.type==='mix'?'MIX':Number(m.position)+'º';
    const date=m.period.slice(0,7).split('-').reverse().join('/');
    return `<svg class="player-medal" viewBox="0 0 120 136" aria-hidden="true">
      <defs><linearGradient id="${id}" x2=".65" y2="1">
        ${[0,1,2,0,1,2].map((shade,i)=>`<stop offset="${i/5}" stop-color="${shades[shade]}"/>`).join('')}
      </linearGradient></defs>
      <path fill="#485058" d="M16 2h32l28 40-20 17zM104 2H72L44 42l20 17z"/>
      <g fill="url(#${id})">
        <path d="M24 2h5l26 37-5 2zM96 2h-5L65 39l5 2z"/>
        <circle cx="60" cy="78" r="55"/>
        <circle cx="60" cy="78" r="50" fill="#1b2024" stroke="#111"/>
        <circle cx="60" cy="78" r="46" fill="none" stroke="url(#${id})" stroke-width="3" stroke-dasharray="${m.type==='year'?'2 2':'1 5'}"/>
        <path d="M20 90h80v3H20zM51 57h7v32h-7zM62 57h7v32h-7zM23 87a12 10 0 0 1 24 0zM73 77h25a13 10 0 0 1-25 0"/>
        <text x="60" y="53" text-anchor="middle" font-size="12" font-weight="600">EBCS</text>
        <text x="60" y="108" text-anchor="middle" font-size="16" font-weight="600">${title}</text>
        <text x="60" y="120" text-anchor="middle" font-size="10">${date}</text>
      </g></svg>`;
  }
  // Catálogo visual independente do registro de conquistas oficiais.
  const showcase = [
    {key:'mix', title:'Campeão do Mix', description:'Medalha entregue a cada integrante da equipe campeã de uma noite de mix na Glacon.'},
    {key:'six', title:'Campeão do Sextangular', description:'Troféu da equipe que vence o torneio de seis times da EBCS.'},
    {key:'cup', title:'Campeão da Copinha', description:'Taça da equipe vencedora da Copinha da EBCS.'}
  ];
  function prize(key) {
    const id='prize-'+(++serial);
    const metal='url(#'+id+')';
    const silver=key==='cup';
    const colors=silver ? ['#657584','#edfcff','#99adbd','#f7ffff','#617489','#cbdcec','#45546a']
      : ['#8d4d0a','#ffdf82','#c5882c','#fff5bc','#ad6116','#ffd46a','#874009'];
    const mark = `<path d="M-32 0h64v3h-64zM-7-25h5v24h-5zm9 0h5v24H2zM-29-2a9 7 0 0 1 18 0zM10-10h19a10 8 0 0 1-19 0"/>`;
    const podium = `<path fill="#0c0f14" stroke="#46505a" d="M45 133h70l6 27H39z"/>
      <path fill="${metal}" d="M43 130h74v5H43zM35 159h90v6H35zM52 140h56v14H52z"/>
      <path fill="#30363b" d="M33 165h94v5H33z"/>
      <path stroke="#291d15" stroke-width="1.5" fill="none" d="M71 143h-5v8h5m-5-4h4m4-4v8h3a2 2 0 0 0 0-4h-3 3a2 2 0 0 0 0-4zM87 144q-5-3-5 3t5 3M95 144q-5-3-5 1 0 2 3 2t2 3q-2 2-5 0"/>`;
    const mix = `<path fill="#276059" d="M23 6h43l38 55-27 17zM137 6H94L56 61l27 17z"/>
      <path fill="${metal}" d="M30 6h6l42 59h-6zm25 0h6l37 53h-6zm75 0h-6L82 65h6zm-25 0h-6L62 59h6z"/>
      <rect x="60" y="47" width="40" height="16" rx="6" stroke="${metal}" stroke-width="5" fill="none"/>
      <circle cx="80" cy="112" r="58" fill="${metal}"/>
      <circle cx="80" cy="112" r="51" stroke="#50310d" fill="#162826"/>
      <circle cx="80" cy="112" r="46" fill="none" stroke="${metal}" stroke-width="4" stroke-dasharray="1 4"/>
      <g fill="${metal}" transform="translate(80 116)">${mark}</g>
      <path fill="#ffe498" d="m80 73 2 5 6 1-5 4 1 5-4-3-5 3 1-5-4-4 6-1z"/>
      <text fill="#ffe598" x="80" y="141" text-anchor="middle" font-size="20" font-weight="600">MIX</text>`;
    const six = `<g fill="${metal}">
      <path d="M17 20 80 75 143 20 125 85 94 112 109 131H51l15-19-31-27z"/>
      <path fill="#613912" d="M17 20 72 100 35 85zM143 20 88 100 125 85z"/>
      <path d="M34 35 80 8 126 35v51L80 113 34 86z"/>
      <path fill="#201a13" d="M42 40 80 18 118 40v41L80 103 42 81z"/>
      <path fill="#805421" d="m80 22 34 20-18 11H64L46 42zm0 77L46 79l16-9h36l16 9z"/>
      <path fill-rule="evenodd" d="M93 47h-8q0-5-5-5t-5 6v7q3-3 7-3 12 0 12 13v3q0 13-14 13T66 67V49q0-15 14-15 13 0 13 13M75 65v3q0 5 5 5t5-5v-3q0-6-5-6t-5 6"/>
      <path d="M58 127 80 113 102 127z"/></g>${podium}`;
    const cup = `<g fill="${metal}">
      <path stroke="${metal}" stroke-width="8" fill="none" d="M43 37C-6 15 19 83 60 83M117 37c49-22 24 46-17 46"/>
      <path d="M35 22h90C116 63 122 77 88 96v17l18 17H54l18-17V96C38 77 44 63 35 22"/>
      <ellipse cx="80" cy="22" rx="47" ry="8" fill="#3d5368" stroke="${metal}" stroke-width="4"/>
      <path fill="#214966" d="M38 34q42 9 84 0l-2 7q-40 8-80 0zM68 100h24v9H68z"/>
      <g fill="#253a50" transform="translate(80 75) scale(.78)">${mark}</g>
      <ellipse cx="80" cy="128" rx="29" ry="4"/></g>${podium}`;
    return `<svg class="player-prize" aria-hidden="true" viewBox="0 0 160 180">
      <defs><linearGradient id="${id}" x2="1" y2=".1">
        ${colors.map((c,i)=>`<stop offset="${i/6}" stop-color="${c}"/>`).join('')}
      </linearGradient></defs>${key==='mix'?mix:key==='six'?six:cup}</svg>`;
  }
  globalThis.PlayerArt={avatar,medal,showcase,prize};
})();
