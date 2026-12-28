// Carrega um mapa do CS2 na versão leve do site. Unidades e eixos iguais aos do jogo: Z para cima.
import * as T from 'three';
import { download, gunzip, Streams } from './dados.js';

const vertexShader = `
in vec4 pos; in vec4 nor; in vec2 tuv; in vec2 luv; in vec4 tint; in vec4 blend;
uniform vec3 lo, span; uniform vec2 lmScale;
out vec3 vW, vN; out vec2 vUV, vLM; out vec4 vTint, vBlend; out float vLit;
void main() {
  vec3 w = lo + pos.xyz * span;
  vW = w; vN = nor.xyz; vLit = nor.w; vUV = tuv; vLM = luv * lmScale; vTint = tint; vBlend = blend;
  vec4 v = viewMatrix * vec4(w, 1.);
#ifdef OVERLAY
  v.xyz *= 1. - 5. / max(20., length(v.xyz)); // pichações e placas ficam à frente da parede simplificada
#endif
  gl_Position = projectionMatrix * v;
}`;
const fragmentShader = `
precision highp float;
uniform sampler2D t0, t1, t2, irradiance, shadowMap;
uniform vec2 s0, s1, s2; uniform vec3 c0, c1, c2, sunDir, sunColor, sky; uniform vec4 flat4;
uniform float cut, exposure, alphaTest, opacity, focus; uniform vec3 focusAt; uniform bool useSky;
in vec3 vW, vN; in vec2 vUV, vLM; in vec4 vTint, vBlend; in float vLit;
layout(location = 0) out vec4 color;
vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
vec3 aces(vec3 x) { return clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() {
  if (vW.z > cut) discard;
  // Abre um túnel entre a câmera e o jogador seguido, com borda pontilhada.
  if (focus > 0. && vW.z > focusAt.z - 28.) {
    vec3 d = focusAt - cameraPosition; float L = length(d); vec3 u = d / L, q = vW - cameraPosition; float s = dot(q, u);
    if (s < L - 40.) {
      float edge = length(q - u * s) / (focus * (.3 + .7 * max(s, 0.) / L));
      float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      if (edge < .92 + .14 * noise) discard;
    }
  }
  #ifdef FLAT
    vec4 base = flat4;
  #else
    vec4 base = texture(t0, vUV * s0) * vec4(c0, 1.);
    #if LAYERS > 1
      vec4 b = texture(t1, vUV * s1) * vec4(c1, 1.);
      base = mix(base, b, smoothstep(.12, .88, vBlend.x));
    #endif
    #if LAYERS > 2
      vec4 b2 = texture(t2, vUV * s2) * vec4(c2, 1.);
      base = mix(base, b2, smoothstep(.12, .88, vBlend.y));
    #endif
  #endif
  if (base.a < alphaTest) discard;
  #ifndef NOTINT
    base.rgb *= toLinear(vTint.rgb);
  #endif
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  float ndl = max(dot(n, sunDir), 0.);
  vec3 light;
  if (vLit > .5) {
    vec3 e = min(pow(texture(irradiance, vLM).rgb, vec3(2.2)), .985), bounce = e / (1. - e);
    float sun = 1. - texture(shadowMap, vLM).r;
    light = bounce + sunColor * ndl * sun;
  } else light = sky * (.55 + .45 * n.z) + sunColor * ndl * .45;
  vec3 c = base.rgb * light * exposure;
  #ifdef GLOW
    c += base.rgb * .6;
  #endif
  // Realce discreto do recorte: evita o "buraco" nas paredes cortadas.
  if (!gl_FrontFacing && vW.z > cut - 400. && cut < 9000.) c = mix(c, vec3(.05, .06, .075), .75);
  color = vec4(aces(c), base.a * opacity);
  color.rgb = mix(color.rgb * 12.92, 1.055 * pow(color.rgb, vec3(1. / 2.4)) - .055, step(.0031308, color.rgb));
}`;

