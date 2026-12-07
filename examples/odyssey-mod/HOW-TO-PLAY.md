# ODYSSEY — Moon landing & EVA edition

> **Current launcher:** Import ZIPs in **Packs → Imported**. Select/review them in **Create world → World mods** or **Edit mods** on a saved-world card, then launch/play that world. The older “Mods / Review & enable” wording below describes the legacy runtime inspector, not a global main-menu switch. Imports and remembered approval do not run code on startup. Export map ZIPs for portable worlds; Templates → Create makes copies. Save and leave a world before replacing/deleting its ZIP. Keep providers for saved dimensions/entities; world editing will not silently discard that content.

Odyssey now has a playable Moon: the rocket descends and lands, and you can get out, explore, mine, build, collect samples, save and return to Earth. The flight remains a stylized guided journey, not an accurate orbital simulation.

## Update your existing Odyssey
1. Return to the overworld and export your world/old ZIP as a backup. End an old cinematic with O / Return first.
2. In Mods, disable the old Odyssey. Check Replace an installed, disabled version and import this UPDATED Odyssey ZIP. Review & enable it again; old trust is never silently reused.
3. This edition keeps runtime version 1.0.0 and the existing rocket class so original Odyssey overworld saves remain loadable. Keep the UPDATED ZIP with new Moon saves: the old cinematic-only ZIP does not contain their Moon classes. Updating the game alone does not replace already installed ZIPs.
4. If you later disable/remove the mod, first Return to Earth, export your world and preserve this ZIP. An inactive saved Moon must be explicitly discarded in Mods before unloading its dimension provider. Never discard a Moon you want to keep without a backup.

## Launch, land and get out
1. Import this ZIP in Mods, Review & enable, close Mods and start/resume the overworld. Closing Mods alone leaves the game paused: Back to Game resumes it.
2. J / Spawn rocket places a rocket on nearby loaded dry flat ground with clear sky. No overworld blocks are changed. Find open plains if placement fails. HUD shows its coordinates/distance.
3. Walk within 8 blocks horizontally and 4 vertically, then K / Board. Aiming at it and right-click / Use also boards.
4. L / Launch starts the ten-second countdown. Vibration and engine pre-ignition build in the final three seconds, followed by slow-to-fast ascent. Calm motion disables vibration, including prelaunch; reduced-motion OS preference enables Calm automatically.
5. The guided trip now lasts about 130 active seconds: real-world lift-off, clouds, atmosphere fading to space, Earth reveal, stage separation, coast, deorbit burn, upright powered lunar descent and TOUCHDOWN. Pause stops mission time.
6. At touchdown select Step onto Moon / K. A real saved lunar dimension loads. You are now controlling your actual character outside, not watching a picture. Use WASD / stick to walk, Space / Jump to bound in low gravity. Normal mining/building and your inventory work.
7. Find the return lander and cyan flag at X 0 Y 70 Z 0. Aim at the four glowing sample stones and right-click / Use to collect them. The counter and collected stones persist with this Moon. Samples are survey objectives, not injected inventory items.
8. O / Return to Earth works from ANYWHERE on the Moon. You can also aim at the return lander and Use it. Earth loads at your recorded launch-site position, with your current inventory. Your Moon terrain edits and samples remain saved for another visit.

## Clear first-person cockpit
C / Camera cycles Director, Cockpit and Earth views. Cockpit now hides the opaque exterior rocket hull, uses a clear transparent glazed window with subtle rim/sheen highlights, and looks out across the real landscape during launch. In space its guided sightline shows Earth during the reveal and the Moon on approach. Click-and-drag / swipe the window to look around; yaw and pitch are comfortably bounded. Changing camera resets look offset. The canopy has visible struts and a console, not an opaque wall. Glass highlights are a lightweight artistic shader, not ray-traced reflections/refraction. Earth camera falls back to Director below the cloud handoff.

## Controls / safety
- J: Spawn/move the overworld rocket. K: Board nearby, or Step onto Moon after touchdown.
- L: Launch from a boarded rocket. C: Camera. Drag cockpit window: look around.
- Calm motion: disable camera vibration. Escape / Pause: normal menu; Back to Game resumes.
- O: abort a flight back to its untouched launch site, or Return to Earth while exploring the Moon.
- All important actions have on-screen touch buttons. Click the world to capture the mouse again after lunar loading/return if necessary.

During the cinematic the actual player stays in the source world; movement, survival and native world updates are suspended. Only disembarking transitions the real player into the Moon. Saves taken during the flight safely keep the real player/rocket, not an unsafe space coordinate or in-flight timeline. Saves taken during EVA keep the active Moon, lunar player position, inventory, terrain changes, lander, samples and the recorded Earth snapshot. Loading a Moon save resumes EVA, not the cinematic. Normal lunar respawn is near the lander. Automatic suit fall protection prevents long lunar jumps causing ordinary Earth fall damage; there is no oxygen timer or helmet-item requirement.

Moon terrain is deterministic cratered gray regolith/rock with a flat supported landing area, reduced player gravity, a black star-filled sky and a stylized Earth above the horizon. There is no rain, generated vegetation or native mob spawning. Other trusted mods or placed liquids can still change gameplay; it is not a physically complete vacuum simulation. Existing gray blocks are reused so normal tools/recipes continue working. The cinematic landing shot and the editable voxel terrain are separate representations of the same landing area, bridged by a short visual transition.

Sound follows game volume/effects and browser gesture permission. Engine noise softens in space; Earth outdoor ambience is suppressed on the Moon. No recorded voices/music are downloaded. Earth geography, flight time/scale/telemetry and trajectories remain stylized rather than a spherical reconstruction of your world seed. Physical mobile Safari, low-end hardware frame rates, prolonged memory soak and multiplayer replication are not verified. Back up modded worlds and enjoy one example at a time if trusted mods contend for engine patches.
