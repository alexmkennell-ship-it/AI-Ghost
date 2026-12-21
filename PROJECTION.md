# Bob's campfire projection prototype
Local development branch; not published.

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
