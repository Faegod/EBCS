import { Scene3D } from './cena.js';
import { Plan2D, HEX } from './planta.js';
import { loadReplay, weaponInfo, killIcon } from './replay.js';

import { mapMeta } from './mapa.js';
import { fromRecord, readDemo } from './registro.js';
// Dentro do site o player abre num quadro; sozinho, funciona pelo endereço da partida.
const embedded = parent !== window, tell = state => { if (embedded) parent.postMessage({ type: 'ebcs-replay', state }, '*'); };
const storage = (() => { try { return localStorage; } catch { return {}; } })();
const compact = matchMedia('(max-width: 900px), (max-height: 520px)'), phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Cria elementos sempre com texto puro: nomes de jogadores vêm da demo. */
function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) e[k] = v; else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v);
  e.append(...kids.flat().filter(x => x != null && x !== false)); return e;
}
const icon = (n, cls = '') => { const i = h('i', { class: 'ic ' + cls }); i.style.setProperty('--i', `url(../icones/${n}.svg)`); return i; };
const MAPS = { de_dust2: 'Dust 2', de_inferno: 'Inferno', de_cache: 'Cache', de_ancient: 'Ancient', de_anubis: 'Anubis', de_nuke: 'Nuke', de_mirage: 'Mirage' };
const mapName = m => MAPS[m] || m, mmss = s => { s = Math.max(0, Math.ceil(s)); return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; };
const REASON = { t_killed: 'CT eliminou o time', ct_killed: 'TR eliminou o time', bomb_defused: 'Bomba desarmada', bomb_exploded: 'Bomba explodiu', time_ran_out: 'Tempo esgotado' };
let toastTimer; function toast(m) { const t = $('aviso'); t.textContent = m; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 6000); }

/* ---------- Player ---------- */
const opt = Object.assign({ names: true, xray: true, trails: true, skip: true, main: '3d', side: true, speed: 1 }, JSON.parse(storage.opcoes || '{}'));
const save = () => { storage.opcoes = JSON.stringify(opt); };
let scene, plan, replay = null, ri = 0, round = null, t = 0, playing = false, sel = null, cam = 'livre', order = [], loading = null, uiAt = 0, direct = { until: 0 };
const number = p => (order.indexOf(p) + 1) % 10;

