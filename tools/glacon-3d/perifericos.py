"""Monitor, teclado, mouse, headset, mousepad e cadeira. A pessoa fica em -y olhando para +y."""
from kit import *
def sm(a,b,x):
    t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
def monitor():
    n='monitor';no(n);W,H=.5435,.3057;zc=.330;t=(pi/2,0,0)
    # painel, moldura fina e queixo
    cx(n,'preto',(W+.014,.016,H+.026),(0,.009,zc-.005),r=.004,seg=3);placa(n,'tela',W,H,(0,-.0006,zc+.0005))
    for x in(-1,1):cx(n,'preto_brilho',(.0055,.004,H+.02),(x*(W/2+.0045),.0005,zc-.003),r=.0012)
    cx(n,'preto_brilho',(W+.014,.004,.0055),(0,.0005,zc+H/2+.0046),r=.0012);cx(n,'preto',(W+.014,.007,.018),(0,-.0004,zc-H/2-.0092),r=.002)
    placa(n,'txt_aoc',.036,.011,(0,-.0041,zc-H/2-.0092));cx(n,'led_fraco',(.006,.001,.0012),(W/2-.02,-.004,zc-H/2-.0155),r=0)
    # costas facetadas
    b=bmesh.new();q=[]
    for w,h,y in((W+.008,H+.018,.017),(W*.86,H*.80,.034),(W*.62,H*.60,.047)):q.append([b.verts.new((x*w/2,y,zc-.005+z*h/2)) for x,z in((-1,-1),(1,-1),(1,1),(-1,1))])
    for a,c in zip(q,q[1:]):
        for i in range(4):b.faces.new((a[i],a[(i+1)%4],c[(i+1)%4],c[i]))
    b.faces.new(q[-1]);bmesh.ops.recalc_face_normals(b,faces=b.faces);bmesh.ops.bevel(b,geom=[e for e in b.edges if not e.is_boundary],offset=.004,segments=2,profile=.5,affect='EDGES');poe(b,n,'preto')
    for s in(-1,1):
        tubo(n,'vermelho',[(s*.085,.0478,zc+.075),(s*.125,.0478,zc+.02),(s*.085,.0478,zc-.055)],.0022,s2=6,liso=False)
    for k in range(16):cx(n,'vazio',(.011,.002,.003),(-.12+.016*k,.040,zc+.108),r=.001)
    # haste e base
    cil(n,'preto',.034,.022,(0,.056,zc-.01),t,seg=32,ch=.003);cx(n,'preto',(.052,.024,.375),(0,.078,.197),r=.007,seg=3);cx(n,'vermelho',(.030,.002,.05),(0,.0655,.10),r=.001);cx(n,'vazio',(.026,.002,.036),(0,.0648,.10),r=.008,seg=4)
    for s in(-1,1):prisma(n,'preto',[(0,.012),(s*.02,-.012),(s*.155,-.150),(s*.172,-.146),(s*.170,-.130),(s*.040,.030),(s*.03,.075),(0,.082)][::s],.010,(0,.075,.002),r=.0025)
    cil(n,'preto_brilho',.036,.014,(0,.078,.008),seg=32,ch=.003)
    tubo(n,'borracha',[(.05,.05,zc-.06),(.045,.09,.20),(.05,.13,.10),(.03,.17,.02),(.02,.24,.006)],.0028,s2=6)
LEG=[['Esc',None,'F1','F2','F3','F4',None,'F5','F6','F7','F8',None,'F9','F10','F11','F12'],
 ["'",'1','2','3','4','5','6','7','8','9','0','-','=','Back*2','Del'],
 ['Tab*1.5','Q','W','E','R','T','Y','U','I','O','P','´','[','Enter*1.5','PgUp'],
 ['Caps*1.75','A','S','D','F','G','H','J','K','L','Ç','~',']*1.25','','PgDn'],
 ['Shift*1.25','\\\\','Z','X','C','V','B','N','M',',','.',';','/*1.75','↑','End'],
 ['Ctrl*1.25','Win*1.25','Alt*1.25','*5.75','AltGr','Fn','Ctrl','←','↓','→']]
