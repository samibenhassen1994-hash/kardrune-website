import bpy,json,math
from pathlib import Path
from mathutils import Vector
ROOT=Path.cwd();rows=[]
for name,p in [('original',ROOT/'idle_flutter/web/combat3d/RoyalArena.glb'),('optimized',ROOT/'idle_flutter/web/combat3d/optimized/RoyalArena.glb')]:
 bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(p));bpy.context.view_layer.update()
 meshes=[o for o in bpy.context.scene.objects if o.type=='MESH'];pts=[o.matrix_world@Vector(c) for o in meshes for c in o.bound_box]
 bounds={'min':[min(v[i] for v in pts) for i in range(3)],'max':[max(v[i] for v in pts) for i in range(3)]}
 hits=[]
 for x,y in [(0,0),(-.05,0),(.05,0),(0,.1),(0,-.1)]:
  hit,loc,n,idx,obj,mat=bpy.context.scene.ray_cast(bpy.context.evaluated_depsgraph_get(),Vector((x,y,100)),Vector((0,0,-1)))
  hits.append({'blenderXY':[x,y],'floorZ':loc.z if hit else None,'object':obj.name if hit else None})
 row={'asset':name,'blenderBounds':bounds,'centerDownwardRays':hits,'objects':[{'name':o.name,'triangles':sum(len(f.vertices)-2 for f in o.data.polygons)} for o in meshes]}
 if name=='optimized':
  originalWidth=rows[0]['blenderBounds']['max'][0]-rows[0]['blenderBounds']['min'][0];scale=originalWidth/(bounds['max'][0]-bounds['min'][0]);floor=hits[0]['floorZ'];oldfloor=rows[0]['centerDownwardRays'][0]['floorZ'];dy=oldfloor-floor*scale
  row['proposedGltfTransform']={'uniformScale':scale,'translation':[0,dy,0],'rotationY':0,'rationale':'match original outer X width and center ray floor; confirm camera/framing and entrance orientation visually'}
  row['transformedMarkers']=[{'name':o.name,'gltfPosition':[o.matrix_world.translation.x*scale,o.matrix_world.translation.z*scale+dy,-o.matrix_world.translation.y*scale]} for o in bpy.data.objects if o.name in ['Ingresso_Spawn','Ingresso_Uscita','Grata_Mobile']]
  # In-memory probe only, gate and crowds kept untouched.
  arena=max(meshes,key=lambda o:len(o.data.polygons));before=sum(len(f.vertices)-2 for f in arena.data.polygons);other=sum(sum(len(f.vertices)-2 for f in o.data.polygons) for o in meshes if o!=arena);ratio=max(.05,(15000-other)/before)
  bpy.context.view_layer.objects.active=arena;m=arena.modifiers.new('Probe','DECIMATE');m.ratio=ratio;m.use_collapse_triangulate=True;bpy.ops.object.modifier_apply(modifier=m.name)
  row['decimationProbe']={'changedMesh':arena.name,'before':before,'after':sum(len(f.vertices)-2 for f in arena.data.polygons),'untouchedOtherTriangles':other,'ratio':ratio,'gateUntouched':arena.name!='Grata_Mobile','decision':'NOT APPLIED: visual fidelity unverified; architecture would lose substantial triangles'}
 rows.append(row)
(ROOT/'idle_flutter/web/combat3d/optimized/arena-analysis.json').write_text(json.dumps(rows,indent=2));print(json.dumps(rows,indent=2))