const twin = () => opt.side && !compact.matches && !replay?.poor;
function layout() {
  const p = $('palco'); p.dataset.main = opt.main; p.classList.toggle('solo', !twin()); p.classList.toggle('nolog', !replay);
  for (const b of $('principal').children) b.setAttribute('aria-pressed', String(b.dataset.v === opt.main));
  $('lado').setAttribute('aria-pressed', String(opt.side)); if (scene) scene.dirty = true; if (plan) plan.dirty = true;
}
function setCam(mode) {
  if (mode !== 'livre' && !replay) return;
  if (mode !== 'livre' && sel == null) select(order.find(p => { const a=replay.at(round,p,t); return a.alive && a.present; }) ?? order[0], true);
  if (mode === 'seguir' && cam !== 'seguir') scene?.behind(replay.at(round, sel, t).yaw);
  cam = mode; direct.until = 0; scene?.setMode(mode); for (const b of $('cameras').children) b.setAttribute('aria-pressed', String(b.dataset.c === mode)); ui();
}
function select(p, quiet) { sel = p; scene?.select(p); plan.dirty = true; if (!quiet && p != null && (cam === 'livre' || cam === 'diretor') && !replay.poor) setCam('seguir'); else if (cam === 'seguir' && p != null) scene?.behind(replay.at(round, p, t).yaw); ui(); }
function seek(v) { t = clamp(v, 0, round ? round.seconds : 0); if (scene) scene.dirty = true; if (plan) plan.dirty = true; direct.until = 0; ui(); }
function play(on = !playing) { if (!replay) { playing = false; return; } if (on && t >= round.seconds - .05) { if (ri + 1 < replay.rounds.length) setRound(ri + 1); else seek(0); } playing = on; ui(); }
function setRound(i, at) {
  ri = clamp(i, 0, replay.rounds.length - 1); round = replay.rounds[ri]; t = at ?? (replay.poor ? Math.max(0, (round.hurts[0]?.[0] ?? 0) - 3) : opt.skip ? Math.max(0, round.liveAt - 1) : 0); direct.until = 0;
  order = [...round.teams.CT.slice().sort((a, b) => a - b), ...round.teams.T.slice().sort((a, b) => a - b)];
  if (sel != null && !round.side[sel]) sel = null; if (scene?.replay === replay) { scene.setRound(round); scene.select(sel); } plan.number = number; plan.dirty = true;
  buildRound(); ui();
}
function nextKill(dir) { const k = dir > 0 ? round.kills.find(k => k.t - 2 > t + .1) : round.kills.findLast(k => k.t - 2 < t - .6); if (k) { seek(k.t - 2); if (cam === 'seguir' || cam === 'olhos') select(k.a ?? k.v, true); } else if (dir > 0 && ri + 1 < replay.rounds.length) setRound(ri + 1); else if (dir < 0 && ri) setRound(ri - 1); }
/** Diretor: vai para quem está prestes a decidir o lance. */
function director() {
  if (cam !== 'diretor' || t < direct.until || replay.poor) return;
  const k = round.kills.find(k => k.t > t - .4 && k.t < t + 4.5 && k.a != null && replay.at(round, k.a, Math.min(k.t, round.seconds)).alive && replay.at(round, k.a, t).present), b = replay.bomb(round, t);
  let p = k?.a ?? b.defusing?.p ?? (b.planting != null ? b.p : null);
  if (p == null && sel != null && replay.at(round, sel, t).present && replay.at(round, sel, t).alive && t < direct.hold) return;
  if (p == null) { // sem lance próximo: o par de adversários mais perto um do outro
    let best = Infinity; const st = order.map(i => replay.at(round, i, t));
    st.forEach((a, i) => st.forEach((c, j) => { if (a.present && c.present && a.alive && c.alive && a.side === 'T' && c.side === 'CT') { const d = Math.hypot(a.x - c.x, a.y - c.y, (a.z - c.z) * 3); if (d < best) { best = d; p = order[i]; } } }));
    p ??= order.find((_, i) => st[i].alive && st[i].present);
  }
  direct.hold = t + 6; direct.until = k ? k.t + .9 : t + 2; if (p != null && p !== sel) { sel = p; scene?.select(p); scene?.behind(replay.at(round, p, t).yaw); }
}

