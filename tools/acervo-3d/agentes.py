"""Agentes do CS2 no Blender: malha, material, pose e comemorações."""
import bpy,json,os,math
import numpy as np
D=os.environ.get('DADOS') or os.path.join(os.path.dirname(os.path.abspath(__file__)),'dados');J=json.load(open(D+'/a.json'));B=open(D+'/a.bin','rb').read();N=J['ossos'];P=J['pais'];K=.0254
T={'Float32Array':np.float32,'Uint32Array':np.uint32,'Uint16Array':np.uint16,'Uint8Array':np.uint8,'Uint8ClampedArray':np.uint8,'Int16Array':np.int16}
def arr(r):return np.frombuffer(B,T[r[2]],r[1],r[0])
def mat(p,q):
    x,y,z,w=np.moveaxis(q/np.linalg.norm(q,axis=-1,keepdims=True),-1,0);m=np.zeros(q.shape[:-1]+(4,4))
    m[...,0,0]=1-2*(y*y+z*z);m[...,0,1]=2*(x*y-z*w);m[...,0,2]=2*(x*z+y*w);m[...,1,0]=2*(x*y+z*w);m[...,1,1]=1-2*(x*x+z*z);m[...,1,2]=2*(y*z-x*w);m[...,2,0]=2*(x*z-y*w);m[...,2,1]=2*(y*z+x*w);m[...,2,2]=1-2*(x*x+y*y);m[...,:3,3]=p;m[...,3,3]=1;return m
def slerp(a,b,t):
    d=(a*b).sum(-1,keepdims=True);b=np.where(d<0,-b,b);q=a*(1-t)+b*t;return q/np.linalg.norm(q,axis=-1,keepdims=True)
_c={}
def clip(n):
    if n not in _c:
        c=J['clips'][n];_c[n]=(arr(c['dados']).reshape(c['n'],len(N),7).astype(float),c['dur'])
    return _c[n]
def pose(n,t,loop=False):
    """Pose local (osso, 7) no segundo t."""
    a,d=clip(n);k=max(0,t)/d*(len(a)-1)
    k=k%(len(a)-1) if loop else min(k,len(a)-1);i=int(k);j=min(i+1,len(a)-1);f=k-i;o=a[i].copy();o[:,:3]=a[i,:,:3]*(1-f)+a[j,:,:3]*f;o[:,3:]=slerp(a[i,:,3:],a[j,:,3:],f);return o
def mix(a,b,t,ossos=None):
    o=a.copy();ix=slice(None) if ossos is None else ossos;o[ix,:3]=a[ix,:3]*(1-t)+b[ix,:3]*t;o[ix,3:]=slerp(a[ix,3:],b[ix,3:],t);return o
def world(l,pais=P):
    m=mat(l[:,:3],l[:,3:]);w=np.empty_like(m)
    for i,p in enumerate(pais):w[i]=m[i] if p<0 or p==i else w[p]@m[i]
    return w
def desc(*nomes):
    s={N.index(n) for n in nomes}
    for i,p in enumerate(P):
        if p in s:s.add(i)
    return sorted(s)
_img={}
def img(id,data=True,suf=''):
    k=id+suf
    if k not in _img:
        i=bpy.data.images.load(f'{D}/tex/{k}.png');i.colorspace_settings.name='Non-Color' if data else 'sRGB';i.alpha_mode='NONE';_img[k]=i
    return _img[k]
