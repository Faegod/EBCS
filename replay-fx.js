// As partículas usam o instante da demo como referência. Pausar, buscar e
// mudar a velocidade não dependem de manter um segundo ciclo de animação.
const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
export const blindIcon='M3 3L21 21 M9 5.4Q17 3 22 12Q21 14.5 18.8 16.5 M6 6.8Q3.5 9 2 12Q7 21 16 18 M9.9 9.9A3 3 0 0 0 14.1 14.1';
let eye;

export function drawBlindBadge(ctx,x,y,r,remaining){
  eye??=new Path2D(blindIcon);
  ctx.save();
  ctx.translate(x,y);
  ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI);
  ctx.fillStyle='#09131e';ctx.fill();
  ctx.lineWidth=1.8;ctx.strokeStyle='#536275';ctx.stroke();
  ctx.strokeStyle='white';
  ctx.beginPath();ctx.arc(0,0,r,-Math.PI/2,Math.PI*(2*remaining-.5));ctx.stroke();
  ctx.scale(r/15,r/15);ctx.translate(-12,-12);
  ctx.lineWidth=2.6;ctx.stroke(eye);
  ctx.restore();
}
const clamp = n => Math.max(0, Math.min(1, n));
function fade(n){
  const u = clamp(n);
  return u*u*(3-2*u);
}
function noise(seed){
  const v = Math.sin(seed*34.438+71.6)*49221.62;
  return v-Math.floor(v);
}

function glow(ctx,x,y,r,color,alpha){
  if(alpha<=0 || r<=0)return;
  const grad=ctx.createRadialGradient(x,y,0,x,y,r);
  grad.addColorStop(0,color);
  grad.addColorStop(1,'transparent');
  ctx.globalAlpha=clamp(alpha);
  ctx.fillStyle=grad;
  ctx.fillRect(x-r,y-r,2*r,2*r);
}

function puff(ctx,x,y,r,shade,alpha){
  const g=ctx.createRadialGradient(x-r*.22,y-r*.32,r*.04,x,y,r);
  g.addColorStop(0,`rgb(${shade+14},${shade+15},${shade+14})`);
  g.addColorStop(.52,`rgba(${shade},${shade+1},${shade+3},.87)`);
  g.addColorStop(.8,`rgba(${shade-25},${shade-23},${shade-21},.4)`);
  g.addColorStop(1,'rgba(70,73,80,0)');
  ctx.globalAlpha=clamp(alpha);
  ctx.fillStyle=g;
  ctx.fillRect(x-r,y-r,2*r,2*r);
}

function flame(ctx,x,y,r,sway,heat){
  ctx.globalAlpha=heat;
  const g=ctx.createLinearGradient(x,y+r*.3,x,y-r);
  g.addColorStop(0,'#fff6a6');
  g.addColorStop(.24,'#ffce49');
  g.addColorStop(.58,'#ff6f08ed');
  g.addColorStop(1,'#e5340100');
  ctx.beginPath();
  ctx.moveTo(x-r*.29,y);
  ctx.bezierCurveTo(x-r*.54,y-.4*r,x+r*sway,y-r*.46,x+r*sway*.48,y-r);
  ctx.bezierCurveTo(x+r*.18,y-r*.71,x+r*.58,y-.13*r,x+r*.19,y+.08*r);
  ctx.quadraticCurveTo(x,y+.25*r,x-.29*r,y);
  ctx.fillStyle=g;
  ctx.fill();
}

