"""Gestos por cima da captura de movimento do jogo: andar, olhar, apertar a mão, jogar."""
import agentes as ag;from agentes import *;import random
JC=json.load(open(D+'/c.json'));BC=open(D+'/c.bin','rb').read()
for _n,_k in JC.items():_r=_k['dados'];ag._c[_n]=(np.frombuffer(BC,np.float32,_r[1],_r[0]).reshape(_k['n'],len(N),7).astype(float),_k['dur'])
FRENTE=None
def frente(W):
    """Para onde a cabeça aponta. A referência é o agente parado, de frente para +X."""
    global FRENTE
    if FRENTE is None:
        R=world(pose('idle_rifle',0))[N.index('head_0'),:3,:3];a=J['agentes']['fbi'];b=arr(a['bind']).reshape(-1,7).astype(float);h=mat(b[:,:3],b[:,3:])[a['ossos'].index('head_0'),:3,:3];FRENTE=h.T@np.array([1.,0,0])
    return W[N.index('head_0'),:3,:3]@FRENTE
def olha(W,alvo,k=.8,lim=1.05):
    """Vira pescoço e cabeça para o alvo, até onde uma pessoa vira."""
    for osso,parte in(('spine_3',.18),('neck_0',.45),('head_0',1)):
        f=frente(W);d=np.array(alvo,float)-pos(W,'head_0');yw=(math.atan2(d[1],d[0])-math.atan2(f[1],f[0])+math.pi)%(2*math.pi)-math.pi;pt=math.atan2(d[2],math.hypot(d[0],d[1]))-math.asin(max(-1,min(1,f[2]/np.linalg.norm(f))))
        yw=max(-lim,min(lim,yw))*k*parte;pt=max(-.6,min(.6,pt))*k*parte;a=math.atan2(f[1],f[0])+yw;roda(W,osso,eixo((-math.sin(a),math.cos(a),0),-pt)@eixo((0,0,1),yw))
    return W
DEDOS={S:[i for i,n in enumerate(N) if n.startswith('finger_') and n.endswith('_'+S)] for S in 'LR'}
BRACO={S:[i for i in desc('clavicle_'+S)] for S in 'LR'}
ABERTA=pose('banner_celebrate03',6.2);PUNHO=pose('ct_main_menu_elite_idle',1)
def cobre(l,c,g,ossos):
    """Troca só a rotação dos ossos pedidos, na medida g."""
    if g<=0:return l
    o=l.copy();o[ossos,3:]=slerp(l[ossos,3:],c[ossos,3:],g);return o
def dedos(l,S,fecha):return cobre(cobre(l,ABERTA,1,DEDOS[S]),PUNHO,fecha,DEDOS[S])
def curva(W,S,q,quais=('index','middle','ring','pinky')):
    """Fecha os dedos na direção da palma."""
    f=pos(W,'finger_middle_0_'+S)-pos(W,'hand_'+S);l=pos(W,'finger_index_0_'+S)-pos(W,'finger_pinky_0_'+S);n=np.cross(l,f) if S=='R' else np.cross(f,l);a=np.cross(f,n)
    for d in quais:
        for j in(0,1,2):roda(W,f'finger_{d}_{j}_{S}',eixo(a,q*(1,1,.7)[j]))
def leva(W,S,alvo,g,dedo,palma,polo=None,fecha=0,extra=0):
    """Leva a mão ao alvo na medida g, com os dedos e a palma orientados."""
    if g<=0:return W
    z=1 if S=='L' else -1;U=world(dedos(local(W),S,fecha));alcanca(U,'arm_upper_'+S,'arm_lower_'+S,'hand_'+S,alvo,polo or (-.25,z*.55,-1));mao(U,S,dedo,palma)
    if extra:curva(U,S,extra)
    if fecha==1:curva(U,S,.8,('index',))
    return world(mix(local(W),local(U),g,BRACO[S]))
def world_l(c,l):
    """Corpo de l com os braços de c."""
    return cobre(l,c,1,BRACO['L']+BRACO['R'])
