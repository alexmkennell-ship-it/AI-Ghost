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

### Original Raspberry Pi voice migration (December 21)
The public web Bob now has a portable, sanitized version of the original Pi character and Cedar voice profile in `src/voice-profile.js`. The fictional backstory, dry Missouri drawl, concise speech rules and default voice / pitch / speed settings were recovered from the October source, with physical-only limitations updated for the animated 3D body. No hardware-control code, personal configuration, account details, phone-access credentials, or API keys were copied to GitHub. The live Pi was not modified. The defaults are from the original Python code, not the private saved settings file.

Nine original prerecorded Cedar takes were verified against their source PCM SHA-256 hashes and encoded as 24 kHz mono MP3 with playback loudness normalization and no pitch or tempo changes. Three deliveries rotate per phrase. The name and death-history questions match exact normalized triggers (including an addressed "Hey Bob" prefix) before any cloud call. Wake-up uses the original introduction; projection can select the original introduction or death-story recordings among the existing free local stories. The older physical-only "arms on strike" wave takes are archived but deliberately not used as automatic replies to a movement request. All saved playback runs through the existing analyser and independent jaw animation; no new API audio was generated.

For deliberate new conversations, the existing server-side Worker receives the restored persona and requests Cedar first, with the previous Onyx request retained only as a compatibility fallback when the proxy explicitly rejects the voice. No new Worker deployment or paid audio test was performed; the existing backend's live Cedar support and exact realtime acoustic processing are not guaranteed. Projection remains cloud-disabled. Restoring a full Realtime streaming backend like the Pi's is a separate server-side deployment, not a public browser API key.

### iPhone / iPad speaker routing
Apple mobile browsers may switch to the phone receiver/communication audio route when speech recognition and media playback overlap. Bob now requests the Audio Session API's `playback` category whenever he speaks or plays a story (where supported). On iPhone/iPad, the microphone is off by default at wake-up, and a single tap starts one recognition turn without needing the wake phrase. After the final transcript, the recognizer is aborted, its end event awaited, and playback category restored before speech; an extra short delay allows the device route to settle. Recognition does not restart automatically on Apple mobile. Desktop/non-Apple browsers keep the opt-in hands-free behavior after the introduction. Projection still has no microphone or cloud requests. Bluetooth/headphone selections and physical speaker routing ultimately remain controlled by iOS; tests mock the category and recognition lifecycle and do not certify actual iPhone hardware.

### v1.1.0 — steady speech lighting
The version is displayed on the wake screen, the normal HUD and the transient
projection controls. Projection remains free of labels when controls hide.
The old audio-reactive ghost point light, rim shader, floor ring and glow caused
syllable-by-syllable flashes; they now use steady idle values. The audio meter
still drives the independent jaw and subtle head motion. The campfire, lantern
and explicit weather events are unchanged. Camera framing no longer responds to
the voice meter. The package version and cache-busted release script URLs agree.

### v1.2.0 — possession wardrobe and wildlife
Use **Spirits** to summon Captain Mercer, Dr. Ashcroft, Miss Addie, or Silas Vane, or bring Bob back. Automatic visitors can be turned off in that menu. Bob walks to the wardrobe trunk, opens it, rummages, walks off-screen, changes costume entirely outside the camera envelope, and returns. The trunk can be mapped in Animation Studio. If a saved layout blocks a safe route, the possession is skipped. The character voices and personality accents are locally interpreted from the legacy spirit profiles; no new paid speech is generated for an idle possession. Local voice availability varies by device. Deliberate chat still uses the existing worker and its voice capabilities have not been retested against live paid services.

The cabin and saddled horse are background scenery. The chicken uses its original walk and peck animation during alternating wildlife events. The horse is parked in its first animation pose for now rather than playing a moving gait on the spot. All three GLBs are checksum-verified, same-origin assets with no runtime Sketchfab or AI dependency. Optional asset errors fall back to the existing campsite and desert animal. See [asset credits and terms](ASSET_CREDITS.md), including the chicken's noncommercial-only license.

