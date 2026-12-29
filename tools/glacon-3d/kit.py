"""Peças básicas da modelagem da Glacon e exportação para o visualizador do site.
Cada malha pertence a um nó (peça que se move ou recebe clique) e a um material que o JavaScript define."""
import bpy,bmesh,math,json,gzip,os,numpy as np
from mathutils import Vector,Matrix,Euler
pi=math.pi
# Versões para celular, com menos segmentos em tudo que é curvo: LEVE=1 faz as peças vistas de perto e LEVE=2 a arena.
DET=dict(leve=int(os.environ.get('LEVE','0')))
def sg(s,m=12,f=.5):
    if not DET['leve']:return s
    if DET['leve']==2:m=max(1,round(m*.6));f*=.6
    return max(min(s,m),round(s*f))
bpy.ops.wm.read_factory_settings(use_empty=True)
NOS={};MATS={}
def no(nome,pai=None,loc=(0,0,0),**extra):
    e=bpy.data.objects.new(nome,None);bpy.context.scene.collection.objects.link(e);e.location=loc
    if pai:e.parent=NOS[pai]['e']
    NOS[nome]=dict(e=e,pai=pai,loc=loc,extra=extra);return nome
def mat(n):
    if n not in MATS:MATS[n]=bpy.data.materials.new(n)
    return MATS[n]
def poe(bm,n,m,loc=(0,0,0),rot=(0,0,0),esc=None,uv=None):
    M=Matrix.Translation(loc)@Euler(rot).to_matrix().to_4x4()
    if esc:M=M@Matrix.Diagonal((*esc,1))
    bm.transform(M)
    if M.determinant()<0:bmesh.ops.reverse_faces(bm,faces=bm.faces)
    me=bpy.data.meshes.new(n+':'+m);bm.to_mesh(me);bm.free();o=bpy.data.objects.new(n+':'+m,me);bpy.context.scene.collection.objects.link(o);o.parent=NOS[n]['e'];me.materials.append(mat(m));return o
def cx(n,m,s,loc=(0,0,0),r=.002,seg=2,rot=(0,0,0),so=None):
    """Caixa com quinas arredondadas. so='z' arredonda só as arestas verticais."""
    if DET['leve']:seg=1;r=r if r>=(.0014 if DET['leve']==1 else .02) else 0
    b=bmesh.new();bmesh.ops.create_cube(b,size=1);b.transform(Matrix.Diagonal((*s,1)))
    if r:
        ed=b.edges[:]
        if so:
            k='xyz'.index(so);ed=[e for e in ed if abs((e.verts[0].co-e.verts[1].co)[k])>1e-6]
        bmesh.ops.bevel(b,geom=ed,offset=min(r,min(s)*.49),segments=seg,profile=.5,affect='EDGES',clamp_overlap=True)
    return poe(b,n,m,loc,rot)
def cil(n,m,r,h,loc=(0,0,0),rot=(0,0,0),seg=32,r2=None,ch=0):
    r2=r if r2 is None else r2
    p=[(0,-h/2),(r-ch,-h/2)]+([(r,-h/2+ch),(r2,h/2-ch)] if ch else [(r2,h/2)] if r==r2 else [(r2,h/2)])
    if ch:p.append((r2-ch,h/2))
    p.append((0,h/2));return torno(n,m,p,loc,rot,seg)
def torno(n,m,p,loc=(0,0,0),rot=(0,0,0),seg=32,arco=2*pi,ini=0):
    """Gira o perfil (raio, altura) em torno de z."""
    seg=sg(seg)
    b=bmesh.new();cheio=arco>2*pi-1e-6;N=seg if cheio else seg+1;V=[]
    for r,z in p:
        if r<1e-7:V.append([b.verts.new((0,0,z))]*N)
        else:V.append([b.verts.new((r*math.cos(ini+arco*i/seg),r*math.sin(ini+arco*i/seg),z)) for i in range(N)])
    for a,c in zip(V,V[1:]):
        for i in range(seg):
            j=(i+1)%N;f=[]
            for v in(a[i],a[j],c[j],c[i]):
                if v not in f:f.append(v)
            if len(f)>2:
                try:b.faces.new(f)
                except ValueError:pass
    return poe(b,n,m,loc,rot)
