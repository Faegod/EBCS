// Pôsteres vetoriais do sorteio. Cada cena cabe em 360 × 150 e pode se repetir na tela.
(() => {
  const path = (color, d) => `<path fill="#${color}" d="${d}"/>`;
  const line = (color, d, width = 1) => `<path fill="none" stroke="#${color}" stroke-width="${width}" d="${d}"/>`;
  const disc = (color, x, y, r) => `<circle fill="#${color}" cx="${x}" cy="${y}" r="${r}"/>`;
  const repeat = (count, draw) => Array.from({length:count}, (_, i) => draw(i)).join('');
  const place = (x, y, scale, scene) => `<g transform="translate(${x} ${y}) scale(${scale})">${scene}</g>`;

  function sky(color, light, x, y) {
    return path(color, 'M0 0h360v150H0Z') + disc(light, x, y, 32)
      + path(light, 'M30 33h16l9-5h14l5 3h13l6 2h24ZM215 53h21l7-3h30l6 3h13ZM250 18h14l8-4h16l3 2h21l9 2ZM101 61h12l9-3h25l4 2h19v1Z');
  }
  const birds = (x, y) => place(x, y, 1, line('433643', 'M0 0q5 0 7 4q2-4 7-4m5 7q3 0 4 3q2-3 5-3m2-9q3-1 5 2q2-3 5-3', 1.4));

  function palm(x, y, size, color) {
    return place(x, y, size, path(color, 'M-6 113Q8 43-2 0H1Q14 46 4 113ZM0 0Q-23-29-44-9l12-3-3 3 15-1-3 3ZM0 0Q-33-14-46 17l14-10-4 6 14-8-3 5ZM0 0Q-27-1-22 32l6-13v5l6-12v6ZM0 0Q-13-31 7-34L2-25l5-3-6 17ZM0 1Q20-32 38-12l-12-2 5 3-15 1 4 2ZM0 1Q39-17 44 15L30 6l2 4-11-6 2 4ZM0 0Q28 0 29 31L19 18v5l-8-12v5Z'));
  }

  function inferno() {
    const shade = '392d43';
    return sky('ec9060','fff2b9',138,61)
      + path('cc6050','M0 73l92 8 22-5 24 7 31-6 48 3 38-8 105 12v66H0Z')
      + path('904454','M0 97l104-9 20 2 24-6 19 6 33-4 17-9 18 8 125 5v60H0Z')
      + path('ffca71','M173 107V43h28v65ZM146 116V96l22-10 27 10v20Z')
      + path('95404a','M192 43h9v66h-9zM174 45h27v3h-27zM154 95l14-10 28 10v14h-8V97l-20-9zM178 58a4 6 0 018 0v8h-8Z')
      + path('6c3240','M169 44l14-22 21 22Zm2 24h31v3h-31zm24-9q1-13 4 0v7h-4Z')
      + path('e0663e','M169 44l14-22 10 22z')
      + line('623345','M183 13v13m-4-9h8',1.5)
      + disc('fff2b9',182,78,5) + line(shade,'M182 74v4l3 1')
      + birds(114,36)
      + path('513146','M91 118l12-41 3-20 4 14 1 18 5 9 7-22 5-7 5 22 3 15 65 5 8-38 4-5 8 34 6 5 4-29 5-5 12 51Z')
      + path('de7348','M0 0h40l63 40v110H0ZM226 76l39-20 95-17v111H226Z')
      + path('ffb962','M39 1l63 41v69l-61 23ZM227 78l35-19v33l-35 17Z')
      + path('a34337','M103 114V62l34 11v40ZM265 25l41-25h54v150h-95Z')
      + path(shade,'M0 0h40v150H0ZM37 0h15l61 42-8 4L38 6ZM103 61l39 12-5 3-34-10ZM260 25l39-25h61v150h-57V8l-41 24Z')
      + path('702f35','M52 38l15 7v25l-15-4ZM78 51l11 6v19l-11-3ZM111 74l9 2v14l-9-1ZM241 80l11-6v14l-11 4ZM275 41l14-7v28l-14 6Z')
      + line(shade,'M26 6Q160 99 305 8M75 20Q174 90 321 49')
      + path(shade,'M31 68l67 15-6 6-61-11ZM269 80l45-13v83h-45ZM113 122v-14a8 10 0 0116 0v13ZM156 118v-11a8 10 0 0116 0v11Z')
      + path('ffb957','M0 150l140-38h67l153 38Z')
      + path(shade,'M0 101l82 3 63 10-59 10 88 6-68 5 98 15H0ZM360 93l-126 15-48 6 53 5-38 5 68 26h91Z')
      + path('75404a','M0 25l24 8v47L0 74ZM292 150v-44a19 30 0 0138 0v44h-5v-44a14 24 0 00-28 0v44ZM70 111l11-1v-15l-35-4v24l10-1V94l14 2ZM25 92h7v24h-7Z')
      + line('ef8653','M126 123h31m19 3h14m-23 13h36m-40-22h23M239 77l14-8');
  }

  function dust() {
    const deep = '473337';
    return sky('e5bb88','fff3cf',244,57)
      + path('ce9864','M0 88l105-28 51 23 30-11 36 12 41-20 97 14v72H0Z')
      + path('b37c58','M102 120V84h42v-7h30v12h47V70h28v9h35v51Z')
      + path('754438','M129 54h26v43h-26zM126 54l3-5q13-13 26 0l4 5ZM140 40v-9h2v9Z')
      + path('ffda95','M130 55h17v40h-17zM154 93h24l7-11 24-4 12 6v27h-67Z')
      + path('a75f3d','M134 60h4v11h-4zM141 60h4v11h-4zM102 150V89h108v61Z')
      + path('e7a95f','M114 150V85h94v65ZM106 82h106v6H106Z')
      + path('ffdd9b','M109 81h103v3H109ZM137 137v-24q0-14 23-21q23 7 23 21v24Z')
      + path(deep,'M141 137v-24q0-11 19-17q19 6 19 17v24ZM110 83V43h3v40ZM100 52h25v3h-25Z')
      + line(deep,'M-6 14Q66 70 104 51Q192 79 263 35M111 54Q167 64 269 33M115 51Q166 105 287 48')
      + birds(170,25)
      + palm(255,47,.86,'764b3c')
      + path('bd7545','M0 0h20l67 35v115H0ZM224 85l136-41v106H224Z')
      + path('f6c87c','M8 4l80 36v74l-80 19ZM87 65l27 9v49l-27 4ZM224 87l58-16v48l-58-5Z')
      + path('884c38','M0 0h27l68 34-4 5L8 5ZM0 0h27v140H0ZM31 30l39 14v45l-39-7ZM237 93l13-3v13l-13 2Z')
      + repeat(7,i=>path('4d3b38',`M34 ${35+i*7}l33 ${12-i}v3l-33 -${12-i}Z`))
      + path('f3c486','M0 150l132-33h63l165 33Z')
      + path(deep,'M0 84l62 10v13l44 5v10l40-5-39 13 53 5-83 15H0ZM204 116l81-5V55l82-36v131H240l31-8-81-14 56-3Z')
      + path('95644d','M291 83l11-4v12l-11 2ZM307 76l11-4v15l-11 2ZM324 70l11-4v17l-11 2ZM285 55l75-35v8l-75 30Z')
      + line('ca8847','M116 94h10m-11 4h5m68 10h11m-6 4h15m-93-39 11 1m-42 75 28-8m64-8h16',2)
      + path('95644d','M8 92l49 7v35l-49 3Zm5 4v34l40-1v-26ZM64 111l37 4v24l-37 4Zm5 5v21l28-2v-16Z')
      + line('95644d','M13 95l40 36M69 136l27-17',4);
  }

  function mirage() {
    return sky('85c8cc','fff0ad',227,53)
      + birds(148,26)
      + path('d29979','M0 80l72-12 15 1 32-12 33 12 26-6 22 10 47-6 29 9 84-10v84H0Z')
      + path('f4bc81','M94 126V81h25q11-23 30 0h34v-9h52v-9h30v32h38v30Z')
      + path('bc5c49','M90 124V83h71v15h40v-8h33v23h18v27Z')
      + path('f6af74','M155 96V33h31v63ZM158 31v-9h10v9ZM228 89l47-11v50h-47Z')
      + path('934653','M173 34h13v63h-13ZM151 31h38v5h-38zM152 54h36v3h-36zM162 14h2v9h-2zM159 49v-6a4 4 0 018 0v6ZM159 74v-9a4 4 0 018 0v9Z')
      + path('ffdb93','M155 32h18v2h-18ZM117 128V89h43l19 12v24Z')
      + path('ba5a43','M136 128v-17q0-11 11-14q11 3 11 14v17ZM182 106h16v13h-16z')
      + palm(250,65,.58,'633c47') + palm(97,54,.64,'824248')
      + path('e4855d','M0 23l75 31v96H0Zm75 50l43 14v63H75ZM269 46l91-35v139h-91Z')
      + path('275770','M0 0h35v5l31 15v72l-66 7ZM0 78h70l38 12v50H0Z')
      + path('67c2c9','M32 6l31 16v67l-31-4ZM75 81l29 10v35l-29 4Z')
      + path('ffe097','M268 49l82-31v49l-82 16ZM217 103l51-12v36l-51-7Z')
      + path('b55548','M285 50l23-8v22l-23 7ZM231 108l13-3v12l-13 2Z')
      + path('182f41','M0 0h34v88H0ZM25 0h10l38 18-5 5-38-18ZM40 35l15 6v26l-15-3ZM3 84l78 10v5L3 91Z')
      + line('182f41','M25 24Q160 79 360 13')
      + palm(274,31,1,'193841')
      + path('ffce8d','M0 150l131-35h74l155 35Z')
      + path('182f41','M0 90l61 10v17l76 1-55 12 95 20H0ZM204 116l86-5V84l70-28v94H219l26-9-50-7 54-6Z')
      + path('265065','M297 96l15-4v22l-15 2Zm17-5 19-6v25l-19 4ZM16 102l18 2v22l-18-1Z')
      + line('f5a36d','M95 129h50m10 5h26m-20-10h29m-38 17h18M113 109h17m-16-6h9',2);
  }

  function nuke() {
    const steel = '204568';
    function tower(x, y, scale) {
      return place(x,y,scale,
        path('f8eed2','M0 0h53q-9 52 21 104H-18Q12 49 0 0Z')
        + path('86a7b5','M25 0h28q-9 52 21 104H22Q36 46 25 0Z')
        + path('416e8b','M43 0h10q-9 52 21 104H48Q45 66 43 0Z')
        + path(steel,'M-1 0h55v3H-1Z'));
    }
    return sky('6ba4c4','fff3c9',89,47)
      + path('d6e4dc','M116 59q-12-22 13-27q-7-21 24-23q-4-14 7-20h91l-79 26q15 26-25 20q-13 4-5 24ZM198 36q-23-16 12-23q-11-19 22-23h70l-58 27q-19-3-26 20Z')
      + tower(111,53,.69) + tower(182,33,1)
      + path('e8e6cf','M265 99V80a33 31 0 0166 0v37Z')
      + path('4385a1','M288 50q45-9 45 41v32h-23q11-64-22-73Z')
      + path(steel,'M0 102V78h51v10h34v-7h23v22h50V83h26v23h22V93h32V74h122v76H0Z')
      + path('f2a44b','M93 96h94v9H93ZM240 78h120v6H240Z')
      + repeat(10, i=>path('a4ccda', `M${245+i*11} 87h8v6h-8z`))
      + repeat(2,i=>place(57+i*19,17+i*15,1,
        path('fbf2d1','M0 0h7l2 86H-2Z') + path('c35338','M0 0h7v9H0ZM0 20h7v11H0ZM-1 42h9v11H-1ZM-1 64h10v11H-1Z')
        + path('a06b4c','M5 0h2l2 86H6Z')))
      + line('122c46','M12 109L31 33l19 77M18 54h26L31 34ZM18 54l25 35H19l20-35M12 71h38l-14-8H24Z',2)
      + line('122c46','M-15 69L20 54q52 42 141 7M-15 78l59-24q38 49 123 7')
      + path('e4d8ad','M0 109h172v41H0ZM217 103h53v47h-53Z')
      + path('356282','M0 118h171v32H0ZM172 109l27 9v32h-27Z')
      + path('112c45','M0 127h90v-12h56v35H0ZM237 119h32v-17h91v48H210Z')
      + repeat(6,i=>path('698ea5',`M${99+i*7} 119h4v27h-4z`))
      + path('f3ac45','M262 123h67v27h-67Z') + repeat(8,i=>path('ad5830',`M${267+i*8} 126h3v24h-3Z`));
  }

  function ancient() {
    const forest = '103e38';
    const leaf = path(forest,'M0 0q-8-33-38-43l17 16-9-2L-9-9ZM0 0q-12-37 3-63l1 27 6-6L5-8ZM0 0Q9-40 45-42L21-26l11-3ZM0 0Q25-22 47-10L23-9l4 3Z');
    return sky('9abca2','ffe6a4',149,51)
      + birds(190,21)
      + path('558c77','M0 55l56-30 62 34 20-6 49 14 46-32 44 23 41-35 42 4v123H0Z')
      + path('236961','M0 80q44-24 72-12q10-17 29 5q18-5 23 10h91q13-25 28-14q31-22 52 2l65-34v113H0Z')
      + path('c39851','M143 65V45h74v28Z')
      + path('ffd582','M141 44h78v6h-78ZM143 52h71v4h-71Z')
      + path('385542','M189 50h28v22h-28ZM160 55h14v14h-14Z')
      + repeat(5, i=>place(136-13*i,64+11*i,1,
        path('d7ac5f',`M0 0h${88+i*26}v12H0Z`)
        + path('60714d',`M${59+i*18} 0h${29+i*8}v12h-${30+i*8}Z`)
        + path('f7cd7a',`M-1 0h${90+i*26}v3H-1Z`)))
      + path('92723a','M158 64h17l20 56h-71Z') + path('ffe396','M155 64h5l-27 54h-11ZM174 64h5l22 55h-9Z')
      + repeat(13,i=>path('524e35',`M${159-2*i} ${67+4*i}h${16+3*i}v2h-${16+3*i}Z`))
      + path('6cb095','M0 119h360v31H0Z')
      + path('e9d18a','M120 123h70l-24 3h-54ZM151 129h66l-16 2h-70ZM129 135h36l12 3h-64ZM164 142h57l-41 2Z')
      + path(forest,'M0 0h111Q96 22 76 15Q43 26 31 89l58 10 16 20-36 7 65 24H0ZM360 0H273q4 20 39 16l9 59-37 20-27 5-22 20 58 7-79 23h146Z')
      + line(forest,'M40 11Q81 114 91 0M99 0q4 39-7 45M318 15q-5 62-39-11',2)
      + place(54,137,1.5,leaf) + place(287,123,.86,leaf) + place(328,145,1.8,leaf);
  }

  function overpass() {
    const ink = '2a3244';
    return sky('92b1c0','ffe5ac',146,46) + birds(192,19)
      + path('678296','M0 80h69V56h38v11h19V52h14v19h78V40h24v15h11V26h22v29h11v-7h23v62H0Z')
      + path('e7dfcb','M165 112l4-87h3l3 87Z')
      + path('566482','M171 112V25h1l5 87Z')
      + disc('f6e2b7',170,35,10)
      + path('45516a','M160 32h20v6h-20zM171 25q17 9 0 20Z')
      + line('383d53','M170 6v19',2)
      + path('42586b','M80 100V71h55v14h62V62h15v12h76v54Z')
      + repeat(6,i=>path('ecb966',`M${86+i*8} 75h5v7h-5Z`))
      + path('a5a37b','M0 110h360v40H0Z')
      + path('efcb7a','M57 150l144-40h12l-50 40Z')
      + path('735041','M0 58l360 38v13L0 81Z')
      + path(ink,'M0 59l360 36v4L0 69ZM0 79l360 27v4L0 84ZM70 84l57 5-13 9v34H89V96ZM233 99l32 2-10 9v12h-18v-16Z')
      + path('d69858','M93 98l11 1v31H93ZM240 110h7v9h-7Z')
      + place(38,40,1,`<g transform="skewY(6)">` + path('ffbf46','M0 0h163q10 0 22 16v3H0Z')
        + path(ink,'M0 0h162v3H0ZM169 5h6l7 9h-10ZM0 17h185v3H0Z')
        + repeat(14,i=>path(ink,`M${i*12+2} 5h9v8h-9Z`)) + '</g>')
      + line(ink,'M12 7v74m-8-64 53 6m-39 1 29 4M294 48v56m-12-51h44M0 15l360 46M0 28l360 35',1.5)
      + path('b86131','M0 125V80q14-11 36-1q18-9 22 11q27-2 20 22ZM360 120V23q-31-5-43 25q-44 5-28 34q-27 12-17 28Z')
      + path(ink,'M0 102l142 19-64 4 41 5-40 20H0ZM360 37l-27 43-31-14 5 6 21 17-7 27-77-3-41 8 48 5-73 24h182Z');
  }

  function anubis() {
    const deep = '422d3b';
    function pylon(x, y, size) {
      return place(x,y,size,
        path('c75e38','M0 0h68l10 95h-88Z')
        + path('f7b653','M-2 0h41l-6 91h-43ZM-5-5h76v6H-5Z')
        + path('8b3c31','M0 4h69l1 5H0ZM4 26h29v3H4ZM2 62h29v3H2Z')
        + disc('8b3c31',17,45,9)
        + line('8b3c31','M5 45h25M17 33v24',2));
    }
    return sky('ee834d','ffe696',201,55) + birds(131,19)
      + path('c55137','M90 91l37-30 37 30h-24l45-51 59 51h-46l38-20 39 20v45H90Z')
      + path('ffb650','M91 91l36-30 16 30ZM140 91l45-51-8 51ZM198 91l38-20-12 20Z')
      + path('923a33','M0 92h89v-9h39v12h106V82h54v19h72v49H0Z')
      + pylon(71,51,.69) + pylon(233,33,.9)
      + path('773536','M217 12l6 11 4 86h-18l2-86Z')
      + path('ffe08b','M217 12v97h-8l2-86Z')
      + path('573241','M0 103h114v6h119v-8h127v49H0Z')
      + path('59858c','M0 112h360v38H0Z')
      + path('f9c46a','M161 115h61l-83 4ZM184 124h46l-32 3h-45ZM160 130h19l10 3h-52ZM209 138h63l-79 3ZM123 146h49l-6 2h-58Z')
      + palm(289,39,.92,deep)
      + path(deep,'M0 0h65l-13 14v90l87 8-30 4 48 11H60l91 23H0ZM360 2h-55l16 39v65l-67 7 46 9-36 11-52 17h148Z')
      + path('c86e37','M51 14h-9v90h9ZM26 21h24v5H26ZM308 22h52v6h-52ZM321 39h5v64h-5Z');
  }

  const scenes = new Map([
    ['Inferno', inferno], ['Dust II', dust], ['Mirage', mirage], ['Nuke', nuke],
    ['Ancient', ancient], ['Overpass', overpass], ['Anubis', anubis]
  ]);

  function art(name) {
    const scene = scenes.get(name);
    if (!scene) return '';
    return `<svg xmlns="http://www.w3.org/2000/svg" class="map-art" width="100%" viewBox="0 0 360 150" aria-hidden="true" focusable="false">${scene()}</svg>`;
  }

  // Método do círculo. O primeiro time é fixo e os demais rodam a cada mapa.
  function rounds(count) {
    if (count !== 4 && count !== 6) throw new RangeError('O mix precisa de 4 ou 6 times.');
    const order = Array.from({length: count}, (_, i) => i);
    return Array.from({length: count - 1}, () => {
      const pairs = order.slice(0, count / 2).map((id, i) => [id, order[count - 1 - i]]);
      order.splice(1, 0, order.pop());
      return pairs;
    });
  }

  window.mixMaps = {pool:[...scenes.keys()], art, rounds};
})();
