"""Cenas da página inicial. CENA=retratos|versus|ataque|defesa|chegada|premio"""
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from armas import *;import random
from mathutils import Vector
A=os.path.dirname(os.path.abspath(__file__));SITE=os.path.join(A,'..','..','assets');E=os.environ;CENA=E['CENA'];AM=int(E.get('AM','36'));FPS=30;w2=2*math.pi
TIME1=dict(skull='seal',CFM='gend',Nox='fbi',Lenox='diver',Tyty='ava');TIME2=dict(Jnt='darryl',Rnx='balkan',Fae='phoenix',Dhosh='leet2',Xuim='pro2')
def centra(W):
    x=pos(W,'pelvis');W[:,:2,3]-=x[:2];return W
def girado(W,g):
    R=eixo((0,0,1),g);W[:,:3,3]=W[:,:3,3]@R.T;W[:,:3,:3]=R@W[:,:3,:3];return W
def no(m,tipo):return next(n for n in m.node_tree.nodes if n.type==tipo)
def rugoso(nome,a,b,esc,rug=(.35,.8),rel=.25,verniz=0):
    m=cor(nome,a,.5,0,0,verniz);t=m.node_tree;L=t.links.new;p=no(m,'BSDF_PRINCIPLED');c=t.nodes.new('ShaderNodeTexCoord');n=t.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=esc;n.inputs['Detail'].default_value=9;L(c.outputs['Object'],n.inputs['Vector']);r=t.nodes.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.36;r.color_ramp.elements[1].position=.66;r.color_ramp.elements[0].color=(*a,1);r.color_ramp.elements[1].color=(*b,1);L(n.outputs[0],r.inputs[0]);L(r.outputs[0],p.inputs['Base Color']);q=t.nodes.new('ShaderNodeMapRange');q.inputs[1].default_value=.35;q.inputs[2].default_value=.65;q.inputs[3].default_value,q.inputs[4].default_value=rug;L(n.outputs[0],q.inputs[0]);L(q.outputs[0],p.inputs['Roughness']);h=t.nodes.new('ShaderNodeBump');h.inputs['Strength'].default_value=rel;h.inputs['Distance'].default_value=.02;L(n.outputs[0],h.inputs['Height']);L(h.outputs[0],p.inputs['Normal']);return m
def imagem(nome,arq,forca=0,rug=.6):
    m=cor(nome,(0,0,0),rug);t=m.node_tree;b=no(m,'BSDF_PRINCIPLED');i=t.nodes.new('ShaderNodeTexImage');i.image=bpy.data.images.load(arq,check_existing=True);t.links.new(i.outputs[0],b.inputs['Emission Color' if forca else 'Base Color'])
    if forca:b.inputs['Emission Strength'].default_value=forca
    return m
def placa(m,w,h,loc,rot=(0,0,0),pai=None):
    me=bpy.data.meshes.new('placa');me.from_pydata([(-w/2,0,-h/2),(w/2,0,-h/2),(w/2,0,h/2),(-w/2,0,h/2)],[],[(0,1,2,3)]);u=me.uv_layers.new();u.data.foreach_set('uv',[0,0,1,0,1,1,0,1]);return obj(me,m,pai,loc,rot)
def triangulo(ouro,frio,c,alt,y,g=.045):
    P3=[(0,y,c+alt*.62),(-alt*.72,y,c-alt*.38),(alt*.72,y,c-alt*.38)];o=Vector((0,y,c-alt*.05))
    for e,m,l in((1,ouro,g),(.82,frio,g*.45)):
        q=[o+(Vector(p)-o)*e for p in P3]
        for a,b in((0,1),(1,2),(2,0)):d=q[b]-q[a];caixa(m,(d.length,.03,l),(q[a]+q[b])/2,None,(0,-math.atan2(d.z,d.x),0),0)
def bolha(m,r,loc):
    import bmesh;me=bpy.data.meshes.new('l');b=bmesh.new();bmesh.ops.create_icosphere(b,subdivisions=2,radius=r);b.to_mesh(me);return obj(me,m,None,loc)