def teclado():
    n='teclado';no(n);U=.0190;W,D=16*U,6*U+.004;leg=[];zb=.0165
    prisma(n,'fume',rr(W+.018,D+.020,.012),.018,(0,0,.002),r=.004,seg=3);placa(n,'rgb_base',W+.004,D+.004,(0,0,.0204),(0,0,0))
    for x in(-1,1):
        for y in(-1,1):cx(n,'borracha',(.03,.008,.003),(x*W*.38,y*D*.4,.0012),r=.001)
    cx(n,'rgb_base',(W+.0188,D*.92,.0022),(0,0,.0085),r=.001)
    for j,lin in enumerate(LEG):
        x=-W/2;y=D/2-U/2-(j*U+(.004 if j else 0));fixo=[]
        if j==3:lin=[k for k in lin if k!='']
        for k in lin:
            if k is None:x+=U*(1/3.0);continue
            t,_,w=k.partition('*');w=float(w or 1)
            if j==0 and t!='Esc':w=1
            c=x+w*U/2;x+=w*U;fixo.append((t,c,w))
        # a última coluna fica alinhada à direita
        if j<5 and j>0:t,c,w=fixo[-1];fixo[-1]=(t,W/2-U/2,w)
        for t,c,w in fixo:
            if c+w*U/2>W/2+.001:continue
            a,b_=w*U-.0016,U-.0016;b=bmesh.new();h=.0092-.0006*abs(j-3);V=[]
            aneis=((1,0),(.97,.0022),(.80 if w==1 else 1-.0036/a,h-.0009),(.74 if w==1 else 1-.0048/a,h))
            for s,z in aneis[::3] if DET['leve']==2 else aneis:
                sy=s if w==1 else {1:1,.97:.97}.get(s,.80 if z<h else .74);V.append([b.verts.new((p,q,z)) for p,q in([(a*s/2,b_*sy/2),(-a*s/2,b_*sy/2),(-a*s/2,-b_*sy/2),(a*s/2,-b_*sy/2)] if DET['leve']==2 else rr(a*s,b_*sy,.0022*(1.2-.2*s),2))])
            for p,q in zip(V,V[1:]):
                for i in range(len(p)):b.faces.new((p[i],p[(i+1)%len(p)],q[(i+1)%len(p)],q[i]))
            b.faces.new(V[-1]);poe(b,n,'tecla',(c,y,zb+.004))
            leg.append([t,round((c+W/2)/W,4),round((y+D/2)/D,4),w]);L=min(a*.74,.034);u0=(c-L/2+W/2)/W;u1=(c+L/2+W/2)/W;v0=(y-b_*.37+D/2)/D;v1=(y+b_*.37+D/2)/D
            placa(n,'legenda',L,b_*.74,(c,y,zb+.004+h+.00012),(0,0,0),uv=(u0,v0,u1,v1))
    tubo(n,'borracha',[(-.09,D/2+.008,.010),(-.092,D/2+.04,.006),(-.07,D/2+.10,.004),(-.03,D/2+.17,.004)],.0022,s2=6)
    return leg,W/D