/* Partes que mudam só ao trocar de round */
let rows = [], events = [];
function buildRound() {
  const r = round, cts = r.ct, name = { CT: replay.meta.teams[cts], T: replay.meta.teams[cts === 'A' ? 'B' : 'A'] };
  rows = []; $('times').replaceChildren(...['CT', 'T'].map(s => h('section', { class: s.toLowerCase() }, h('h2', {}, h('span', {}, name[s]), h('small', {}, s === 'CT' ? 'CT' : 'TR')),
    h('ol', {}, order.filter(p => r.side[p] === s).map(p => {
      const e = { p, hp: h('b.hp'), bar: h('i.bar'), money: h('span.money'), kd: h('span.kd'), gear: h('span.gear'), gun: h('span.gun'), key: '' };
      e.el = h('li', {}, h('button', { onclick: () => select(p), title: 'Seguir ' + replay.players[p].name }, h('span.n', {}, String(number(p))), h('span.name', {}, replay.players[p].name), e.kd, e.hp, e.bar, e.gun, e.gear, e.money)); rows.push(e); return e.el;
    }))))) ;
  const half = i => { const a = replay.rounds[i], b = replay.rounds[i - 1]; return b && !b.knife && a.ct !== b.ct; };
  $('rounds').replaceChildren(...replay.rounds.map((x, i) => h('button', { class: `${x.winner.toLowerCase()} ${half(i) ? 'half' : ''}`, 'aria-pressed': String(i === ri), title: `${x.knife ? 'Round de faca' : 'Round ' + x.n}: ${REASON[x.reason] || x.reason || (x.winner === 'CT' ? 'CT venceu' : 'TR venceu')}`, onclick: () => setRound(i) }, x.knife ? 'Faca' : String(x.n))));
  $('rounds').children[ri].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const pct = v => (v / r.seconds * 100).toFixed(2) + '%', marks = []; $('compra').style.width = pct(r.liveAt); events = [];
  const nm = p => h('span', { class: (r.side[p] || '').toLowerCase() }, p == null ? 'Mapa' : replay.players[p].name);
  for (const k of r.kills) {
    marks.push([k.t, h('i', { class: 'kill ' + (r.side[k.a ?? k.v] || '').toLowerCase() })]);
    events.push({ t: k.t, el: killRow(k, nm) });
  }
  for (const b of r.bomb) { const x = { plant: 'plantou a bomba', defuse: 'desarmou a bomba', explode: 'A bomba explodiu' }[b.type]; if (!x || b.t > r.seconds) continue; marks.push([b.t, icon('planted_c4', 'mark ' + b.type)]); events.push({ t: b.t, el: b.type === 'explode' || b.p == null ? [icon('planted_c4'), h('span', {}, x === 'A bomba explodiu' ? x : 'Bomba: ' + x)] : [nm(b.p), icon('planted_c4'), h('span', {}, x)] }); }
  events.push({ t: r.endAt, el: [h('strong', { class: r.winner.toLowerCase() }, `${r.winner === 'CT' ? 'CT' : 'TR'} venceu`), h('span', {}, REASON[r.reason] || '')] });
  events.sort((a, b) => a.t - b.t);
  $('marcas').replaceChildren(...marks.map(([at, el]) => { el.style.left = pct(at); return el; }));
  const when = v => mmss(Math.max(0, v - r.liveAt)); $('eventos').replaceChildren(...events.map(e => e.row = h('button', { onclick: () => seek(Math.max(0, e.t - 2)) }, h('time', {}, when(e.t)), ...e.el)));
  $('linha').setAttribute('aria-valuemax', String(Math.round(r.seconds)));
}
const killRow = (k, nm) => [k.a != null && k.a !== k.v && nm(k.a), k.s != null && h('small', {}, '+ ' + replay.players[k.s].name), k.fa && icon('flashbang_assist'), icon(killIcon(k.w), 'gun'), k.wall && h('small', { title: 'Através da parede' }, 'varada'), k.smoke && h('small', { title: 'Através da fumaça' }, 'smoke'), k.noscope && h('small', {}, 'noscope'), k.blind && h('small', {}, 'cego'), k.hs && h('small.hs', { title: 'Tiro na cabeça' }, 'HS'), nm(k.v)];

