// Fumaça, fogo, explosões, clarões, trajetórias, tiros e bomba.
import * as T from 'three';
import { flatMaterial, TEAM } from './boneco.js';

/** Textura de nuvem gerada aqui mesmo: ruído suave em quatro escalas. */
function puffTexture() {
  const n = 128, d = new Uint8Array(n * n * 4);
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let f = 0; for (let o = 0, a = .5, s = 5; o < 4; o++, a /= 2, s *= 2) f += a * noise(x / n * s + o * 17, y / n * s + o * 9);
    const r = Math.hypot(x / n - .5, y / n - .5) * 2, soft = Math.max(0, 1 - r) ** .8, i = (y * n + x) * 4;
    d[i] = f * 255; d[i + 1] = Math.min(255, Math.max(0, soft * 1.7 - (1 - f) * .75) * 255); d[i + 3] = 255;
  }
  const t = new T.DataTexture(d, n, n); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
const vs = `
in vec4 off; in vec2 rnd; uniform vec3 at; uniform float grow, time, size, rise; out vec2 vC, vQ; out float vH, vSeed;
void main() {
  float a = rnd.x * 6.283 + time * (rnd.y - .5) * .25, ph = fract(time * (.7 + rnd.y) + rnd.x);
  vec3 c = at + off.xyz * grow; float s = off.w * size * (rise > 0. ? (1. - ph * .75) : mix(.4, 1., grow));
  c.z += rise * ph;
  vec4 v = viewMatrix * vec4(c, 1.);
  vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy;
  v.xy += (rise > 0. ? position.xy * vec2(.7, 1.3) : position.xy) * s;
  vC = (rise > 0. ? q : q) + .5; vQ = position.xy; vH = off.z; vSeed = rise > 0. ? ph : rnd.y;
  gl_Position = projectionMatrix * v;
}`;
const smokeFs = `
precision highp float; uniform sampler2D puff; uniform vec3 tint; uniform float alpha; in vec2 vC, vQ; in float vH, vSeed; layout(location = 0) out vec4 o;
void main() { vec2 p = texture(puff, vC).rg; float h = clamp(vH / 120. + vQ.y * .5, 0., 1.); vec3 c = mix(vec3(.47, .49, .52), vec3(.86, .87, .87), h) * (.86 + .22 * p.r) * mix(vec3(1.), tint, .13); o = vec4(c, p.g * alpha); }`;
const fireFs = `
precision highp float; uniform sampler2D puff; uniform float alpha; in vec2 vC, vQ; in float vSeed; layout(location = 0) out vec4 o;
void main() { vec2 p = texture(puff, vC).rg; float r = length(vQ * vec2(1.5, 1.)) * 2.; float f = max(0., 1. - r) * (.6 + p.r); vec3 c = mix(vec3(1., .82, .32), vec3(.95, .26, .04), clamp(vSeed + r * .5, 0., 1.)); o = vec4(c * f * alpha * (1. - vSeed * .6), 1.); }`;

function rng(seed) { let s = seed * 9301 + 49297 >>> 0; return () => ((s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 >>> 0) / 4294967296); }
const quad = new T.PlaneGeometry(1, 1);

