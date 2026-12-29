import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from gestos import *
from mathutils import Vector,Matrix
A=os.path.dirname(os.path.abspath(__file__));SITE=os.path.join(A,'..','..','assets');L=8.0;FPS=30;arg=os.environ;s=cena(1280,720,int(arg.get('AM','40')),(.005,.006,.009))
preto=cor('preto',(.012,.012,.014),.38);mesa=cor('mesa',(.014,.014,.017),.24,0,0,.5);piso=cor('piso',(.010,.010,.013),.13,0,0,.7);tecido=cor('tecido',(.016,.016,.02),.62);metal=cor('metal',(.3,.31,.33),.32,1);tecla=cor('tecla',(.02,.02,.023),.5)
azul=cor('azul',(.10,.38,1),.4,0,7);laranja=cor('laranja',(1,.36,.05),.4,0,7);azulc=cor('azul couro',(.008,.03,.12),.4);larc=cor('laranja couro',(.17,.035,.006),.4);ouro=cor('ouro',(1,.55,.13),.4,0,6)
def tela(nome,arquivo,forca):
    m=bpy.data.materials.new(nome);m.use_nodes=True;t=m.node_tree;b=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED');i=t.nodes.new('ShaderNodeTexImage');i.image=bpy.data.images.load(arquivo,check_existing=True);t.links.new(i.outputs[0],b.inputs['Emission Color']);b.inputs['Emission Strength'].default_value=forca;b.inputs['Base Color'].default_value=(0,0,0,1);b.inputs['Roughness'].default_value=.25;return m
def placa(m,w,h,pai,loc,rot=(0,0,0)):
    me=bpy.data.meshes.new('placa');me.from_pydata([(-w/2,0,-h/2),(w/2,0,-h/2),(w/2,0,h/2),(-w/2,0,h/2)],[],[(0,1,2,3)]);u=me.uv_layers.new();u.data.foreach_set('uv',[0,0,1,0,1,1,0,1]);return obj(me,m,pai,loc,rot)
def vazio(loc=(0,0,0),rz=0,pai=None):
    o=bpy.data.objects.new('grupo',None);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(0,0,rz);o.parent=pai;return o
mapas=['mirage','inferno','dust2','nuke','ancient','anubis','cache'];telas=[tela(n,f'{SITE}/maps/{n}.webp',2.6) for n in mapas]
# Cada posto: o agente olha para +X do grupo; a mesa fica à frente.
MZ=.735
def posto(pai,led,couro,mapa):
    caixa(preto,(.022,.62,.365),(.86,0,MZ+.30),pai,(0,.06,0),.008);p=placa(telas[mapa],.592,.336,pai,(.847,0,MZ+.30),(0,.06,-math.pi/2));caixa(led,(.006,.2,.012),(.873,0,MZ+.33),pai,(0,.06,0),.001);caixa(metal,(.02,.05,.24),(.89,0,MZ+.12),pai);caixa(metal,(.2,.26,.012),(.87,0,MZ+.006),pai)
    caixa(tecla,(.15,.38,.022),(.49,.09,MZ+.012),pai);caixa(led,(.156,.386,.006),(.49,.09,MZ+.005),pai,chanfro=.002)
    for i in range(4):
        for j in range(12):caixa(preto,(.029,.026,.012),(.435+i*.036,-.075+j*.03,MZ+.028),pai,chanfro=.003)
    caixa(tecido,(.3,.36,.004),(.5,-.33,MZ+.002),pai,chanfro=.001);r=caixa(preto,(.11,.06,.034),(.5,-.27,MZ+.02),pai,chanfro=.014);caixa(led,(.03,.012,.004),(.48,-.27,MZ+.038),pai,chanfro=.001)
    # Cadeira
    c=vazio((-.02,0,0),0,pai);caixa(tecido,(.5,.5,.1),(.03,0,.43),c,chanfro=.035);caixa(couro,(.46,.07,.12),(.03,.25,.45),c,chanfro=.03);caixa(couro,(.46,.07,.12),(.03,-.25,.45),c,chanfro=.03)
    e=vazio((-.23,0,.47),0,c);e.rotation_euler=(0,-.16,0);caixa(tecido,(.08,.4,.74),(-.05,0,.38),e,chanfro=.038);caixa(couro,(.09,.06,.46),(-.03,.215,.38),e,chanfro=.028);caixa(couro,(.09,.06,.46),(-.03,-.215,.38),e,chanfro=.028);caixa(couro,(.03,.2,.1),(-.012,0,.66),e,chanfro=.012)
    torno(metal,[(.03,.08),(.03,.4)],c,lados=20)
    for k in range(5):a=k*2*math.pi/5;caixa(preto,(.28,.045,.03),(.14*math.cos(a),.14*math.sin(a),.08),c,(0,0,a))
    return r
