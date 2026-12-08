import bpy,json
from pathlib import Path
root=Path.cwd(); result=[]
paths=list(Path('C:/Users/samib/Desktop/ottimizazzione').glob('*.fbx'))+[root/'idle_flutter/web/combat3d'/n for n in ['Aria.glb','SamCombat.glb']]
for p in paths:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 if p.suffix=='.fbx': bpy.ops.import_scene.fbx(filepath=str(p))
 else:bpy.ops.import_scene.gltf(filepath=str(p))
 row={'file':p.name,'triangles':sum(sum(len(f.vertices)-2 for f in o.data.polygons) for o in bpy.data.objects if o.type=='MESH'),'actions':[a.name for a in bpy.data.actions],'rigs':[{'name':o.name,'bones':[{'name':b.name,'head':list(b.head_local),'tail':list(b.tail_local)} for b in o.data.bones]} for o in bpy.data.objects if o.type=='ARMATURE']}
 result.append(row)
 (root/'scripts/pvp-optimization/rig-inspection.json').write_text(json.dumps(result,indent=2))
 print('INSPECT',p.name,row['triangles'],row['actions'],[len(r['bones']) for r in row['rigs']],flush=True)
