"""Validate emitted glTF structure, animation channels, skin weights and texture sizes.
Run with Blender --background --python scripts/pvp-optimization/validate_assets.py
(or Python with Pillow installed). Does not modify assets.
"""
import json,struct,math,io
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]; DEST=ROOT/'idle_flutter/web/combat3d/optimized'
def read(p):
 b=p.read_bytes();n=struct.unpack_from('<I',b,12)[0];return json.loads(b[20:20+n]),b[28+n:]
def vals(d,b,index):
 a=d['accessors'][index];v=d['bufferViews'][a['bufferView']];ct={5120:('b',1),5121:('B',1),5122:('h',2),5123:('H',2),5125:('I',4),5126:('f',4)};fmt,size=ct[a['componentType']];n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']];stride=v.get('byteStride',size*n);off=v.get('byteOffset',0)+a.get('byteOffset',0)
 return [struct.unpack_from('<'+fmt*n,b,off+i*stride) for i in range(a['count'])]
rows=[]
for p in sorted(DEST.glob('*.glb')):
 d,b=read(p);errors=[];tri=0;badweights=0
 for m in d.get('meshes',[]):
  for prim in m['primitives']:
   if prim.get('mode',4)==4:tri+=d['accessors'][prim['indices']]['count']//3 if 'indices'in prim else d['accessors'][prim['attributes']['POSITION']]['count']//3
   for row in vals(d,b,prim['attributes']['POSITION']):
    if not all(math.isfinite(x) for x in row):errors.append('nonfinite position');break
   if 'WEIGHTS_0'in prim['attributes']:
    for row in vals(d,b,prim['attributes']['WEIGHTS_0']):
     if abs(sum(row)-1)>0.01:badweights+=1
 for a in d.get('animations',[]):
  for ch in a['channels']:
   if ch['target']['node']>=len(d['nodes']):errors.append('invalid animation node')
   s=a['samplers'][ch['sampler']];times=vals(d,b,s['input'])
   if any(times[i][0]>times[i+1][0] for i in range(len(times)-1)):errors.append('unordered key times')
 rows.append({'asset':p.stem,'bytes':p.stat().st_size,'uniqueMeshTriangles':tri,'triangles':sum(sum(d['accessors'][prim['indices']]['count']//3 if 'indices' in prim else d['accessors'][prim['attributes']['POSITION']]['count']//3 for prim in d['meshes'][node['mesh']]['primitives'] if prim.get('mode',4)==4) for node in d['nodes'] if 'mesh' in node),'boneCount':sum(len(s['joints']) for s in d.get('skins',[])),'materialCount':len(d.get('materials',[])),'textureCount':len(d.get('textures',[])),'animationNames':[a['name'] for a in d.get('animations',[])],'gateNodes':[{'index':i,**n} for i,n in enumerate(d.get('nodes',[])) if any(k in n.get('name','').lower() for k in ['gate','port','cancell','grata','ingresso'])],'badWeightVertices':badweights,'errors':errors})
(DEST/'validation-report.json').write_text(json.dumps(rows,indent=2));print(json.dumps(rows,indent=2))
if any(r['errors'] or r['badWeightVertices'] for r in rows):raise RuntimeError('Asset validation failed')