class Po:
    """Poeira que sobe em ciclo."""
    def __init__(s,ms,n,X,Y,H,L,tam=(.004,.012),z0=0):
        s.p=[(bolha(random.choice(ms),random.uniform(*tam),(0,0,0)),random.uniform(*X),random.uniform(*Y),random.uniform(0,H),random.choice((1,1,2)),random.uniform(0,w2),random.uniform(.05,.2)) for _ in range(n)];s.H=H;s.L=L;s.z0=z0
    def usa(s,t):
        for o,x,y,z,v,f,b in s.p:h=(z+v*s.H*t/s.L)%s.H;o.location=(x+b*math.sin(w2*t/s.L+f),y+b*math.cos(w2*t/s.L+f),h+s.z0);o.scale=(max(.01,math.sin(math.pi*h/s.H)),)*3
def soluz():
    for o in bpy.data.objects:
        if o.type=='LIGHT':o.visible_glossy=o.visible_transmission=o.visible_camera=False
def escurece(s,t,L,e=.28,f=.4):s.view_settings.exposure=-9*(1-suave(t,-.05,e)*(1-suave(t,L-f,L-.02)))

if CENA=='retratos':
    s=cena(400,400,64,(.03,.03,.035));s.render.film_transparent=True;s.render.image_settings.color_mode='RGBA';os.makedirs(A+'/retratos',exist_ok=True)
    for i,(n,k) in enumerate([*TIME2.items(),*TIME1.items()]):
        for o in list(bpy.data.objects):bpy.data.objects.remove(o)
        a=Agente(k);a.raiz.rotation_euler=(0,0,-math.pi/2+(.62 if i%2 else .22));W=centra(world(pose('cu_t_pose01' if i<5 else 'cu_ct_pose01',0)));roda(W,'head_0',eixo((0,0,1),-.18 if i%2 else -.05));roda(W,'head_0',eixo((0,1,0),-.04));a.usa(W);h=Vector(a.raiz.rotation_euler.to_matrix()@Vector(pos(W,'head_0')*K))
        c=(1,.66,.2) if i>4 else (.62,.78,1);luz('AREA',(1.1,-1.8,h.z+.7),h,55,(1,.94,.86),.8);luz('AREA',(-1.6,-1.2,h.z),h,16,c,.9);luz('AREA',(-1,1.3,h.z+.5),h,130,c,.5);luz('AREA',(1.1,1.3,h.z+.4),h,130,c,.5)
        camera((h.x,-2.6,h.z+.02),(h.x,0,h.z-.005),142);s.render.filepath=f'{A}/retratos/{i}.png';bpy.ops.render.render(write_still=True)
    sys.exit()

