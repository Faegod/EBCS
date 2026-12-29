// Baixa e abre o arquivo do modelo. Roda num worker para a página não travar enquanto carrega.
export async function abre(endereco) {
  const resposta = await fetch(endereco);
  if (!resposta.ok) throw Error('modelo ' + resposta.status);
  let dados = await resposta.arrayBuffer();
  if (new Uint8Array(dados,0,2)[0] === 0x1f) {
    dados = await new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const n = new Uint32Array(dados,0,1)[0];
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(dados,4,n)));
  const base = 4 + n;
  for (const p of info.pecas) {
    const q = new Uint16Array(dados,base + p.P,p.v * 4), pos = p.pos = new Float32Array(p.v * 3);
    const nb = new Int8Array(dados,base + p.N,p.v * 4), nor = p.nor = new Int8Array(p.v * 4), ao = p.ao = new Uint8Array(p.v);
    for (let i = 0; i < p.v; i++) {
      for (let k = 0; k < 3; k++) {
        pos[i * 3 + k] = p.lo[k] + q[i * 4 + k] / 65535 * p.e[k];
        nor[i * 4 + k] = nb[i * 4 + k];
      }
      ao[i] = nb[i * 4 + 3];                       // o mesmo byte, lido sem sinal
    }
    const uv = p.uv = new Float32Array(p.v * 2);
    if (p.ul) {
      const u = new Uint16Array(dados,base + p.U,p.v * 2);
      for (let i = 0; i < p.v; i++) for (let k = 0; k < 2; k++) uv[i * 2 + k] = p.ul[k] + u[i * 2 + k] / 65535 * p.ul[k + 2];
    }
    const I = p.v < 65536 ? Uint16Array : Uint32Array;
    p.idx = new I(new I(dados,base + p.I,p.i));
  }
  return info;
}

if (typeof document === 'undefined') {
  onmessage = async e => {
    try {
      const info = await abre(e.data);
      postMessage({info},info.pecas.flatMap(p => [p.pos,p.nor,p.ao,p.uv,p.idx].map(a => a.buffer)));
    } catch (erro) { postMessage({erro:String(erro)}); }
  };
}
