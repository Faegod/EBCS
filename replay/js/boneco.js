// Jogadores: os agentes SAS (CT) e Phoenix (TR) do CS2, com o esqueleto, as animações e as armas do jogo.
import * as T from 'three';
import { Motion, Animator } from './animacao.js';
import { download, gunzip } from './dados.js';

const vs = `
in vec3 position; in vec3 normal; in vec2 uv; out vec3 vN, vP; out vec2 vUV;
#include <skinning_pars_vertex>
void main() {
  vec3 transformed = position, objectNormal = normal;
  #ifdef USE_SKINNING
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <skinning_vertex>
  #endif
  vec4 w = modelMatrix * vec4(transformed, 1.); vP = w.xyz; vN = mat3(modelMatrix) * objectNormal; vUV = uv; gl_Position = projectionMatrix * viewMatrix * w; }`;
const fs = `
precision highp float; in vec3 vN, vP; in vec2 vUV; layout(location = 0) out vec4 o;
uniform vec3 color, sunDir, rim; uniform float glow, alpha;
#ifdef MAP
uniform sampler2D map;
#endif
#ifdef AO
uniform sampler2D ao;
#endif
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vP); if (dot(n, v) < 0.) n = -n;
  vec3 c = color;
  #ifdef MAP
    c = pow(texture(map, vUV).rgb, vec3(1. / 2.2)) * 1.25 + .03;
  #endif
  #ifdef AO
    c *= mix(.45, 1., texture(ao, vUV).r);
  #endif
  float light = .5 + .16 * n.z + .5 * max(dot(n, sunDir), 0.);
  float edge = pow(1. - max(dot(n, v), 0.), 3.);
  c = c * light + rim * edge * .55;
  o = vec4(mix(c, vec3(1.), glow), alpha);
}`;
const flat = `precision highp float; uniform vec3 color; uniform float alpha; layout(location = 0) out vec4 o; void main() { o = vec4(color, alpha); }`;
const basicVs = `
in vec3 position;
#include <skinning_pars_vertex>
void main() {
  vec3 transformed = position;
  #ifdef USE_SKINNING
    #include <skinbase_vertex>
    #include <skinning_vertex>
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.);
}`;
const raw = (o) => new T.ShaderMaterial({ glslVersion: T.GLSL3, ...o, vertexShader: o.vertexShader.replace(/in vec3 position;|in vec3 normal;|in vec2 uv;/g, '') });

export const TEAM = { CT: new T.Color().setRGB(.40, .67, .95, T.LinearSRGBColorSpace), T: new T.Color().setRGB(.95, .67, .27, T.LinearSRGBColorSpace) };
const RIM = { CT: [.30, .55, .95], T: [.95, .60, .20] };

const both = async (name, small) => {
  const [json, bin, pics] = await Promise.all([fetch(`itens/${name}.json`).then(r => r.json()), download(`itens/${name}.bin`).then(gunzip), download(`itens/${name}.webp.bin`)]);
  const textures = await Promise.all(json.imagens.map(async ([at, size, w, h]) => {
    const k = small ? Math.min(1, 512 / Math.max(w, h)) : 1, image = await createImageBitmap(new Blob([new Uint8Array(pics, at, size)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(k < 1 && { resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k), resizeQuality: 'medium' }) });
    const t = new T.Texture(image); t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
  }));
  return [json.dados, bin, textures];
};
export class Kit {
  constructor() {
    this.sun = { value: new T.Vector3(0, 0, 1) };
    this.ball = new T.SphereGeometry(1, 20, 14); this.ring = new T.RingGeometry(15, 18, 40);
    this.weapons = new Map(); this.agents = {};
  }
  async load(small) {
    const [[list, bin, gunPics], [ag, ab, bodyPics]] = await Promise.all([both('armas', small), both('agentes', small)]);
    const attr = (g, k, view, n, Type = Float32Array, norm = false) => g.setAttribute(k, new T.BufferAttribute(new Type(view.buf, view.at[0], view.at[1] / Type.BYTES_PER_ELEMENT), n, norm));
    const geometry = (p, buf) => {
      const g = new T.BufferGeometry(); attr(g, 'position', { buf, at: p.pos }, 3); attr(g, 'normal', { buf, at: p.normal }, 3); attr(g, 'uv', { buf, at: p.uv }, 2);
      g.setIndex(new T.BufferAttribute(new Uint32Array(buf, p.index[0], p.index[1] / 4), 1)); return g;
    };
    for (const [name, parts] of Object.entries(list)) this.weapons.set(name, parts.filter(p => p.triangles).map(p => {
      const tex = gunPics[p.texture]; tex.colorSpace = T.SRGBColorSpace;
      return { g: geometry(p, bin), m: this.material([1, 1, 1], [.5, .55, .6], tex) };
    }));
    this.motion = new Motion(ag, ab);
    for (const [side, a] of Object.entries(ag.agents)) {
      const parts = a.parts.map(p => {
        const g = geometry(p, ab); attr(g, 'skinIndex', { buf: ab, at: p.joints }, 4, Uint8Array); attr(g, 'skinWeight', { buf: ab, at: p.weights }, 4, Uint8Array, true);
        const map = bodyPics[p.color]; map.colorSpace = T.SRGBColorSpace;
        return { g, map, ao: p.ao != null ? bodyPics[p.ao] : null };
      });
      this.agents[side] = { parts, rig: this.motion.rig(a, ab) };
    }
  }
  material(color, rim, map = null, ao = null) {
    return raw({ vertexShader: vs, fragmentShader: fs, transparent: true, defines: { ...(map && { MAP: 1 }), ...(ao && { AO: 1 }) },
      uniforms: { map: { value: map }, ao: { value: ao }, color: { value: new T.Vector3(...color) }, rim: { value: new T.Vector3(...rim) }, sunDir: this.sun, glow: { value: 0 }, alpha: { value: 1 } } });
  }
  weapon(name) {
    const g = new T.Group();
    for (const p of this.weapons.get(name) || []) { const m = new T.Mesh(p.g, p.m); m.renderOrder = 6; g.add(m); }
    return g;
  }
}
export function flatMaterial(color, alpha, extra = {}) {
  return raw({ vertexShader: basicVs, fragmentShader: flat, transparent: true, depthWrite: false, uniforms: { color: { value: color }, alpha: { value: alpha } }, ...extra });
}