ouro=lambda f=7:cor('neon ouro',(1,.55,.13),.4,0,f);azul=lambda f=5:cor('neon azul',(.14,.42,1),.4,0,f);brasa=lambda:cor('brasa',(1,.36,.06),.4,0,9)
random.seed(11)
if CENA=='versus':
    L=6;s=cena(1600,720,AM,(.004,.005,.008));caixa(rugoso('asfalto',(.008,.008,.01),(.022,.022,.026),1.3,(.05,.42),.12),(40,40,.1),(0,0,-.05),chanfro=0);caixa(rugoso('muro',(.012,.013,.017),(.022,.022,.028),.7),(40,.2,12),(0,5,4),chanfro=0)
    ou,az=ouro(9),azul(6);triangulo(ou,az,1.62,3.5,4.6,.055)
    for i in range(9):
        for l,m in((-1,ou),(1,az)):caixa(m,(.03,.02,3+.35*math.sin(i*2.1)),(l*(3.0+i*.62),4.85,1.2+.5*math.cos(i*1.7)),chanfro=0)
    T=[('phoenix','lookatgun',-1.0,-.1,.30),('balkan','idle',-2.05,-.2,.26),('pro2','weightshift',-3.0,-.05,.34),('darryl','lookback',-1.62,1.15,.24),('leet2','idle',-2.78,1.15,.28)]
    CT=[('sas','weightshift',1.0,-.1,-.5),('gend','idle',2.05,-.2,-.5),('seal','lookat',3.0,-.05,-.55),('fbi','idle',1.55,1.15,-.42),('ava','weightshift',2.66,1.15,-.45)]
    for l,m in((-1,ou),(1,az)):caixa(cor('degrau%d'%l,(.02,.02,.024),.4),(2.9,1.3,.42),(l*2.2,1.45,.21),chanfro=.015);caixa(m,(2.9,.012,.014),(l*2.2,.79,.40),chanfro=0)
    G=[]
    for l,(cs,ar,nm) in enumerate(((T,'ak','t_main_menu_rifle02_%s'),(CT,'m4','ct_main_menu_rifle_%s_handrepo_m4'))):
        for i,(k,c,x,y,r) in enumerate(cs):
            a=Agente(k);a.raiz.location=(x,y,.42 if y>1 else 0);a.raiz.rotation_euler=(0,0,-math.pi/2+r);n=nm%c;d=clip(n)[1];G.append((a,Arma(ar,a.raiz),n,max(0,min(d-6.05,.35*i)),(i*1.27)%6))
    b=Arma('c4');b.o.scale=(1.7,)*3;b.o.location=(0,-.5,.09);b.o.rotation_euler=(0,0,-.5);verm=luz('POINT',(0,-.35,.3),(0,0,0),4,(1,.06,.03),.05)
    p=Po([brasa(),ou],90,(-4.6,4.6),(-1.6,3.5),3.4,L);p2=Po([az],50,(.2,4.6),(-1,3.5),3.4,L)
    luz('AREA',(-3.6,-4,3.2),(-1.8,0,1.2),620,(1,.74,.46),1.6);luz('AREA',(3.6,-4,3.2),(1.8,0,1.2),620,(.6,.78,1),1.6);luz('AREA',(-3.2,3.6,3.2),(-1.8,.4,1.2),620,(1,.46,.1),1.2);luz('AREA',(3.2,3.6,3.2),(1.8,.4,1.2),620,(.18,.42,1),1.2);luz('AREA',(0,-5,3),(0,0,1.1),160,(1,.95,.9),2.5);soluz()
    cam=camera((0,-7.6,1.3),(0,0,1.22),37)
    def quadro(t):
        for a,g,n,t0,f in G:W=world(ciclo(n,t0,(t+f)%L,L));a.usa(W);g.segue(W)
        verm.data.energy=.3+22*max(0,math.sin(w2*t))**6;p.usa(t);p2.usa(t);mira(cam,(.22*math.sin(w2*t/L),-7.6,1.3),(0,0,1.2))
