import {
  T, scene, camera, renderer, PI, sin, cos, V, up, ramp, envelope, material,
  luminous, group, mesh, box, ball, cylinder, arch, positionBetween, bar,
  cable, dark, ink, silver, gold, steel, glow, canvasTexture, pool, lightSpot,
  skinTones, buildHead, registerFilm
} from './studio.mjs';

const film = new URLSearchParams(location.search).get('film');
const brass = material(0xf3b537,.38,.27);
const shine = material(0xffdf84,.26,.27);
const topLight = new T.DirectionalLight(0xfff2db,1.45);
topLight.position.set(1,1,4);
scene.add(topLight);

function frame(width,height,x,y,z) {
  Object.assign(camera,{left:-width/2,right:width/2,top:height/2,bottom:-height/2});
  camera.position.set(x,y,z);
  camera.lookAt(x,y,0);
  camera.updateProjectionMatrix();
}

// Duas articulações para manter os pés no piso e as mãos no suporte da taça.
function limb(root,side,skin,color,leg=false) {
  const upper=bar(root,color,V(),up,leg?.103:.083,leg?.082:.067);
  const lower=bar(root,leg?ink:skin,V(),up,leg?.08:.054,leg?.066:.038);
  const joint=ball(root,leg?ink:skin,0,0,0,leg?.082:.056);
  const cuff=bar(root,leg?dark:ink,V(),up,leg?.069:.043);
  const end=group(root);
  if(leg) {
    box(end,dark,0,-.033,.044,.152,.052,.282,.026);
    box(end,silver,0,.012,.04,.147,.106,.274,.046);
    box(end,ink,0,.062,.034,.107,.029,.124,.013);
    for(let i=0;i<3;i++)box(end,silver,0,.08,.024+.028*i,.093,.008,.009);
  }else{
    ball(root,color,side*.203,.408,0,.084);
    ball(end,skin,0,0,0,.063,.067,.06);
    for(let n=-1.5;n<=1.5;n++)ball(end,skin,n*.025,.011,.042,.016,.046,.025);
    ball(end,skin,-side*.052,.001,.022,.026,.048,.026);
  }
  return (base,target)=>{
    const direction=target.clone().sub(base);
    const distance=direction.length();
    direction.normalize();
    const bend=leg?V(side*.13,0,1):film==='taca'?V(side*.22,-1,-.6):V(side*.84,-.85,.08);
    bend.addScaledVector(direction,-direction.dot(bend)).normalize();
    const radius=leg?.396:.323;
    const mid=base.clone().lerp(target,.5)
      .addScaledVector(bend, Math.sqrt(Math.max(0,radius**2-distance**2/4)));
    joint.position.copy(mid);
    end.position.copy(target);
    positionBetween(upper,base,mid);
    positionBetween(lower,mid,target);
    positionBetween(cuff,mid.clone().lerp(target,.72),mid.clone().lerp(target,.83));
  };
}

function player(i,jersey=true) {
  const root=group(scene);
  const torso=group(root);
  const shirt=jersey?0xc7892c:0xafb8bf, trim=jersey?gold:silver;
  const skin=skinTones[i];
  cylinder(torso,shirt,0,.215,0,.175,.45,.224).scale.z=.72;
  ball(torso,shirt,0,.409,0,.231,.104,.143);
  ball(torso,ink,0,0,0,.193,.124,.125);
  cylinder(torso,skin,0,.529,.012,.081,.163);
  cylinder(torso,ink,0,.494,.016,.119,.035);
  for(let n=0;n<3;n++)box(torso,ink,.056+n*.028,.343,.15,.017,.064,.01).rotation.z=-.28;
  for(const s of [-1,1])box(torso,trim,s*.164,.454,.062,.032,.032,.116,.009).rotation.z=-s*.5;
  const face=group(torso);
  face.rotation.y=PI;
  const rig=buildHead(face,i,trim,true);
  const arms=[-1,1].map(k=>limb(torso,k,skin,shirt));
  const legs=[-1,1].map(k=>limb(root,k,skin,ink,true));
  const shadow=pool(root,0,.003,0,.89,.63,.9);
  function pose(t,{height=.842,turn=0,cheer=0,nod=0,feet,hands,call=0}={}) {
    const a=PI*t/6;
    torso.position.y=height;
    rig.animate(a,call,cheer*.64,turn,0);
    rig.head.rotation.x+=nod;
    rig.head.rotation.z*=.52;
    shadow.material.opacity=.95-(height-.84)*2;
    for(const [j,k] of [-1,1].entries()) {
      const foot=feet?.(k) || V(.139*k,.063,.04);
      legs[j](V(.105*k,height-.012,0),foot);
      const hand=hands?.(k) || V(.313*k,height-.169,.11);
      arms[j](V(.203*k,.408,0),hand.sub(torso.position));
    }
  }
  return {root,pose};
}

