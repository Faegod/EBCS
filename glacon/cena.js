// Cena 3D da Glacon: o setup no estúdio, cada peça isolada e a visita à arena.
// Tudo se move por molas, então qualquer animação pode ser interrompida no meio.
import * as T from '../replay/three/three.module.js';
import {EffectComposer} from './three/EffectComposer.js';
import {RenderPass} from './three/RenderPass.js';
import {UnrealBloomPass} from './three/UnrealBloomPass.js';
import {OutputPass} from './three/OutputPass.js';
import {Reflector} from './three/Reflector.js';
import {rotulos,tela} from './texturas.js';

const V = '?v=glacon1';
const url = nome => new URL(nome,import.meta.url).href;
const {PI,sin,cos,min,max,abs,exp} = Math;

// ---------------------------------------------------------------- arquivo do modelo
async function carrega() {
  const resposta = await fetch(url('modelo.bin' + V));
  if (!resposta.ok) throw Error('modelo ' + resposta.status);
  let dados = await resposta.arrayBuffer();
  if (new Uint8Array(dados,0,2)[0] === 0x1f) {
    dados = await new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const n = new Uint32Array(dados,0,1)[0];
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(dados,4,n)));
  const base = 4 + n;
  for (const p of info.pecas) {
    const q = new Uint16Array(dados,base + p.P,p.v * 4), pos = new Float32Array(p.v * 3);
    for (let i = 0; i < p.v; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = p.lo[k] + q[i * 4 + k] / 65535 * p.e[k];
    const nb = new Int8Array(dados,base + p.N,p.v * 4), nu = new Uint8Array(dados,base + p.N,p.v * 4);
    const nor = new Int8Array(p.v * 4), ao = new Uint8Array(p.v);
    for (let i = 0; i < p.v; i++) { nor.set([nb[i * 4],nb[i * 4 + 1],nb[i * 4 + 2],0],i * 4); ao[i] = nu[i * 4 + 3]; }
    const g = p.g = new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(pos,3));
    g.setAttribute('normal',new T.InterleavedBufferAttribute(new T.InterleavedBuffer(nor,4),3,0,true));
    g.setAttribute('ao',new T.BufferAttribute(ao,1,true));
    const uv = new Float32Array(p.v * 2);
    if (p.ul) {
      const u = new Uint16Array(dados,base + p.U,p.v * 2);
      for (let i = 0; i < p.v; i++) for (let k = 0; k < 2; k++) uv[i * 2 + k] = p.ul[k] + u[i * 2 + k] / 65535 * p.ul[k + 2];
    }
    g.setAttribute('uv',new T.BufferAttribute(uv,2));
    g.setIndex(new T.BufferAttribute(p.v < 65536 ? new Uint16Array(dados,base + p.I,p.i) : new Uint32Array(dados,base + p.I,p.i),1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
  }
  return info;
}
const imagem = src => new Promise((ok,erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = src; });

// Mola criticamente amortecida: acelera, freia e nunca passa do ponto.
class Mola {
  constructor(valores,tempo = .6) { this.v = [...valores]; this.a = [...valores]; this.d = valores.map(() => 0); this.t = tempo; }
  vai(valores,tempo) { this.a = [...valores]; if (tempo) this.t = tempo; return this; }
  salta() { this.v = [...this.a]; this.d.fill(0); }
  passo(dt) {
    const w = 2 / this.t, x = w * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x);
    for (let i = 0; i < this.v.length; i++) {
      const m = this.v[i] - this.a[i], q = (this.d[i] + w * m) * dt;
      this.d[i] = (this.d[i] - w * q) * e;
      this.v[i] = this.a[i] + (m + q) * e;
    }
  }
}

