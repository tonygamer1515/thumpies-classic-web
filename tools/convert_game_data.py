#!/usr/bin/env python3
"""Decode the Thumpies 1.4 level, layout, phase and character manifests."""
from pathlib import Path
import json,re,struct
ROOT=Path(__file__).resolve().parents[1]
BIN=ROOT/'assets/original/game/data/compress'
class Reader:
 def __init__(self,path):self.data=Path(path).read_bytes();self.pos=0
 def take(self,n):
  if self.pos+n>len(self.data):raise EOFError((self.pos,n,len(self.data)))
  v=self.data[self.pos:self.pos+n];self.pos+=n;return v
 def u32(self):return struct.unpack('<I',self.take(4))[0]
 def string(self):
  n=self.u32();raw=self.take(n);self.pos+=(-n)%4
  return raw.rstrip(b'\0').decode('utf-8',errors='replace')
def pair(value):
 a,b=value&0xffff,value>>16
 return [a-65536 if a&0x8000 else a,b-65536 if b&0x8000 else b]
def parse_layout(name):
 r=Reader(BIN/name);images=[r.string() for _ in range(3)];count=r.u32();targets=[]
 for _ in range(count):
  position=pair(r.u32());size=pair(r.u32());offset=pair(r.u32());flags=r.u32();kind=r.u32();targets.append({'kind':kind,'x':position[0],'y':position[1],'width':size[0],'height':size[1],'offsetX':offset[0],'offsetY':offset[1],'flags':flags})
 if r.pos!=len(r.data):raise ValueError(f'{name}: trailing bytes')
 return {'images':[f'assets/original/{path}.png' for path in images],'targets':targets}
def strings_in(path):
 data=Path(path).read_bytes();found=[]
 for offset in range(0,len(data)-4,4):
  length=struct.unpack_from('<I',data,offset)[0]
  if 4<length<160 and offset+4+length<=len(data):
   raw=data[offset+4:offset+4+length]
   if raw[-1:]==b'\0' and all(byte==0 or 32<=byte<127 for byte in raw):found.append(raw.rstrip(b'\0').decode())
 return list(dict.fromkeys(found))
def parse_phase(name):
 data=(BIN/name).read_bytes();packed,balls=struct.unpack_from('<II',data,0);sounds=[value for value in strings_in(BIN/name) if value.lower().endswith(('.wav','.mp3'))]
 return {'file':name,'width':packed&0xffff,'height':packed>>16,'balls':balls,'sounds':sounds,'rawBytes':len(data)}
def parse_levels():
 r=Reader(BIN/'levels.bin');levels=[]
 for number in range(1,r.u32()+1):
  phases=[]
  for _ in range(r.u32()):
   phase_index=r.u32();layout=r.string();ball=r.string();phases.append({'index':phase_index,'layout':layout,'ball':ball,**parse_phase(ball)})
  modes=[]
  for _ in range(r.u32()):modes.append({'id':r.u32(),'value1':r.u32(),'value2':r.u32(),'flags':r.u32()})
  title=r.string();title_image=r.string();song_match=re.search(r'song(\d+)_',phases[0]['ball']);song=int(song_match.group(1))
  levels.append({'number':number,'song':song,'titleKey':title,'titleImage':f'assets/original/game/data/images/{title_image}','jukebox':f'assets/original/game/data/audio/music/jukebox/song{song}.mp3','phases':phases,'modes':modes})
 if r.pos!=len(r.data):raise ValueError('levels.bin trailing bytes')
 return levels
def parse_thumpies():
 data=(BIN/'thumpies.bin').read_bytes();count=struct.unpack_from('<I',data,0)[0];starts=[]
 for index in range(count):
  for offset in range(4,len(data)-8,4):
   if struct.unpack_from('<I',data,offset)[0]!=index:continue
   length=struct.unpack_from('<I',data,offset+4)[0]
   if not 5<length<40 or offset+8+length>len(data):continue
   raw=data[offset+8:offset+8+length]
   if raw[-1:]==b'\0' and all(byte==0 or 32<=byte<127 for byte in raw):starts.append((offset,raw.rstrip(b'\0').decode()));break
 names=['Cat','Flippy','FurFace','Ghost','GreenTeeth','Nerdy','NoObie','Owl','Punk','Shark','Spike','Boar','Rhootz','AnyankaFai','Baby','Yuckles','Chomph','Kerr','Izit']
 result=[]
 for index,(offset,model) in enumerate(starts):
  next_offset=starts[index+1][0] if index+1<len(starts) else len(data);record=data[offset:next_offset];stem=model.replace('.bin','').replace('_detailed01','').replace('01','');aliases={'flippy':'flippy_bigger01','furface':'furface_bigger01','ghost':'ghost_bigger01','greenteeth':'greenteeth_bigger01','noobie':'noobie_bigger01','owl':'owl_bigger01','punk':'punkhead','shark':'shark_bigger01','rhootz':'rhootz_bigger01','anyankafai':'anyankafai01','baby':'baby_bigger01','yuckles':'yuckles_bigger01','chomph':'chomph_bigger01','kerr':'kerr_bigger01','izit':'izit_bigger01'};stem=aliases.get(stem,stem);candidates=list((ROOT/'assets/original/game/data/images/textures/models/balls').glob(stem+'*.png'))
  texture='assets/original/game/data/images/textures/models/balls/'+candidates[0].name if candidates else ''
  result.append({'id':index,'name':names[index],'model':model,'texture':texture,'unlockButterflies':index*25,'raw':record.hex()})
 return result
levels=parse_levels();layouts={}
for level in levels:
 for phase in level['phases']:
  if phase['layout'] not in layouts:layouts[phase['layout']]=parse_layout(phase['layout'])
payload={'levels':levels,'layouts':layouts,'thumpies':parse_thumpies(),'stats':{'levelCount':len(levels),'phaseCount':sum(len(level['phases']) for level in levels),'layoutCount':len(layouts)}}
(ROOT/'assets/data/game-data.json').write_text(json.dumps(payload,separators=(',',':')))
print(payload['stats'],'thumpies',len(payload['thumpies']))
