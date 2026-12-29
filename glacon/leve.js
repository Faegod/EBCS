// A arena para celular e placas de vídeo simples. Mesma sala e mesmos lugares da versão completa, com outra conta:
// tudo que não tem textura vira poucas malhas grandes, a luz é calculada por vértice e nada é desenhado duas vezes.
import * as T from '../replay/three/three.module.js';

const pausa = () => new Promise(ok => setTimeout(ok));

export async function arenaLeve({info,filhos,porNo,defs,giro,base,brilho,claros,rotulo,ebcs,mapas,luzTex,u}) {
  const S = info.sala, grupo = new T.Group(), um = new T.Vector3(1,1,1), y1 = new T.Vector3(0,1,0);
  const cor = new T.Color(), comuns = {uTempo:u.tempo,uLiga:u.liga,uAng:{value:0}};
  const fim = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

  // ---------------------------------------------------------------- malhas juntas
  // cor: rgb em raiz quadrada + oclusão. jeito: tipo (0 fosco, .5 luz, 1 arco-íris), brilho, metal, luz própria.
  function jeito(m) {
    if (m === 'rgb' || m === 'rgb_base') return [0xffffff,[1,m === 'rgb' ? .45 : .2,0,0]];
    if (brilho[m]) return [brilho[m][0],[.5,Math.min(1,brilho[m][1] / 5),0,0]];
    if (m === 'pcb') return [0x1a2126,[0,.4,.2,0]];
    if (m === 'fume') return [0x14161a,[0,.8,0,0]];
    if (m === 'txt_pad') return [0x0f1012,[0,.05,0,0]];
    if (!base[m]) return null;
    const [c,aspero,metal] = base[m];
    return [c,[0,1 - aspero,metal,/^(refri|agua|branco_int|lata|pac|tampa)/.test(m) ? 1 : 0]];
  }
  function junta(partes) {
    const v = partes.reduce((n,{p}) => n + p.v,0), k = partes.reduce((n,{p}) => n + p.i,0);
    const P = new Float32Array(v * 3), N = new Int8Array(v * 4), C = new Uint8Array(v * 4), J = new Uint8Array(v * 4), U = new Float32Array(v * 2);
    const I = new (v < 65536 ? Uint16Array : Uint32Array)(k);
    let a = 0, b = 0;
    for (const {p,M,j} of partes) {
      const e = M.elements;
      cor.set(j[0]);
      const rgb = [cor.r,cor.g,cor.b].map(x => Math.round(Math.sqrt(x) * 255)), t = j[1].map(x => Math.round(x * 255));
      for (let i = 0; i < p.v; i++) {
        const x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2], q = p.nor[i * 4], r = p.nor[i * 4 + 1], s = p.nor[i * 4 + 2], o = a + i;
        P[o * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
        P[o * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        P[o * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        N[o * 4] = e[0] * q + e[4] * r + e[8] * s;
        N[o * 4 + 1] = e[1] * q + e[5] * r + e[9] * s;
        N[o * 4 + 2] = e[2] * q + e[6] * r + e[10] * s;
        C[o * 4] = rgb[0]; C[o * 4 + 1] = rgb[1]; C[o * 4 + 2] = rgb[2]; C[o * 4 + 3] = p.ao[i];
        J[o * 4] = t[0]; J[o * 4 + 1] = t[1]; J[o * 4 + 2] = t[2]; J[o * 4 + 3] = t[3];
      }
      U.set(p.uv,a * 2);
      for (let i = 0; i < p.i; i++) I[b + i] = p.idx[i] + a;
      a += p.v; b += p.i;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(P,3));
    g.setAttribute('normal',new T.BufferAttribute(N,4,true));
    g.setAttribute('cor',new T.BufferAttribute(C,4,true));
    g.setAttribute('jeito',new T.BufferAttribute(J,4,true));
    g.setAttribute('uv',new T.BufferAttribute(U,2));
    g.setIndex(new T.BufferAttribute(I,1));
    return g;
  }
  const local = nome => new T.Matrix4().compose(new T.Vector3(...defs[nome].l),defs[nome].r ? giro(defs[nome].r) : new T.Quaternion(),um);
  // Percorre um item e separa o que vira malha única do que tem textura ou se move sozinho.
  function colhe(nome,M,solto,saida = [],placas = []) {
    const m = M.clone().multiply(solto === nome ? new T.Matrix4() : local(nome));
    for (const p of porNo[nome] ?? []) {
      const j = jeito(p.m);
      if (j) saida.push({p,M:m,j});
      else placas.push({p,M:m});
    }
    for (const f of filhos[nome] ?? []) if (!/^pc\.fan\d\.gira|\.porta$|\.aleta$/.test(f)) colhe(f,m,solto,saida,placas);
    return {saida,placas};
  }

  // ---------------------------------------------------------------- materiais
  const luz = `
    uniform float uTempo,uLiga,uAng; varying vec3 vCor;
    float linha(vec2 l,vec3 p,vec3 n){ vec2 d=l-p.yz; float r=length(d)+.08; return max(dot(n.yz,d)/r,0.)/r; }
    float acende(float x){ return smoothstep(0.,.5,uLiga*9.6-(x+3.2)); }`;
  const fosco = gira => new T.ShaderMaterial({uniforms:comuns,defines:gira ? {GIRA:''} : {},
    vertexShader:luz + `
      attribute vec4 cor,jeito;
      void main(){
        vec3 p=position,n=normal;
        #ifdef GIRA
          float s=sin(uAng),k=cos(uAng); p.xz=mat2(k,-s,s,k)*p.xz; n.xz=mat2(k,-s,s,k)*n.xz;
        #endif
        mat4 M=modelMatrix;
        #ifdef USE_INSTANCING
          M=M*instanceMatrix;
        #endif
        vec4 w=M*vec4(p,1.); vec3 nm=normalize(mat3(M)*n),c=cor.rgb*cor.rgb; float ac=acende(w.x),ao=cor.a;
        if(jeito.x>.75) vCor=clamp(abs(fract(position.x*3.+position.y*2.+position.z*5.-uTempo*.16+vec3(0.,.6667,.3333))*6.-3.)-1.,0.,1.)*jeito.y*4.*ac;
        else if(jeito.x>.25) vCor=(c*5.+.55)*mix(.02,1.25*jeito.y,ac);
        else {
          float lado=w.z<0.?-1.:1.,dentro=smoothstep(3.6,2.6,w.x);
          vec3 soma=vec3(1.,.05,.03)*linha(vec2(1.225,lado*.13),w.xyz,nm)*.30*dentro
            +vec3(.10,.55,.85)*linha(vec2(1.52,lado*.32),w.xyz,nm)*.24*dentro
            +vec3(.95,.82,.66)*linha(vec2(1.08,lado*.36),w.xyz,nm)*.26*dentro
            +vec3(1.,.90,.78)*(.5+.5*nm.y)*(.5+.5*nm.y)*.85+vec3(.80,.88,1.)*(.24+.16*abs(nm.x));
          vec3 v=normalize(cameraPosition-w.xyz),r=reflect(-v,nm);
          float f=mix(.05,1.,pow(1.-max(dot(nm,v),0.),4.))*(.25+jeito.y);
          vec3 volta=vec3(1.,.90,.76)*(.12+.9*smoothstep(.15,.9,r.y))+vec3(1.,.07,.04)*.5*smoothstep(.5,-.4,r.y)*dentro;
          vCor=(c*(1.-.55*jeito.z)+.005)*soma*2.1*(.25+.75*ao)*ao+volta*mix(vec3(f*.42),c*1.3,jeito.z)*ao+c*jeito.w*.55;
          vCor*=mix(.05,1.,ac);
        }
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:'varying vec3 vCor; void main(){ gl_FragColor=vec4(vCor,1.);\n' + fim + '\n}'});
  const parado = fosco(false), girando = fosco(true);
  // Paredes, piso e bancadas: a luz já vem pronta no mapa.
  const daSala = new T.ShaderMaterial({uniforms:{...comuns,uLuz:{value:luzTex}},
    vertexShader:luz + `
      attribute vec4 cor,jeito; varying vec2 vUv; varying float vAc;
      void main(){ vec4 w=modelMatrix*vec4(position,1.); vUv=uv; vAc=mix(.05,1.,acende(w.x)); vCor=cor.rgb*cor.rgb;
        gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader:`uniform sampler2D uLuz; varying vec3 vCor; varying vec2 vUv; varying float vAc;
      void main(){ vec3 l=texture2D(uLuz,vUv).rgb; gl_FragColor=vec4((vCor+.012)*(l*8.5+.03)*vAc,1.);\n${fim}\n}`});
  const placa = (map,forca,transparent = true) => new T.ShaderMaterial({uniforms:{...comuns,uMapa:{value:map},uForca:{value:forca}},transparent,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
    vertexShader:luz + `
      varying vec2 vUv; varying float vAc;
      void main(){ mat4 M=modelMatrix;
        #ifdef USE_INSTANCING
          M=M*instanceMatrix;
        #endif
        vec4 w=M*vec4(position,1.); vUv=uv; vAc=mix(.05,1.,acende(w.x)); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader:'uniform sampler2D uMapa; uniform float uForca; varying vec2 vUv; varying float vAc; void main(){ vec4 t=texture2D(uMapa,vUv); gl_FragColor=vec4(t.rgb*uForca*vAc,t.a);\n' + fim + '\n}'});

  function malha(partes,material,matrizes) {
    const g = junta(partes), m = matrizes ? new T.InstancedMesh(g,material,matrizes.length) : new T.Mesh(g,material);
    matrizes?.forEach((q,i) => m.setMatrixAt(i,q));
    if (matrizes) m.frustumCulled = false;
    grupo.add(m);
    return m;
  }
  const I = new T.Matrix4();

  // ---------------------------------------------------------------- sala
  const lisas = [];
  for (const p of porNo.sala) lisas.push({p,M:I,j:jeito(p.m)});
  malha(lisas,daSala).renderOrder = .5;               // por último: o que já está coberto não é pintado de novo
  await pausa();
  const fixos = [], placas = [], pecas = {};
  const poe = (nome,M) => { const r = colhe(nome,M,nome); fixos.push(...r.saida); placas.push(...r.placas); };
  const em = (x,y,z,ry) => new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromAxisAngle(y1,ry),um);
  poe('luzes',I);
  const lugar = {geladeira:em(S.x1 - .40,0,-2.52,-Math.PI / 2),snacks:em(S.x1 - .28,0,-1.62,-Math.PI / 2)};
  poe('geladeira',lugar.geladeira);
  poe('snacks',lugar.snacks);
  for (const s of [-1,1]) poe('ar',em(S.x0,2.28,s * 1.6,Math.PI / 2));
  malha(fixos,parado);
  // Peças com movimento próprio: porta da geladeira e aletas do ar.
  function movel(nome,M) {
    const g = new T.Group(), dentro = new T.Group(), r = colhe(nome,I,nome);
    g.applyMatrix4(M.clone().multiply(local(nome)));
    dentro.add(new T.Mesh(junta(r.saida),parado));
    g.add(dentro);
    grupo.add(g);
    return dentro;
  }
  pecas.porta = movel('geladeira.porta',lugar.geladeira);
  pecas.aletas = [-1,1].map(s => movel('ar.aleta',em(S.x0,2.28,s * 1.6,Math.PI / 2)));
  const porTextura = {};
  for (const q of placas) if (q.p.m.startsWith('txt_')) (porTextura[q.p.m] ??= []).push({...q,j:[0,[0,0,0,0]]});
  for (const nome in porTextura) {
    let t = nome === 'txt_ebcs' ? new T.Texture(ebcs) : rotulo(nome);
    if (nome === 'txt_ebcs') { t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; }
    malha(porTextura[nome],placa(t,(claros[nome] ?? .62) * 1.15));
  }
  await pausa();

  // ---------------------------------------------------------------- postos
  // Os cinco do lado da câmera vêm primeiro: o que fica atrás da divisória nem é desenhado.
  const de = lado => info.postos.filter(([,s]) => s === lado).map(([x,s]) => em(x,0,0,s < 0 ? 0 : Math.PI));
  const frente = [...de(-1),...de(1)], verso = [...de(1),...de(-1)];
  const noPosto = nome => new T.Matrix4().setPosition(...info.posto[nome]);
  const miudo = new Set(['smd','smd2','ouro','pcb_borda','cobre','slot_aco','cabo_claro']), dentro = new Set(['pc.cooler:aluminio','pc.placa:aco','pc.placa:cinza','pc.bomba:aco','pc.placa:aluminio_preto']);
  const pcs = colhe('pc',noPosto('pc')), cadeiras = colhe('cadeira',noPosto('cadeira'));
  const tira = l => l.filter(q => !miudo.has(q.p.m) && !dentro.has(q.p.n + ':' + q.p.m));
  malha(tira(pcs.saida),parado,frente);
  malha(cadeiras.saida,parado,frente);
  await pausa();
  const mesaPosta = [];
  let fundoTela;
  for (const nome of ['monitor','teclado','mousepad','mouse','headset']) {
    const r = colhe(nome,noPosto(nome));
    mesaPosta.push(...tira(r.saida));
    fundoTela ??= r.placas.find(q => q.p.m === 'tela');
  }
  const perto = [malha(mesaPosta,parado,frente)];
  malha(porNo.fios.map(p => ({p,M:I,j:jeito(p.m)})),parado);
  // Ventoinhas: giram na placa de vídeo, sem custo por quadro aqui.
  for (const k of [0,1,2]) {
    const nome = 'pc.fan' + k, M = noPosto('pc').multiply(local('pc')).multiply(local(nome));
    malha(porNo[nome + '.gira'].map(p => ({p,M:I,j:jeito(p.m)})),girando,frente.map(q => q.clone().multiply(M)));
  }
  for (const nome of ['txt_bomba','txt_gpu','txt_dx']) {
    const lista = [...pcs.placas,...cadeiras.placas].filter(q => q.p.m === nome).map(q => ({...q,j:[0,[0,0,0,0]]}));
    if (lista.length) malha(lista,placa(rotulo(nome),claros[nome] ?? 1),frente);
  }

  // ---------------------------------------------------------------- telas e reflexo no tampo
  // Um mapa por fileira da folha. O mapa desliza no próprio material, então nada é reenviado à placa.
  const folha = document.createElement('canvas'), c = folha.getContext('2d');
  folha.width = 640;
  folha.height = 360 * 5;
  mapas.forEach((m,i) => {
    c.drawImage(m,0,i * 360,640,360);
    const s = c.createLinearGradient(0,i * 360,0,i * 360 + 360);
    s.addColorStop(0,'#0006'); s.addColorStop(.25,'#0000'); s.addColorStop(.75,'#0000'); s.addColorStop(1,'#0008');
    c.fillStyle = s;
    c.fillRect(0,i * 360,640,360);
  });
  const atlas = new T.CanvasTexture(folha);
  atlas.colorSpace = T.SRGBColorSpace;
  atlas.generateMipmaps = false;
  atlas.minFilter = T.LinearFilter;
  const painel = rotulo('interface');
  const tela = reflexo => new T.ShaderMaterial({uniforms:{...comuns,uAtlas:{value:atlas},uPainel:{value:painel},uTampo:{value:S.tampo}},
    defines:reflexo ? {REFLEXO:''} : {},transparent:reflexo,blending:reflexo ? T.AdditiveBlending : T.NormalBlending,depthWrite:!reflexo,side:reflexo ? T.DoubleSide : T.FrontSide,polygonOffset:reflexo,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:luz + `
      attribute float qual; varying vec2 vUv; varying float vAc,vQual; varying vec3 vP; uniform float uTampo;
      void main(){ vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vUv=uv; vQual=qual; vAc=acende(w.x);
        #ifdef REFLEXO
          w.y=2.*uTampo-w.y;
        #endif
        vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
        #ifdef REFLEXO
          // Mesmo lugar na tela, com a profundidade do ponto do tampo por onde o olhar passa.
          vec3 h=mix(cameraPosition,w.xyz,(cameraPosition.y-uTampo)/(cameraPosition.y-w.y)); vec4 q=projectionMatrix*viewMatrix*vec4(h,1.);
          gl_Position.z=q.z/q.w*gl_Position.w;
        #endif
      }`,
    fragmentShader:`uniform sampler2D uAtlas,uPainel; uniform float uTempo,uTampo; varying vec2 vUv; varying float vAc,vQual; varying vec3 vP;
      void main(){
        float k=.86; vec2 p=vUv*k+vec2(.07+.065*sin(uTempo*.23+vQual*2.),.07+.02*sin(uTempo*.41+vQual));
        vec3 t=texture2D(uAtlas,vec2(p.x,1.-(vQual+1.-p.y)/5.)).rgb;
        #ifdef REFLEXO
          vec3 h=mix(cameraPosition,vP,(cameraPosition.y-uTampo)/(cameraPosition.y-vP.y)); float z=abs(h.z);
          if(cameraPosition.y<uTampo||z<.09||z>.875||h.x>${(S.f1 - .01).toFixed(3)}||h.x<${S.x0.toFixed(3)}) discard;
          float f=.10+.90*pow(1.-normalize(cameraPosition-h).y,3.);
          gl_FragColor=vec4(t*vAc*f*.55*smoothstep(0.,.5,vUv.y+.25),1.);
        #else
          vec4 i=texture2D(uPainel,vUv);
          gl_FragColor=vec4(mix(t,i.rgb,i.a)*1.15*vAc,1.);
        #endif
        ${fim}
      }`});
  const geoTela = junta([{...fundoTela,j:[0,[0,0,0,0]]}]);
  geoTela.setAttribute('qual',new T.InstancedBufferAttribute(new Float32Array([0,1,2,3,4,0,1,2,3,4]),1));
  for (const reflexo of [false,true]) {
    const m = new T.InstancedMesh(geoTela,tela(reflexo),10);
    frente.forEach((q,i) => m.setMatrixAt(i,q));
    m.frustumCulled = false;
    if (reflexo) m.renderOrder = 1;
    grupo.add(m);
    perto.push(m);
  }
  await pausa();

  // ---------------------------------------------------------------- vidro e halos
  const vidro = new T.ShaderMaterial({uniforms:{...comuns,uOnda:u.onda},transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:'varying vec3 vP; varying vec3 vN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normal; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader:`uniform float uTempo,uOnda; varying vec3 vP,vN;
      void main(){ float f=pow(1.-abs(dot(normalize(cameraPosition-vP),normalize(vN))),3.),r=length(vP.xy-vec2(.55,2.02));
        float faixa=smoothstep(.12,0.,abs(fract((vP.x+vP.y*.5)*.55)-.5)-.10),an=pow(.5+.5*sin(r*26.-uTempo*7.),7.)*exp(-r*1.5)*uOnda;
        gl_FragColor=vec4(vec3(.62,.82,.92)*.55+vec3(.25,.75,1.)*an,.035+.10*f+.045*faixa+an*.6+uOnda*.04);\n${fim}\n}`});
  const mv = malha(porNo.vidro_sala.map(p => ({p,M:I,j:[0,[0,0,0,0]]})),vidro);
  mv.renderOrder = 5;
  // Clarão em volta das luzes, no lugar do brilho em tela cheia.
  const pontos = [];
  for (const q of frente) for (const [k,r] of [[0,.17],[1,.17],[2,.10]]) {
    const M = q.clone().multiply(noPosto('pc')).multiply(local('pc')).multiply(local('pc.fan' + k));
    pontos.push([new T.Vector3().setFromMatrixPosition(M),r * 1.25,0x2fb8ff,.42]);
  }
  for (const y of [-2.25,-1.2,1.2,2.25]) for (let k = 0; k < 5; k++) pontos.push([new T.Vector3(S.x0 + 1.1 + 1.62 * k,S.alt - .08,-y),.42,0xffcf9a,.42]);
  const halos = new T.InstancedMesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:comuns,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:luz + `
      varying vec2 vL; void main(){ vec4 w=instanceMatrix*vec4(0.,0.,0.,1.); vec4 v=viewMatrix*w; v.xyz*=1.-.10/max(.3,-v.z); vL=position.xy; v.xy+=position.xy*instanceMatrix[0][0];
        vCor=instanceColor*acende(w.x); gl_Position=projectionMatrix*v; }`,
    fragmentShader:'varying vec3 vCor; varying vec2 vL; void main(){ float d=max(0.,1.-length(vL)); gl_FragColor=vec4(vCor*d*d*d,1.);\n#include <colorspace_fragment>\n}'}),pontos.length);
  pontos.forEach(([p,r,k,f],i) => { halos.setMatrixAt(i,new T.Matrix4().makeScale(r,r,r).setPosition(p)); halos.setColorAt(i,cor.set(k).multiplyScalar(f)); });
  halos.frustumCulled = false;
  halos.renderOrder = 6;
  grupo.add(halos);

  // Do lado de cá aparecem mesa e telas; do outro, só o que passa por cima da divisória.
  let lado = 1, todos = null;
  function atualiza(ang,camera,porta,balanco) {
    comuns.uAng.value = ang;
    const {x,z} = camera.position, novo = z < 0 ? -1 : 1, ambos = x > S.f1 - .2 && Math.abs(z) < 1.3;
    if (novo !== lado) {
      lado = novo;
      for (const m of perto) { (lado > 0 ? frente : verso).forEach((q,i) => m.setMatrixAt(i,q)); m.instanceMatrix.needsUpdate = true; }
    }
    if (ambos !== todos) { todos = ambos; for (const m of perto) m.count = ambos ? 10 : 5; }
    pecas.porta.rotation.y = -1.75 * porta;
    pecas.aletas.forEach((a,i) => { a.rotation.x = -.18 * balanco(i); });
  }
  return {grupo,atualiza};
}
