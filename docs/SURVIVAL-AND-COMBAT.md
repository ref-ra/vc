# Survival & combat update

**Later behavior change:** the [Dungeons & hostiles update](DUNGEONS-AND-HOSTILES.md) removes ambient/night/cave/Nether hostile spawning, replaces the checkbox with **Disable hostiles**, redesigns the three original hostiles and adds solid equipment. The information below describes the earlier survival increment except where updated.

This is a native game update, not a mod ZIP. Existing worlds, controls, runtime ownership, worker meshing and the one-file launch remain in place.

## Attack readiness

A compact bar below the crosshair shows **Recovering → Ready** using the actual native attack recovery. Axes recover in 0.5 seconds, other native melee attacks in 0.32 seconds; bow release has its existing 0.2-second recovery. Switching tools during recovery does not change the bar's original duration or bypass the cooldown. It appears while recovering or aiming at an attackable entity, and also displays Guard/Blocked shield feedback. It hides during menus, inactive input and death. Settings includes an **Attack cooldown indicator** toggle.

A deliberate jump attack becomes a **critical strike** when the hit lands during the falling phase: native mob damage is multiplied by 1.5, with a short blue CRITICAL · 1.5× readout and matching particles. The indicator reports the real cooldown and the critical confirmation; it does not add a charge-to-damage formula or change mining speed. Sprinting, swimming, flying, creative attacks and hits made on the way up are not critical. Hold-to-attack behavior remains, and the readiness bar is distinct from block-breaking progress.

## Shield

Craft at a crafting table (P = any planks, I = iron ingot):

```text
P I P
P P P
  P
```

- Six planks and one iron ingot make one shield. It has 180 durability units and uses the existing main/offhand slots, icon, dropped-item geometry and durability display.
- Hold **right-click / touch Use** with a shield in the main hand to guard. With a sword, axe, pickaxe or empty main hand, the same control raises an offhand shield.
- **V / touch Off Use** explicitly uses an offhand shield even when the main hand has food, a bow, blocks or another use item. X / the offhand HUD button swaps hands as before.
- Main-hand food, blocks, bows and special-use tools retain their normal Use priority. A shield does not silently replace eating, drawing a bow or placing blocks.
- Guard blocks native mob melee and arrows arriving within a **120-degree frontal cone**. Look toward the attacker. A blocked hit prevents its health damage and knockback, costs at least one durability unit (rounded-up incoming damage), and briefly displays Blocked.
- It does **not** block rear/side attacks, falls, drowning, fire, lava, explosions or unknown mod damage without an explicit blockable impact position.
- Guard slows movement to 40%, stops sprinting, and prevents simultaneous native mining/melee. Releasing, swapping the shield away, opening a menu, death or input cancellation ends guard immediately. Desktop and portrait/landscape use a raised pose that leaves the aim point readable.

There is no stamina currency, shield tier grind, enchantment or parry minigame in this update.

## Building palette

These four blocks append to the registry; old numeric block IDs are not reordered. They have distinct procedural textures and work with normal placement, collision, lighting, mining, worker publication and saves.

| Block | Recipe | Harvest |
| --- | --- | --- |
| Packed earth ×4 | 2×2 alternating dirt/gravel (two of each) | Shovel preferred; no required tool |
| Sandstone bricks ×4 | 2×2 sandstone | Pickaxe required |
| Slate tiles ×4 | 2×2 andesite | Pickaxe required |
| Carved oak planks ×4 | Four oak planks around the empty center of a 3×3 grid (top-middle, middle-left/right, bottom-middle) | Axe preferred; flammable |

The carved-plank pattern deliberately does not overlap the existing 2×2 crafting-table recipe. The inventory field guide lists the new recipes; these are craftable materials, not Creative-only decorations.

## Food and farming

| New food | Obtain | Hunger / saturation |
| --- | --- | ---: |
| Raw rabbit | Rabbit drops | 3 / 1.8 |
| Cooked rabbit | Smelt raw rabbit | 6 / 7.2 |
| Roasted carrot | Smelt a carrot | 5 / 5 |
| Fried egg | Smelt an egg | 4 / 3 |
| Fruit loaf | Shapeless bread + apple | 8 / 10 |
| Trail ration | Shapeless cooked rabbit + roasted carrot + bread | 10 / 14 |

Foods use the existing held-eating duration, inventory consumption, hunger/saturation limits and main/offhand use. Saturation is a visible blue reserve under the hunger icons: exhaustion spends it before hunger, and while hunger is at least 18 it improves health recovery from one half-heart per four seconds to as fast as one per two seconds. Recovery spends the reserve through ordinary exhaustion. Cooked meals and crafted trail rations provide more saturation than most raw foods, so their benefit is both a longer hunger buffer and faster well-fed recovery. Hover or focus a food stack for its exact hunger/saturation values. Trail rations stack to 16; the other new foods use the normal 64-item limit.

### Renewable carrots and eggs

Carrots now occur in newly generated non-portal exploration chests; existing saved chests are not rewritten. Plant a carrot by using it on the **top of empty farmland**. On that valid planting target, planting takes precedence over eating, including when hungry. Elsewhere it remains normal food. The existing hoe makes farmland.

Carrots have eight growth stages, four visible texture stages, the existing crop light threshold and moist/dry growth chances, and ordinary support checks. Mature plants drop 2–4 carrots; immature plants return one. Replant some, cook some, or use carrots to attract pigs, boars and rabbits. Losing farmland support breaks the crop and drops its carrots. Growth uses native random ticks, not a new per-crop loop. No new crop is automatically inserted into existing terrain.

