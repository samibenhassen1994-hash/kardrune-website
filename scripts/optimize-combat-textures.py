"""Resize embedded character textures; preserve geometry, rigs and animation buffer bytes."""
import io
import json
from pathlib import Path
import struct
from PIL import Image

def optimize(path):
    data = path.read_bytes()
    size = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20+size])
    binary = data[28+size:]
    replacements = {}
    for image in doc.get('images', []):
        index = image['bufferView']
        view = doc['bufferViews'][index]
        offset = view.get('byteOffset', 0)
        raw = binary[offset:offset+view['byteLength']]
        picture = Image.open(io.BytesIO(raw))
        if max(picture.size) <= 1024:
            continue
        picture.thumbnail((1024,1024), Image.Resampling.LANCZOS)
        output = io.BytesIO()
        picture.save(output, format=picture.format or 'PNG', **({'quality':94} if picture.format=='JPEG' else {}))
        replacements[index] = output.getvalue()
    if not replacements:
        return
    buf = bytearray()
    for i,view in enumerate(doc['bufferViews']):
        assert view['buffer']==0
        start = view.get('byteOffset',0)
        payload = replacements.get(i, binary[start:start+view['byteLength']])
        buf.extend(bytes(-len(buf)%4))
        view.update(byteOffset=len(buf),byteLength=len(payload))
        buf.extend(payload)
    doc['buffers'][0]['byteLength']=len(buf)
    buf.extend(bytes(-len(buf)%4))
    header=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode()
    header+=b' '*(-len(header)%4)
    result=struct.pack('<4sIIII',b'glTF',2,28+len(header)+len(buf),len(header),0x4e4f534a)+header+struct.pack('<II',len(buf),0x004e4942)+buf
    if len(result)<len(data):
        path.write_bytes(result)
        print(path.name,len(data),'->',len(result))

if __name__=='__main__':
    root=Path('idle_flutter/web/combat3d')
    for path in root.rglob('*.glb'):
        if path.stem in 'Aria Dren Kael Lira Rhea Tor Neris Nyra Poseidon Apollo Ares Athena Hades ZeusCombat SamCombat RoyalArena'.split():
            optimize(path)
