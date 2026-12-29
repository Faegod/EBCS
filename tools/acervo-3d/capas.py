import os,sys
from PIL import Image
A='../../assets/';os.makedirs(A+'inicio',exist_ok=True)
o=Image.new('RGBA',(1600,640))
T=[round(255*(v/255)**.72) for v in range(256)]
for i in range(10):
    a=Image.open(f'retratos/{i}.png').convert('RGBA').resize((320,320),Image.LANCZOS);r,g,b,k=a.split();o.paste(Image.merge('RGBA',(r.point(T),g.point(T),b.point(T),k)),((i%5)*320,i//5*320))
o.save(A+'avatares.webp',quality=84,method=6)
def capa(pasta,q,dest,al):
    f=f'{pasta}/{q:04d}.png';f=f if os.path.exists(f) else al
    Image.open(f).convert('RGB').save(A+dest,quality=82,method=6);print(dest,f,os.path.getsize(A+dest))
capa('versus',0,'inicio/versus.webp','versus-1.5.png');capa('ataque',50,'inicio/ataque.webp','ataque-1.6.png');capa('defesa',45,'inicio/defesa.webp','defesa-1.5.png')
capa('chegada',78,'chegada-poster.webp','chegada-2.6.png');capa('premio',36,'taca-poster.webp','premio-1.2.png');capa('mix',146,'mix-poster.webp','');capa('mix',146,'acervo/mix.webp','')
print(os.path.getsize(A+'avatares.webp'))
