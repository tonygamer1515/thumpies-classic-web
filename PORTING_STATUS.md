# Porting status

## Completed source recovery

- Exact 1.4 IPA found and checksummed.
- Bundle/version/device metadata verified.
- Both native architectures confirmed decrypted.
- `levels.bin` decoded losslessly: 17 levels, 100 phases, difficulty records, title keys and title images.
- All 17 `layout_*.bin` files decoded into background paths and target positions/types.
- Every phase BIN indexed for dimensions, ball count and original WAV references.
- `thumpies.bin` indexed into all 19 character/model records.
- Original PNG and audio assets preserved selectively under `assets/original/`.

## Playable systems

- Title, Adventure level selection, Jukebox, Thumpie collection and help screens.
- Original backgrounds and layouts.
- Full-song decoding and deterministic onset extraction.
- Bouncing timing targets, scoring windows, misses, meter, phase completion, combo and electric mode.
- Level/phase progression, butterfly unlocks, star ratings and local persistence.
- Pointer/touch input, pause/retry/next and service-worker caching.

## Next binary translation work

1. Complete exact `ballsData`, `ballData`, `ballPhraseData`, `ballPhraseID` and `ballKeyFrameData` decoding.
2. Replace onset-derived events with every authored bounce position, phrase, note sample and gravity keyframe.
3. Decode the 19 3D Thumpie model BINs and reproduce their geometry/animation instead of the current texture-sphere representation.
4. Decode original butterflies, doors, cogs, menu animation and particle BINs.
5. Restore exact difficulty modifiers, butterfly placements and unlock thresholds.
6. Add the 1.4 Jukebox composition controls and compare the iPad XL multiplayer build.
7. Run full regression across all 100 phases and all difficulty modes.