Run `BOB_CHROMIUM=/path/to/chromium python tests/possession_browser.py` and `BOB_CHROMIUM=/path/to/chromium python tests/extras_browser.py` for the wardrobe and wildlife smoke tests. `?projection=1&manual=1&spirit=mercer` starts a wardrobe demo, and `?projection=1&manual=1&activity=wildlife` starts a chicken demo.

## v1.3.0: The frontier district and local activity audio
The optional frontier pack adds a background town with eight buildings, two parked vehicles, a mine, a sandstone arch, and smaller gear. The new integrated models are independently sized, and the town uses static collision bounds; no interior or vehicle-driving behavior is implied. The imported saddle and stand, rolled bedroll and rolling tumbleweed replace their previous visuals without changing Studio layouts. If the new pack is unavailable, the v1.2.1 campsite still boots. Rebuild the derived pack using `scripts/build_frontier_pack.py` and the CC0 archive saved separately.

With projection sound enabled, a local fire crackle fades as Bob walks away from the fire, based on his location and the fire's heat. It uses a separate audio path from the jaw analyser and plays no network audio. Seven daily activity contexts per spirit have two locally generated prerecorded lines (70 original lines total). They rotate without repeating immediately, play through the same speech analyser without changing the routine's body animation, and are cut off when the activity ends or sound is muted. These are temporary offline libflite interpretations, not the exact cloud voice presets; existing original Cedar takes are untouched. Rebuild the bank with `python scripts/build_world_dialogue.py`. No paid calls are made by ambient sound or dialogue.

## v1.3.1: Recorded idle and possession speech
All 70 existing normal-mode idle/arrival/return/filler phrases (including each persona’s arrival and short wake/sleep lines) now have their own bundled local audio cues, so a missing Safari speech-synthesis voice does not silence them. Existing Cedar takes are unchanged. Activity lines can finish before Bob leaves the interaction, including the short wake-up routine. Projection stories honor mute, and pending playback is cancelled when sound is disabled. Regenerate the idle bank with `python scripts/build_idle_dialogue.py`. Live cloud chat still uses the existing voice path.

## v1.4.0: Fitted character wardrobes

Four distinct downloaded, licensed outfits have been fitted and skin-weighted in Blender. Each costume reuses the live skeleton and its existing walk, sitting, reaching, speech, jaw, and possession animations. The old cowboy clothing is selectively masked only while a spirit is present and restored exactly on Bob's return. Original hats, lower boots and male trousers are reused; Miss Addie has a weighted ankle-length gown. The clothing pack is loaded from local files with a checksum and falls back to the former wardrobe if the download fails. It adds no audio calls or AI charges. This is skeletal clothing deformation rather than cloth simulation, so extreme seated/reaching poses may have minor fabric intersections.

Rebuild with `blender -b -t 4 --python scripts/build_fitted_wardrobe.py` (source GLBs in `../asset-work/wardrobe/`). See ASSET_CREDITS.md for attribution and changes.

## v1.4.2 — permanent character voice library

All 70 world activity lines and 70 idle/arrival/filler lines have been recorded once using the user-approved five character profiles with the OpenAI speech model. These are original fictional lines, AI-generated with voice, speed, and delivery instructions, not voice clones. The two nearly silent “Hmm…” fillers for Bob and Silas remain intentionally silent at the operator's request; no extra paid retries were made. The other 138 clips passed audio decoding, duration, and peak checks. The saved MP3 banks retain the complete text index and use the existing analyser-driven jaw and local playback; projection makes no paid speech requests. The original Cedar introduction/death takes, offline story set, costumes, scenery, and hardware controls are unchanged. The six longer offline synthetic stories were not part of this recording batch.

The Cloudflare backend in `backend/worker.js` forwards voice, speed and delivery instructions, validates request inputs, and preserves the existing chat/model routes. The API key remains a Cloudflare runtime secret and is not present in the repository. The temporary recording endpoint is closed after export; its five approved samples remain available read-only. The legacy live chat and live TTS routes remain compatible with the existing clients and are outside the one-time recording cap. Live conversations can incur API charges.