_m={}
def material(p):
    if p['mat'] in _m:return _m[p['mat']]
    m=bpy.data.materials.new(p['mat']);m.use_nodes=True;t=m.node_tree;L=t.links.new;b=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
    def I(id,data=True,suf=''):
        n=t.nodes.new('ShaderNodeTexImage');n.image=img(id,data,suf);return n
    c=I(p['cor'],False);src=c.outputs[0]
    if p['ao']:
        a=I(p['ao']);s=t.nodes.new('ShaderNodeSeparateColor');L(a.outputs[0],s.inputs[0]);x=t.nodes.new('ShaderNodeMix');x.data_type='RGBA';x.blend_type='MULTIPLY';x.inputs[0].default_value=.6;L(src,x.inputs[6]);L(s.outputs[0],x.inputs[7]);src=x.outputs[2]
    ruga=None
    if p.get('olho'):
        o=p['olho'];U=t.nodes.new('ShaderNodeUVMap');U.uv_map='olho';e=I(o['cor'],False);e.extension='EXTEND';L(U.outputs[0],e.inputs[0]);H=t.nodes.new('ShaderNodeHueSaturation');H.inputs['Hue'].default_value=(.5+o['matiz']/(2*math.pi))%1;H.inputs['Saturation'].default_value=o['sat'];H.inputs['Value'].default_value=1.5;L(e.outputs[0],H.inputs['Color'])
        V=t.nodes.new('ShaderNodeVectorMath');V.operation='DISTANCE';V.inputs[1].default_value=(.5,.5,0);L(U.outputs[0],V.inputs[0]);R=t.nodes.new('ShaderNodeMapRange');R.inputs[1].default_value=o['pupila']/2;R.inputs[2].default_value=o['pupila']/2+.02;L(V.outputs['Value'],R.inputs[0]);k=t.nodes.new('ShaderNodeMix');k.data_type='RGBA';k.inputs[6].default_value=(.002,.002,.002,1);L(R.outputs[0],k.inputs[0]);L(H.outputs[0],k.inputs[7])
        q=I(o['mask']);z=t.nodes.new('ShaderNodeSeparateColor');L(q.outputs[0],z.inputs[0]);ruga=z.outputs[0];x=t.nodes.new('ShaderNodeMix');x.data_type='RGBA';L(ruga,x.inputs[0]);L(src,x.inputs[6]);L(k.outputs[2],x.inputs[7]);src=x.outputs[2]
    L(src,b.inputs['Base Color'])
    if p['norm']:
        n=I(p['norm']);nm=t.nodes.new('ShaderNodeNormalMap');nm.inputs[0].default_value=1;L(n.outputs[0],nm.inputs[1]);L(nm.outputs[0],b.inputs['Normal']);r=I(p['gloss']) if p.get('gloss') and J['tex'][p['norm']][0]=='bc5' else I(p['norm'],True,'_r');
        if ruga:x=t.nodes.new('ShaderNodeMix');L(ruga,x.inputs[0]);L(r.outputs[0],x.inputs[2]);x.inputs[3].default_value=.12;L(x.outputs[0],b.inputs['Roughness'])
        else:L(r.outputs[0],b.inputs['Roughness'])
    if p['metal']:
        q=I(p['metal']);s=t.nodes.new('ShaderNodeSeparateColor');L(q.outputs[0],s.inputs[0]);L(s.outputs[1],b.inputs['Metallic'])
    if 'F_SUBSURFACE_SCATTERING' in p['flags']:
        b.inputs['Subsurface Weight'].default_value=.12;b.inputs['Subsurface Radius'].default_value=(.01,.004,.002);b.inputs['Subsurface Scale'].default_value=1
    _m[p['mat']]=m;return m
def olhos(p,v,uv,ix):
    """Coordenada da íris: projeção de frente, centrada em cada olho."""
    o=p['olho'];i=img(o['mask']);w,h=i.size;m=np.empty(w*h*4,np.float32);i.pixels.foreach_get(m);m=m.reshape(h,w,4)[::-1,:,0];rng=np.random.default_rng(1);b=rng.dirichlet((1,1,1),60);T=uv[ix];X=np.einsum('sk,fkc->fsc',b,T)%1;q=m[(X[...,1]*(h-1)).astype(int),(X[...,0]*(w-1)).astype(int)];Q=np.einsum('sk,fkc->fsc',b,v[ix]);A=np.linalg.norm(np.cross(v[ix[:,1]]-v[ix[:,0]],v[ix[:,2]]-v[ix[:,0]]),axis=1)[:,None]*(q>.5)
    r=np.full((len(v),2),9.);k=1/(2*o['raio']*o['iris'])
    for s in(-1,1):
        a=A*(Q[...,1]*s>0)
        if a.sum()<=0:continue
        c=(Q*a[...,None]).sum((0,1))/a.sum();e=v[:,1]*s>0;r[e]=np.stack([(v[e,1]-c[1])*k+.5,(v[e,2]-c[2])*k+.5],1)
    return r
