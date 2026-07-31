#!/usr/bin/env python3
"""Static regression for all recovered Thumpies 1.4 levels, phrases, layouts and models."""
from pathlib import Path
import json,sys
ROOT=Path(__file__).resolve().parents[1]
D=json.loads((ROOT/'assets/data/game-data.json').read_text())
errors=[];events=visible=notes=0;used_phases=0
asset=lambda p:ROOT/p
for level in D['levels']:
 for key in ['titleImage','jukebox']:
  if not asset(level[key]).is_file():errors.append(f"level {level['number']} missing {level[key]}")
 for phase in level['phases']:
  used_phases+=1;layout=D['layouts'][phase['layout']];phrase_data=phase['authored']['phraseData']
  if not asset('assets/original/game/data/compress/'+phase['file']).is_file():errors.append(f"missing {phase['file']}")
  for image in layout['images']:
   if not asset(image).is_file():errors.append(f'missing {image}')
  for ball in phase['authored']['balls']:
   for ref in ball['phrases']:
    if not 0<=ref['phrase']<len(phrase_data):errors.append(f"{phase['file']}: missing phrase index {ref['phrase']}");continue
    phrase=phrase_data[ref['phrase']]
    if phrase['durationMs']<=0:errors.append(f"{phase['file']}: nonpositive duration")
    for offset,slot in phrase['keys']:
     events+=1
     if not 0<=slot<8:errors.append(f"{phase['file']}: slot {slot}");continue
     target=ref['targets'][slot]
     if target>=len(layout['targets']):errors.append(f"{phase['file']}: target {target}/{len(layout['targets'])}")
     elif target>=0 and layout['targets'][target]['flags']==0 and layout['targets'][target]['x']>=0:visible+=1
     sound=ref['sounds'][slot]
     if sound:
      notes+=1
      if not asset('assets/original/game/data/audio/'+sound).is_file():errors.append(f"{phase['file']}: missing {sound}")
for t in D['thumpies']:
 for key in ['modelUrl','texture','portrait']:
  if not asset(t[key]).is_file():errors.append(f"{t['name']}: missing {t[key]}")
for p in D['levelMap']['points']:
 if not asset(p['marker']).is_file():errors.append(f"missing marker {p['marker']}")
summary={'levels':len(D['levels']),'phases':used_phases,'layouts':len(D['layouts']),'nativeModels':len(D['thumpies']),'authoredKeyframes':events,'visibleLandingEvents':visible,'authoredSoundEvents':notes,'errors':errors}
print(json.dumps(summary,indent=2));sys.exit(bool(errors))