// Cédulas estilizadas, sem reproduzir notas reais.
const [ctx,noteTexture]=canvasTexture(256,112);
ctx.fillStyle='#76b884';ctx.fillRect(0,0,256,112);
ctx.strokeStyle='#214b35';ctx.lineWidth=5;ctx.strokeRect(6,6,244,100);
ctx.fillStyle='#376743';ctx.beginPath();ctx.ellipse(128,56,46,43,0,0,PI*2);ctx.fill();
ctx.fillStyle='#d7f5b5';ctx.font='bold 74px Arial';ctx.textAlign='center';ctx.fillText('$',128,82);
for(const x of [36,220]){ctx.beginPath();ctx.arc(x,56,16,0,PI*2);ctx.fill()}
const paper=new T.MeshBasicMaterial({map:noteTexture,side:T.DoubleSide});

function trophy(){
  const base=group(scene);
  box(base,brass,0,0,0,3.61,.058,.1,.024);
  box(base,shine,0,.027,0,3.6,.014,.102,.007);
  box(base,ink,0,.056,0,.426,.112,.267,.022);
  box(base,shine,0,.056,.135,.302,.066,.012,.006);
  cylinder(base,brass,0,.14,0,.167,.073,.082);
  cylinder(base,shine,0,.204,0,.073,.095,.049);
  ball(base,brass,0,.241,0,.094,.057,.094);
  const profile=[[0,.245],[.10,.26],[.18,.307],[.25,.382],[.30,.49],[.316,.578],[.304,.59],[.275,.493],[.14,.34],[0,.32]];
  mesh(base,new T.LatheGeometry(profile.map(pair=>new T.Vector2(...pair)),60),brass,0,0,0);
  arch(base,shine,0,.58,0,.314,.018).rotation.x=PI/2;
  arch(base,shine,0,.315,0,.183,.011).rotation.x=PI/2;
  for(const s of [-1,1]){
    cable(base,shine,[V(.30*s,.54,0),V(.419*s,.555,0),V(.412*s,.441,0),V(.224*s,.325,0),V(.164*s,.285,0)],.028);
  }
  const star=new T.Shape();
  for(let i=0;i<10;i++){
    const a=PI*i/5, r=i%2?.042:.094;
    star[i===0?'moveTo':'lineTo'](r*sin(a),r*cos(a));
  }
  star.closePath();
  mesh(base,new T.ShapeGeometry(star),luminous(0xffeda4),0,.461,.303).rotation.x=.37;
  for(let n=-3;n<=3;n++){
    const note=mesh(base,new T.PlaneGeometry(.264,.126),paper,n*.083,.643+.026*cos(n*4),.039+.074*cos(n*3));
    note.rotation.set(-.29+.12*cos(n),.26*sin(n*3),1.57-n*.29);
  }
  ball(base,0x46905a,0,.576,0,.287,.035,.284);
  const sparkle=lightSpot(base,-.27,.58,.182,.62,.62,0xffe39b,.68);
  return (y,t)=>{
    base.position.set(0,y,.243);
    sparkle.material.opacity=.45+.36*sin(6*t);
  };
}

function awards() {
  frame(3.9,3.12,0,1.305,8);
  const team=Array.from({length:5},(_,i)=>player(i+5));
  const lift=trophy();
  const flakes=Array.from({length:130},(_,i)=>{
    const m=box(scene,[shine,glow,silver,brass][i%4],0,0,0,.023,.059,.005);
    m.castShadow=false;
    return m;
  });
  return t=>{
    const up=ramp(t,1,1.78), rush=envelope(t,.52,.91,1.01,1.31);
    const bounce=up*(.5+.5*sin(5.75*(t-1.41)));
    const level=0.838+.936*up-.066*rush+.126*bounce;
    team.forEach(({root,pose},i)=>{
      root.position.x=(i-2)*.78;
      const hop=.052*bounce**3;
      pose(t,{
        height:.835-.121*rush+hop+.059*bounce+.009*cos(t*4+i),
        cheer:up,
        turn:(2-i)*.21*(1-.88*up),nod:.17*(1-up)+.038*sin(8*t+i),
        hands:s=>V(.235*s,level,.243),
        feet:s=>V(s*.145,.065+hop,.04)
      });
    });
    lift(level,t);
    flakes.forEach((m,i)=>{
      const dt=t-1.5-(i%36)*.071;
      const v=(1.41+sin(i)*.53);
      m.position.set(1.96*sin(i*8)+.18*sin(4*dt+i),3.12-dt*v*.72,.68*cos(i*4));
      m.rotation.set(t*6+i,dt*5,dt*3.3+i*9);
      m.visible=dt>0&&m.position.y>.69;
    });
  };
}