def anel(n,m,R,r,loc=(0,0,0),rot=(0,0,0),seg=48,s2=10,esc=1):
    s2=max(3,sg(s2,4));p=[(R+r*math.cos(t),r*esc*math.sin(t)) for t in(2*pi*i/s2 for i in range(s2+1))]
    return torno(n,m,p,loc,rot,seg)
def suave(P,k=8):
    """Curva de Catmull-Rom pelos pontos."""
    P=[Vector(p) for p in P];Q=[P[0]*2-P[1]]+P+[P[-1]*2-P[-2]];o=[]
    for i in range(1,len(Q)-2):
        a,b,c,d=Q[i-1:i+3]
        for j in range(k):
            t=j/k;o.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return o+[P[-1]]
def tubo(n,m,P,r,s2=10,k=8,fecha=True,ach=1,liso=True):
    """Tubo ao longo da curva; ach achata a seção na direção normal."""
    s2=max(3,sg(s2,4));k=max(2,sg(k,4))
    C=suave(P,k) if liso else [Vector(p) for p in P];b=bmesh.new();A=[];T0=(C[1]-C[0]).normalized();N=T0.orthogonal().normalized()
    if ach!=1:
        N=Vector((0,0,1))-T0*T0.z
        N=N.normalized() if N.length>1e-3 else T0.orthogonal().normalized()
    for i,c in enumerate(C):
        T=(C[min(i+1,len(C)-1)]-C[max(i-1,0)]).normalized();N=(N-T*N.dot(T)).normalized();B=T.cross(N);rr=r(i/(len(C)-1)) if callable(r) else r
        A.append([b.verts.new(c+(N*math.cos(t)*ach+B*math.sin(t))*rr) for t in(2*pi*j/s2 for j in range(s2))])
    for a,c in zip(A,A[1:]):
        for j in range(s2):b.faces.new((a[j],a[(j+1)%s2],c[(j+1)%s2],c[j]))
    if fecha:b.faces.new(A[0][::-1]);b.faces.new(A[-1])
    return poe(b,n,m)
def prisma(n,m,pts,h,loc=(0,0,0),rot=(0,0,0),r=0,seg=2,furos=()):
    """Contorno 2D extrudado em z."""
    seg=sg(seg,1)
    b=bmesh.new();vs=[b.verts.new((x,y,0)) for x,y in pts]
    if furos:
        ed=[b.edges.new((vs[i],vs[(i+1)%len(vs)])) for i in range(len(vs))]
        for f in furos:
            w=[b.verts.new((x,y,0)) for x,y in f];ed+=[b.edges.new((w[i],w[(i+1)%len(w)])) for i in range(len(w))]
        bmesh.ops.triangle_fill(b,edges=ed,use_beauty=True,use_dissolve=False)
    else:b.faces.new(vs)
    g=bmesh.ops.extrude_face_region(b,geom=b.faces[:]);bmesh.ops.translate(b,verts=[v for v in g['geom'] if isinstance(v,bmesh.types.BMVert)],vec=(0,0,h));bmesh.ops.recalc_face_normals(b,faces=b.faces)
    if r:bmesh.ops.bevel(b,geom=[e for e in b.edges if abs(e.verts[0].co.z-e.verts[1].co.z)<1e-7 and len(e.link_faces)==2 and abs(e.link_faces[0].normal.dot(e.link_faces[1].normal))<.5],offset=r,segments=seg,profile=.5,affect='EDGES')
    return poe(b,n,m,loc,rot)