export async function cria({canvas,pontos,reduzido,aoTocar}) {
  const [info,ebcs,...mapas] = await Promise.all([carrega(),imagem(url('../assets/ebcs-480.webp')),
    ...['mirage','inferno','dust2','ancient','nuke'].map(n => imagem(url('../assets/maps/' + n + '.webp'))),
    document.fonts.load('600 20px "Barlow Condensed"').catch(() => {}),document.fonts.load('400 20px Anton').catch(() => {})]).then(l => l.slice(0,7));
  const leve = matchMedia('(pointer: coarse)').matches || innerWidth < 800;
  const renderer = new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setClearColor(0x050608,1);
  const cena = new T.Scene();
  cena.background = new T.Color(0x050608);
  cena.fog = new T.Fog(0x050608,3.2,8.5);
  const camera = new T.PerspectiveCamera(34,16 / 9,.05,40);
  canvas.style.opacity = 0;
  camera.layers.enable(1);
  const u = {tempo:{value:0},liga:{value:0},arena:{value:0},onda:{value:0}};

  // ---------------------------------------------------------------- materiais
  const rotulo = rotulos(info.legenda,info.prop);
  renderer.info.autoReset = false;
  const telas = mapas.map((m,i) => tela(m,i));
  const luzTex = await new T.TextureLoader().loadAsync(url('luz.webp' + V));
  luzTex.colorSpace = T.SRGBColorSpace;
  const base = {
    preto:[0x141518,.46,.35], preto_brilho:[0x08090a,.14,.3], grade:[0x0b0c0d,.7,.4], vazio:[0x020203,.95,0], aco:[0xa9adb1,.3,.95], aco_preto:[0x202226,.34,.85],
    aluminio:[0xb4b9bd,.38,.95], aluminio_preto:[0x1d1f23,.36,.8], borracha:[0x0d0d0e,.82,0], mangueira:[0x0e0f11,.55,.15], cobre:[0xc77b45,.28,1], ouro:[0xd9a441,.3,1],
    pcb_borda:[0x0d1215,.5,.2], cinza:[0x3a3d41,.6,.2], smd:[0x8b7a5d,.6,.2], smd2:[0x15171a,.5,.2], slot:[0x0c0d0f,.5,.05], slot_aco:[0x9ea3a7,.35,.9], ihs:[0xb9bdc0,.33,.95],
    pa:[0x15181b,.35,.1], gpu_capa:[0x1a1c20,.4,.5], cabo:[0x101113,.75,0], cabo_claro:[0x8f1d1b,.7,0], azul_usb:[0x1b57c9,.5,0], vermelho:[0xb3161a,.35,.2],
    tecla:[0x191b1f,.42,.05], tecido:[0x0c0c0d,.98,0], tecido_pad:[0x101113,.95,0], costura:[0xa51b1d,.8,0], couro:[0x131316,.44,.02], couro_vermelho:[0x9d1216,.42,.02],
    branco:[0xd9dcdf,.42,0], cinza_claro:[0x9da2a6,.5,0], branco_int:[0xdfe9ef,.6,0], agua:[0xcfeeff,.06,0], tampa_azul:[0x1c62c4,.4,0], tampa_verm:[0xc0181c,.4,0], tampa_lar:[0xf07a10,.4,0], tampa_verde:[0x1f8f3c,.4,0],
    refri_escuro:[0x2a0d08,.08,0], refri_laranja:[0xe8750d,.1,0], refri_verde:[0x7a4a12,.1,0], lata_verde:[0x101510,.3,.6], lata_azul:[0x132a68,.3,.6], lata_verm:[0xb3161c,.3,.6], lata_laranja:[0xee7d10,.3,.6], lata_verde2:[0x187a30,.3,.6],
    pac_verm:[0xc4231d,.3,.35], pac_amarelo:[0xf0b41c,.3,.35], pac_azul:[0x1a57b8,.3,.35], pac_verde:[0x2c9440,.3,.35], pac_roxo:[0x6c2fa0,.3,.35],
    mesa:[0x0b0b0d,.2,.05], mesa_lado:[0x17181a,.6,0], prateleira:[0x0c0c0e,.3,.05], piso:[0x55565c,.5,0], teto:[0x3b3c42,.95,0], parede:[0x7d8089,.9,0], painel:[0x4b4e57,.6,0], rodape:[0x2a2b30,.5,0],
    parede_vermelha:[0xa01512,.55,0], tapete:[0x2c2d32,.92,0], tomada:[0xb8aa9c,.5,0], porta:[0x50535b,.5,.2]
  };
  const ciano = 0x2fd0ff;
  const brilho = {led:[ciano,2.3],led_fraco:[ciano,.8],led_ram:[ciano,1.7],led_vermelho:[0xff1c10,4.2],luz_teto:[0xffdcb8,3.2],luz_fria:[0xcfeaff,1.5]};
  const claros = {txt_bomba:1.5,txt_gpu:1.1,txt_garra:0,txt_arena:.75,txt_saida:1.6,txt_ar:1.4,txt_geladeira:.85,txt_snacks:.5,txt_ebcs:.85,txt_ram:.5,txt_dx:.12,txt_aoc:.25};
  const daSala = new Set(info.pecas.filter(p => p.n === 'sala').map(p => p.m));

  // Luz da arena sem lâmpadas reais: fita vermelha, PCs e telas entram como linhas de luz no próprio material.
  const pars = `
    varying vec3 vMundo; varying vec3 vLocal; varying float vAo; varying vec3 vNorMundo;
    uniform float uTempo,uLiga,uArena;
    vec3 arcoiris(float h){ return clamp(abs(fract(h+vec3(0.,.6667,.3333))*6.-3.)-1.,0.,1.); }
    float linha(vec2 l,vec3 p,vec3 n){ vec2 d=l-p.yz; float r=length(d)+.08; return max(dot(n.yz,d)/r,0.)/r; }
    float acende(float x){ return smoothstep(0.,.5,uLiga*9.6-(x+3.2)); }`;
  function remenda(m,{rgb,luz,sala} = {}) {
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms,{uTempo:u.tempo,uLiga:u.liga,uArena:u.arena});
      s.vertexShader = s.vertexShader.replace('#include <common>',`#include <common>
        attribute float ao; varying vec3 vMundo; varying vec3 vLocal; varying float vAo; varying vec3 vNorMundo;`)
        .replace('#include <project_vertex>',`#include <project_vertex>
        vec4 wq=vec4(transformed,1.); vec3 nq=normal;
        #ifdef USE_INSTANCING
          wq=instanceMatrix*wq; nq=mat3(instanceMatrix)*nq;
        #endif
        vMundo=(modelMatrix*wq).xyz; vNorMundo=normalize(mat3(modelMatrix)*nq); vLocal=position; vAo=ao;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>','#include <common>\n' + pars);
      const antes = '#include <opaque_fragment>';
      let extra = 'float ac=mix(uLiga,acende(vMundo.x),uArena);';
      if (rgb) extra += `vec3 cor=arcoiris(${rgb === 'x' ? 'vLocal.x*2.4+vLocal.z*1.2' : 'vLocal.x*3.+vLocal.y*2.+vLocal.z*5.'}-uTempo*.16); outgoingLight=${rgb === 'x' || rgb === 'solido' ? 'cor*' + luz.toFixed(2) + '*ac' : 'outgoingLight+cor*diffuseColor.rgb*' + luz.toFixed(2) + '*ac'};`;
      else if (luz) extra += 'outgoingLight=mix(diffuseColor.rgb*.05,outgoingLight,ac);';
      else if (sala) extra += 'outgoingLight*=mix(.05,1.,ac);';
      else extra += `
        vec3 nm=normalize(vNorMundo); float lado=vMundo.z<0.?-1.:1.; float dentro=smoothstep(3.6,2.6,vMundo.x);
        vec3 soma=vec3(1.,.05,.03)*linha(vec2(1.225,lado*.13),vMundo,nm)*.17*dentro
          +vec3(.10,.55,.85)*linha(vec2(1.52,lado*.32),vMundo,nm)*.15*dentro
          +vec3(.95,.82,.66)*linha(vec2(1.08,lado*.36),vMundo,nm)*.13*dentro
          +vec3(1.,.88,.74)*(.5+.5*nm.y)*(.5+.5*nm.y)*.30+vec3(.75,.85,1.)*.045;
        outgoingLight*=mix(.45+.55*vAo,.35+.65*vAo,uArena)*mix(1.,mix(.06,1.,ac),uArena);
        outgoingLight+=uArena*ac*soma*(diffuseColor.rgb*(1.-metalnessFactor*.6)+.012)*vAo*vAo*2.6;`;
      s.fragmentShader = s.fragmentShader.replace(antes,extra + ' outgoingLight=min(outgoingLight,vec3(' + (rgb || luz ? '5.' : '1.6') + '));\n' + antes);
    };
    m.customProgramCacheKey = () => [rgb,luz,sala].join();
    return m;
  }
  const prontos = {};
  function material(nome,i = 0) {
    const chave = nome === 'tela' ? nome + i : nome;
    if (prontos[chave]) return prontos[chave];
    let m;
    if (nome === 'tela') m = remenda(new T.MeshBasicMaterial({map:telas[i].textura,color:new T.Color(.95,.95,.95)}),{luz:1});
    else if (nome === 'rgb' || nome === 'rgb_base') m = remenda(new T.MeshBasicMaterial({color:0xffffff}),{rgb:nome === 'rgb' ? 'solido' : 'x',luz:nome === 'rgb' ? 1.7 : .8});
    else if (brilho[nome]) m = remenda(new T.MeshBasicMaterial({color:new T.Color(brilho[nome][0]).multiplyScalar(brilho[nome][1])}),{luz:1});
    else if (nome === 'legenda') m = remenda(new T.MeshBasicMaterial({map:rotulo(nome),transparent:true,polygonOffset:true,polygonOffsetFactor:-1}),{rgb:'x',luz:1.9});
    else if (nome === 'txt_garra') m = remenda(new T.MeshBasicMaterial({map:rotulo(nome),transparent:true,polygonOffset:true,polygonOffsetFactor:-2}),{rgb:'solido',luz:1.7});
    else if (nome === 'txt_ebcs') {
      const t = new T.Texture(ebcs);
      t.colorSpace = T.SRGBColorSpace;
      t.needsUpdate = true;
      m = remenda(new T.MeshBasicMaterial({map:t,transparent:true}),{luz:1});
    } else if (claros[nome]) m = remenda(new T.MeshBasicMaterial({map:rotulo(nome),color:new T.Color().setScalar(claros[nome]),transparent:true,polygonOffset:true,polygonOffsetFactor:-1}),{luz:1});
    else if (nome.startsWith('txt_') || nome === 'pcb') m = remenda(new T.MeshStandardMaterial({map:rotulo(nome),color:nome === 'txt_pad' ? 0x6a6a6a : 0xffffff,roughness:nome === 'txt_pad' ? .95 : .5,metalness:nome === 'pcb' ? .25 : 0,transparent:nome !== 'pcb' && nome !== 'txt_pad',polygonOffset:nome !== 'pcb',polygonOffsetFactor:-1,emissive:/en\d|re\d|agua|pac/.test(nome) ? 0x555555 : 0,emissiveMap:/en\d|re\d|agua|pac/.test(nome) ? rotulo(nome) : null}));
    else if (nome === 'vidro') m = new T.MeshStandardMaterial({color:0x0c1216,roughness:.04,metalness:.1,transparent:true,opacity:.20,depthWrite:false,envMapIntensity:1.6});
    else if (nome === 'fume') m = remenda(new T.MeshStandardMaterial({color:0x101216,roughness:.16,metalness:.1,transparent:true,opacity:.9}));
    else if (nome === 'vidro_grosso') {
      m = new T.MeshStandardMaterial({color:0x16242b,roughness:.03,metalness:.2,transparent:true,opacity:.13,depthWrite:false,side:T.DoubleSide,envMapIntensity:1.5});
      m.onBeforeCompile = s => {
        s.uniforms.uTempo = u.tempo;
        s.uniforms.uOnda = u.onda;
        s.vertexShader = s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vM;').replace('#include <project_vertex>','#include <project_vertex>\nvM=(modelMatrix*vec4(transformed,1.)).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vM; uniform float uTempo,uOnda;')
          .replace('#include <opaque_fragment>',`float r=length(vM.xy-vec2(.55,2.02)); float an=pow(.5+.5*sin(r*26.-uTempo*7.),7.)*exp(-r*1.5)*uOnda;
            outgoingLight+=vec3(.25,.75,1.)*an*1.3; diffuseColor.a=clamp(diffuseColor.a+an*.6+uOnda*.04,0.,1.);\n#include <opaque_fragment>`);
      };
    } else {
      const [cor,aspero,metal] = base[nome] ?? [0xff00ff,.5,0];
      m = new T.MeshStandardMaterial({color:cor,roughness:aspero,metalness:metal});
      if (nome === 'agua') Object.assign(m,{transparent:true,opacity:.5});
      if (/^(refri|agua|branco_int|lata|pac|tampa)/.test(nome)) { m.emissive = new T.Color(cor); m.emissiveIntensity = nome === 'branco_int' ? .30 : .16; }
      if (daSala.has(nome) && ['piso','teto','parede','painel','rodape','parede_vermelha','tapete','tomada','porta'].includes(nome)) { m.lightMap = luzTex; m.lightMapIntensity = 5.6 * PI; m.envMapIntensity = nome === 'piso' ? .35 : .12; remenda(m,{sala:true}); }
      else remenda(m);
    }
    m.name = nome;
    return prontos[chave] = m;
  }
  // As peças da sala que também existem no estúdio (mesa, metal) precisam do mapa de luz só na sala.
  function materialSala(nome) {
    if (prontos['sala:' + nome]) return prontos['sala:' + nome];
    if (!base[nome]) return material(nome);
    const [cor,aspero,metal] = base[nome];
    const m = remenda(new T.MeshStandardMaterial({color:cor,roughness:aspero,metalness:metal,lightMap:luzTex,lightMapIntensity:5.6 * PI,envMapIntensity:{mesa:.5,piso:.4,prateleira:.4}[nome] ?? .14}),{sala:true});
    return prontos['sala:' + nome] = m;
  }

  // ---------------------------------------------------------------- montagem
  const porNo = {};
  for (const p of info.pecas) (porNo[p.n] ??= []).push(p);
  const defs = Object.fromEntries(info.nos.map(n => [n.n,n]));
  const filhos = {};
  for (const n of info.nos) (filhos[n.p] ??= []).push(n.n);
  // Rotação vinda do Blender (eixo z para cima) no sistema do visualizador.
  function giro(r) {
    const C = new T.Matrix4().makeBasis(new T.Vector3(1,0,0),new T.Vector3(0,0,-1),new T.Vector3(0,1,0));
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(r[0],r[1],r[2],'ZYX'));
    return new T.Quaternion().setFromRotationMatrix(C.clone().multiply(m).multiply(C.clone().invert()));
  }
  function monta(nome,nos = {},tela = 0) {
    const g = new T.Group(), d = defs[nome];
    g.name = nome;
    g.position.fromArray(d.l);
    if (d.r) g.quaternion.copy(giro(d.r));
    nos[nome] = g;
    for (const p of porNo[nome] ?? []) {
      const m = new T.Mesh(p.g,nome === 'sala' ? materialSala(p.m) : material(p.m,tela));
      if (/^vidro/.test(p.m)) m.renderOrder = 5;
      g.add(m);
    }
    for (const f of filhos[nome] ?? []) g.add(monta(f,nos,tela));
    return g;
  }

  const estudio = new T.Group(), arena = new T.Group();
  cena.add(estudio,arena);
  arena.visible = false;
  const nos = {};
  const itens = {};
  // Lugar de cada peça no setup: posição, rotação e escala.
  const casa = {
    pc:[.60,.75,-.10, 0,-.42,0, 1], monitor:[-.12,.75,-.14, 0,.04,0, 1], teclado:[-.30,.75,.19, 0,.03,0, 1], mousepad:[.13,.75,.18, 0,0,0, 1],
    mouse:[.12,.755,.17, 0,.12,0, 1], headset:[-.70,.812,-.02, 0,.55,0, 1], cadeira:[-1.55,0,.35, 0,PI + .75,0, 1]
  };
  estudio.add(monta('bancada',nos));
  for (const nome in casa) {
    const g = new T.Group();
    g.add(monta(nome,nos,0));
    g.rotation.order = 'YXZ';
    estudio.add(g);
    itens[nome] = {g,mola:new Mola(casa[nome],.7)};
  }
  const mesa = new Mola([0,0],.8);                          // recuo e altura da bancada
  const porta = new Mola([0],.9), solta = Object.fromEntries(['pc.gpu','pc.ram','pc.bomba','pc.cooler','pc.mangueira'].map(k => [k,new Mola([0],.75)]));
  const girando = info.nos.filter(n => n.gira).map(n => ({g:nos[n.n],q:nos[n.n]?.quaternion.clone(),s:n.gira,rapido:n.n.includes('gpu') ? .8 : 1})).filter(x => x.g);

  // Luzes do estúdio: principal, contraluz vermelho e contraluz ciano.
  const luzes = new T.Group();
  function foco(cor,forca,p,alvo,ang = .7) {
    const l = new T.SpotLight(cor,forca,0,ang,.8,1.6);
    l.position.set(...p);
    l.target.position.set(...alvo);
    luzes.add(l,l.target);
    return l;
  }
  const principal = foco(0xfff0de,34,[1.5,3.1,2.6],[0,.9,0],.62);
  if (!leve) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    principal.castShadow = true;
    principal.shadow.mapSize.set(2048,2048);
    principal.shadow.bias = -.0004;
    principal.shadow.normalBias = .004;
    principal.shadow.radius = 5;
    principal.shadow.camera.near = .8;
    principal.shadow.camera.far = 7;
    estudio.traverse(o => { if (o.isMesh && !/^(vidro|txt|legenda|led|rgb|tela)/.test(o.material.name)) o.castShadow = o.receiveShadow = true; });
  }
  const contra = foco(0xff2a1c,22,[-2.6,1.7,-1.9],[0,1,0]);
  foco(0x2aa9ff,26,[2.7,1.5,-1.9],[0,1,0]);
  const interno = new T.PointLight(0xd5f3ff,0,1.6,1.4);
  luzes.add(interno);
  estudio.add(luzes);

  // Ambientes de reflexo: caixas de luz no estúdio e a própria sala na arena.
  const pmrem = new T.PMREMGenerator(renderer);
  const caixas = new T.Scene();
  for (const [cor,f,s,p] of [[0xffffff,5,[3.4,.05,1.0],[0,3,1.4]],[0xbfe6ff,2.4,[.05,2.2,.6],[3,1.4,1.6]],[0xff3a22,3,[.05,1.6,.8],[-3,1.1,-1.4]],[0x2ab6ff,3,[.05,1.8,.6],[3,1.2,-1.8]],[0xfff1e0,1.5,[1.5,1.0,.05],[-1.6,1.9,3.4]]]) {
    const m = new T.Mesh(new T.BoxGeometry(...s),new T.MeshBasicMaterial({color:new T.Color(cor).multiplyScalar(f)}));
    m.position.set(...p);
    caixas.add(m);
  }
  caixas.add(new T.Mesh(new T.SphereGeometry(8,16,8),new T.MeshBasicMaterial({color:0x0b0d11,side:T.BackSide})));
  const ambEstudio = pmrem.fromScene(caixas,.03,.1,30,{position:new T.Vector3(0,1,0)}).texture;
  let ambArena;

  // Reflexo da bancada e do piso.
  const espelho = new Reflector(new T.PlaneGeometry(1,1),{textureWidth:leve ? 384 : 1024,textureHeight:leve ? 384 : 1024,multisample:0,shader:{
    name:'Reflexo',uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null},uForca:{value:.5},uBorra:{value:.006},uRaio:{value:0}},
    vertexShader:'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vP; varying vec3 vL; void main(){ vUv=textureMatrix*vec4(position,1.); vL=position; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader:`uniform vec3 color; uniform sampler2D tDiffuse; uniform float uForca,uBorra,uRaio; varying vec4 vUv; varying vec3 vP; varying vec3 vL;
      void main(){ vec2 p=vUv.xy/vUv.w; vec3 s=vec3(0.); float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)*6.283;
        for(int i=0;i<10;i++){ float a=n+float(i)*2.39996,r=sqrt((float(i)+.5)/10.)*uBorra; s+=min(texture2D(tDiffuse,p+vec2(cos(a),sin(a)*1.7)*r).rgb,vec3(4.)); }
        float f=.18+.82*pow(1.-abs(normalize(cameraPosition-vP).y),3.); float b=uRaio>0.?smoothstep(uRaio,uRaio*.25,length(vL.xy)):1.;
        gl_FragColor=vec4(s/10.*f*uForca*b,1.); }`
  }});
  espelho.material.transparent = true;
  espelho.material.blending = T.AdditiveBlending;
  espelho.material.depthWrite = false;
  espelho.rotation.x = -PI / 2;
  espelho.renderOrder = 1;
  cena.add(espelho);
  espelho.getReflectionCamera(camera).layers.set(0);
  const faixa = (w,h,x,y) => { const g = new T.PlaneGeometry(w,h); g.translate(x,y,0); return g; };
  function une(a,b) {
    const g = new T.BufferGeometry(), p = [a,b].map(k => k.attributes.position.array), q = [a,b].map(k => k.attributes.normal.array);
    g.setAttribute('position',new T.BufferAttribute(new Float32Array([...p[0],...p[1]]),3));
    g.setAttribute('normal',new T.BufferAttribute(new Float32Array([...q[0],...q[1]]),3));
    g.setIndex([...a.index.array,...[...b.index.array].map(i => i + 4)]);
    return g;
  }
  const S = info.sala, cx = (S.x0 + S.f1) / 2, lx = S.f1 - S.x0 - .012;
  const planos = {
    mesa:[faixa(1.886,.786,0,0),.7506,.62,.004,0], piso:[faixa(9,9,0,0),.001,.75,.010,3.4],
    arena:[une(faixa(lx,.62,cx,-.565),faixa(lx,.62,cx,.565)),S.tampo + .0006,.75,.0035,0]
  };
  function usaEspelho(nome) {
    const [g,y,f,b,r] = planos[nome];
    espelho.geometry = g;
    espelho.position.y = y;
    espelho.material.uniforms.uForca.value = f;
    espelho.material.uniforms.uBorra.value = b;
    espelho.material.uniforms.uRaio.value = r;
  }
  // Chão do estúdio: clarão vermelho de um lado, azul do outro, e só a sombra por cima.
  const chao = new T.Mesh(new T.CircleGeometry(4.4,64),new T.ShaderMaterial({transparent:true,depthWrite:false,fog:false,
    vertexShader:'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:'varying vec2 p; void main(){ float d=length(p)/4.4; vec3 c=vec3(.016,.017,.021)+vec3(.075,.007,.005)*exp(-dot(p-vec2(-1.5,.7),p-vec2(-1.5,.7))*.55)+vec3(.003,.026,.05)*exp(-dot(p-vec2(1.7,.8),p-vec2(1.7,.8))*.55); gl_FragColor=vec4(c,smoothstep(1.,.25,d)); }'}));
  const sombra = new T.Mesh(new T.CircleGeometry(4.4,48),new T.ShadowMaterial({opacity:.55}));
  chao.rotation.x = sombra.rotation.x = -PI / 2;
  chao.position.y = -.002;
  sombra.receiveShadow = true;
  estudio.add(chao,sombra);

  // Poeira suspensa.
  const pontoTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d'), g = x.createRadialGradient(16,16,0,16,16,16);
    g.addColorStop(0,'#fff'); g.addColorStop(1,'#fff0');
    x.fillStyle = g; x.fillRect(0,0,32,32);
    return new T.CanvasTexture(c);
  })();
  function nuvem(n,cor,tam,op) {
    const g = new T.BufferGeometry(), a = new Float32Array(n * 3);
    g.setAttribute('position',new T.BufferAttribute(a,3));
    const p = new T.Points(g,new T.PointsMaterial({size:tam,map:pontoTex,color:cor,transparent:true,opacity:op,blending:T.AdditiveBlending,depthWrite:false}));
    p.frustumCulled = false;
    p.userData.s = Array.from({length:n},() => [Math.random(),Math.random(),Math.random(),Math.random()]);
    return p;
  }
  const po = nuvem(leve ? 60 : 150,0xffe2bd,.012,.55);
  cena.add(po);

  // ---------------------------------------------------------------- arena
  const fixos = {}, vento = [];
  let instanciados = [], pronta = false;
  const tmp = new T.Matrix4(), tq = new T.Quaternion(), tv = new T.Vector3(), um = new T.Vector3(1,1,1), eixoY = new T.Vector3(0,1,0);
  function montaArena() {
    pronta = true;
    for (const n of ['sala','luzes','fios','vidro_sala']) arena.add(monta(n,fixos));
    for (const s of [-1,1]) {
      const g = monta('ar',fixos);
      g.position.set(S.x0,2.28,s * 1.6);
      g.rotation.y = PI / 2;
      arena.add(g);
      fixos['ar' + s] = g;
      const v = nuvem(leve ? 110 : 320,0x9fdcff,.02,.16);
      v.userData.z = s * 1.6;
      vento.push(v);
      arena.add(v);
    }
    const gel = monta('geladeira',fixos), sn = monta('snacks',fixos);
    gel.position.set(S.x1 - .40,0,-2.52);
    sn.position.set(S.x1 - .28,0,-1.62);
    gel.rotation.y = sn.rotation.y = -PI / 2;
    arena.add(gel,sn);
    for (const o of [gel,sn,fixos.fios]) o.traverse(x => x.layers.set(1));

    const postos = info.postos.map(([x,s]) => new T.Matrix4().compose(new T.Vector3(x,0,0),tq.setFromAxisAngle(eixoY,s < 0 ? 0 : PI).clone(),um));
    const some = new Set(leve ? ['smd','smd2','aluminio','ouro','cabo','cabo_claro','pcb_borda','cinza','txt_ram','txt_costas','txt_fan','cobre','slot_aco'] : ['smd','smd2']);
    function espalha(nome,M) {
      const d = defs[nome], m = M.clone().multiply(new T.Matrix4().compose(new T.Vector3(...d.l),d.r ? giro(d.r) : new T.Quaternion(),um));
      if (nome !== 'pc.cpu') for (const p of porNo[nome] ?? []) {
        if (some.has(p.m)) continue;
        if (p.m === 'tela') {
          info.postos.forEach((_,i) => { const t = new T.Mesh(p.g,material('tela',i % 5)); t.matrixAutoUpdate = false; t.matrix.copy(postos[i]).multiply(m); arena.add(t); });
          continue;
        }
        const im = new T.InstancedMesh(p.g,material(p.m),postos.length);
        postos.forEach((q,i) => im.setMatrixAt(i,tmp.multiplyMatrices(q,m)));
        im.computeBoundingSphere();
        if (p.m === 'vidro') im.renderOrder = 4;
        // O tampo reflete telas, headsets e LEDs. O resto fica fora do reflexo, que custa um desenho a mais.
        if (!/^(monitor|headset)/.test(nome) && !/^(led|rgb)/.test(p.m)) im.layers.set(1);
        if (d.gira) instanciados.push({im,m,s:d.gira,postos});
        arena.add(im);
      }
      for (const f of filhos[nome] ?? []) espalha(f,m);
    }
    for (const k in info.posto) espalha(k,new T.Matrix4().setPosition(...info.posto[k]));
    const alvo = u.liga.value;
    arena.visible = true;
    estudio.visible = false;
    espelho.visible = po.visible = false;
    u.liga.value = u.arena.value = 1;
    cena.environment = ambEstudio;
    cena.environmentIntensity = .02;
    cena.fog.near = 30; cena.fog.far = 60;
    ambArena = pmrem.fromScene(cena,.01,.05,20,{position:new T.Vector3(1.0,1.35,1.75)}).texture;
    u.liga.value = alvo;
  }

  // ---------------------------------------------------------------- estado e câmera
  // vista: ângulo, altura, distância, alvo xyz
  const VISTAS = {
    estudio:[.30,.20,3.15, -.10,.88,0],
    geral:[1.02,.24,4.05, .75,1.02,.35], cadeira:[-.10,.06,.78, .0,1.16,.34], outro:[2.14,.24,4.05, .75,1.02,-.35], fundo:[-.62,.16,3.1, -.4,1.12,.5]
  };
  // Pose da peça isolada, vista da câmera e quanto cada parte interna sai do lugar.
  const FOCOS = {
    pc:{item:'pc',pose:[0,.83,0, 0,.10,0, 1],vista:[.42,.12,1.72, 0,1.06,0],porta:1},
    gpu:{item:'pc',pose:[0,.83,0, 0,.10,0, 1],vista:[.12,.10,1.12, -.05,1.04,.22],porta:1,solta:{'pc.gpu':1}},
    cpu:{item:'pc',pose:[0,.83,0, 0,.10,0, 1],vista:[-.10,.10,.86, -.06,1.16,.06],porta:1,solta:{'pc.bomba':1,'pc.mangueira':1}},
    ram:{item:'pc',pose:[0,.83,0, 0,.10,0, 1],vista:[.50,.10,.86, .02,1.13,.10],porta:1,solta:{'pc.ram':1}},
    cooler:{item:'pc',pose:[0,.83,0, 0,.10,0, 1],vista:[.62,.16,.94, -.10,1.17,.04],porta:1},
    monitor:{item:'monitor',pose:[0,.72,0, 0,.0,0, 1],vista:[-.42,.06,1.55, 0,1.02,0]},
    perifericos:{todos:1,vista:[.12,.30,2.85, 0,.92,.15]},
    teclado:{item:'teclado',pose:[0,1.02,0, .72,-.16,0, 1.9],vista:[-.10,.20,1.50, 0,1.04,0]},
    mouse:{item:'mouse',pose:[0,.99,0, .60,.45,0, 4.2],vista:[-.18,.28,1.55, 0,1.06,0]},
    headset:{item:'headset',pose:[0,1.02,0, 0,-.35,0, 2.7],vista:[.35,.10,1.62, 0,1.07,0]},
    cadeira:{item:'cadeira',pose:[0,0,0, 0,PI + .1,0, 1],vista:[.62,.14,3.0, 0,.70,0]},
    mousepad:{item:'mousepad',pose:[0,1.0,0, .85,.10,0, 1.45],vista:[-.12,.20,1.55, 0,1.0,0]},
    ar:{sala:1,vista:[1.12,-.12,1.75, S.x0 + .12,2.10,1.6]},
    vidro:{sala:1,vista:[.32,.06,2.35, .55,1.86,0],onda:1},
    geladeira:{sala:1,vista:[-1.25,.10,2.55, S.x1 - .42,1.05,-2.12],porta:1}
  };
  const TODOS = {
    cadeira:[-.84,0,-.42, 0,PI - .55,0, .98], headset:[.62,.97,-.02, 0,-.45,0, 1.55], teclado:[-.02,.78,.28, .62,.05,0, 1.55],
    mousepad:[.66,.60,.35, .75,-.10,0, .95], mouse:[.62,.70,.50, .62,-.35,0, 1.75]
  };
  const LONGE = {pc:[1.9,.6,-4.6, 0,-.4,0, 1],monitor:[-.2,.7,-5.2, 0,0,0, 1],teclado:[-.9,.5,-4.6, 0,0,0, 1],mousepad:[.3,.5,-4.8, 0,0,0, 1],mouse:[.3,.5,-4.8, 0,0,0, 1],headset:[-1.6,.7,-4.8, 0,0,0, 1],cadeira:[-2.6,0,-4.4, 0,PI,0, 1]};
  const cam = new Mola(VISTAS.estudio,.9), desvio = new Mola([0,0],.7), liga = new Mola([0],1.5), escuro = new Mola([1],.35), onda = new Mola([0],.8), geladeira = new Mola([0],.9);
  const estado = {modo:'estudio',foco:null,vista:'geral',solto:0};
  let painel = [0,0], ampla = 1, trocando = 0;

  function mira(v,tempo) {
    const k = [...v];
    // Pelo caminho mais curto em volta do objeto.
    k[0] += Math.round((cam.v[0] - k[0]) / (2 * PI)) * 2 * PI;
    cam.vai(k,tempo);
    if (reduzido()) cam.salta();
  }
  function arruma(tempo = .75) {
    const f = estado.foco && FOCOS[estado.foco], naArena = estado.modo === 'arena' && !(f && !f.sala);
    for (const n in itens) {
      const pose = !f || f.sala ? casa[n] : f.item === n ? f.pose : f.todos && TODOS[n] ? TODOS[n] : LONGE[n];
      itens[n].mola.vai(pose,tempo + (f && f.item !== n ? .15 : 0));
    }
    mesa.vai(f && !f.sala ? [-5,-.3] : [0,0],tempo + .1);
    porta.vai([f?.porta && !f.sala ? 1 : 0],.9);
    for (const k in solta) solta[k].vai([f?.solta?.[k] ?? 0],.8);
    onda.vai([f?.onda ?? 0]);
    geladeira.vai([f?.sala && f.porta ? 1 : 0],1);
    usaEspelho(naArena ? 'arena' : f ? 'piso' : 'mesa');
    if (reduzido()) for (const m of [mesa,porta,onda,geladeira,...Object.values(solta),...Object.values(itens).map(i => i.mola)]) m.salta();
    ambiente(naArena);
    criaPontos();
  }
  function ambiente(naArena) {
    if (naArena && !pronta) montaArena();
    arena.visible = naArena;
    estudio.visible = !naArena;
    espelho.visible = po.visible = true;
    u.arena.value = naArena ? 1 : 0;
    cena.environment = naArena ? ambArena : ambEstudio;
    cena.environmentIntensity = naArena ? 1.6 : 1.0;
    cena.fog.near = naArena ? 9 : 3.4;
    cena.fog.far = naArena ? 26 : 7.2;
    camera.near = naArena ? .08 : .05;
  }
  // Corte de cinema: escurece, troca de lugar e clareia já em movimento.
  function corta(muda) {
    const vez = ++trocando;
    if (reduzido()) { muda(); return; }
    escuro.vai([1],.22);
    setTimeout(() => { if (vez !== trocando) return; muda(); escuro.vai([0],.5); },300);
  }
  const ehSala = id => !!FOCOS[id]?.sala;
  function modo(m) {
    if (m === estado.modo && !estado.foco) return;
    corta(() => {
      estado.modo = m;
      estado.foco = null;
      arruma();
      for (const n in itens) itens[n].mola.salta();
      mesa.salta(); porta.salta();
      if (m === 'arena') {
        estado.vista = 'geral';
        const v = VISTAS.geral;
        cam.v = [v[0] + .5,v[1] + .02,v[2] + .4,v[3] - 1.6,v[4] + .1,v[5]];
        mira(v,1.6);
        liga.v = [0]; liga.vai([1],1.9);
      } else {
        const v = VISTAS.estudio;
        cam.v = [v[0] + .5,v[1] + .12,v[2] + .7,...v.slice(3)];
        mira(v,1.1);
      }
      if (reduzido()) { cam.salta(); liga.salta(); }
      renderer.compile(cena,camera);
    });
  }
  function focaliza(id) {
    const antes = estado.foco, daSala = estado.modo === 'arena' && (!antes || ehSala(antes));
    const paraSala = estado.modo === 'arena' && (!id || ehSala(id));
    const aplica = () => {
      estado.foco = id;
      arruma(id === 'perifericos' || antes === 'perifericos' ? .85 : .75);
      const v = id ? FOCOS[id].vista : estado.modo === 'arena' ? VISTAS[estado.vista] : VISTAS.estudio;
      return v;
    };
    if (daSala !== paraSala) {
      // Entre a sala e o estúdio: aproxima na sala, corta e continua o movimento.
      if (daSala && id && !reduzido()) {
        const z = cos(cam.v[0]) < -.2 ? -1 : 1, p = {pc:[.12,1.50,.2],monitor:[0,1.08,.3]}[FOCOS[id].item] ?? [0,.8,.6];
        cam.vai([cam.v[0],.12,1.0,p[0],p[1],p[2] * z],.5);
      }
      corta(() => {
        const v = aplica();
        if (id && !ehSala(id)) for (const n in itens) itens[n].mola.salta();
        mesa.salta();
        cam.v = [v[0] + (id ? .75 : -.25),v[1] + .1,v[2] * (id ? 1.25 : .8),...v.slice(3)];
        cam.d.fill(0);
        porta.v = [0];
        mira(v,1);
      });
    } else {
      const v = aplica();
      mira(v,id && antes && FOCOS[id].item === FOCOS[antes].item ? .7 : .95);
    }
  }
  function vista(nome) {
    estado.vista = nome;
    if (estado.foco) focaliza(null);
    else mira(VISTAS[nome],1.1);
  }

  // ---------------------------------------------------------------- pontos clicáveis
  const P = (id,nome,no,l) => ({id,nome,no,l});
  function listaPontos() {
    const f = estado.foco;
    if (['pc','cpu','gpu','ram','cooler'].includes(f)) return [P('cpu','Processador','pc',[-.089,.335,.095]),P('gpu','Placa de vídeo','pc.gpu',[.03,0,.062]),P('ram','Memória','pc.ram',[.075,.10,.04]),P('cooler','Water cooler','pc',[-.176,.372,.05])].filter(p => p.id !== f);
    if (f === 'perifericos') return [P('teclado','Teclado','teclado',[-.05,.03,-.04]),P('mouse','Mouse','mouse',[0,.045,0]),P('headset','Headset','headset',[0,.12,0]),P('cadeira','Cadeira','cadeira',[0,.80,.2]),P('mousepad','Mousepad','mousepad',[-.17,.005,.14])];
    if (f) return [];
    if (estado.modo === 'arena') {
      const z = cos(cam.a[0]) < 0 ? -1 : 1;
      return [P('pc','Computador',null,[1.20,1.62,.30 * z]),P('monitor','Monitor',null,[1.08,1.13,.32 * z]),P('perifericos','Periféricos',null,[1.02,.80,.68 * z]),P('ar','Ar-condicionado',null,[S.x0 + .22,2.30,1.6 * z]),P('vidro','Vidro acústico',null,[1.55,2.25,0]),P('geladeira','Bebidas e snacks',null,[S.x1 - .74,1.35,-2.3])];
    }
    return [P('pc','Computador','pc',[0,.36,.11]),P('monitor','Monitor','monitor',[-.10,.40,.01]),P('perifericos','Periféricos','teclado',[.0,.03,.04])];
  }
  let atuais = [];
  function criaPontos() {
    pontos.classList.toggle('dentro',!!estado.foco);
    const foco = pontos.contains(document.activeElement);
    pontos.replaceChildren();
    atuais = listaPontos().map(p => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ponto3d';
      b.innerHTML = '<i></i><span></span>';
      b.lastChild.textContent = p.nome;
      b.addEventListener('click',() => aoTocar(p.id));
      pontos.append(b);
      return {...p,b,largura:b.offsetWidth};
    });
    if (foco) atuais[0]?.b.focus({preventScroll:true});
  }
  function posicionaPontos(w,h) {
    const agora = escuro.v[0] < .35;
    for (const p of atuais) {
      tv.fromArray(p.l);
      const g = p.no && (itens[p.no] ? itens[p.no].g : nos[p.no]);
      if (g) g.localToWorld(tv);
      tv.project(camera);
      const fora = tv.z > 1 || abs(tv.x) > .97 || abs(tv.y) > .95 || !agora;
      p.b.classList.toggle('fora',fora);
      if (fora) continue;
      const x = (tv.x + 1) / 2 * w;
      p.b.style.transform = `translate(${x.toFixed(1)}px,${((1 - tv.y) / 2 * h).toFixed(1)}px)`;
      p.b.classList.toggle('vira',x + p.largura - 14 > w);
    }
  }

  // Clique direto no objeto, por caixas simples em vez de cada triângulo.
  const raio = new T.Raycaster(), caixa = new T.Box3();
  const CAIXAS = {pc:[[-.22,0,-.11],[.22,.46,.11]],monitor:[[-.28,.0,-.15],[.28,.50,.02]],teclado:[[-.17,0,-.07],[.17,.04,.07]],mouse:[[-.035,0,-.065],[.035,.045,.065]],headset:[[-.10,-.10,-.10],[.10,.15,.10]],cadeira:[[-.33,0,-.35],[.33,1.35,.40]],mousepad:[[-.225,0,-.2],[.225,.012,.2]]};
  function bate(M,[a,b]) {
    const inv = tmp.copy(M).invert(), r = raio.ray.clone().applyMatrix4(inv);
    caixa.min.set(...a);
    caixa.max.set(...b);
    const p = r.intersectBox(caixa,new T.Vector3());
    return p ? p.applyMatrix4(M).distanceTo(raio.ray.origin) : Infinity;
  }
  function acha(x,y) {
    raio.setFromCamera(new T.Vector2(x,y),camera);
    let melhor = Infinity, id = null;
    const tenta = (d,k) => { if (d < melhor) { melhor = d; id = k; } };
    const f = estado.foco && FOCOS[estado.foco];
    if (f?.sala || (!f && estado.modo === 'arena')) {
      const M = new T.Matrix4();
      info.postos.forEach(([px,s]) => {
        const G = new T.Matrix4().compose(new T.Vector3(px,0,0),new T.Quaternion().setFromAxisAngle(eixoY,s < 0 ? 0 : PI),um);
        for (const k in info.posto) tenta(bate(M.copy(G).multiply(new T.Matrix4().setPosition(...info.posto[k])),CAIXAS[k]),k === 'pc' || k === 'monitor' ? k : 'perifericos');
      });
      M.identity();
      for (const s of [-1,1]) tenta(bate(M,[[S.x0,2.1,s * 1.6 - .44],[S.x0 + .24,2.45,s * 1.6 + .44]]),'ar');
      tenta(bate(M,[[S.x1 - .75,0,-2.9],[S.x1,2,-1.3]]),'geladeira');
      if (id === null) tenta(bate(M,[[S.x0,S.prat,-.02],[S.f1,S.alt,.02]]),'vidro');
      return id;
    }
    if (f?.item === 'pc') {
      const partes = {'pc.gpu':['gpu',[[-.125,-.05,-.065],[.125,.03,.065]]],'pc.ram':['ram',[[.05,-.04,0],[.11,.11,.05]]],'pc.bomba':['cpu',[[-.04,-.04,-.005],[.04,.04,.035]]],'pc.cooler':['cooler',[[-.22,.29,-.07],[-.13,.45,.07]]]};
      for (const k in partes) tenta(bate(nos[k].matrixWorld,partes[k][1]),partes[k][0]);
      return id;
    }
    for (const k in itens) {
      if (f && !(f.todos && TODOS[k])) continue;
      tenta(bate(itens[k].g.matrixWorld,CAIXAS[k]),f || k === 'pc' || k === 'monitor' ? k : 'perifericos');
    }
    return id;
  }

  // ---------------------------------------------------------------- arrastar, aproximar e tocar
  const dedos = new Map();
  let andou = 0, pinca = 0;
  const lim = (v,a,b) => min(b,max(a,v));
  function gira(dx,dy) {
    estado.solto = performance.now();
    cam.t = .22;
    cam.a[0] -= dx * .0052;
    cam.a[1] = lim(cam.a[1] + dy * .0042,estado.modo === 'arena' && !estado.foco ? -.12 : -.22,estado.modo === 'arena' ? .42 : 1.1);
  }
  function aproxima(k) {
    const alvo = estado.foco ? FOCOS[estado.foco].vista : estado.modo === 'arena' ? VISTAS[estado.vista] : VISTAS.estudio;
    cam.t = .3;
    cam.a[2] = lim(cam.a[2] * k,alvo[2] * .45,alvo[2] * 1.35);
  }
  canvas.addEventListener('pointerdown',e => {
    if (e.button) return;
    dedos.set(e.pointerId,[e.clientX,e.clientY]);
    andou = 0;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e => {
    const antes = dedos.get(e.pointerId);
    if (!antes) {
      if (e.pointerType === 'mouse') { const r = canvas.getBoundingClientRect(); canvas.style.cursor = acha((e.clientX - r.left) / r.width * 2 - 1,1 - (e.clientY - r.top) / r.height * 2) ? 'pointer' : 'grab'; }
      return;
    }
    const dx = e.clientX - antes[0], dy = e.clientY - antes[1];
    dedos.set(e.pointerId,[e.clientX,e.clientY]);
    andou += abs(dx) + abs(dy);
    if (dedos.size === 2) {
      const [a,b] = [...dedos.values()], d = Math.hypot(a[0] - b[0],a[1] - b[1]);
      if (pinca) aproxima(pinca / d);
      pinca = d;
    } else if (andou > 5) { canvas.style.cursor = 'grabbing'; gira(dx,dy); }
  });
  function larga(e) {
    if (!dedos.delete(e.pointerId)) return;
    pinca = 0;
    canvas.style.cursor = 'grab';
  }
  // No clique, e não ao soltar: assim o mesmo toque não acerta um ponto que acabou de surgir ali.
  canvas.addEventListener('click',e => {
    if (andou > 5) return;
    const r = canvas.getBoundingClientRect(), id = acha((e.clientX - r.left) / r.width * 2 - 1,1 - (e.clientY - r.top) / r.height * 2);
    if (id && id !== estado.foco) aoTocar(id);
  });
  canvas.addEventListener('pointerup',larga);
  canvas.addEventListener('pointercancel',larga);
  canvas.addEventListener('keydown',e => {
    const d = {ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,18],ArrowDown:[0,-18]}[e.key];
    if (d) { gira(...d); e.preventDefault(); }
    else if (e.key === '+' || e.key === '=') aproxima(.86);
    else if (e.key === '-') aproxima(1.16);
  });

  // ---------------------------------------------------------------- desenho
  const alvoRT = new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples:leve ? 2 : 4});
  const composer = new EffectComposer(renderer,alvoRT);
  composer.addPass(new RenderPass(cena,camera));
  const bloom = new UnrealBloomPass(new T.Vector2(4,4),.30,.6,.95);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  let largura = 0, altura = 0, escala = min(devicePixelRatio,leve ? 1.5 : 2);
  function mede() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === largura && h === altura)) return;
    largura = w;
    altura = h;
    renderer.setPixelRatio(escala);
    renderer.setSize(w,h,false);
    composer.setPixelRatio(escala);
    composer.setSize(w,h);
    camera.aspect = w / h;
    ampla = max(1,1.45 / camera.aspect) ** .82;       // em tela estreita, a câmera recua
  }

  const qg = new T.Quaternion();
  let ang = 0, quadro = 0;
  function atualiza(dt,agora) {
    u.tempo.value += dt;
    for (const m of [cam,desvio,liga,escuro,onda,geladeira,mesa,porta,...Object.values(solta)]) m.passo(dt);
    u.liga.value = liga.v[0];
    u.onda.value = onda.v[0];
    canvas.style.opacity = (1 - escuro.v[0]).toFixed(3);
    const f = estado.foco && FOCOS[estado.foco];
    ang += dt * 9 * (.15 + .85 * liga.v[0]);

    if (arena.visible) {
      for (const {im,m,s,postos} of instanciados) {
        qg.setFromAxisAngle(eixoY,ang * s);
        const local = m.clone().multiply(new T.Matrix4().makeRotationFromQuaternion(qg));
        postos.forEach((p,i) => im.setMatrixAt(i,tmp.multiplyMatrices(p,local)));
        im.instanceMatrix.needsUpdate = true;
      }
      for (const s of [-1,1]) fixos['ar' + s].children.at(-1).rotation.x = -.18 * sin(agora * .0007 + s);
      fixos['geladeira.porta'].rotation.y = -1.75 * geladeira.v[0];
      for (const v of vento) {
        const a = v.geometry.attributes.position.array, forte = estado.foco === 'ar';
        v.material.opacity = forte ? .55 : .16;
        v.userData.s.forEach(([p,q,r,o],i) => {
          const t = (u.tempo.value * (.20 + .14 * o) + p) % 1, x = S.x0 + .18 + t * 2.4;
          a.set([x,2.15 - t * t * 1.15 - t * .12 + (r - .5) * .22 * t,v.userData.z + (q - .5) * (.72 + t * .9) + sin(t * 9 + o * 6) * .04],i * 3);
        });
        v.geometry.attributes.position.needsUpdate = true;
      }
    } else {
      for (const n in itens) {
        const i = itens[n];
        i.mola.passo(dt);
        const [x,y,z,rx,ry,rz,s] = i.mola.v, flutua = f?.item === n && n !== 'cadeira' && !reduzido() ? sin(agora * .0011) * .006 : 0;
        i.g.position.set(x,y + flutua,z);
        i.g.rotation.set(rx,ry,rz);
        i.g.scale.setScalar(s);
        i.g.visible = z > -3.9;
      }
      nos.bancada.position.set(0,mesa.v[1],mesa.v[0]);
      nos.bancada.visible = mesa.v[0] > -3.6;
      nos['pc.porta'].rotation.y = -2.55 * porta.v[0];
      const G = solta['pc.gpu'].v[0], g = nos['pc.gpu'], d = defs['pc.gpu'].l;
      g.position.set(d[0] + .05 * G,d[1] + .02 * G,d[2] + .25 * G);
      g.rotation.set(-1.12 * G * G,.10 * G,0);
      const R = solta['pc.ram'].v[0], r = defs['pc.ram'].l;
      nos['pc.ram'].position.set(r[0] + .02 * R,r[1],r[2] + .115 * R);
      nos['pc.ram'].rotation.y = .5 * R;
      const B = solta['pc.bomba'].v[0], b = defs['pc.bomba'].l;
      nos['pc.bomba'].position.set(b[0] - .015 * B,b[1] + .085 * B,b[2] + .125 * B);
      nos['pc.bomba'].rotation.set(.35 * B,.3 * B,0);
      nos['pc.mangueira'].scale.setScalar(max(.001,1 - solta['pc.mangueira'].v[0]));
      for (const x of girando) x.g.quaternion.copy(x.q).multiply(qg.setFromAxisAngle(eixoY,ang * x.s * x.rapido));
      const pc = itens.pc.g;
      interno.position.set(.06,.40,.16).applyMatrix4(pc.matrixWorld);
      interno.intensity = (f?.item === 'pc' ? 1.9 : .8) * liga.v[0];
      principal.intensity = f ? 46 : 34;
      contra.intensity = f && f.item !== 'cadeira' && !f.todos ? 9 : 22;
    }
    if (nos['mouse.roda']) nos['mouse.roda'].rotation.x = u.tempo.value * .8;
    if (quadro % (estado.foco === 'monitor' ? 1 : 3) === 0 && !reduzido()) {
      if (arena.visible) telas[(quadro / 3 | 0) % 5].desenha(u.tempo.value);
      else if (!f || f.item === 'monitor') telas[0].desenha(u.tempo.value);
    }
    // Poeira devagar em volta da câmera.
    const a = po.geometry.attributes.position.array, l = arena.visible ? [8,2.3,5.5,1,1.3,0] : [4,2,3,0,1.1,0];
    po.userData.s.forEach(([p,q,r,o],i) => a.set([l[3] + (((p + u.tempo.value * .004 * (o + .3)) % 1) - .5) * l[0],l[4] + (((q + u.tempo.value * .006 * (1 - o)) % 1) - .5) * l[1],l[5] + (r - .5) * l[2]],i * 3));
    po.geometry.attributes.position.needsUpdate = true;

    // Câmera: balanço lento quando ninguém mexe.
    let [th,ph,dist,x,y,z] = cam.v;
    const parado = min(1,max(0,(agora - estado.solto - 2500) / 2500));
    if (!reduzido()) {
      const amp = estado.modo === 'arena' && (!f || f.sala) ? .05 : f ? .16 : .11;
      th += sin(agora * .00030) * amp * parado;
      ph += sin(agora * .00023 + 1) * .022 * parado;
    }
    const naSala = arena.visible, k = naSala ? 1 : ampla ** .74;
    camera.fov = naSala ? (camera.aspect < 1 ? 68 : 54) : 34;
    dist *= k;
    camera.position.set(x + sin(th) * cos(ph) * dist,y + sin(ph) * dist,z + cos(th) * cos(ph) * dist);
    if (naSala) {
      const c = camera.position;
      c.set(lim(c.x,S.x0 + .25,S.x1 - .16),lim(c.y,.35,S.alt - .16),lim(c.z,-S.y1 + .16,S.y1 - .16));
    } else camera.position.y = max(.12,camera.position.y);
    camera.lookAt(x,y,z);
    desvio.vai(f ? painel : [0,0]);
    const [ox,oy] = desvio.v;
    camera.setViewOffset(largura,altura,ox * largura,oy * altura,largura,altura);
    camera.updateMatrixWorld();
  }

  let ativo = false, id = 0, ultimo = 0, lentos = 0, medidos = 0;
  function laco(agora) {
    id = requestAnimationFrame(laco);
    const passou = agora - ultimo;
    ultimo = agora;
    mede();
    if (!largura) return;
    atualiza(min(.1,passou / 1000),agora);
    cena.updateMatrixWorld();
    posicionaPontos(largura,altura);
    renderer.info.reset();
    composer.render();
    quadro++;
    // Aparelho sem folga: tira o reflexo e baixa a resolução, nesta ordem.
    if (passou < 400 && quadro > 40) {
      medidos++;
      if (passou > 30) lentos++;
      if (medidos === 60) {
        if (lentos > 36) {
          if (espelho.parent) cena.remove(espelho);
          else if (escala > 1) { escala = max(1,escala - .5); largura = 0; }
          else if (bloom.enabled) bloom.enabled = false;
        }
        medidos = lentos = 0;
      }
    }
  }
  function ativa(sim) {
    if (sim === ativo) return;
    ativo = sim;
    cancelAnimationFrame(id);
    if (sim) { ultimo = performance.now(); id = requestAnimationFrame(laco); }
  }

  // Abertura: tudo apagado, os LEDs acendem e a câmera chega.
  arruma();
  for (const n in itens) itens[n].mola.salta();
  cam.v = [1.15,.42,4.3, ...VISTAS.estudio.slice(3)];
  mira(VISTAS.estudio,1.4);
  liga.vai([1],1.1);
  escuro.vai([0],.45);
  if (reduzido()) { cam.salta(); liga.salta(); escuro.salta(); }
  mede();
  await renderer.compileAsync(cena,camera).catch(() => {});
  return {
    estado,modo,focaliza,vista,ativa,aproxima,
    painel:(x,y) => { painel = [x,y]; },
    remede:() => { largura = 0; },
    adianta:s => { for (let i = 0; i < s * 60; i++) atualiza(1 / 60,performance.now()); },
    renderer
  };
}