GIRO=math.radians(17);TAU=3.1
CT=['ava','seal','gend','diver','fbi'];TR=['darryl','balkan','phoenix','leet2','pro2'];PASSO=.98;MEIO=.98
base=pose('celebrate_ricksaw_idle04',1.2);random.seed(3);P10=[]
TELA=np.array([.847/K,0,(MZ+.30)/K]);HM=MZ/K
class Jogador:
    """Senta, joga e reage. Cada um tem o próprio ritmo de mira e de tecla."""
    def __init__(s,a,g,lado,i,r):
        n=lado*5+i;s.a,s.g,s.lado,s.i,s.r=a,g,lado,i,r;s.f=random.uniform(0,6);s.mira=passos(n+1,L,(.28,1.15),(.75,1.7),.12);s.olho=passos(n+40,L,(.5,1.4),(2.6,1.6),.16);s.corpo=passos(n+80,L,(1.2,2.6),(.020,.030),.55);s.tecla={d:passos(n*7+k+200,L,(.10,.42),(1,),.05) for k,d in enumerate(('index','middle','ring'))};s.at=random.uniform(0,.16)
    def dentro(s,p):
        d=np.array(p[:2])-np.array(s.g.location[:2]);c,q=math.cos(s.g.rotation_euler.z),math.sin(s.g.rotation_euler.z);return np.array([c*d[0]+q*d[1],-q*d[0]+c*d[1],p[2]])/K
    def rumo(s,d):c,q=math.cos(s.g.rotation_euler.z),math.sin(s.g.rotation_euler.z);return np.array([c*d[0]+q*d[1],-q*d[0]+c*d[1],d[2]])
    def senta(s,t,recosta=0,vira=0,tomba=0):
        """Quadril na cadeira e pés no chão; o tronco se inclina a partir daí."""
        W=world(base);q=pos(W,'pelvis');W[:,:2,3]-=q[:2];W[:,2,3]-=q[2]-22.4;tensao=suave(t,.4,TAU)*(1-suave(t,TAU,TAU+.3));b=s.corpo(t);w=2*math.pi/L
        inc=.10+.085*tensao+b[0]+.010*math.sin(2*w*t+s.f)-recosta
        for o,k in(('pelvis',.12),('spine_0',.22),('spine_1',.36),('spine_2',.30)):roda(W,o,eixo((0,0,1),vira*k)@eixo((1,0,0),(b[1]+tomba)*k)@eixo((0,1,0),inc*k))
        for S,z in(('L',1),('R',-1)):
            alcanca(W,'leg_upper_'+S,'leg_lower_'+S,'ankle_'+S,(15.5+1.5*math.sin(s.f+z),z*(6.5+math.sin(s.f)),4.2),(1,z*.25,.9));d=pos(W,'ball_'+S)-pos(W,'ankle_'+S);roda(W,'ankle_'+S,giro(d,[abs(d[0])+abs(d[1])+.1,z*1.2,-2.6]))
        return W
    def joga(s,t,W,solta=0):
        m=s.mira(t)*(1-solta);h=HM+2.0
        alcanca(W,'arm_upper_L','arm_lower_L','hand_L',(16.4,5.6,h),(-.2,.75,-1));mao(W,'L',(1,-.15,-.12),(0,0,-1))
        for d in s.tecla:roda(W,f'finger_{d}_0_L',eixo((0,1,0),max(0,min(.24,s.tecla[d](t)[0]*.26))*(1-solta)))
        alcanca(W,'arm_upper_R','arm_lower_R','hand_R',(16.6+m[0],-10.6+m[1],h+.3),(-.2,-.75,-1));mao(W,'R',(1,.1+m[1]*.05,-.2),(0,0,-1));return W,np.array([m[0],m[1],0])
def ombro(W,S):return pos(W,'arm_upper_'+S)
def pulso(x,n,f):
    """Balanço que começa forte e morre."""
    return math.sin(2*math.pi*f*x)*math.exp(-x*n) if x>0 else 0
