// Rótulos, telas e placas desenhados na hora, sem baixar imagens extras.
import {CanvasTexture,SRGBColorSpace,RepeatWrapping} from '../replay/three/three.module.js';

const TITULO = '"Barlow Condensed",Impact,sans-serif';
const FORTE = 'Anton,Impact,sans-serif';
let nitidez = 1;                                   // metade do tamanho no celular
function folha(w,h,desenha,repete) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * nitidez);
  canvas.height = Math.round(h * nitidez);
  const c = canvas.getContext('2d');
  c.scale(nitidez,nitidez);
  desenha(c,w,h);
  const textura = new CanvasTexture(canvas);
  textura.colorSpace = SRGBColorSpace;
  textura.anisotropy = 8;
  if (repete) textura.wrapS = textura.wrapT = RepeatWrapping;
  return textura;
}
function texto(c,frase,x,y,px,cor = '#fff',fonte = TITULO,lado = 'center') {
  c.fillStyle = cor;
  c.font = '600 ' + px + 'px ' + fonte;
  c.textAlign = lado;
  c.textBaseline = 'middle';
  c.fillText(frase,x,y);
}
// Emblema genérico: três garras dentro de um anel.
function garra(c,w,h,cor) {
  c.strokeStyle = cor;
  c.lineWidth = w * .05;
  c.beginPath();
  c.ellipse(w / 2,h / 2,w * .42,h * .42,0,0,7);
  c.stroke();
  c.fillStyle = cor;
  for (const k of [-1,0,1]) {
    c.beginPath();
    c.moveTo(w * (.5 + k * .15 - .03),h * (.30 + Math.abs(k) * .05));
    c.quadraticCurveTo(w * (.60 + k * .15),h * .5,w * (.47 + k * .15),h * (.74 - Math.abs(k) * .05));
    c.quadraticCurveTo(w * (.50 + k * .15),h * .5,w * (.5 + k * .15 - .03),h * (.30 + Math.abs(k) * .05));
    c.fill();
  }
}
function bebida(nome,fundo,cor,detalhe) {
  return folha(512,256,(c,w,h) => {
    const g = c.createLinearGradient(0,0,0,h);
    g.addColorStop(0,fundo[0]);
    g.addColorStop(1,fundo[1]);
    c.fillStyle = g;
    c.fillRect(0,0,w,h);
    c.fillStyle = detalhe;
    for (const x of [.17,.72]) {
      c.beginPath();
      c.moveTo(w * x,0);
      c.lineTo(w * (x + .07),0);
      c.lineTo(w * (x + .11),h);
      c.lineTo(w * (x + .04),h);
      c.fill();
    }
    texto(c,nome,w / 2,h / 2,nome.length > 6 ? 56 : 104,cor,FORTE);
  });
}

