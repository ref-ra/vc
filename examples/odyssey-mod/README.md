# Odyssey — cinematic Earth-to-Moon flight

Player instructions: [HOW-TO-PLAY.md](HOW-TO-PLAY.md). Separate third example, independent of Pocket Realms and Nexus. Download its ZIP in Mods, import and explicitly approve it. Package mod.json at ZIP root. No external assets, new runtime dependencies, worker pools, item-registry writes or terrain modifications.

- main.js: owned persistent pad rocket, safe placement, boarding proximity, mission state, UI, freeze/restore patches, lifecycle and discoverable `odyssey:mission` author/debug system.
- lib/timeline.js: deterministic countdown/flight chapter data, acceleration, atmosphere, telemetry and compressed route. Flight timeline is not saved.
- lib/rocket.js: original staged rocket, emissive trim, exhaust shader and deployable upper-stage panels.
- lib/planets.js: original Canvas geographic silhouettes, ocean/land/polar artwork, city night lights, cloud layers, sunlit terminator/rim atmosphere, cratered Moon and seeded stars. No exact-world-seed Earth mapping is claimed.
- lib/visuals.js: initial real-world launch camera, cloud-covered scene handoff, space choreography, stage separation, bounded particles, cockpit/director/Earth cameras. Uses one renderer with no extra render targets or persistent GPU postprocess pipeline. Every render restores target, viewport, scissor/test, clear color/alpha, autoClear and native visibility in finally.
- lib/audio.js: bounded gesture-unlocked engine noise/cabin tone/countdown beeps through the game's effects bus; owns and disconnects its nodes, never closes the shared AudioContext.

The authoritative player remains in the real world. Conditional scoped patches suspend native simulation/actions while seated and replace Graphics.render only for the cutscene; ordinary game rendering remains unchanged otherwise. Pause/hidden pages stop progression. Stop/start/unload/render errors unwind the ride. Saves preserve the stationary owned rocket and actual player, never cinematic coordinates or orbital state. Disable other conflicting trusted mods before use. This is a stylized cinematic, not multiplayer authority, actual celestial simulation, Moon exploration, or a production AAA title.
