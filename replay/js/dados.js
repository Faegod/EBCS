// Leitura dos arquivos compactados do site: gzip e diferença entre vizinhos.
export async function gunzip(buffer) {
  const head = new Uint8Array(buffer, 0, 2);
  if (head[0] !== 31 || head[1] !== 139) return buffer; // o servidor já entregou aberto
  return new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
/** Baixa um arquivo avisando quantos bytes chegaram. */
export async function download(url, { signal, onBytes = () => {} } = {}) {
  const r = await fetch(url, { signal }); if (!r.ok) throw Error('Um arquivo do replay não foi encontrado. Tente de novo mais tarde.');
  const reader = r.body.getReader(), parts = []; let size = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); size += value.length; onBytes(value.length); }
  const out = new Uint8Array(size); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
  return out.buffer;
}
/** Desfaz a compactação feita por tools/replay-web. */
export class Streams {
  constructor(buffer, at = 0) { this.b = new Uint8Array(buffer); this.at = at; }
  wide(n, size, Type = Uint16Array) {
    const out = new Type(n * size), b = this.b; let o = this.at;
    for (let c = 0; c < size; c++, o += n * 2) for (let i = 0, v = 0; i < n; i++) { const z = b[o + i] | b[o + n + i] << 8; v += (z >>> 1) ^ -(z & 1); out[i * size + c] = v; }
    this.at = o; return out;
  }
  bytes(n, size, Type = Uint8Array) {
    const out = new Type(n * size), b = this.b; let o = this.at;
    for (let c = 0; c < size; c++, o += n) for (let i = 0, v = 0; i < n; i++) { v = v + b[o + i] & 255; out[i * size + c] = v; }
    this.at = o; return out;
  }
  index(n) {
    const out = new Uint32Array(n), b = this.b, o = this.at; let top = 0;
    for (let i = 0; i < n; i++) { const d = b[o + i] | b[o + n + i] << 8 | b[o + 2 * n + i] << 16; out[i] = top - d; if (!d) top++; }
    this.at = o + n * 3; return out;
  }
}
