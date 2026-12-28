// Reduz a geometria das armas e separa as texturas das armas e dos agentes. Chamado por itens.py.
import fs from 'node:fs';
import path from 'node:path';
import { simplifier } from './geometria.mjs';

const [root, out] = process.argv.slice(2), S = await simplifier(root);
for (const kind of ['armas', 'agentes']) {
  const dir = path.join(root, 'public', kind), json = JSON.parse(fs.readFileSync(path.join(dir, kind + '.json'), 'utf8')), raw = fs.readFileSync(path.join(dir, kind + '.bin'));
  const parts = [], images = []; let size = 0, before = 0, after = 0;
  const add = b => { const at = size; b = Buffer.from(b.buffer, b.byteOffset, b.byteLength); parts.push(b, Buffer.alloc(-b.length & 7)); size += b.length + (-b.length & 7); return [at, b.length]; };
  const get = ([at, n], T) => new T(raw.buffer.slice(raw.byteOffset + at, raw.byteOffset + at + n)), copy = v => add(get(v, Uint8Array));
  const image = (t, limit) => { const [at, n] = t.mips[0]; images.push({ format: t.format, width: t.width, height: t.height, limit, data: raw.subarray(at, at + n).toString('base64') }); return images.length - 1; };
  if (kind === 'armas') for (const list of Object.values(json)) for (const p of list) {
    if (!p.triangles) { for (const k of ['pos', 'normal', 'uv', 'index']) p[k] = [0, 0]; p.texture = -1; continue; }
    const pos = get(p.pos, Float32Array), nor = get(p.normal, Float32Array), uv = get(p.uv, Float32Array), idx = get(p.index, Uint32Array), n = pos.length / 3, a = new Float32Array(n * 5);
    for (let i = 0; i < n; i++) { a.set(nor.subarray(i * 3, i * 3 + 3), i * 5); a.set(uv.subarray(i * 2, i * 2 + 2), i * 5 + 3); }
    const [r] = S.simplifyWithAttributes(idx, pos, 3, a, 5, [.05, .05, .05, 2, 2], null, 0, .035, ['ErrorAbsolute', 'Prune', 'Permissive']), seen = new Map(), use = [];
    for (const i of r) if (!seen.has(i)) { seen.set(i, use.length); use.push(i); }
    const pick = (src, k) => Float32Array.from(use.flatMap(i => [...src.subarray(i * k, i * k + k)]));
    before += idx.length / 3; after += r.length / 3;
    Object.assign(p, { vertices: use.length, triangles: r.length / 3, pos: add(pick(pos, 3)), normal: add(pick(nor, 3)), uv: add(pick(uv, 2)), index: add(Uint32Array.from(r, i => seen.get(i))), texture: image(p.texture, 512) });
  } else {
    for (const c of Object.values(json.clips)) { c.rot = copy(c.rot); c.pos = copy(c.pos); }
    for (const g of Object.values(json.agents)) { g.bind = copy(g.bind); for (const p of g.parts) { for (const k of ['pos', 'normal', 'uv', 'joints', 'weights', 'index']) p[k] = copy(p[k]); p.color = image(p.color, 1024); if (p.ao) p.ao = image(p.ao, 256); } }
  }
  fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, kind + '.bruto'), Buffer.concat(parts)); fs.writeFileSync(path.join(out, kind + '.json'), JSON.stringify({ dados: json, imagens: images }));
  console.log(kind, before, '->', after, (size / 1e6).toFixed(1) + ' MB sem texturas');
}