export function rotulos(legenda,prop,escala = 1) {
  nitidez = escala;
  const lista = {
    txt_fonte:() => folha(512,128,(c,w,h) => { texto(c,'80 PLUS',30,h / 2,64,'#cfd3d6',TITULO,'left'); texto(c,'POWER SUPPLY',w - 24,h / 2,40,'#7d8488',TITULO,'right'); }),
    txt_placa:() => folha(512,88,(c,w,h) => texto(c,'GAMING  ///  DDR4',w / 2,h / 2,50,'#aeb5b9')),
    txt_chip:() => folha(256,256,(c,w,h) => garra(c,w,h,'#8b9296')),
    txt_m2:() => folha(512,88,(c,w,h) => texto(c,'M.2  NVMe  SSD',w / 2,h / 2,50,'#aeb5b9')),
    txt_cpu:() => folha(512,620,(c,w) => {
      texto(c,'intel',w / 2,130,120,'#3b4145');
      texto(c,'CORE i5',w / 2,270,92,'#3b4145');
      texto(c,'i5-14400F',w / 2,390,84,'#3b4145');
      texto(c,'14ª GERAÇÃO',w / 2,490,44,'#565d61');
    }),
    txt_bomba:() => folha(512,512,(c,w,h) => {
      const g = c.createRadialGradient(w / 2,h / 2,0,w / 2,h / 2,w / 2);
      g.addColorStop(0,'#06384a');
      g.addColorStop(.75,'#0a93bf');
      g.addColorStop(1,'#7cecff');
      c.fillStyle = g;
      c.beginPath();
      c.arc(w / 2,h / 2,w * .49,0,7);
      c.fill();
      texto(c,'LE300',w / 2,h * .47,140,'#f2fdff',FORTE);
      texto(c,'LIQUID COOLER',w / 2,h * .66,42,'#c9f5ff');
    }),
    txt_ram:() => folha(768,120,(c,w,h) => { texto(c,'DDR4',30,h / 2,92,'#e6eaec',FORTE,'left'); texto(c,'3200 MHz',w - 24,h / 2,70,'#9aa3a8',TITULO,'right'); }),
    txt_costas:() => folha(768,220,(c,w,h) => { texto(c,'RTX 5060 Ti',w / 2,h * .42,130,'#c9ced1',FORTE); texto(c,'16GB GDDR7',w / 2,h * .84,54,'#828a8f'); }),
    txt_gpu:() => folha(1024,142,(c,w,h) => { texto(c,'GEFORCE',20,h / 2 + 4,92,'#eaf7ff',TITULO,'left'); texto(c,'RTX 5060 Ti',w - 24,h / 2 + 4,118,'#8fe9ff',FORTE,'right'); }),
    txt_fan:() => folha(128,128,(c,w,h) => garra(c,w,h,'#9aa3a8')),
    txt_aoc:() => folha(256,80,(c,w,h) => texto(c,'AOC',w / 2,h / 2,84,'#cfd3d6',FORTE)),
    txt_garra:() => folha(256,256,(c,w,h) => garra(c,w,h,'#fff')),
    txt_dx:() => folha(512,120,(c,w,h) => texto(c,'DXRACER',w / 2,h / 2 + 4,108,'#eceff0',FORTE)),
    txt_arena:() => folha(1024,352,(c,w,h) => {
      c.strokeStyle = '#e8e9ea';
      c.lineWidth = 12;
      c.beginPath();
      c.roundRect(20,20,w - 40,h - 40,44);
      c.stroke();
      c.save();
      c.transform(1.62,0,-.16,1,52,0);
      texto(c,'ARENA',30,100,100,'#f3f4f5',FORTE,'left');
      texto(c,'GLACON',30,232,176,'#f3f4f5',FORTE,'left');
      c.restore();
    }),
    txt_saida:() => folha(256,92,(c,w,h) => texto(c,'SAÍDA',w / 2,h / 2 + 4,80,'#7dffa6',FORTE)),
    txt_ar:() => folha(256,104,(c,w,h) => texto(c,'22°',w / 2,h / 2 + 5,108,'#bff3ff',FORTE)),
    txt_marca:() => folha(256,56,(c,w,h) => texto(c,'INVERTER',w / 2,h / 2,46,'#8d979d')),
    txt_geladeira:() => folha(1024,296,(c,w,h) => {
      const g = c.createLinearGradient(0,0,w,h);
      g.addColorStop(0,'#0b4f9e');
      g.addColorStop(1,'#29b6f2');
      c.fillStyle = g;
      c.fillRect(0,0,w,h);
      texto(c,'BEBIDAS',w / 2,128,196,'#fff',FORTE);
      texto(c,'ÁGUA · REFRIGERANTE · ENERGÉTICO',w / 2,254,54,'#e6f8ff');
    }),
    txt_snacks:() => folha(1024,214,(c,w,h) => { c.fillStyle = '#c1291f'; c.fillRect(0,0,w,h); texto(c,'SNACKS',w / 2,h / 2 + 8,176,'#fff3d8',FORTE); }),
    txt_pac:() => folha(256,276,(c,w,h) => {
      c.fillStyle = '#ffffffe0';
      c.beginPath();
      c.ellipse(w / 2,h * .42,w * .44,h * .22,-.14,0,7);
      c.fill();
      texto(c,'SNACK',w / 2,h * .43,76,'#c1291f',FORTE);
      c.fillStyle = '#f7c948';
      for (let i = 0; i < 7; i++) { c.beginPath(); c.ellipse(w * (.2 + .1 * i),h * (.78 + .05 * (i % 2)),22,16,i,0,7); c.fill(); }
    }),
    txt_agua:() => bebida('ÁGUA',['#e8f7ff','#7cc9f2'],'#0a4f91','#ffffff90'),
    txt_en1:() => bebida('ENERGY',['#101510','#0c2412'],'#7dff5c','#2f8f3c'),
    txt_en2:() => bebida('ENERGY',['#0b1430','#1b3f94'],'#e8f0ff','#d83a3a'),
    txt_en3:() => bebida('ENERGY',['#1a0909','#5a1010'],'#ffd34d','#a3231c'),
    txt_re1:() => bebida('COLA',['#c5161d','#8e0d13'],'#fff','#ffffff60'),
    txt_re2:() => bebida('LARANJA',['#ff9d1c','#e56400'],'#fff','#ffffff70'),
    txt_re3:() => bebida('GUARANÁ',['#1e8c3a','#0d5a22'],'#fff','#ffe36a90'),
    txt_pad:() => folha(1024,910,(c,w,h) => {
      c.fillStyle = '#101113';
      c.fillRect(0,0,w,h);
      c.strokeStyle = '#ffffff08';
      for (let i = -h; i < w; i += 7) { c.beginPath(); c.moveTo(i,0); c.lineTo(i + h,h); c.stroke(); }
      c.globalAlpha = .85;
      c.save(); c.translate(w * .70,h * .66); c.scale(.24,.24); garra(c,w,w,'#b5191c'); c.restore();
      texto(c,'FLICK',w * .06,h * .92,60,'#b5191c',FORTE,'left');
    }),
    legenda:() => folha(2048,Math.round(2048 / prop),(c,w,h) => {
      for (const [tecla,x,y,u] of legenda) {
        const px = tecla.length === 1 ? 62 : tecla.length < 4 ? 46 : 38;
        if (tecla === '') continue;
        if (u > 5) { texto(c,'///',x * w,(1 - y) * h,44); continue; }
        texto(c,tecla,x * w,(1 - y) * h,px,'#fff',TITULO);
      }
    }),
    // Painel do jogo sobre as telas da versão leve.
    interface:() => folha(1024,576,(c,w,h) => {
      c.scale(2,2); w /= 2; h /= 2;
      c.fillStyle = '#000a';
      c.beginPath(); c.arc(48,48,37,0,7); c.fill();
      c.strokeStyle = '#ffffff55'; c.lineWidth = 2; c.stroke();
      for (let i = 0; i < 5; i++) { c.fillStyle = i ? '#8cc4ff' : '#fff'; c.beginPath(); c.arc(48 + Math.cos(i * 1.7) * 6.5 * i,48 + Math.sin(i * 2.1) * 6 * i,3.4,0,7); c.fill(); }
      c.fillStyle = '#000b';
      c.fillRect(w / 2 - 63,6,126,23);
      texto(c,'7',w / 2 - 46,18,20,'#8cc4ff'); texto(c,'9',w / 2 + 46,18,20,'#f1c069'); texto(c,'1:12',w / 2,18,20);
      texto(c,'✚ 100',21,h - 17,24,'#fff',TITULO,'left'); texto(c,'24 / 90',w - 21,h - 17,24,'#fff',TITULO,'right');
      c.strokeStyle = '#5dff8f'; c.lineWidth = 2;
      for (const [x,y] of [[1,0],[-1,0],[0,1],[0,-1]]) { c.beginPath(); c.moveTo(w / 2 + x * 3,h / 2 + y * 3); c.lineTo(w / 2 + x * 9,h / 2 + y * 9); c.stroke(); }
    }),
    pcb:() => folha(1024,1024,(c,w,h) => {
      c.fillStyle = '#0e1114';
      c.fillRect(0,0,w,h);
      let s = 7;
      const r = () => (s = s * 16807 % 2147483647) / 2147483647;
      c.lineWidth = 2;
      for (let i = 0; i < 300; i++) {
        c.strokeStyle = r() < .12 ? '#3f5660' : '#1d252a';
        let x = r() * w, y = r() * h;
        c.beginPath();
        c.moveTo(x,y);
        for (let k = 0; k < 4; k++) {
          const d = 20 + r() * 90, a = Math.floor(r() * 8) * Math.PI / 4;
          x += Math.cos(a) * d;
          y += Math.sin(a) * d;
          c.lineTo(x,y);
        }
        c.stroke();
        c.fillStyle = '#59686f';
        c.beginPath();
        c.arc(x,y,3.4,0,7);
        c.fill();
      }
      c.strokeStyle = '#8d989e';
      c.lineWidth = 3;
      c.strokeRect(w * .54,h * .66,w * .16,h * .09);
      texto(c,'B760M  GAMING',w * .5,h * .955,34,'#7b878d');
    })
  };
  const pronto = {};
  return nome => pronto[nome] ??= lista[nome]?.();
}