def reage(j,t):
    """Corpo do jogador no segundo t. Devolve também o quanto a mão largou o mouse."""
    x=t-TAU-j.at-.10*(j.i if j.lado==0 else 0);fim=6.15+.13*((j.i*3+j.lado)%5)-TAU-j.at;g=suave(x,0,.34)*(1-suave(x,fim,fim+.75));solta=suave(x,-.05,.12)*(1-suave(x,fim+.35,fim+.8));i=j.i
    f=lambda a,b,s=.3,d=.4:volta_e_vai(x,a,b,s,d)
    alvo=TELA+[0,*j.olho(t)];k=.75
    if j.lado==0:
        rec=(.20,.16,.30,.10,.22)[i]*f(0,fim)-.07*abs(pulso(x,1.1,2.2));vira=(.50*f(1.15,2.35),-.42*f(1.15,2.35),.10*f(.8,2.2),.38*f(.5,fim-.3),-.36*f(.6,fim-.3))[i];W=j.senta(t,rec*1.1,vira,(.0,.0,.06*pulso(x,.5,1.1),0,0)[i])
        W,m=j.joga(t,W,solta)
        if x>0:
            if i in(0,1):
                # Soco no ar e, em seguida, toca-aqui com o vizinho.
                S='R' if i==0 else 'L';z=-1 if i==0 else 1;b=1-abs(math.sin(math.pi*min(x,1.2)*1.7))
                W=leva(W,S,ombro(W,S)+[10.5+1.0*b,z*4.5,-2+8.0*b],f(0,1.35 if i==0 else 1.05,.26,.45),(.25,0,1),(.0,-z,.1),(-.1,z*.7,-1),1,.35)
                V='L' if i==0 else 'R';v=1 if i==0 else -1;h=.13*(1-suave(x+j.at+.10*i,1.35,1.56))+.05*suave(x+j.at+.10*i,1.62,1.95);p=np.array([-.50,.47-v*(.020+h),1.27]);W=leva(W,V,j.dentro(p),f(1.02,1.95,.42,.5),j.rumo([.12,v*.12,1]),j.rumo([0,v,0]),(-.2,v*.6,-1),0)
                viz=j.dentro([-.95,.98 if i==0 else 0,1.32]);n=f(1.0,2.45,.35,.5);alvo=alvo*(1-n)+viz*n
            elif i==2:
                # Braços para cima, vibrando.
                for S,z in(('L',1),('R',-1)):W=leva(W,S,ombro(W,S)+[3.5,z*5,17.2+2.2*math.sin(2*math.pi*2.3*x+z*.3)],f(0,2.15,.34,.55),(.1,z*.12,1),(1,0,0),(-.3,z*1,-.3),1,.45)
                alvo=alvo+[0,0,9*f(.1,1.9)]
            elif i==3:
                # Palmas, virado para o time.
                a=2.7+2.3*math.sin(2*math.pi*3.1*x);c=(ombro(W,'L')+ombro(W,'R'))/2;dx=np.array([math.cos(vira),math.sin(vira),0]);dy=np.array([-dx[1],dx[0],0])
                for S,z in(('L',1),('R',-1)):W=leva(W,S,c+dx*12.2+dy*z*(a*.5+1.0)+[0,0,-2.2],f(.05,2.3,.35,.5),dx*.55+np.array([0,0,.85])-dy*z*.10,-dy*z,(-.2,z*.9,-1),.1)
                n=f(.5,2.4);alvo=alvo*(1-n)+j.dentro([-.95,2.0,1.35])*n
            else:
                W=leva(W,'R',ombro(W,'R')+[7,-2,8.5+3.2*math.sin(2*math.pi*2.0*x)],f(0,1.9,.3,.5),(.2,0,1),(0,1,.1),(-.1,-.7,-1),1,.4);n=f(.6,2.3);alvo=alvo*(1-n)+j.dentro([-.95,2.95,1.35])*n
    else:
        rec=(.30,-.10,.34,.16,.30)[i]*f(.05,fim,.5,.6);vira=(0,0,.10*f(1,2.4),.40*f(.5,2.3),-.12*f(.5,2.3))[i];W=j.senta(t,rec,vira);W,m=j.joga(t,W,solta);nega=.22*f(.45,2.2)*math.sin(2*math.pi*1.15*x)
        if x>0:
            if i in(0,3):
                # "Como assim?": palmas abertas para a tela, depois as mãos caem no colo.
                for S,z in(('L',1),('R',-1)):W=leva(W,S,ombro(W,S)+[11.5,z*5.5,-6.5+1.2*pulso(x,.7,1.6)],f(.12,1.45 if i==0 else 1.8,.34,.5),(1,z*.45,.16),(-.12,z*.15,1),(-.2,z*.9,-1),0)
                if i==0:
                    for S,z in(('L',1),('R',-1)):W=leva(W,S,(10.5,z*6.0,27.6),f(1.5,2.55,.45,.6),(1,-z*.25,-.15),(0,0,-1),(-.3,z*.9,-.6),.25)
                if i==3:n=f(.45,2.2);alvo=alvo*(1-n)+j.dentro([.95,1.96,1.30])*n
            elif i==1:
                # Soca a mesa uma vez e baixa a cabeça.
                b=suave(x,.0,.22)*(1-suave(x,.24,.36));W=leva(W,'R',(15.0,-11.5,HM+2.4+7.5*b),f(0,2.3,.14,.5),(1,.2,-.05),(0,1,-.15),(-.2,-.8,-1),1,.55);n=f(.4,2.2,.45,.6);alvo=alvo*(1-n)+np.array([24,0,HM+2])*n
            else:
                # Recosta, mãos no colo, e olha para o alto.
                for S,z in(('L',1),('R',-1)):W=leva(W,S,(10.0,z*6.2,27.6),f(.25,2.45,.5,.6),(1,-z*.25,-.15),(0,0,-1),(-.3,z*.9,-.6),.25)
                n=f(.15,1.35,.45,.55);alvo=alvo*(1-n)+(TELA+[0,0,26])*n
            alvo=alvo+np.array([0,30*nega,0])
    olha(W,alvo,k);return W,m