const metas = new Map();
/** Dados do mapa sem o cenário: bastam para a vista 2D. */
export async function mapMeta(name, signal) {
  if (!metas.has(name)) { const r = await fetch(`maps/${name}/mapa.json`, { signal }); if (!r.ok) throw Error('Este mapa ainda não está no site.'); metas.set(name, await r.json()); }
  return metas.get(name);
}
export async function loadMap(name, renderer, { signal, small = false, onProgress = () => {} } = {}) {
  const base = `maps/${name}/`, meta = await mapMeta(name, signal); let got = 0;
  const onBytes = n => { got += n; onProgress(Math.min(.8, got / meta.bytes * .8)); };
  const [geo, tex, luz, sombra] = await Promise.all(['geometria.bin', 'texturas.bin', 'luz.webp', 'sombra.webp'].map(f => download(base + f, { signal, onBytes })));
  const data = new Streams(await gunzip(geo)), nv = meta.vertices, pos = data.wide(nv, 3), nor = data.bytes(nv, 4, Int8Array), uv = data.wide(nv, 2), luv = data.wide(nv, 2), tint = data.bytes(nv, 3), blend = data.bytes(nv, 2);
  const tuv = new Float32Array(nv * 2); for (const m of meta.materials) for (let i = m.first; i < m.first + m.verts; i++) for (let c = 0; c < 2; c++) tuv[i * 2 + c] = m.uv[c] + uv[i * 2 + c] / 65535 * m.uv[c + 2];
  // Cada atributo ocupa múltiplos de 4 bytes: placas de celular são lentas fora disso.
  const wide = (a, n, Type) => { const o = new Type(nv * 4); for (let i = 0; i < nv; i++) for (let c = 0; c < n; c++) o[i * 4 + c] = a[i * n + c]; return o; };
  const attributes = { pos: new T.BufferAttribute(wide(pos, 3, Uint16Array), 4, true), nor: new T.BufferAttribute(nor, 4, true), tuv: new T.BufferAttribute(tuv, 2), luv: new T.BufferAttribute(luv, 2, true), tint: new T.BufferAttribute(wide(tint, 3, Uint8Array), 4, true), blend: new T.BufferAttribute(wide(blend, 2, Uint8Array), 4, true) };
  const index = new T.BufferAttribute(data.index(meta.triangles * 3), 1), free = function () { this.array = null; };
  for (const a of [...Object.values(attributes), index]) a.onUpload(free);
  const lo = new T.Vector3(...meta.min), span = new T.Vector3(...meta.max.map((m, i) => Math.max(1, m - meta.min[i])));
  const picture = async (bytes, opts, limit) => {
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...limit });
    signal?.throwIfAborted(); const t = new T.Texture(image); t.flipY = false; t.premultiplyAlpha = false; Object.assign(t, opts); t.needsUpdate = true; renderer.initTexture(t); image.close(); return t;
  };
  const textures = [], repeat = { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, colorSpace: T.SRGBColorSpace, minFilter: T.LinearMipmapLinearFilter, anisotropy: small ? 4 : 8 };
  const flat = { minFilter: T.LinearFilter, generateMipmaps: false };
  const irradiance = await picture(luz, flat), shadow = await picture(sombra, { ...flat, format: T.RedFormat, unpackAlignment: 1 });
  let next = 0; await Promise.all(Array.from({ length: 6 }, async () => { // seis por vez, para não estourar a memória
    while (next < meta.textures.length) { const i = next++, [at, size, w, h] = meta.textures[i], k = small ? Math.min(1, 256 / Math.max(w, h)) : 1;
      textures[i] = await picture(new Uint8Array(tex, at, size), repeat, k < 1 ? { resizeWidth: Math.max(1, Math.round(w * k)), resizeHeight: Math.max(1, Math.round(h * k)), resizeQuality: 'medium' } : {}); onProgress(.8 + .19 * next / meta.textures.length); }
  }));
  const lin = c => new T.Vector3(...c.map(x => (x / 255) ** 2.2));
  const [pitch, yaw] = meta.sun.angles.map(a => a * Math.PI / 180);
  const sunDir = new T.Vector3(-Math.cos(pitch) * Math.cos(yaw), -Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch));
  const shared = {
    lo: { value: lo }, span: { value: span }, lmScale: { value: new T.Vector2(...meta.lightmapScale) },
    irradiance: { value: irradiance }, shadowMap: { value: shadow }, sunDir: { value: sunDir },
    sunColor: { value: lin(meta.sun.color).multiplyScalar(meta.sun.brightness) },
    sky: { value: lin(meta.sun.sky).multiplyScalar(meta.sun.skyIntensity * .8) },
    cut: { value: 1e5 }, exposure: { value: .5 }, focus: { value: 0 }, focusAt: { value: new T.Vector3() }
  };
  const group = new T.Group(), v2 = a => new T.Vector2(...a), v3 = a => new T.Vector3(...a);
  for (const m of meta.materials) {
    const g = new T.BufferGeometry();
    for (const [k, a] of Object.entries(attributes)) g.setAttribute(k, a);
    g.setIndex(index); g.setDrawRange(m.start, m.count);
    g.boundingSphere = new T.Sphere(lo.clone().addScaledVector(span, .5), span.length());
    const u = { ...shared, alphaTest: { value: m.alphaTest ?? (m.translucent ? .02 : 0) }, opacity: { value: 1 } };
    const defines = {};
    if (m.color) { defines.FLAT = 1; u.flat4 = { value: new T.Vector4(...m.color) }; }
    else {
      defines.LAYERS = Math.min(3, m.layers.length);
      m.layers.slice(0, 3).forEach((l, i) => { u['t' + i] = { value: textures[l.texture] }; u['s' + i] = { value: v2(l.scale) }; u['c' + i] = { value: v3(l.tint) }; });
    }
    if (m.noTint) defines.NOTINT = 1; if (m.overlay) defines.OVERLAY = 1;
    if (m.glow) defines.GLOW = 1;
    const seeThrough = !!(m.translucent || m.color);
    const mat = new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader, fragmentShader, uniforms: u, defines,
      side: T.DoubleSide, transparent: seeThrough, depthWrite: !seeThrough,
      polygonOffset: !!m.overlay, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    if (m.overlay === 2) mat.blending = T.MultiplyBlending, mat.premultipliedAlpha = true;
    const mesh = new T.Mesh(g, mat);
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = seeThrough ? (m.overlay ? 1 : 2) : 0;
    mesh.name = m.name; mesh.userData = m;
    group.add(mesh);
  }
  onProgress(1);
  return { name, meta, group, uniforms: shared, sunDir,
    setCut(z) { shared.cut.value = z; },
    dispose() {
      for (const m of group.children) { m.geometry.dispose(); m.material.dispose(); }
      for (const t of [...textures, irradiance, shadow]) t.dispose();
    } };
}