// Tela de jogo: o mapa ao fundo e a interface por cima.
export function tela(imagem,semente) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 576;
  const c = canvas.getContext('2d');
  const textura = new CanvasTexture(canvas);
  textura.colorSpace = SRGBColorSpace;
  textura.anisotropy = 8;
  function desenha(t) {
    const w = 1024, h = 576, anda = .5 + .5 * Math.sin(t * .23 + semente * 2);
    const k = Math.max(w / imagem.width,h / imagem.height) * 1.16;
    const iw = imagem.width * k, ih = imagem.height * k;
    c.globalAlpha = 1;
    c.drawImage(imagem,-(iw - w) * anda,-(ih - h) * (.5 + .16 * Math.sin(t * .41)),iw,ih);
    const v = c.createLinearGradient(0,0,0,h);
    v.addColorStop(0,'#0007'); v.addColorStop(.2,'#0000'); v.addColorStop(.8,'#0000'); v.addColorStop(1,'#000a');
    c.fillStyle = v;
    c.fillRect(0,0,w,h);
    c.fillStyle = '#000a';
    c.beginPath(); c.arc(96,96,74,0,7); c.fill();
    c.strokeStyle = '#ffffff55'; c.lineWidth = 3; c.stroke();
    for (let i = 0; i < 5; i++) {
      c.fillStyle = i ? '#8cc4ff' : '#fff';
      c.beginPath();
      c.arc(96 + Math.cos(i * 1.7 + t * .3 + semente) * 13 * i,96 + Math.sin(i * 2.1 + t * .2) * 12 * i,6,0,7);
      c.fill();
    }
    const resto = 115 - Math.floor(t + semente * 17) % 110;
    c.fillStyle = '#000b';
    c.fillRect(w / 2 - 126,12,252,46);
    texto(c,String(7 + semente),w / 2 - 92,36,38,'#8cc4ff');
    texto(c,String(9 - semente),w / 2 + 92,36,38,'#f1c069');
    texto(c,Math.floor(resto / 60) + ':' + String(resto % 60).padStart(2,'0'),w / 2,36,38);
    texto(c,'✚ ' + (100 - semente * 9),42,h - 34,46,'#fff',TITULO,'left');
    texto(c,(30 - Math.floor(t * 1.3 + semente * 5) % 26) + ' / 90',w - 42,h - 34,46,'#fff',TITULO,'right');
    c.strokeStyle = '#5dff8f'; c.lineWidth = 3;
    for (const [x,y] of [[1,0],[-1,0],[0,1],[0,-1]]) { c.beginPath(); c.moveTo(w / 2 + x * 6,h / 2 + y * 6); c.lineTo(w / 2 + x * 17,h / 2 + y * 17); c.stroke(); }
    textura.needsUpdate = true;
  }
  desenha(semente * 9);
  return {textura,desenha};
}
