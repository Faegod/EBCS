"""Uma arena da Glacon: dois lados com cinco máquinas, PCs na prateleira de cima e vidro no meio.
A fila corre em x; o lado A fica em -y. Baseada nas fotos e na descrição da organização."""
from kit import *
import random
PASSO=1.08;POS=[(i-2)*PASSO for i in range(5)];X0,X1,Y1,ALT=-3.25,5.4,3.05,2.75;F0,F1=X0,2.86;TAMPO=.75;PRAT=1.27
def estacoes():
    """(x, lado) de cada posto; lado -1 olha para +y."""
    return [(x*(-s if 0 else 1),s) for s in(-1,1) for x in POS]
def sala():
    n='sala';no(n);cxs=(X0+X1)/2;L=X1-X0
    # casca virada para dentro
    for m,s,l in(('piso',(L,2*Y1,.1),(cxs,0,-.05)),('teto',(L,2*Y1,.1),(cxs,0,ALT+.05)),('parede',(.1,2*Y1,ALT),(X0-.05,0,ALT/2)),('parede',(.1,2*Y1,ALT),(X1+.05,0,ALT/2)),('parede',(L,.1,ALT),(cxs,Y1+.05,ALT/2)),('parede',(L,.1,ALT),(cxs,-Y1-.05,ALT/2))):cx(n,m,s,l,r=0)
    for s,l in(((L,.014,.11),(cxs,Y1-.007,.055)),((L,.014,.11),(cxs,-Y1+.007,.055)),((.014,2*Y1,.11),(X1-.007,0,.055)),((.014,2*Y1,.11),(X0+.007,0,.055))):cx(n,'rodape',s,l,r=.002,seg=1)
    # painéis nas paredes laterais, com frestas
    for y in(-Y1,Y1):
        for k in range(8):cx(n,'painel',(1.02,.03,1.36),(X0+.58+1.07*k,y-math.copysign(.016,y),.86),r=.006)
        cx(n,'painel',(L,.045,.05),(cxs,y-math.copysign(.022,y),1.60),r=.006)
    # forro com placas rebaixadas
    for k in range(9):cx(n,'teto',(.05,2*Y1,.05),(X0+.6+.95*k,0,ALT-.025),r=.004,seg=1)
    # bancadas dos dois lados
    for s in(-1,1):
        cx(n,'mesa',(F1-F0,.80,.036),((F0+F1)/2,s*.48,TAMPO-.018),r=.006,seg=3);cx(n,'mesa_lado',(.045,.78,TAMPO-.036),(F1-.03,s*.47,(TAMPO-.036)/2),r=.004)
        for x in(-1.62,-.54,.54,1.62):cx(n,'mesa_lado',(.03,.42,TAMPO-.04),(x,s*.28,(TAMPO-.04)/2),r=.003,seg=1)
        cx(n,'parede_vermelha',(F1-F0,.02,PRAT-TAMPO-.036),((F0+F1)/2,s*.085,(PRAT+TAMPO)/2-.018),r=0)
        cx(n,'prateleira',(F1-F0,.35,.036),((F0+F1)/2,s*.185,PRAT-.018),r=.004);cx(n,'prateleira',(F1-F0,.022,.075),((F0+F1)/2,s*.352,PRAT-.030),r=.004)
        cx(n,'prateleira',(.05,.36,PRAT-TAMPO),(F1-.03,s*.18,(PRAT+TAMPO)/2-.018),r=.004)
    cx(n,'mesa_lado',(F1-F0,.15,TAMPO),((F0+F1)/2,0,TAMPO/2),r=0);cx(n,'mesa_lado',(.02,1.72,.70),(F1+.002,0,.36),r=.004)
    # tomadas e canaletas atrás dos monitores
    for s in(-1,1):
        for x in POS:
            for d in(.30,.43):cx(n,'tomada',(.075,.010,.115),(x+d,s*.099,1.13),r=.006);[cx(n,'vazio',(.012,.004,.030),(x+d+e,s*.1045,1.13),r=.003,seg=1) for e in(-.014,.014)]
    # vidro: montantes de alumínio (o vidro em si é outro nó)
    for x in(F0+.02,-1.62,0,1.62,F1-.02):cx(n,'aluminio_preto',(.035,.05,ALT-PRAT),(x,0,(ALT+PRAT)/2),r=.004)
    cx(n,'aluminio_preto',(F1-F0,.05,.04),((F0+F1)/2,0,PRAT+.02),r=.004);cx(n,'aluminio_preto',(F1-F0,.05,.04),((F0+F1)/2,0,ALT-.02),r=.004)
    cx(n,'aluminio_preto',(.06,.06,ALT),(F1-.01,0,ALT/2),r=.006)
    # tapete de borracha com faixa e porta
    for s in(-1,1):cx(n,'tapete',(F1-F0-.1,1.15,.008),((F0+F1)/2,s*1.55,.004),r=.003,seg=1)
    cx(n,'porta',(.05,.92,2.08),(X1-.02,-1.9,1.04),r=.008);cx(n,'aluminio_preto',(.03,1.04,.07),(X1-.012,-1.9,2.12),r=.004)
    for s in(-1,1):cx(n,'aluminio_preto',(.03,.06,2.12),(X1-.012,-1.9+s*.50,1.06),r=.004)
    tubo(n,'aco',[(X1-.05,-1.56,.85),(X1-.09,-1.56,.87),(X1-.09,-1.56,1.35),(X1-.05,-1.56,1.37)],.011,s2=10)
    # luminárias, fita vermelha, letreiros
    q='luzes';no(q)
    for y in(-2.25,-1.2,1.2,2.25):
        for k in range(5):cx(q,'luz_teto',(.13,.13,.012),(X0+1.1+1.62*k,y,ALT-.055),r=.003,seg=1)
    for s in(-1,1):cx(q,'led_vermelho',(F1-F0-.1,.012,.008),((F0+F1)/2,s*.115,PRAT-.041),r=.002,seg=1);cx(q,'led_vermelho',(F1-F0-.1,.006,.005),((F0+F1)/2,s*.340,PRAT-.068),r=.001,seg=1)
    placa(q,'txt_arena',1.28,.44,(F1+.0215,0,.40),(pi/2,0,pi/2));placa(q,'txt_ebcs',.95,1.06,(X1-.012,.0,1.62),(pi/2,0,-pi/2))
    placa(q,'txt_saida',.34,.12,(X1-.03,-1.9,2.26),(pi/2,0,-pi/2))
    # fios soltos da parede para cada monitor
    q='fios';no(q);random.seed(2)
    for s in(-1,1):
        for x in POS:
            for d in(.30,.43):tubo(q,'borracha',[(x*1+s*0+d,s*.108,1.12),(x+d-.02,s*.15,1.06),(x+d-.09-.05*random.random(),s*.17,.98),(x+d-.14,s*.14,.90),(x+d-.11,s*.17,.80),(x+d-.16,s*.22,.757)],.0035,s2=6)
            tubo(q,'borracha',[(x+.12,s*.30,PRAT-.03),(x+.14,s*.13,PRAT-.06),(x+.10,s*.12,1.1),(x+.05,s*.14,.95)],.003,s2=6)
    no('vidro_sala',None,(0,0,0))
    for a,b in((F0+.04,-1.64),(-1.60,-.02),(.02,1.60),(1.64,F1-.04)):cx('vidro_sala','vidro_grosso',(b-a,.018,ALT-PRAT-.08),((a+b)/2,0,(ALT+PRAT)/2),r=0)