def rr(w,h,r,k=6,cx0=0,cy0=0):
    o=[];k=sg(k,3)
    for x,y,a in((w/2-r,h/2-r,0),(-w/2+r,h/2-r,pi/2),(-w/2+r,-h/2+r,pi),(w/2-r,-h/2+r,1.5*pi)):
        o+=[(cx0+x+r*math.cos(a+pi/2*i/k),cy0+y+r*math.sin(a+pi/2*i/k)) for i in range(k+1)]
    return o
def circ(r,k=40,x=0,y=0,ini=0):k=sg(k);return [(x+r*math.cos(ini+2*pi*i/k),y+r*math.sin(ini+2*pi*i/k)) for i in range(k)]
def placa(n,m,w,h,loc=(0,0,0),rot=(pi/2,0,0),uv=(0,0,1,1)):
    """Retângulo com textura, de frente para -y."""
    b=bmesh.new();L=b.loops.layers.uv.new('UV');f=b.faces.new([b.verts.new(v) for v in((-w/2,-h/2,0),(w/2,-h/2,0),(w/2,h/2,0),(-w/2,h/2,0))])
    for l,c in zip(f.loops,((uv[0],uv[1]),(uv[2],uv[1]),(uv[2],uv[3]),(uv[0],uv[3]))):l[L].uv=c
    return poe(b,n,m,loc,rot)
def malha(n,m,F,nu,nv,fu=False,fv=False,sub=0):
    """Superfície a partir de uma função (u,v) → ponto."""
    nu=sg(nu,3,.6);nv=sg(nv,2,.6)
    b=bmesh.new();V=[[b.verts.new(F(i/nu,j/nv)) for j in range(nv+(0 if fv else 1))] for i in range(nu+(0 if fu else 1))]
    A=len(V);B=len(V[0])
    for i in range(nu):
        for j in range(nv):
            q=[]
            for v in(V[i][j],V[(i+1)%A][j],V[(i+1)%A][(j+1)%B],V[i][(j+1)%B]):
                if v not in q:q.append(v)
            if len(q)>2:b.faces.new(q)
    bmesh.ops.remove_doubles(b,verts=b.verts,dist=1e-6);bmesh.ops.recalc_face_normals(b,faces=b.faces);return poe(b,n,m)
def almofada(n,m,s,loc=(0,0,0),rot=(0,0,0),r=.03,cort=6,inch=.0,forma=None):
    """Caixa estofada: subdivide, incha o meio e aplica uma deformação opcional."""
    cort=sg(cort,3)
    b=bmesh.new();bmesh.ops.create_cube(b,size=2);bmesh.ops.subdivide_edges(b,edges=b.edges,cuts=cort,use_grid_fill=True);h=Vector(s)/2;r=min(r,min(h)*.98)
    for v in b.verts:
        c=Vector((v.co.x*h.x,v.co.y*h.y,v.co.z*h.z));q=Vector([max(-h[i]+r,min(h[i]-r,c[i])) for i in range(3)]);d=c-q
        if d.length>1e-9:c=q+d.normalized()*r
        a,e,f=v.co;c.z+=inch*(1-a*a)*(1-e*e)*(1 if f>0 else -1);v.co=forma(c) if forma else c
    return poe(b,n,m,loc,rot)
# ---------------------------------------------------------------- exportação
def normais(P,F):
    """Normal por canto, ponderada pela área, com quina viva acima de 42 graus."""
    a,b,c=P[F[:,0]],P[F[:,1]],P[F[:,2]];N=np.cross(b-a,c-a);L=np.linalg.norm(N,axis=1,keepdims=True);U=N/np.maximum(L,1e-20)
    nf=len(F);v=F.reshape(-1);f=np.repeat(np.arange(nf),3);o=np.argsort(v,kind='stable');v2,f2=v[o],f[o]
    st=np.flatnonzero(np.r_[True,v2[1:]!=v2[:-1]]);ct=np.diff(np.r_[st,len(v2)]);R=np.zeros((len(v),3));mx=ct.max()
    ini=np.repeat(st,ct);cn=np.repeat(ct,ct)
    for k in range(mx):
        ok=np.flatnonzero(cn>k);g=f2[ini[ok]+k];w=(U[g]*U[f2[ok]]).sum(1)>.743;R[o[ok[w]]]+=N[g[w]]
    return (R/np.maximum(np.linalg.norm(R,axis=1,keepdims=True),1e-20))