export class Effects {
  constructor(scene, kit) {
    this.root = new T.Group(); scene.add(this.root); this.scene = scene;
    this.puff = puffTexture(); this.ball = kit.ball;
    this.shots = []; this.items = [];
    this.tracerGeo = new T.CylinderGeometry(.35, .35, 1, 5).rotateX(Math.PI / 2);
    this.flashTex = this.puff;
    this.bomb = new T.Group(); this.bomb.add(kit.weapon('c4')); this.bomb.scale.setScalar(1.5);
    this.bombLight = new T.Mesh(kit.ball, flatMaterial(new T.Color(1, .15, .08), .9)); this.bombLight.position.z = 4; this.bombLight.renderOrder = 7;
    this.bombRing = new T.Mesh(new T.RingGeometry(22, 25, 48), flatMaterial(new T.Color(1, .25, .15), .8)); this.bombRing.renderOrder = 4;
    this.bomb.add(this.bombLight, this.bombRing); scene.add(this.bomb);
    this.blast = this.burst(new T.Color(1, .62, .25)); scene.add(this.blast);
    this.blast.visible = this.bomb.visible = false;
  }
  burst(color) { const m = new T.Mesh(this.ball, flatMaterial(color, .8, { blending: T.AdditiveBlending })); m.renderOrder = 9; return m; }
  cloud(count, seed, place, uniforms, fragmentShader, extra) {
    const g = new T.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position);
    const off = new Float32Array(count * 4), rnd = new Float32Array(count * 2), r = rng(seed);
    for (let i = 0; i < count; i++) { off.set(place(r, i), i * 4); rnd.set([r(), r()], i * 2); }
    g.setAttribute('off', new T.InstancedBufferAttribute(off, 4)); g.setAttribute('rnd', new T.InstancedBufferAttribute(rnd, 2)); g.instanceCount = count;
    const m = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: vs, fragmentShader, transparent: true, depthWrite: false, ...extra,
      uniforms: { puff: { value: this.puff }, at: { value: new T.Vector3() }, grow: { value: 1 }, time: { value: 0 }, size: { value: 1 }, rise: { value: 0 }, alpha: { value: 1 }, ...uniforms } }));
    m.frustumCulled = false; m.renderOrder = 8; return m;
  }
  clear() {
    for (const i of this.items) for (const o of i.objects) { o.removeFromParent(); if (o.geometry !== this.ball) o.geometry.dispose(); o.material.dispose(); }
    for (const s of this.shots) { s.mesh.removeFromParent(); s.mesh.material.dispose(); s.spark.removeFromParent(); s.spark.material.dispose(); }
    this.items = []; this.shots = []; this.round = null;
  }
  setRound(replay, r) {
    this.clear(); this.round = r;
    r.grenades.forEach((g, n) => {
      const team = TEAM[r.side[g.p] || 'T'], item = { g, objects: [] }, add = o => { this.root.add(o); item.objects.push(o); o.visible = false; return o; };
      if (g.path.length > 1) {
        const pts = new Float32Array(g.path.flatMap(p => p.slice(1)));
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pts, 3));
        item.trail = add(new T.Line(geo, flatMaterial(team, .9))); item.trail.frustumCulled = false; item.trail.renderOrder = 7;
        item.head = add(new T.Mesh(this.ball, flatMaterial(new T.Color(1, 1, 1), 1))); item.head.scale.setScalar(4); item.head.renderOrder = 7;
      }
      if (!g.at) { this.items.push(item); return; }
      if (g.kind === 'smoke') {
        item.area = add(this.cloud(70, n + 1, r => { const a = r() * 6.283, z = r(), rad = Math.sqrt(r()) * Math.sqrt(1 - z * z * .75) * 112; return [Math.cos(a) * rad, Math.sin(a) * rad, 22 + z * 98, 92 + r() * 40]; }, { tint: { value: team } }, smokeFs));
      } else if (g.kind === 'fire') {
        item.area = add(this.cloud(90, n + 1, r => { const a = r() * 6.283, rad = Math.sqrt(r()) * 135; return [Math.cos(a) * rad, Math.sin(a) * rad, 12, 34 + r() * 26]; }, { rise: { value: 34 } }, fireFs, { blending: T.AdditiveBlending }));
        item.ground = add(new T.Mesh(new T.CircleGeometry(140, 40), flatMaterial(new T.Color(1, .36, .06), .3, { blending: T.AdditiveBlending }))); item.ground.position.set(g.at[0], g.at[1], g.at[2] + 3); item.ground.renderOrder = 4;
      } else if (g.kind === 'he' || g.kind === 'flash') { item.burst = add(this.burst(g.kind === 'he' ? new T.Color(1, .55, .2) : new T.Color(1, 1, 1))); item.burst.position.set(...g.at); }
      if (item.area) item.area.material.uniforms.at.value.set(...g.at);
      this.items.push(item);
    });
    // Tiro que acertou termina no alvo; os demais seguem a mira e param na parede.
    const hits = new Map(); for (const h of r.hurts) hits.set(h[1] + '|' + h[0].toFixed(2), h[2]);
    const hot = new T.Color(1, .86, .55);
    for (const [t, p] of r.shots) {
      const s = replay.at(r, p, t), rad = Math.PI / 180, cp = Math.cos(s.pitch * rad);
      const from = new T.Vector3(s.x, s.y, s.z + 64 - 18 * s.duck), dir = new T.Vector3(cp * Math.cos(s.yaw * rad), cp * Math.sin(s.yaw * rad), -Math.sin(s.pitch * rad));
      const v = hits.get(p + '|' + t.toFixed(2)); let len = 1500;
      if (v != null) { const e = replay.at(r, v, t); const to = new T.Vector3(e.x, e.y, e.z + 50 - 15 * e.duck); dir.subVectors(to, from); len = dir.length(); dir.normalize(); }
      from.addScaledVector(dir, 34).z -= 4; len = Math.max(10, len - 34);
      const mesh = new T.Mesh(this.tracerGeo, flatMaterial(hot, .8, { blending: T.AdditiveBlending })); mesh.renderOrder = 7;
      mesh.position.copy(from).addScaledVector(dir, len / 2); mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), dir); mesh.scale.set(1, 1, len); mesh.visible = false;
      const spark = this.burst(hot); spark.position.copy(from); spark.visible = false;
      this.root.add(mesh, spark); this.shots.push({ t, p, mesh, spark });
    }
  }
  update(t, bomb, { trails, hideOwner, watch }) {
    for (const i of this.items) {
      const g = i.g, start = g.path[0]?.[0] ?? g.land, end = g.land ?? g.path.at(-1)?.[0] ?? start, age = g.land == null ? -1 : t - g.land;
      if (i.trail) {
        const flying = t >= start && t < end; let n = 0; while (n < g.path.length && g.path[n][0] <= t) n++;
        i.trail.visible = trails && t >= start && t < end + 2.5 && n > 1; i.trail.geometry.setDrawRange(0, n);
        i.trail.material.uniforms.alpha.value = flying ? .9 : Math.max(0, .9 * (1 - (t - end) / 2.5));
        i.head.visible = flying && n > 0;
        if (i.head.visible) { const a = g.path[n - 1], b = g.path[Math.min(n, g.path.length - 1)], k = b[0] > a[0] ? (t - a[0]) / (b[0] - a[0]) : 0; i.head.position.set(a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k); }
      }
      if (i.area) {
        const gone = g.gone ?? g.land + (g.kind === 'smoke' ? 22 : 7), on = age >= 0 && t < gone;
        i.area.visible = on; if (i.ground) i.ground.visible = on;
        if (on) {
          const u = i.area.material.uniforms, fade = Math.min(1, (gone - t) / (g.kind === 'smoke' ? 2 : .5));
          u.time.value = t; u.grow.value = 1 - (1 - Math.min(1, age / (g.kind === 'smoke' ? .8 : 1))) ** 3; u.alpha.value = (g.kind === 'smoke' ? .8 : .95) * fade;
          // Quem você segue continua visível dentro da própria fumaça.
          if (watch && g.kind === 'smoke') { const d = Math.hypot(watch.x - g.at[0], watch.y - g.at[1], watch.z - g.at[2]); u.alpha.value *= .22 + .78 * Math.min(1, Math.max(0, (d - 170) / 90)); }
          if (i.ground) { i.ground.scale.setScalar(u.grow.value); i.ground.material.uniforms.alpha.value = .28 * fade * (.85 + .15 * Math.sin(t * 17)); }
        }
      }
      if (i.burst) { const life = g.kind === 'he' ? .4 : .28; i.burst.visible = age >= 0 && age < life; if (i.burst.visible) { const k = age / life; i.burst.scale.setScalar(g.kind === 'he' ? 30 + 150 * Math.sqrt(k) : 20 + 90 * Math.sqrt(k)); i.burst.material.uniforms.alpha.value = (1 - k) * .8; } }
    }
    for (const s of this.shots) {
      const a = t - s.t, on = a >= 0 && a < .11;
      s.mesh.visible = on; if (on) s.mesh.material.uniforms.alpha.value = .75 * (1 - a / .11);
      s.spark.visible = a >= 0 && a < .05 && s.p !== hideOwner; if (s.spark.visible) s.spark.scale.setScalar(5);
    }
    const on = bomb.pos && (bomb.mode === 'dropped' || bomb.mode === 'planted' || bomb.mode === 'defused');
    this.bomb.visible = !!on;
    if (on) {
      this.bomb.position.set(bomb.pos[0], bomb.pos[1], bomb.pos[2] + 3);
      const beat = bomb.mode === 'planted' ? Math.max(.12, bomb.left / 40) : 1, blink = bomb.mode === 'planted' && (t - bomb.since) % beat < .09;
      this.bombLight.visible = blink; this.bombLight.scale.setScalar(3);
      const c = this.bombRing.material.uniforms; c.color.value.set(...(bomb.mode === 'defused' ? [.4, .67, .95] : bomb.mode === 'planted' ? [1, .28, .17] : [.95, .67, .27])); this.bombRing.scale.setScalar(blink ? 1.12 : 1);
    }
    const k = bomb.mode === 'exploded' && bomb.pos ? (t - bomb.at) / 1.6 : -1; this.blast.visible = k >= 0 && k < 1;
    if (this.blast.visible) { this.blast.position.set(...bomb.pos); this.blast.scale.setScalar(80 + 900 * Math.sqrt(k)); this.blast.material.uniforms.alpha.value = (1 - k) * .85; }
  }
  dispose() { this.clear(); this.root.removeFromParent(); this.bomb.removeFromParent(); this.blast.removeFromParent(); this.puff.dispose(); }
}
