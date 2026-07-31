#!/usr/bin/env python3
"""Crop browser-ready UI icons from the original 1.4 sprite atlases."""
from pathlib import Path
from PIL import Image
import sys
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(Path(__file__).parent))
from convert_game_data import parse_sprite_manifest
OUT=ROOT/'assets/generated/ui';OUT.mkdir(parents=True,exist_ok=True)
for manifest,atlas,names in [
 ('menu_elements_01.bin','assets/original/game/data/images/menus/menu_elements_01.png',['butterfly_blue','butterfly_green','butterfly_red','lockMark','checkMark','xmark','arrow','question_mark']),
 ('hud_elements.bin','assets/original/game/data/images/hud/hud_elements.png',['HUD_PAUSE','HUD_ARROW'])]:
 sprites=parse_sprite_manifest(manifest);image=Image.open(ROOT/atlas).convert('RGBA')
 for name in names:
  r=sprites[name];crop=image.crop((r['x'],r['y'],r['x']+r['width'],r['y']+r['height']));dest=OUT/(name.lower().replace('_','-')+'.png');crop.save(dest,optimize=True);print(dest.relative_to(ROOT))