function ui() {
  uiAt = performance.now(); $('play').classList.toggle('on', playing); $('play').setAttribute('aria-label', playing ? 'Pausar' : 'Tocar'); if (!replay) return;
  const r = round, c = replay.clock(r, t), b = replay.bomb(r, t), won = t >= r.endAt, sc = won ? r.score : r.before, L = r.ct, R = L === 'A' ? 'B' : 'A';
  const label = r.knife ? 'Faca' : `Round ${r.n}`, clock = c.phase === 'freeze' ? 'Compra ' + mmss(c.left) : c.phase === 'end' ? (r.winner === 'CT' ? 'CT venceu' : 'TR venceu') : c.phase === 'bomb' ? 'Bomba ' + mmss(c.left) : mmss(c.left);
  const key = [ri, clock, sc.A, sc.B, b.defusing?.p].join(); if ($('placar').dataset.k !== key) { $('placar').dataset.k = key; $('placar').replaceChildren(h('span.t.ct', {}, replay.meta.teams[L]), h('b.ct', {}, String(sc[L])), h('span', { class: 'clock ' + c.phase }, h('small', {}, label), h('strong', {}, clock)), h('b.t', {}, String(sc[R])), h('span.t.t2', {}, replay.meta.teams[R])); }
  const st = replay.stats(ri, t);
  for (const e of rows) {
    const a = replay.at(r, e.p, t), w = weaponInfo(replay.meta.weapons[a.weapon]), inv = replay.inventory(r, e.p, t).map(i => weaponInfo(replay.meta.weapons[i])).filter(Boolean);
    const nades = inv.filter(x => x.kind === 'grenade').map(x => x.icon).sort(), gun = inv.find(x => x.kind === 'rifle') || inv.find(x => x.kind === 'pistol') || w, bomb = b.mode === 'carried' && b.p === e.p, s = st[e.p];
    const k = [a.alive, a.hp, a.armor > 0, a.helmet, a.defuser, a.money, gun?.icon, nades, bomb, s.k, s.d, e.p === sel].join(); if (k === e.key) continue; e.key = k;
    e.el.className = `${a.alive ? '' : 'dead'} ${e.p === sel ? 'sel' : ''}`; e.hp.textContent = a.alive ? a.hp : ''; e.bar.style.setProperty('--hp', a.alive ? a.hp / 100 : 0); e.bar.classList.toggle('low', a.hp <= 25);
    e.money.textContent = a.money == null ? '' : '$' + a.money; e.kd.textContent = `${s.k}/${s.d}`; e.gun.replaceChildren(...(a.alive && gun ? [icon(gun.icon, 'gun')] : []));
    e.gear.replaceChildren(...(a.alive ? [bomb && icon('c4', 'c4'), a.defuser && icon('defuser'), a.armor > 0 && icon(a.helmet ? 'armor_helmet' : 'armor'), ...nades.map(n => icon(n))].filter(Boolean) : []));
  }
  let cur = -1; events.forEach((e, i) => { e.row.classList.toggle('past', e.t <= t); if (e.t <= t) cur = i; }); if (cur !== ui.cur) { ui.cur = cur; const row = events[cur]?.row, box = $('eventos'); if (row) box.scrollTop = row.offsetTop - box.clientHeight / 2; }
  const feed = r.kills.filter(k => k.t <= t && t - k.t < 6), fk = ri + ':' + feed.map(k => k.t).join(); if ($('mortes').dataset.k !== fk) { $('mortes').dataset.k = fk; $('mortes').replaceChildren(...feed.map(k => h('div', {}, ...killRow(k, p => h('span', { class: (r.side[p] || '').toLowerCase() }, p == null ? '' : replay.players[p].name))))); }
  const f = $('foco'); if (sel != null && cam !== 'livre') {
    const a = replay.at(r, sel, t), w = weaponInfo(replay.meta.weapons[a.weapon]), s = st[sel], place = replay.place(r, sel, t), kk = [sel, a.hp, a.armor, w?.name, a.ammo, place, s.k, s.a, s.d, a.alive].join();
    if (f.dataset.k !== kk) { f.dataset.k = kk; f.className = 'focus ' + a.side.toLowerCase(); f.replaceChildren(...[h('strong', {}, replay.players[sel].name), h('span', {}, a.alive ? place : 'Morto'), a.alive && h('span', {}, h('b', {}, String(a.hp)), ' vida', ...(replay.poor ? [] : ['  ', h('b', {}, String(a.armor)), ' colete'])), a.alive && w && h('span.arma', {}, icon(w.icon, 'gun'), w.kind === 'rifle' || w.kind === 'pistol' ? `${w.name}${a.ammo == null ? '' : '  ' + a.ammo}` : w.name), h('span', {}, `${s.k} / ${s.d} / ${s.a}`)].filter(Boolean)); }
    f.hidden = false;
    $('clarao').style.opacity = cam === 'olhos' && a.alive ? clamp(a.flash / 2.2, 0, .96) : 0;
  } else { f.hidden = true; $('clarao').style.opacity = 0; }
  for (const x of $('velocidade').children) x.setAttribute('aria-pressed', String(Number(x.dataset.s) === opt.speed));
  progress();
}
function progress() { const p = t / round.seconds * 100; $('feito').style.width = $('cursor').style.left = p.toFixed(3) + '%'; const v = mmss(Math.max(0, Math.floor(t))), all = mmss(Math.floor(round.seconds)); if ($('tempo').dataset.k !== v + all) { $('tempo').dataset.k = v + all; $('tempo').replaceChildren(v, h('span', {}, ' / ' + all)); $('linha').setAttribute('aria-valuenow', String(Math.round(t))); $('linha').setAttribute('aria-valuetext', v); } }

