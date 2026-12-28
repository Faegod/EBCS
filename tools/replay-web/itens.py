"""Prepara armas e agentes do Replay CS2 para o site.
Uso: python tools/replay-web/itens.py "D:\\Replay CS2" replay/itens"""
import base64
import gzip
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from texturas import decode, webp

root, out = sys.argv[1:3]
out = Path(out)
out.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    subprocess.run(['node', str(Path(__file__).with_name('itens.mjs')), root, tmp], check=True)
    for kind in ('armas', 'agentes'):
        j, pack, items = json.loads((Path(tmp) / f'{kind}.json').read_text('utf8')), bytearray(), []
        for i in j['imagens']:
            size, data = webp(decode(i['format'], i['width'], i['height'], base64.b64decode(i['data'])), i['limit'], 78)
            items.append([len(pack), len(data), *size])
            pack += data
        (out / f'{kind}.json').write_text(json.dumps(dict(dados=j['dados'], imagens=items), separators=(',', ':')), 'utf8')
        (out / f'{kind}.webp.bin').write_bytes(pack)
        (out / f'{kind}.bin').write_bytes(gzip.compress((Path(tmp) / f'{kind}.bruto').read_bytes(), 9, mtime=0))
print({f.name: round(f.stat().st_size / 1e6, 2) for f in sorted(out.iterdir())})
