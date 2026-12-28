// Reduz e compacta a geometria de um mapa extraído pelo Replay CS2 para o player do site.
// Uso: node tools/replay-web/geometria.mjs "D:\Replay CS2" de_dust2 pasta-de-saida [triângulos]
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

/** Diferença entre vizinhos, com o byte alto e o baixo em planos separados: o gzip rende bem mais. */
export function pack(a, size) {
  const n = a.length / size, wide = a.BYTES_PER_ELEMENT === 2, out = new Uint8Array(a.length * (wide ? 2 : 1));
  for (let c = 0, o = 0; c < size; c++, o += n * (wide ? 2 : 1)) for (let i = 0, last = 0; i < n; i++) {
    const v = a[i * size + c], d = v - last; last = v;
    if (wide) { const z = ((d << 16 >> 15) ^ (d << 16 >> 31)) & 65535; out[o + i] = z & 255; out[o + n + i] = z >> 8; } else out[o + i] = d & 255;
  }
  return out;
}
/** Índices contados a partir do maior já usado. */
export function packIndex(a) {
  const n = a.length, out = new Uint8Array(n * 3); let top = 0;
  for (let i = 0; i < n; i++) { const d = top - a[i]; if (d < 0 || d >= 1 << 24) throw Error('índice fora de ordem'); if (!d) top++; out[i] = d & 255; out[n + i] = d >> 8 & 255; out[2 * n + i] = d >> 16; }
  return out;
}
export async function simplifier(root) {
  const { MeshoptSimplifier: S } = await import(pathToFileURL(path.join(root, 'node_modules/three/examples/jsm/libs/meshopt_simplifier.module.js')));
  await S.ready; S.useExperimentalFeatures = true; return S;
}
async function main([root, map, out, want = '1200000']) {
  const S = await simplifier(root), dir = path.join(root, 'public/maps', map), meta = JSON.parse(fs.readFileSync(path.join(dir, 'map.json'), 'utf8'));
  const raw = fs.readFileSync(path.join(dir, 'geometry.bin')), v = meta.views, get = (T, i) => new T(raw.buffer, raw.byteOffset + v[i][0], v[i][1] / T.BYTES_PER_ELEMENT);
  const pos = get(Uint16Array, 0), nor = get(Int8Array, 1), tuv = get(Float32Array, 2), luv = get(Uint16Array, 3), tint = get(Uint8Array, 4), blend = get(Uint8Array, 5), index = get(Uint32Array, 6);
  const span = meta.max.map((m, i) => Math.max(1, m - meta.min[i])), local = new Int32Array(meta.vertices).fill(-1);
  const pieces = meta.materials.map(m => {
    const ids = [], idx = new Uint32Array(m.count);
    // Une vértices iguais, a menos de diferenças que não se veem. O original repete quase todos.
    const same = new Map(), touched = [];
    for (let i = 0; i < m.count; i++) {
      const g = index[m.start + i];
      if (local[g] < 0) {
        const f = (x, s) => Math.round(x * s), key = String.fromCharCode(pos[g * 4], pos[g * 4 + 1], pos[g * 4 + 2], (nor[g * 4] + 128 >> 4) | (nor[g * 4 + 1] + 128 >> 4) << 4 | (nor[g * 4 + 2] + 128 >> 4) << 8 | (nor[g * 4 + 3] > 63) << 12,
          f(tuv[g * 2], 256) & 65535, f(tuv[g * 2 + 1], 256) & 65535, nor[g * 4 + 3] > 63 ? luv[g * 2] >> 3 : 0, nor[g * 4 + 3] > 63 ? luv[g * 2 + 1] >> 3 : 0, blend[g * 4] >> 4 | (blend[g * 4 + 1] >> 4) << 4 | (tint[g * 4 + 1] >> 4) << 8);
        let l = same.get(key); if (l == null) { same.set(key, l = ids.length); ids.push(g); } local[g] = l; touched.push(g);
      }
      idx[i] = local[g];
    }
    for (const g of touched) local[g] = -1;
    const p = new Float32Array(ids.length * 3), A = 9, a = new Float32Array(ids.length * A);
    ids.forEach((g, i) => { for (let k = 0; k < 3; k++) { p[i * 3 + k] = pos[g * 4 + k] / 65535 * span[k]; a[i * A + k] = nor[g * 4 + k] / 127; }
      a[i * A + 3] = tuv[g * 2]; a[i * A + 4] = tuv[g * 2 + 1]; if (nor[g * 4 + 3] > 63) { a[i * A + 5] = luv[g * 2] / 65535; a[i * A + 6] = luv[g * 2 + 1] / 65535; } a[i * A + 7] = blend[g * 4] / 255; a[i * A + 8] = tint[g * 4 + 1] / 255; });
    return { m, ids, idx, p, a, A };
  });
  // Cada peça solta recebe uma perda proporcional ao seu tamanho. Chão e paredes já têm poucos triângulos e ficam intactos.
  const FOLHA = /foliage|leaves|leaf|fern|plant|grass|ivy|palm|vine|branch|frond|bush/i, STEP = [.3, .5, .8, 1.2, 1.8, 2.6, 3.8, 5.5, 8];
  // Longe ou acima de onde se joga, a perda pode ser maior.
  const spots = [...meta.places.map(p => p.at), ...meta.spawns.ct, ...meta.spawns.t].map(p => p.map((x, k) => x - meta.min[k]));
  const remote = e => { let d = 1e9, z = 0; for (const p of spots) { const x = Math.hypot(...[0, 1].map(k => Math.max(e.lo[k] - p[k], 0, p[k] - e.hi[k]))); if (x < d) { d = x; z = p[2]; } } return Math.min(3, 1 + Math.max(0, d - 650) / 600 + Math.max(0, e.lo[2] - z - 230) / 200); };
  for (const q of pieces) {
    const n = q.idx.length / 3, spot = new Map(), at = Int32Array.from(q.ids, g => { const key = pos[g * 4] * 4294967296 + pos[g * 4 + 1] * 65536 + pos[g * 4 + 2]; let x = spot.get(key); if (x == null) spot.set(key, x = spot.size); return x; });
    // Onde a luz ou a textura salta, a emenda precisa ficar: sem ela surgem listras.
    const first = new Int32Array(spot.size).fill(-1), seam = new Uint8Array(spot.size);
    at.forEach((x, i) => { if (first[x] < 0) return void (first[x] = i); const o = first[x], d = k => Math.abs(q.a[i * q.A + k] - q.a[o * q.A + k]); if (d(5) + d(6) > .0008 || d(3) + d(4) > .03) seam[x] = 2; });
    q.lock = Uint8Array.from(at, x => seam[x]);
    const up = Int32Array.from({ length: spot.size }, (_, i) => i), find = a => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
    for (let t = 0; t < n; t++) for (let c = 1; c < 3; c++) { const a = find(at[q.idx[t * 3]]), b = find(at[q.idx[t * 3 + c]]); if (a !== b) up[b] = a; }
    const parts = new Map(), p = q.p; q.leaf = FOLHA.test(q.m.name); q.big = new Map();
    for (let t = 0; t < n; t++) {
      const [a, b, c] = q.idx.subarray(t * 3, t * 3 + 3), root = find(at[a]); let e = parts.get(root); if (!e) parts.set(root, e = { t: [], area: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); e.t.push(t);
      const u = [0, 1, 2].map(k => p[b * 3 + k] - p[a * 3 + k]), w = [0, 1, 2].map(k => p[c * 3 + k] - p[a * 3 + k]); e.area += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
      for (const x of [a, b, c]) for (let k = 0; k < 3; k++) { e.lo[k] = Math.min(e.lo[k], p[x * 3 + k]); e.hi[k] = Math.max(e.hi[k], p[x * 3 + k]); }
    }
    q.parts = [...parts.values()].map(e => ({ ...e, far: remote(e), size: Math.hypot(...e.hi.map((x, k) => x - e.lo[k])), edge: Math.sqrt(e.area / e.t.length * 2.3) }));
    q.many = q.leaf && q.m.alphaTest && q.parts.length > 40;
  }
  // Quanto cada diferença vale em unidades do jogo: normal, textura, luz, mistura e cor.
  const W = [1.5, 1.5, 1.5, 20, 20, 1500, 1500, 2, 2];
  // O simplificador mede tudo em relação à maior dimensão do que recebe.
  const reduce = (q, idx, err) => {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of idx) for (let k = 0; k < 3; k++) { const x = q.p[i * 3 + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
    const extent = Math.max(...hi.map((x, k) => x - lo[k]), 1); return S.simplifyWithAttributes(idx, q.p, 3, q.a, q.A, W.map(w => w / extent), q.lock, 0, err, ['ErrorAbsolute', 'Permissive', 'Sparse'])[0];
  };
  const run = K => pieces.map(q => {
    const groups = new Map(), out = []; q.big.clear();
    q.parts.forEach((e, i) => {
      const F = K * e.far; if (e.size < 3 * F) return; // menor que uma bala
      let level = -1;
      if (q.many && e.size < 260 && e.t.length < 40 * K) { const skip = F < .9 ? 1 : F < 2.5 ? 2 : 3; if (i % skip) return; if (skip > 1) q.big.set(e, skip > 2 ? 1.6 : 1.3); }
      else if (e.edge < 12 && e.t.length > 8) { const err = Math.min(2.7 * e.far, F * Math.min(q.leaf ? 5 : 2.6, Math.max(.25, e.size * (q.leaf ? .06 : .035)))); level = Math.max(0, STEP.findLastIndex(x => x <= err)); }
      let g = groups.get(level); if (!g) groups.set(level, g = []); for (const t of e.t) g.push(q.idx[t * 3], q.idx[t * 3 + 1], q.idx[t * 3 + 2]);
    });
    for (const [level, g] of groups) { const idx = Uint32Array.from(g); out.push(level < 0 ? idx : reduce(q, idx, STEP[level])); }
    const r = new Uint32Array(out.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of out) { r.set(x, o); o += x.length; } r.big = new Map(q.big); return r;
  });
  // Procura a menor perda que cabe no limite de triângulos.
  let best = null; const size = r => r.reduce((n, x) => n + x.length / 3, 0);
  for (const err of [.6, 1, 1.5, 2.1]) { best = { err, r: run(err) }; best.n = size(best.r); if (process.env.VER) console.log(map, err, best.n); if (best.n <= +want) break; }
  // As folhas que ficam crescem em torno do próprio centro para a copa não ficar rala.
  const moved = new Map();
  best.r.forEach((r, k) => { const q = pieces[k]; for (const [e, f] of r.big) for (const t of e.t) for (let c = 0; c < 3; c++) { const l = q.idx[t * 3 + c], g = q.ids[l]; if (!moved.has(g)) moved.set(g, [0, 1, 2].map(x => { const mid = (e.lo[x] + e.hi[x]) / 2; return Math.min(65535, Math.max(0, Math.round((mid + (q.p[l * 3 + x] - mid) * f) / span[x] * 65535))); })); } });
  const nv = best.r.reduce((n, x) => n + new Set(x).size, 0), ni = best.r.reduce((n, x) => n + x.length, 0);
  const P = new Uint16Array(nv * 3), N = new Int8Array(nv * 4), U = new Uint16Array(nv * 2), L = new Uint16Array(nv * 2), C = new Uint8Array(nv * 3), B = new Uint8Array(nv * 2), I = new Uint32Array(ni);
  let base = 0, at = 0; const materials = [];
  best.r.forEach((idx, k) => {
    const { m, ids } = pieces[k], order = [], seen = new Map();
    for (const i of idx) if (!seen.has(i)) { seen.set(i, order.length); order.push(ids[i]); }
    if (!idx.length) return;
    const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity]; for (const g of order) for (let c = 0; c < 2; c++) { lo[c] = Math.min(lo[c], tuv[g * 2 + c]); hi[c] = Math.max(hi[c], tuv[g * 2 + c]); }
    const sp = lo.map((x, c) => Math.max(1e-6, hi[c] - x));
    order.forEach((g, i) => { const o = base + i; for (let c = 0; c < 3; c++) { P[o * 3 + c] = moved.get(g)?.[c] ?? pos[g * 4 + c]; C[o * 3 + c] = tint[g * 4 + c]; } for (let c = 0; c < 4; c++) N[o * 4 + c] = nor[g * 4 + c];
      for (let c = 0; c < 2; c++) { U[o * 2 + c] = Math.round((tuv[g * 2 + c] - lo[c]) / sp[c] * 65535); L[o * 2 + c] = luv[g * 2 + c]; B[o * 2 + c] = blend[g * 4 + c]; } });
    idx.forEach((i, j) => { I[at + j] = base + seen.get(i); });
    materials.push({ ...m, start: at, count: idx.length, first: base, verts: order.length, uv: [...lo, ...sp].map(x => +x.toPrecision(7)) });
    base += order.length; at += idx.length;
  });
  const parts = [pack(P, 3), pack(N, 4), pack(U, 2), pack(L, 2), pack(C, 3), pack(B, 2), packIndex(I)], zip = gzipSync(Buffer.concat(parts), { level: 9 });
  fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'geometria.bin'), zip);
  const { views, textures, format, light, ...rest } = meta;
  fs.writeFileSync(path.join(out, 'mapa.json'), JSON.stringify({ ...rest, format: 2, vertices: base, triangles: at / 3, materials }));
  console.log(map, 'perda', best.err, 'triângulos', meta.triangles, '->', at / 3, 'vértices', base, (zip.length / 1e6).toFixed(1) + ' MB');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