def mouse():
    """Corpo gerado por seções; comprimento em y (frente em +y)."""
    n='mouse';no(n);L=.127
    def meia(y):                                       # meia largura
        v=(y+L/2)/L;return .0335*(1-(1-min(1,v/.34))**2.4)**.5*(1-.17*math.exp(-((v-.56)/.17)**2))*(1-.0*v) if v<.34 else .0335*(1-.17*math.exp(-((v-.56)/.17)**2))*(1-.10*sm(.93,1,v))
    def alt(y):
        v=(y+L/2)/L;return .0395*(1-abs((v-.40)/.62)**2.3*.52) if v>.40 else .0395*(1-((.40-v)/.40)**2.5)**.55
    def F(u,w,r=1,z0=.004):
        y=-L/2+.0004+(L-.0008)*(1-math.cos(pi*u))/2;a=pi*w;c,s=math.cos(a),math.sin(a);hw=max(meia(y),.0006);h=max(alt(y)-z0,.0004)
        return (hw*math.copysign(abs(c)**.62,c)*r*(1-.10*s*0),y,z0+h*abs(s)**.60*r)
    malha(n,'preto',lambda u,v:F(u,v),44,30)
    malha(n,'preto',lambda u,v:(lambda p:(p[0]*(1-v),p[1]*(1-v*.02),.004))(F(u,0)),44,1);malha(n,'preto',lambda u,v:(lambda p:(p[0]*(1-v),p[1]*(1-v*.02),.004))(F(u,1)),44,1)
    # luz que contorna a base
    C=[F(u/40,0) for u in range(40,-1,-1)]+[F(u/40,1) for u in range(1,41)];C=[(x*1.012,y*1.006,.0075) for x,y,z in C if y<.028];tubo(n,'rgb',C,.0013,s2=6,liso=False)
    cx(n,'preto',(.050,L*.9,.004),(0,0,.0028),r=.0015)
    def sup(x,y,d=.0004):                              # altura da casca em (x,y)
        hw=meia(y);c=min(.999,abs(x)/hw)**(1/.62);return .004+(alt(y)-.004)*(1-c*c)**.30+d
    # vincos dos botões e canal central
    for s in(-1,1):tubo(n,'vazio',[(s*.0088,y,sup(s*.0088,y,-.0001)) for y in(.0615,.055,.045,.035,.025,.015,.006)],.0007,s2=5,k=3)
    tubo(n,'vazio',[(x,.006-.35*x*x/.02,sup(x,.006-.35*x*x/.02,-.0002)) for x in(-.027,-.02,-.0088,0,.0088,.02,.027)],.0006,s2=5,k=3)
    malha(n,'preto_brilho',lambda u,v:(lambda x,y:(x,y,sup(x,y,.0005)))(-.0082+.0164*v,-.012+.070*u),18,6)
    # roda
    r='mouse.roda';no(r,n,(0,.040,.0285));R=(0,pi/2,0);cil(r,'borracha',.0118,.0072,rot=R,seg=32,ch=.0012)
    for k in range(24):
        a=2*pi*k/24;cx(r,'borracha',(.0066,.0011,.0014),(0,math.cos(a)*.0119,math.sin(a)*.0119),r=0,rot=(a,0,0))
    for s in(-1,1):anel(r,'rgb',.0112,.0008,(s*.0036,0,0),R,seg=32,s2=6)
    for y in(.0155,.0045,-.0060):b=cx(n,'preto',(.0072,.0082,.004),(0,y,sup(0,y,.0006)),r=.0013,rot=(.10,0,0))
    for y in(.012,-.012):
        x=-meia(y);tubo(n,'preto_brilho',[(-meia(y+d)*.985,y+d,.0245) for d in(-.0095,-.004,.004,.0095)],.0033,s2=8,k=3,ach=1)
    # emblema aceso
    z=sup(0,-.036,.0007);ang=-.42;placa(n,'txt_garra',.024,.024,(0,-.036,z+.0009),(-ang*1.0,0,0))
    tubo(n,'borracha',[(0,L/2-.003,.014),(0,L/2+.014,.010),(.004,L/2+.045,.003),(.0,L/2+.10,.0025),(-.03,L/2+.17,.0025)],.0021,s2=7)
    cil(n,'borracha',.0032,.014,(0,L/2+.004,.0125),(pi/2+.25,0,0),seg=14,r2=.0026)