class Agente:
    def __init__(s,k,nome=None):
        a=J['agentes'][k];s.k=k;s.a=a;s.raiz=bpy.data.objects.new(nome or k,None);bpy.context.collection.objects.link(s.raiz);s.partes=[]
        nb=len(a['ossos']);b=arr(a['bind']).reshape(nb,7).astype(float);s.inv=np.linalg.inv(mat(b[:,:3],b[:,3:]));l=arr(a['local']).reshape(nb,7).astype(float);s.local=mat(l[:,:3],l[:,3:])
        for p in a['partes']:
            v=arr(p['pos']).reshape(-1,3).astype(float);n=arr(p['normal']).reshape(-1,3).astype(float);uv=arr(p['uv']).reshape(-1,2);ix=arr(p['indice']).reshape(-1,3);w=arr(p['pesos']).reshape(len(v),-1);w=w/w.sum(1,keepdims=True);j=arr(p['juntas']).reshape(len(v),-1)
            me=bpy.data.meshes.new(p['mat']);me.from_pydata((v*K).tolist(),[],ix.tolist());u=me.uv_layers.new();q=uv[ix.reshape(-1)].copy();q[:,1]=1-q[:,1];u.data.foreach_set('uv',q.astype(np.float32).reshape(-1));
            if p.get('olho'):me.uv_layers.new(name='olho').data.foreach_set('uv',olhos(p,v,uv,ix)[ix.reshape(-1)].astype(np.float32).reshape(-1))
            me.uv_layers.active_index=0;me.shade_smooth();me.materials.append(material(p));o=bpy.data.objects.new(p['mat'],me);bpy.context.collection.objects.link(o);o.parent=s.raiz
            s.partes.append((me,np.c_[v,np.ones(len(v))],n,j,w,ix))
    def ossos(s,l):
        """Ossos do modelo no espaço dele, em metros."""
        W=world(l);o=np.empty((len(s.a['ossos']),4,4))
        for i,(p,m) in enumerate(zip(s.a['pais'],s.a['mapa'])):o[i]=W[m] if m>=0 else s.local[i] if p<0 else o[p]@s.local[i]
        return o
    def usa(s,l):
        M=s.ossos(l)@s.inv
        for me,v,n,j,w,ix in s.partes:
            X=np.einsum('vk,vkab->vab',w,M[j]);p=np.einsum('vab,vb->va',X,v)[:,:3]*K;q=np.einsum('vab,vb->va',X[:,:3,:3],n);q/=np.linalg.norm(q,axis=1,keepdims=True)+1e-9
            me.vertices.foreach_set('co',p.astype(np.float32).reshape(-1));me.normals_split_custom_set_from_vertices(q.tolist());me.update()
def cena(w,h,amostras=48,fundo=(.012,.013,.016)):
    bpy.ops.wm.read_factory_settings(use_empty=True);_img.clear();_m.clear();s=bpy.context.scene;s.render.engine='CYCLES';c=s.cycles;c.samples=amostras;c.use_denoising=True;c.use_adaptive_sampling=True;c.adaptive_threshold=.03;c.max_bounces=5
    pr=bpy.context.preferences.addons['cycles'].preferences;pr.compute_device_type='OPTIX';pr.get_devices()
    for d in pr.devices:d.use=d.type=='OPTIX'
    c.device='GPU';c.denoiser='OPTIX';s.render.use_persistent_data=True;s.render.resolution_x=w;s.render.resolution_y=h;s.render.resolution_percentage=int(os.environ.get("RES","100"));s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast'
    W=bpy.data.worlds.new('m');s.world=W;W.use_nodes=True;W.node_tree.nodes['Background'].inputs[0].default_value=(*fundo,1);return s
