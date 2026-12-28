import * as T from './assets/mirage/three.js';
import {unpack} from './replay-demo.js';

// Mesma origem, unidade e eixos do modelo do Ângulo.
const K=600/5120, rad=Math.PI/180, clamp=T.MathUtils.clamp;
const point=([x,y,z])=>new T.Vector3((x+3230)*K-300,(z+168)*K,(1713-y)*K-300);
const teamColor={CT:'#6bd9ff',TR:'#ffbb58'};
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);

function mapMesh(bytes,focus) {
  const [n,count]=new Uint32Array(bytes,0,2);
  const xyz=new Int16Array(bytes,8,n*3);
  const a=8+2*(n*3+n%2),b=a+n*3+n%4;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(Float32Array.from(xyz,v=>v/64),3));
  geometry.setAttribute('normal',new T.BufferAttribute(new Int8Array(bytes,a,3*n),3,true));
  geometry.setAttribute('color',new T.BufferAttribute(new Uint8Array(bytes,b,3*n),3,true));
  geometry.setIndex(new T.BufferAttribute(new Uint32Array(bytes,2*b-a,count),1));
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  // Retira tetos e obstáculos entre a câmera e o alvo, preservando o piso.
  material.onBeforeCompile=shader=>{
    shader.uniforms.subject=focus;
    shader.vertexShader='varying vec3 worldPt;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nworldPt = position;');
    shader.fragmentShader='varying vec3 worldPt; uniform vec4 subject;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      if(subject.w > 0.) {
        vec3 ray = subject.xyz-cameraPosition;
        vec3 delta = worldPt-cameraPosition;
        float along = dot(delta,ray)/max(1.,dot(ray,ray));
        float d = length(delta-along*ray);
        float hole = subject.w * (1. - smoothstep(.63,.98,along));
        if(worldPt.y>subject.y-3. && along<.98 && d<hole) discard;
      } else if(subject.w < 0. && worldPt.y>16.) discard;
    `);
  };
  const mesh=new T.Mesh(geometry,material);
  mesh.receiveShadow=true;
  mesh.castShadow=true;
  return mesh;
}

// Figuras próprias, em unidades do CS2. Compartilham geometrias e materiais.
function models(scene) {
  const cube=new T.BoxGeometry(),ball=new T.SphereGeometry(.5,10,7);
  const ring=new T.RingGeometry(.86,1,32).rotateX(-Math.PI/2);
  const mats=new Map();
  function material(color,flat=false) {
    const key=color+':'+flat;
    if(!mats.has(key))mats.set(key,flat?new T.MeshBasicMaterial({color,side:T.DoubleSide}):new T.MeshLambertMaterial({color}));
    return mats.get(key);
  }
  function add(root,geo,color,x,y,z,w,h,d,flat=false) {
    const mesh=new T.Mesh(geo,material(color,flat));
    mesh.position.set(x,y,z);mesh.scale.set(w,h,d);root.add(mesh);return mesh;
  }
  function group(parent,x=0,y=0,z=0) {
    const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;
  }
  function weapon(parent) {
    const gun=group(parent);
    add(gun,cube,0x192128,0,0,0,20,3.5,3.4);
    add(gun,cube,0x10151a,4,-4,0,4,6,2.6).rotation.z=.2;
    add(gun,cube,0x343e45,6,2.4,0,4,1.6,2);
    add(gun,cube,0x121a20,15,0,0,12,1.4,1.4);
    const muzzle=add(gun,ball,0xffdc80,23,0,0,8,4,4,true);
    return {gun,muzzle};
  }
  function player() {
    const root=group(scene),body=group(root),torso=group(body,0,32,0);
    const legs=[],coat=[],stripes=[];
    const dark=0x1a222b;
    const band=add(root,ring,0xffffff,0,1.4,0,21,1,21,true);
    const outer=add(root,ring,0xfff9e4,0,1.6,0,25,1,25,true);
    for(const side of [-1,1]){
      const leg=group(body,0,32,5*side),shin=group(leg,0,-14,0);
      coat.push(add(leg,cube,dark,0,-7,0,9,16,8));
      add(shin,cube,0x283039,0,-7,0,8,15,7);
      add(shin,cube,dark,2,-15,0,12,5,8);
      legs.push({leg,shin,side});
      const arm=group(torso,0,20,11*side);
      coat.push(add(arm,cube,dark,4,-6,0,7,16,7));arm.rotation.z=.48;
      add(arm,cube,dark,14,-6,side*-2,17,6,6).rotation.z=-.16;
      stripes.push(add(arm,cube,dark,4,-4,0,7.2,3.5,7.2,true));
    }
    coat.push(add(torso,cube,dark,0,10,0,14,23,18));
    add(torso,cube,0x242d34,1,13,0,16,18,20);
    add(torso,cube,0x171f28,-9,13,0,6,16,16);
    stripes.push(add(torso,cube,dark,-12.2,16,0,.7,3,12,true));
    add(torso,ball,dark,2,29,0,13,17,13);
    add(torso,cube,0x121920,7.2,30,0,4,4.5,12);
    coat.push(add(torso,ball,dark,1,34,0,16,11,16));
    const {gun,muzzle}=weapon(torso);
    gun.position.set(21,21,1);
    return {root,update(p,t,focus,eye,distance,shot){
      root.visible=!!p?.pos && !!p.hp && !eye;
      if(!root.visible)return;
      const color=teamColor[p.side],duck=p.duck||0;
      root.position.copy(point(p.pos));
      root.rotation.y=p.yaw*rad;
      root.scale.setScalar(K*clamp(distance/145,1,3));
      for(const part of coat)part.material=material(p.side==='CT'?0x3d6482:0xbb7040);
      for(const part of [band,...stripes])part.material=material(color,true);
      outer.visible=focus;
      body.position.y=-duck*14;
      torso.rotation.z=-.07-duck*.2;
      const walk=Math.min(1,p.speed/175),phase=t*12+p.i;
      for(const {leg,shin,side} of legs){
        leg.rotation.z=Math.sin(phase)*walk*side*.57+duck*.9;
        shin.rotation.z=-Math.max(0,Math.cos(phase)*side)*walk*.68-duck*1.75;
      }
      gun.rotation.z=-p.pitch*rad+.07;
      gun.scale.x=/faca|knife|karambit|flash|glock|usp|p250|smoke/i.test(p.weapon)?.48:1;
      muzzle.visible=shot;
    }};
  }
  return {player,weapon,dispose(){
    for(const m of mats.values())m.dispose();
    cube.dispose();ball.dispose();ring.dispose();
  }};
}

function effects(scene) {
  const sphere=new T.IcosahedronGeometry(1,1),line=new T.BoxGeometry();
  const pool=[];
  let used=0;
  function emit(pos,color,radius,opacity) {
    if(!pool[used]){
      const material=new T.MeshBasicMaterial({transparent:true,depthWrite:false});
      pool[used]=new T.Mesh(sphere,material);scene.add(pool[used]);
    }
    const m=pool[used++];
    m.geometry=sphere;m.visible=true;m.position.copy(pos);m.rotation.set(0,0,0);
    m.scale.setScalar(radius);m.material.color.set(color);m.material.opacity=opacity;
    return m;
  }
  return {draw({round,events,t,plant}){
    used=0;
    for(const e of round.events){
      const age=t-e.t;
      if(e.type==='hit' && age>=0 && age<.17 && e.pos && e.target) {
        const a=point(e.pos),b=point(e.target);a.y+=6;b.y+=5;
        const beam=emit(a.clone().lerp(b,.5),0xffe69a,.12,1-age/.17);
        beam.geometry=line;beam.scale.z=a.distanceTo(b);beam.lookAt(b);
      }
      if(e.type!=='grenade'||!e.pos)continue;
      if(age<0 && e.path?.length && t>=e.path[0][0]){
        const j=e.path.findLastIndex(p=>p[0]<=t),a=e.path[j],b=e.path[j+1]||[e.t,...e.pos];
        emit(point(a.slice(1)).lerp(point(b.slice(1)),(t-a[0])/Math.max(.01,b[0]-a[0])),0xffeb91,.7,1);
      }
      if(age<0||age>=e.duration)continue;
      const center=point(e.pos),fade=clamp(e.duration-age,0,1);
      if(e.kind==='smoke'){
        for(let j=0;j<11;j++){
          const r=Math.min(1,age*1.6),a=j*2.4;
          const cloud=emit(center.clone().add(vec(Math.sin(a)*8*r,4+(j%4)*2,Math.cos(a)*8*r)),
            j%2?0xa5abb1:0xbec1c4,r*(8+Math.cos(t*2+j)),.62*fade);
          cloud.rotation.y=t*.15+j;
        }
      } else if(e.kind==='fire'){
        for(let j=0;j<19;j++){
          const a=j*2.4,range=Math.sqrt(j)*3;
          const flame=emit(center.clone().add(vec(Math.cos(a)*range,1.5,Math.sin(a)*range)),
            j%2?0xff7623:0xffc147,2,.84*fade);
          flame.scale.y=3+2*Math.sin(t*12+j);
        }
      } else emit(center,e.kind==='flash'?0xffffff:0xff922e,1+age*20,Math.max(0,1-age*2));
    }
    if(plant?.pos)emit(point(plant.pos),0xff3e27,1.1+.5*Math.sin(8*t),1);
    for(let i=used;i<pool.length;i++)pool[i].visible=false;
  },dispose(){for(const m of pool)m.material.dispose();sphere.dispose();line.dispose();}};
}
// Diretor escolhe o próximo duelo sem olhar eventos do round anterior.
function director(state) {
  const {rows,round,t}=state;
  const kill=round.events.find(e=>e.type==='kill' && e.t>t-1 && e.t<t+7 && rows[e.p]?.pos && rows[e.p].hp);
  if(kill)return rows[kill.p];
  let best=Infinity,actor;
  for(const a of rows)if(a.hp && a.pos) for(const b of rows)if(b.hp && b.pos && a.side!==b.side) {
    const distance=a.pos.reduce((s,x,i)=>s+(x-b.pos[i])**2,0);
    if(distance<best){best=distance;actor=a;}
  }
  return actor || rows.find(p=>p.hp && p.pos);
}

export async function createScene(canvas,signal,progress,onSelect) {
  progress('Abrindo a maquete da Mirage…');
  const bytes=await unpack('map',signal);
  signal.throwIfAborted();
  progress('Preparando a iluminação…');
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.14,1800);
  const focus={value:{x:0,y:0,z:0,w:0}},map=mapMesh(bytes,focus);
  const compact=matchMedia('(max-width:840px)').matches;
  const sun=new T.DirectionalLight(0xffead1,2.35);
  sun.position.set(-155,420,-210);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-350,right:350,top:350,bottom:-350,near:10,far:1100});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.24;sun.shadow.bias=-.00042;
  sun.shadow.mapSize.setScalar(compact?1024:2048);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  scene.add(map,sun,sun.target,new T.HemisphereLight(0xe5f4ff,0xb7b8c4,1.88),camera);
  scene.fog=new T.Fog(0xd6e2e6,150,720);
  const kit=models(scene),fx=effects(scene),figures=[],held=kit.weapon(camera);
  held.gun.position.set(.58,-.51,-1.36);
  held.gun.scale.setScalar(.06);held.gun.rotation.y=1.76;
  const hud=document.createElement('canvas');
  hud.className='rp-hud';hud.setAttribute('aria-hidden','true');
  canvas.after(hud);
  const ctx=hud.getContext('2d');
  const marks=[];
  let mode='diretor',state,selected=-1,disposed=false,frame=0,last=0,chosen,until=0,lastTime=-1;
  let yaw=0,pitch=.51,distance=34,dragged=false,heading=0,subject;
  const free=vec(),center=vec(),contacts=new Map();
  function reset(){
    yaw=0;pitch=mode==='livre'?1.04:.51;
    distance=mode==='livre'?420:34;
    free.set(0,0,0);last=0;chosen=null;
  }
  function label(p,x,y,focus,width,height){
    const text=(focus?p.nick.slice(0,17)+'  ·  '+p.hp:String(p.i+1))+(p.blind?'  ✳':'');
    ctx.font='bold 12px system-ui';
    const w=ctx.measureText(text).width+14;
    x=clamp(x,w/2+2,width-w/2-2);
    y=clamp(y,13,height-13);
    if(marks.some(m=>Math.abs(m.y-y)<23 && Math.abs(m.x-x)<(m.w+w)/2+2))return;
    marks.push({x,y,w,i:p.i});
    ctx.fillStyle='#0c131ce8';ctx.beginPath();ctx.roundRect(x-w/2,y-11,w,21,5);ctx.fill();
    ctx.fillStyle=teamColor[p.side];ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,x,y);
  }
  function draw() {
    if(disposed||!state||canvas.hidden||!canvas.clientWidth||!canvas.clientHeight)return;
    const {t,rows,round,events,index}=state,w=canvas.clientWidth,h=canvas.clientHeight;
    const ratio=Math.min(devicePixelRatio || 1,compact?1.55:1.8,Math.sqrt(1650000/(w*h)));
    if(hud.width!==Math.round(w*ratio)||hud.height!==Math.round(h*ratio)){
      hud.width=Math.round(w*ratio);hud.height=Math.round(h*ratio);
      renderer.setSize(hud.width,hud.height,false);
    }
    camera.aspect=w/h;
    const at=round.start+t;
    const jump=lastTime<0 || at<lastTime || Math.abs(lastTime-at)>1;
    if(jump||!chosen||at>until||!rows[chosen.i]?.hp) {
      chosen=director(state);
      until=at+2.7;
    }
    lastTime=at;
    const target=mode==='livre'?null:rows[selected]||rows[chosen?.i];
    const eye=mode==='olhos' && target?.pos && !!target.hp;
    const now=performance.now(),dt=Math.min(.1,(now-last)/1000);
    const position=target?.pos?point(target.pos):free.clone();
    if(target)position.y+=(eye?64:40)*K-(target.duck||0)*1.7;
    const snap=!last || jump || subject!==target?.i || eye || mode==='livre' || center.distanceTo(position)>44;
    center.lerp(position,snap?1:1-Math.exp(-dt*13));
    last=now;
    const azimuth=(target?.yaw||0)*rad;
    subject=target?.i;
    const delta=azimuth-heading;
    heading=snap?azimuth:heading+Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*9));
    const angle=heading+yaw;
    if(eye){
      camera.position.copy(center);
      const tilt=target.pitch*rad;
      camera.lookAt(center.clone().add(vec(Math.cos(azimuth)*Math.cos(tilt),-Math.sin(tilt),-Math.sin(azimuth)*Math.cos(tilt))));
    }else{
      const r=distance*Math.cos(pitch);
      camera.position.copy(center).add(vec(-r*Math.cos(angle),distance*Math.sin(pitch),r*Math.sin(angle)));
      camera.lookAt(center);
    }
    camera.fov=eye?72:mode==='livre'?58:52;
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    Object.assign(focus.value,{x:center.x,y:center.y,z:center.z,w:eye?0:mode==='livre'?-1:Math.max(12,distance*.57)});
    renderer.setClearColor(eye?0xafd4df:mode==='livre'?0x19232c:0xd6e2e6);
    const shot=p=>events.some(e=>e.type==='shot'&&e.p===p&&t-e.t<.09);
    held.gun.visible=!!eye;held.muzzle.visible=!!eye&&shot(target.i);
    for(let i=0;i<rows.length;i++){
      const figure=figures[i]??=kit.player();
      figure.update(rows[i],t,i===target?.i,eye&&target.i===i,distance,shot(i));
    }
    fx.draw(state);
    renderer.render(scene,camera);
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
    marks.length=0;
    for(const p of target?[target,...rows.filter(r=>r!==target)]:rows) {
      if(!p.pos||!p.hp||eye&&target.i===p.i)continue;
      const q=point(p.pos);
      q.y+=10*clamp(distance/145,1,3);q.project(camera);
      if(q.z>1||q.z< -1||Math.abs(q.x)>1||Math.abs(q.y)>1)continue;
      const x=(1+q.x)*w/2,y=(1-q.y)*h/2;
      label(p,x,y,p.i===target?.i,w,h);
    }
    if(eye){
      ctx.fillStyle='#baef85';ctx.fillRect(w/2-6,h/2,13,1.5);ctx.fillRect(w/2,h/2-6,1.5,13);
      if(target.blind){ctx.fillStyle='rgba(255,255,255,'+Math.min(.84,target.blind)+')';ctx.fillRect(0,0,w,h);}
    }
  }
  function refresh(){
    if(frame||disposed)return;
    frame=requestAnimationFrame(()=>{frame=0;draw();});
  }
  const listeners=new AbortController();
  const on=(name,fn,options={})=>canvas.addEventListener(name,fn,{signal:listeners.signal,...options});
  const zoom=k=>{distance=clamp(distance*k,mode==='livre'?15:12,mode==='livre'?780:115);refresh();};
  on('wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY*.001,-.5,.5)));},{passive:false});
  on('pointerdown',e=>{
    canvas.setPointerCapture(e.pointerId);
    contacts.set(e.pointerId,{x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY});
    dragged=contacts.size>1;
  });
  on('pointermove',e=>{
    const p=contacts.get(e.pointerId);if(!p)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(Math.hypot(p.ox-e.clientX,p.oy-e.clientY)>4)dragged=true;
    const other=[...contacts.values()].find(v=>v!==p);
    if(other){
      zoom(Math.hypot(other.x-p.x,other.y-p.y)/Math.max(2,Math.hypot(other.x-e.clientX,other.y-e.clientY)));
    }else if(mode==='livre' && !e.shiftKey && e.buttons!==2){
      const k=distance/canvas.clientHeight;
      free.x+=k*(dy*Math.cos(yaw)-dx*Math.sin(yaw));
      free.z+=k*(-dy*Math.sin(yaw)-dx*Math.cos(yaw));
    }else{
      yaw+=dx*.009;pitch=clamp(pitch+dy*.006,.08,1.52);
    }
    p.x=e.clientX;p.y=e.clientY;refresh();
  });
  on('contextmenu',e=>e.preventDefault());
  on('pointerup',e=>{
    if(!dragged){
      const m=marks.find(m=>Math.hypot(e.offsetX-m.x,e.offsetY-m.y)<22);
      if(m)onSelect(m.i);
    }
    contacts.delete(e.pointerId);
  });
  on('lostpointercapture',e=>contacts.delete(e.pointerId));
  on('keydown',e=>{
    if(e.key==='+'||e.key==='=')zoom(.8);
    else if(e.key==='-')zoom(1.25);
    else if(e.key.toLowerCase()==='r'){reset();refresh();}
  });
  function destroy(){
    if(disposed)return;
    disposed=true;listeners.abort();cancelAnimationFrame(frame);hud.remove();
    sun.shadow.dispose();kit.dispose();fx.dispose();map.geometry.dispose();map.material.dispose();
    renderer.dispose();renderer.forceContextLoss();
  }
  signal.addEventListener('abort',destroy,{once:true});
  return {render(next,i){
    if(selected!==i)last=0;
    state=next;selected=i;draw();
  },camera(value){mode=value;reset();},reset,destroy};
}
