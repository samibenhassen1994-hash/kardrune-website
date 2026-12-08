import bpy,json,struct
from pathlib import Path
p=Path('idle_flutter/web/combat3d/optimized/RoyalArena.glb');b=p.read_bytes();n=struct.unpack_from('<I',b,12)[0];d=json.loads(b[20:20+n]);print('ANIMATED NODES',[(a['name'],[(d['nodes'][c['target']['node']]['name'],c['target']['path']) for c in a['channels']]) for a in d['animations']]);bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(p.resolve()));print('IMAGES',[(i.name,list(i.size)) for i in bpy.data.images]);print('NODES',d['nodes'])