def luz(tipo,pos,alvo,energia,cor=(1,1,1),tam=1):
    from mathutils import Vector
    l=bpy.data.lights.new('luz',tipo);l.energy=energia;l.color=cor
    if tipo=='AREA':l.size=tam
    if tipo=='SPOT':l.spot_size=tam;l.spot_blend=.6;l.shadow_soft_size=.15
    o=bpy.data.objects.new('luz',l);bpy.context.collection.objects.link(o);o.location=pos;o.rotation_euler=(Vector(alvo)-Vector(pos)).to_track_quat('-Z','Y').to_euler();return o
def camera(pos,alvo,lente=50):
    from mathutils import Vector
    c=bpy.data.cameras.new('c');c.lens=lente;o=bpy.data.objects.new('c',c);bpy.context.collection.objects.link(o);bpy.context.scene.camera=o;mira(o,pos,alvo);return o
def mira(o,pos,alvo):
    from mathutils import Vector
    o.location=pos;o.rotation_euler=(Vector(alvo)-Vector(pos)).to_track_quat('-Z','Y').to_euler()

# ---- pose por cima da animação ----
def giro(a,b):
    """Rotação que leva o vetor a ao vetor b."""
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b
    if c<-.9999:
        e=np.cross(a,[1,0,0]);e=e if np.linalg.norm(e)>.1 else np.cross(a,[0,1,0]);e/=np.linalg.norm(e);return 2*np.outer(e,e)-np.eye(3)
    k=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+k+k@k/(1+c)
def eixo(e,g):
    e=np.array(e,float);e/=np.linalg.norm(e);k=np.array([[0,-e[2],e[1]],[e[2],0,-e[0]],[-e[1],e[0],0]]);return np.eye(3)+math.sin(g)*k+(1-math.cos(g))*k@k
_d={}
def filhos(i):
    if i not in _d:_d[i]=desc(N[i])
    return _d[i]
def roda(W,nome,R):
    i=N.index(nome);p=W[i,:3,3].copy();f=filhos(i);W[f,:3,3]=(W[f,:3,3]-p)@R.T+p;W[f,:3,:3]=R@W[f,:3,:3]
def pos(W,n):return W[N.index(n),:3,3].copy()
def alcanca(W,a,b,c,alvo,polo):
    """Leva o osso c ao alvo dobrando em b. Unidades do jogo."""
    A,Bq,C=pos(W,a),pos(W,b),pos(W,c);l1=np.linalg.norm(Bq-A);l2=np.linalg.norm(C-Bq);d=np.array(alvo,float)-A;D=np.linalg.norm(d);D2=min(D,(l1+l2)*.995);u=d/D;x=(l1*l1-l2*l2+D2*D2)/(2*D2);h=math.sqrt(max(0,l1*l1-x*x))
    q=np.array(polo,float);q=q-u*(q@u);q/=np.linalg.norm(q);J1=A+u*x+q*h;roda(W,a,giro(Bq-A,J1-A));roda(W,b,giro(pos(W,c)-pos(W,b),A+u*D2-pos(W,b)))
def mao(W,s,dedos,palma):
    """Orienta a mão: para onde vão os dedos e para onde olha a palma."""
    h=pos(W,'hand_'+s);f=pos(W,'finger_middle_0_'+s)-h;f/=np.linalg.norm(f);l=pos(W,'finger_index_0_'+s)-pos(W,'finger_pinky_0_'+s);n=np.cross(l,f) if s=='R' else np.cross(f,l)
    n/=np.linalg.norm(n);a=np.stack([f,n,np.cross(f,n)],1);F=np.array(dedos,float);F/=np.linalg.norm(F);M=np.array(palma,float);M-=F*(M@F);M/=np.linalg.norm(M);b=np.stack([F,M,np.cross(F,M)],1);roda(W,'hand_'+s,b@a.T)
