# VoxelCraft quality programme — implementation audit and ranked roadmap

## Scope and method

This is a product audit, not a claim that VoxelCraft is now AAA or “10/10”. Inspection covered the actual inline engine in `index.html`, maintained `runtime/{game-features,world-atmosphere,deep-ocean,terrain-lod,core-compute}.js`, extension host/adapters, the examples, authoring docs and browser regression fixtures. The audit precedes the first implementation increment. Hardware Safari/iOS, long-session retention and multi-hour player enjoyment require real-device/playtest evidence; software Chromium cannot establish those.

## Creative direction: a world worth noticing

**Fieldcraft, not a feature showroom.** A quiet, tactile, readable sandbox: moss/charcoal interfaces, warm ivory text, amber for attention, blue for information. World silhouettes and weather lead; interfaces explain the action and then get out of the way. Discovery should come from observing place, shelter, sound and creatures—not quest arrows, XP gates or another currency. Preserve the existing block-building freedom and procedural character.

Use the launcher palette as the starting point, rather than replacing it with a dashboard. Keep pixel-art item icons sharp, separate critical information from decorative movement, respect reduced motion and let players disable contextual guidance. Sounds should be short and bounded; no celebratory fanfare for every stone.

## Inspection findings

| Domain / inspected implementation | Strength to preserve | Actual gap / player consequence |
|---|---|---|
| Architecture: `Game`, `World`, `Events`, `VoxelRuntime`, worker registry | One-file distribution, reusable classes/systems, explicit trust/lifecycle, dimension snapshots | Large inline ownership surface and embedding require parity checks; feature-specific patches can conflict. Avoid new monkey-patched global managers. |
| Rendering: `Mesher`, `Graphics`, `Environment`, `ActorLighting` | Voxel occlusion, held lights, optional water/shadow/post passes, quality fallbacks | Material response/lighting spans several systems. More expensive effects would not solve coherence; GPU/device measurements needed before changing defaults. |
| Streaming: `ChunkManager`, `WorkerIntegration`, `TerrainLOD` | Generation/mesh cancellation, visible-ring repair, bounded LOD coverage, cooperative fallback | Native 30-chunk mode is costly. No hardware memory/FPS budgets established; avoid claiming optimisation without measurements. |
| World: `Terrain`, `Structures`, `WorldAtmosphere`, `DeepOcean` | Seeded broad silhouettes, caves, 22 discoveries, biome variants, rare trenches, regional fog | Many discoveries share block palettes/loot. No persistent player-authored discovery journal; more structure types alone will deepen repetition. Need spatial/pacing playtests, not another random structure list. |
| Movement/animation: `Physics`, `Player`, `Avatar`, `Motion` | Actual full-block jump arcs tested at multiple rates, smooth heads/bodies, compact swimming, offhand | Jump intent buffering/accessibility differs between native and custom providers. Do not change a working native solver merely to match a mod. |
| Combat/AI: `Interaction.attack`, `Mobs.tick/update`, `Equipment` | Melee recovery, line of sight, lost-target investigation, protection/durability | Targets lack restrained recovery/hit confirmation UI. Species share synthetic hurt tones; telegraphs and sound distinction are stronger candidates than new weapons. |
| Survival/rest: `Player.tick`, `Beds`, fluids/fire | Interconnected drowning/fire/food/weather/rest, safe wake-space validation | Little help explains failures, safe tool use, offhand and shelter. Hunger is a timer more than a decision; avoid adding more meters. |
| Crafting: `Recipes.match`, `Screens`, `Inventory` | Real shaped/mirrored/shapeless matching, tags, furnaces and exact transaction logic | Many recipes but **no browsable in-game recipe reference**. Players need outside knowledge. Some craft attempts silently fail; read-only guidance can fix discovery without changing economy. |
| Interaction: `canHarvest`, `breakTime`, `blockDrops` | Real tiers and tool speed, cracks/progress, support/neighbour behavior | Wrong-tier mining deliberately yields nothing but does not explain this before wasting the player's time. Context should name the target and warn accurately. |
| Feedback: `Inventory.addToPlayer`, `Screens.onSlot`, `AudioSystem` | Block particles/audio and damage already work; native HUD messages escape text | Pickup/craft have no specific confirmation; messages mix critical errors with routine chatter. Aggregate short receipts, separate persistent save failures. |
| Audio: `AudioSystem`, `WorldAtmosphere.sound/ambience` | Gesture unlock, volume buses, voice caps, distance attenuation, weather/cave/biome synthesis | Most action sounds share noise/oscillator profiles. Prioritise gain discipline, cooldowns and contextual distinction; do not layer unrestricted voices. No recorded music/voices. |
| Launcher/library: `Worlds`, `Menus` | Coherent charcoal/moss design, safe rename/delete, search, setup vs launch, separate Packs | Strong foundation. Rebuilding would risk tested workflows without solving in-world friction. |
| Inventory/HUD: `Screens`, `HUD` | Responsive 9-column layout, split/place-one touch, armor/offhand, durability | Legacy competing slot/panel rules and muted contrast need consolidation with the launcher palette; slots have labels but no keyboard activation. Tooltips can overflow screen. HUD still shows FPS when debug is off. |
| Settings/accessibility: `Settings`, `Viewport`, `TouchControls`, `ControlLayout` | Validated local settings, device defaults, per-orientation touch layouts, camera/reduced-motion hooks | New hints must be optional; inventory needs focus/keyboard behavior. Do not enlarge controls over touch action zones or shrink everything to fit. |
| Loading/save: `Save`, `Worlds`, async storage jobs | Validated saves, revision/epoch stale rejection, backup/export, IndexedDB with fallback | `Save.save` serializes once **before its try/catch**, so a provider exception can escape error reporting. Silent autosave success/failure lacks durable status. Do not confuse completed encoding with persisted storage. |
| Mods: `RuntimeHost`, `RuntimeDimensions`, trusted ZIP examples | Explicit permissions, managed patches/resources, owned entities, source review | Native assumptions must not be presented as truth for arbitrary dimensions/mod targets. Suppress native tool hints where unknown; retain API signatures and events. |
| QA/docs: `tests/*.test.cjs`, `tools/sync-*` | Broad real-browser and worker/fallback coverage, offline distribution, parity helpers | Mostly functional tests, not perceptual quality/retention metrics. Each visual claim needs screenshots; physical device/audio listening still needed. |