elif CENA in('ataque','defesa'):
    L=4.4;s=cena(960,720,AM,(.02,.014,.009) if CENA=='ataque' else (.006,.010,.02));atk=CENA=='ataque'
    caixa(rugoso('areia',(.10,.075,.05),(.21,.16,.11),1.6,(.5,.95),.35),(30,30,.1),(0,0,-.05),chanfro=0);muro=rugoso('reboco',(.12,.09,.062),(.21,.165,.115),.9,(.7,.95),.3)
    B=Vector((66*K,92*K,.0));mad=rugoso('madeira',(.10,.05,.02),(.22,.12,.05),5,(.5,.85),.3);rip=rugoso('ripa',(.07,.035,.015),(.14,.075,.03),6,(.5,.85),.3)
    def caixote(x,y,z,t,g):
        o=bpy.data.objects.new('c',None);bpy.context.collection.objects.link(o);o.location=(x,y,z+t/2);o.rotation_euler=(0,0,g);caixa(mad,(t*.94,)*3,(0,0,0),o)
        for a in(-1,1):
            for c in(-1,1):
                e=t*.46
                caixa(rip,(t,.09*t,.09*t),(0,a*e,c*e),o);caixa(rip,(.09*t,t,.09*t),(a*e,0,c*e),o);caixa(rip,(.09*t,.09*t,t),(a*e,c*e,0),o)
        for f in(0,1):q=caixa(rip,(t*1.2,.03,.1*t),(0,0,0),o,(0,.78,0));q.location=(0,-t*.475,0) if f==0 else (0,t*.475,0)
        q=caixa(rip,(.03,t*1.2,.1*t),(t*.475,0,0),o,(.78,0,0))
    # Parede atrás, vista de quem está à frente da bomba (câmera em +X olhando para -X).
    caixa(muro,(.3,16,7),(-4.6,2,3),chanfro=.02);caixa(cor('porta',(.05,.055,.06),.55,.6),(.1,3.0,3.2),(-4.44,.2,1.5),chanfro=.02);[caixa(cor('friso',(.03,.033,.036),.5,.6),(.03,3.0,.05),(-4.37,.2,.3+i*.32),chanfro=.01) for i in range(9)];caixa(muro,(.36,16,.16),(-4.5,2,3.5),chanfro=.02)
    tinta=cor('tinta',(.42,.05,.02),.9);q=texto(tinta,'A',2.1,(-4.445,3.5,1.9),(math.pi/2,0,math.pi/2),None,.0004)
    caixote(-1.9,4.2,0,1.25,.12);caixote(-1.7,4.3,1.25,.8,.5);caixote(-2.6,-.75,0,1.2,-.2)
    b=Arma('c4');verm=luz('POINT',B+Vector((.05,0,.34)),B,0,(1,.05,.02),.03);led=bolha(cor('led',(1,.04,.02),.4,0,1),.012,B+Vector((.02,0,.115)));lm=no(led.data.materials[0],'BSDF_PRINCIPLED').inputs
    p=Po([cor('po',(1,.75,.45) if atk else (.5,.7,1),.5,0,1.3)],60,(-3,3.2),(-.6,4.4),2.6,L,(.002,.006));cam=camera((4.15,2.75,.72),(1.0,2.08,.80),38);cam.data.dof.use_dof=True;cam.data.dof.focus_distance=2.55;cam.data.dof.aperture_fstop=4
    if atk:
        luz('AREA',(3.4,-2.2,5.2),(1,2,.6),760,(1,.80,.58),1.0);luz('AREA',(4.5,4.8,2.2),(1,2,1),60,(.6,.75,1),2);luz('AREA',(-3,6,4.5),(-1,2,.8),900,(1,.55,.22),1.2);a=Agente('phoenix')
        plantada=world(pose('banner_bomb_plant',2.85))
        def quadro(t):
            T=1.42+t;W=world(pose('banner_bomb_plant',T));a.usa(W);b.segue(W if T<2.85 else plantada);k=0 if T<3.0 else max(0,math.sin(w2*(T-3.0)*1.6))**4;verm.data.energy=14*k;lm['Emission Strength'].default_value=2+90*k;led.hide_render=T<2.8;p.usa(t);escurece(s,t,L)
    else:
        luz('AREA',(3.4,-2.2,5.2),(1,2,.6),210,(.5,.7,1),1.0);luz('AREA',(4.6,4.6,2.6),(1,2,1),120,(.9,.93,1),2);luz('AREA',(-3,6,4.5),(-1,2,.8),1150,(.22,.46,1),1.2);a=Agente('seal');g=Agente('sas');gm=Arma('m4',g.raiz);n='ct_main_menu_rifle_lookat_handrepo_m4'
        g.raiz.location=(-.95,3.05,0);g.raiz.rotation_euler=(0,0,-.12);a.raiz.location=(B.x-.60,B.y-.03,0);b.segue(world(pose('banner_bomb_plant',3.5)));kit=Arma('kit');kit.o.location=B+Vector((.06,.30,.05));kit.o.rotation_euler=(0,0,.6);agachado=girado(centra(world(pose('ct_sel_generic_m4a1',0))),-math.pi/2)
        verde=(.1,.55,1)
        def quadro(t):
            W=agachado.copy();f=1-suave(t,2.7,3.0);roda(W,'spine_0',eixo((0,1,0),.26*f+.06));roda(W,'spine_1',eixo((0,1,0),.06+.14*f+.015*math.sin(4*t)));h=pos(W,'head_0');alvo=np.array([28,0,3 if t<2.8 else 3+40*suave(t,2.85,3.3)]);roda(W,'head_0',giro(np.array([1,0,-.35]),alvo+np.array([0,0,0])-h) if 0 else eixo((0,1,0),.22-.35*suave(t,2.85,3.3)))
            m=np.array([.5*math.sin(9*t)+.3*math.sin(17*t),.6*math.sin(7*t+1),.35*math.sin(13*t)])*f;up=suave(t,2.95,3.35)
            for S,z in(('L',1),('R',-1)):
                q=np.array([22.5,z*4.4,6.2])+m*(1 if z>0 else -1)
                if z<0:q=q*(1-up)+np.array([15,-13,43.])*up
                alcanca(W,'arm_upper_'+S,'arm_lower_'+S,'hand_'+S,q,(-.2,z*.9,-.3))
                if z>0 or up<.4:mao(W,S,(.85,-z*.35,-.5),(0,-z*.35,-1))
                else:mao(W,S,(.05,.1,1),(1,0,0))
                if z<0 and up>.4:
                    for d in('index','middle','ring','pinky'):
                        for j in(0,1,2):roda(W,f'finger_{d}_{j}_R',eixo((0,1,0),1.35*up))
            a.usa(W);V=world(pose(n,.4+t));g.usa(V);gm.segue(V);k=max(0,math.sin(w2*t*2.2))**4*f;c=(1,.05,.02) if t<2.85 else verde;e=k if t<2.85 else suave(t,2.85,3.0);verm.data.color=c;verm.data.energy=(14*k if t<2.85 else 10*e);lm['Emission Color'].default_value=(*c,1);lm['Emission Strength'].default_value=2+90*e;p.usa(t);escurece(s,t,L)