def quat(m):
    m=m[...,:3,:3];t=np.stack([1+m[...,0,0]-m[...,1,1]-m[...,2,2],1-m[...,0,0]+m[...,1,1]-m[...,2,2],1-m[...,0,0]-m[...,1,1]+m[...,2,2],1+m[...,0,0]+m[...,1,1]+m[...,2,2]],-1);i=t.argmax(-1);q=np.empty(m.shape[:-2]+(4,))
    for k in np.ndindex(i.shape):
        M=m[k];g=2*math.sqrt(max(1e-12,t[k][i[k]]));a=[M[2,1]-M[1,2],M[0,2]-M[2,0],M[1,0]-M[0,1]];xy,xz,yz=M[0,1]+M[1,0],M[0,2]+M[2,0],M[1,2]+M[2,1]
        q[k]=[[g*g/4,xy,xz,a[0]],[xy,g*g/4,yz,a[1]],[xz,yz,g*g/4,a[2]],[a[0],a[1],a[2],g*g/4]][i[k]];q[k]/=np.linalg.norm(q[k])
    return q
def local(W):
    o=np.empty((len(N),7));L=np.array([W[i] if p<0 or p==i else np.linalg.inv(W[p])@W[i] for i,p in enumerate(P)]);o[:,:3]=L[:,:3,3];o[:,3:]=quat(L);return o
def suave(t,a,b):x=min(1,max(0,(t-a)/(b-a)));return x*x*(3-2*x)
def ciclo(n,t0,t,L,b=.7):
    """Trecho de comemoração de duração L que emenda no começo."""
    n=n if n in J['clips'] else 'celebrate_'+n;p=pose(n,t0+t);f=suave(t,L-b,L);return mix(p,pose(n,t0+t-L),f) if f>0 else p
def fixa(l,quanto=.85):
    """Segura o passeio do quadril para o agente não sair do lugar."""
    W=world(l);x=W[N.index('pelvis'),:3,3];W[:,:2,3]-=x[:2]*quanto;return W
def _ossosW(s,W):
    o=np.empty((len(s.a['ossos']),4,4))
    for i,(p,m) in enumerate(zip(s.a['pais'],s.a['mapa'])):o[i]=W[m] if m>=0 else s.local[i] if p<0 else o[p]@s.local[i]
    return o
Agente.ossos=lambda s,l:_ossosW(s,l if l.ndim==3 else world(l))

# ---- objetos de cena ----
def cor(nome,c,rug=.5,metal=0,emite=0,verniz=0):
    m=bpy.data.materials.new(nome);m.use_nodes=True;b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=rug;b.inputs['Metallic'].default_value=metal;b.inputs['Coat Weight'].default_value=verniz
    if emite:b.inputs['Emission Color'].default_value=(*c,1);b.inputs['Emission Strength'].default_value=emite
    return m
def obj(me,m,pai=None,loc=(0,0,0),rot=(0,0,0),chanfro=0):
    o=bpy.data.objects.new(me.name,me);bpy.context.collection.objects.link(o);o.data.materials.clear();o.data.materials.append(m);o.parent=pai;o.location=loc;o.rotation_euler=rot
    if chanfro:q=o.modifiers.new('b','BEVEL');q.width=chanfro;q.segments=3;q.limit_method='ANGLE';me.shade_smooth();o.modifiers.new('n','WEIGHTED_NORMAL')
    return o
def caixa(m,tam,loc,pai=None,rot=(0,0,0),chanfro=.006):
    x,y,z=[v/2 for v in tam];me=bpy.data.meshes.new('caixa');me.from_pydata([(a*x,b*y,c*z) for a in(-1,1) for b in(-1,1) for c in(-1,1)],[],[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]);return obj(me,m,pai,loc,rot,min(chanfro,min(x,y,z)*.9))