let lastFrame = 0;
function loop(now) {
  const dt = Math.min(.1, (now - lastFrame) / 1000); lastFrame = now;
  if (round !== undefined && !loading && plan && mapName_) {
    if (playing) { t += dt * opt.speed; if (t >= round.seconds) { if (ri + 1 < replay.rounds.length) setRound(ri + 1); else { t = round.seconds; playing = false; ui(); } } director(); }
    if (scene?.map && (opt.main === '3d' || twin())) scene.frame(t, dt * (playing ? opt.speed : 1), playing);
    if (opt.main === '2d' || twin()) { if (playing || plan.dirty || plan.cw !== plan.canvas.clientWidth || plan.ch !== plan.canvas.clientHeight) { plan.cw = plan.canvas.clientWidth; plan.ch = plan.canvas.clientHeight; plan.draw(replay, round, t, { selected: sel, names: opt.names && (opt.main === '2d'), trails: opt.trails }); } }
    if (playing) { progress(); if (now - uiAt > 90) ui(); }
  }
  requestAnimationFrame(loop);
}

/* ---------- Abertura ---------- */
const parse = () => Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
const wait = (text, p) => { $('espera').hidden = !text; if (text) { $('etapa').textContent = text; $('barra').hidden = p == null; $('barra').value = p ?? 0; } };
let mapName_ = null, building = null, sent = null, arrived;
/** O cenário 3D só é baixado quando alguém pede para vê-lo. */
function need3D() {
  if (!mapName_ || replay?.poor || !(opt.main === '3d' || twin())) return Promise.resolve();
  if (building?.map === mapName_) return building.done;
  const map = mapName_, signal = session.signal, show = () => { if (building?.map === map && !scene?.map) $('carga').hidden = false; };
  const done = (async () => {
    if (!scene) {
      try { scene = new Scene3D($('c3'), $('etiquetas'), phone); } catch { throw Error('Este navegador está sem aceleração gráfica (WebGL 2). A partida continua em 2D.'); }
      scene.onpick = p => select(p); scene.onfree = () => { if (cam !== 'livre') setCam('livre'); }; apply();
      $('c3').addEventListener('webglcontextlost', e => { e.preventDefault(); play(false); toast('Faltou memória para o 3D neste aparelho. Continuando em 2D.'); scene = null; building = { map, done: Promise.resolve(), lost: true }; swap('2d'); });
    }
    show(); if (scene.map?.name !== map) await scene.setMap(map, { signal, onProgress: p => { $('carga3').value = p; $('cargan').textContent = Math.round(p * 100) + '%'; } }); else scene.overview(true);
    signal.throwIfAborted(); if (replay) { scene.setReplay(replay); scene.setRound(round); }
    $('corte').value = 100; scene.map.setCut(1e5); const mode = cam; scene.setMode(mode); scene.select(sel); if (mode !== 'livre' && sel != null) scene.behind(replay.at(round, sel, t).yaw); scene.dirty = true;
  })();
  building = { map, done };
  done.catch(e => { if (signal.aborted) return; console.error(e); building = { map, done: Promise.resolve(), failed: true }; toast(e instanceof TypeError ? 'O mapa 3D não carregou. Confira a internet e toque em 3D de novo.' : e.message); if (replay) swap('2d', true); else throw e; }).finally(() => { if (building?.map === map) $('carga').hidden = true; }).catch(() => {});
  return done;
}
let session = new AbortController();
async function route() { tell('loading');
  const q = parse(); session.abort(); const ctl = session = new AbortController(); loading = ctl; play(false); if (scene) scene.clearReplay(); building = null; replay = null; sel = null; ui.cur = null; mapName_ = null;
  for (const id of ['placar', 'mortes', 'foco']) delete $(id).dataset.k; // nada da partida anterior pode sobrar na tela
  try {
    let data = null; wait('Abrindo o replay');
    if (q.r) data = await loadReplay(q.r, { signal: ctl.signal });
    else if (q.espera) {
      const item = sent || await new Promise(r => { arrived = r; tell('waiting'); }); ctl.signal.throwIfAborted();
      data = item.file ? await readDemo(item.file, { signal: ctl.signal, onStep: s => wait(s) }) : fromRecord(item.record, item.title);
    } else if (!q.m) return location.replace('../draft.html#acervo');
    const map = data ? data.meta.map : q.m; if (!Object.hasOwn(MAPS, map)) throw Error('Este mapa não está no site.');
    const meta = await mapMeta(map, ctl.signal); plan ||= Object.assign(new Plan2D($('c2')), { onpick: p => select(p) }); await plan.setMap(meta); ctl.signal.throwIfAborted();
    $('mapa').textContent = mapName(map); $('arquivo').textContent = data ? data.meta.file : 'Sem partida'; document.title = `${mapName(map)} · Replay EBCS`;
    $('andares').hidden = plan.levels.length < 2; levels('auto'); replay = data; round = null; t = 0; cam = 'livre'; mapName_ = map;
    const P = $('player').classList; P.toggle('nodemo', !data); P.toggle('poor', !!data?.poor); $('aviso2d').hidden = !data?.poor;
    $('principal').children[0].disabled = !!data?.poor; $('principal').children[0].title = data?.poor ? 'Só há o log desta partida. O 3D precisa da demo.' : '';
    if (q.v === '2d' || q.v === '3d') opt.main = q.v; if (data?.poor) opt.main = '2d'; layout();
    if (data) {
      const start = q.n != null ? data.rounds.findIndex(r => r.n === Number(q.n)) : data.rounds.findIndex(r => !r.knife); setRound(Math.max(0, start), q.t != null ? Number(q.t) : undefined);
      if (q.p) select(clamp(Number(q.p) | 0, 0, data.players.length - 1), true); if (!data.poor) setCam(['livre', 'seguir', 'olhos', 'diretor'].includes(q.c) ? q.c : 'diretor');
    } else setCam('livre');
    if (opt.main === '3d') { wait(null); $('carga').hidden = false; await need3D().catch(() => {}); } else need3D();
    ctl.signal.throwIfAborted(); loading = null; wait(null); if (plan) plan.dirty = true; tell('ready');
    if (data && !q.t && !matchMedia('(prefers-reduced-motion: reduce)').matches) play(true);
  } catch (e) { if (ctl.signal.aborted) return; console.error(e); loading = null; wait(e instanceof TypeError ? 'Sem conexão com o site. Confira a internet e tente de novo.' : e.message); $('sair').hidden = false; }
}
addEventListener('message', e => {
  if (!embedded || e.source !== parent || e.data?.type !== 'ebcs-replay') return; const { file, record, title } = e.data;
  if (file instanceof File || record) { sent = { file, record, title: String(title || '').slice(0, 80) }; arrived?.(sent); }
});
function levels(v) { plan.level = v === '0' || v === '1' ? Number(v) : v; for (const b of $('andares').children) b.setAttribute('aria-pressed', String(b.dataset.l === v)); plan.dirty = true; }
function table() {
  if (!replay) return; const st = replay.stats(ri, t), r = round;
  const side = s => h('table', { class: s.toLowerCase() }, h('caption', {}, `${replay.meta.teams[s === 'CT' ? r.ct : r.ct === 'A' ? 'B' : 'A']} (${s === 'CT' ? 'CT' : 'TR'})`), h('thead', {}, h('tr', {}, ['Jogador', 'K', 'D', 'A', 'HS', 'ADR'].map(x => h('th', {}, x)))),
    h('tbody', {}, r.teams[s].slice().sort((a, b) => st[b].k - st[a].k || st[b].dmg - st[a].dmg).map(p => h('tr', {}, h('td', {}, replay.players[p].name), ...[st[p].k, st[p].d, st[p].a, st[p].k > 0 ? Math.round(st[p].hs / st[p].k * 100) + '%' : '–', st[p].rounds ? Math.round(st[p].dmg / st[p].rounds) : '–'].map(x => h('td', {}, String(x)))))));
  dialog('Placar até este momento', side('CT'), side('T'));
}
const HELP = [['Espaço', 'Tocar ou pausar'], ['← →', 'Voltar ou avançar 5 segundos'], [', .', 'Morte anterior ou próxima'], ['↑ ↓', 'Round anterior ou próximo'], ['1 a 0', 'Escolher jogador'], ['C', 'Trocar de câmera'], ['V', 'Alternar entre 3D e 2D'], ['B', 'Mostrar ou esconder a segunda vista'], ['W A S D, Q E', 'Mover a câmera livre'], ['Mouse', 'Arraste para girar, botão direito para mover, roda para aproximar'], ['G', 'Ver o mapa todo'], [embedded ? 'P' : 'Tab', 'Placar individual'], ['F', 'Tela cheia']];
const dialog = (title, ...kids) => { const d = $('dialogo'); d.replaceChildren(h('header', {}, h('h2', {}, title), h('button.ghost', { onclick: () => d.close() }, 'Fechar')), ...kids); if (!d.open) d.showModal(); };
const help = () => dialog('Atalhos', h('dl', {}, HELP.flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])));
$('dialogo').addEventListener('click', e => { if (e.target === $('dialogo')) $('dialogo').close(); });

