// Transforma o log do servidor e a demo lida no navegador no mesmo formato das partidas publicadas.
import { Replay, FLAG, codeName } from './replay.js';

const RATE = 8, HOLD = 4;
function tracks(players, samples) {
  const n = players * samples, wide = (T, k) => new T(n * k);
  return { pos: wide(Int16Array, 3), ang: wide(Int16Array, 2), money: wide(Uint16Array, 1), hp: wide(Uint8Array, 1), armor: wide(Uint8Array, 1), flags: wide(Uint8Array, 1), weapon: wide(Uint8Array, 1), ammo: wide(Uint8Array, 1), flash: wide(Uint8Array, 1) };
}
const num = (v, d = 0) => Number.isFinite(v) ? v : d;

/** data = { map, teams, players:[{nick,team}], rounds:[{ct,winner,duration,events,totals,samples?}], rate?, frames?, weapons? } */
export function fromRecord(data, title = '') {
  const demo = !!data.frames, rate = demo ? data.rate : RATE, P = data.players.length;
  if (!P || P > 64 || !data.rounds?.length) throw Error('Este registro não tem rounds para reproduzir.');
  const weapons = demo ? data.weapons.slice() : [''], gun = name => { let i = weapons.indexOf(name); if (i < 0) i = weapons.push(name) - 1; return i; };
  const sizes = data.rounds.map(r => demo ? r.samples : Math.floor(r.duration * rate) + 1), total = sizes.reduce((a, b) => a + b, 0), T = tracks(P, total);
  const score = { A: 0, B: 0 }, letter = t => t ? 'B' : 'A'; let at = 0;
  const rounds = data.rounds.map((r, i) => {
    const side = p => data.players[p]?.team === r.ct ? 'CT' : 'T', N = sizes[i], first = at; at += N;
    const kills = [], hurts = [], shots = [], bomb = [], grenades = [], hp = new Map();
    for (const e of r.events) {
      const w = codeName(e.weapon || '');
      if (e.type === 'kill') { kills.push({ t: e.t, a: e.p, v: e.v, s: null, w: e.weapon || 'world', hs: !!e.hs }); hurts.push([e.t, e.p, e.v, hp.get(e.v) ?? 100]); hp.set(e.v, 0); if (!demo) shots.push([e.t, e.p]); }
      else if (e.type === 'death') kills.push({ t: e.t, a: null, v: e.p, s: null, w: 'world' });
      else if (e.type === 'assist') { const k = kills.findLast(k => k.v === e.v && Math.abs(k.t - e.t) < 1.1); if (k) k.s = e.p; }
      else if (e.type === 'hit') { const old = hp.get(e.v) ?? 100, now = Math.min(old, num(e.hp, old)); if (now) { hurts.push([e.t, e.p, e.v, old - now]); hp.set(e.v, now); } if (!demo) shots.push([e.t, e.p]); }
      else if (e.type === 'shot') { if (!/knife|bayonet|grenade|flashbang|molotov|decoy|c4/.test(e.weapon || '')) shots.push([e.t, e.p]); }
      else if (e.type === 'grenade') { const path = (e.path || []).map(q => q.map(Number)); grenades.push({ kind: e.kind, p: e.p, path: path.length ? path : [[e.t, ...e.pos]], land: e.t, at: e.pos, gone: e.t + e.duration }); }
      else if (['pickup', 'drop', 'planting', 'plant', 'defusing', 'defuse', 'explode'].includes(e.type)) bomb.push({ t: e.t, type: e.type, p: e.p ?? null });
      if (!demo && e.weapon && e.p != null) gun(w);
    }
    for (const k of kills) if (k.s == null) { const e = r.events.find(e => e.type === 'assist' && e.v === k.v && Math.abs(e.t - k.t) < 1.1); if (e) k.s = e.p; }
    for (let p = 0; p < P; p++) {
      const s0 = p * total + first, ct = side(p) === 'CT' ? FLAG.ct : 0;
      if (demo) for (let k = 0; k < N; k++) {
        const s = s0 + k, a = ((first + k) * P + p) * data.stride, f = data.frames; if (f[a + 5] < 0) continue;
        for (let c = 0; c < 3; c++) T.pos[s * 3 + c] = f[a + c]; T.ang[s * 2] = f[a + 3]; T.ang[s * 2 + 1] = f[a + 4];
        T.hp[s] = f[a + 5]; T.weapon[s] = f[a + 6]; T.flash[s] = Math.min(255, f[a + 8]); T.armor[s] = f[a + 9]; T.ammo[s] = f[a + 12]; T.money[s] = f[a + 11] & 65535;
        T.flags[s] = (f[a + 5] > 0 ? FLAG.alive : 0) | (f[a + 7] > 50 ? FLAG.duck : 0) | f[a + 10] | ct | FLAG.present;
      } else {
        // O log só traz a posição de quem atira ou é atingido. Entre pontos próximos o caminho é estimado.
        const pts = [], guns = [], life = [], blind = [];
        for (const e of r.events) {
          if (e.p === p && e.pos && ['hit', 'kill', 'death'].includes(e.type)) pts.push([e.t, e.pos, e.target ? Math.atan2(e.target[1] - e.pos[1], e.target[0] - e.pos[0]) * 180 / Math.PI : null]);
          if (e.v === p && e.target) pts.push([e.t, e.target, null]);
          if (e.p === p && e.weapon) guns.push([e.t, gun(codeName(e.weapon))]);
          if (e.v === p && e.type === 'hit') life.push([e.t, num(e.hp, 100)]);
          if (e.v === p && e.type === 'blind') blind.push(e);
        }
        if (!pts.length) continue;
        const dead = kills.find(k => k.v === p)?.t ?? Infinity; let q = 0, yaw = pts.find(x => x[2] != null)?.[2] ?? 0, g = 0, l = 0, w = guns[0]?.[1] ?? 0, h = 100;
        for (let k = 0; k < N; k++) {
          const s = s0 + k, t = k / rate; while (q + 1 < pts.length && pts[q + 1][0] <= t) q++;
          while (g < guns.length && guns[g][0] <= t) w = guns[g++][1]; while (l < life.length && life[l][0] <= t) h = Math.min(h, life[l++][1]);
          const a = pts[q], b = pts[q + 1], known = t >= a[0], near = known && b && b[0] - a[0] <= HOLD, m = near ? (t - a[0]) / Math.max(.001, b[0] - a[0]) : 0;
          if (known && a[2] != null) yaw = a[2];
          for (let c = 0; c < 3; c++) T.pos[s * 3 + c] = Math.round((near ? a[1][c] + (b[1][c] - a[1][c]) * m : a[1][c]) * 4);
          T.ang[s * 2] = Math.round(yaw * 100); T.weapon[s] = w; T.hp[s] = t < dead ? h : 0;
          for (const e of blind) if (t >= e.t && t < e.t + e.duration) T.flash[s] = Math.min(255, (e.t + e.duration - t) * 40);
          const fresh = known && (near || t - a[0] < 1);
          T.flags[s] = (t < dead ? FLAG.alive : 0) | ct | (known ? FLAG.present : 0) | (known && !fresh ? FLAG.stale : 0);
        }
      }
    }
    const before = { ...score }; score[letter(r.winner)]++;
    const seconds = demo ? (N - 1) / rate : r.duration, last = Math.min(seconds, num(r.end, Math.max(0, r.duration - 1)));
    const all = [...data.players.keys()], team = s => all.filter(p => side(p) === s);
    return { n: i + 1, winner: r.winner === r.ct ? 'CT' : 'T', reason: bomb.some(b => b.type === 'explode') ? 'bomb_exploded' : bomb.some(b => b.type === 'defuse') ? 'bomb_defused' : '', sample: first, samples: N, teams: { CT: team('CT'), T: team('T') },
      kills, hurts, shots, bomb, grenades, seconds, liveAt: 0, endAt: last, inventory: [], places: [], ct: letter(r.ct), before, score: { ...score }, totals: r.totals };
  });
  const meta = { format: 2, map: 'de_' + data.map, file: title, source: demo ? 'demo' : 'log', rate, samples: total, weapons, placeNames: [''], players: data.players.map(p => ({ name: p.nick, team: letter(p.team) })), teams: { A: data.teams[0], B: data.teams[1] }, score, rounds };
  return new Replay(meta, T);
}
/** Lê a demo num processo à parte. O arquivo não sai do aparelho. */
export async function readDemo(file, { signal, onStep = () => {} } = {}) {
  if (file.size < 32 || await file.slice(0, 7).text() !== 'PBDEMS2') throw Error('Escolha uma demo .dem de CS2. Se estiver em .rar, .zip ou .zst, extraia antes.');
  if (file.size > 768 * 1024 * 1024) throw Error('Esta demo passa do limite de 768 MB.');
  return new Promise((done, fail) => {
    const worker = new Worker(new URL('./demo-worker.js', import.meta.url), { type: 'module' }), stop = () => { worker.terminate(); signal?.removeEventListener('abort', abort); }, abort = () => { stop(); fail(signal.reason); };
    signal?.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }) => { if (data.progress) return onStep(data.progress); stop(); if (data.error) fail(Error(data.error)); else try { done(fromRecord(data.result, file.name.replace(/\.dem$/i, ''))); } catch (e) { fail(e); } };
    worker.onerror = () => { stop(); fail(Error('Este aparelho não conseguiu ler a demo. Tente em um computador.')); };
    worker.postMessage(file);
  });
}