## Roadmap — ranked by expected player impact

| Priority | Increment | Impact / cost | Exit criteria |
|---|---|---|---|
| P0 | Save error containment + honest status | High trust / small | Serialization errors caught, stale requests cannot report success, failed writes stay visible, previous saves preserved, backup route stated. |
| P1 | Field guide from real recipes + keyboard inventory + target/tool clarity | High onboarding/progression / medium | Recipes match actual engine, exact shortages/station info, no free items/autofill, desktop/touch/keyboard work, no mod API changes. |
| P1 | Restrained pickup/craft audio + visual receipts, inventory/HUD cohesion | High action satisfaction / small-medium | Actual transaction amounts only, bounded aggregation/voices, no spam, volume and motion preferences respected. |
| P2 | Combat readability and environmental threat communication | High survival / medium | Telegraph attacks/recovery without revealing occluded mobs; listening/playtests, keep damage/equipment balance stable until measured. |
| P2 | Discovery pacing and regional environmental storytelling | High longevity / large | Sample seeds/routes, reduce repetitive silhouettes/loot patterns, observation-based landmarks; no arbitrary quest checklist. |
| P2 | Shared material/sky/water art pass | Medium-high visual / large | Side-by-side captures across biomes/night/underwater and quality tiers, readability/contrast targets, measured GPU cost. |
| P2 | Mobile Safari performance and save soak | High mobile reliability / external devices | 20+ minute traversal/build/save/load runs, memory plateau and budgets, background/restore/keyboard/orientation cases on physical devices. |
| P3 | Full menu/focus/navigation consistency pass | Medium / medium | Modal return-focus and focus traps throughout, no broken import/trust dialogs; preserve launcher geometry and touch layouts. |
| P3 | Creature/material sound identity | Medium / medium | Audition mix on speakers/headphones/phones; contextual variations and occlusion with bounded voices, no mandatory audio downloads. |

## First shipped increment boundaries

Implements P0 and the first P1 slice: Field Guide, truthful native context, pickup/crafting receipts, keyboard inventory, inventory visual alignment, hidden non-debug telemetry and contained save feedback. It deliberately does **not** rework terrain, combat balance, GPU pipeline, progression gates or extension permissions. No new dependencies, build runtime or save schema. The reference guide never moves ingredients or crafts on behalf of the player.

Later roadmap entries remain planned, not completed. Commercial-quality claims require player testing and physical-device evidence beyond regression green lights.


## Subsequent measured rendering increment

The [render-pipeline follow-up](RENDERING-MODERNIZATION.md) replaces unconditional native refraction capture with conservative current-view demand and adds bounded diagnostics. In a fixed native dry-terrain fixture, eager/demand policies submitted 43/23 draw calls with zero changed framebuffer bytes; visible water/glass retain capture. This is evidence for that specific optimization, not an assessment that all rendering is fast or visually strong. Modern Three/WebGPU/Babylon alternatives are documented as migrations requiring compatibility and device evidence, not implemented replacements.

## Survival/combat follow-up

Native attack-recovery feedback, shield direction/durability/hand priority, carrot farming, six foods, four shelter materials and three species now share the existing survival/worker/save systems. The [update guide](SURVIVAL-AND-COMBAT.md) records exact controls, recipes, validation and limitations. Renderer choice is real WebGL1/WebGL2 context selection under the same Three.js engine—not an alternative library disguised as a preference. Full coverage is 315 tests, with the final sweep's pre-suite Chromium startup crash and successful isolated retry explicitly recorded in the guide. Physical-device performance and a separate engine migration are not claimed.
