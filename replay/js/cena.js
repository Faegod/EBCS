// Cena 3D: mapa, jogadores, efeitos e câmeras.
import * as T from 'three';
import { loadMap } from './mapa.js';
import { Kit, Figure, TEAM } from './boneco.js';
import { Effects } from './efeitos.js';
import { weaponInfo } from './replay.js';
import { gestures } from './gestos.js';

const rad = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export class Scene3D {
  constructor(canvas, labels, small) {
    this.small = small; this.sharp = small ? 1.5 : 1.75; this.slow = 0; this.canvas = canvas; this.labels = labels;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = T.LinearSRGBColorSpace; // os materiais já saem prontos para a tela
    this.sky = new T.Color().setRGB(.55, .66, .76, T.LinearSRGBColorSpace); this.dark = new T.Color().setRGB(.105, .122, .137, T.LinearSRGBColorSpace);
    this.scene = new T.Scene(); this.camera = new T.PerspectiveCamera(55, 1, 3, 24000); this.camera.up.set(0, 0, 1);
    this.kit = new Kit(); this.kitReady = this.kit.load(small); this.kitReady.catch(() => {});
    this.orbit = { x: 0, y: 0, z: 0, yaw: 90, pitch: 55, dist: 3000 }; this.goal = { ...this.orbit };
    this.mode = 'livre'; this.selected = null; this.keys = new Set(); this.figures = []; this.states = [];
    this.options = { names: true, xray: true, trails: true, see: true };
    this.view = new T.Group(); this.view.scale.setScalar(.6); this.scene.add(this.view); this.viewGuns = new Map(); this.dirty = true;
    this.bind();
  }
  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio || 1, this.sharp);
    if (this.w !== w || this.h !== h || this.ratio !== ratio) { this.w = w; this.h = h; this.ratio = ratio; this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.dirty = true; }
  }
  async setMap(name, opts) {

    this.clearReplay(); if (this.map) { this.scene.remove(this.map.group); this.map.dispose(); this.map = null; }
    const [map] = await Promise.all([loadMap(name, this.renderer, { ...opts, small: this.small }), this.kitReady]);
    if (opts?.signal?.aborted) { map.dispose(); opts.signal.throwIfAborted(); }
    this.map = map; this.scene.add(map.group); this.kit.sun.value.copy(map.sunDir);
    this.overview(true); this.dirty = true;
  }
  /** Vista geral enquadrando a área de jogo do radar. */
  overview(jump) {
    const m = this.map.meta, pts = [...m.spawns.ct, ...m.spawns.t, ...m.sites.map(s => s.at)], mid = i => (Math.min(...pts.map(p => p[i])) + Math.max(...pts.map(p => p[i]))) / 2;
    const wide = Math.max(...[0, 1].map(i => Math.max(...pts.map(p => p[i])) - Math.min(...pts.map(p => p[i]))));
    const z = m.spawns.ct[0]?.[2] ?? 0;
    this.goal = { x: mid(0), y: mid(1), z, yaw: -90, pitch: 58, dist: clamp(wide * 1.05, 2400, 5200) };
    if (jump) this.orbit = { ...this.goal }; this.dirty = true;
  }
  clearReplay() { for (const f of this.figures) f?.dispose(); this.figures = []; this.fx?.dispose(); this.fx = null; this.replay = this.round = null; this.labels.replaceChildren(); this.tags = []; this.selected = null; this.view.visible = false; }
  setReplay(replay) { this.clearReplay(); this.replay = replay; this.fx = new Effects(this.scene, this.kit); this.states = replay.players.map(() => ({})); }
  setRound(r) {
    for (const f of this.figures) f?.dispose();
    this.round = r; this.labels.replaceChildren(); this.tags = [];
    this.figures = this.replay.players.map((p, i) => {
      if (!r.side[i]) return null;
      const f = new Figure(this.kit, r.side[i], i + r.sample); this.scene.add(f.group);
      const el = document.createElement('div'); el.className = 'tag ' + r.side[i].toLowerCase();
      const b = document.createElement('b'), bar = document.createElement('i'); b.textContent = p.name; el.append(b, bar); this.labels.append(el); this.tags[i] = { el, bar };
      return f;
    });
    this.fx.setRound(this.replay, r); this.dirty = true;
  }
  setMode(mode) {
    this.mode = mode;
    if (mode !== 'livre' && mode !== 'olhos' && this.goal.dist > 900) Object.assign(this.goal, { dist: 420, pitch: 32 });
    this.dirty = true;
  }
  /** Põe a câmera atrás do jogador, girando pelo caminho mais curto. */
  behind(yaw) { const want = yaw + 180 + 22; this.goal.yaw = this.orbit.yaw + ((want - this.orbit.yaw) % 360 + 540) % 360 - 180; }
  select(p) { this.selected = p; this.dirty = true; }
  bind() {
    const c = this.canvas; c.addEventListener('contextmenu', e => e.preventDefault()); c.addEventListener('pointerdown', () => c.focus({ preventScroll: true }));
    const slide = (dx, dy) => { const g = this.goal; if (this.mode !== 'livre') this.onfree?.(); const k = g.dist / this.h * 1.1, a = g.yaw * rad; g.x += (-Math.sin(a) * -dx + Math.cos(a) * dy) * k; g.y += (Math.cos(a) * -dx + Math.sin(a) * dy) * k; };
    gestures(c, {
      drag: (dx, dy, button, e) => { if (this.mode === 'olhos') return; const g = this.goal; if (button === 0 && !e.shiftKey) { g.yaw -= dx * .28; g.pitch = clamp(g.pitch + dy * .25, -8, 89); } else slide(dx, dy); this.dirty = true; },
      pinch: (k, x, y, dx, dy) => { if (this.mode === 'olhos') return; this.goal.dist = clamp(this.goal.dist / k, 70, 9000); if (this.mode === 'livre') slide(dx, dy); this.dirty = true; },
      tap: e => this.pick(e)
    });
    c.addEventListener('wheel', e => { e.preventDefault(); this.goal.dist = clamp(this.goal.dist * Math.exp(clamp(e.deltaY, -240, 240) * .0011), 70, 9000); this.dirty = true; }, { passive: false });
  }
  pick(e) {
    if (!this.round) return;
    const b = this.canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = 34, who = null;
    this.tags.forEach((t, i) => { if (t?.sx == null || !this.states[i].alive) return; const d = Math.hypot(t.bx - x, t.by - y); if (d < best) { best = d; who = i; } });
    if (who != null) this.onpick?.(who);
  }
  move(dt) {
    if (!this.keys.size || this.mode === 'olhos') return;
    const g = this.goal, k = this.keys, v = clamp(g.dist, 300, 3000) * dt * 1.1, a = g.yaw * rad, f = (k.has('w') ? 1 : 0) - (k.has('s') ? 1 : 0), s = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0), u = (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0);
    if (!f && !s && !u) return;
    if (this.mode !== 'livre') this.onfree?.();
    g.x += (-Math.cos(a) * f - Math.sin(a) * s) * v; g.y += (-Math.sin(a) * f + Math.cos(a) * s) * v; g.z += u * v * .6; this.dirty = true;
  }
  frame(t, dt, playing) {
    this.resize(); if (!this.map || !this.w) return false;
    // Aparelho sem fôlego: reduz a nitidez aos poucos em vez de travar.
    if (playing) { const now = performance.now(), gap = now - (this.last || now); this.last = now; if (gap < 250) this.slow = this.slow * .97 + gap * .03; if (this.slow > 27 && this.sharp > .75) { this.sharp = Math.max(.75, Math.min(this.sharp, devicePixelRatio || 1) * .85); this.slow = 18; } } else this.last = 0;
    this.move(dt);
    const g = this.goal, o = this.orbit, cam = this.camera, first = this.mode === 'olhos', p = this.selected, s = p != null && this.round ? this.states[p] : null;
    if (this.round) for (let i = 0; i < this.states.length; i++) if (this.figures[i]) this.replay.at(this.round, i, t, this.states[i]);
    const follow = s?.present && this.mode !== 'livre' && (s.alive || s.dead >= 0);
    if (follow) { g.x = s.x; g.y = s.y; g.z = s.z + 46; }
    let still = true;
    const ease = 1 - Math.exp(-dt * 11), quick = follow && Math.hypot(g.x - o.x, g.y - o.y) < 260 ? 1 - Math.exp(-dt * 22) : ease;
    for (const k in g) { const d = g[k] - o[k]; if (Math.abs(d) > .02) { still = false; o[k] += d * (k === 'x' || k === 'y' || k === 'z' ? quick : ease); } }
    if (!playing && still && !this.dirty) return false;
    this.dirty = false;
    const eyes = first && s?.present && s.alive;
    if (eyes) {
      const z = s.z + 64 - 18 * s.duck, cp = Math.cos(s.pitch * rad); cam.position.set(s.x, s.y, z);
      cam.lookAt(s.x + cp * Math.cos(s.yaw * rad), s.y + cp * Math.sin(s.yaw * rad), z - Math.sin(s.pitch * rad));
      const fov = s.scoped ? 28 : 68; if (cam.fov !== fov) cam.fov = fov;
    } else {
      const cp = Math.cos(o.pitch * rad); cam.position.set(o.x + Math.cos(o.yaw * rad) * cp * o.dist, o.y + Math.sin(o.yaw * rad) * cp * o.dist, o.z + Math.sin(o.pitch * rad) * o.dist);
      cam.lookAt(o.x, o.y, o.z); cam.fov = this.w < this.h ? 62 : 50;
    }
    cam.near = eyes ? 1.5 : clamp(o.dist / 100, 3, 20); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.renderer.setClearColor(eyes ? this.sky : this.dark);
    const u = this.map.uniforms; u.focus.value = follow && !eyes && this.options.see ? 120 : 0; if (follow) u.focusAt.value.set(o.x, o.y, o.z);
    // Na vista distante os bonecos crescem como peças de maquete, para continuarem visíveis.
    const big = eyes ? 1 : clamp(o.dist / 1300, 1, 2.6);
    if (this.round) {
      const r = this.round, v = new T.Vector3(), bomb = this.replay.bomb(r, t); this.bombState = bomb;
      this.figures.forEach((f, i) => {
        if (!f) return;
        const a = this.states[i]; f.group.visible = a.present && (a.alive || a.dead >= 0) && !(eyes && i === p);
        if (f.group.visible) { f.group.scale.setScalar(big); f.xray.uniforms.alpha.value = Math.min(.9, .42 + (big - 1) * .5); f.setWeapon(weaponInfo(this.replay.meta.weapons[a.weapon])); f.update(a, t, { selected: i === p, xray: this.options.xray, act: bomb.p === i && bomb.planting != null ? ['plant', t - bomb.planting] : bomb.defusing?.p === i ? ['defuse', t - bomb.defusing.t] : null }); }
        const tag = this.tags[i]; let show = false; tag.sx = null;
        if (a.present && a.alive && !(eyes && i === p)) {
          v.set(a.x, a.y, a.z + (40 - 8 * a.duck) * big).project(cam); tag.bx = (v.x + 1) / 2 * this.w; tag.by = (1 - v.y) / 2 * this.h;
          v.set(a.x, a.y, a.z + (78 - 16 * a.duck) * big + 6).project(cam);
          if (v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05) { tag.sx = (v.x + 1) / 2 * this.w; tag.sy = (1 - v.y) / 2 * this.h; show = this.options.names; }
        }
        tag.el.hidden = !show;
        if (show) { tag.el.style.transform = `translate(${tag.sx.toFixed(1)}px,${tag.sy.toFixed(1)}px) translate(-50%,-100%)`; tag.bar.style.setProperty('--hp', a.hp / 100); tag.el.classList.toggle('sel', i === p); tag.el.classList.toggle('bomb', bomb.mode === 'carried' && bomb.p === i); }
      });
      this.fx.update(t, bomb, { trails: this.options.trails, hideOwner: eyes ? p : null, watch: follow && !eyes ? s : null });
    }
    // Arma em primeira pessoa.
    const held = eyes ? weaponInfo(this.replay.meta.weapons[s.weapon]) : null, w = held?.kind === 'grenade' ? null : held?.model; this.view.visible = !!w && !s.scoped;
    if (this.view.visible) {
      if (!this.viewGuns.has(w)) { const gun = this.kit.weapon(w); this.viewGuns.set(w, gun); this.view.add(gun); }
      for (const [k, gun] of this.viewGuns) gun.visible = k === w;
      const sway = Math.sin(t * 9) * Math.min(1, Math.hypot(s.vx, s.vy) / 240) * .35;
      this.view.rotation.order = 'ZYX'; this.view.rotation.set(0, s.pitch * rad, s.yaw * rad); this.view.position.set(20.8, -6.2, -5.8 + sway).applyEuler(this.view.rotation).add(cam.position);
    }
    this.renderer.render(this.scene, cam);
    return true;
  }
}