elif CENA=='chegada':
    L=6;s=cena(1200,960,AM,(.005,.006,.010));caixa(rugoso('calcada',(.012,.012,.014),(.04,.04,.045),1.1,(.06,.5),.15),(30,30,.1),(0,0,-.05),chanfro=0);ou,az=ouro(11),azul(5);pr=cor('chapa',(.016,.016,.019),.42);metal=cor('aco',(.32,.33,.35),.3,1);tj=rugoso('parede',(.018,.018,.022),(.032,.032,.038),2.2,(.6,.9),.2)
    # Fachada com porta larga de vidro; lá dentro, computadores ligados.
    for x in(-3.75,3.75):caixa(tj,(3.6,.3,4.4),(x,1.7,2.2),chanfro=.01)
    caixa(tj,(12,.3,2.4),(0,1.7,3.75),chanfro=.01);caixa(pr,(4.3,.34,.86),(0,1.5,3.12),chanfro=.02)
    for z in(2.71,3.53):caixa(ou,(4.2,.02,.018),(0,1.32,z),chanfro=0)
    t3=texto(ou,'GLACON',.98,(0,1.3,3.10),(math.pi/2,0,0),None,.02);t3.data.shear=.18
    for x in(-1.95,-.66,.66,1.95):caixa(metal,(.05,.07,2.62),(x,1.62,1.31))
    caixa(metal,(3.95,.07,.05),(0,1.62,2.6));vid=cor('vidro',(.8,.9,1),.03);v=no(vid,'BSDF_PRINCIPLED').inputs;v['Transmission Weight'].default_value=1;v['IOR'].default_value=1.02
    for x in(-1.3,1.3):placa(vid,1.24,2.55,(x,1.62,1.3))
    caixa(cor('fundo',(.02,.024,.035),.7),(9,.1,4),(0,6.5,2),chanfro=0);telas=[imagem(m,f'{SITE}/maps/{m}.webp',2.4,.3) for m in('mirage','inferno','dust2','nuke','ancient','anubis')]
    for r in range(3):
        y=2.8+r*1.15;caixa(pr,(5,.6,.05),(0,y,.74))
        for i in range(6):x=-2+i*.8;caixa(pr,(.6,.03,.37),(x,y+.02,1.06),chanfro=.008);placa(telas[(i+r*2)%6],.56,.32,(x,y-.0,1.06));caixa(az if (i+r)%2 else ou,(.5,.01,.01),(x,y-.31,.75),chanfro=0)
    for x in(-1.4,0,1.4):caixa(az,(.03,4,.03),(x,4.4,2.7),chanfro=0)
    for x in(-2.22,2.22):caixa(ou,(.035,.03,2.6),(x,1.53,1.3),chanfro=0)
    placa(imagem('logo',f'{SITE}/ebcs-480.webp',1.5),.60,.67,(-2.60,1.53,1.75));placa(imagem('logo2',f'{SITE}/ebcs-480.webp',1.5),.60,.67,(2.60,1.53,1.75))
    luz('AREA',(-2.5,-4,3.6),(0,0,1.1),260,(1,.84,.62),1.6);luz('AREA',(3,-3.6,3),(.6,0,1.1),170,(.7,.82,1),1.6);luz('AREA',(0,1.15,2.65),(0,-.2,.6),210,(1,.62,.2),2.4);luz('AREA',(-2.6,1.2,2.2),(-.6,0,1),130,(1,.6,.2),.8);luz('AREA',(2.6,1.2,2.2),(.8,0,1),130,(1,.6,.2),.8);luz('AREA',(0,3.6,2.6),(0,3.6,.7),420,(.45,.65,1),3);soluz()
    from gestos import *
    class Gente:
        """Agente com lugar e direção no mundo; as contas do corpo ficam no espaço dele."""
        def __init__(s,k,x,y,g,origem=(0,0)):s.a=Agente(k);s.g=math.radians(g);c,q=math.cos(s.g),math.sin(s.g);s.p=np.array([x-(c*origem[0]-q*origem[1])*K,y-(q*origem[0]+c*origem[1])*K]);s.a.raiz.location=(*s.p,0);s.a.raiz.rotation_euler=(0,0,s.g)
        def dentro(s,p):d=np.array(p[:2])-s.p;c,q=math.cos(s.g),math.sin(s.g);return np.array([c*d[0]+q*d[1],-q*d[0]+c*d[1],p[2]])/K
        def fora(s,v):c,q=math.cos(s.g),math.sin(s.g);return np.array([s.p[0]+(c*v[0]-q*v[1])*K,s.p[1]+(q*v[0]+c*v[1])*K,v[2]*K])
        def rumo(s,d):c,q=math.cos(s.g),math.sin(s.g);return np.array([c*d[0]+q*d[1],-q*d[0]+c*d[1],d[2]])
    # As duas caminhadas terminam no lugar marcado, com o pé plantado.
    nox=Gente('fbi',-1.13,-.18,0,(52,13));cfm=Gente('gend',-.24,-.02,180+20);sk=Gente('seal',1.30,-.10,196,(62,-32));ty=Gente('ava',.80,.62,-58)
    TR=desc('spine_0');p=Po([ou],34,(-3,3),(-1,1.2),3,L,(.003,.008));cam=camera((0,-6.6,1.5),(0,0,1.68),44)
    M1=np.array([-.70,-.17,1.16]);M2=np.array([1.00,.18,1.31])
    def aperta(ag,W,g,m,d,punho,S='R'):
        d=np.array([*d,0.])/np.linalg.norm(d);lado=np.array([-d[1],d[0],0]);a=m-d*(.108 if punho else .078)-lado*(0 if punho else .020)
        return leva(W,S,ag.dentro(a),g,ag.rumo(d+np.array([0,0,.10])),ag.rumo(-np.array([0,0,1.])*1+lado*.25 if punho else lado),(-.2,-.5 if S=='R' else .5,-1),1 if punho else .30,.55 if punho else .12)
    D1=np.array([1.,.03]);D2=np.array([-.50,.86])
    def quadro(t):
        g1=suave(t,1.62,2.08)*(1-suave(t,2.95,3.45));sac=.028*math.sin(w2*2.1*(t-2.1))*suave(t,2.05,2.2)*(1-suave(t,2.75,3.0));m1=M1+np.array([0,0,sac])
        toque=suave(t,3.22,3.42);g2=suave(t,2.85,3.36)*(1-suave(t,3.85,4.35));rec=.035*suave(t,3.44,3.56)*(1-suave(t,3.6,3.85))
        # Nox entra andando, para, aperta a mão e olha para onde o CFM aponta.
        c=t+.45;l=pose('ct_intro_v3_deagle',c);W0=world(l);an=1-suave(c,1.75,2.35);base=pose('banner_celebrate03',.4+t*.7);l=cobre(l,base,.6+.4*suave(c,1.75,2.5),TR);W=ergue(anda(l,W0,an),1) if an>0 else ergue(world(l),1)
        if 0<an<1:W=world(mix(world_l(base,local(W)),local(W),an,BRACO['L']+BRACO['R']))
        W=assenta(W,poe(world(base),50,10,-14),c,2.30,'R')
        olha(W,nox.dentro(cfm.fora([0,0,66]) if t<4.25 else (np.array([.1,1.5,1.7]))),.85*(1-.0*t));W=aperta(nox,W,g1,m1,D1,False);nox.a.usa(W)
        # CFM abre os braços, cumprimenta e aponta para a porta.
        f=suave(t,3.45,3.95);A=pose('banner_celebrate03',5.05+1.55*min(t,3.2)+max(0,t-3.2)*.5);Bq=pose('banner_celebrate01',3.35+(t-3.6)*.85 if t>3.6 else 3.35);W=world(mix(A,Bq,f));gp=volta_e_vai(t,4.05,5.35,.4,.5)
        W=aperta(cfm,W,g1,m1,-D1,False)
        if gp>0:W=leva(W,'R',cfm.dentro([-.66,.46,1.50]),gp,cfm.rumo([-.35,1,.12]),cfm.rumo([-1,-.3,-.5]),(-.3,-.6,-1),.9);curva(W,'R',-.9*gp,('index',))
        alvo=nox.fora(pos(W0,'pelvis')+[0,0,25]);olha(W,cfm.dentro(alvo),.85);cfm.a.usa(W)
        # Skull vem do outro lado e bate o punho com a Tyty, que já acenava.
        c=max(0,t-.30);l=pose('ct_intro_v3_p90',c);W0s=world(l);an=1-suave(c,2.0,2.65);base=pose('ct_main_menu_elite_idle',2+t);l=cobre(l,base,.6+.4*suave(c,2.1,2.9),TR);W=ergue(anda(l,W0s,an),1) if an>0 else ergue(world(l),1)
        if 0<an<1:W=world(mix(world_l(base,local(W)),local(W),an,BRACO['L']+BRACO['R']))
        W=assenta(W,poe(world(base),61,-32,-70),c,2.72,'R')
        olha(W,sk.dentro(ty.fora([0,0,66])),.8);m2=M2.copy();e2=np.array([*D2,0])*rec;W=aperta(sk,W,g2,m2-e2,D2,True,'L');sk.a.usa(W)
        W=world(pose('banner_celebrate01',.95+t*.92 if t<3.0 else 3.71+(t-3.0)*.16));W=aperta(ty,W,g2,m2+e2,-D2,True);olha(W,ty.dentro(sk.fora(pos(W0s,'pelvis')+[0,0,25])),.8);ty.a.usa(W)
        p.usa(t);mira(cam,(-.14+.28*suave(t,0,6),-5.75+.40*suave(t,.3,6),1.42),(0,0,1.50-.03*suave(t,.3,6)))
