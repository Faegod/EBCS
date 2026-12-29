"""O computador da Glacon: gabinete com lateral de vidro, duas ventoinhas grandes na frente e tudo montado por dentro.
Visto de frente para -y: frente do gabinete em +x, traseira em -x."""
from kit import *
import random
def ventoinha(n,pai,loc,rot,R,pas=9,quadro=True,luz='led',seg=48):
    """Nó fixo com moldura e aro de luz, mais um nó que gira em torno do próprio eixo z."""
    no(n,pai,loc);NOS[n]['e'].rotation_euler=rot;NOS[n]['extra']['r']=[round(a,5) for a in rot]
    L=R*2.09;t=.025
    if quadro:
        prisma(n,'preto',rr(L,L,.012),t,(0,0,-t/2),r=.0012,furos=[circ(R*.985,seg)])
        for sx in(-1,1):
            for sy in(-1,1):cil(n,'aco',.0032,.0015,(sx*(L/2-.0085),sy*(L/2-.0085),t/2),seg=12)
    anel(n,luz,R*.945,R*.036,(0,0,t*.36),seg=seg,s2=8,esc=.9);anel(n,luz,R*.945,R*.022,(0,0,-t*.36),seg=seg,s2=6)
    for a in range(4):
        q=a*pi/2+pi/4;cx(n,'preto',(R*.98,.006,.003),(math.cos(q)*R*.49,math.sin(q)*R*.49,-t*.42),r=.0008,seg=1,rot=(0,0,q))
    cil(n,'preto',R*.25,.004,(0,0,-t*.42),seg=28)
    g=n+'.gira';no(g,n,(0,0,0),gira=1)
    torno(g,'preto_brilho',[(0,t*.40),(R*.17,t*.40),(R*.235,t*.33),(R*.25,t*.2),(R*.25,-t*.32),(0,-t*.32)],seg=32);cil(g,luz+'_fraco',R*.15,.0006,(0,0,t*.405),seg=28)
    for k in range(pas):
        a0=2*pi*k/pas
        def F(u,v):
            r=R*(.24+.665*u);a=a0+(.10+.40*u*u)+(v-.5)*(.62-.12*u);z=(v-.5)*t*.72*(1-.28*u)
            return (r*math.cos(a),r*math.sin(a),z)
        o=malha(g,'pa',F,6,4)