def torno(m,perfil,pai=None,loc=(0,0,0),lados=96,gomos=0,fundo=0):
    v=[];f=[]
    for r,z,*g in perfil:
        for i in range(lados):
            a=2*math.pi*i/lados;k=1+(g[0]*abs(math.cos(gomos*a/2)) if g and gomos else 0);v.append((r*k*math.cos(a),r*k*math.sin(a),z))
    for j in range(len(perfil)-1):
        for i in range(lados):n=(i+1)%lados;f.append((j*lados+i,j*lados+n,(j+1)*lados+n,(j+1)*lados+i))
    me=bpy.data.meshes.new('torno');me.from_pydata(v,[],f);me.shade_smooth();return obj(me,m,pai,loc)
def tubo(m,pontos,raio,pai=None,raios=None):
    c=bpy.data.curves.new('tubo','CURVE');c.dimensions='3D';c.bevel_depth=raio;c.bevel_resolution=8;c.resolution_u=24;s=c.splines.new('BEZIER');s.bezier_points.add(len(pontos)-1)
    for i,(b,p) in enumerate(zip(s.bezier_points,pontos)):b.co=p;b.handle_left_type=b.handle_right_type='AUTO';b.radius=raios[i] if raios else 1
    o=bpy.data.objects.new('tubo',c);bpy.context.collection.objects.link(o);c.materials.append(m);o.parent=pai;return o
def texto(m,t,tam,loc,rot,pai=None,prof=.004):
    c=bpy.data.curves.new('texto','FONT');c.body=t;c.size=tam;c.extrude=prof;c.bevel_depth=prof*.25;c.align_x='CENTER';c.align_y='CENTER';c.font=bpy.data.fonts.load('C:/Windows/Fonts/impact.ttf',check_existing=True);o=bpy.data.objects.new('texto',c);bpy.context.collection.objects.link(o);c.materials.append(m);o.parent=pai;o.location=loc;o.rotation_euler=rot;return o
def estrela(m,r,prof,pai,loc,rot=(0,0,0)):
    v=[];n=10
    for z in(-prof,prof):
        for i in range(n):a=math.pi*i/5+math.pi/2;q=r if i%2==0 else r*.42;v.append((q*math.cos(a),q*math.sin(a),z*.35))
    v+=[(0,0,-prof),(0,0,prof)];f=[]
    for i in range(n):j=(i+1)%n;f+=[(i,j,n+j,n+i),(2*n,j,i),(2*n+1,n+i,n+j)]
    me=bpy.data.meshes.new('estrela');me.from_pydata(v,[],f);return obj(me,m,pai,loc,rot)
def volta(m,t,tam,raio,z,pai,prof=.002,lado=0):
    """Texto em relevo que acompanha a curva; raio é função da altura."""
    o=texto(m,t,tam,(0,0,0),(0,0,0),None,prof);bpy.context.view_layer.update();me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()));bpy.data.objects.remove(o);import bmesh;b=bmesh.new();b.from_mesh(me);bmesh.ops.triangulate(b,faces=b.faces,ngon_method='EAR_CLIP')
    for _ in range(4):
        e=[e for e in b.edges if e.calc_length()>.008]
        if e:bmesh.ops.subdivide_edges(b,edges=e,cuts=1);bmesh.ops.triangulate(b,faces=[f for f in b.faces if len(f.verts)>3])
    for v in b.verts:
        x,y,p=v.co;h=z+y;r=raio(h)+p;a=x/raio(h)-math.pi/2+lado;v.co=(r*math.cos(a),r*math.sin(a),h)
    b.to_mesh(me);return obj(me,m,pai)
