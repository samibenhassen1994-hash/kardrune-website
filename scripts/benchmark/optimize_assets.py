"""Non-destructive benchmark copies; run with Blender --background --python."""
import bpy, json
from pathlib import Path
root=Path(__file__).resolve().parents[2]
source=root/'idle_flutter/web/combat3d'
dest=root/'benchmarks/assets'
report=[]
for name in ['SamCombat','Lira','Dren','Tor','ZeusCombat','Athena','RoyalArena']:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source/(name+'.glb')))
    meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
    counts={o.name:sum(len(p.vertices)-2 for p in o.data.polygons) for o in meshes}
    before=sum(counts.values());budget=20000 if name=='RoyalArena' else 15000
    for obj in meshes:
        if before<=budget:continue
        bpy.context.view_layer.objects.active=obj
        mod=obj.modifiers.new('BenchmarkLOD','DECIMATE');mod.ratio=min(1,budget/before)
        mod.use_collapse_triangulate=True
        # Simplify the rest mesh before skin deformation, never bake an animated pose.
        while obj.modifiers.find(mod.name)>0:
            bpy.ops.object.modifier_move_up(modifier=mod.name)
        # Preserve UVs, bone weights and all animation actions; no remeshing.
        bpy.ops.object.modifier_apply(modifier=mod.name)
    for image in bpy.data.images:
        if image.size[0]>1024 or image.size[1]>1024:
            factor=1024/max(image.size);image.scale(max(1,round(image.size[0]*factor)),max(1,round(image.size[1]*factor)))
    output=dest/(name+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',export_animations=True,export_animation_mode='NLA_TRACKS',export_apply=False,export_image_format='AUTO')
    after=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in meshes)
    report.append(dict(asset=name,originalTriangles=before,optimizedTriangles=after,bytes=output.stat().st_size,animationActions=len(bpy.data.actions)))
    (dest/'optimization.json').write_text(json.dumps(report,indent=2))
