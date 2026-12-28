// Dados do replay: leitura das posições e regras do round. Sem tela, para poder ser testado.
export const FLAG = { alive: 1, helmet: 2, defuser: 4, scoped: 8, duck: 16, ct: 32, present: 64, stale: 128 };
import { gunzip, Streams } from './dados.js';
export const BOMB_TIME = 40, ROUND_TIME = 115, PLANT_TIME = 3.2;

const KNIFE = /knife|bayonet|karambit|dagger/i;
const WEAPONS = {
  'USP-S': ['usp_silencer'], P2000: ['hkp2000'], 'Glock-18': ['glock', 'glock18'], 'Five-SeveN': ['fiveseven'], P250: ['p250'], 'Tec-9': ['tec9'], 'CZ75-Auto': ['cz75a'],
  'Dual Berettas': ['elite'], 'Desert Eagle': ['deagle'], 'R8 Revolver': ['revolver'], 'MAC-10': ['mac10'], MP9: ['mp9'], MP7: ['mp7'], 'MP5-SD': ['mp5sd'], 'UMP-45': ['ump45'],
  P90: ['p90'], 'PP-Bizon': ['bizon'], 'AK-47': ['ak47'], M4A4: ['m4a1', 'm4a4'], 'M4A1-S': ['m4a1_silencer'], 'Galil AR': ['galilar'], FAMAS: ['famas'], AUG: ['aug'], 'SG 553': ['sg556'],
  AWP: ['awp'], 'SSG 08': ['ssg08'], 'SCAR-20': ['scar20'], G3SG1: ['g3sg1'], Nova: ['nova'], XM1014: ['xm1014'], 'MAG-7': ['mag7'], 'Sawed-Off': ['sawedoff'], M249: ['m249'], Negev: ['negev'],
  'Zeus x27': ['taser'], 'C4 Explosive': ['c4'], 'High Explosive Grenade': ['hegrenade'], Flashbang: ['flashbang'], 'Smoke Grenade': ['smokegrenade'], Molotov: ['molotov'],
  'Incendiary Grenade': ['incgrenade', 'incendiary'], 'Decoy Grenade': ['decoy'] };
const SHORT = { 'High Explosive Grenade': 'HE', 'Smoke Grenade': 'Smoke', 'Incendiary Grenade': 'Incendiária', 'Decoy Grenade': 'Decoy', 'C4 Explosive': 'C4' };
const CODES = Object.fromEntries(Object.entries(WEAPONS).map(([n, w]) => [w[0], n]));
/** Nome da arma a partir do código do servidor, como ak47 ou weapon_awp. */
export const codeName = c => { c = c.replace(/^weapon_/, ''); return CODES[c] || (KNIFE.test(c) ? 'knife' : ''); };
export function weaponInfo(name) {
  if (!name) return null;
  const w = WEAPONS[name];
  if (!w) return { name: 'Faca', icon: 'knife', model: null, kind: 'knife' };
  const grenade = /Grenade|Flashbang|Molotov/.test(name), pistol = /^(USP|P2000|Glock|Five|P250|Tec|CZ75|Dual|Desert|R8|Zeus)/.test(name);
  return { name: SHORT[name] || name, icon: w[0], model: w.length > 1 ? w[1] : w[0], kind: grenade ? 'grenade' : name === 'C4 Explosive' ? 'c4' : pistol ? 'pistol' : 'rifle' };
}
/** Ícone de uma morte. O código vem do evento do jogo. */
export function killIcon(code) {
  if (code[0] === '?') return weaponInfo(code.slice(1))?.icon || 'world'; // evento perdido na demo, recuperado pela contagem
  if (KNIFE.test(code)) return 'knife';
  return { planted_c4: 'planted_c4', world: 'world', worldspawn: 'world', m4a1_silencer_off: 'm4a1_silencer', usp_silencer_off: 'usp_silencer', inferno: 'inferno' }[code] || code;
}
const PLACES = { TSpawn: 'Base TR', CTSpawn: 'Base CT', BombsiteA: 'Bomb A', BombsiteB: 'Bomb B', Middle: 'Meio', LowerMid: 'Meio baixo', TopofMid: 'Topo do meio', MidDoors: 'Porta do meio', SecondMid: 'Segundo meio',
  TRamp: 'Rampa TR', TRampB: 'Rampa TR', Apartments: 'Apartamento', Library: 'Biblioteca', Balcony: 'Varanda', BackAlley: 'Beco', Underpass: 'Subterrâneo', Ruins: 'Ruínas', Bridge: 'Ponte', Upstairs: 'Andar de cima',
  LongA: 'Fundo', LongDoors: 'Porta do fundo', OutsideLong: 'Fora do fundo', Catwalk: 'Passarela', ShortStairs: 'Escada da varanda', TunnelStairs: 'Escada do túnel', UpperTunnel: 'Túnel de cima', LowerTunnel: 'Túnel de baixo',
  OutsideTunnel: 'Fora do túnel', BDoors: 'Porta B', Side: 'Lateral', ARamp: 'Rampa A', Hole: 'Buraco', UnderA: 'Embaixo do A', ExtendedA: 'Fundo A', Water: 'Água', Canal: 'Canal', Alley: 'Beco', Outside: 'Fora', Lobby: 'Lobby',
  Ramp: 'Rampa', Secret: 'Secreto', Roof: 'Teto', Tunnels: 'Túneis', Tunnel: 'Túnel', House: 'Casa', SideEntrance: 'Entrada lateral', MainHall: 'Corredor principal', Ruin: 'Ruína', Garage: 'Garagem', Heaven: 'Heaven', Hell: 'Hell',
  Observation: 'Observação', Vents: 'Dutos', Decon: 'Decon', Control: 'Controle', Admin: 'Admin', Rafters: 'Vigas', Trophy: 'Troféu', Squeaky: 'Porta barulhenta', Crane: 'Guindaste', Silo: 'Silo', Hut: 'Cabana',
  PalaceInterior: 'Palácio', PalaceAlley: 'Beco do palácio', Connector: 'Conector', Jungle: 'Jungle', Stairs: 'Escada', SnipersNest: 'Janela', Shop: 'Mercado', Truck: 'Caminhão', Ladder: 'Escada', Scaffolding: 'Andaime',
  SideAlley: 'Beco lateral', Vending: 'Máquinas', LockerRoom: 'Vestiário', HutRoof: 'Teto da cabana', TSideLower: 'Lado TR de baixo', TSideUpper: 'Lado TR de cima', CTSideUpper: 'Lado CT de cima', SideHall: 'Corredor lateral',
  Walkway: 'Passarela', Main: 'Principal', Street: 'Rua', BackofB: 'Fundo do B', Bricks: 'Tijolos', Fountain: 'Fonte', TStairs: 'Escada TR', Arch: 'Arco' };
