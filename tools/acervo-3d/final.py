import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from agentes import *;import time,random
A=os.path.dirname(os.path.abspath(__file__));L=6.0;FPS=30;arg=os.environ;s=cena(1280,608,int(arg.get('AM','40')),(.006,.006,.008))
elenco=[('jungle','crasswater_idle04',0,-1.6,.66,.16),('swat','rouchard_idle03',0,-.76,.16,.10),('sas',None,0,0,-.12,0),('pro','goggles_idle04',.5,.78,.12,-.10),('leet','muhlik_idle01',.5,1.62,.66,-.16)]
FASE=dict(jungle=2.7,swat=0,pro=3.1,leet=4.3)
G=[]
for k,c,t0,x,y,r in elenco:
    a=Agente(k);a.raiz.location=(x,y,0);a.raiz.rotation_euler=(0,0,-math.pi/2+r);G.append((a,c,t0))
T=taca();T.scale=(1.2,)*3
def sas(t):
    w=2*math.pi/L;b=.5+.5*math.sin(3*w*t-1.2);e=.5+.5*math.sin(w*t);W=world(pose('celebrate_ricksaw_idle04',1.2))
    q=pos(W,'pelvis');W[:,:2,3]-=q[:2];W[:,2,3]-=1.6*(1-b);roda(W,'spine_1',eixo((0,1,0),-.09-.04*b));roda(W,'spine_0',eixo((1,0,0),.05*math.sin(w*t)));roda(W,'neck_0',eixo((0,1,0),-.16-.06*b));roda(W,'head_0',eixo((0,0,1),.22*math.sin(w*t+.6)))
    for S in'LR':alcanca(W,'leg_upper_'+S,'leg_lower_'+S,'ankle_'+S,pos(world(pose('celebrate_ricksaw_idle04',1.2)),'ankle_'+S)-[*q[:2],0],(1,0,0))
    c=np.array([6.6,2.2*math.sin(w*t),74.6+3.4*b]);tz=.05*math.sin(w*t)
    for S,z in(('L',1),('R',-1)):
        alvo=c+np.array([-1.2,z*5.9,-2.4]);roda(W,'clavicle_'+S,eixo((1,0,0),z*.38));alcanca(W,'arm_upper_'+S,'arm_lower_'+S,'hand_'+S,alvo,(.15,z*1,-.25));mao(W,S,(.35,z*-.12,1),(.15,-z,.05))
        for f in('index','middle','ring','pinky'):
            for j in(0,1,2):
                n=f'finger_{f}_{j}_{S}';d=pos(W,f'finger_{f}_{min(2,j+1)}_{S}')-pos(W,n);roda(W,n,eixo((1,0,0),z*.17))
    return W,c,tz
ouro=cor('faixa',(1,.55,.13),.4,0,7);frio=cor('fria',(.42,.62,1),.4,0,2.2);piso=cor('piso',(.012,.012,.014),.16,0,0,.6);parede=cor('parede',(.011,.011,.013),.55)
caixa(piso,(30,30,.1),(0,0,-.05),chanfro=0);caixa(parede,(16,.2,9),(0,4.2,3),chanfro=0)
# Triângulo da EBCS em luz, atrás da taça.
P3=[(0,3.9,4.05),(-3.1,3.9,-.35),(3.1,3.9,-.35)]
from mathutils import Vector
for k,(e,m) in enumerate(((1,ouro),(.8,frio))):
    c=Vector((0,3.9,1.15));q=[c+(Vector(p)-c)*e for p in P3]
    for a,b in((0,1),(1,2),(2,0)):
        d=q[b]-q[a];caixa(m,(d.length,.03,.045 if k==0 else .02),(q[a]+q[b])/2,None,(0,-math.atan2(d.z,d.x),0),0)
random.seed(4)
for i in range(46):
    x=random.uniform(-7,7);z=random.uniform(.2,4.6)
    if abs(x)<2.2 and z<3.6:continue
    me=bpy.data.meshes.new('l');import bmesh;bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=2,radius=random.uniform(.015,.05));bm.to_mesh(me);obj(me,random.choice((ouro,ouro,frio)),None,(x,random.uniform(3.2,4),z))
H=3.4;conf=[];mc=[cor('c%d'%i,c,.3,m) for i,(c,m) in enumerate((((1,.6,.14),1),((1,.78,.32),1),((.85,.86,.9),1),((.9,.42,.05),0),((.12,.3,.75),0)))]
for i in range(260):
    o=caixa(random.choice(mc),(random.uniform(.018,.034),random.uniform(.03,.055),.0012),(0,0,0),chanfro=0);conf.append((o,random.uniform(-2.5,2.5),random.uniform(-1.6,2.6),random.uniform(0,H),random.choice((1,1,2)),[random.choice((-3,-2,-1,1,2,3)) for _ in'xyz'],random.uniform(0,6.28),random.uniform(.03,.12)))
luz('AREA',(2.6,-4.2,3.6),(0,0,1.6),210,(1,.9,.78),1.8);luz('AREA',(-3.4,-3,2.4),(0,0,1.5),95,(.6,.76,1),1.6);luz('AREA',(-2.8,2.6,3.6),(0,0,1.5),330,(1,.68,.3),1);luz('AREA',(2.8,2.6,3.6),(0,0,1.5),330,(1,.68,.3),1);luz('AREA',(0,-2.2,4.6),(0,0,2.1),150,(1,.93,.82),.8);luz('AREA',(0,-3.4,.7),(0,0,1.5),26,(1,.8,.6),2)
cam=camera((0,-6.4,1.7),(0,0,1.9),63);cam.data.dof.use_dof=True;cam.data.dof.focus_distance=6.35;cam.data.dof.aperture_fstop=1.6
def quadro(t):
    w=2*math.pi/L
    for a,c,t0 in G:
        if c:a.usa(fixa(ciclo(c,t0,(t+FASE[a.k])%L,L)))
        else:
            W,q,tz=sas(t);a.usa(W);T.location=a.raiz.location+Vector((q[1]*K,-q[0]*K,q[2]*K-.045));T.rotation_euler=(0,tz,.18*math.sin(w*t))
    for o,x,y,z,v,r,f,b in conf:
        o.location=(x+b*math.sin(2*w*t+f),y,(z-v*H*t/L)%H+.2);o.rotation_euler=[r[j]*w*t*1+f*(j+1) for j in range(3)]
    mira(cam,(.16*math.sin(w*t),-6.4,1.7),(0,0,1.9))
saida(s,quadro,L,FPS,'final')