if (embedded) {
  $('tabela').title = 'Placar individual (P)';
  addEventListener('keydown',e=>{ if (e.key==='Escape' && !$('dialogo').open && !document.fullscreenElement) tell('close'); });
}
$('voltar').onclick = $('sair').onclick = () => { if (embedded) tell('close'); else location.href = '../draft.html#acervo'; }; $('play').onclick = () => play(); $('antes').onclick = () => nextKill(-1); $('depois').onclick = () => nextKill(1); $('tabela').onclick = table; $('ajuda').onclick = help;
$('geral').onclick = () => { setCam('livre'); scene?.overview(); };
const full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); $('tela').onclick = full;
const swap = (v, quiet) => { if (v === '3d' && replay?.poor) return; if (v === '3d' && building?.lost) return toast('O 3D não coube na memória deste aparelho.'); if (building?.failed && !quiet) building = null; opt.main = v; if (!quiet) save(); layout(); need3D(); }, toggleSide = () => { opt.side = !opt.side; save(); layout(); need3D(); };
compact.addEventListener('change', () => { layout(); need3D(); });
$('opcoes').onclick = () => { const o = $('lista'), on = o.classList.toggle('open'); $('opcoes').setAttribute('aria-expanded', String(on)); };
$('tela').hidden = !document.fullscreenEnabled;
$('principal').onclick = e => { if (e.target.dataset.v) swap(e.target.dataset.v); }; $('lado').onclick = toggleSide;
$('cameras').onclick = e => { if (e.target.dataset.c) setCam(e.target.dataset.c); }; $('andares').onclick = e => { if (e.target.dataset.l) levels(e.target.dataset.l); };
$('velocidade').onclick = e => { if (e.target.dataset.s) { opt.speed = Number(e.target.dataset.s); save(); ui(); } };
$('controles').addEventListener('click', e => { const j = e.target.dataset?.j; if (j) seek(t + Number(j)); });
$('corte').oninput = e => { if (!scene?.map) return; const m = scene.map.meta, v = e.target.value / 100, pts = [...m.spawns.ct, ...m.spawns.t, ...m.sites.map(s => [0, 0, s.at[2] ?? 0])].map(p => p[2]), lo = Math.min(...pts) - (m.radar.levels.length > 1 ? 380 : 40), hi = Math.max(...pts) + 700; scene.map.setCut(v >= 1 ? 1e5 : lo + (hi - lo) * v); scene.dirty = true; };
for (const [id, k] of [['onomes', 'names'], ['oraio', 'xray'], ['otraj', 'trails'], ['ocompra', 'skip']]) { $(id).checked = opt[k]; $(id).onchange = e => { opt[k] = e.target.checked; save(); apply(); e.target.blur(); }; }
const apply = () => { if (scene) { Object.assign(scene.options, { names: opt.names, xray: opt.xray, trails: opt.trails }); scene.dirty = true; } if (plan) plan.dirty = true; };
{ const line = $('linha'); let drag = false; const at = e => { const b = line.getBoundingClientRect(); seek((e.clientX - b.left) / b.width * round.seconds); };
  line.addEventListener('pointerdown', e => { if (!round) return; drag = true; line.setPointerCapture(e.pointerId); at(e); }); line.addEventListener('pointermove', e => { if (drag) at(e); }); line.addEventListener('pointerup', () => { drag = false; }); line.addEventListener('pointercancel', () => { drag = false; }); }
