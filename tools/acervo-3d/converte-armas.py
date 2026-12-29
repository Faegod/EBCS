"""Converte as texturas extraídas por exporta-armas.mjs e desenha a nota da premiação."""
import sys,json,os
sys.path.insert(0,os.path.abspath('../replay-web'));import numpy as np;from PIL import Image
import converte as tex
J=json.load(open('dados/b.json'));tex.J=J
from texturas import decode
for a in J['agentes'].values():
    for p in a['partes']:
        for k in('cor','norm','metal'):
            id=p[k]
            if id:print(tex.one((id,k)))
from PIL import ImageDraw,ImageFont
im=Image.new('RGB',(512,224),(28,92,58));d=ImageDraw.Draw(im);d.rectangle((14,14,497,209),outline=(150,214,160),width=6);d.ellipse((166,22,346,202),fill=(120,190,136));d.text((256,112),'EBCS',font=ImageFont.truetype('C:/Windows/Fonts/impact.ttf',92),fill=(20,66,42),anchor='mm')
for x in(60,452):d.text((x,112),'★',font=ImageFont.truetype('C:/Windows/Fonts/seguisym.ttf',64),fill=(170,226,176),anchor='mm')
im.save('dados/tex/nota.png')