def anda(l,W0,g):
    """Braços soltos que balançam com a perna contrária, no ritmo real do passo."""
    p=(pos(W0,'ankle_R')-pos(W0,'ankle_L'))[0]/14;solto=pose('banner_celebrate01',.6);o=l.copy()
    for S in 'LR':o[BRACO[S],3:]=solto[BRACO[S],3:]
    W=world(o)
    for S,s in(('L',1),('R',-1)):q=s*p*g;roda(W,'arm_upper_'+S,eixo((0,1,0),-.34*q));roda(W,'arm_lower_'+S,eixo((0,1,0),-g*(.22+.20*max(0,q))))
    return W
def passos(semente,L,ritmo,amp,pulo=.13):
    """Sinal que para e salta, como a mira de quem joga. Repete em L segundos."""
    r=random.Random(semente);T=[];t=0
    while t<L-ritmo[0]:T.append(t);t+=r.uniform(*ritmo)
    V=[np.array([r.gauss(0,1)*a for a in amp]) for _ in T]
    def f(t):
        t%=L;i=max(k for k,x in enumerate(T) if x<=t);return V[i-1]+(V[i]-V[i-1])*suave(t,T[i],T[i]+pulo)
    return f
def volta_e_vai(t,a,b,sobe=.35,desce=.45):return suave(t,a,a+sobe)*(1-suave(t,b,b+desce))
def poe(W,x,y,g):
    """Leva o corpo inteiro para (x, y), girado em g graus em torno do quadril."""
    R=eixo((0,0,1),math.radians(g));c=pos(W,'pelvis')*[1,1,0];W=W.copy();W[:,:3,3]=(W[:,:3,3]-c)@R.T+[x,y,0];W[:,:3,:3]=R@W[:,:3,:3];return W
def assenta(A,Bw,t,t0,primeiro='R',passo=.34):
    """Sai da passada e fica à vontade, um pé de cada vez, sem arrastar."""
    segundo='L' if primeiro=='R' else 'R';g=suave(t,t0-.05,t0+2*passo)
    if g<=0:return A
    if g>=1:return Bw
    W=world(mix(local(A),local(Bw),g))
    for S,a in((primeiro,t0),(segundo,t0+passo*.85)):
        f=suave(t,a,a+passo);p,q=pos(A,'ankle_'+S),pos(Bw,'ankle_'+S);i=N.index('ankle_'+S);d=min(3.2,np.linalg.norm(q-p)*.35);alcanca(W,'leg_upper_'+S,'leg_lower_'+S,'ankle_'+S,p*(1-f)+q*f+np.array([0,0,d*math.sin(math.pi*f)]),A[N.index('ball_'+S),:3,3]*(1-f)+Bw[N.index('ball_'+S),:3,3]*f-(p*(1-f)+q*f)+[0,0,.01])
        qa,qb=quat(A[i]),quat(Bw[i]);R=mat(np.zeros(3),slerp(qa,qb,f))[:3,:3];roda(W,'ankle_'+S,R@W[i,:3,:3].T)
    return W
def ergue(W,g,alto=41.6):
    """Caminhada de quem está à toa: quadril alto, e os pés ficam onde a captura pisou."""
    if g<=0:return W
    lim=[]
    for S in 'LR':h,j,a=pos(W,'leg_upper_'+S),pos(W,'leg_lower_'+S),pos(W,'ankle_'+S);l=(np.linalg.norm(j-h)+np.linalg.norm(a-j))*.985;lim.append(a[2]+math.sqrt(max(0,l*l-((a-h)[:2]**2).sum()))-h[2])
    q=pos(W,'pelvis')[2];lim.append(alto-q);k=1.2;dz=max(0,-k*math.log(sum(math.exp(-x/k) for x in lim)))*g;U=W.copy();U[filhos(N.index('pelvis')),2,3]+=dz
    for S in 'LR':
        i=N.index('ankle_'+S);a=pos(W,'ankle_'+S);R=W[i,:3,:3].copy();joelho=pos(W,'leg_lower_'+S)-(pos(W,'leg_upper_'+S)+a)/2+[2,0,0];alcanca(U,'leg_upper_'+S,'leg_lower_'+S,'ankle_'+S,a,joelho);roda(U,'ankle_'+S,R@U[i,:3,:3].T)
    return U
