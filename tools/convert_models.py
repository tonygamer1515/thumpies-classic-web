#!/usr/bin/env python3
"""Decode the original Thumpies 1.4 static geometry BINs and render real-mesh portraits.

The native format was recovered from GeometryData::read in the decrypted executable:
root: u32 geometry count; geometry: padded C string, u32 flags, u32 vertex count,
24-byte vertices (xyz, uv, packed colour), u32 face count, 12-byte triangle faces,
then padded groups. This script does not invent replacement character art.
"""
from __future__ import annotations
import argparse, json, math, struct
from pathlib import Path
from PIL import Image
import numpy as np

def align4(n:int)->int: return (n+3)&~3

def read_string(data:bytes, offset:int):
    n,=struct.unpack_from('<I',data,offset); offset+=4
    value=data[offset:offset+n].split(b'\0',1)[0].decode('utf8','replace')
    return value,align4(offset+n)

def decode(path:Path):
    data=path.read_bytes(); off=0; count,=struct.unpack_from('<I',data,off); off+=4; geometries=[]
    for _ in range(count):
        texture,off=read_string(data,off)
        flags,vertex_count=struct.unpack_from('<II',data,off); off+=8
        vertices=np.frombuffer(data,dtype=np.dtype([('x','<f4'),('y','<f4'),('z','<f4'),('u','<f4'),('v','<f4'),('color','<u4')]),count=vertex_count,offset=off).copy(); off+=vertex_count*24
        face_count,=struct.unpack_from('<I',data,off); off+=4
        faces=np.frombuffer(data,dtype='<u4',count=face_count*3,offset=off).reshape((-1,3)).copy(); off+=face_count*12; off=align4(off)
        group_count,=struct.unpack_from('<I',data,off); off+=4; groups=[]
        for __ in range(group_count):
            kind,index_count=struct.unpack_from('<II',data,off); off+=8
            indices=np.frombuffer(data,dtype='<u4',count=index_count,offset=off).copy(); off=align4(off+index_count*4); groups.append({'kind':kind,'indices':indices.tolist()})
        geometries.append({'texture':texture,'flags':flags,'vertices':vertices,'faces':faces,'groups':groups})
    if off!=len(data): raise ValueError(f'{path}: parsed {off}/{len(data)}')
    return geometries

def render(geometries,asset_root:Path,size=256,yaw=0.0):
    image=np.zeros((size,size,4),dtype=np.uint8); depth=np.full((size,size),-np.inf,dtype=np.float32)
    allv=np.concatenate([g['vertices'] for g in geometries]); c,s=math.cos(yaw),math.sin(yaw)
    rx=allv['x']*c+allv['z']*s; rz=-allv['x']*s+allv['z']*c; ry=allv['y']
    scale=(size*.84)/max(float(np.ptp(rx)),float(np.ptp(ry)),1e-5); cx=(float(rx.min())+float(rx.max()))*.5; cy=(float(ry.min())+float(ry.max()))*.5
    for geom in geometries:
        v=geom['vertices']; x=v['x']*c+v['z']*s; z=-v['x']*s+v['z']*c; y=v['y']
        sx=(x-cx)*scale+size/2; sy=size/2-(y-cy)*scale
        tex_path=asset_root/(geom['texture']+'.png')
        tex=np.array(Image.open(tex_path).convert('RGBA')); th,tw=tex.shape[:2]
        # Painter/z-buffer rasterizer. Original files use OpenGL UV origin at bottom-left.
        for ia,ib,ic in geom['faces']:
            ax,ay=sx[ia],sy[ia]; bx,by=sx[ib],sy[ib]; cx2,cy2=sx[ic],sy[ic]
            area=(bx-ax)*(cy2-ay)-(by-ay)*(cx2-ax)
            if abs(area)<1e-7: continue
            x0=max(0,int(math.floor(min(ax,bx,cx2)))); x1=min(size-1,int(math.ceil(max(ax,bx,cx2))))
            y0=max(0,int(math.floor(min(ay,by,cy2)))); y1=min(size-1,int(math.ceil(max(ay,by,cy2))))
            if x1<x0 or y1<y0: continue
            yy,xx=np.mgrid[y0:y1+1,x0:x1+1]; px=xx+.5; py=yy+.5
            wa=((bx-px)*(cy2-py)-(by-py)*(cx2-px))/area
            wb=((cx2-px)*(ay-py)-(cy2-py)*(ax-px))/area; wc=1-wa-wb
            mask=(wa>=-1e-5)&(wb>=-1e-5)&(wc>=-1e-5)
            zz=wa*z[ia]+wb*z[ib]+wc*z[ic]; old=depth[y0:y1+1,x0:x1+1]; mask&=zz>old
            if not mask.any(): continue
            u=np.clip(wa*v['u'][ia]+wb*v['u'][ib]+wc*v['u'][ic],0,1)
            vv=np.clip(wa*v['v'][ia]+wb*v['v'][ib]+wc*v['v'][ic],0,1)
            tx=np.rint(u*(tw-1)).astype(int); ty=np.rint((1-vv)*(th-1)).astype(int); sample=tex[ty,tx]
            mask&=sample[:,:,3]>8
            old[mask]=zz[mask]; region=image[y0:y1+1,x0:x1+1]; region[mask]=sample[mask]
    return Image.fromarray(image,'RGBA')

def main():
    ap=argparse.ArgumentParser(); ap.add_argument('--project',type=Path,default=Path(__file__).resolve().parents[1]); ap.add_argument('--size',type=int,default=256); ns=ap.parse_args()
    project=ns.project; original=project/'assets/original'; compress=original/'game/data/compress'; manifest=json.loads((project/'assets/data/game-data.json').read_text())
    output=project/'assets/generated/thumpies'; output.mkdir(parents=True,exist_ok=True); metadata={}
    for item in manifest['thumpies']:
        geometries=decode(compress/item['model']); portrait=render(geometries,original,ns.size,0.0); dest=output/f"{item['id']:02d}-{item['name'].lower()}.png"; portrait.save(dest,optimize=True)
        metadata[str(item['id'])]={'portrait':str(dest.relative_to(project)).replace('\\','/'),'geometries':len(geometries),'vertices':sum(len(g['vertices']) for g in geometries),'triangles':sum(len(g['faces']) for g in geometries),'nativeModel':item['model']}
        print(f"{item['name']:12s} {metadata[str(item['id'])]['vertices']:5d} vertices {metadata[str(item['id'])]['triangles']:5d} triangles -> {dest}")
    (project/'assets/data/model-manifest.json').write_text(json.dumps(metadata,indent=2)+'\n')
if __name__=='__main__': main()