def monta():
    caixa(piso,(40,40,.1),(0,0,-.05),chanfro=0)
    for lado,(nomes,led,couro) in enumerate(((CT,azul,azulc),(TR,laranja,larc))):
        for i,n in enumerate(nomes):
            g=vazio(((-1 if lado==0 else 1)*MEIO,i*PASSO,0),-GIRO if lado==0 else math.pi+GIRO);r=posto(g,led,couro,0);a=Agente(n);a.raiz.parent=g;P10.append(Jogador(a,g,lado,i,r))
    c=(len(CT)-1)*PASSO/2
    caixa(mesa,(1.34,5*PASSO+.1,.035),(0,c,MZ-.0175),chanfro=.01);caixa(azul,(.012,5*PASSO+.1,.012),(-.672,c,MZ-.018),chanfro=.002);caixa(laranja,(.012,5*PASSO+.1,.012),(.672,c,MZ-.018),chanfro=.002);caixa(preto,(.5,.04,MZ-.04),(0,-.42,MZ/2),chanfro=.01);caixa(preto,(.5,.04,MZ-.04),(0,4*PASSO+.42,MZ/2),chanfro=.01)
    placa(tela('logo',f'{SITE}/ebcs-480.webp',1.6),.36,.36,None,(0,-.445,.4))
    # Gabinetes no meio da mesa
    for i in range(5):
        for l,led in((-1,azul),(1,laranja)):caixa(preto,(.2,.4,.42),(l*.2,i*PASSO+.2,.24),chanfro=.012)
    # Parede com o triângulo da EBCS
    caixa(cor('parede',(.02,.021,.026),.6),(24,.2,9),(0,9.2,3),chanfro=0);P3=[Vector(p) for p in((0,9,3.75),(-2.05,9,.3),(2.05,9,.3))];m=sum(P3,Vector())/3
    for e,k in((1,ouro),(.84,azul)):
        for a,b in((0,1),(1,2),(2,0)):p,q=m+(P3[a]-m)*e,m+(P3[b]-m)*e;d=q-p;caixa(k,(d.length,.03,.06 if e==1 else .025),(p+q)/2,None,(0,-math.atan2(d.z,d.x),0),0)
placa(tela('logo2',f'{SITE}/ebcs-480.webp',2.2),1.5,1.5,None,(0,8.95,1.38));monta();yc=2*PASSO
luz('AREA',(-3.2,-2.5,3.8),(-.9,yc-.4,1),420,(.72,.84,1),2);luz('AREA',(3.2,-2.5,3.8),(.9,yc-.4,1),420,(1,.8,.6),2);luz('AREA',(0,yc,3.6),(0,yc,.8),170,(1,.96,.9),2.2);luz('AREA',(-4.2,yc+2.5,2.6),(-.9,yc,1),520,(.25,.5,1),1.4);luz('AREA',(4.2,yc+2.5,2.6),(.9,yc,1),520,(1,.45,.12),1.4)
for o in bpy.data.objects:
    if o.type=='LIGHT':o.visible_glossy=o.location.z>3
CAM=eval(arg.get('CAM','((0,-3.7,2.0),(0,1.5,1.12),40)'));cam=camera(*CAM)
FINAL=arg.get('FINAL')
def quadro(t):
    # FINAL=1: na etapa da final, a comemoração se alonga até o vídeo acabar.
    q=4.8+(t-4.8)*.6 if FINAL and 4.8<t<7 else t
    for j in P10:W,m=reage(j,q);j.r.location=(.5+m[0]*K,-.27+m[1]*K,MZ+.02);j.a.usa(W)
    w=2*math.pi*t/L;p,q=CAM[:2];mira(cam,(p[0]+.16*math.sin(w),p[1]+.10*math.cos(w),p[2]),q)
saida(s,quadro,L,FPS,'mix-final' if FINAL else 'mix')
