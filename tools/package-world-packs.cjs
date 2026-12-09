// Native standalone distribution, not an importable mod package.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),Zip=require('jszip');
const root=path.join(__dirname,'..');
(async()=>{
 for(const tool of ['sync-world-packs.cjs','sync-mod-starter.cjs','sync-life-towns.cjs','sync-waterways.cjs','sync-dungeons.cjs','sync-game-features.cjs','sync-survival-combat.cjs','sync-shores-structures.cjs'])execFileSync(process.execPath,[path.join(__dirname,tool),'--check'],{cwd:root,stdio:'inherit'});
 execFileSync(process.execPath,[path.join(__dirname,'package-offline.cjs')],{cwd:root,stdio:'inherit'});
 const zip=new Zip();
 const files={
  'voxelcraft-offline.html':'releases/voxelcraft-offline.html',
  'LICENSE':'LICENSE',
  'THIRD-PARTY-LICENSES.txt':'releases/voxelcraft-offline-LICENSES.txt',
  'docs/WORLD-PACKS.md':'docs/WORLD-PACKS.md',
  'docs/MOD-FORMAT.md':'docs/MOD-FORMAT.md',
  'docs/mod.schema.json':'docs/mod.schema.json',
  'docs/LIFE-TOWNS.md':'docs/LIFE-TOWNS.md',
  'APIs.md':'APIs.md',
  'types/runtime.d.ts':'types/runtime.d.ts',
  'docs/WATERWAYS-AND-NAVIGATION.md':'docs/WATERWAYS-AND-NAVIGATION.md',
  'docs/DUNGEONS-AND-HOSTILES.md':'docs/DUNGEONS-AND-HOSTILES.md',
  'docs/SURVIVAL-AND-COMBAT.md':'docs/SURVIVAL-AND-COMBAT.md',
  'docs/RENDERING-MODERNIZATION.md':'docs/RENDERING-MODERNIZATION.md',
  'docs/ENGINEERING-BLUEPRINT.md':'docs/ENGINEERING-BLUEPRINT.md'
 };
 for(const [name,file]of Object.entries(files))zip.file(name,fs.readFileSync(path.join(root,file)));
 zip.file('START-HERE.txt',`VOXELCRAFT — WORLD PACKS & TEMPLATES

Extract and open voxelcraft-offline.html in a WebGL browser.
This is the native game, NOT a mod ZIP. Do not import it through Mods.
Three.js, JSZip and the existing workers are bundled for offline play.

PACKS is your local library: Built-in mods / Imported / Templates.
Import or delete mod ZIPs in Imported; nothing executes just on import.
Create world > World mods, or Edit mods on an existing world card:
select packages, Review & add to world, trust code, then launch/play.
Saved approvals are trust only. Mods no longer auto-run globally.
Each world saves independent code requirements and native style/overlays.
Pause > Edit world mods saves and leaves before changing selection.
Export map ZIP packages world.json plus available matching mod ZIPs.
World JSON/map ZIP import creates reusable TEMPLATES, not instant gameplay.
Templates > Create makes independent copies in Your worlds.
Deleting a package/template never silently strips created maps.
Missing/exact-version/hash requirements block play until resolved.
Providers of saved entities/dimensions/systems cannot be unchecked blindly.
Read docs/WORLD-PACKS.md for limits, backups, trust and compatibility.

Packs > Built-in mods > Coordinates: enable/disable XYZ beneath day/time.
The old TRAIL label meant a waypoint compass, now labeled WAYPOINT.
Chat: /town, /locate life_town, /tp structure life_town,
/locate bandit_outpost, /tp structure bandit_outpost.
Twelve town arrangements and twelve independent bandit camp layouts.
Help towns with bread or defend raids to earn Heroic Knight; harming
residents/guards/golems earns Black Knight and persistent hostility.
Use emeralds with traders; Sneak + Use selects iron. Stores are finite.
Naturally friendly Ragers are very rare; sneak and offer four apples
at least twenty gameplay seconds apart. Only these Ragers are tameable.
Use your tamed Rager to ride; move/Jump normally; Sneak/Down dismounts.
Sneak + Use toggles Follow/Stay. Owner and personality survive saves.
Raids have real staged warnings/combat/results; distant events freeze.
Raids cost supplies/resident recovery, not scripted building destruction.
Read docs/LIFE-TOWNS.md for controls, persistent consequences and explicit limits.
Town memory is bounded (96 sites), navigation is local, and companions
remain in their native dimension; no block reconstruction AI is claimed.
Chat: /coords, /tp x y z, /tp ~10 ~ ~-5, /structures,
/locate dungeon, /tp structure dungeon, /tp structure cabin.
Structure search is bounded and can refuse edited/unsafe sites.
Craft a clock: four gold ingots around redstone. Hold for numeric time.
Craft an oak/birch/spruce boat: five matching planks in a U.
Use open water to launch, Use the boat to board, Sneak/Down to leave.
Craft a fishing rod: three diagonal sticks and two string at the right.
Hold Use to charge and zoom; RELEASE to cast the float into deep water.
More charge casts farther. Tap on BITE, then hold/release Use to keep
the marker in the green zone. Win fish or rare treasure.
Fish/turtles/jellyfish swim freely up/down and sideways; crabs crawl.
Water/lava cannot be mined; buckets still collect/place liquids.
Read docs/WATERWAYS-AND-NAVIGATION.md for exact controls/recipes/limits.
Prior dungeon/survival/rendering features remain. Engineering is DESIGN ONLY.

Export valuable worlds from your previous launch file before switching.
Browser saves follow launch URL/origin; import your JSON/map ZIP as a template,
then Create and Play a copy. Back up matching mod ZIPs too.
Old chunks are not regenerated. Keep matching mods with modded saves.
Old clients may not understand new items/entities. Retain backups.
`);
 const bytes=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'}),verified=await Zip.loadAsync(bytes,{checkCRC32:true});
 for(const [name,file]of Object.entries(files))assert.ok((await verified.file(name).async('nodebuffer')).equals(fs.readFileSync(path.join(root,file))),name+' parity');
 const out=path.join(root,'releases/voxelcraft-world-packs.zip');fs.writeFileSync(out,bytes);console.log(out+' · '+bytes.length+' bytes · '+Object.keys(verified.files).length+' files · CRC/source parity verified');
})().catch(e=>{console.error(e);process.exitCode=1;});
