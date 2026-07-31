import struct, sys, os
from pathlib import Path

def dump_obj(bin_path, obj_path):
    with open(bin_path, 'rb') as f:
        data = f.read()
    pos = 0
    def u32():
        nonlocal pos
        v = struct.unpack('<I', data[pos:pos+4])[0]
        pos += 4
        return v
    u32() # magic
    n = u32()
    texture = data[pos:pos+n].rstrip(b'\0').decode()
    pos += n
    if pos % 4 != 0: pos += 4 - (pos % 4)
    u32()
    vcount = u32()
    vertices = []
    uvs = []
    for _ in range(vcount):
        vx, vy, vz, u, v, r, g, b, a = struct.unpack('<3f 2f 4B', data[pos:pos+24])
        pos += 24
        vertices.append((vx, vy, vz))
        uvs.append((u, v))
    icount = u32()
    indices = []
    for _ in range(icount):
        indices.append(struct.unpack('<H', data[pos:pos+2])[0])
        pos += 2
        
    with open(obj_path, 'w') as f:
        f.write(f"mtllib {Path(obj_path).stem}.mtl\n")
        f.write(f"usemtl mat\n")
        for vx, vy, vz in vertices:
            f.write(f"v {vx} {vy} {vz}\n")
        for u, v in uvs:
            f.write(f"vt {u} {1.0-v}\n")
            
        # Try to guess if list or strip. But wait, iOS OpenGL ES usually used strips.
        # Often they use degenerate triangles to stitch strips together.
        # We can just write them as a continuous strip.
        for i in range(icount - 2):
            i1, i2, i3 = indices[i]+1, indices[i+1]+1, indices[i+2]+1
            if i1 == i2 or i2 == i3 or i1 == i3:
                continue # degenerate
            if i % 2 == 1:
                # swap winding
                i1, i2, i3 = i1, i3, i2
            f.write(f"f {i1}/{i1} {i2}/{i2} {i3}/{i3}\n")

os.makedirs('assets/data/models', exist_ok=True)
for file in Path('assets/original/game/data/compress').glob('*_detailed01.bin'):
    name = file.stem.replace('_detailed01', '')
    dump_obj(str(file), f'assets/data/models/{name}.obj')
print("Dumped OBJs!")
