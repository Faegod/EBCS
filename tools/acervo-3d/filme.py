"""Junta os quadros em MP4. O filme começa no quadro da capa; como a cena é um ciclo, nada pula.
Uso: blender -b -P filme.py -- pasta-dos-quadros quadro-da-capa saida.mp4 [quantidade]"""
import bpy,sys,os
q,k,o,*n=sys.argv[sys.argv.index('--')+1:];k=int(k);L=sorted(os.listdir(q));L=(L[k:]+L[:k])[:int(n[0]) if n else None];q=os.path.abspath(q)
bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene;i=bpy.data.images.load(os.path.join(q,L[0]));s.render.resolution_x,s.render.resolution_y=i.size;s.render.fps=30;s.frame_start=1;s.frame_end=len(L);s.view_settings.view_transform='Standard'
e=s.sequence_editor_create();c=e.strips;t=c.new_image('q',os.path.join(q,L[0]),1,1)
for n in L[1:]:t.elements.append(n)
f=s.render.image_settings
if hasattr(f,'media_type'):f.media_type='VIDEO'
f.file_format='FFMPEG';g=s.render.ffmpeg;g.format='MPEG4';g.codec='H264';g.constant_rate_factor='LOW' if 'final' in o else 'MEDIUM';g.ffmpeg_preset='BEST';g.gopsize=60;g.audio_codec='NONE';s.render.use_file_extension=False;s.render.filepath=os.path.abspath(o);bpy.ops.render.render(animation=True)
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from indice import adianta;adianta(os.path.abspath(o))
