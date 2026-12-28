// Vista de cima 2D sobre o radar do jogo, sempre no mesmo instante da cena 3D.
import { gestures } from './gestos.js';
export const HEX = { CT: '#6fb4f5', T: '#f2ae4a' };
const rad = Math.PI / 180, SMOKE = 144, FIRE = 150;

/** Converte posição do mundo em pixel do radar (0 a 1024). */
export const toRadar = (radar, x, y) => [(x - radar.x) / radar.scale, (radar.y - y) / radar.scale];
/** Alguns radares do jogo são muito escuros: iguala o brilho médio uma única vez, ao abrir. */
function prepare(img) {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), s = document.createElement('canvas'); s.width = s.height = 64;
  const q = s.getContext('2d', { willReadFrequently: true }); q.drawImage(img, 0, 0, 64, 64); const d = q.getImageData(0, 0, 64, 64).data; let sum = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { sum += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; n++; }
  g.filter = `brightness(${Math.min(2, Math.max(.75, 92 / (sum / n || 92))).toFixed(2)})`; g.drawImage(img, 0, 0, 1024, 1024); return { img: c, box: bounds(img) };
}
/** Área realmente desenhada da imagem, para enquadrar o mapa sem as bordas vazias. */
function bounds(img) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 128, 128);
  const d = g.getImageData(0, 0, 128, 128).data; let a = 128, b = 128, e = 0, f = 0;
  for (let i = 0; i < 128 * 128; i++) if (d[i * 4 + 3] > 40) { const x = i % 128, y = i / 128 | 0; a = Math.min(a, x); b = Math.min(b, y); e = Math.max(e, x); f = Math.max(f, y); }
  return e > a ? [a * 8 - 12, b * 8 - 12, (e + 1) * 8 + 12, (f + 1) * 8 + 12] : [0, 0, 1024, 1024];
}
export class Plan2D {
  constructor(canvas) {
    this.canvas = canvas; this.g = canvas.getContext('2d'); this.zoom = 1; this.pan = [0, 0]; this.level = 'auto'; this.icons = new Map(); this.hits = [];
    const zoom = (k, cx, cy) => { const b = canvas.getBoundingClientRect(), x = cx - b.left - b.width / 2, y = cy - b.top - b.height / 2; k = Math.min(8, Math.max(1, this.zoom * k)) / this.zoom; this.pan[0] = x - (x - this.pan[0]) * k; this.pan[1] = y - (y - this.pan[1]) * k; this.zoom *= k; if (this.zoom === 1) this.pan = [0, 0]; this.dirty = true; };
    gestures(canvas, {
      drag: (dx, dy) => { this.pan[0] += dx; this.pan[1] += dy; this.dirty = true; },
      pinch: (k, x, y, dx, dy) => { this.pan[0] += dx; this.pan[1] += dy; zoom(k, x, y); },
      tap: e => { const b = canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = e.pointerType === 'touch' ? 30 : 18, who = null; for (const h of this.hits) { const d = Math.hypot(h[0] - x, h[1] - y); if (d < best) { best = d; who = h[2]; } } if (who != null) this.onpick?.(who); }
    });
    canvas.addEventListener('dblclick', () => { this.zoom = 1; this.pan = [0, 0]; this.dirty = true; });
    canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0013), e.clientX, e.clientY); }, { passive: false });
  }
  async setMap(meta) {
    this.meta = meta; this.radar = meta.radar; this.zoom = 1; this.pan = [0, 0]; this.level = 'auto';
    this.levels = await Promise.all(meta.radar.levels.map(async l => { const i = new Image(); i.src = `maps/${meta.map}/${l.image}`; await i.decode(); return { ...l, ...prepare(i) }; }));
    this.dirty = true;
  }
  icon(name, color) {
    const k = name + color; let c = this.icons.get(k); if (c) return c.ready ? c : null;
    c = document.createElement('canvas'); this.icons.set(k, c); const i = new Image();
    i.onload = () => { const h = 40, w = Math.max(1, Math.round(h * i.width / i.height)); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(i, 0, 0, w, h); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, w, h); c.ready = true; this.dirty = true; };
    i.src = `icones/${name}.svg`; return null;
  }
  floorOf(z) { return Math.max(0, this.levels.findIndex(l => z >= l.min && z < l.max)); }
  /** Quadros na tela: um andar, ou os dois lado a lado quando há espaço. */
  panes(w, h, z) {
    if (this.levels.length === 1) return [{ i: 0, x: 0, y: 0, w, h }];
    const both = this.level === 'ambos' || (this.level === 'auto' && Math.max(w, h) > 760);
    if (!both) return [{ i: this.level === 'auto' ? this.floorOf(z ?? 0) : this.level, x: 0, y: 0, w, h }];
    return w >= h ? [{ i: 0, x: 0, y: 0, w: w / 2, h }, { i: 1, x: w / 2, y: 0, w: w / 2, h }] : [{ i: 0, x: 0, y: 0, w, h: h / 2 }, { i: 1, x: 0, y: h / 2, w, h: h / 2 }];
  }
  draw(replay, r, t, { selected, names, trails, stats }) {
    const c = this.canvas, w = c.clientWidth, h = c.clientHeight; if (!w || !h || !this.levels) return;
    const dpr = Math.min(2, devicePixelRatio || 1); if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = this.g; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); this.hits = []; this.dirty = false;
    const states = r ? replay.players.map((_, i) => r.side[i] ? replay.at(r, i, t) : null) : [], bomb = r ? replay.bomb(r, t) : { mode: 'none' };
    for (const pane of this.panes(w, h, states[selected]?.z)) {
      const lv = this.levels[pane.i], b = lv.box, k = Math.min((pane.w - 16) / (b[2] - b[0]), (pane.h - 16) / (b[3] - b[1])) * this.zoom;
      const ox = pane.x + pane.w / 2 + this.pan[0] - (b[0] + b[2]) / 2 * k, oy = pane.y + pane.h / 2 + this.pan[1] - (b[1] + b[3]) / 2 * k;
      const at = (x, y) => { const q = toRadar(this.radar, x, y); return [ox + q[0] * k, oy + q[1] * k]; }, unit = k / this.radar.scale, here = z => this.levels.length === 1 || this.floorOf(z) === pane.i;
      const s = Math.min(1.5, Math.max(.8, Math.min(pane.w, pane.h) / 560)) * (1 + (this.zoom - 1) * .12);
      this.last = { ox, oy, k };
      g.save(); g.beginPath(); g.rect(pane.x, pane.y, pane.w, pane.h); g.clip();
      g.imageSmoothingQuality = 'high'; g.globalAlpha = .92; g.drawImage(lv.img, ox, oy, 1024 * k, 1024 * k); g.globalAlpha = 1;
      if (this.levels.length > 1) { g.font = '600 13px Barlow, sans-serif'; g.fillStyle = '#aab2b6'; g.textAlign = 'left'; g.fillText(pane.i ? 'Andar de baixo' : 'Andar de cima', pane.x + 12, pane.y + 22); }
      if (!r) { for (const site of this.meta.sites) { const q = at(...site.at); this.text(site.name, q[0], q[1], 22, '#e9e7e1'); } g.restore(); continue; }
      const disc = (x, y, z, radius, fill, line) => { const q = at(x, y); g.globalAlpha = here(z) ? 1 : .25; g.beginPath(); g.arc(q[0], q[1], radius, 0, 7); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = 1.5; g.stroke(); } g.globalAlpha = 1; return q; };
      for (const n of r.grenades) {
        const color = HEX[r.side[n.p] || 'T'], start = n.path[0]?.[0] ?? n.land, end = n.land ?? n.path.at(-1)?.[0], age = n.land == null ? -1 : t - n.land;
        if (trails && n.path.length > 1 && t >= start && t < end + 1.2) {
          g.strokeStyle = color; g.lineWidth = 1.6; g.globalAlpha = t < end ? .9 : .9 - (t - end) / 1.35; g.beginPath(); let q;
          for (const p of n.path) { if (p[0] > t) break; q = at(p[1], p[2]); g.lineTo(...q); } g.stroke(); g.globalAlpha = 1;
          if (q && t < end) { const ic = this.icon({ smoke: 'smokegrenade', flash: 'flashbang', he: 'hegrenade', fire: 'molotov', decoy: 'decoy' }[n.kind], '#ffffff'); if (ic) this.put(ic, q[0], q[1], 17 * s); }
        }
        if (!n.at || age < 0) continue;
        if (n.kind === 'smoke' || n.kind === 'fire') {
          const smoke = n.kind === 'smoke', gone = n.gone ?? n.land + (smoke ? 22 : 7); if (t >= gone) continue;
          const R = (smoke ? SMOKE : FIRE) * unit * Math.min(1, .3 + age * 1.4), q = disc(n.at[0], n.at[1], n.at[2], R, smoke ? 'rgba(196,202,206,.62)' : 'rgba(236,96,28,.55)', null);
          g.strokeStyle = smoke ? color : '#ffb25c'; g.lineWidth = 2; g.beginPath(); g.arc(q[0], q[1], R, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * (gone - t) / (gone - n.land)); g.stroke();
          if (R > 13) this.text(String(Math.ceil(gone - t)), q[0], q[1], Math.min(15, R * .8), smoke ? '#1b2024' : '#fff3e2', false);
        } else if ((n.kind === 'he' || n.kind === 'flash') && age < .5) disc(n.at[0], n.at[1], n.at[2], (n.kind === 'he' ? 180 : 120) * unit * (.4 + age * 1.2), n.kind === 'he' ? `rgba(240,120,40,${.8 - age * 1.6})` : `rgba(255,255,255,${.95 - age * 1.9})`);
      }
      for (const [st, p] of r.shots) {
        if (st > t) break; if (t - st > .12) continue; const a = replay.at(r, p, st); if (!here(a.z)) continue;
        const q = at(a.x, a.y), e = at(a.x + Math.cos(a.yaw * rad) * 1100, a.y + Math.sin(a.yaw * rad) * 1100), gr = g.createLinearGradient(...q, ...e); gr.addColorStop(0, 'rgba(255,236,190,.9)'); gr.addColorStop(1, 'rgba(255,236,190,0)'); g.strokeStyle = gr; g.lineWidth = 1.3; g.beginPath(); g.moveTo(...q); g.lineTo(...e); g.stroke();
      }
      for (const kl of r.kills) {
        if (kl.t > t) break; const v = replay.at(r, kl.v, kl.t), q = at(v.x, v.y), age = t - kl.t, m = 4.5 * s; g.globalAlpha = here(v.z) ? .85 : .2; g.strokeStyle = HEX[r.side[kl.v]]; g.lineWidth = 2.4 * s; g.beginPath(); g.moveTo(q[0] - m, q[1] - m); g.lineTo(q[0] + m, q[1] + m); g.moveTo(q[0] + m, q[1] - m); g.lineTo(q[0] - m, q[1] + m); g.stroke();
        if (kl.a != null && kl.a !== kl.v && age < 1.5) { const a = replay.at(r, kl.a, kl.t); g.globalAlpha = 1 - age / 1.5; g.strokeStyle = '#ffffff'; g.lineWidth = 1.4; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(...at(a.x, a.y)); g.lineTo(...q); g.stroke(); g.setLineDash([]); } g.globalAlpha = 1;
      }
      if (bomb.pos && bomb.mode !== 'none') {
        const q = at(bomb.pos[0], bomb.pos[1]), color = bomb.mode === 'defused' ? HEX.CT : bomb.mode === 'dropped' ? HEX.T : '#ff5a41';
        if (bomb.mode === 'planted') { const beat = (t - bomb.since) % 1; g.strokeStyle = `rgba(255,90,65,${.9 - beat * .9})`; g.lineWidth = 2; g.beginPath(); g.arc(q[0], q[1], (9 + beat * 16) * s, 0, 7); g.stroke(); }
        if (bomb.mode === 'exploded' && t - bomb.at < 2) disc(bomb.pos[0], bomb.pos[1], bomb.pos[2], (200 + 900 * (t - bomb.at)) * unit, `rgba(255,120,40,${.6 - (t - bomb.at) * .3})`);
        disc(bomb.pos[0], bomb.pos[1], bomb.pos[2], 10 * s, 'rgba(18,21,24,.85)', color); const ic = this.icon('c4', color); if (ic) this.put(ic, q[0], q[1], 13 * s);
      }
      states.forEach((a, i) => {
        if (!a?.alive || !a.present) return; const q = at(a.x, a.y), on = here(a.z), R = 8.5 * s, y = -a.yaw * rad, color = HEX[a.side], sel = i === selected;
        g.globalAlpha = (on ? 1 : .3) * (a.stale ? .45 : 1); if (on) this.hits.push([q[0], q[1], i]);
        if (on) { const V = (sel ? 78 : 40) * s, gr = g.createRadialGradient(q[0], q[1], R, q[0], q[1], V); gr.addColorStop(0, color + (sel ? '99' : '66')); gr.addColorStop(1, color + '00'); g.fillStyle = gr; g.beginPath(); g.moveTo(...q); g.arc(q[0], q[1], V, y - .72, y + .72); g.fill(); }
        g.fillStyle = color; g.beginPath(); g.moveTo(q[0] + Math.cos(y) * R * 1.75, q[1] + Math.sin(y) * R * 1.75); g.lineTo(q[0] + Math.cos(y + .85) * R, q[1] + Math.sin(y + .85) * R); g.lineTo(q[0] + Math.cos(y - .85) * R, q[1] + Math.sin(y - .85) * R); g.fill();
        g.beginPath(); g.arc(q[0], q[1], R, 0, 7); g.fillStyle = '#15191c'; g.fill();
        g.save(); g.clip(); g.fillStyle = color; g.fillRect(q[0] - R, q[1] + R - 2 * R * a.hp / 100, 2 * R, 2 * R); g.restore();
        g.lineWidth = sel ? 2.6 : 1.6; g.strokeStyle = sel ? '#ffffff' : a.flash > .2 ? '#ffffff' : color; g.beginPath(); g.arc(q[0], q[1], R, 0, 7); g.stroke();
        this.text(String(this.number?.(i) ?? ''), q[0], q[1], 11 * s, a.hp > 45 ? '#12161a' : '#ffffff', false);
        if (bomb.mode === 'carried' && bomb.p === i) { const ic = this.icon('c4', '#ff7a5f'); if (ic) this.put(ic, q[0] + R * 1.35, q[1] - R * 1.25, 11 * s); }
        if ((names || sel) && on) { g.font = `600 ${11.5 * s}px Barlow, sans-serif`; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(14,17,19,.85)'; const label = replay.players[i].name.slice(0, 14); g.strokeText(label, q[0], q[1] + R + 13 * s); g.fillStyle = sel ? '#fff' : '#dfe3e4'; g.fillText(label, q[0], q[1] + R + 13 * s); }
        g.globalAlpha = 1;
      });
      g.restore();
    }
  }
  put(ic, x, y, h) { const w = h * ic.width / ic.height; this.g.drawImage(ic, x - w / 2, y - h / 2, w, h); }
  text(s, x, y, size, color, outline = true) { const g = this.g; g.font = `700 ${size}px Barlow, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; if (outline) { g.lineWidth = 4; g.strokeStyle = 'rgba(14,17,19,.8)'; g.strokeText(s, x, y + .5); } g.fillStyle = color; g.fillText(s, x, y + .5); g.textBaseline = 'alphabetic'; }
}
