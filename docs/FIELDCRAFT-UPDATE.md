# Fieldcraft — clarity, feedback and save confidence

This is the **first delivered increment** of the [quality audit and roadmap](QUALITY-AUDIT.md), not a claim that every part of VoxelCraft has reached AAA quality. It improves the native game; **no mod required**. Existing worlds, terrain generation, survival balance, recipes and mod permissions are unchanged.

## What players can use now

### Recipe Field Guide

Open **Bag / E**, a crafting table or a furnace, then expand **Field guide · recipes**. Search by item, ingredient or workstation. Select a recipe to see its real ingredient arrangement, output count, required station and quantities owned. The **Ingredients owned** filter shows recipes for which you have all inputs; furnace fuel is explicitly not included in that readiness claim.

All recipes are available as references immediately—no unlocks, XP gates or mandatory tutorial. This preserves sandbox freedom while removing the need to memorise recipes or consult a website. The list comes directly from `Recipes.shaped`, `Recipes.shapeless` and `Recipes.smelting`. Alternate ingredients/tags share quantities correctly; the same plank cannot count as two ingredients. Inventory, cursor and crafting-grid stacks count toward ownership; items in a remote chest do not.

The guide **does not** auto-craft, rearrange slots, spend resources, give items or change the matching rules. Put ingredients in your real grid and take the result as before. Creative mode can browse recipes but has no survival crafting grid; the guide states that. The disclosure scrolls independently and can be closed to give the inventory its full space. Its icons/list are built lazily on opening.

### Clearer world interactions

Aim at a native block to see its name and a concise action hint. Tool-gated blocks tell you when the held item cannot yield drops, including the required tool tier. Native tables, chests, furnaces, doors and beds advertise Use / right-click. Unbreakable blocks are identified without suggesting that mining longer will work.

The hint uses native `canHarvest`/tool definitions rather than a second rule table. It stays out of inventory, pause, chat and death screens. Unknown custom dimensions and runtime-entity targets receive **no guessed native hint**; a mod remains responsible for explaining its custom mechanics. Trusted mods changing native block behavior may need their own presentation. Settings → Controls & camera → **Contextual block & tool hints** disables it.

### Restrained, truthful feedback

- Actual inventory additions produce short **Collected** receipts; partial pickups report only the accepted amount. Full inventory produces no false success.
- Successful crafting gives **Crafted** confirmation in the open inventory, as well as a short queued HUD receipt after returning to play. Shift-crafting reports the actual total. Rejected crafting gives no success cue.
- Matching receipts aggregate. At most four are retained; they expire after three unpaused seconds. These are transient UI, not save-world data or a progression log.
- Pickup/craft audio uses two soft ascending synthesized cues in the **existing** sound-effects mixer, with a 140 ms shared cooldown and the existing 20-voice cap/cleanup. Master/effects mute still work. No downloads, autoplay bypass, music or new AudioContext.
- Settings → **Pickup & crafting receipts** disables these receipts and their associated cues. Interface sounds retain their separate existing setting.

### Keyboard and touch inventory

Inventory/container/equipment/catalogue slots now expose button semantics and accept keyboard focus. **Enter / Space** performs the normal slot action; **Shift+Enter** quick-moves or quick-crafts. **Split / place one** switches Enter to the normal split action and is now available on desktop too. Arrow keys move within the current grid. Tab/Shift+Tab stays within the inventory's visible controls.

Opening inventory focuses Close, not an invisible world control. Escape first closes an open Field Guide, then closes the inventory on the next press. Search typing does not leak into gameplay. Existing mouse click/right-click and touch tap/split paths remain unchanged. Tooltips are clamped to the current visual viewport, including keyboard-sized screens.

The inventory palette is aligned with the existing charcoal/moss launcher without changing slot sizes, touch-control placement or mod-owned shadow DOM. Guidance is text/shape-backed, not color-only. Reduced-motion preferences suppress inventory motion. FPS telemetry no longer remains on screen when debug is off; F3 retains the detailed diagnostic overlay.

### Honest save status

Saving shows a small status. **World saved on this device** appears only after the existing storage path finishes successfully. Errors stay visible as **Not saved**, with Menu → Export JSON backup guidance. Newer requests/world resets supersede old status; cancelled or stale jobs do not claim success.

The save method now contains provider serialization failures inside its error handler. This changes error reporting, not the save format or the existing revision/epoch/storage transaction design. Browser shutdown saving remains best-effort and cannot guarantee completion. Browser-local storage is not a cloud backup: export important worlds and retain the matching mod ZIPs. If a broken mod cannot serialize at all, export can fail too; preserve the last good backup and consult the provider's diagnostics.

## Architecture, APIs and performance

Authoritative presentation source: `runtime/player-experience.js` and `.css`, embedded in the standalone `index.html`. Optional development sync:

```sh
node tools/sync-player-experience.cjs
node tools/sync-player-experience.cjs --check
```

No new dependencies, mandatory compiler, renderer pass, world scan, network request, worker pool or save schema. Context samples at most once per 120 ms from the **existing target**, not another raycast. Unchanged text is not rewritten. Receipt expiry uses the existing HUD update, not a timer per pickup. Guide matching/rendering is event-driven while open, not per-frame. Native inventory APIs/matching remain the only transaction authority.

Discoverable native systems: `engine:PlayerExperience` and `engine:CraftingGuide`, using the existing systems permission. Additive engine events: `playerItemsAdded(name, acceptedCount)` from `Inventory.addToPlayer`, and `itemsCrafted(name, actualCount)` after successful native crafting. These events are notifications, not new permission or persistence contracts. Runtime mod event subscriptions still require the normal existing event grants. Mods directly using `Inventory.add` do not automatically emit pickup events; arbitrary grants are not assumed to be physical pickups.

## Validation and limits

**Verification:** the initial full sequential repository suite passed **275/275** (430.80 seconds). A subsequent full run had one browser reload/load timeout in the engine settings test (**273 passed, 2 failed**, including its parent); the final-state engine, mobile and Fieldcraft suites then passed together **31/31**, including that test. The focused Fieldcraft suite passed **17/17**, with repeated passes after the viewport fix. All sync helpers pass. No claim is made that the later full run was entirely green. A real `file://` offline run opened the 98-entry guide and completed a worker-backed save with no external network requests, shader errors or page errors.

`tests/player-experience.test.cjs` exercises real browser UI/keyboard, native recipe matching for every displayed craft layout, quantity/tag overlap, station/search/filter/no-results states, rejected/shift crafting, partial/full pickups, bounded receipts, native/custom hints, muted/throttled audio node cleanup, serialization/write failure containment, stale jobs, real worker persistence/schema, four viewport layouts, reduced motion, settings and runtime discovery. Screenshots at desktop, portrait, landscape and keyboard-reduced height were inspected.

Software Chromium screenshots and sound-node behavior are not physical Safari/iOS/Android certification, an audio listening study, GPU/FPS measurements or multi-hour player-retention evidence. Terrain, combat telegraphs, discovery pacing and the rest of the larger roadmap remain separate future increments.
