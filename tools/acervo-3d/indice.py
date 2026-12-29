"""Põe o índice do MP4 no começo, sem recodificar: o vídeo toca antes de baixar inteiro.
Uso: python indice.py video.mp4 [...]"""
import struct,sys
def caixas(b,i,f):
    while i<f:
        n,t=struct.unpack('>I4s',b[i:i+8]);c=8
        if n==1:n=struct.unpack('>Q',b[i+8:i+16])[0];c=16
        n=n or f-i;yield t,i,c,n;i+=n
def soma(m,i,f,d):
    for t,p,c,n in list(caixas(m,i,f)):
        if t in(b'trak',b'mdia',b'minf',b'stbl'):soma(m,p+c,p+n,d)
        elif t in(b'stco',b'co64'):
            k,g=('>I',4) if t==b'stco' else ('>Q',8)
            for j in range(struct.unpack('>I',m[p+12:p+16])[0]):a=p+16+j*g;m[a:a+g]=struct.pack(k,struct.unpack(k,m[a:a+g])[0]+d)
def adianta(f):
    b=open(f,'rb').read();C=list(caixas(b,0,len(b)));T=[t for t,*_ in C]
    if T.index(b'moov')<T.index(b'mdat'):return False
    parte={t:b[i:i+n] for t,i,c,n in C if t in(b'ftyp',b'moov')};m=bytearray(parte[b'moov']);soma(m,8,len(m),len(m))
    novo=parte[b'ftyp']+bytes(m)+b''.join(b[i:i+n] for t,i,c,n in C if t not in(b'ftyp',b'moov'));assert len(novo)==len(b);open(f,'wb').write(novo);return True
if __name__=='__main__':
    for f in sys.argv[1:]:print(f,'ajustado' if adianta(f) else 'já estava')