Living, loaded chickens lay one egg per 2,400 AI ticks (about two active simulation minutes), with a loose-entity cap check. Pausing/unloading does not produce offline eggs. The age timer is transient, like existing AI state, and restarts when a mob is restored; this is not a persistent production-machine system. Eggs remain non-throwable items.

## New creatures

All three are real native mobs: collision/raycast bounds, movement, lighting, damage, death/loot, population limits and string-typed save restoration use the existing systems. Existing populations are not replaced; exploring new eligible chunks can introduce the new passive species.

- **Boar:** a tusked, bristled ground animal with 14 health. Normally passive and attracted to carrots; retaliates against player melee/arrows for up to 12 seconds while able to see/reacquire the player. It does not attack merely because the player is near. Melee damage 4; drops pork and sometimes leather. Anger is transient AI state, not persisted across reloads.
- **Rabbit:** a smaller long-eared forager with 4 health. Follows carrots, flees when hurt, and drops raw rabbit. Uses existing grounded animal movement; no breeding/taming system is implied.
- **Cave spider:** a low, eight-legged hostile with 12 health and 2-damage melee. Now appears only through dungeon encounter anchors; drops string. It does not add poison, webs or wall-climbing. **Disable hostiles** suppresses native encounter spawning and removes existing native hostiles in the current world.

The existing seven creatures remain. This is a focused three-creature increment, not a claim of an unlimited bestiary or biome overhaul.

## Rendering engine setting — exact scope

Settings → Graphics & performance → **Rendering engine** now offers:

1. **Three.js · Auto (recommended):** prefer WebGL2, fall back to WebGL1.
2. **Three.js · WebGL2:** request a real WebGL2 context; use WebGL1 if unavailable and report the fallback.
3. **Three.js · WebGL1 compatibility:** request a real WebGL1 context. If unavailable but WebGL2 works, report that fallback instead of stranding startup.

The active Three revision/backend is shown beside the selector and in F3. A saved choice becomes active on reload. **The restart button is disabled while a world is running, even when paused.** Save & quit to title first, then open Settings and restart. No live renderer replacement, context destruction, silent world reload or mod-resource migration occurs. Storage failure is reported; invalid stored choices use Auto. Quality presets remain separate.

These are two actual graphics-context paths within the **same Three.js r128 engine**. They are **not** separate Babylon, WebGPU or newer-Three implementations. None is guaranteed to be faster on a particular phone. See [rendering modernization](RENDERING-MODERNIZATION.md) for why an independent engine needs a compatibility migration rather than a decorative dropdown.

## Compatibility and distribution

- New block IDs append after the previous bed definitions and remain within the native Uint8 block limit. Existing saves are accepted without a format change.
- New content uses existing item-name/mob-type stacks and the existing inventory/offhand/mob snapshot layouts. Old clients are not promised to understand new content: export backups before switching launch editions, and do not overwrite your only save with an older game.
- Imported mods, custom dimensions, worker lifecycle and runtime permissions are not replaced. The optional fourth `Player.damage` argument supplies a blockable world-space impact position `{x,z}`. Old three-argument calls keep their previous behavior. Mods must opt in intentionally; this is not inferred from damage text/knockback.
- New trusted diagnostics/systems: `engine:RendererChoice`, `engine:ShieldGuard`, `engine:CombatFeedback`, `engine:CarrotCrop`. `CombatFeedback.recover(seconds)` records the actual cooldown duration. `shieldBlocked` emits `(amount, hand)` through the existing event bus.
- Runtime source is maintained in `runtime/survival-combat.js`; `node tools/sync-survival-combat.cjs --check` verifies its standalone embedding. Content remains with the existing native registries, recipes, procedural textures and AI, rather than being injected through mod patches.
- Run browser tests with `LD_LIBRARY_PATH=/tmp/al2023/lib node --test --test-concurrency=1 tests/*.test.cjs` in the supplied sandbox. Physical Safari/iOS/Android performance and long-session behavior still need hardware validation.

Build the optional offline distribution with `node tools/package-survival.cjs`. Extract/open `voxelcraft-offline.html`; **do not import the release ZIP through Mods**. Browser saves follow the launch URL/origin, so export worlds from the previous launch file and import them here when necessary. Keep matching mod ZIPs alongside modded saves.

## Validation record

- Full sequential suite reached **315/315 passing** across 32 top-level tests. After final sprint-guard/storage-failure refinements, the delivery sweep passed 301 tests but Chromium crashed with SIGSEGV at launch before the landscape/combat suite could run; that unchanged suite then passed **14/14** separately. All 315 tests are therefore covered on the delivery revision, with that harness retry explicitly noted rather than calling the last single invocation green.
- New survival/combat suite: **16/16 passing**, including desktop/portrait rendering, actual CDP touch hold/cancel, direction/hand/durability/attack exclusion, food/crop/recipe behavior, mob AI/loot/save types, persistent WebGL1/WebGL2 context selection, unavailable-context fallback and storage failure. Guard movement also checks that the sprint key cannot retain a sprint bonus.
- Worker parity now includes all four building blocks and carrot crops, comparing native/worker mesh arrays rather than assuming registration is enough. Existing cardinal-heading tests now exercise all ten mob types; item geometry checks include the new shield category.
- Rendered screenshots were inspected: native block palette, fauna, guard/readiness UI and a portrait shield position that does not cover the aim point. No new post-effect was used to conceal the added content.
- Standalone offline smoke launches an actual flat world with HTTP/HTTPS blocked, checks a real incoming arrow against the shield, food, planting, field-guide recipes, all new mob types, save validation and a successful worker-backed save. No attempted network requests, script/shader errors or GL errors were observed.
- Hardware GPU timing, physical mobile Safari/Android certification, large farms and long-duration traversal remain unverified.