def taca(pai=None):
    """Taça da EBCS. A origem fica na base; as mãos seguram o pé."""
    t=bpy.data.objects.new('taca',None);bpy.context.collection.objects.link(t);t.parent=pai
    ouro=cor('ouro',(1,.62,.16),.16,1);escovado=cor('ouro fosco',(.95,.5,.12),.36,1);preto=cor('laca',(.008,.008,.01),.18,0,0,1);luzm=cor('aceso',(1,.72,.25),.3,0,3)
    torno(preto,[(0,0),(.098,0),(.103,.006),(.103,.02),(.092,.028),(.086,.092),(.09,.098),(.09,.106),(0,.106)],t)
    torno(ouro,[(.1035,.004),(.1055,.008),(.1055,.017),(.1035,.021)],t);torno(ouro,[(.0885,.094),(.0935,.098),(.0935,.107),(.082,.114),(.05,.121),(.034,.136),(.026,.158),(.0235,.176)],t)
    torno(ouro,[(.0235,.17),(.04,.18),(.046,.193),(.04,.206),(.0235,.216)],t,gomos=0);torno(escovado,[(.022,.21),(.021,.236),(.03,.252),(.036,.258)],t)
    # Copo: gomos embaixo, faixa lisa e borda dobrada.
    torno(ouro,[(.03,.252),(.058,.258,.10),(.088,.276,.12),(.112,.304,.12),(.125,.336,.09),(.13,.362,.03),(.131,.372)],t,lados=192,gomos=24)
    torno(escovado,[(.131,.37),(.1325,.4),(.136,.44),(.142,.478)],t);torno(ouro,[(.131,.366),(.137,.369),(.137,.377),(.131,.38)],t)
    torno(ouro,[(.142,.476),(.15,.488),(.158,.496),(.16,.502),(.155,.506),(.147,.5),(.139,.486),(.128,.42),(.11,.34),(.06,.29),(0,.28)],t)
    for s in(-1,1):
        tubo(ouro,[(s*.138,0,.462),(s*.19,0,.492),(s*.232,0,.452),(s*.222,0,.392),(s*.172,0,.342),(s*.116,0,.318)],.0125,t,[.75,1,1.25,1.1,.95,.7]);tubo(ouro,[(s*.222,0,.392),(s*.238,0,.364),(s*.224,0,.344),(s*.206,0,.356)],.007,t,[1.1,1,.9,.8])
        torno(ouro,[(0,0),(.012,.003),(.016,.012),(.012,.021),(0,.024)],t,(s*.232,0,.465),32)
    copo=lambda h:.131+(h-.37)*.1 if h<.44 else .138+(h-.44)*.16
    esmalte=cor('esmalte',(.004,.004,.005),1);next(n for n in esmalte.node_tree.nodes if n.type=='BSDF_PRINCIPLED').inputs['Specular IOR Level'].default_value=0
    for g in(0,math.pi):volta(esmalte,'EBCS',.1,copo,.4235,t,.002,g)
    for lado in(-1,1):estrela(ouro,.03,.009,t,(0,lado*.09,.06),(math.pi/2,0,0 if lado<0 else math.pi))
    # Estrela de cristal aceso que sai do copo.
    estrela(luzm,.062,.016,t,(0,0,.585),(math.pi/2,0,0));torno(ouro,[(.012,.45),(.009,.5),(.007,.545)],t,lados=24);torno(ouro,[(.0,.53),(.014,.534),(.018,.541),(.0,.548)],t,lados=24);return t
def saida(s,quadro,L,fps,nome):
    """TEMPOS=1.2,3 renderiza fotos; PARTE=i/n renderiza os quadros da parte."""
    import time;A=os.path.dirname(os.path.abspath(__file__));t0=time.time()
    if os.environ.get('TEMPOS'):lista=[(float(x),f'{A}/{nome}-{x}.png') for x in os.environ['TEMPOS'].split(',')]
    else:
        i,n=map(int,os.environ.get('PARTE','0/1').split('/'));os.makedirs(f'{A}/{nome}',exist_ok=True);lista=[(q/fps,f'{A}/{nome}/{q:04d}.png') for q in range(round(L*fps)) if q%n==i]
    for t,f in lista:
        if os.path.exists(f) and not os.environ.get('TEMPOS'):continue
        quadro(t);s.render.filepath=f;bpy.ops.render.render(write_still=True)
    print('TEMPO',round(time.time()-t0,1),len(lista))