def dados(o,rel):
    me=o.data;me.calc_loop_triangles();n=len(me.loop_triangles);F=np.empty(n*3,np.int32);me.loop_triangles.foreach_get('vertices',F);Lp=np.empty(n*3,np.int32);me.loop_triangles.foreach_get('loops',Lp)
    P=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',P);M=np.array(rel);P=P.reshape(-1,3)@M[:3,:3].T+M[:3,3];F=F.reshape(-1,3)
    N=normais(P.astype(np.float64),F);uv=np.zeros((n*3,2),np.float32)
    if me.uv_layers:
        q=np.empty(len(me.loops)*2,np.float32);me.uv_layers[0].data.foreach_get('uv',q);uv=q.reshape(-1,2)[Lp]
    ao=np.ones(n*3,np.float32)
    if me.color_attributes:
        q=np.empty(len(me.loops)*4,np.float32);me.color_attributes[0].data.foreach_get('color',q);ao=q.reshape(-1,4)[Lp][:,0]
    f=F.reshape(-1);return P[f],N,uv,ao
def exporta(arq,nos,extra=None,liga=()):
    """JSON curto + bloco binário, comprimidos juntos. Posição em 16 bits, normal em 8, oclusão em 8."""
    J=dict(nos=[],mats=[],pecas=[],**(extra or {}));B=[];tam=0;tri=0
    def poeb(a):
        nonlocal tam;b=a.tobytes();b+=b'\0'*(-len(b)&3);B.append(b);at=tam;tam+=len(b);return at
    for n in nos:
        d=NOS[n];x,y,z=d['loc'];J['nos'].append(dict(n=n,p=d['pai'],l=[round(x,5),round(z,5),round(-y,5)],**d['extra']))
        por={}
        for o in d['e'].children:
            if o.type=='MESH':por.setdefault(o.data.materials[0].name,[]).append(o)
        for m,os in por.items():
            D=[dados(o,o.matrix_local) for o in os];P,N,U,A=[np.concatenate(k) for k in zip(*D)]
            P=np.stack([P[:,0],P[:,2],-P[:,1]],1);N=np.stack([N[:,0],N[:,2],-N[:,1]],1)
            lo,hi=P.min(0),P.max(0);e=np.maximum((hi-lo),1e-6);q=np.round((P-lo)/e*65535).astype(np.uint16);nn=np.round(N*127).astype(np.int8);ao=np.round(np.clip(A,0,1)*255).astype(np.uint8)
            ulo,uhi=U.min(0),U.max(0);ue=np.maximum(uhi-ulo,1e-6);uu=np.round((U-ulo)/ue*65535).astype(np.uint16);tem=bool((uhi-ulo).max()>1e-5)
            K=np.concatenate([q.view(np.uint8).reshape(-1,6),nn.view(np.uint8),ao[:,None],uu.view(np.uint8).reshape(-1,4)],1)
            _,i1,inv=np.unique(np.ascontiguousarray(K).view([('',np.uint8)]*14).ravel(),return_index=True,return_inverse=True);inv=inv.ravel();tri+=len(inv)//3
            J['pecas'].append(dict(n=n,m=m,v=len(i1),i=len(inv),lo=[round(float(x),5) for x in lo],e=[round(float(x),5) for x in e],P=poeb(np.concatenate([q[i1],np.zeros((len(i1),1),np.uint16)],1)),N=poeb(np.concatenate([nn[i1].view(np.uint8),ao[i1][:,None]],1)),
                U=poeb(uu[i1]) if tem else None,ul=[*map(float,ulo),*map(float,ue)] if tem else None,I=poeb(inv.astype(np.uint16 if len(i1)<65536 else np.uint32))))
    j=json.dumps(J,separators=(',',':')).encode();j+=b' '*(-len(j)&3);d=np.array([len(j)],np.uint32).tobytes()+j+b''.join(B);z=gzip.compress(d,9);open(arq,'wb').write(z);print('EXPORTOU',arq,'tri',tri,'KB',len(z)//1024,'pecas',len(J['pecas']))
def junta(objs,nome,mats=False,uv=False):
    """Uma malha só, na ordem dos objetos, para assar tudo de uma vez."""
    bpy.context.view_layer.update();V=[];LV=[];LS=[];LT=[];MI=[];UV=[];nv=nl=0;ms=[]
    for o in objs:
        me=o.data;a=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',a);M=np.array(o.matrix_world);V.append(a.reshape(-1,3)@M[:3,:3].T+M[:3,3])
        l=np.empty(len(me.loops),np.int32);me.loops.foreach_get('vertex_index',l);LV.append(l+nv);st=np.empty(len(me.polygons),np.int32);me.polygons.foreach_get('loop_start',st);LS.append(st+nl)
        n=me.materials[0].name
        if n not in ms:ms.append(n)
        MI.append(np.full(len(st),ms.index(n),np.int32))
        if uv:
            u=np.zeros(len(l)*2,np.float32)
            if me.uv_layers:me.uv_layers[0].data.foreach_get('uv',u)
            UV.append(u)
        nv+=len(me.vertices);nl+=len(l)
    me=bpy.data.meshes.new(nome);me.vertices.add(nv);me.vertices.foreach_set('co',np.concatenate(V).astype(np.float32).ravel());me.loops.add(nl);me.loops.foreach_set('vertex_index',np.concatenate(LV));L=np.concatenate(LS);me.polygons.add(len(L));me.polygons.foreach_set('loop_start',L);me.update(calc_edges=True)
    if mats:
        for n in ms:me.materials.append(mat(n))
        me.polygons.foreach_set('material_index',np.concatenate(MI))
    if uv:me.uv_layers.new(name='UV').data.foreach_set('uv',np.concatenate(UV))
    o=bpy.data.objects.new(nome,me);bpy.context.scene.collection.objects.link(o);return o
def placa_video(am):
    s=bpy.context.scene;s.render.engine='CYCLES';p=bpy.context.preferences.addons['cycles'].preferences;p.compute_device_type='OPTIX';p.get_devices()
    for d in p.devices:d.use=d.type!='CPU'
    s.cycles.device='GPU';s.cycles.samples=am
    if not s.world:s.world=bpy.data.worlds.new('w')
    return s
def assa_ao(objs,dist=.25,am=64):
    s=placa_video(am);s.world.light_settings.distance=dist;s.render.bake.target='VERTEX_COLORS';vis=[o for o in bpy.data.objects if o.type=='MESH']
    t=junta(objs,'tudo');t.data.color_attributes.new('ao','FLOAT_COLOR','CORNER')
    for o in vis:o.hide_render=True
    bpy.ops.object.select_all(action='DESELECT');t.select_set(True);bpy.context.view_layer.objects.active=t;bpy.ops.object.bake(type='AO')
    q=np.empty(len(t.data.loops)*4,np.float32);t.data.color_attributes[0].data.foreach_get('color',q);i=0
    for o in objs:
        n=len(o.data.loops)*4;a=o.data.color_attributes.new('ao','FLOAT_COLOR','CORNER');a.data.foreach_set('color',q[i:i+n]);i+=n
    for o in vis:o.hide_render=False
    bpy.data.objects.remove(t)