def ar():
    n='ar';no(n);W,H,D=.86,.29,.20
    def F(u,v):                                        # perfil arredondado do corpo, extrudado em x
        a=[(0,-H/2),(-D*.55,-H/2+.004),(-D*.80,-H/2+.035),(-D*.97,-H/2+.085),(-D,-.02),(-D*.99,H/2-.05),(-D*.93,H/2-.014),(-D*.82,H/2),(0,H/2)];t=v*(len(a)-1);i=min(int(t),len(a)-2);f=t-i;return ((u-.5)*W,a[i][0]*(1-f)+a[i+1][0]*f,a[i][1]*(1-f)+a[i+1][1]*f)
    o=malha(n,'branco',F,1,32)
    for s in(-1,1):prisma(n,'branco',[(0,-H/2),(D*.55,-H/2+.004),(D*.80,-H/2+.035),(D*.97,-H/2+.085),(D,-.02),(D*.99,H/2-.05),(D*.93,H/2-.014),(D*.82,H/2),(0,H/2)],.012,(s*W/2-.006,0,0),(pi/2,0,-pi/2),r=.003) if 0 else cx(n,'branco',(.012,D*.93,H*.95),(s*(W/2-.002),-D*.48,0),r=.03,seg=4,so='x')
    cx(n,'cinza_claro',(W-.03,.003,.0035),(0,-D*.995,-.055),r=.001,seg=1);cx(n,'vazio',(W-.12,.075,.012),(0,-D*.66,-H/2+.022),r=.004,rot=(-.85,0,0));placa(n,'txt_ar',.105,.042,(W*.33,-D-.0012,.010));placa(n,'txt_marca',.10,.022,(-W*.36,-D-.0012,.075))
    for k in range(12):cx(n,'cinza_claro',(.003,.05,.03),(-W*.4+.0695*k,-D*.60,-H/2+.026),r=0,rot=(-.6,.25,0))
    a='ar.aleta';no(a,n,(0,-D*.86,-H/2+.052),aleta=1);cx(a,'branco',(W-.11,.075,.007),(0,.026,-.022),r=.003,rot=(.72,0,0))
