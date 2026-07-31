#!/usr/bin/env python3
"""Losslessly decode Thumpies 1.4 ballsData/ballData/phrase structures."""
from __future__ import annotations
import argparse,json,struct
from pathlib import Path

class Reader:
    def __init__(self,path): self.path=Path(path); self.data=self.path.read_bytes(); self.pos=0
    def read(self,n): v=self.data[self.pos:self.pos+n]; self.pos+=n; return v
    def u32(self): return struct.unpack('<I',self.read(4))[0]
    def string(self):
        n=self.u32(); raw=self.read(n); self.pos=(self.pos+3)&~3
        return raw.split(b'\0',1)[0].decode('utf8','replace')
    def align(self): self.pos=(self.pos+3)&~3

def signed16(v): return v-65536 if v&0x8000 else v

def decode(path):
    r=Reader(path); packed=r.u32(); ball_count=r.u32(); balls=[]
    for _ in range(ball_count):
        ball_id=r.u32(); sound=r.string(); phrase_count=r.u32(); phrases=[]
        for __ in range(phrase_count):
            fields=list(struct.unpack('<5I',r.read(20))); strings=[r.string() for ___ in range(8)]; tail=r.u32()
            phrases.append({'fields':fields,'strings':strings,'tail':tail})
        r.align(); balls.append({'id':ball_id,'sound':sound,'phrases':phrases})
    r.align(); phrase_data_count=r.u32(); phrase_data=[]
    for _ in range(phrase_data_count):
        phrase_id=r.u32(); key_count=r.u32(); keys=[]
        for __ in range(key_count):
            packed_key=r.u32(); keys.append({'raw':packed_key,'lo':signed16(packed_key&0xffff),'hi':signed16(packed_key>>16),'bytes':list(struct.pack('<I',packed_key))})
        r.align(); phrase_data.append({'id':phrase_id,'keys':keys})
    if r.pos!=len(r.data): raise ValueError(f'{path}: parsed {r.pos}/{len(r.data)}')
    return {'width':packed&0xffff,'height':packed>>16,'balls':balls,'phraseData':phrase_data,'rawBytes':len(r.data)}

def main():
    ap=argparse.ArgumentParser();ap.add_argument('files',nargs='+',type=Path);ap.add_argument('--compact',action='store_true');ns=ap.parse_args()
    for path in ns.files:
        print(json.dumps({path.name:decode(path)},separators=(',',':') if ns.compact else None,indent=None if ns.compact else 2))
if __name__=='__main__':main()