elif CENA=='premio':
    L=6;s=cena(1200,960,AM,(.006,.006,.008));elenco=[('seal','crasswater_idle04',0,.10,2.7),('gend','rouchard_idle03',0,.06,0),('fbi',None,0,0,0),('diver','goggles_idle04',.5,-.06,3.1),('ava','muhlik_idle01',.5,-.12,4.3)];G=[]
    for i,(k,c,t0,r,f) in enumerate(elenco):a=Agente(k);a.raiz.location=((i-2)*.87,0 if i==2 else .22 if i in(1,3) else .1,0);a.raiz.rotation_euler=(0,0,-math.pi/2+r);G.append((a,c,t0,f))
    T=taca();T.scale=(1.2,)*3
    ou,fr=ouro(8),cor('fria',(.42,.62,1),.4,0,2.4);caixa(cor('piso',(.012,.012,.014),.16,0,0,.6),(30,30,.1),(0,0,-.05),chanfro=0);caixa(cor('parede',(.011,.011,.013),.55),(16,.2,10),(0,4.2,3),chanfro=0);triangulo(ou,fr,1.75,4.2,3.9)
    for i in range(50):
        x=random.uniform(-4.4,4.4);z=random.uniform(.2,5)
        if abs(x)>1.4 or z>4:bolha(random.choice((ou,ou,fr)),random.uniform(.015,.05),(x,random.uniform(3.2,4),z))
    H=4;mc=[cor('c%d'%i,c,.3,m) for i,(c,m) in enumerate((((1,.6,.14),1),((1,.78,.32),1),((.85,.86,.9),1),((.12,.3,.75),0)))];nota=imagem('nota',D+'/tex/nota.png');conf=[]
    for i in range(300):
        n=i%7==0;o=placa(nota,.15,.066,(0,0,0)) if n else caixa(random.choice(mc),(random.uniform(.018,.034),random.uniform(.03,.055),.0012),(0,0,0),chanfro=0);conf.append((o,random.uniform(-2.5,2.5),random.uniform(-1.2,2.6),random.uniform(0,H),1 if n else random.choice((1,1,2)),[random.choice((-2,-1,1,2)) for _ in'xyz'],random.uniform(0,6.28),random.uniform(.03,.12)))
    luz('AREA',(2.6,-4.6,3.6),(0,0,1.5),330,(1,.9,.78),1.8);luz('AREA',(-3.6,-3.6,2.6),(0,0,1.4),170,(.6,.76,1),1.6);luz('AREA',(-2.8,2.6,3.6),(0,0,1.5),420,(1,.68,.3),1);luz('AREA',(2.8,2.6,3.6),(0,0,1.5),420,(1,.68,.3),1);luz('AREA',(0,-2.4,4.8),(0,0,2.2),190,(1,.93,.82),.8)
    base=pose('celebrate_ricksaw_idle04',1.2);cam=camera((0,-9,1.55),(0,0,1.52),76);cam.data.dof.use_dof=True;cam.data.dof.focus_distance=8.95;cam.data.dof.aperture_fstop=1.4
    def ergue(t):
        w=w2/L;b=.5+.5*math.sin(3*w*t-1.2);W=world(base);q=pos(W,'pelvis');P0={S:pos(W,'ankle_'+S)-[*q[:2],0] for S in'LR'};W[:,:2,3]-=q[:2];W[:,2,3]-=1.6*(1-b);roda(W,'spine_1',eixo((0,1,0),-.09-.04*b));roda(W,'spine_0',eixo((1,0,0),.05*math.sin(w*t)));roda(W,'neck_0',eixo((0,1,0),-.16-.06*b));roda(W,'head_0',eixo((0,0,1),.22*math.sin(w*t+.6)))
        for S in'LR':alcanca(W,'leg_upper_'+S,'leg_lower_'+S,'ankle_'+S,P0[S],(1,0,0))
        c=np.array([6.6,2.2*math.sin(w*t),74.6+3.4*b])
        for S,z in(('L',1),('R',-1)):
            roda(W,'clavicle_'+S,eixo((1,0,0),z*.38));alcanca(W,'arm_upper_'+S,'arm_lower_'+S,'hand_'+S,c+np.array([-1.2,z*5.9,-2.4]),(.15,z*1,-.25));mao(W,S,(.35,z*-.12,1),(.15,-z,.05))
            for f in('index','middle','ring','pinky'):
                for j in(0,1,2):roda(W,f'finger_{f}_{j}_{S}',eixo((1,0,0),z*.17))
        return W,c,.05*math.sin(w*t)
    def quadro(t):
        w=w2/L
        for a,c,t0,f in G:
            if c:a.usa(fixa(ciclo(c,t0,(t+f)%L,L)))
            else:W,q,tz=ergue(t);a.usa(W);T.location=a.raiz.location+Vector((q[1]*K,-q[0]*K,q[2]*K-.045));T.rotation_euler=(0,tz,.18*math.sin(w*t))
        for o,x,y,z,v,r,f,b in conf:o.location=(x+b*math.sin(2*w*t+f),y,(z-v*H*t/L)%H);o.rotation_euler=[r[j]*w*t+f*(j+1) for j in range(3)]
        mira(cam,(.16*math.sin(w*t),-9,1.55),(0,0,1.52))
saida(s,quadro,L,FPS,CENA)
