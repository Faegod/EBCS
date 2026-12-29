// Cenas ilustrativas. O índice do retrato acompanha a pessoa até o pódio.
(() => {
  const ink = '#f5f3ed';
  const muted = '#b8b8b6';
  const gold = '#d6bf83';
  const rule = '#404144';
  const names = ['Jnt', 'Rnx', 'Fae', 'Dhosh', 'Xuim', 'skull', 'CFM', 'Nox', 'Lenox', 'Tyty'];
  const ranks = ['Alta', 'Média alta', 'Média', 'Média baixa', 'Baixa'];
  const colors = ['#ffdc57', '#ff847c', '#ff77ed', '#d59bff', '#91a8ff'];
  const ratings = ['30.000','27.000','24.000','17.000','10.000'];
  const art = {};
  const files = {faces:'avatares', lan:'mix-poster', arrival:'chegada-poster', cup:'taca-poster'};
  for (const key in files) {
    art[key] = new Image();
    art[key].onload = () => window.dispatchEvent(new Event('mixstoryready'));
  }
  // As imagens das etapas esperam a abertura da página terminar de carregar.
  const fetchArt = () => { for (const key in files) art[key].src = 'assets/' + files[key] + '.webp'; };
  if (document.readyState === 'complete') fetchArt();
  else addEventListener('load', fetchArt, {once:true});

  const ease = (t, start, length) => {
    const v = Math.max(0, Math.min(1, (t-start)/length));
    return v*v*(3-2*v);
  };
  const mix = (a,b,k) => a + (b-a)*k;
  const center = 'center';
  function text(c, value, x, y, size, color=ink, align='left', font='Barlow Condensed') {
    c.font = '600 '+size+'px "' + font + '", sans-serif';
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.fillText(value,x,y);
  }
  function rect(c,x,y,w,h,color) {
    c.fillStyle = color;
    c.fillRect(x,y,w,h);
  }
  function avatar(c,id,x,y,size) {
    if (art.faces.naturalWidth) {
      const cell = art.faces.naturalWidth/5, left = x-size/2, top = y-size/2;
      c.save();
      c.beginPath();
      c.roundRect(left,top,size,size,size*.09);
      c.clip();
      const back = c.createLinearGradient(0,top,0,top+size);
      back.addColorStop(0,id<5?'#343a42':'#4a3d1f');
      back.addColorStop(1,id<5?'#15181b':'#1a1710');
      rect(c,left,top,size,size,back);
      // O recorte aproxima o rosto para continuar legível no celular.
      c.drawImage(art.faces,(id%5+.12)*cell,((id<5?0:1)+.13)*cell,cell*.76,cell*.76,left,top,size,size);
      rect(c,left,top+size-size*.03,size,size*.03,id<5?'#aab4c0':gold);
      c.restore();
    }
  }
  // Partículas calculadas pelo tempo da etapa: pausar ou voltar mostra sempre o mesmo quadro.
  const noise = n => { const v = Math.sin(n*127.1)*43758.5453; return v-Math.floor(v); };
  function ambience(c,t) {
    const glow = c.createRadialGradient(600,430,60,600,430,760);
    glow.addColorStop(0,'#d6bf8314');
    glow.addColorStop(1,'#d6bf8300');
    rect(c,0,0,1200,960,glow);
    c.fillStyle = gold;
    for (let i=0;i<30;i++) {
      const life = (noise(i)+t*(.05+.07*noise(i+40)))%1;
      c.globalAlpha = .5*Math.sin(Math.PI*life)*(.4+.6*noise(i+80));
      c.beginPath();
      c.arc(1200*noise(i+120)+34*Math.sin(t*.8+i),960*(1-life),1.5+2.6*noise(i+160),0,7);
      c.fill();
    }
    c.globalAlpha = 1;
  }
  function burst(c,x,y,since,count=26,reach=250) {
    if (since<=0 || since>=1.3) return;
    const out = 1-(1-since/1.3)**3;
    c.save();
    c.lineCap = 'round';
    for (let i=0;i<count;i++) {
      const angle = i/count*Math.PI*2+noise(i), far = reach*(.45+.55*noise(i+9))*out;
      const px = x+Math.cos(angle)*far, py = y+Math.sin(angle)*far+70*since*since, tail = 26*(1-out)+3;
      c.globalAlpha = 1-since/1.3;
      c.strokeStyle = i%4 ? gold : ink;
      c.lineWidth = 3+3*noise(i+30);
      c.beginPath();
      c.moveTo(px,py);
      c.lineTo(px-Math.cos(angle)*tail,py-Math.sin(angle)*tail);
      c.stroke();
    }
    c.restore();
  }
  function check(c,x,y,progress) {
    if (!progress) return;
    c.save();
    c.translate(x,y);
    c.lineWidth = 8;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = gold;
    c.setLineDash([90*progress,100]);
    c.beginPath();
    c.moveTo(-26,-3); c.lineTo(-8,15); c.lineTo(26,-20);
    c.stroke();
    c.restore();
  }

  function confirmation(c,t) {
    const typing = ease(t,.65,.85);
    const confirmed = ease(t,3.4,.5);
    const typedName = names[7].slice(0, Math.floor(ease(t,1.68,1.36) * names[7].length));
    const count = [names[5], names[6], names[2], names[9], typedName, ''];
    text(c,'Lista do mix',72,99,82);
    rect(c,72,183,615,3,rule);
    for (const [n,name] of count.entries()) {
      const y = 246+n*119;
      if (n===4) {
        rect(c,72,y-58,615*typing,116,'#2d291f');
        rect(c,72,y-58,7,116,gold);
      }
      text(c,(n+1)+'.',147,y,58,n===4?gold:muted,'right');
      text(c,name,192,y,68,n===4?gold:ink);
      if (n===4 && t>1.35 && t<3.45 && Math.sin(t*14)>-.4) {
        rect(c,200+c.measureText(name).width,y-30,4,64,gold);
      }
      if(n<5) check(c,624,y,n===4?confirmed:1);
      rect(c,72,y+59,615,2,rule);
    }
    const join = ease(t,.04,.72);
    c.save();
    c.globalAlpha = join;
    burst(c,936,366,t-3.45,34,330);
    avatar(c,7,936,366+66*(1-join),326);
    text(c,names[7],936,587,79,ink,center);
    text(c,confirmed>.4?'Confirmado':'Vaga 5',936,680,54,gold,center);
    c.restore();
    c.save();
    c.globalAlpha=1-ease(t,1.45,.26);
    c.translate(mix(841,235,typing),mix(815,727,typing));
    c.scale(1-.18*Math.sin(Math.PI*ease(t,1.33,.22)),1);
    c.fillStyle=ink;
    c.fill(new Path2D('M0 0L15 78L33 52L65 48Z'));
    c.restore();
  }

  function rank(c,row,x,y,scale=1) {
    const color=colors[row];
    c.save();
    c.translate(x,y); c.scale(scale,scale);
    c.save();
    c.transform(1,0,-.17,1,0,0);
    rect(c,-147,-42,294,84,color+'22');
    rect(c,-147,-42,8,84,color);
    rect(c,-132,-42,8,84,color);
    c.restore();
    text(c,ranks[row],9,0,50,color,center);
    c.restore();
  }

  // Os cinco jogadores de dourado são os mesmos que aparecem na premiação.
  function boxes(c,t) {
    text(c,'Jogador',68,82,56,muted);
    text(c,'CS Rating',610,82,56,muted,center);
    text(c,'Caixa',966,82,56,muted,center);
    for (let i=0; i<5; i++) {
      const id=i+5, y=223+i*151;
      const move=ease(t,.25+i*.92,.64);
      const assigned=ease(t,.69+i*.92,.49);
      rect(c,64,y-76,1072,2,rule);
      avatar(c,id,148,y,132);
      text(c,names[id],248,y,62);
      c.save();
      c.globalAlpha=move;
      text(c,ratings[i],610-52*(1-move),y,59,colors[i],center);
      c.globalAlpha=assigned;
      rank(c,i,966+55*(1-assigned),y);
      c.restore();
    }
  }

  // Esta é uma distribuição pré-definida, sem sorteio ou inscrição reais.
  function drawTeams(c,t) {
    const labels=ease(t,.32,.52);
    text(c,'Time 1',232,75,74,gold,center);
    text(c,'Time 2',968,75,74,ink,center);
    text(c,t<6.5?'Sorteio':'Caixa',600,75,52,muted,center);
    rect(c,42,142,1116,2,rule);
    for(let r=0;r<5;r++) {
      const y=229+r*151;
      c.save();
      c.globalAlpha=labels;
      for(const x of [43,788]) {
        rect(c,x,y-66,369,130,'#191b1e');
        rect(c,x,y-66,6,130,colors[r]);
      }
      const start=.85+r*1.18;
      c.globalAlpha=ease(t,start+.78,.36);
      rank(c,r,600,y,1.02);
      c.restore();

      // Sorteia uma dupla por caixa. A faixa só entra quando a linha está livre.
      for (let side=0; side<2; side++) {
        const progress=ease(t,start+(r%2===side?0:.18),.68);
        const x=mix(side?685:515,side?886:141,progress);
        const cy=y-21*(1-progress);
        const shuffle=Math.floor((t-start)*8);
        const swap=shuffle<0 && shuffle>=-5 && shuffle%2!==0;
        const team=swap?1-side:side;
        const id=team===0?r+5:r;
        burst(c,x,cy,t-start-(r%2===side?0:.18)-.62,14,120);
        avatar(c,id,x,cy,100+24*progress);
        c.save();
        c.globalAlpha=1-ease(progress,0,.2)+ease(progress,.68,.32);
        const inTeam=progress>.5;
        text(c,names[id],inTeam?x+142:x,inTeam?cy:cy+64,inTeam?54:44,ink,center);
        c.restore();
      }
    }
  }

  function videoFrame(c,video,fallback) {
    const source=video?.readyState>=2?video:fallback;
    if (source.videoWidth || source.naturalWidth) c.drawImage(source,0,0,1200,960);
  }
  function awards(c,t,video) {
    videoFrame(c,video,art.cup);
    const fade=c.createLinearGradient(0,659,0,810);
    fade.addColorStop(0,'#0c0d0e00');
    fade.addColorStop(1,'#0c0d0e');
    rect(c,0,659,1200,301,fade);
    for (let i=0; i<5; i++) {
      const x=120+i*240;
      const show=ease(t,.08+.125*i,.32);
      c.save();
      c.globalAlpha=show;
      c.translate(0,(1-show)*22);
      text(c,names[i+5],x,795,58,ink,center);
      text(c,ranks[i],x,878,45,colors[i],center);
      c.restore();
    }
  }

  window.mixStory={
    burst,
    durations:[6,6,7,8,10,8,7,6],
    videos:{1:'assets/chegada.mp4',6:'assets/mix.mp4',7:'assets/taca.mp4'},
    draw(canvas,index,t,video){
      const c=canvas.getContext('2d');
      c.save();
      rect(c,0,0,1200,960,'#0c0d0e');
      if(!this.videos[index]) ambience(c,t);
      if(index===0) confirmation(c,t);
      else if(index===1) videoFrame(c,video,art.arrival);
      else if(index===2) boxes(c,t);
      else if(index===3) drawTeams(c,t);
      else if(index===7) awards(c,t,video);
      else window.drawTournament(c,index,t,video,art);
      c.restore();
    }
  };
})();