## v1.4.3 — Cedar bedtime stories

The six existing campfire stories (horse, creek, bones, lantern, coyote and coffee) now use the approved Bob Cedar voice and original delivery instructions. Six one-time AI speech requests succeeded, with no retries. MP3s were verified against the recording export hashes, decoded, gain-normalized and bundled at 24 kHz mono/64 kbps. The text, IDs and story rotation are unchanged; updated durations and checksums appear in the story manifest. Playback uses the existing local jaw-analyser pipeline, with a versioned recording URL to avoid stale cached voices. The one-time story recording route is permanently closed (HTTP 410). No changes were made to the previous 140 character recordings, ambience, costumes, scenery or hardware controls. Live chat may still incur API costs.

## v1.4.4 — bounded live conversations

The Worker now checks the exact approved browser origin for live chat and live TTS, uses origin-specific CORS for the paid routes, and shares a 15-request/minute per-IP Cloudflare rate limiter between them. The limiter fails closed with 503 if it is missing or unavailable. It rejects oversized JSON bodies (64 KiB), visitor messages (1,000 characters), personas (4,000), and TTS text (1,200). The legacy packed-persona browser contract is unpacked with the same limits. Free model, health, voice sample and prerecorded audio routes remain available. Both temporary recording routes remain closed.

Live chat uses the selected character as the system message, up to eight preceding conversation messages (four typical exchanges), and up to 250 reply tokens; failed replies are not stored in memory. Memory is only in the active browser session and is cleared on possession changes or reload. A failed chat does not trigger a second paid TTS call. Existing prerecorded playback and projection do not use the paid routes.

The API key remains in Cloudflare. Origin checks stop unauthorized browsers but are not authentication: non-browser clients can spoof an Origin header, and Cloudflare's IP throttling is approximate and per location. A dedicated API-key hard spending cap or authenticated access is needed for a stronger financial safeguard. Native Pi callers that send no Origin are intentionally rejected; no Pi files were changed.

## v1.4.5 preview — outfit fit and articulated hands

Wardrobe tubes now reach the wrist, forearm masks are computed in the normalized rig's metres, and the dress retains a slim opaque garment beneath the skirt. The sleeves are softly tapered instead of clamped at a single x-coordinate; conservative free-arm clearance remains disabled during authored reaches and seated poses. A content-hash query prevents caching old garment packs. These changes address visible gaps and reduce intersections but do not provide physical cloth simulation.

Bob's original thumb, index and combined middle/ring/little finger chains are preserved. Disconnected hand bone pieces are rigid-weighted so they do not stretch; procedural local rotations add modest grips for coffee, lanterns and trunk rummaging and open fingers by the fire, releasing back to the source animation. Five distinct regional speech directions are strengthened for live speech. Existing recorded files are unchanged.

## v1.4.6 — collision pass

The covered wagon now sits to the right of the cabin, and the town, parked stagecoach, boardwalk, campsite furniture and nearby cacti/gear have been spaced using the shipped models' bounds. Navigation uses a wider 22 cm buffer around solid objects and checks each walking segment again before movement; blocked routes are replanned or stopped. Only the designated seat is excluded during sit/stand transitions. Naps use a clear lying-body envelope instead of dropping beside the chair. New Studio layouts warn about overlapping solid footprints; existing customized maps remain supported. Wildlife and tumbleweed choose a clear lane when beginning a pass.

The fitted characters receive a small seated arm-to-thigh clearance correction outside Studio. Authored occupied hands are not moved away from the coffee mug or fire reach. These safeguards use model bounds and bone-based approximations, not a rigid-body or cloth physics simulation; individual mesh intersections and moving-animal encounters may still need adjustment. Voice recordings, paid routes and the Pi backend are unchanged.

## v1.4.7 — motion and campsite life