const still = new T.Matrix4(), DEATHS = ['chest_a', 'chest_b', 'rknee_a', 'rknee_b'];
export class Figure {
  constructor(kit, side, seed = 0) {
    this.kit = kit; this.side = side; this.group = new T.Group(); this.group.rotation.order = 'ZYX';
    this.xray = flatMaterial(TEAM[side], .42, { depthFunc: T.GreaterDepth, stencilWrite: true, stencilRef: 1, stencilFunc: T.NotEqualStencilFunc, stencilZPass: T.ReplaceStencilOp });
    const { parts, rig } = kit.agents[side], bones = Array.from({ length: rig.count }, () => new T.Bone());
    this.anim = new Animator(kit.motion, rig, DEATHS[seed % DEATHS.length]);
    // As matrizes dos ossos são calculadas pelo Animator; o three.js só as envia para a placa de vídeo.
    this.skeleton = new T.Skeleton(bones, bones.map(() => still)); this.skeleton.computeBoneTexture();
    this.skeleton.update = function () { this.boneTexture.needsUpdate = true; };
    this.mats = []; this.ghosts = new T.Group(); this.group.add(this.ghosts);
    for (const p of parts) {
      const m = kit.material([1, 1, 1], RIM[side], p.map, p.ao); this.mats.push(m);
      for (const [mat, order, to] of [[m, 6, this.group], [this.xray, 5, this.ghosts]]) {
        const mesh = new T.SkinnedMesh(p.g, mat); mesh.bindMode = T.DetachedBindMode; mesh.bind(this.skeleton, still); mesh.frustumCulled = false; mesh.renderOrder = order; to.add(mesh);
      }
    }
    this.hand = new T.Group(); this.hand.matrixAutoUpdate = false; this.left = this.hand.clone(); this.group.add(this.hand, this.left); this.guns = new Map(); this.left.add(kit.weapon('elite_l'));
    this.ring = new T.Mesh(kit.ring, flatMaterial(TEAM[side], .75)); this.ring.position.z = 1.5; this.ring.renderOrder = 4; this.group.add(this.ring);
  }
  setWeapon(info) {
    const model = info?.kind === 'knife' ? (this.side === 'CT' ? 'knife_default_ct' : 'knife_default_t') : info?.model || '';
    if (model === this.model) return;
    this.model = model; this.anim.hold(info?.kind === 'knife' ? 'knife' : model, info?.kind);
    for (const g of this.guns.values()) g.visible = false;
    if (!model) return;
    if (!this.guns.has(model)) { const g = this.kit.weapon(model); this.guns.set(model, g); this.hand.add(g); }
    this.guns.get(model).visible = true;
  }
  update(s, t, { selected, xray, act }) {
    this.group.position.set(s.x, s.y, s.z); this.group.rotation.set(0, 0, s.yaw * Math.PI / 180);
    this.ghosts.visible = xray && s.alive;
    this.ring.visible = s.alive; this.ring.material.uniforms.alpha.value = selected ? 1 : .6; this.ring.scale.setScalar(selected ? 1.35 : 1);
    const glow = s.alive ? Math.min(.75, s.flash * .35) : 0;
    for (const m of this.mats) m.uniforms.glow.value = glow;
    this.hand.visible = s.alive && act?.[0] !== 'defuse'; this.left.visible = this.hand.visible && this.model === 'elite';
    this.anim.update(s, t, act, this.skeleton.boneMatrices, this.hand.matrix, this.left.matrix); this.hand.matrixWorldNeedsUpdate = this.left.matrixWorldNeedsUpdate = true;
  }
  dispose() { for (const m of [...this.mats, this.xray, this.ring.material]) m.dispose(); this.skeleton.dispose(); this.group.removeFromParent(); }
}
