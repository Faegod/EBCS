import { T, scene, camera, renderer, PI, sin, cos, sqrt, V, up, clamp, ease, ramp, envelope, material, luminous, group, mesh, box, ball, cylinder, arch, positionBetween, bar, cable, dark, ink, silver, gold, steel, black, glow, white, canvasTexture, pool, lightSpot, skinTones, buildHead, registerFilm } from './studio.mjs';
const duration=12;
pool(scene,0,-.018,0,8,6,.58,0x39332a);
pool(scene,0,-.012,0,7,4,1);
box(scene,ink,0,.703,0,5.38,.085,1.56,.035);
box(scene,0x34353a,0,.756,0,5.36,.035,1.56,.015);
for(const k of [-1,1]){
 box(scene,material(0xd1ab57,.45,.51),0,.72,k*.777,5.3,.024,.015);
 box(scene,dark,k*2.52,.343,0,.095,.68,1.4,.02);
 box(scene,glow,k*2.682,.73,0,.015,.014,1.46);
}

box(scene,dark,0,.814,0,5.36,.105,.074,.016);
box(scene,glow,0,.87,0,5.35,.024,.052,.01);
for(let i=-3;i<=3;i++)lightSpot(scene,i*.77,.9,0,1.2,.39,gold,.33);

// Tela desenhada em perspectiva, com câmera própria para cada estação.
function display(station,i) {
 const [ctx,tex]=canvasTexture(240,144);
 const screen=mesh(station,new T.PlaneGeometry(.617,.365),new T.MeshBasicMaterial({map:tex}),0,1.068,.219);
 screen.rotation.x=-.07;
 return (t,win)=>{
  const a=2*PI*t/duration;
  const cx=120+55*sin(5*a+i)+20*sin(13*a+i*3), cy=78+14*sin(a*4+i);
  ctx.fillStyle='#9fb2b5';ctx.fillRect(0,0,240,144);
  ctx.fillStyle='#94856c';ctx.fillRect(0,cy,240,144);
  for(let k of [-1,1]){
   for(let l=0;l<4;l++){
    const start=cx+k*(15+l*28+6*sin(a*6+i));
    const end=start+k*32;
    ctx.fillStyle=(l+i)%2?'#b29b74':'#d3bd96';
    ctx.beginPath();ctx.moveTo(start,cy-16-l*19);ctx.lineTo(end,cy-28-l*21);
    ctx.lineTo(end,cy+18+l*17);ctx.lineTo(start,cy+8+l*15);ctx.fill();
    ctx.fillStyle='#59493a';ctx.fillRect(start+k*10,cy-8-l*4,k*12,18+l*8);
   }
  }
  ctx.fillStyle='#2a343a';ctx.fillRect(3,3,38,38);ctx.fillRect(69,0,102,14);
  ctx.fillStyle='#fdf7d9';ctx.fillRect(5,130,42,6);ctx.fillRect(193,130,42,6);
  for(let n=0;n<10;n++){
   ctx.fillStyle=n<5?'#ffc254':'#a5cbea';ctx.fillRect(71+n*10,2,8,10);
   ctx.fillRect(6+(n*13)%28,8+(n*7)%30,4,4);
  }
  ctx.fillStyle='#eee';ctx.fillRect(110,71,20,2);ctx.fillRect(119,62,2,20);
  if(win>.5){
    ctx.fillStyle='#111317cf';ctx.fillRect(0,40,240,60);
    ctx.fillStyle=i>4?'#f7c65d':'#eee';ctx.textAlign='center';ctx.font='bold 22px Arial';ctx.fillText(i>4?'VITÓRIA':'FIM DO ROUND',120,78);
  }
  tex.needsUpdate=true;
 };
}
const [keyArt,keyTexture]=canvasTexture(360,128);
keyArt.fillStyle='#141518';keyArt.fillRect(0,0,360,128);
for(let i=0;i<5;i++)for(let j=0;j<14;j++){
 const x=6+j*25,y=5+24*i;
 keyArt.fillStyle=i===1&&j===2||i===2&&j>0&&j<4?'#edba49':'#797669';
 keyArt.fillRect(x,y,21,20);keyArt.fillStyle='#292731';keyArt.fillRect(x+2,y+2,17,15);
 keyArt.fillStyle='#fff';keyArt.fillRect(x+7,y+7,6,4);
}
const keys=new T.MeshStandardMaterial({map:keyTexture});
function gamingDesk(g,trim,i){
 pool(g,0,.774,.42,1.28,.96,.8);
 box(g,0x181a1b,0,.778,.524,.933,.008,.46,.012);
 const kb=group(g,-.134,.79,.57);kb.rotation.y=.13;
 box(kb,dark,0,0,0,.389,.02,.15,.008);
 mesh(kb,new T.PlaneGeometry(.379,.14),keys,0,.011,0).rotation.x=-PI/2;
 box(g,black,0,.796,.174,.255,.033,.199,.015);
 box(g,steel,0,.92,.153,.045,.29,.041,.007);
 const frame=group(g,0,1.065,.197);frame.rotation.x=-.07;
 box(frame,dark,0,0,0,.641,.403,.04,.016);
 box(frame,0x303136,0,0,-.026,.395,.25,.023,.011);
 for(const k of [-1,1])box(frame,trim,k*.147,0,-.04,.023,.167,.01).rotation.z=k*.5;
 box(frame,glow,.268,-.192,.022,.042,.005,.004);
 cable(g,dark,[V(.16,1,.17),V(.16,.834,.115),V(.23,.78,.09)],.007);
 // Marcações e equipamento no tampo da bancada.
 for(let m=0;m<3;m++){
  box(g,trim,.386+m*.018,.783,.34,.009,.002,.03).rotation.y=-.28;
 }
 for(let n=0;n<2;n++){
  box(g,0x313135,.479,.774,.47-n*.28,.002,.006,.28);
 }
 const chair=group(g,0,0,1.145);
 pool(chair,0,.001,0,1.15,1.05,.94);
 cylinder(chair,steel,0,.238,0,.049,.39);
 cylinder(chair,dark,0,.184,0,.066,.25);
 for(let j=0;j<5;j++){
  const leg=group(chair);leg.rotation.y=j*2*PI/5;
  box(leg,ink,0,.1,.148,.045,.046,.34,.017).rotation.x=.11;
  ball(leg,dark,0,.048,.30,.038,.047,.052);
 }
 box(chair,dark,0,.433,-.048,.491,.11,.465,.054);
 const back=group(chair,0,.824,.165);
 back.rotation.x=.159;
 box(back,ink,0,0,0,.452,.746,.112,.05);
 box(back,dark,0,.024,.019,.401,.742,.107,.052);
 for(const s of [-1,1]){
  box(back,trim,s*.197,.02,.054,.023,.621,.018,.008);
  box(back,0x393b3b,s*.189,-.114,-.044,.085,.419,.137,.041);
  box(back,trim,s*.076,.23,.077,.076,.037,.009,.004);
 }
 box(back,trim,0,.37,.031,.267,.014,.075,.006);
}
function arm(station,side,skin,shirt,trim){
 const sleeve=bar(station,shirt,V(),up,.098,.074);
 const piping=bar(station,trim,V(),up,.077,.075);
 const lower=bar(station,skin,V(),up,.058,.039);
 const elbow=ball(station,skin,0,0,0,.061);
 const join=ball(station,shirt,0,0,0,.094);
 const wristband=bar(station,dark,V(),up,.044);
 const hand=group(station);
 ball(hand,skin,0,.005,-.032,.048,.033,.066);
 ball(hand,skin,-side*.043,.003,-.028,.021,.023,.044).rotation.y=.3*side;
 const digits=[];
 for(let j=0;j<4;j++){
  const finger=ball(hand,skin,(j-1.5)*.019,.003,-.086,.011,.015,.033-Math.abs(j-1.3)*.004);
  digits.push(finger);
 }
 const mouse=side===1?ball(station,dark,.178,.806,.56,.049,.027,.072):null;
 const lerp=(a,b,s)=>a.clone().lerp(b,s);
 return (palm,base,wrist,amount,lift,beat,call)=>{
  if(mouse)mouse.position.set(palm.x,.806,palm.z-.038);
  // Cinemática inversa de dois segmentos, com cotovelo para fora e abaixo do ombro.
  const dir=wrist.clone().sub(base);
  const length=dir.length();
  dir.normalize();
  const reach=Math.min(.574,length);
  const upperLen=.30,lowerLen=.28;
  const along=(upperLen**2-lowerLen**2+reach**2)/(2*reach);
  const flare=V(side*(.32+.58*lift+.85*call),-1,.55+.4*lift);
  flare.addScaledVector(dir,-flare.dot(dir)).normalize();
  const bend=base.clone().addScaledVector(dir,along).addScaledVector(flare,sqrt(Math.max(0,upperLen**2-along**2)));
  const cuff=lerp(base,bend,.89);
  join.position.copy(base); elbow.position.copy(bend);
  positionBetween(sleeve,base,cuff);
  positionBetween(piping,lerp(base,bend,.81),cuff);
  positionBetween(lower,bend,wrist);
  positionBetween(wristband,lerp(bend,wrist,.78),lerp(bend,wrist,.9));
  hand.position.copy(wrist);
  hand.rotation.set(1.47*amount,side*(.11+.1*amount),side*amount*.42);
  digits.forEach((f,k)=>{
   f.position.y=.004*(1+sin(beat+2*k))-.028*amount;
   f.position.z=-.086+.048*amount;
   f.rotation.x=-.18-.97*amount+.11*sin(beat+k);
  });
 };
}
function person(i){
 const near=i>=5, index=i%5,sign=near?1:-1;
 const station=group(scene,(index-2)*1.065);
 if(!near)station.rotation.y=PI;
 const trim=near?gold:silver, shirt=near?0xc7892c:0xb8b6ae,skin=skinTones[i];
 gamingDesk(station,trim,i);
 const monitor=display(station,i);
 const handShade=pool(station,0,.783,.56,.30,.19,.96);
 const keyboardShade=pool(station,-.17,.804,.57,.31,.18,.85);
 const body=group(station,0,.534,1.067);
 const left=arm(station,-1,skin,shirt,trim),right=arm(station,1,skin,shirt,trim);
 // O tronco gira pelo quadril. Os pés e as cadeiras ficam apoiados no chão.
 cylinder(body,shirt,0,.208,0,.168,.43,.216).scale.z=.717;
 ball(body,shirt,0,.406,0,.238,.105,.143);
 cylinder(body,skin,0,.535,-.021,.081,.172);
 cylinder(body,ink,0,.499,-.017,.112,.029);
 ball(body,shirt,0,.436,.077,.199,.098,.099);
 for(let n=0;n<3;n++){
  box(body,ink,-.088+n*.034,.312,-.147,.017,.043,.006).rotation.z=-.3;
 }
 for(let s of [-1,1]){
  const hip=V(s*.119,.528,1.078),knee=V(s*.176,.486,.681),ankle=V(s*.188,.106,.713);
  bar(station,ink,hip,knee,.117,.091);
  ball(station,ink,...knee.toArray(),.092);
  bar(station,ink,knee,ankle,.091,.058);
  box(station,trim,s*.19,.097,.655,.149,.137,.266,.064);
  box(station,ink,s*.19,.045,.645,.162,.046,.302,.021);
  box(body,trim,s*.155,.433,-.056,.023,.08,.183,.011).rotation.z=s*-.19;
  box(body,ink,s*.155,.476,-.022,.023,.044,.164,.011).rotation.z=s*-.19;
 }
 const {head,animate}=buildHead(body,i,trim);
 const focus=new T.PointLight(0xffdfa1,.23,.94);
 focus.position.set(0,.996,.33);station.add(focus);
 return (t,a)=>{
  const phase=i*1.951;
  const time=t-.12*[2,3,0,1,3,0,2,1,3,2][i];
  const win=envelope(t,6.8,7,9.5,9.75);
  const cheer=near?envelope(time,6.86,7.33,8.75,9.64):0;
  const loss=near?0:envelope(time,7.1,7.9,8.83,9.78);
  const callAt=[1.22,5.0,3.3,2.0,4.55,3.15,1.2,5.45,4.24,2.45][i];
  const call=envelope(t,callAt,callAt+.28,callAt+.86,callAt+1.19);
  const talk=(i%2===0?call:0);
  const leaning=.12+.055*sin(a*6+phase)+.12*envelope(t,4.4,6.55,6.88,7.38);
  const turn=(index<2?-1:1)*sign*(.7*call+.61*cheer);
  const bob=.013*sin(a*5+phase)+.011*call*sin(19*a);
  const rise=cheer*(.07+.056*sin(a*13+phase));
  body.position.y=.534+bob+rise-.036*loss;
  body.position.z=1.063-.074*cheer;
  body.rotation.set(-leaning+.225*cheer-.16*loss,.07*sin(a*4+phase)+.28*turn,.054*cos(6*a+i)+.092*cheer*sin(a*7+phase),'YXZ');
  body.updateMatrix();
  animate(a,call,cheer,turn,loss);
  monitor(t,win);
  focus.intensity=.24-.115*win+.034*sin(a*11+phase);
  for(let s of [-1,1]){
   const shoulder=V(.201*s,.399,0).applyMatrix4(body.matrix);
   const speed=sin(a*9+phase)+.32*sin(a*23+i);
   const pad=s>0?V(.19+.063*speed,.852,.603+.034*cos(a*11+phase)):V(-.201+.012*speed,.831+.006*sin(a*34+i),.607+.008*cos(a*9+i));
   const touch=s<0?talk+loss*(i%2===0?1:0):0;
   const fist=(s>0||i===6||i===9)?cheer:0;
   if(s>0) {
    handShade.position.set(pad.x,.784,pad.z-.025);
    handShade.material.opacity=1-fist;
   }else keyboardShade.material.opacity=(1-Math.max(touch,fist))*.87;
   // Ao ajustar o fone com a esquerda, a mão direita continua no mouse.
   const pump=sin(13*a+phase);
   const aim=V(s*(.284+.075*sin(6*a+phase)),1.344+.16*pump+rise,.904+.078*cos(13*a+phase));
   head.updateMatrix();
   const ear=V(-.252,-.068,0).applyMatrix4(head.matrix).applyMatrix4(body.matrix);
   const wrist=pad.clone().lerp(ear,touch).lerp(aim,fist);
   wrist.z+=.13*sin(PI*(fist+touch));
   (s===1?right:left)(pad,shoulder,wrist,fist+touch,fist,a*52+phase,touch);
  }
 };
}
const team=Array.from({length:10},(_,i)=>person(i));
function draw(t){
 const a=t*2*PI/duration;
 const close=envelope(t,.5,3.55,4.55,6.89);
 const angle=.758+.065*sin(a)-.278*close;
 const tilt=.717+.046*sin(2*a)-.354*close;
 const target=V(-.09*close,.76+.255*close,-.59*close);
 camera.position.copy(target).add(V(-sin(angle)*cos(tilt),sin(tilt),cos(angle)*cos(tilt)).multiplyScalar(11));
 camera.lookAt(target);camera.zoom=1.105+1.15*close+.052*sin(a)**2;
 camera.updateProjectionMatrix();
 team.forEach(update=>update(t,a));
 renderer.render(scene,camera);
}
registerFilm(draw,duration);