addEventListener('keydown', e => {
  if (loading || e.ctrlKey || e.altKey || e.metaKey) return; const k = e.key.toLowerCase(), typing = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
  if (embedded && (k === 'tab' || (k === ' ' && e.target.closest('button')))) return;
  if ($('dialogo').open) { if (k === 'tab') { e.preventDefault(); $('dialogo').close(); } return; } if (typing) return;
  if ('wasdqe'.includes(k) && k.length === 1) { scene?.keys.add(k); return; }
  const run = { ' ': () => play(), arrowleft: () => seek(t - 5), arrowright: () => seek(t + 5), ',': () => nextKill(-1), '.': () => nextKill(1), arrowup: () => setRound(ri - 1), arrowdown: () => setRound(ri + 1), c: () => { const m = ['livre', 'seguir', 'olhos', 'diretor']; setCam(m[(m.indexOf(cam) + 1) % 4]); }, [embedded ? 'p' : 'tab']: table }[k];
  const any = { v: () => swap(opt.main === '3d' ? '2d' : '3d'), b: toggleSide, g: () => $('geral').click(), h: help, f: full }[k];
  if (run && replay) { e.preventDefault(); run(); } else if (any) { e.preventDefault(); any(); } else if (/^\d$/.test(k) && replay) { const p = order[(Number(k) + 9) % 10]; if (p != null) select(p); }
});
addEventListener('keyup', e => scene?.keys.delete(e.key.toLowerCase())); addEventListener('blur', () => scene?.keys.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden && playing) play(false); });
addEventListener('hashchange', route); requestAnimationFrame(loop); route();
// Usado pelos testes automáticos.
window.player = { get t() { return t; }, get round() { return round; }, get replay() { return replay; }, get scene() { return scene; }, get plan() { return plan; }, get sel() { return sel; }, get cam() { return cam; }, get playing() { return playing; }, get loading() { return !!loading; }, seek, setRound, setCam, select, play };