def headset():
    """Dois arcos finos de metal, faixa de couro suspensa e conchas redondas. Origem no meio, entre as conchas."""
    n='headset';no(n);X=.083;R=(0,pi/2,0)
    for dy in(-.0165,.0165):
        P=[(X*1.03*math.cos(a)*(1+.06*math.sin(a)),dy*(1-.35*math.sin(a)),.012+.128*math.sin(a)**.92) for a in(pi*(i/24)*.94+pi*.03 for i in range(25))];tubo(n,'aco_preto',P,.0026,s2=8,k=2,ach=1)
    def F(u,v):
        a=pi*(.12+.76*u);w=.024*(.62+.38*math.sin(a));return (X*.94*math.cos(a),(v-.5)*2*w,.012+.105*math.sin(a)**.9-.004*(2*v-1)**2)
    malha(n,'couro',F,26,8);malha(n,'couro',lambda u,v:(lambda p:(p[0]*.965,p[1],p[2]-.0055))(F(u,1-v)),26,8)
    for v in(0,1):tubo(n,'couro',[(lambda p:(p[0]*.982,p[1],p[2]-.0028))(F(i/20,v)) for i in range(21)],.0033,s2=7,k=2)
    for s in(-1,1):
        cx(n,'preto',(.011,.052,.013),(s*X*1.04,0,.036),r=.005,seg=4);cx(n,'preto',(.010,.026,.040),(s*X*1.05,0,.020),r=.004,seg=3)
        # concha: almofada, corpo, tampa e luz
        r=(0,s*(pi/2),0);c=(s*X,0,-.018);torno(n,'couro',[(.026,-.030),(.030,-.0335),(.037,-.034),(.0425,-.030),(.0435,-.022),(.041,-.016),(.026,-.016)],c,r,seg=48);cil(n,'tecido',.030,.002,(s*(X-.0225),0,-.018),r,seg=36)
        torno(n,'preto',[(.026,-.017),(.0405,-.017),(.0425,-.012),(.0425,.000),(.040,.007),(.034,.0095),(0,.0095)],c,r,seg=52);anel(n,'rgb',.0372,.0019,(s*(X+.0088),0,-.018),r,seg=52,s2=8)
        torno(n,'preto_brilho',[(.0335,.0085),(.0325,.0125),(.022,.0138),(0,.0138)],c,r,seg=44)
        for k in range(12):
            a=2*pi*k/12;cx(n,'vazio',(.0011,.0016,.012),(s*(X+.0133),math.sin(a)*.0235,-.018+math.cos(a)*.0235),r=0,rot=(-a,0,0))
        placa(n,'txt_garra',.022,.022,(s*(X+.0143),0,-.018),(pi/2,0,s*pi/2))
        tubo(n,'borracha',[(s*(X+.004),-.012,.020),(s*(X+.010),-.016,.030),(s*(X+.006),-.014,.042)],.0013,s2=6)
    # microfone
    P=[(-X-.006,-.022,-.032),(-X-.012,-.048,-.045),(-X+.000,-.082,-.060),(-X+.022,-.104,-.070)];tubo(n,'borracha',P,.0024,s2=8);torno(n,'preto',[(0,-.010),(.0042,-.0085),(.0052,0),(.0042,.0085),(0,.010)],(-X+.027,-.108,-.0722),(pi/2,0,.75),seg=18);cil(n,'rgb',.0053,.0014,(-X+.027,-.108,-.0722),(pi/2,0,.75),seg=18)
    tubo(n,'borracha',[(-X,-.004,-.058),(-X-.002,.004,-.085),(-X+.02,.03,-.10),(-X+.05,.09,-.104)],.002,s2=7)
def mousepad():
    n='mousepad';no(n);prisma(n,'tecido_pad',rr(.45,.40,.018),.0038,(0,0,0),r=.001);placa(n,'txt_pad',.45*.985,.40*.985,(0,0,.00392),(0,0,0))
    P=rr(.449,.399,.0175,6);tubo(n,'costura',[(x,y,.0030) for x,y in P+P[:1]],.0016,s2=6,liso=False)
