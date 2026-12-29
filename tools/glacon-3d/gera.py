"""blender -b -P gera.py  → ../../glacon/modelo.bin e saida/luz.npy (depois: python luz.py)
LEVE=2 grava modelo-arena.bin e LEVE=1 grava modelo-leve.bin, a arena e as peças para celular. ASSA=0 reaproveita o mapa de luz que já existe."""
import sys,os,time;A=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,A);t=time.time();from kit import *;import maquina,perifericos as p,sala as q
SAI=os.path.join(A,'..','..','glacon');os.makedirs(SAI,exist_ok=True);AM=int(os.environ.get('AM','700'));LUZ=os.environ.get('LUZ','1')=='1';LEVE=DET['leve'];ASSA=os.environ.get('ASSA','1')=='1' and not LEVE
maquina.pc();p.monitor();leg,ar=p.teclado();p.mouse();p.headset();p.mousepad();p.cadeira();q.ar();q.geladeira();q.snacks();itens=[o for o in bpy.data.objects if o.type=='MESH']
raiz=[k for k in NOS if not NOS[k]['pai']]
for i,k in enumerate(raiz):NOS[k]['e'].location=(i*3,0,0)
assa_ao([o for o in itens if ':vidro' not in o.name],.12,96);print('ao',time.time()-t)
q.sala();sala=[o for o in NOS['sala']['e'].children]
# lugar de cada peça no posto, igual ao do JavaScript
POSTO=dict(monitor=((.0,-.29,q.TAMPO),0),teclado=((-.13,-.66,q.TAMPO),0),mousepad=((.27,-.655,q.TAMPO),0),mouse=((.27,-.63,q.TAMPO+.004),0),headset=((.49,-.165,q.TAMPO+.20),0),pc=((.12,-.195,q.PRAT),0),cadeira=((0,-1.32,0),0))
if LUZ:
    COR=dict(piso=(.045,.045,.05),teto=(.03,.03,.034),parede=(.05,.052,.06),painel=(.035,.036,.042),parede_vermelha=(.42,.03,.025),mesa=(.03,.03,.034),mesa_lado=(.05,.05,.055),prateleira=(.03,.03,.034),tapete=(.025,.025,.027),rodape=(.05,.05,.05),porta=(.09,.09,.10),couro=(.03,.03,.03),couro_vermelho=(.35,.02,.02),branco=(.7,.7,.7),tomada=(.55,.5,.48))
    EM=dict(led=((.05,.62,1),26),led_fraco=((.05,.62,1),3),led_ram=((.05,.62,1),10),tela=((.95,.80,.62),2.6),led_vermelho=((1,.035,.02),34),luz_teto=((1,.86,.72),16),luz_fria=((.75,.9,1),14),rgb_base=((.5,.3,1),.8),rgb=((.6,.3,1),2),txt_geladeira=((.7,.85,1),2.5),txt_ebcs=((1,.75,.35),.7),txt_saida=((.1,1,.3),1.5))
    for n,m in MATS.items():
        m.use_nodes=True;b=m.node_tree.nodes.get('Principled BSDF');c=COR.get(n,(.05,.05,.055));b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=.55
        if n in EM:b.inputs['Emission Color'].default_value=(*EM[n][0],1);b.inputs['Emission Strength'].default_value=EM[n][1]
        if n.startswith('vidro') or n=='agua':b.inputs['Transmission Weight'].default_value=1;b.inputs['Roughness'].default_value=0;b.inputs['IOR'].default_value=1.0;b.inputs['Base Color'].default_value=(1,1,1,1)
    bpy.context.view_layer.update();cena=bpy.context.scene.collection
    def copia(chave,M):
        base=NOS[chave]['e'].matrix_world.inverted()
        def desce(e):
            for f in e.children:
                if f.type=='MESH':
                    o=bpy.data.objects.new('c',f.data);cena.objects.link(o);o.matrix_world=M@base@f.matrix_world
                else:desce(f)
        desce(NOS[chave]['e'])
    for x,s in q.estacoes():
        G=Matrix.Translation((x,0,0))@Matrix.Rotation(0 if s<0 else pi,4,'Z')
        for k,(l,r) in POSTO.items():copia(k,G@Matrix.Translation(l)@(Matrix.Rotation(pi if 0 else 0,4,'Z')))
    for s in(-1,1):copia('ar',Matrix.Translation((q.X0,s*1.6,2.28))@Matrix.Rotation(pi/2,4,'Z'))
    copia('geladeira',Matrix.Translation((q.X1-.40,2.52,0))@Matrix.Rotation(-pi/2,4,'Z'));copia('snacks',Matrix.Translation((q.X1-.28,1.62,0))@Matrix.Rotation(-pi/2,4,'Z'))
    for k in raiz:
        for o in itens:o.hide_render=True
    for o in sala:o.hide_render=True
    T=junta(sala,'mapa',mats=True);bpy.ops.object.select_all(action='DESELECT');T.select_set(True);bpy.context.view_layer.objects.active=T
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(60),island_margin=.0016,area_weight=.0,scale_to_bounds=False);bpy.ops.object.mode_set(mode='OBJECT')
    LADO=2048;im=bpy.data.images.new('luz',LADO,LADO,float_buffer=True,alpha=False)
    for m in T.data.materials:nn=m.node_tree.nodes.new('ShaderNodeTexImage');nn.image=im;m.node_tree.nodes.active=nn
    s=placa_video(AM);s.world.use_nodes=True;s.world.node_tree.nodes['Background'].inputs[1].default_value=0;s.render.bake.target='IMAGE_TEXTURES';s.render.bake.use_pass_direct=s.render.bake.use_pass_indirect=True;s.render.bake.use_pass_color=False;s.render.bake.margin=6;s.cycles.max_bounces=6;s.cycles.sample_clamp_indirect=6
    if ASSA:
        print('assa',time.time()-t);bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'});print('luz',time.time()-t)
        px=np.empty(LADO*LADO*4,np.float32);im.pixels.foreach_get(px);np.save(os.path.join(A,'saida','luz.npy'),px.reshape(LADO,LADO,4)[::-1,:,:3].astype(np.float16))
    uv=np.empty(len(T.data.loops)*2,np.float32);T.data.uv_layers.active.data.foreach_get('uv',uv);i=0
    for o in sala:
        k=len(o.data.loops)*2;(o.data.uv_layers.new(name='UV') if not o.data.uv_layers else o.data.uv_layers[0]).data.foreach_set('uv',uv[i:i+k]);i+=k
PERTO=[k for k in raiz if k in POSTO];itens_nos=[k for k in NOS if LEVE!=1 or k.split('.')[0] in PERTO]
exporta(os.path.join(SAI,('modelo.bin','modelo-leve.bin','modelo-arena.bin')[LEVE]),itens_nos,dict(legenda=leg,prop=ar,postos=[[round(x,4),s] for x,s in q.estacoes()],posto={k:[l[0],l[2],-l[1]] for k,(l,r) in POSTO.items()},sala=dict(x0=q.X0,x1=q.X1,y1=q.Y1,alt=q.ALT,tampo=q.TAMPO,prat=q.PRAT,f1=q.F1)));print('t',time.time()-t)
