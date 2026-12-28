// Animação dos agentes: mistura os clipes do CS2 conforme velocidade, mira, agachamento e arma. Sem tela, para poder ser testada.
const DIRS = ['n', 'nw', 'w', 'sw', 's', 'se', 'e', 'ne'], rad = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** c = a * b, com quatérnios guardados em vetores. */
function mul(a, i, b, j, c, k) {
  const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3];
  c[k] = aw * bx + ax * bw + ay * bz - az * by; c[k + 1] = aw * by - ax * bz + ay * bw + az * bx; c[k + 2] = aw * bz + ax * by - ay * bx + az * bw; c[k + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
/** o = giro q aplicado a v, somado a p. */
function place(q, i, v, j, p, k, o, n) {
  const x = q[i], y = q[i + 1], z = q[i + 2], w = q[i + 3], a = v[j], b = v[j + 1], c = v[j + 2];
  const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a);
  o[n] = a + w * tx + y * tz - z * ty + p[k]; o[n + 1] = b + w * ty + z * tx - x * tz + p[k + 1]; o[n + 2] = c + w * tz + x * ty - y * tx + p[k + 2];
}
const conj = q => [-q[0], -q[1], -q[2], q[3]], ZERO = [0, 0, 0];

export class Motion {
  constructor(json, bin) {
    this.parents = json.parents; this.n = json.bones.length; this.names = json.bones; this.clips = {};
    for (const [k, c] of Object.entries(json.clips)) this.clips[k] = { ...c, rot: new Int16Array(bin, c.rot[0], c.rot[1] / 2), pos: new Float32Array(bin, c.pos[0], c.pos[1] / 4) };
    this.id = Object.fromEntries(json.bones.map((b, i) => [b, i])); this.holds = new Map();
  }
  /** Dados do corpo de um agente: ossos, ligação com a animação e o inverso da pose original. */
  rig(a, bin) {
    const bind = new Float32Array(bin, a.bind[0], a.bind[1] / 4), count = a.bones.length, invQ = new Float32Array(count * 4), invP = new Float32Array(count * 3), locQ = new Float32Array(count * 4), locP = new Float32Array(count * 3), d = [0, 0, 0];
    for (let i = 0; i < count; i++) {
      invQ.set(conj(bind.subarray(i * 7 + 3, i * 7 + 7)), i * 4); place(invQ, i * 4, bind.subarray(i * 7, i * 7 + 3).map(v => -v), 0, ZERO, 0, invP, i * 3);
      const p = a.parents[i]; if (p < 0) { locQ.set(bind.subarray(i * 7 + 3, i * 7 + 7), i * 4); continue; }
      mul(invQ, p * 4, bind, i * 7 + 3, locQ, i * 4); for (let k = 0; k < 3; k++) d[k] = bind[i * 7 + k] - bind[p * 7 + k]; place(invQ, p * 4, d, 0, ZERO, 0, locP, i * 3);
    }
    return { count, parents: a.parents, map: a.map, bones: a.bones, invQ, invP, locQ, locP };
  }
  world(q, p, Q, P) {
    for (let i = 0; i < this.n; i++) {
      const f = this.parents[i];
      if (f < 0) { for (let k = 0; k < 4; k++) Q[i * 4 + k] = q[i * 4 + k]; for (let k = 0; k < 3; k++) P[i * 3 + k] = p[i * 3 + k]; }
      else { mul(Q, f * 4, q, i * 4, Q, i * 4); place(Q, f * 4, p, i * 3, P, f * 3, P, i * 3); }
    }
  }
  /** Ajuste do corpo para segurar cada arma, medido contra a pose parada do conjunto. */
  hold(name) {
    if (this.holds.has(name)) return this.holds.get(name);
    const n = this.n, set = this.clips['hold/' + name].set, make = (a, b) => {
      const h = this.clips[a], base = this.clips[b], delta = new Float32Array(n * 4), q = Float32Array.from(h.rot, v => v / 32767), Q = new Float32Array(n * 4), P = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) mul(conj(base.rot.subarray(i * 4, i * 4 + 4)).map(v => v / 32767), 0, q, i * 4, delta, i * 4);
      this.world(q, h.pos, Q, P);
      const r = this.id.hand_R, w = this.id.wpn, inv = conj(Q.subarray(r * 4, r * 4 + 4)), gunQ = new Float32Array(4), gunP = new Float32Array(3);
      mul(inv, 0, Q, w * 4, gunQ, 0); place(inv, 0, [0, 1, 2].map(k => P[w * 3 + k] - P[r * 3 + k]), 0, ZERO, 0, gunP, 0);
      if (name !== 'elite') return { delta, gunQ, gunP };
      // Uma pistola em cada mão: a direita usa a empunhadura da Glock e a esquerda é o espelho dela.
      const one = this.hold('glock18').stand, l = this.id.hand_L, back = conj(Q.subarray(l * 4, l * 4 + 4)), q1 = [0, 0, 0, 1], p1 = [0, 0, 0], leftQ = new Float32Array(4), leftP = new Float32Array(3);
      mul(Q, r * 4, one.gunQ, 0, q1, 0); place(Q, r * 4, one.gunP, 0, ZERO, 0, p1, 0);
      mul(back, 0, [-q1[0], q1[1], -q1[2], q1[3]], 0, leftQ, 0); place(back, 0, [p1[0], -p1[1], p1[2]], 0, ZERO, 0, leftP, 0);
      return { delta, gunQ: one.gunQ, gunP: one.gunP, leftQ, leftP };
    };
    const out = { set, stand: make('hold/' + name, set + '/idle'), crouch: make('hold_crouch/' + name, set + '/idle_crouch') };
    this.holds.set(name, out); return out;
  }
}