def cadeira():
    """Concha esportiva: assento com abas, encosto recortado, apoios, braços e base de cinco pontas. Encosto em -y."""
    n='cadeira';no(n);C,V='couro','couro_vermelho'
    # base, rodízios e pistão
    cil(n,'preto',.042,.07,(0,0,.095),seg=28,ch=.006);cil(n,'aco',.0165,.20,(0,0,.23),seg=24);cil(n,'preto',.026,.11,(0,0,.19),seg=24,ch=.002)
    for k in range(5):
        a=2*pi*k/5+.3;c,s=math.cos(a),math.sin(a);tubo(n,'preto',[(c*.03,s*.03,.105),(c*.16,s*.16,.098),(c*.30,s*.30,.078)],lambda t:.026-.010*t,s2=10,k=5,ach=.72)
        tubo(n,'vermelho',[(c*.10,s*.10,.1235),(c*.27,s*.27,.0965)],.0028,s2=6,liso=False);x,y=c*.302,s*.302;cil(n,'aco',.006,.03,(x,y,.064),seg=10)
        b=a+.9;t=(-math.sin(b),math.cos(b))
        for d in(-1,1):cil(n,'borracha',.029,.017,(x+t[0]*d*.0125,y+t[1]*d*.0125,.029),(pi/2,0,b),seg=24,ch=.004);cil(n,'vermelho',.012,.019,(x+t[0]*d*.0125,y+t[1]*d*.0125,.029),(pi/2,0,b),seg=16)
        cx(n,'preto',(.022,.036,.026),(x,y,.052),r=.008,seg=3,rot=(0,0,b))
    cx(n,'preto',(.20,.26,.028),(0,0,.345),r=.008);tubo(n,'aco',[(.08,.0,.338),(.20,.0,.335),(.27,.0,.342)],.005,s2=8);cil(n,'preto',.009,.05,(.285,0,.343),(0,pi/2,0),seg=14,ch=.003)
    # assento
    almofada(n,C,(.36,.50,.085),(0,.015,.41),r=.035,cort=9,inch=.012)
    for s in(-1,1):almofada(n,V,(.10,.50,.115),(s*.215,.015,.425),(0,-s*.34,0),r=.042,cort=9,inch=.004)
    almofada(n,C,(.44,.10,.08),(0,.245,.405),(.25,0,0),r=.036,cort=8)
    for s in(-1,1):tubo(n,'costura',[(s*.170,y,.4575-abs(y)*.02) for y in(-.20,-.1,0,.1,.2)],.0016,s2=5,k=4)
    # encosto: contorno que se abre nos ombros
    no('cadeira.encosto',n,(0,-.235,.44));e='cadeira.encosto';NOS[e]['e'].rotation_euler=(.20,0,0);NOS[e]['extra']['r']=[.20,0,0]
    def meia(z):return .205+.045*math.exp(-((z-.50)/.12)**2)-.03*math.exp(-((z-.27)/.11)**2)-.095*sm(.60,.86,z)
    H=.86
    def F(u,v):                                        # contorno cheio em volta
        z=.015+H*u;a=2*pi*v;w=meia(z)*(1-(max(0,u-.93)/.07)**2*.35)*(.72+.28*sm(0,.07,u));c,s=math.cos(a),math.sin(a);fr=.045+.030*abs(c)**3*(1 if s>0 else .3)
        x=w*math.copysign(abs(c)**.55,c);y=(fr if s>0 else .038)*math.copysign(abs(s)**.7,s)
        if s>0:y+=.045*max(0,(abs(x)/w-.62)/.38)**1.5*(1-sm(.62,.80,z))
        return (x,y,z)
    malha(e,C,F,34,44,fv=True);malha(e,C,lambda u,v:(lambda p,z:(p[0]*(1-v),p[1]*(1-v),z))(F(1,u),.015+H+.012*math.sin(v*pi/2)),44,4,fu=True);malha(e,C,lambda u,v:(lambda p:(p[0]*(1-v),p[1]*(1-v),.015))(F(0,1-u)),44,2,fu=True)
    for s in(-1,1):                                    # faixas vermelhas das abas e costuras
        malha(e,V,lambda u,v,s=s:(lambda p:(p[0]*1.004,p[1]+.0022,p[2]))(F(.03+.67*u,(.055+.085*v) if s>0 else (.5-.055-.085*(1-v)))),24,5)
        tubo(e,'costura',[(lambda p:(p[0],p[1]+.003,p[2]))(F(.03+.67*i/20,.142 if s>0 else .358)) for i in range(21)],.0016,s2=5,k=2)
        prisma(e,'vazio',circ(.03,20),.006,(s*.092,.047,.735),(pi/2,0,s*.12),r=0);tubo(e,V,[(s*.092+.031*math.cos(t)*1.05,.049,.735+.031*math.sin(t)) for t in(2*pi*i/24 for i in range(25))],.005,s2=8,liso=False)
        cx(e,'preto',(.012,.07,.17),(s*.216,.005,.06),r=.005);cil(e,'preto',.034,.012,(s*.226,.02,.012),(0,pi/2,0),seg=28,ch=.003)
    almofada(e,C,(.27,.085,.17),(0,.085,.21),r=.04,cort=8,inch=.0);almofada(e,C,(.23,.07,.115),(0,.075,.715),r=.034,cort=8);placa(e,'txt_dx',.15,.034,(0,.1105,.715),(pi/2,0,pi));placa(e,'txt_dx',.17,.038,(0,.1278,.21),(pi/2,0,pi))
    placa(e,'txt_dx',.17,.04,(0,-.0395,.60))
    # braços
    for s in(-1,1):
        cx(n,'preto',(.09,.055,.014),(s*.225,.0,.352),r=.004);cx(n,'preto',(.024,.055,.20),(s*.292,.0,.455),r=.008,seg=3);cx(n,'aco_preto',(.018,.042,.09),(s*.292,.0,.585),r=.005);cx(n,'vermelho',(.0262,.012,.12),(s*.292,.0,.455),r=.003)
        cx(n,'preto',(.05,.16,.016),(s*.292,.02,.632),r=.006);almofada(n,'borracha',(.088,.265,.030),(s*.288,.03,.652),r=.014,cort=6,inch=.002)
