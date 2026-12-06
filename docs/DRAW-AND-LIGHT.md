# Draw & Light — bow handling, rebuilt style shelf, engineering blueprint

## Bow: a held action

Equip a bow and hold **right-click** (desktop) or **Use** (touch). The bow draws over 1.1 seconds: the limbs flex, string pulls back and an arrow is nocked. Horizontal movement is reduced to 28% of the current non-sprint movement speed. Sprint is suppressed; the FOV target gradually narrows by up to 12 degrees relative to the player's chosen FOV, using the existing camera smoothing. Release to shoot once and return to ordinary movement/FOV.

- Releases below 12% draw cancel without cost. Partial draws produce slower, weaker projectiles; full draw retains the former 30-block/second speed and 5 damage.
- An arbitrarily long hold never repeats shots. Each successful release consumes exactly one inventory arrow and one use of bow durability in survival. Creative needs neither ammunition nor durability.
- Ammo is checked at start and rechecked/consumed at release. Losing ammo while aiming cannot produce a free shot.
- **V / Off Use** supports an offhand bow. Durability applies to the actual firing hand, not whichever item happens to be in the main hand.
- Changing the held stack, swapping hands, opening a menu/inventory, blur/input reset, death/inactive input or world reset cancels the draw. A cancelled/lost touch pointer cancels rather than firing. Ordinary mouse/touch release fires.
- Bow input does not repeatedly toggle doors/open containers while drawing. Existing block interactions retain priority when beginning Use; aim away or sneak where necessary to begin drawing instead.

Held bows now have a compact reusable procedural rig. Inventory and dropped bow artwork still use the resource-pack texture path. The held rig does not reproduce arbitrary resource-pack bow model overrides. It adds a bounded small set of meshes, not new geometry/material allocations per draw frame; item switches dispose it. Charge is transient, not saved-world data. Existing projectile collision/gravity behavior remains; this is not a projectile-physics rewrite or a recorded bow-audio pass.

`engine:BowDraw` is discoverable through existing runtime system grants. Trusted weapon/cinematic integrations can call `cancel()`. `bow.onUse` starts a held action, no longer an instant projectile; `bowReleased(charge)` is an additive success notification. No new permissions, save migration or dependency.

## Packs: fewer entries, clearer differences

Open **Packs** from the launcher or select with `/shader default|retro|nostalgic|graphite` in Chat.

| Style | Deliberate visual difference |
| --- | --- |
| Original | Unchanged baseline, respects the player's existing Post effects setting |
| Retro dusk | 240-line virtual world sampling, violet/desaturated shade, 31-step color quantization, static grain and restrained vignette |
| Nostalgic light | Warm highlights/ivory whites, lavender-cool shade, four-neighbor highlight softening and a gentle shoulder |
| Graphite | Monochrome with screen-space contour accents |

Menus and DOM HUD remain sharp. No animated grain/flash effect is added. Styles compile in the existing composite pass; no new shadow/reflection render target or terrain rebuild. Nostalgic and Graphite use extra texture samples within that pass. Existing shadow, water, cloud and bloom quality settings are not silently overridden. These costs still need physical-device profiling; a one-pass shader is not free.

The two references guide palette, texture treatment and mood; these are **not exact replicas**. A filter cannot create the purple foliage, village composition, snow placement or directional lighting shown in another scene. Existing native scene lighting still matters. Retro and Nostalgic also tune existing native-overworld moonlight/sky colors for outdoor night readability. This uses stored skylight occlusion: sealed caves do not receive a global brightness lift. Daylight and unknown/custom dimensions keep their previous lighting; Original restores the normal night floor. This is a rendering mood, not a change to stored light values, mob spawning or crop rules.

The old Natural / Amber / Silver styles and compass/ruler **pack cards** are removed. Stored IDs migrate safely: Natural → Original, Amber → Nostalgic, Slate/Silver → Graphite. Old Retro now selects Retro dusk. Imported mods, texture ZIPs, authoring examples and world saves are not deleted. Small waypoint/measuring utilities remain accessible directly through their Chat buttons; they are no longer presented as packs. **Hide tools** in Chat turns both overlays off. Custom shader upload/reset remains supported.

## Engineering: designed before implementation

Read [Workshop Engineering blueprint](ENGINEERING-BLUEPRINT.md): one shared part/power/assembly/control system, with a useful stationary farm before a driveable cart, and aircraft only after stable moving-body collision and forces.

The blueprint includes connection graphs, torque/ratios, atomic assembly/parking, finite inventories, crop conservation, safe boarding/exiting, chunk-boundary handling, versioned save/provider recovery, proposed budgets and delivery gates. **This update does not ship cars, aircraft or automated farms.** There are no fake Enable buttons or spawn-only vehicle demos.

## Verification boundaries

The focused browser suite tests full/partial/tap release, hold-without-repeat, ammo/durability conservation, missing ammo, cancellation, main/offhand use, real movement/FOV targets, desktop mouse release, browser-generated touch end/cancel, rig deformation/disposal, distinct rendered shader pixels, settings invariance, compatibility aliases and WebGL1 rendering. Existing launcher/chat/lighting/mobile/gameplay/runtime suites remain relevant.

Real native decorated terrain was inspected with the same grounded camera under Original/Retro/Nostalgic/Graphite, plus night variants and desktop/portrait held-bow views. Software Chromium and synthetic pixel fixtures are not a physical Safari/iOS certification, an audio listening session, a perceptual user study or a hardware FPS benchmark. Validation totals and any remaining failures are reported in the delivery message rather than claiming every pass ran on every device.

### Recorded verification

- Full sequential repository regression: **288/288 passed**, 396.50 seconds.
- Final bow/styles, Chat and launcher suites after the Hide tools control: **26/26 passed**.
- All maintained source/HTML, kernel and example sync checks pass.
- Final offline `file://` build, with all HTTP(S) requests blocked: held draw reached full charge with zero arrows fired; release produced one arrow, consumed one arrow and one durability use; camera FOV recovered to within 0.3 degrees of its setting; worker-backed save returned success. No page/shader errors or network requests.
- Release ZIP is CRC-checked by the distribution helper. Hardware Safari/mobile performance and subjective reference matching remain unverified.
