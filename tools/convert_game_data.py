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
def i16(value):return value-65536 if value&0x8000 else value
def parse_ball_file(name):
 r=Reader(BIN/name);packed=r.u32();ball_count=r.u32();balls=[]
 for _ in range(ball_count):
  ball_id=r.u32();sound=r.string();phrase_count=r.u32();phrases=[]
  for __ in range(phrase_count):
   packed_fields=struct.unpack('<10H',r.take(20));sound_slots=[r.string() for ___ in range(8)];tail=r.u32()
   phrases.append({'phrase':i16(packed_fields[0]),'targets':[i16(v) for v in packed_fields[1:9]],'unknown':i16(packed_fields[9]),'sounds':sound_slots,'tail':tail})
  r.pos=(r.pos+3)&~3;balls.append({'id':ball_id,'sound':sound,'phrases':phrases})
 r.pos=(r.pos+3)&~3;phrase_data=[]
 for phrase_index in range(r.u32()):
  packed_id=r.u32();key_count=r.u32();keys=[]
  for __ in range(key_count):
   key=r.u32();keys.append([i16(key&0xffff),i16(key>>16)])
  r.pos=(r.pos+3)&~3;phrase_data.append({'index':phrase_index,'nativeLow':i16(packed_id&0xffff),'durationMs':i16(packed_id>>16),'keys':keys})
 if r.pos!=len(r.data):raise ValueError(f'{name}: trailing bytes at {r.pos}/{len(r.data)}')
 return {'width':packed&0xffff,'height':packed>>16,'balls':balls,'phraseData':phrase_data,'rawBytes':len(r.data)}
def parse_phase(name):
 authored=parse_ball_file(name);sounds=[value for value in strings_in(BIN/name) if value.lower().endswith(('.wav','.mp3'))]
 return {'file':name,'width':authored['width'],'height':authored['height'],'balls':len(authored['balls']),'sounds':sounds,'authored':authored,'rawBytes':len((BIN/name).read_bytes())}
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
 r=Reader(BIN/'thumpies.bin');count=r.u32();names=['Cat','Flippy','FurFace','Ghost','GreenTeeth','Nerdy','NoObie','Owl','Punk','Shark','Spike','Boar','Rhootz','AnyankaFai','Baby','Yuckles','Chomph','Kerr','Izit'];result=[]
 for index in range(count):
  thumpie_id=r.u32();model=r.string();native_value=r.u32();requirements=[]
  for _ in range(r.u32()):requirements.append({'color':['blue','green','red'][r.u32()],'count':r.u32()})
  stem=model.replace('.bin','').replace('_detailed01','').replace('01','');aliases={'flippy':'flippy_bigger01','furface':'furface_bigger01','ghost':'ghost_bigger01','greenteeth':'greenteeth_bigger01','noobie':'noobie_bigger01','owl':'owl_bigger01','punk':'punkhead','shark':'shark_bigger01','rhootz':'rhootz_bigger01','anyankafai':'anyankafai01','baby':'baby_bigger01','yuckles':'yuckles_bigger01','chomph':'chomph_bigger01','kerr':'kerr_bigger01','izit':'izit_bigger01'};stem=aliases.get(stem,stem);candidates=list((ROOT/'assets/original/game/data/images/textures/models/balls').glob(stem+'*.png'));texture='assets/original/game/data/images/textures/models/balls/'+candidates[0].name if candidates else ''
  portrait_name=f'{index:02d}-{names[index].lower()}.png'
  result.append({'id':thumpie_id,'name':names[index],'model':model,'modelUrl':f'assets/original/game/data/compress/{model}','texture':texture,'portrait':f'assets/generated/thumpies/{portrait_name}','nativeValue':native_value,'requirements':requirements})
 if r.pos!=len(r.data):raise ValueError(f'thumpies.bin trailing bytes at {r.pos}/{len(r.data)}')
 return result
def parse_sprite_manifest(name):
 r=Reader(BIN/name);sprites={}
 for _ in range(r.u32()):
  sprite_id=r.u32();sprite_name=r.string();x,y,w,h=struct.unpack('<4H',r.take(8));sprites[sprite_name]={'id':sprite_id,'x':x,'y':y,'width':w,'height':h}
 if r.pos!=len(r.data):raise ValueError(f'{name}: trailing bytes')
 return sprites
def parse_level_map():
 data=(BIN/'menu_tree.bin').read_bytes();points=[]
 for match in re.finditer(rb'sigil_(?:[0-9]+)\x00',data):
  pos=(match.end()+3)&~3;path_len=struct.unpack_from('<I',data,pos+4)[0];record=(pos+8+path_len+3)&~3;_,x,y,*_=struct.unpack_from('<12i',data,record);points.append({'nativeName':match.group()[:-1].decode(),'x':x,'y':y})
 markers=['03','04','07','09','06','10','12','13','16','17','11','20','24','25','14','19','21']
 for point,marker in zip(points,markers):point['marker']=f'assets/original/game/data/images/menus/level_selection/marker_thumpies{marker}.png'
 return {'width':1024,'height':1024,'background':'assets/original/game/data/images/menus/level_selection/tree.png','points':points}
levels=parse_levels();layouts={}
for level in levels:
 for phase in level['phases']:
  if phase['layout'] not in layouts:layouts[phase['layout']]=parse_layout(phase['layout'])
payload={'levels':levels,'layouts':layouts,'thumpies':parse_thumpies(),'levelMap':parse_level_map(),'hudSprites':parse_sprite_manifest('hud_elements.bin'),'stats':{'levelCount':len(levels),'phaseCount':sum(len(level['phases']) for level in levels),'layoutCount':len(layouts)}}
(ROOT/'assets/data/game-data.json').write_text(json.dumps(payload,separators=(',',':')))
print(payload['stats'],'thumpies',len(payload['thumpies']))
