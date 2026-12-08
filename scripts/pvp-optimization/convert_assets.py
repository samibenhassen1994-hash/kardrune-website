"""Non-destructive official asset conversion. Blender --background --python this.py.
New FBXs retain their authored geometry. Missing FBXs use rest-mesh decimation;
all source actions and gate animations export through NLA tracks.
"""
import bpy,json,sys
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
SOURCE=ROOT/'idle_flutter/web/combat3d'; DEST=SOURCE/'optimized'
INPUT=Path('C:/Users/samib/Desktop/ottimizazzione')
MAPPING={'Hades':'ade','Apollo':'apollo','Ares':'ares','Aria':'Aria','Athena':'athena','Kael':'kael','Lira':'lira','Neris':'Neris','Poseidon':'Poseidone','Rhea':'rhea','Tor':'tor','ZeusCombat':'zeus'}
def stats():
 meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
 pts=[o.matrix_world@Vector(c) for o in meshes for c in o.bound_box]
 return {'triangles':sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in meshes),'bones':sum(len(o.data.bones) for o in bpy.data.objects if o.type=='ARMATURE'),'materials':len(bpy.data.materials),'textures':[{'name':i.name,'width':i.size[0],'height':i.size[1]} for i in bpy.data.images if i.size[0]],'animations':[a.name for a in bpy.data.actions],'bounds':{'min':[min(p[i] for p in pts) for i in range(3)],'max':[max(p[i] for p in pts) for i in range(3)]},'gateNodes':[o.name for o in bpy.data.objects if any(k in o.name.lower() for k in ['gate','port','cancell','grata','ingresso'])]}
def load(p):
 bpy.ops.wm.read_factory_settings(use_empty=True)
 if p.suffix.lower()=='.fbx':bpy.ops.import_scene.fbx(filepath=str(p))
 else:bpy.ops.import_scene.gltf(filepath=str(p))
 bpy.context.view_layer.update()
DEST.mkdir(exist_ok=True)
report=[]
for name in list(MAPPING)+['SamCombat','Dren','Nyra','RoyalArena']:
 original=SOURCE/(name+'.glb');load(original);old=stats()
 src=INPUT/(MAPPING[name]+'-rig-15k.fbx') if name in MAPPING else INPUT/'royal-arena-citadel-rifinita-v4.glb' if name=='RoyalArena' else original
 if src!=original:load(src)
 before=stats()
 # Keep new authored ~15k heroes and arena exactly; only reduce missing heroes.
 if name in ['SamCombat','Dren','Nyra'] and before['triangles']>15000:
  for obj in [o for o in bpy.context.scene.objects if o.type=='MESH']:
   bpy.context.view_layer.objects.active=obj
   mod=obj.modifiers.new('OfficialLOD','DECIMATE');mod.ratio=15000/before['triangles'];mod.use_collapse_triangulate=True
   while obj.modifiers.find(mod.name)>0:bpy.ops.object.modifier_move_up(modifier=mod.name)
   bpy.ops.object.modifier_apply(modifier=mod.name)
 limit=2048 if name=='RoyalArena' else 1024
 for img in bpy.data.images:
  if max(img.size)>limit:
   factor=limit/max(img.size);img.scale(max(1,round(img.size[0]*factor)),max(1,round(img.size[1]*factor)))
 out=DEST/(name+'.glb')
 bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_animations=True,export_animation_mode='NLA_TRACKS',export_apply=False,export_image_format='AUTO')
 after=stats()
 report.append({'asset':name,'source':str(src),'originalBytes':original.stat().st_size,'outputBytes':out.stat().st_size,'original':old,'input':before,'output':after,'animationStatus':'requires original combat retarget' if name in MAPPING else 'source actions retained','geometryPolicy':'authored geometry preserved' if name in MAPPING or name=='RoyalArena' else 'decimated rest mesh; visual review required'})
 (DEST/'conversion-report.json').write_text(json.dumps(report,indent=2))
 print('CONVERTED',name,old['triangles'],after['triangles'],out.stat().st_size,flush=True)

