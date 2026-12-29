"""Converte as texturas extraídas por exporta.mjs."""
import sys,json,os;from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0,os.path.abspath('../replay-web'));import numpy as np;from PIL import Image
J=json.load(open('dados/a.json'))
def use():
    u={}
    for a in J['agentes'].values():
        for p in a['partes']:
            for k in('cor','norm','metal','ao','gloss'):
                if p.get(k):u.setdefault(p[k],k)
    for a in J['agentes'].values():
        for p in a['partes']:
            if p.get('olho'):u[p['olho']['cor']]='cor';u[p['olho']['mask']]='metal'
    return u
def bc5(w,h,raw):
    import struct,io
    return Image.open(io.BytesIO(b'DDS '+struct.pack('<7I',124,0x81007,h,w,len(raw),0,1)+b'\0'*44+struct.pack('<2I4s5I',32,4,b'ATI2',0,0,0,0,0)+struct.pack('<5I',0x1000,0,0,0,0)+raw))
def one(x):
    from texturas import decode
    id,k=x;f,w,h=J['tex'][id];raw=open(f'dados/tex/{id}.bruto','rb').read();im=bc5(w,h,raw) if f=='bc5' else decode(f,w,h,raw);a=np.asarray(im.convert('RGBA')).astype(np.float32)/255
    if k=='norm':
        nx=a[...,0]+a[...,1]-1.0;ny=a[...,0]-a[...,1];nz=np.maximum(0.01,1-abs(nx)-abs(ny));n=np.stack([nx,ny,nz],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True)
        Image.fromarray(((n*.5+.5)*255).astype(np.uint8)).save(f'dados/tex/{id}.png');Image.fromarray((a[...,2]*255).astype(np.uint8)).save(f'dados/tex/{id}_r.png')
    elif k=='gloss':Image.fromarray((a[...,:2].mean(-1)*255).astype(np.uint8)).save(f'dados/tex/{id}.png')
    elif k in('metal','ao'):Image.fromarray((a[...,:3]*255).astype(np.uint8)).save(f'dados/tex/{id}.png')
    else:Image.fromarray((a[...,:3]*255).astype(np.uint8)).save(f'dados/tex/{id}.png')
    return id[:44],k,f,a.reshape(-1,4).mean(0).round(2).tolist()
if __name__=='__main__':
    with ProcessPoolExecutor(8) as e:
        r=list(e.map(one,use().items()))
    for k in('gloss',):0 and print(*[x for x in r if x[1]==k][:14],sep='\n')
