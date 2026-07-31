# Thumpies 1.4 — Browser Preservation Port

A separate browser preservation project for Big Blue Bubble's original 2010 rhythm game.

- Play: https://tonygamer1515.github.io/thumpies-classic-web/
- Repository: https://github.com/tonygamer1515/thumpies-classic-web

## Exact source

- Archive item: https://archive.org/details/big-blue-bubble-ipa
- IPA: `Thumpies-(com.bigbluebubble.Thumpies)-1.4-(iOS_3.1)-12e55d520d2fa9e469c5b9b7a97e5ced.ipa`
- Size: 77,489,004 bytes
- SHA-1: `cb2f7ebfcde3880974047ae02d86750f22b08b17`
- MD5: `12e55d520d2fa9e469c5b9b7a97e5ced`
- Bundle/version: `com.bigbluebubble.Thumpies`, 1.4, minimum iOS 3.1
- Universal ARMv6/ARMv7; both slices are already decrypted (`cryptid 0`)

The 157 MB `Thumpies XL 1.0` iPad build is reserved for later multiplayer/high-resolution comparison. This repository targets classic iPhone 1.4 first.

## Recovered and translated

- All 17 original levels and 100 used phase files
- All 17 original layout definitions and every authored landing target
- All 19 original Thumpie meshes, UVs, triangle lists and texture atlases
- Native WebGL model rendering directly from the original model BIN files
- 3,241 authored ball keyframes, including 1,761 visible landing events
- 2,103 authored sound-slot events and the original per-note WAV files
- Exact phase phrase durations, target slots and sound choices—no audio-onset approximation
- Original level tree coordinates, marker images and level title art
- Original target/pad sprite atlas and exact sprite rectangles
- Original title music, all 17 jukebox songs, sound effects and phase samples
- Original app icons, backgrounds, particles, help pages, menu art and fonts
- Exact three-colour butterfly requirements from `thumpies.bin`

## Playable systems

- Original 1.4 title background, logo, looping menu music and menu button art
- Authored Adventure tree with all 17 markers in their native 1024×1024 positions
- Exact level backgrounds, native target sprites and native 3D Thumpie models
- Authored phase timing, routes and note-sample selection
- Perfect/Great/Good/Miss timing, score, combo, electric mode and Thump-o-Meter
- Phase/level progression, butterfly collection, exact character requirements and browser save
- Jukebox, native-model character collection, original help pages and app icons
- Mouse/touch input, pause/retry/next and responsive 480×320 landscape presentation

## Current preservation boundary

The original static model geometry and UVs are decoded exactly. Thumpie travel currently interpolates the recovered target/time keyframes with a reconstructed parabolic gravity arc and tumble/squash transform; the remaining task is matching the native `Ball` gravity solver constants frame-for-frame. Some original AE menu transitions, particles, doors/cogs, difficulty tuning and butterfly placement logic also remain to be translated. These reconstructed portions are not described as exact.

## Validate and run

```bash
python3 tools/validate_port.py
python3 -m http.server 8080
```
