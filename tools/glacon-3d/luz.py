"""python luz.py → suaviza e grava o mapa de luz em WebP."""
import numpy as np,os;from PIL import Image,ImageFilter
A=os.path.dirname(os.path.abspath(__file__));a=np.load(A+'/saida/luz.npy').astype(np.float32);MAX=float(os.environ.get('MAX','2'))
b=np.clip(a/MAX,0,1)**(1/2.2);im=Image.fromarray((b*255+.5).astype(np.uint8)).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(1.5));im.save(A+'/../../glacon/luz.webp',quality=88,method=6);im.resize((1024,1024),Image.LANCZOS).save(A+'/../../glacon/luz-leve.webp',quality=86,method=6)
print('media',a.mean(0).mean(0),'p99',np.percentile(a,99.5),os.path.getsize(A+'/../../glacon/luz.webp')//1024,'KB')