def garrafa(n,m,r,h,loc,tampa,rot=None):
    x,y,z=loc;torno(n,m,[(0,0),(r*.86,0),(r,h*.03),(r,h*.60),(r*.97,h*.66),(r*.42,h*.86),(r*.40,h*.93),(0,h*.93)],loc,seg=18);cil(n,tampa,r*.46,h*.075,(x,y,z+h*.945),seg=16,ch=.001)
def lata(n,m,r,h,loc):
    torno(n,'aluminio',[(0,.002),(r*.72,0),(r*.80,.002),(r*.98,.010)],loc,seg=20);torno(n,m,[(r*.98,.010),(r,.013),(r,h-.014),(r*.86,h-.003)],loc,seg=20);torno(n,'aluminio',[(r*.86,h-.003),(r*.88,h),(r*.82,h),(r*.80,h-.004),(0,h-.004)],loc,seg=20)
def rotulo(n,m,r,z0,z1,loc,voltas=1):
    """Rótulo enrolado, com a frente em -y."""
    b=bmesh.new();L=b.loops.layers.uv.new('UV');N=18;V=[[b.verts.new((r*math.cos(-pi/2+2*pi*(i/N-.5)),r*math.sin(-pi/2+2*pi*(i/N-.5)),z)) for i in range(N+1)] for z in(z0,z1)]
    for i in range(N):
        f=b.faces.new((V[0][i],V[0][i+1],V[1][i+1],V[1][i]))
        for l,c in zip(f.loops,((i/N,0),((i+1)/N,0),((i+1)/N,1),(i/N,1))):l[L].uv=c
    return poe(b,n,m,loc)
