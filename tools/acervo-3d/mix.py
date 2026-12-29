import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from agentes import *;import random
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
GIRO=math.radians(17)
CT=['ava','seal','gend','diver','fbi'];TR=['darryl','balkan','phoenix','leet2','pro2'];PASSO=.98;MEIO=.98
vitoria=['doctor_start','rouchard_idle03','crasswater_idle01','goggles_idle01','ava_start'];vt=[.4,1.4,.4,.6,3.0]
base=pose('celebrate_ricksaw_idle04',1.2);TRONCO=[i for i in desc('spine_0')];random.seed(3);P10=[]
def sentado(t,f,lado):
    W=world(base);q=pos(W,'pelvis');W[:,:2,3]-=q[:2];W[:,2,3]-=q[2]-22.4;w=2*math.pi/L
    roda(W,'pelvis',eixo((0,1,0),.02));roda(W,'spine_1',eixo((0,1,0),.10+.012*math.sin(2*w*t+f)));roda(W,'neck_0',eixo((0,1,0),.06));roda(W,'head_0',eixo((0,0,1),.07*math.sin(w*t*2+f*2))@eixo((0,1,0),.03*math.sin(3*w*t+f)))
    for S,z in(('L',1),('R',-1)):
        alcanca(W,'leg_upper_'+S,'leg_lower_'+S,'ankle_'+S,(15.5+1.5*math.sin(f+z),z*(6.5+math.sin(f)),4.2),(1,z*.25,.9))
        for n in('ankle_',):
            d=pos(W,'ball_'+S)-pos(W,n+S);roda(W,n+S,giro(d,[abs(d[0])+abs(d[1])+.1,z*1.2,-2.6]))
    m=np.array([.9*math.sin(5*w*t+f)+.5*math.sin(9*w*t+f),1.3*math.sin(4*w*t+2*f),0]);h=MZ/K+2.0
    alcanca(W,'arm_upper_L','arm_lower_L','hand_L',(16.4,5.6,h+.25*math.sin(12*w*t+f)),(-.2,.75,-1));mao(W,'L',(1,-.15,-.12),(0,0,-1));alcanca(W,'arm_upper_R','arm_lower_R','hand_R',(16.6+m[0],-10.6+m[1],h+.3),(-.2,-.75,-1));mao(W,'R',(1,.1,-.2),(0,0,-1));return W,m
def monta():
    caixa(piso,(40,40,.1),(0,0,-.05),chanfro=0)
    for lado,(nomes,led,couro) in enumerate(((CT,azul,azulc),(TR,laranja,larc))):
        for i,n in enumerate(nomes):
            g=vazio(((-1 if lado==0 else 1)*MEIO,i*PASSO,0),-GIRO if lado==0 else math.pi+GIRO);r=posto(g,led,couro,0);a=Agente(n);a.raiz.parent=g;P10.append((a,lado,i,r,random.uniform(0,6)))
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
def quadro(t):
    for a,l,i,r,f in P10:
        W,m=sentado(t,f,l);r.location=(.5+m[0]*K,-.27+m[1]*K,MZ+.02)
        d=.12*i;g=suave(t,2.6+d,3.05+d)*(1-suave(t,6.0+d,6.7+d))
        if g>0:
            q=local(W)
            if l==0:
                c='celebrate_'+vitoria[i];p=pose(c,vt[i]+(t-2.6-d)*.95);x=q.copy();sel=[k for k in TRONCO if N[k]!='spine_0'];x[sel,3:]=p[sel,3:];q=mix(q,x,g);W=world(q)
            else:
                for n,e,an in(('spine_1',(0,1,0),.16),('neck_0',(0,1,0),.30),('head_0',(0,1,0),.28)):roda(W,n,eixo(e,an*g))
                roda(W,'head_0',eixo((0,0,1),.22*g*math.sin((t-3)*5+f)))
                if i in(0,3):
                    b=pos(W,'head_0');W2=W.copy();alcanca(W2,'arm_upper_R','arm_lower_R','hand_R',b+[5.2,-2.6,4.2],(.2,-1,-.6));mao(W2,'R',(-.35,.9,.25),(-1,-.2,-.3));W=world(mix(local(W),local(W2),g))
        a.usa(W)
saida(s,quadro,L,FPS,'mix')