The rocker is scaled to 94% and its two front uprights are gently reshaped
for leg clearance. The default coffee mark is 18 cm forward of the chair
root, and a 55 cm front approach is reserved for the custom 2.1-second
sit/stand clips. The runtime generates those clips on the normalized rig
using two-bone leg/arm solves, fixed ankle targets, and an eased lowering
trajectory. The original coat tails fold forward over the lap using an
animated morph target without dropping garment triangles. Existing Studio
layouts/pose edits remain stored; a blocked chair approach is skipped.
A protected path and default outfit geometry reduce intersections, not full
mesh physics. Minor trousers-to-seat contact and some transitional leather
contact remained in offline BVH checks; custom clothes and authored reaches
still require visual review.

Naps now use a 3.8-second kneeling/lowering/side-roll bridge and a
3.6-second reverse rise, not an immediate transition to the lying source
pose. The nap preview includes both bridges. The nap keep-out envelope
includes the extended legs of the intermediate ground-seated pose.
The existing Mixamo clips remain anchors; the new bridges and 14-second
camp idle are generated locally on the real skeleton. Bob scans his
surroundings, shifts his upper body and fidgets near his belt; the projection
director schedules activities more often. Walking eases near waypoints.

The horse remains in its registered background location but is no longer
frozen: independently animated neck, head, ears and tail create an
at-rest motion loop without stationary gait or hoof sliding. The chicken
becomes a permanent roaming/pecking projection resident when a clear lane
is available rather than disappearing once the wildlife reaction ends.
It pauses or turns when a prop or Bob blocks its next steps. The chicken is
hidden when leaving projection, and a wildlife reaction can still feature
the rabbit. No new network or paid speech paths were introduced.

Run `npm test` for the exact shipped rig's planted-foot trajectories,
nap bridges, original coat fold restoration, idle movement and animal
articulation. `tests/motion_browser.py` verifies the new runtime phases
and local-only traffic with Chromium; `tests/chair_browser.py` verifies
the complete coffee route. This release was checked using offline Blender
renders and triangle intersections; a live WebGL browser check remains
pending on a browser-capable environment.

## v1.4.8 draft — character prop verification and voice tone
- Nine spirit-only routines use the actual normalized rig and fitted wardrobe; four new idle styles plus Bob's camp idle are generated locally. Real wrist and anatomical palm orientation supplement the two-bone arm reach. The horseshoe, coffee pot and spyglass are separated from their decorative source stands; broom and spyglass use closer two-handed reaches. Coin/cards/compass/nuggets sit on the upward palm. In-progress props remain local and are hidden at activity endpoints and projection exit.
- Offline Node/Three rig rehearsal loads the shipped GLBs, tests all nine poses at eleven points including both endpoints, checks wrist reach, floor and held-prop bounds. Blender geometry-only inspection rendered each active routine, reviewed both the initial and revised grip layouts. This is not a texture-complete or interactive browser check; exact finger/cloth and moving-scene mesh intersections remain possible. Browser WebGL verification is pending.
- Live TTS now applies the original spirit semitone pitch in Web Audio and compensates the upstream generation speed so cadence is preserved. Non-Bob thinking fillers no longer use Bob's slang, and a missing visitor's local recording doesn't substitute Bob's take. The completed older prerecorded banks are unchanged; revised accent auditions were separately generated for user approval (five paid samples only). No new automatic paid routes are enabled.

