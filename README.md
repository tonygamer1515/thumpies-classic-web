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
- Bundle: `com.bigbluebubble.Thumpies`
- Version: 1.4
- Minimum iOS: 3.1
- Universal ARMv6/ARMv7, already decrypted (`cryptid 0`)

The 157 MB `Thumpies XL 1.0` iPad build was also identified, but this repository targets the complete 1.4 classic iPhone release first. XL will be used later to compare multiplayer and high-resolution differences.

## Recovered content

- 17 original levels
- 100 original phases
- 17 binary layout definitions
- 19 Thumpies in the character manifest
- 538 WAV files
- 19 MP3 tracks
- 412 PNG files
- 212 custom binary resources
- Original jukebox, level tree, models, backgrounds, particles, help pages and menus

## Playable first build

- Original title/menu presentation
- All 17 levels and all 100 phases exposed
- Original level title art and three background families
- Original target layouts decoded from every `layout_*.bin`
- Original jukebox MP3 for each level
- Audio-onset driven Thumpie bounce events
- Perfect/Great/Good/Miss timing, score, combo, electric streak multiplier and Thump-o-Meter
- Butterfly collection and character unlocking
- Three-star scores and persistent browser save
- Jukebox, Thumpie collection and original help pages
- Touch/mouse gameplay and responsive landscape layout

The current hit-event reconstruction uses deterministic onset analysis of the shipped full songs while the remaining `ballPhraseData`/`ballKeyFrameData` binary fields are being decoded. Exact note paths and phase references are already preserved in `assets/data/game-data.json`.

## Run locally

```bash
python3 -m http.server 8080
```
