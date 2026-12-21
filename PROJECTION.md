# Bob's campfire projection prototype
Published on GitHub Pages; use the local commands below for development.

Start with `npm install` and `npm run dev`. Click **Projection mode** after loading; this starts fullscreen where supported. Sound is unlocked by that click. On a direct `?projection=1` launch, use **Enable sound** once to permit playback. Move the pointer to reveal controls, and press Escape to exit.
- `?projection=1&demo=1` uses shorter idle intervals and naps for demonstrations.
- `?projection=1&demo=1&manual=1` disables autonomous scheduling for testing. The console hook `bobProjection.trigger("fire")` (or lantern, wildlife, thunder, tumbleweed, nap, story, quiet) triggers events. `bobProjection.snapshot()` reports the state.
- `?low` turns off expensive shadows/bloom and reduces pixel ratio; `?legacy` loads the old FBX for diagnostics.

Projection uses local weighted event selection, unique queued events, cooldowns, variable hold durations and a shuffled six-story playlist. Walking/posing, reach overlays, props, thunder and wildlife are local. No chat/TTS worker calls are permitted in projection; microphone recognition is disabled. Audio playback reads static MP3 assets (no generated speech on repeat); direct URL startup is silent until sound is enabled. Normal user-initiated conversation can still use the worker. This is a browser-based mode, not an installed offline PWA.

The updated web GLB is a browser copy of the editable Blender rig. Fifteen retargeted clips are embedded in the same GLB; a separate jaw joint is driven by actual audio amplitude (not phoneme-based visemes). Blender procedural shaders are simplified for glTF. The original Blender project remains unchanged. Scripts to rebuild are under scripts/:
- `blender -b --python scripts/export_projection_rig.py -- /path/to/Bob_Graves_Blender.blend`
- `python scripts/record_stories.py` (FFmpeg with libflite required). Six original stories use a temporary local synthetic voice, not paid AI voice.

`npm test` tests scheduling, props, API gating, and the actual exported rig. `npm run build` verifies the Vite build. Optional real-browser smoke test: `BOB_CHROMIUM=/path/to/chromium python tests/projection_browser.py` with Python Playwright installed; it blocks external network destinations and checks walking/sitting, lantern state, nap/wake, sound-driven jaw movement and exit.

## Custom campsite expansion
The 11-prop meter-scale Blender source lives at `art/Bob_Campsite_Props.blend`. The browser loads `models/campsite.glb` once: ~3.9 MiB, 16 embedded texture images, 19 materials, 101,060 triangles. Every prop was modeled and textured locally in Blender using original geometry and procedural color maps. No third-party model service is required. Use `blender -b -t 4 --python scripts/build_campsite.py -- /path/to/preview.png` to regenerate the editable source, preview and bundled GLB. The optional preview can be omitted.

The runtime replaces the fire ring, lantern/post and seat with detailed models while retaining live light, flames, smoke and lantern swing. The rocking chair and crate support a new randomized seated coffee routine; Bob reaches for the mug, the mug follows his actual hand, tilts, spills simulated coffee through his ribs, then returns to the crate. The cup is also a clickable projection trigger. The bedroll, saddle/rack and coffee pot are scenic pieces for future interactions; the chair does not physically rock yet. Arm movements are procedural rather than full finger-grasp or collision-aware animation; visual fit can be refined on the actual projector.

`python tests/campsite_browser.py` exercises the installed prop pack, seated pickup, spill, reset and lantern relighting in real WebGL with external requests blocked.

For direct GitHub Pages deployment, the character GLB is served as two lossless gzip parts. Run `python scripts/pack_projection_model.py` after a new Blender export. The loader reconstructs and checks the original GLB bytes before parsing. Stories use a plain ES module and the same static asset path in both direct Pages and Vite.

## Bob's Animation Studio
Open `?studio=1` or click **Animation Studio** once Bob loads. The editor pauses autonomous routines and uses no cloud requests. Pick a behavior, scrub the interaction timeline (coffee: sip near 3–4 seconds), choose a joint, rotate its local X/Y/Z axes, and add a keyframe. Moving to another moment or saving commits the current adjustment; an unkeyed start/end eases back to the original motion. Offsets are layered on top of the animation; they are not destructive edits to the Blender rig. The eight-second **Custom idle** slot enters the random projection rotation once it has at least one keyframe.

The Campsite tab maps Bob's home/bench/chair/lantern interaction points and movable props. Select an item, tap/drag on the map or edit X/Z/yaw; the seat marks follow their respective props until explicitly overridden. The coffee mug and pot follow the crate, the lamp follows its post. A path preview and save validation reject inaccessible interaction points. Walks route around padded furniture footprints; seating uses a separate short sit/stand transition. This is conservative 2D body clearance, not per-limb physics or a guarantee that arbitrary edited poses never clip.

Save stores the complete versioned configuration in that browser's localStorage. Export/Import JSON transfers it to another device (including a projector) or keeps a backup. No account sync or Blender export is required. Reset restores the default settings. Run `npm test` and `BOB_CHROMIUM=/path/to/chromium python tests/studio_browser.py` for validation.

### Polished coffee and campfire presets
The first hand-directed studio poses are now included in `src/studio-presets.js`. Coffee reaches use eased keyframes, preserve the user's forearm and neck targets, and restore the unmodified pickup grip before the mug is placed back. The campfire correction holds across the randomized duration and eases away before Bob stands. All studio tracks interpolate with a smoothstep curve between keys (without overshooting their angles).

Existing version-1 saves/imports automatically migrate missing tracks and only exact matches to the original hand-directed tracks. Different edits, explicitly deleted tracks, custom animations and furniture positions are preserved. The version-1 format now includes an optional `presetRevision` so a saved/reset/imported new preset is not reapplied later. Reset all restores polished factory poses rather than an uncorrected character. No API calls are used for interpolation or migration.

### Front-entry chair seating
Coffee now uses a front-only chair route: Bob walks around the padded chair footprint, turns to align with its forward axis, plays a slower reversed Walking clip while backing to the front of the seat, then blends into Sitting across only the last 27 cm, synchronized with the animation mixer even at low frame rates. On departure he rises before walking forward out of the chair and routing home. The default chair now faces to the right of the screen and the default crate is 10 cm farther back to create a clear arrival lane. The existing pose tracks and custom campsite layouts remain editable. A blocked chair-front corridor disables the coffee routine instead of permitting side/back clipping. The studio map distinguishes the backstep from the final sit/stand transition. For a single-action demo, use `?projection=1&demo=1&manual=1&activity=coffee`.