### Voice approval and action-driven dialogue (draft)
- All five approved audition deliveries are now the live speech defaults. Mercer uses the rugged, conversational coastal Massachusetts Echo setting at natural pitch and speed; the four other voices retain their approved settings. Sample-specific pacing notes were generalized for arbitrary lines.
- Every chat persona instructs the spirit to speak as itself, in first person, without referring to itself in third person or outputting stage directions. The persona knows its own routine repertoire but must not claim that an action happened unless actual scene context establishes it. Fixed sleep/wake, idle, return and error phrases use the current spirit, rather than making visitors sound like Bob or repeatedly introduce themselves.
- `src/dialogue-lines.js` is the editable script for the 35 shared character/action pairs and nine exclusive signature actions (two variants each, 88 lines total). Dialogue starts only with the relevant action: once a held prop is visible, after the lantern is restored, after the chair reach begins, or after waking. A signature action waits to release the prop while its dialogue is active. The picker matches the new text to the exact recorded transcript. Unrecorded or rewritten lines display a timed caption until the approved voice recording is available; no mismatched archived audio or paid background speech.
- `node scripts/voice-recording-plan.mjs` prints the complete updated world/idle recording request plan without any API activity. Regenerate the MP3 banks and manifests together only after explicit authorization for paid recording. The legacy offline builders consume the same script and are development-only; they do not reproduce the approved AI voices. Existing audio files, including the archived Cedar story takes, are unchanged.
- Offline regression tests cover owner-only selection, dialogue phase gates, first-person prompting, voice settings, and exact transcript matching. Live WebGL/audible playback verification remains pending.

### Alex's voice lab mix and one-time dialogue recording
The exported tuning is stored in `src/voice-tuning.js` as the authoritative
mix; do not normalize these gains independently or silently replace them with
default voices. All values are relative to the approved voice takes:

| Spirit / voice | Bass dB | Body dB | Presence dB | Treble dB | Pitch offset st | Tempo multiplier | Output dB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Bob / Cedar | +10 | +10 | +10 | -7 | -0.5 | 0.90 | -2 |
| Mercer / Echo | +8.5 | +4 | 0 | -10 | -1 | 0.95 | 0 |
| Ashcroft / Ballad | 0 | 0 | 0 | 0 | 0 | 1.00 | 0 |
| Addie / Coral | 0 | 0 | 0 | 0 | +0.5 | 1.05 | 0 |
| Silas / Verse | +7.5 | +6.5 | +10 | 0 | -1 | 1.00 | 0 |

Bass/treble use 150 Hz/5 kHz shelves; body/presence are 500 Hz/2.7 kHz
peaking bands with Q=1. Offline bank mastering applies additive semitone
shift with formant preservation and independently applies the chosen tempo
multiplier. The gain follows EQ with compression and a -2 dBFS limiter for
headroom. The browser voice lab uses Web Audio compression; the offline
FFmpeg compressor and formant-preserving time stretch approximate the lab's
processing rather than exactly duplicating browser DSP. In live cloud speech
we precompensate the generation speed for Web Audio playback pitch and apply
the same EQ/gain/compression chain, so cadence is targeted but live pitch/timbre
can differ slightly from mastered takes. Native speech-synthesis fallback can
only approximate pitch and speed (not EQ).

The 165 approved requests are recorded once, not generated dynamically
during projection. Run `node scripts/voice-recording-plan.mjs` to produce the
canonical requests; it makes no network calls. Keep the private raw masters,
plan, and per-request receipts for future mix changes. The offline tool
`python scripts/render-tuned-dialogue.py JOB_DIR STAGING_DIR` verifies that
the request script and receipts match the source, processes the raw clips,
validates the decoded segments, and creates both replacement MP3 banks and
the corresponding manifests together. No further speech credit is needed to
adjust EQ, pitch, speed, or gain using these saved raw masters. Update the
manifests and every part as one atomic Git change.

The twelve active original Cedar voice takes/bedtime stories also receive
separate tuned copies, so the source recordings and their provenance are
retained. The player verifies the mixed archive bytes and hash before use.
The original unused wave excuses and thunder ambience remain untouched.


Recording verification: all 165 initial authorized speech requests and one
authorized retry completed at the HTTP level. Both takes of Addie "Hmm…"
were effectively silent (the retry peaked at -90.3 dBFS). Her existing audible
filler was reused and processed with the new mix. Both rejected sources and
receipts are retained privately; the effective plan marks that one take as reused.
No further paid requests were made.
The two final banks contain 88 world and 77 idle audible lines (164 newly
recorded plus one reused). All decoded segments and checksums passed the offline
checks. Full live 3D playback could not be tested because the preview timed out.