export function drawGrenadeEffect(ctx,project,g,time,x,y){
  const [,wx,wy,wz]=g.path.at(-1);
  const age=time-g.land;
  // Em alguns recortes a fumaça ainda está ativa ao final da gravação.
  const left=(g.expire ?? Infinity)-time;
  // A maior das duas projeções conserva a escala ao inclinar a câmera.
  const [ex,ey]=project(wx+1,wy,wz), [fx,fy]=project(wx,wy+1,wz);
  const scale=Math.max(Math.hypot(ex-x,ey-y),Math.hypot(fx-x,fy-y));
  const r=Math.max(12,scale*16.6);
  const seed=g.land*64, quiet=reducedMotion?.matches;
  const t=quiet ? .45 : age;
  ctx.save();
  if(g.kind==='smoke'){
    const a=fade(left/1.52), spread=.08+.92*(1-Math.exp(-age*5)), radius=r*spread;
    glow(ctx,x,y+radius*.14,radius*1.45,'#11161e',.93*a);
    for(let i=0;i<51;i++){
      const q=i+seed, angle=i*2.39996+Math.sin(t*.63+q)*.19;
      const orbit=(.18+.76*(1-i/51)**.56)*spread;
      const z=(.5+.5*Math.cos(q+t*1.35))*2+4*(i/51);
      const [px,py]=project(wx+Math.cos(angle)*orbit*14,wy+Math.sin(angle)*orbit*14,wz+spread*z);
      const size=radius*(.29+.2*noise(q)+.07*Math.cos(t*1.3+q*4)+.09*(i/51));
      const shade=Math.round(109+noise(q*.5)*36+30*(i/51)-16*Math.sin(angle)+7*Math.sin(t+q));
      puff(ctx,px,py,size,shade,a*(.82+.15*noise(q)));
    }
  }else if(g.kind==='fire'){
    const amount=fade(left/.54);
    for(let i=0;i<31;i++){
      const q=seed+i, angle=i*2.39996;
      const d=15.8*Math.sqrt(i/31)*fade((age+.06)/(.23+noise(q)*.56));
      const [px,py]=project(wx+d*Math.cos(angle),wy+d*Math.sin(angle),wz+.45);
      const swing=Math.sin(t*9+q)+Math.cos(t*16+q*7);
      const length=r*(.3+noise(q)*.32+.075*swing)*(.5+.5*amount);
      glow(ctx,px,py,r*.41,'#ff4900',.94*amount);
      flame(ctx,px,py,length,swing*.32,amount*.92);
      glow(ctx,px,py,r*.17,'#fff58a',amount);
      const life=(t*1.2+noise(q))%1;
      glow(ctx,px+Math.sin(t+q)*r*.17,py-r*life*.98,r*.054,'#ffb548',amount*(1-life));
    }
  }else if(g.kind==='he'){
    const p=clamp(age/.68),power=1-p;
    for(let i=0;i<16;i++){
      const q=i+seed, d=r*(.2+noise(q))*Math.sqrt(p)*1.4;
      const dx=Math.cos(q*2.4)*d, dy=Math.sin(q*2.4)*d;
      puff(ctx,x+dx,y+dy-r*p*.2,r*(.25+p*.44),85+Math.floor(noise(q)*45),power*.93);
      ctx.strokeStyle='#392e25';
      ctx.lineWidth=1.8;
      ctx.beginPath();
      ctx.moveTo(x+dx*1.7,y+dy*1.7);
      ctx.lineTo(x+dx*1.94,y+dy*1.94);
      ctx.stroke();
    }
    glow(ctx,x,y,r*(.5+p*2),'#ff6409',power**3);
    glow(ctx,x,y,r*.85,'#fff5ce',quiet ? .25*power : power**5);
  }else if(g.kind==='flash'){
    const p=clamp(age/.68),power=(1-p)**2;
    glow(ctx,x,y,r*(quiet ? 1 : 2.45),'#fffdeb',quiet ? .28*power : power);
    glow(ctx,x,y,r*.74,'white',power);
    ctx.strokeStyle='#fffde4';
    ctx.lineWidth=2;
    ctx.globalAlpha=power;
    ctx.beginPath();
    ctx.arc(x,y,r*(.25+p*.94),0,Math.PI*2);
    ctx.stroke();
  }
  ctx.restore();
  return r;
}
