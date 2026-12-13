import * as T from 'three';
import { RoundedBoxGeometry } from './node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Output, Mp4OutputFormat, BufferTarget, CanvasSource } from './node_modules/mediabunny/dist/bundles/mediabunny.min.mjs';

const scene = new T.Scene();
const bg = 0x0c0d0e;
scene.background = new T.Color(bg);
const camera = new T.OrthographicCamera(-3.55,3.55,3.55,-3.55,.1,50);
const renderer = new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setSize(1080,1080);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFShadowMap;
document.body.append(renderer.domElement);
const {PI,sin,cos,sqrt} = Math;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const up=V(0,1,0);

const clamp=v=>Math.max(0,Math.min(v,1));
const ease=v=>clamp(v)**2*(3-2*clamp(v));
const ramp=(t,a,b)=>ease((t-a)/(b-a));
const envelope=(t,a,b,c,d)=>ramp(t,a,b)*(1-ramp(t,c,d));
const materials=new Map(), shapes=new Map();
function material(color,metalness=.05,roughness=.68){
 if(color.isMaterial)return color;
 const key=[color,metalness,roughness].join(':');
 if(!materials.has(key))materials.set(key,new T.MeshStandardMaterial({color,metalness,roughness}));
 return materials.get(key);
}
const luminous=color=>new T.MeshBasicMaterial({color});
function group(parent,x=0,y=0,z=0){
 const g=new T.Group(); parent.add(g);g.position.set(x,y,z);return g;
}
function mesh(parent,geo,color,x,y,z){
 const m=new T.Mesh(geo,material(color));
 m.castShadow=m.receiveShadow=!m.material.isMeshBasicMaterial;
 m.position.set(x,y,z);parent.add(m);return m;
}
function box(g,c,x,y,z,w,h,d,r=0){
 const key=[w,h,d,r].join(':');
 if(!shapes.has(key))shapes.set(key,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d));
 return mesh(g,shapes.get(key),c,x,y,z);
}
const globe=new T.SphereGeometry(1,22,16);
function ball(g,c,x,y,z,a,b=a,d=a){
 const m=mesh(g,globe,c,x,y,z);m.scale.set(a,b,d);return m;
}
function cylinder(g,c,x,y,z,r,h,top=r){
 return mesh(g,new T.CylinderGeometry(top,r,h,24),c,x,y,z);
}
function arch(g,c,x,y,z,r,wire,arc=2*PI){
 return mesh(g,new T.TorusGeometry(r,wire,8,36,arc),c,x,y,z);
}
function positionBetween(m,a,b){
 const vec=b.clone().sub(a);
 m.position.copy(a).lerp(b,.5);
 m.scale.y=vec.length();
 m.quaternion.setFromUnitVectors(up,vec.normalize());
}
function bar(g,c,a,b,r,top=r){
 const tube=cylinder(g,c,0,0,0,r,1,top);
 positionBetween(tube,a,b);return tube;
}
function cable(g,c,pts,r){
 const path=new T.CatmullRomCurve3(pts);
 return mesh(g,new T.TubeGeometry(path,16,r,6),c,0,0,0);
}
function studio(x,y,z,color,intensity,shadow){
 const l = new T.DirectionalLight(color,intensity);
 l.position.set(x,y,z);
 if(shadow){
  l.castShadow=true;l.shadow.mapSize.set(2048,2048);
  Object.assign(l.shadow.camera,{left:-4,right:4,bottom:-4,top:4,near:.1,far:20});
  l.shadow.bias=-.0003;l.shadow.normalBias=.003;l.shadow.radius=3;
 }
 scene.add(l);
}
studio(-3,6,2,0xffedd0,2.4,true);
studio(2,2,-4,0xffcf72,3.6);
studio(-1,2,-4,0xd5e6ff,1.1);
scene.add(new T.HemisphereLight(0xfff6ee,0x968191,1.03));
const dark=0x121316,ink=0x212328,silver=0xded8ce,gold=0xf3bb45,steel=material(0x787c85,.6,.38),black=material(0x111215,.32,.45);
const glow=luminous(0xffdf97),white=luminous(0xfffaf0);
function canvasTexture(width,height){
 const el=document.createElement('canvas');el.width=width;el.height=height;
 const texture=new T.CanvasTexture(el);texture.colorSpace=T.SRGBColorSpace;
 return [el.getContext('2d'),texture];
}
const [soft,falloff]=canvasTexture(128,128);
const grad=soft.createRadialGradient(64,64,0,64,64,64);
grad.addColorStop(0,'#ffffffff');grad.addColorStop(.5,'#ffffff66');grad.addColorStop(1,'#ffffff00');
soft.fillStyle=grad;soft.fillRect(0,0,128,128);
function pool(g,x,y,z,w,d,opacity,color=0){
 const m=mesh(g,new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({color,map:falloff,transparent:true,depthWrite:false,opacity}),x,y,z);
 m.rotation.x=-PI/2;return m;
}
function lightSpot(g,x,y,z,w,h,color,amount) {
 const sprite=new T.Sprite(new T.SpriteMaterial({map:falloff,transparent:true,color,opacity:amount,blending:T.AdditiveBlending,depthWrite:false}));
 sprite.position.set(x,y,z);sprite.scale.set(w,h,1);g.add(sprite);return sprite;
}
const skinTones=[0xb86e46,0xe4a37c,0xc47d5c,0x814a37,0xffc397,0x8c5236,0xd09060,0xeab28b,0xb36743,0xdc906b];
const hairTones=[0x251a16,0x392a20,0x131416,0x221b17,0x684537,0x171413,0x361f18,0xb3733d,0x251f21,0x36211a];
function buildHead(root,i,trim,smiling=false) {
 const skin=skinTones[i],hair=hairTones[i];
 const head=group(root,0,.684,-.045);
 head.rotation.order='YXZ';
 const eyes=[],brows=[],voice=[];
 ball(head,skin,0,.002,.006,.15,.181,.161);
 box(head,skin,0,-.042,-.036,.237,.228,.232,.089);
 ball(head,skin,0,-.052,-.15,.022,.024,.024);
 const beard=i===1||i===4||i===9;
 if(beard)ball(head,hair,0,-.11,-.037,.123,.066,.12);
 const mouth=ball(head,0x461f1a,0,-.098,-.15,.036,.006,.01);
 if (smiling) {
  mouth.visible=false;
  cable(head,0x562d20,[V(-.042,-.083,-.156),V(0,-.104,-.164),V(.042,-.083,-.156)],.007);
 }
 for(let k of [-1,1]){
  const eye=group(head,k*.058,-.017,-.15);
  ball(eye,0x241918,0,0,0,.013,.02,.01);
  ball(eye,white,-.003,.005,-.008,.0038);
  eyes.push(eye);
  const brow=ball(head,hair,k*.057,.019,-.151,.038,.008,.011);
  brow.rotation.z=k*(smiling ? -.1 : .18);brows.push(brow);
  if(i===1||i===3||i===6||i===9){
   arch(head,black,k*.064,-.013,-.168,.043,.0055);
   bar(head,black,V(k*.106,-.01,-.167),V(k*.14,0,-.04),.004);
   box(head,black,0,-.006,-.168,.043,.006,.007);
  }
 }
 // Coques, cachos e franjas com volumes separados dos fones.
 const bun=i===2||i===6;
 if(bun) {
  ball(head,hair,0,.151,.127,.095,.092,.106);
  arch(head,trim,0,.13,.1,.079,.009).rotation.x=-.79;
  for(let k of [-1,1])ball(head,hair,.124*k,.013,-.092,.025,.084,.04).rotation.x=.35;
 }
 const curls=i===0||i===3||i===5||i===8;
 ball(head,hair,0,.078,.016,.159,.124,.159);
 ball(head,hair,0,.014,.084,.137,.147,.106);
 if(curls){
  for(let j=0;j<26;j++){
   const a=j*2.399, r=.14*sqrt(j/26);
   ball(head,hair,r*sin(a),.168-r*.62+.019*sin(7*a),r*cos(a),.048,.051,.052);
  }
 }else{
  for(let j=-3;j<=3;j++){
   const f=ball(head,hair,j*.031,.12+.014*cos(j),-.094+Math.abs(j)*.006,.042,.065,.072);
   f.rotation.z=i%2?.6:-.44;
  }
 }
 arch(head,black,0,.014,.005,.193,.021,PI);
 arch(head,trim,0,.014,.005,.212,.006,PI);
 for(let k of [-1,1]){
  box(head,ink,k*.17,.006,0,.075,.165,.131,.037);
  cylinder(head,black,k*.203,.003,0,.065,.026).rotation.z=PI/2;
  cylinder(head,trim,k*.219,.003,0,.045,.007).rotation.z=PI/2;
  cylinder(head,0x292a2a,k*.225,.003,0,.034,.007).rotation.z=PI/2;
  for(let n=-1;n<=1;n++)box(head,trim,k*.23,.003,n*.012,.004,.029,.006).rotation.x=.35;
 }
 const side=i<5?1:-1;
 cable(head,black,[V(side*.195,-.036,-.021),V(side*.181,-.087,-.134),V(side*.072,-.092,-.19)],.009);
 ball(head,black,side*.064,-.092,-.191,.034,.018,.019);
 const led=ball(head,glow,side*.04,-.092,-.201,.009);
 // Três arcos no espaço da cena seguem o microfone durante uma chamada.
 const waves=group(head,0,-.084,-.25);
 waves.rotation.y=PI/2;
 for(let j=0;j<3;j++){
  const wave=arch(waves,glow,0,0,0,.065+j*.045,.009,1.44);
  wave.rotation.z=-.72;voice.push(wave);
 }
 const halo=lightSpot(head,0,-.09,-.24,.25,.19,gold,.35);
 return {head,animate(a,call,cheer,turn,lean){
  const blink=1-.91*ramp(Math.sin(3*a+i*12),.979,1);
  eyes.forEach(e=>e.scale.y=blink*(1-.5*cheer));
  brows.forEach(e=>e.position.y=.022+.016*cheer);
  const syllable=(.5+.5*sin(32*a+2*sin(a*7)+i));
  mouth.scale.y=.005+.02*call*syllable+.028*cheer;
  mouth.scale.x=.03+.021*cheer;
  waves.quaternion.copy(camera.quaternion);
  head.updateWorldMatrix(true,false);
  waves.quaternion.premultiply(head.getWorldQuaternion(new T.Quaternion()).invert());
  waves.rotateZ(i<5?.12:PI-.12);
  voice.forEach((w,j)=>w.visible=call>.38&&j<=syllable*2+.79);
  led.visible=call>.4;halo.visible=led.visible;
  head.rotation.set(.046-.18*lean+.23*cheer+.087*call*sin(a*20+i)+.045*sin(11*a+i),
   .12*sin(a*6+i)+turn, .035*cos(a*5+i)+.1*cheer*sin(11*a),'YXZ');
 }};
}


function registerFilm(draw,duration,bitrate=2050000){
window.renderAt=t=>{draw(t);return renderer.domElement.toDataURL()};
window.recordFilm=async()=>{
 const target=new BufferTarget();
 const output=new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}),target});
 const track=new CanvasSource(renderer.domElement,{codec:'avc',bitrate,hardwareAcceleration:'prefer-software'});
 const fps=30;
 output.addVideoTrack(track,{frameRate:fps});
 await output.start();
 for(let n=0;n<fps*duration;n++){
  if(n%60===0)console.log(n/fps);
  draw(n/fps);
  await track.add(n/fps,1/fps);
 }
 await output.finalize();
 const data=new Uint8Array(target.buffer);
 let str='';
 for(let i=0;i<data.length;i+=8192)str+=String.fromCharCode(...data.subarray(i,i+8192));
 return btoa(str);
};
}

export { T, scene, camera, renderer, PI, sin, cos, sqrt, V, up, clamp, ease, ramp, envelope, material, luminous, group, mesh, box, ball, cylinder, arch, positionBetween, bar, cable, dark, ink, silver, gold, steel, black, glow, white, canvasTexture, pool, lightSpot, skinTones, buildHead, registerFilm };