def pc():
    X,Y,Z=.44,.215,.46;x0,x1=-X/2,X/2;y0,y1=-Y/2,Y/2;random.seed(4)
    no('pc');n='pc'
    # estrutura
    cx(n,'preto',(X,Y,.012),(0,0,.022),r=.003);cx(n,'preto',(X,Y,.012),(0,0,Z-.006),r=.003)
    cx(n,'preto',(X-.004,.004,Z-.04),(0,y1-.002,Z/2+.008),r=.0008)
    for x in(x0+.006,x1-.006):
        for y in(y0+.006,y1-.006):cx(n,'preto',(.012,.012,Z-.03),(x,y,Z/2+.01),r=.0025)
    cx(n,'preto',(.012,Y,.014),(x1-.006,0,.035),r=.002);cx(n,'preto',(.012,Y,.012),(x1-.006,0,Z-.016),r=.002)
    for sx in(-1,1):
        for sy in(-1,1):cil(n,'borracha',.014,.016,(sx*.17,sy*.075,.008),seg=20,ch=.002);cil(n,'aco',.0145,.003,(sx*.17,sy*.075,.015),seg=20)
    # tampa superior com grade e botões
    cx(n,'grade',(.27,.13,.003),(-.045,0,Z+.0012),r=.001)
    cil(n,'preto_brilho',.0085,.004,(.165,.045,Z+.002),seg=24,ch=.001);anel(n,'led',.0098,.0008,(.165,.045,Z+.001),seg=24,s2=6)
    for k in range(2):cx(n,'azul_usb',(.014,.006,.002),(.165,.018-.02*k,Z+.0006),r=.0004)
    for k in range(2):cil(n,'aco',.003,.002,(.165,-.022-.012*k,Z+.0006),seg=12)
    # traseira: chapa, espelho das portas e slots
    cx(n,'preto',(.004,Y-.02,.10),(x0+.002,0,.085),r=.0006);cx(n,'preto',(.004,Y-.02,.012),(x0+.002,0,Z-.018),r=.0006)
    for k in range(4):cx(n,'aco',(.003,.118,.0105),(x0+.004,.018,.158+.0195*k),r=.0008,seg=1)
    # cobertura da fonte, com respiros e placa
    cx(n,'preto',(X-.03,Y-.022,.004),(-.006,.002,.118),r=.001);cx(n,'preto',(X-.03,.003,.092),(-.006,y0+.014,.072),r=.0008)
    for k in range(11):cx(n,'vazio',(.0045,.0012,.044),(.075+.0098*k,y0+.0122,.072),r=.002,seg=2,rot=(0,.22,0))
    placa(n,'txt_fonte',.10,.025,(-.125,y0+.0121,.072))
    cx(n,'led',(X-.05,.0014,.0022),(-.006,y0+.0124,.1135),r=.0006,seg=1)
    # bandeja da placa-mãe
    cx(n,'preto',(X-.05,.003,Z-.15),(-.012,y1-.020,.285),r=.0008)
    for z in(.17,.30,.41):cx(n,'borracha',(.016,.004,.042),(.092,y1-.0225,z-.01),r=.007,seg=4)
    # filete de luz no teto e na bandeja
    cx(n,'led',(X-.07,.004,.003),(0,y1-.026,Z-.0145),r=.001,seg=1)
    # frente: duas ventoinhas grandes
    for k,z in enumerate((.1385,.3505)):ventoinha('pc.fan%d'%k,'pc',(x1-.014,0,z),(0,pi/2,0),.0985)
    ventoinha('pc.fan2','pc',(x0+.044,-.002,.372),(0,pi/2,0),.0575,pas=9,seg=40)
    # radiador de 120 mm na traseira, com aletas
    no('pc.cooler','pc',(0,0,0),foco=1);c='pc.cooler'
    rx=x0+.0175;cx(c,'preto',(.024,.122,.012),(rx,-.002,.440),r=.003);cx(c,'preto',(.024,.122,.017),(rx,-.002,.301),r=.003)
    for y in(-.0605,.0565):cx(c,'preto',(.024,.004,.13),(rx,y,.371),r=.001,seg=1)
    for k in range(11):cx(c,'preto',(.021,.0032,.126),(rx,-.0525+.0101*k,.371),r=.0008,seg=1)
    for k in range(10):
        P=[(rx,-.0475+.0101*k+(.0032 if i%2 else -.0032),.309+.0042*i) for i in range(31)];tubo(c,'aluminio',P,.0005,s2=3,liso=False)
    # placa-mãe
    no('pc.placa','pc',(-.085,y1-.0225,.292));m='pc.placa';W=.236
    placa(m,'pcb',W,W,(0,-.0036,0));cx(m,'pcb_borda',(W,.0018,W),(0,-.0026,0),r=.0002,seg=1)
    for sx in(-1,0,1):
        for sz in(-1,0,1):
            if (sx,sz)!=(0,0):cil(m,'aco',.0034,.0016,(sx*.109,-.0045,sz*.109),(pi/2,0,0),seg=12,ch=.0004)
    # dissipadores com ranhuras
    def dis(x,z,w,h,p,eixo,q=5):
        cx(m,'aluminio_preto',(w,p*.55,h),(x,-.0036-p*.275,z),r=.0018)
        for k in range(q):
            t=(k+.5)/q-.5;cx(m,'aluminio_preto',(w/q*.62,p*.5,h*.97) if eixo=='x' else (w*.97,p*.5,h/q*.62),(x+(t*w if eixo=='x' else 0),-.0036-p*.74,z+(t*h if eixo=='z' else 0)),r=.0012,seg=2)
    dis(-.066,.052,.023,.082,.030,'z',8);dis(-.006,.103,.078,.021,.024,'x',8);cx(m,'preto_brilho',(.026,.032,.088),(-.103,-.0196,.052),r=.004);placa(m,'txt_placa',.070,.012,(-.103,-.0359,.052),(pi/2,-pi/2,0))
    dis(.072,-.075,.046,.046,.010,'x',1);placa(m,'txt_chip',.034,.034,(.072,-.0140,-.075));cx(m,'aluminio_preto',(.088,.0055,.022),(-.022,-.0068,-.062),r=.0018);placa(m,'txt_m2',.070,.012,(-.022,-.0097,-.062))
    # fases, capacitores e pequenos componentes
    for k in range(8):cx(m,'cinza',(.0075,.0048,.0075),(-.0475,-.006,.018+.0098*k),r=.0012)
    for k in range(6):cx(m,'cinza',(.0075,.0048,.0075),(-.035+.0098*k,-.006,.0855),r=.0012)
    for k in range(9):cil(m,'aco',.0026,.0062,(-.0385+.0002*k,-.0066,.014+.0082*k),(pi/2,0,0),seg=12,ch=.0006)
    for k in range(6):cil(m,'aco',.0032,.007,(-.105+.0085*k,-.007,-.112),(pi/2,0,0),seg=12,ch=.0006)
    for k in range(120):
        x,z=random.uniform(-.112,.112),random.uniform(-.113,.112)
        if -.05<x<.10 and .0<z<.09:continue
        cx(m,random.choice(['cinza','smd','smd2']),(random.choice([.0016,.0024,.004]),.0011,random.choice([.0012,.0022])),(x,-.0041,z),r=0)
    # soquete e pentes
    cx(m,'aco',(.052,.0032,.056),(-.004,-.0052,.043),r=.0015);cx(m,'preto_brilho',(.045,.0034,.045),(-.004,-.0056,.043),r=.0008)
    for k in range(4):
        x=.054+.0098*k;cx(m,'slot',(.0068,.0062,.134),(x,-.0066,.035),r=.0008,seg=1)
        for z in(-.0335,.1035):cx(m,'cinza',(.0066,.010,.006),(x,-.0085,z),r=.001,seg=1)
    cx(m,'slot_aco',(.090,.0095,.0075),(-.040,-.0082,-.030),r=.0009,seg=1);cx(m,'slot',(.086,.0098,.0035),(-.040,-.0084,-.030),r=.0004,seg=1)
    cx(m,'slot',(.022,.0085,.0066),(-.074,-.0078,-.090),r=.0008,seg=1);cx(m,'slot',(.090,.0085,.0066),(-.040,-.0078,-.101),r=.0008,seg=1)
    cx(m,'slot',(.0095,.011,.052),(.1105,-.0091,.050),r=.0008,seg=1)
    for k in range(2):cx(m,'slot',(.013,.008,.014),(.110,-.0076,-.036-.0165*k),r=.0008,seg=1)
    # processador (aparece quando a bomba sai)
    no('pc.cpu','pc',(-.089,y1-.0225-.0074,.335),foco=1);c2='pc.cpu'
    cx(c2,'pcb_borda',(.0375,.0012,.045),(0,0,0),r=.0002,seg=1);prisma(c2,'ihs',rr(.0335,.0405,.003),.0022,(0,-.0004,0),(pi/2,0,0),r=.0005);cx(c2,'ihs',(.028,.0014,.0335),(0,-.0030,0),r=.0006);placa(c2,'txt_cpu',.026,.0315,(0,-.00378,0))
    # bomba do water cooler
    no('pc.bomba','pc',(-.089,y1-.0225-.0125,.335));b='pc.bomba'
    R=(pi/2,0,0);cil(b,'cobre',.026,.003,(0,.0005,0),R,seg=40);torno(b,'preto_brilho',[(0,.0015),(.031,.0015),(.0335,.004),(.0335,.024),(.0305,.0275),(.0282,.0275)],rot=R,seg=56)
    anel(b,'led',.0268,.0018,(0,-.0274,0),R,seg=56,s2=8);cil(b,'preto_brilho',.0252,.0022,(0,-.0272,0),R,seg=48,ch=.0006);b_=bmesh.new();placa(b,'txt_bomba',.040,.040,(0,-.02845,0))
    for a in range(4):
        q=a*pi/2+pi/4;cx(b,'aco',(.030,.003,.007),(math.cos(q)*.038,-.0035,math.sin(q)*.038),r=.001,rot=(0,-q,0));cil(b,'aco',.0042,.010,(math.cos(q)*.049,-.005,math.sin(q)*.049),R,seg=16,ch=.001)
    for s in(-1,1):cil(b,'aco',.0062,.012,(s*.0105,-.017,.0375),(0,0,0),seg=20,ch=.0012);cil(b,'preto_brilho',.0068,.008,(s*.0105,-.017,.032),(0,0,0),seg=20,ch=.001)
    # mangueiras: da bomba ao radiador
    no('pc.mangueira','pc');mg='pc.mangueira';yb=y1-.0225-.0125-.017
    for s,zr in((-1,.4325),(1,.306)):
        x=-.089+s*.0105;P=[(x,yb,.378),(x+.001,yb-.004,.398 if s<0 else .404),(x-.012 if s<0 else x+.004,yb-.012,.420 if s<0 else .428)]
        P+=[(-.150,yb-.018,.434),(x0+.066,yb-.02,.4335),(x0+.033,-.030,.4325)] if s<0 else [(-.045,yb-.030,.424),(-.050,yb-.045,.385),(-.100,yb-.052,.335),(-.150,yb-.045,.308),(x0+.066,-.045,.302),(x0+.033,-.030,.301)]
        tubo(mg,'mangueira',P,.0058,s2=12,k=9)
        cil(mg,'aco',.0068,.012,(x0+.036,-.030,.4325 if s<0 else .301),(0,pi/2,0),seg=18,ch=.001)
    # memória: dois pentes com barra de luz, em canais alternados
    no('pc.ram','pc',(-.085,y1-.0225,.292),foco=1)
    for i,k in enumerate((1,3)):
        q='pc.ram%d'%i;no(q,'pc.ram',(.054+.0098*k,-.0095,.035));cx(q,'pcb_borda',(.0014,.030,.1325),(0,-.013,0),r=0);cx(q,'ouro',(.0016,.003,.128),(0,.0025,0),r=0)
        for s in(-1,1):
            prisma(q,'aluminio_preto',[(-.066,.001),(.066,.001),(.066,-.026),(.050,-.031),(.012,-.031),(.006,-.027),(-.006,-.027),(-.012,-.031),(-.050,-.031),(-.066,-.026)],.0021,(s*.0019-.00105,0,0),(0,-pi/2,0) if 0 else (pi/2,0,pi/2),r=.0005) if 0 else cx(q,'aluminio_preto',(.0021,.030,.1325),(s*.0019,-.0145,0),r=.0008)
            for j in range(5):cx(q,'aluminio_preto',(.0012,.020,.012),(s*.0032,-.0145,-.050+.025*j),r=.0005,seg=1,rot=(.5,0,0))
        cx(q,'led_ram',(.0052,.0060,.1325),(0,-.0325,0),r=.0022,seg=3);placa(q,'txt_ram',.090,.014,(.00305,-.0145,0),(pi/2,-pi/2,pi/2))
    # placa de vídeo, com as duas ventoinhas para baixo
    no('pc.gpu','pc',(-.0905,-.0085,.2625),foco=1);g='pc.gpu';L,H,T=.246,.118,.040
    cx(g,'pcb_borda',(.225,.106,.0016),(-.006,.004,.0085),r=0);cx(g,'aluminio_preto',(L-.006,H-.004,.0022),(0,0,.0125),r=.0008)
    for k in range(7):cx(g,'vazio',(.003,.05,.0026),(.070+.007*k,.004,.0125),r=.0011,rot=(0,0,.35))
    placa(g,'txt_costas',.105,.030,(-.040,.0,.01375),(0,0,0))
    # aletas e tubos de calor
    for k in range(52):cx(g,'aluminio',(.0006,.100,.017),(-.112+.0044*k,.002,-.003),r=0)
    for y in(-.034,-.012,.012,.034):tubo(g,'cobre',[(-.116,y,-.006),(-.06,y,-.0065),(.06,y,-.0065),(.112,y,-.006)],.003,s2=8,k=4)
    F=[circ(.0465,44,-.054,.001),circ(.0465,44,.058,.001)]
    sil=[(-L/2,-H/2+.004),(-L/2+.02,-H/2),(-.020,-H/2),(-.012,-H/2+.005),(.014,-H/2+.005),(.022,-H/2),(L/2-.016,-H/2),(L/2,-H/2+.014),(L/2,H/2-.014),(L/2-.016,H/2),(-L/2,H/2)]
    prisma(g,'gpu_capa',sil,.0095,(0,0,-.0265),r=.002,furos=F)
    for y,s in((-H/2+.0025,1),(H/2-.0015,-1)):cx(g,'gpu_capa',(L-.03,.004,.020),(-.004,y,-.010),r=.0015)
    for x in(-.108,.108):cx(g,'gpu_capa',(.016,H-.018,.018),(x,0,-.010),r=.002)
    cx(g,'led',(.090,.0016,.0032),(.052,-H/2+.0002,-.0035),r=.0008,seg=1);placa(g,'txt_gpu',.112,.0155,(-.052,-H/2+.0003,-.0095))
    for i,x in enumerate((-.054,.058)):
        anel(g,'led_fraco',.0475,.0009,(x,.001,-.0268),seg=48,s2=6);q='pc.gpu.fan%d'%i;no(q,'pc.gpu',(x,.001,-.0215),gira=-1)
        torno(q,'preto_brilho',[(0,-.006),(.012,-.006),(.0155,-.004),(.0155,.006),(0,.006)],seg=28);anel(q,'pa',.0445,.0009,(0,0,-.001),seg=44,s2=6);placa(q,'txt_fan',.022,.022,(0,0,-.00605),(pi,0,0))
        for k in range(11):
            a0=2*pi*k/11;malha(q,'pa',lambda u,v:((lambda r,a:(r*math.cos(a),r*math.sin(a),(v-.5)*.0085))(.0145+.030*u,a0+.45*u+(v-.5)*.46)),5,3)
    # suporte, saídas de vídeo e conector de energia
    cx(g,'aco',(.0016,.112,.038),(-L/2-.004,.0,-.006),r=.0003,seg=1)
    for y in(-.034,-.010,.014):cx(g,'vazio',(.0022,.016,.006),(-L/2-.0046,y,-.004),r=.001)
    cx(g,'ouro',(.084,.008,.0014),(-.045,H/2+.004,.0085),r=0);cx(g,'slot',(.019,.009,.0085),(.062,-H/2+.006,.0075),r=.001)
    # cabos: 24 vias, vídeo e ventoinhas
    k='pc.cabos';no(k,'pc')
    for i in range(12):
        z=.318+.0042*i;tubo(k,'cabo' if i%3 else 'cabo_claro',[(.026,y1-.0345,z),(.050,y1-.052,z+.001),(.076,y1-.045,z-.004),(.092,y1-.026,z-.006-.0008*i),(.094,y1-.016,z-.008)],.0018,s2=6,k=5)
    cx(k,'slot',(.012,.014,.053),(.030,y1-.0345,.342),r=.001,seg=1)
    for z in(.0,):cx(k,'aco',(.0035,.008,.054),(.060,y1-.0505,.341),r=.001,seg=1)
    for i in range(8):
        a=(i%4-1.5)*.0042;b2=(i//4)*.0044;tubo(k,'cabo' if i%3 else 'cabo_claro',[(-.0285+a,-.0665-b2*0,.274+b2),(-.0285+a,-.081,.278+b2),(-.020+a,-.090,.262),(.022+a*.5,-.088,.200),(.060+a,-.070,.150),(.074+a,-.045,.119)],.0018,s2=6,k=6)
    cx(k,'slot',(.019,.012,.0095),(-.0285,-.0655,.2765),r=.001,seg=1)
    # lateral de vidro que abre como porta, presa na traseira
    no('pc.porta','pc',(x0+.004,y0-.0015,0),porta=1);p='pc.porta'
    cx(p,'vidro',(X-.010,.0035,Z-.034),(X/2-.005,0,Z/2+.0065),r=.001,seg=1)
    for a,b1,s in((X/2-.005,.034,(X-.010,.0008,.012)),(X/2-.005,Z-.017,(X-.010,.0008,.010)),(.006,Z/2+.0065,(.010,.0008,Z-.036)),(X-.017,Z/2+.0065,(.010,.0008,Z-.036))):cx(p,'preto',s,(a,.0024,b1),r=0)
    for x in(.014,X-.026):
        for z in(.045,Z-.03):cil(p,'aco',.0055,.006,(x,-.004,z),(pi/2,0,0),seg=20,ch=.001)
PC_NOS=lambda:[k for k in NOS if k=='pc' or k.startswith('pc.')]