export class Animator {
  constructor(motion, rig, death) {
    const n = motion.n; Object.assign(this, { m: motion, rig, death, phase: 0, move: 0, dx: 1, dy: 0, speed: 0, air: 0, act: 0, ground: 0 });
    this.q = new Float32Array(n * 4); this.p = new Float32Array(n * 3); this.Q = new Float32Array(n * 4); this.P = new Float32Array(n * 3); this.aq = new Float32Array(rig.count * 4); this.ap = new Float32Array(rig.count * 3);
    // Pernas e quadril ficam fora do ajuste da arma.
    this.lower = motion.names.map(b => /^(root|pelvis|leg|ankle|ball|wpn|attach|camera)/.test(b)); this.spine = ['spine_1', 'spine_2', 'spine_3'].map(b => motion.id[b]); this.hold('knife');
  }
  hold(name, kind) { const c = this.m.clips; this.grip = this.m.hold(c['hold/' + name] ? name : { rifle: 'ak47', pistol: 'glock18', grenade: 'grenade' }[kind] || 'knife'); }
  /** Soma um clipe à pose. phase vai de 0 a 1. */
  add(name, phase, weight) {
    if (weight < .002) return;
    const c = this.m.clips[name], f = clamp(phase, 0, 1) * (c.frames - 1), a = Math.min(Math.floor(f), Math.max(0, c.frames - 2)), k = f - a, b = Math.min(a + 1, c.frames - 1), n = this.m.n, { q, p } = this, R = c.rot, X = c.pos;
    for (let i = 0; i < n; i++) {
      const A = (a * n + i) * 4, B = (b * n + i) * 4, o = i * 4;
      const same = R[A] * R[B] + R[A + 1] * R[B + 1] + R[A + 2] * R[B + 2] + R[A + 3] * R[B + 3] < 0 ? -1 : 1, u = (1 - k) / 32767, v = k * same / 32767;
      const x = R[A] * u + R[B] * v, y = R[A + 1] * u + R[B + 1] * v, z = R[A + 2] * u + R[B + 2] * v, w = R[A + 3] * u + R[B + 3] * v, g = x * q[o] + y * q[o + 1] + z * q[o + 2] + w * q[o + 3] < 0 ? -weight : weight;
      q[o] += x * g; q[o + 1] += y * g; q[o + 2] += z * g; q[o + 3] += w * g;
      for (let j = 0; j < 3; j++) p[i * 3 + j] += (X[(a * n + i) * 3 + j] * (1 - k) + X[(b * n + i) * 3 + j] * k) * weight;
    }
  }
  /** Calcula as matrizes dos ossos (out) e a da arma (gun) para o estado s no instante t do replay. */
  update(s, t, act, out, gun, left) {
    const { m, q, p, Q, P, grip } = this, n = m.n, dt = t - (this.last ?? -9), jump = dt < 0 || dt > .5; this.last = t;
    const ease = r => jump ? 1 : 1 - Math.exp(-dt * r), k = ease(14);
    const live = s.alive || s.dead < .15, c = s.alive ? s.duck : this.duck || 0; this.duck = c;
    const speed = s.alive ? Math.hypot(s.vx, s.vy) : 0, cy = Math.cos(s.yaw * rad), sy = Math.sin(s.yaw * rad);
    this.speed += (speed - this.speed) * k;
    if (speed > 12) { this.dx += ((s.vx * cy + s.vy * sy) / speed - this.dx) * k; this.dy += ((-s.vx * sy + s.vy * cy) / speed - this.dy) * k; }
    // Pulo e queda: a subida ou descida é rápida demais para ser rampa.
    const vz = Math.abs(s.vz || 0); if (vz > 190) this.up = true; if (vz > 45) this.ground = 0; else this.ground += jump ? 1 : dt; if (this.ground > .1 || !s.alive) this.up = false;
    this.air += ((this.up ? 1 : 0) - this.air) * k; if (act) this.actName = act[0]; this.act += ((act ? 1 : 0) - this.act) * ease(9);
    q.fill(0); p.fill(0);
    if (live) {
      const set = grip.set + '/', go = clamp((this.speed - 6) / 50, 0, 1), body = (1 - this.air) * (1 - this.act), turn = (Math.atan2(this.dy, this.dx) / Math.PI * 4 + 8) % 8, d = Math.floor(turn), f = turn - d, moves = [];
      const pair = (name, w) => { for (const [i, v] of [[d % 8, 1 - f], [(d + 1) % 8, f]]) if (w * v > .002) moves.push([set + name + '_' + DIRS[i], w * v]); };
      const pace = name => [[d % 8, 1 - f], [(d + 1) % 8, f]].reduce((r, [i, v]) => r + Math.hypot(...m.clips[set + name + '_' + DIRS[i]].speed) * v, 0), slow = pace('walk'), run = clamp((this.speed - slow) / (pace('run') - slow), 0, 1);
      pair('run', go * (1 - c) * run); pair('walk', go * (1 - c) * (1 - run)); pair('crouch', go * c);
      let rate = 0, total = 0;
      for (const [name, w] of moves) { const a = m.clips[name]; rate += w * this.speed / Math.hypot(...a.speed) / a.duration; total += w; }
      if (!jump && total) this.phase = (this.phase + dt * Math.min(2.4, rate / total)) % 1;
      for (const [name, w] of moves) this.add(name, this.phase, w * body);
      this.add(set + 'idle', 0, (1 - go) * (1 - c) * body); this.add(set + 'idle_crouch', 0, (1 - go) * c * body);
      this.add(set + 'air', 0, this.air * (1 - this.act));
      if (this.act > .002) { const a = m.clips[this.actName], at = act ? act[1] / a.duration : this.actAt || 0; this.actAt = this.actName === 'plant' ? Math.min(1, at) : at % 1; this.add(this.actName, this.actAt, this.act); }
    }
    if (!s.alive) {
      const a = m.clips['death/' + this.death], w = live ? clamp(s.dead / .15, 0, 1) : 1;
      if (w < 1) { for (let i = 0; i < q.length; i++) q[i] *= 1 - w; for (let i = 0; i < p.length; i++) p[i] *= 1 - w; }
      this.add('death/' + this.death, Math.max(0, s.dead) / a.duration, w);
    }
    const tq = [0, 0, 0, 1], keep = s.alive ? 1 - this.act : 0;
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      if (!this.lower[i] && keep > .002) {
        const A = grip.stand.delta, B = grip.crouch.delta, g = A[o] * B[o] + A[o + 1] * B[o + 1] + A[o + 2] * B[o + 2] + A[o + 3] * B[o + 3] < 0 ? -c : c;
        for (let j = 0; j < 4; j++) tq[j] = (A[o + j] * (1 - c) + B[o + j] * g) * keep; tq[3] += (tq[3] < 0 ? -1 : 1) * (1 - keep);
        mul(q, o, tq, 0, q, o);
      }
      const l = 1 / (Math.hypot(q[o], q[o + 1], q[o + 2], q[o + 3]) || 1); q[o] *= l; q[o + 1] *= l; q[o + 2] *= l; q[o + 3] *= l;
    }
    m.world(q, p, Q, P);
    // Mira para cima e para baixo: o giro se divide entre três vértebras e leva cabeça, braços e arma.
    const tilt = keep * clamp(s.pitch, -80, 80) * rad / 3, h = [0, Math.sin(tilt / 2), 0, Math.cos(tilt / 2)];
    if (Math.abs(tilt) > .001) for (const b of this.spine) {
      const pivot = [P[b * 3], P[b * 3 + 1], P[b * 3 + 2]], v = [0, 0, 0], on = new Set([b]);
      for (let i = b; i < n; i++) if (i === b || on.has(m.parents[i])) {
        on.add(i); mul(h, 0, Q, i * 4, tq, 0); Q.set(tq, i * 4);
        for (let j = 0; j < 3; j++) v[j] = P[i * 3 + j] - pivot[j]; place(h, 0, v, 0, pivot, 0, P, i * 3);
      }
    }
    if (gun) {
      const g = c > .5 ? grip.crouch : grip.stand, r = m.id.hand_R, gq = [0, 0, 0, 1], gp = [0, 0, 0];
      mul(Q, r * 4, g.gunQ, 0, gq, 0); place(Q, r * 4, g.gunP, 0, P, r * 3, gp, 0); matrix(gq, 0, gp, 0, gun.elements, 0);
      if (left && g.leftQ) { const l = m.id.hand_L; mul(Q, l * 4, g.leftQ, 0, gq, 0); place(Q, l * 4, g.leftP, 0, P, l * 3, gp, 0); matrix(gq, 0, gp, 0, left.elements, 0); }
    }
    const { rig, aq, ap } = this, mq = [0, 0, 0, 1], mp = [0, 0, 0];
    for (let i = 0; i < rig.count; i++) {
      const b = rig.map[i], f = rig.parents[i];
      if (b >= 0) { for (let j = 0; j < 4; j++) aq[i * 4 + j] = Q[b * 4 + j]; for (let j = 0; j < 3; j++) ap[i * 3 + j] = P[b * 3 + j]; }
      else if (f >= 0) { mul(aq, f * 4, rig.locQ, i * 4, aq, i * 4); place(aq, f * 4, rig.locP, i * 3, ap, f * 3, ap, i * 3); }
      mul(aq, i * 4, rig.invQ, i * 4, mq, 0); place(aq, i * 4, rig.invP, i * 3, ap, i * 3, mp, 0); matrix(mq, 0, mp, 0, out, i * 16);
    }
  }
}
function matrix(q, i, p, j, e, o) {
  const x = q[i], y = q[i + 1], z = q[i + 2], w = q[i + 3];
  e[o] = 1 - 2 * (y * y + z * z); e[o + 1] = 2 * (x * y + z * w); e[o + 2] = 2 * (x * z - y * w); e[o + 3] = 0;
  e[o + 4] = 2 * (x * y - z * w); e[o + 5] = 1 - 2 * (x * x + z * z); e[o + 6] = 2 * (y * z + x * w); e[o + 7] = 0;
  e[o + 8] = 2 * (x * z + y * w); e[o + 9] = 2 * (y * z - x * w); e[o + 10] = 1 - 2 * (x * x + y * y); e[o + 11] = 0;
  e[o + 12] = p[j]; e[o + 13] = p[j + 1]; e[o + 14] = p[j + 2]; e[o + 15] = 1;
}
