# Porting status

## Exact source recovery

- Verified classic 1.4 IPA, metadata, checksums and decrypted ARMv6/ARMv7 executable.
- Preserved the complete original game-data image set, all 557 recovered audio files, particle definitions, text tables, app icons and custom BIN resources needed by the browser build.
- Losslessly decoded `levels.bin`: 17 levels and 100 used phases.
- Losslessly decoded all 17 used `layout_*.bin` files.
- Decoded the native level-tree marker coordinates from `menu_tree.bin`.
- Decoded all 19 `thumpieEntry` records and their exact blue/green/red butterfly requirements.

## Native model translation

Reverse engineering of these executable readers is complete:

- `rootGeometryData::read`
- `GeometryData::read`
- `GroupData::read`

The browser now reads each original model BIN directly:

- Padded source texture path
- Geometry flags
- 24-byte vertices: XYZ, UV and packed colour
- 12-byte triangle faces
- Vertex groups

All 19 original meshes and UV maps render in WebGL. Generated collection portraits are offline renders of those same native meshes—not replacement drawings or texture circles.

## Authored rhythm translation

Reverse engineering of these readers/call sites is complete:

- `ballsData::read`
- `ballData::read`
- `ballPhraseID::read`
- `ballPhraseData::read`
- `BallDirector::getNextData`
- `BallDirector::getNextPosition`
- `BallDirector::getActiveSoundID`
- `BallDirector::getSound`

Recovered semantics:

- `ballPhraseID` low 16 bits select the phrase-data array index.
- Each keyframe is two signed 16-bit values: authored millisecond offset and slot ID.
- The slot ID selects both the exact landing target and one of eight exact sound paths.
- The phrase-data high 16 bits provide the phrase duration in milliseconds.

Regression totals across all 100 phases:

```json
{
  "authoredKeyframes": 3241,
  "visibleLandingEvents": 1761,
  "authoredSoundEvents": 2103,
  "errors": []
}
```

The previous full-song onset detector is no longer used for gameplay timing.

## Playable restored presentation

- Original title background, logo and looping `menu_music.mp3`.
- Original app/install icons.
- Original 1024×1024 Adventure tree with all native marker coordinates and art.
- Original song-title images.
- Original sky/background/highlight layers in a non-distorted 480×320 scene.
- Original target sprites cut from `hud_elements.png` using decoded sprite rectangles.
- Original 3D Thumpies, textures, note WAVs, effects and all 17 jukebox songs.
- Original UI/butterfly/lock/pause icons cropped from native sprite atlases.
- Exact coloured-butterfly character requirements.

## Still being translated

1. Match the native `Ball` gravity, velocity, rotation, squash and collision constants frame-for-frame. The target/time sequence is exact; the current arc between those keyframes is reconstructed.
2. Translate the remaining AE menu/sprite animation BINs and transition curves.
3. Reproduce exact butterfly placement/reward generation and all difficulty modifiers.
4. Restore native door/cog animation, electric-ball geometry behaviour and every particle emitter definition.
5. Compare classic 1.4 with Thumpies XL without replacing classic data.
6. Run live browser playthrough automation through all 100 phases in addition to the passing static validator.
