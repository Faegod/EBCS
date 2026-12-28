"""Converte texturas e luz de um mapa do Replay CS2 para WebP, que abre também no celular.
Uso: python tools/replay-web/texturas.py "D:\\Replay CS2" de_dust2 pasta-de-saida
A pasta de saída já deve ter o mapa.json de geometria.mjs. Precisa de Pillow e Playwright com o Chrome."""
import base64
import io
import json
import struct
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

LIGHT = """async ({w, h, fmt, bytes, hdr, channel, out}) => {
  const c = new OffscreenCanvas(out, out), g = c.getContext('webgl2', {preserveDrawingBuffer: true, premultipliedAlpha: false});
  const bp = g.getExtension('EXT_texture_compression_bptc'), rg = g.getExtension('EXT_texture_compression_rgtc');
  const F = {bc6h: bp.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT, bc7: bp.COMPRESSED_RGBA_BPTC_UNORM_EXT, bc4: rg.COMPRESSED_RED_RGTC1_EXT, bc5: rg.COMPRESSED_RED_GREEN_RGTC2_EXT}[fmt];
  const data = Uint8Array.from(atob(bytes), x => x.charCodeAt(0));
  g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.compressedTexImage2D(g.TEXTURE_2D, 0, F, w, h, 0, data);
  for (const p of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, p, g.NEAREST);
  const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(o)); return o; };
  const p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, `#version 300 es
    void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(q, 0, 1); }`));
  // Os espaços vazios entre as ilhas de luz recebem a cor vizinha: sem isso aparecem riscos escuros nas emendas.
  g.attachShader(p, sh(g.FRAGMENT_SHADER, `#version 300 es
    precision highp float; precision highp int; uniform sampler2D t; out vec4 o;
    void main() {
      ivec2 k = textureSize(t, 0) / ${out}, at = ivec2(gl_FragCoord.x, ${out} - 1 - int(gl_FragCoord.y)) * k; vec3 sum = vec3(0); float n = 0.;
      for (int r = 0; r < 5 && n == 0.; r++) for (int y = -r * k.y; y < (r + 1) * k.y; y++) for (int x = -r * k.x; x < (r + 1) * k.x; x++) {
        vec4 c = texelFetch(t, clamp(at + ivec2(x, y), ivec2(0), textureSize(t, 0) - 1), 0); float w = ${hdr ? 'dot(c.rgb, vec3(1)) > 1e-4 ? 1. : 0.' : '1.'}; sum += c.rgb * w; n += w; ${hdr ? '' : 'if (r == 0) sum.rgb += 0.;'} }
      vec3 c = sum / max(n, 1.);
      ${hdr ? 'o = vec4(pow(c / (1. + c), vec3(1. / 2.2)), 1.);' : `o = vec4(vec3(c.${'rgba'[0]}), 1.);`.replace('c.r', 'c.' + channel)}
    }`));
  g.linkProgram(p); g.useProgram(p); g.viewport(0, 0, out, out); g.drawArrays(g.TRIANGLES, 0, 3);
  if (g.getError()) throw Error('webgl');
  const blob = await c.convertToBlob({type: 'image/webp', quality: hdr ? .9 : .8}), b = new Uint8Array(await blob.arrayBuffer());
  let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s);
}"""


def decode(fmt, w, h, raw):
    if fmt in ('rgba', 'bgra'):
        a = np.frombuffer(raw, np.uint8)[:w * h * 4].reshape(h, w, 4)
        return Image.fromarray(a[..., [2, 1, 0, 3]] if fmt == 'bgra' else a)
    four = {'bc1': b'DXT1', 'bc3': b'DXT5', 'bc7': b'DX10', 'bc4': b'ATI1'}[fmt]
    head = b'DDS ' + struct.pack('<7I', 124, 0x81007, h, w, len(raw), 0, 1) + b'\0' * 44 + struct.pack('<2I4s5I', 32, 4, four, 0, 0, 0, 0, 0) + struct.pack('<5I', 0x1000, 0, 0, 0, 0)
    if four == b'DX10':
        head += struct.pack('<5I', 98, 3, 0, 1, 0)
    im = Image.open(io.BytesIO(head + raw))
    return im.convert('L' if fmt == 'bc4' else 'RGBA')


def webp(im, limit, quality):
    if max(im.size) > limit:
        k = limit / max(im.size)
        im = im.resize((max(4, round(im.width * k)), max(4, round(im.height * k))), Image.LANCZOS)
    if im.mode == 'RGBA' and im.getextrema()[3][0] == 255:
        im = im.convert('RGB')
    out = io.BytesIO()
    im.save(out, 'WEBP', quality=quality, method=6, alpha_quality=80, exact=im.mode == 'RGBA')
    return im.size, out.getvalue()


def main(root, name, out):
    src, out = Path(root) / 'public/maps' / name, Path(out)
    meta, web = json.loads((src / 'map.json').read_text('utf8')), json.loads((out / 'mapa.json').read_text('utf8'))
    raw = (src / 'textures.bin').read_bytes()
    used = sorted({l['texture'] for m in web['materials'] if not m.get('color') for l in m['layers'][:3]})
    pack, items, where = bytearray(), [], {}
    def one(i):
        t = meta['textures'][i]
        at, size = t['mips'][0]
        return webp(decode(t['format'], t['width'], t['height'], raw[at:at + size]), 512, 72)
    with ThreadPoolExecutor(4) as pool:
        for i, (dim, data) in zip(used, pool.map(one, used)):
            where[i] = len(items)
            items.append([len(pack), len(data), *dim])
            pack += data
    for m in web['materials']:
        if not m.get('color'):
            m['layers'] = [{**l, 'texture': where[l['texture']]} for l in m['layers'][:3]]
    web['textures'] = items
    (out / 'texturas.bin').write_bytes(pack)
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome')
        page = b.new_page()
        for key, file in (('irradiance', 'luz'), ('shadow', 'sombra')):
            l = meta['light'][key]
            r = page.evaluate(LIGHT, dict(w=l['width'], h=l['height'], fmt=l['format'], hdr=key == 'irradiance', channel='rgba'[meta['sun']['channel'] % 4], out=2048,
                                          bytes=base64.b64encode((src / (key + '.bin')).read_bytes()).decode()))
            (out / (file + '.webp')).write_bytes(base64.b64decode(r))
        b.close()
    for l in web['radar']['levels']:
        im = Image.open(src / l['image']).convert('RGBA')
        l['image'] = l['image'].replace('.png', '.webp')
        im.save(out / l['image'], 'WEBP', quality=85, method=6)
    web['bytes'] = sum((out / f).stat().st_size for f in ('geometria.bin', 'texturas.bin', 'luz.webp', 'sombra.webp'))
    (out / 'mapa.json').write_text(json.dumps(web, separators=(',', ':'), ensure_ascii=False), 'utf8')
    print(name, len(items), 'texturas', {f.name: round(f.stat().st_size / 1e6, 2) for f in sorted(out.iterdir())}, 'total', round(sum(f.stat().st_size for f in out.iterdir()) / 1e6, 1), 'MB')


if __name__ == '__main__':
    main(*sys.argv[1:4])