export const placeName = p => !p ? '' : PLACES[p] || p.replace(/([a-z])([A-Z])/g, '$1 $2');

const lerp = (a, b, k) => a + (b - a) * k;
export class Replay {
  constructor(meta, tracks) {
    this.meta = meta;
    this.n = meta.samples; Object.assign(this, tracks); this.poor = meta.source === 'log';
    this.players = meta.players; this.rounds = meta.rounds; this.rate = meta.rate;
    for (const r of this.rounds) {
      r.kills.sort((a, b) => a.t - b.t);
      r.deaths = new Map();
      for (const k of r.kills) if (!r.deaths.has(k.v)) r.deaths.set(k.v, k.t);
      r.side = {};
      for (const s of ['CT', 'T']) for (const p of r.teams[s]) r.side[p] = s;
    }
  }
  sample(r, t) { return r.sample + Math.max(0, Math.min(r.samples - 1, Math.floor(t * this.rate + 1e-6))); }
  /** Estado de um jogador no instante t, com posição e mira interpoladas. */
  at(r, p, t, out = {}) {
    const f = Math.max(0, Math.min(r.samples - 1, t * this.rate)), i = Math.floor(f), k = f - i;
    const s = p * this.n + r.sample + i, s2 = i + 1 < r.samples ? s + 1 : s, P = this.pos, A = this.ang;
    let q = k;
    const dx = P[s2 * 3] - P[s * 3], dy = P[s2 * 3 + 1] - P[s * 3 + 1], dz = P[s2 * 3 + 2] - P[s * 3 + 2];
    if (dx * dx + dy * dy + dz * dz > 640000) q = 0; // teleporte: renascimento
    out.x = lerp(P[s * 3], P[s2 * 3], q) / 4; out.y = lerp(P[s * 3 + 1], P[s2 * 3 + 1], q) / 4; out.z = lerp(P[s * 3 + 2], P[s2 * 3 + 2], q) / 4;
    out.vx = q || !k ? dx / 4 * this.rate : 0; out.vy = q || !k ? dy / 4 * this.rate : 0; out.vz = q || !k ? dz / 4 * this.rate : 0;
    let dyaw = A[s2 * 2] - A[s * 2];
    if (dyaw > 18000) dyaw -= 36000; else if (dyaw < -18000) dyaw += 36000;
    out.yaw = (A[s * 2] + dyaw * k) / 100; out.pitch = lerp(A[s * 2 + 1], A[s2 * 2 + 1], k) / 100;
    const fl = this.flags[s];
    out.alive = !!(fl & 1); out.helmet = !!(fl & 2); out.defuser = !!(fl & 4); out.scoped = !!(fl & 8); out.present = !!(fl & 64);
    out.hp = this.hp[s]; out.armor = this.armor[s]; out.stale = !!(fl & 128); out.money = this.poor ? null : this.money[s]; out.ammo = this.poor ? null : this.ammo[s]; out.flash = this.flash[s] / 40;
    out.weapon = this.weapon[s];
    let d = 0;
    const D = Math.max(1, Math.round(this.rate * .16));
    for (let j = 0; j < D; j++) if (i - j >= 0 && this.flags[s - j] & 16) d++;
    out.duck = d / D;
    out.side = r.side[p] || (fl & 32 ? 'CT' : 'T');
    out.dead = r.deaths.has(p) && t >= r.deaths.get(p) ? t - r.deaths.get(p) : -1;
    return out;
  }
  inventory(r, p, t) { return this.lastFor(r, 'inventory', p, t) || []; }
  place(r, p, t) { return placeName(this.meta.placeNames[this.lastFor(r, 'places', p, t) || 0]); }
  lastFor(r, key, p, t) {
    const by = (r['_' + key] ??= r[key].reduce((m, e) => { (m[e[1]] ??= []).push(e); return m; }, {}))[p];
    let v = null;
    if (by) for (const e of by) { if (e[0] > t) break; v = e[2]; }
    return v;
  }
  /** Situação da bomba: com alguém, no chão, plantada, desarmada ou explodida. */
  bomb(r, t) {
    let s = { mode: 'none' };
    for (const e of r.bomb) {
      if (e.t > t) break;
      if (s.mode === 'defused' || s.mode === 'exploded') break;
      const here = () => { if (e.p == null) return s.pos || null; const a = this.at(r, e.p, e.t); return a.present ? [a.x, a.y, a.z] : null; };
      if (e.type === 'pickup') s = { mode: 'carried', p: e.p };
      else if (e.type === 'drop' && s.mode !== 'planted') s = { mode: 'dropped', pos: here(), p: e.p };
      else if (e.type === 'planting') s = { mode: 'carried', p: e.p, planting: e.t };
      else if (e.type === 'plant') s = { mode: 'planted', pos: here(), since: e.t, planter: e.p };
      else if (e.type === 'defusing') s = { ...s, defusing: { p: e.p, t: e.t, kit: this.at(r, e.p, e.t).defuser } };
      else if (e.type === 'defuse') s = { ...s, mode: 'defused', at: e.t, defusing: null };
      else if (e.type === 'explode') s = { ...s, mode: 'exploded', at: e.t, defusing: null };
    }
    if (s.planting != null && (t - s.planting > PLANT_TIME + .2 || !this.at(r, s.p, t).alive)) delete s.planting;
    if (s.defusing) { const d = s.defusing; d.need = d.kit ? 5 : 10; if (t - d.t > d.need + .2 || !this.at(r, d.p, t).alive) s.defusing = null; }
    if (s.mode === 'planted') s.left = Math.max(0, BOMB_TIME - (t - s.since));
    return s;
  }
  clock(r, t) {
    if (t < r.liveAt) return { phase: 'freeze', left: r.liveAt - t };
    const b = this.bomb(r, t);
    if (t >= r.endAt) return { phase: 'end', left: 0 };
    if (b.mode === 'planted') return { phase: 'bomb', left: b.left };
    return { phase: 'live', left: Math.max(0, ROUND_TIME - (t - r.liveAt)) };
  }
  /** Placar individual até o instante t do round i. O round de faca não conta. */
  stats(i, t) {
    const s = this.players.map(() => ({ k: 0, d: 0, a: 0, hs: 0, dmg: 0, rounds: 0 }));
    for (let n = 0; n <= i; n++) {
      const r = this.rounds[n], lim = n === i ? t : Infinity;
      if (r.knife) continue;
      const enemy = (a, b) => a != null && b != null && r.side[a] !== r.side[b];
      for (const p of Object.keys(r.side)) if (n < i || t >= r.liveAt) s[p].rounds++;
      for (const k of r.kills) {
        if (k.t > lim) break;
        s[k.v].d++;
        if (enemy(k.a, k.v)) { s[k.a].k++; if (k.hs) s[k.a].hs++; } else if (k.a != null && k.a !== k.v) s[k.a].k--;
        if (enemy(k.s, k.v)) s[k.s].a++;
      }
      const hp = {};
      for (const [ht, a, v, dmg] of r.hurts) {
        if (ht > lim) break;
        const real = Math.min(dmg, hp[v] ?? 100);
        hp[v] = (hp[v] ?? 100) - real;
        if (enemy(a, v)) s[a].dmg += real;
      }
      // O total do servidor, quando existe, vale mais que a soma dos eventos.
      if (n < i) for (const [p, k, d, a] of r.totals || []) Object.assign(s[p], { k, d, a });
    }
    return s;
  }
}
/** Partida publicada no site. */
export async function loadReplay(id, { signal } = {}) {
  if (!/^[0-9a-f]{16}$/.test(id)) throw Error('Este replay não existe.');
  const r = await fetch(`partidas/${id}.bin`, { signal }); if (!r.ok) throw Error('Este replay não está mais no site.');
  const buffer = await gunzip(await r.arrayBuffer()), size = new DataView(buffer).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  const data = new Streams(buffer, 4 + size), n = meta.players.length * meta.samples, types = { pos: Int16Array, ang: Int16Array }, tracks = {};
  for (const [k, width] of meta.views) tracks[k] = types[k] || k === 'money' ? data.wide(n, width, types[k]) : data.bytes(n, width);
  return new Replay(meta, tracks);
}