function welcome(){
  frame(4.05,3.24,0,1.29,8);
  const [panel,sign]=canvasTexture(1024,200);
  panel.fillStyle='#101114';panel.fillRect(0,0,1024,200);
  panel.fillStyle='#ffdc81';panel.font='italic 900 146px Arial';panel.textAlign='center';
  panel.fillText('GLACON',512,149);
  mesh(scene,new T.PlaneGeometry(2.31,.45),new T.MeshBasicMaterial({map:sign}),0,2.416,-.84);
  box(scene,0x181a20,0,1.24,-.9,3.74,2.65,.11,.024);
  box(scene,0x303236,0,-.065,-.12,3.91,.13,2.18,.055);
  box(scene,0x0c0e11,0,1.035,-.79,2.36,2.08,.084);
  for(const s of [-1,1]){
    box(scene,glow,1.19*s,1.058,-.719,.023,2.07,.013);
    box(scene,brass,s*1.19,2.11,-.72,1.01,.038,.024);
    for(let i=0;i<5;i++)box(scene,0x30343a,s*(1.369+i*.104),1.13,-.792,.046,1.85,.107);
    lightSpot(scene,1.2*s,1.74,-.615,.76,1.27,gold,.27);
  }
  const crowd=[player(7),player(6),player(8),player(5)];
  const mover=crowd[0].root;
  // Entrada pela esquerda, aceno e toque de mãos em comum.
  return t=>{
    const approach=ramp(t,.06,2.46), turn=ramp(t,3.5,5);
    const reach=envelope(t,2.07,2.96,3.14,3.88);
    const bob=sin(4*PI*approach);
    const beat=envelope(t,.2,.83,1.83,2.38);
    mover.position.set(-2.25+1.59*approach,0,.396);
    mover.rotation.y=1.38-.49*approach-.81*turn;
    const positions=[[0,0],[.35,.395],[1.275,.006],[-1.46,-.259]];
    const contact=V(-.155,1.55,.578);
    crowd.forEach(({root,pose},i)=>{
      if(i){
        root.position.set(positions[i][0],0,positions[i][1]);
        root.rotation.y=(i===3?.68:-.67)+.18*turn;
      }
      const wave=envelope(t,.1+i*.19,.72+i*.18,2.2+i*.26,3.53+i*.26);
      const greet=reach*(i<2);
      const h=.84+.015*sin(t*5+i)+(!i?.033*beat*Math.abs(bob):0);
      pose(t,{
        height:h,turn:i===0?.21*(1-turn):i===3?.21:-.26,nod:.075*sin(t*6+i),
        cheer:wave*.44+greet*.64,call:i===1?envelope(t,.46,.76,1.33,1.5):0,
        feet:s=>V(.124*s,.064+(!i?.121*beat*Math.max(0,bob*s):0),.054+(!i?.20*beat*s*cos(4*PI*approach):0)),
        hands:s=>{
          const a=i===0?1:i===1?-1:i===2?1:-1;
          const wrist=V(s*.321,.712+.038*cos(t*5+i),.122+(!i?-.19*beat*s*cos(4*PI*approach):0));
          if(s===a){
            if(i)wrist.lerp(V(s*(.39+.098*sin(t*10)),1.64+.057*cos(t*9),.18),wave);
            const goal=contact.clone().add(V(i?.049:-.049,0,0)).sub(root.position).applyAxisAngle(up,-root.rotation.y);
            if(greet)wrist.lerp(goal,greet);
          }
          return wrist;
        }
      });
    });
    camera.position.x=-.16+.16*approach;
    camera.position.y=2.29-.27*approach;
    camera.lookAt(0,1.29,0);
  };
}

function portraits(){
  renderer.setSize(1200,480);
  frame(3.3,1.32,0,0,8);
  for(let i=0;i<10;i++){
    const bust=group(scene,(i%5-2)*.66,i>=5?-.97:-.31,0);
    const trim=i>=5?gold:silver;
    const rig=buildHead(bust,i,trim,true);
    bust.rotation.y=PI;
    cylinder(bust,skinTones[i],0,.49,0,.081,.12);
    cylinder(bust,ink,0,.465,0,.105,.045);
    cylinder(bust,trim,0,.399,0,.204,.107,.162);
    rig.animate(0,0,0,-.18,0);
  }
  return ()=>{};
}

const sheet=film==='avatares';
if(!sheet)renderer.setSize(1200,960);
const tick=sheet?portraits():film==='chegada'?welcome():awards();
registerFilm(t=>{
  tick(t);
  renderer.render(scene,camera);
},film==='chegada'?6:7,1520000);
