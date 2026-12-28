"""Publica no site uma partida já importada no Replay CS2.
Uso: python tools/replay-web/partida.py "D:\\Replay CS2" ID --data 2026-06-22 --titulo "Mix na Glacon"
     acrescente --jogo 5 para ligar a demo ao jogo 5 do campeonato com a mesma data e título.
Só saem dados de jogo e nicks. Não há Steam ID, chat, IP nem o arquivo original."""
import argparse
import gzip
import json
import re
from collections import defaultdict
from pathlib import Path

import numpy as np

SITE = Path(__file__).resolve().parents[2]


def pack(a):
    """Diferença entre vizinhos, com os bytes alto e baixo separados. Ver Streams em replay/js/dados.js."""
    out = []
    for c in range(a.shape[1]):
        v = a[:, c].astype(np.int64)
        d = np.diff(v, prepend=0)
        if a.itemsize == 2:
            d = (d + 32768) % 65536 - 32768
            z = np.where(d >= 0, d * 2, -d * 2 - 1).astype(np.uint16)
            out += [(z & 255).astype(np.uint8).tobytes(), (z >> 8).astype(np.uint8).tobytes()]
        else:
            out.append((d & 255).astype(np.uint8).tobytes())
    return b''.join(out)


def totals(j):
    n = len(j['players'])
    s = [defaultdict(float) for _ in range(n)]
    for r in j['rounds']:
        if r.get('knife'):
            continue
        side = {p: k for k in ('CT', 'T') for p in r['teams'][k]}
        foe = lambda a, b: a is not None and b is not None and side.get(a) != side.get(b)  # noqa: E731,B023
        for p in side:
            s[p]['rounds'] += 1
        for i, k in enumerate(sorted(r['kills'], key=lambda k: k['t'])):
            s[k['v']]['deaths'] += 1
            if foe(k['a'], k['v']):
                s[k['a']]['kills'] += 1
                s[k['a']]['firstKills'] += i == 0
            elif k['a'] is not None and k['a'] != k['v']:
                s[k['a']]['kills'] -= 1
            if foe(k['s'], k['v']):
                s[k['s']]['assists'] += 1
        hp = {}
        for _, a, v, dmg, *_ in r['hurts']:
            real = min(dmg, hp.get(v, 100))
            hp[v] = hp.get(v, 100) - real
            if foe(a, v):
                s[a]['damage'] += real
    return s


def main():
    q = argparse.ArgumentParser()
    q.add_argument('origem')
    q.add_argument('id')
    q.add_argument('--data', required=True)
    q.add_argument('--titulo', required=True)
    q.add_argument('--jogo', type=int)
    a = q.parse_args()
    if not re.fullmatch(r'[0-9a-f]{16}', a.id) or not re.fullmatch(r'\d{4}-\d\d-\d\d', a.data):
        raise SystemExit('Confira o ID da partida e a data AAAA-MM-DD.')
    src = Path(a.origem) / 'data/replays' / a.id
    j, raw = json.loads((src / 'replay.json').read_text('utf8')), (src / 'tracks.bin').read_bytes()
    if not (SITE / 'replay/maps' / j['map'] / 'mapa.json').exists():
        raise SystemExit('O mapa desta partida ainda não está no site.')
    np_, n = len(j['players']), j['samples']
    kinds = dict(pos='<i2', ang='<i2', money='<u2', hp='u1', armor='u1', flags='u1', weapon='u1', ammo='u1', flash='u1')
    # 16 posições por segundo: o player interpola e o arquivo cai pela metade.
    keep, at = [], 0
    for r in j['rounds']:
        take = np.arange(r['sample'], r['sample'] + r['samples'], 2)
        keep.append(take)
        r['sample'], r['samples'] = at, len(take)
        at += len(take)
        for g in r['grenades']:
            g['path'] = [[round(p[0], 2), *(round(v) for v in p[1:])] for i, p in enumerate(g['path']) if i % 2 == 0 or i == len(g['path']) - 1]
            if g.get('at'):
                g['at'] = [round(v) for v in g['at']]
        for k in ('start', 'live', 'end', 'stop'):
            r.pop(k)
        r['hurts'] = [h[:4] for h in r['hurts']]
        r['shots'] = [s[:2] for s in r['shots']]
    keep = np.concatenate(keep)
    body, views = [], []
    for k, t in kinds.items():
        off, size, width = j['views'][k]
        arr = np.frombuffer(raw[off:off + size], t).reshape(np_, n, width)[:, keep].reshape(-1, width)
        body.append(pack(arr))
        views.append([k, width])
    s = totals(j)
    meta = dict(format=2, map=j['map'], file=a.titulo, rate=j['rate'] / 2, samples=at, views=views, weapons=j['weapons'], placeNames=j['placeNames'], players=j['players'], teams=j['teams'], score=j['score'], rounds=j['rounds'])
    head = json.dumps(meta, ensure_ascii=False, separators=(',', ':')).encode()
    if re.search(rb'7656119\d{10}|STEAM_|\[U:1:|\d+\.\d+\.\d+\.\d+', head):
        raise SystemExit('Há um identificador que não pode ser publicado.')
    out = SITE / 'replay/partidas' / (a.id + '.bin')
    out.parent.mkdir(parents=True, exist_ok=True)
    data = gzip.compress(len(head).to_bytes(4, 'little') + head + b''.join(body), 9, mtime=0)
    out.write_bytes(data)
    name = {'de_dust2': 'Dust II'}.get(j['map'], j['map'][3:].capitalize())
    rows = [dict(nick=p['name'], team=j['teams'][p['team']], kills=int(s[i]['kills']), deaths=int(s[i]['deaths']), assists=int(s[i]['assists']), firstKills=int(s[i]['firstKills']),
                 adr=round(s[i]['damage'] / s[i]['rounds'], 1)) for i, p in enumerate(j['players']) if s[i]['rounds'] >= 3]
    item = dict(id=a.id, title=a.titulo, date=a.data, map=name, a=j['teams']['A'], b=j['teams']['B'], score=f"{j['score']['A']} × {j['score']['B']}", rows=rows)
    if a.jogo:
        item['jogo'] = a.jogo
    path = SITE / 'replay-partidas.js'
    head = '// Gerado por tools/replay-web/partida.py\nglobalThis.EBCSPartidas='
    old = json.loads(path.read_text('utf8')[len(head):].rstrip().rstrip(';')) if path.exists() else []
    path.write_text(head + json.dumps([x for x in old if x['id'] != a.id] + [item], ensure_ascii=False, indent=1) + ';\n', 'utf8', newline='\n')
    print(name, item['score'], len(rows), 'jogadores', round(len(data) / 1e6, 2), 'MB')


if __name__ == '__main__':
    main()
