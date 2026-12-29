"""Armas, bomba e animações do jogo que as usam, por cima de agentes.py."""
import agentes as ag;from agentes import *
JB=json.load(open(D+'/b.json'));BB=open(D+'/b.bin','rb').read()
def arrb(r):return np.frombuffer(BB,T[r[2]],r[1],r[0])
for n,c in JB['clips'].items():ag._c[n]=(arrb(c['dados']).reshape(c['n'],len(N),7).astype(float),c['dur']);J['clips'].setdefault(n,c)
def material_arma(p):
    m=bpy.data.materials.new(p['mat']);m.use_nodes=True;t=m.node_tree;L=t.links.new;b=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
    def I(id,data=True):
        n=t.nodes.new('ShaderNodeTexImage');n.image=img(id,data);return n
    L(I(p['cor'],False).outputs[0],b.inputs['Base Color'])
    if p['norm']:nm=t.nodes.new('ShaderNodeNormalMap');L(I(p['norm']).outputs[0],nm.inputs[1]);L(nm.outputs[0],b.inputs['Normal'])
    if p['metal']:s=t.nodes.new('ShaderNodeSeparateColor');L(I(p['metal']).outputs[0],s.inputs[0]);L(s.outputs[0],b.inputs['Roughness']);L(s.outputs[1],b.inputs['Metallic'])
    if 'digits' in p['mat']:b.inputs['Emission Color'].default_value=(1,.05,.02,1);b.inputs['Emission Strength'].default_value=3
    return m
class Arma:
    def __init__(s,k,pai=None):
        s.o=bpy.data.objects.new(k,None);bpy.context.collection.objects.link(s.o);s.o.parent=pai
        for p in JB['agentes'][k]['partes']:
            if 'sticker' in p['mat']:continue
            v=arrb(p['pos']).reshape(-1,3).astype(float)*K;n=arrb(p['normal']).reshape(-1,3).astype(float);uv=arrb(p['uv']).reshape(-1,2);ix=arrb(p['indice']).reshape(-1,3);me=bpy.data.meshes.new(p['mat']);me.from_pydata(v.tolist(),[],ix.tolist());u=me.uv_layers.new();q=uv[ix.reshape(-1)].copy();q[:,1]=1-q[:,1];u.data.foreach_set('uv',q.astype(np.float32).reshape(-1));me.shade_smooth();me.materials.append(material_arma(p));me.normals_split_custom_set_from_vertices((n/(np.linalg.norm(n,axis=1,keepdims=True)+1e-9)).tolist());o=bpy.data.objects.new(p['mat'],me);bpy.context.collection.objects.link(o);o.parent=s.o
    def segue(s,W,osso='wpn'):
        from mathutils import Matrix
        m=W[N.index(osso)].copy();m[:3,3]*=K;s.o.matrix_basis=Matrix(m.tolist())