def geladeira():
    n='geladeira';no(n);W,D,H=.72,.62,1.98
    for s in(-1,1):cx(n,'preto',(.035,D,H-.08),(s*(W/2-.0175),0,H/2+.04),r=.006)
    cx(n,'preto',(W,D,.10),(0,0,.09),r=.006);cx(n,'preto',(W,D,.26),(0,0,H-.05),r=.012);cx(n,'branco_int',(W-.06,.012,H-.38),(0,D/2-.02,H/2-.02),r=0);cx(n,'preto',(W,.02,H-.08),(0,D/2-.008,H/2+.04),r=.003)
    for s in(-1,1):cx(n,'branco_int',(.004,D-.10,H-.38),(s*(W/2-.038),.03,H/2-.02),r=0)
    placa(n,'txt_geladeira',W-.03,.20,(0,-D/2-.0015,H-.05));cx(n,'vazio',(W-.08,.004,.05),(0,-D/2-.001,.09),r=.002)
    for s in(-1,1):cx(n,'luz_fria',(.012,.014,H-.42),(s*(W/2-.046),-D/2+.05,H/2-.02),r=.003,seg=1)
    cx(n,'luz_fria',(W-.09,.02,.010),(0,-D/2+.06,H-.19),r=.003,seg=1);random.seed(6)
    for k in range(5):
        z=.165+.325*k
        if k:
            for i in range(14):cx(n,'aco',(.004,D-.12,.004),(-W/2+.055+.047*i,-.0,z-.004),r=0)
            cx(n,'aco',(W-.075,.006,.022),(0,-D/2+.065,z+.004),r=.002);cx(n,'branco',(W-.09,.002,.018),(0,-D/2+.0605,z+.004),r=0)
        cols=8;passo=(W-.115)/(cols-1)
        for i in range(cols):
            for j in range(3):
                x=-W/2+.0575+passo*i;y=-D/2+.105+.088*j;l=(x,y,z+.002)
                if k==4:lata(n,('lata_verde','lata_azul','lata_verm')[i*3//cols],.0265,.168,l);j==0 and rotulo(n,('txt_en1','txt_en2','txt_en3')[i*3//cols],.02665,.018,.148,l)
                elif k==3:lata(n,('lata_verm','lata_laranja','lata_verde2')[i*3//cols],.033,.122,l);j==0 and rotulo(n,('txt_re1','txt_re2','txt_re3')[i*3//cols],.03315,.016,.106,l)
                elif k in(0,1):
                    garrafa(n,'agua',.0325,.225,l,'tampa_azul');j==0 and rotulo(n,'txt_agua',.0328,.075,.130,l)
                else:garrafa(n,('refri_escuro','refri_laranja','refri_verde')[i*3//cols],.0335,.235,l,('tampa_verm','tampa_lar','tampa_verde')[i*3//cols]);j==0 and rotulo(n,('txt_re1','txt_re2','txt_re3')[i*3//cols],.0338,.070,.132,l)
    p='geladeira.porta';no(p,n,(-W/2+.008,-D/2-.002,0),porta=1);w=W-.016;h0,h1=.15,H-.19
    cx(p,'vidro',(w-.07,.008,h1-h0-.07),(w/2,-.018,(h0+h1)/2),r=0)
    for s,l in(((w,.034,.04),(w/2,-.018,h0+.02)),((w,.034,.04),(w/2,-.018,h1-.02)),((.04,.034,h1-h0),(.02,-.018,(h0+h1)/2)),((.04,.034,h1-h0),(w-.02,-.018,(h0+h1)/2))):cx(p,'aluminio_preto',s,l,r=.005)
    tubo(p,'aco',[(w-.02,-.036,.92),(w-.02,-.072,.94),(w-.02,-.072,1.30),(w-.02,-.036,1.32)],.009,s2=10)
def snacks():
    n='snacks';no(n);W,D,H=.62,.36,1.42;random.seed(9)
    for sx in(-1,1):
        for sy in(-1,1):cx(n,'aco_preto',(.022,.022,H),(sx*(W/2-.011),sy*(D/2-.011),H/2),r=.003)
    placa(n,'txt_snacks',W,.13,(0,-D/2-.001,H+.02));cx(n,'preto',(W,.02,.14),(0,-D/2+.011,H+.02),r=.004)
    for k in range(4):
        z=.16+.33*k;cx(n,'aco_preto',(W,D,.014),(0,0,z),r=.003);cx(n,'aco_preto',(W,.010,.05),(0,-D/2+.005,z+.022),r=.002)
        for i in range(5):
            for j in range(2):
                x=-W/2+.075+.1175*i;y=-D/2+.085+.13*j;m=('pac_verm','pac_amarelo','pac_azul','pac_verde','pac_roxo')[(i+k*2)%5]
                if k<3:
                    def f(c):q=c.z/.105;c=c.copy();c.y*=max(.07,1-abs(q)**5);return c
                    almofada(n,m,(.104,.058,.20),(x,y,z+.112),(random.uniform(-.09,.03),0,random.uniform(-.12,.12)),r=.024,cort=5,forma=f)
                    if j==0:placa(n,'txt_pac',.074,.080,(x,y-.034,z+.118),(pi/2,0,0))
                else:
                    for q in range(3):cx(n,m,(.10,.034,.026),(x,y,z+.022+.028*q),r=.005,rot=(0,0,random.uniform(-.08,.08)))
def bancada():
    """Bancada do estúdio, onde o setup completo aparece antes da visita à arena."""
    n='bancada';no(n);cx(n,'mesa',(1.90,.80,.036),(0,0,.732),r=.006,seg=3)
    for s in(-1,1):cx(n,'mesa_lado',(.045,.74,.714),(s*.92,0,.357),r=.005)
    cx(n,'mesa_lado',(1.80,.03,.34),(0,.33,.54),r=.004);cx(n,'led_vermelho',(1.78,.008,.008),(0,.385,.708),r=.002,seg=1);cx(n,'led_vermelho',(1.86,.006,.005),(0,-.396,.711),r=.001,seg=1)
