import fs from 'node:fs';import path from 'node:path';import {pathToFileURL as u} from 'node:url';
// Lê do CS2 instalado as caminhadas e os gestos usados na chegada e na mesa, sem alterar nada na pasta do jogo.
// Uso: node exporta-gestos.mjs "D:\Replay CS2"
const D=path.join(path.resolve(process.argv[2]),'/');const {Vpk,CSGO}=await import(u(D+'tools/source2.mjs'));const {clip}=await import(u(D+'tools/extrair-agentes.mjs'));
const pak=new Vpk(path.join(CSGO,'pak01_dir.vpk')),dir=process.env.DADOS??'dados';fs.mkdirSync(dir,{recursive:true});
const quero=[...pak.files.keys()].filter(x=>/ui_anims\/(intro_anims\/ct\/ct_intro_v3_(deagle|p90)|mvp\/banner_celebrate0[13]|main_menu\/ct\/ct_main_menu_elite_(idle|shrug))\.vnmclip_c$/.test(x));
const chunks=[],out={};let size=0;
for(const f of quero){const c=clip(pak.read(f)),a=Float32Array.from(c.frames.flat(2)),b=Buffer.from(a.buffer);out[path.basename(f,'.vnmclip_c')]={n:c.frames.length,dur:c.duration,dados:[size,a.length,'Float32Array']};chunks.push(b);size+=b.length}
fs.writeFileSync(dir+'/c.bin',Buffer.concat(chunks));fs.writeFileSync(dir+'/c.json',JSON.stringify(out));console.log(Object.keys(out).join(' '),(size/1e6).toFixed(1)+' MB');
