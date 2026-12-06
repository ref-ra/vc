// Native standalone distribution, not an importable mod package.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),Zip=require('jszip');
const root=path.join(__dirname,'..');
(async()=>{
 for(const tool of ['sync-life-towns.cjs','sync-waterways.cjs','sync-dungeons.cjs','sync-game-features.cjs','sync-survival-combat.cjs'])execFileSync(process.execPath,[path.join(__dirname,tool),'--check'],{cwd:root,stdio:'inherit'});
 execFileSync(process.execPath,[path.join(__dirname,'package-offline.cjs')],{cwd:root,stdio:'inherit'});
 const zip=new Zip();
 const files={
  'voxelcraft-offline.html':'releases/voxelcraft-offline.html',
  'LICENSE':'LICENSE',
  'THIRD-PARTY-LICENSES.txt':'releases/voxelcraft-offline-LICENSES.txt',
  'WATERWAYS-AND-NAVIGATION.md':'docs/WATERWAYS-AND-NAVIGATION.md',
  'DUNGEONS-AND-HOSTILES.md':'docs/DUNGEONS-AND-HOSTILES.md',
  'SURVIVAL-AND-COMBAT.md':'docs/SURVIVAL-AND-COMBAT.md',
  'RENDERING-MODERNIZATION.md':'docs/RENDERING-MODERNIZATION.md',
  'ENGINEERING-BLUEPRINT.md':'docs/ENGINEERING-BLUEPRINT.md'
 };
 for(const [name,file]of Object.entries(files))zip.file(name,fs.readFileSync(path.join(root,file)));
 zip.file('START-HERE.txt',`VOXELCRAFT — WATERWAYS & NAVIGATION

Extract and open voxelcraft-offline.html in a WebGL browser.
This is the native game, NOT a mod ZIP. Do not import it through Mods.
Three.js, JSZip and the existing workers are bundled for offline play.

Packs > Coordinates: enable/disable XYZ beneath day/time, or Copy.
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
Read WATERWAYS-AND-NAVIGATION.md for exact controls/recipes/limits.
Prior dungeon/survival/rendering features remain. Engineering is DESIGN ONLY.

Export valuable worlds from your previous launch file before switching.
Browser saves follow launch URL/origin; import the exported JSON if needed.
Old chunks are not regenerated. Keep matching mods with modded saves.
Old clients may not understand new items/entities. Retain backups.
`);
 const bytes=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'}),verified=await Zip.loadAsync(bytes,{checkCRC32:true});
 for(const [name,file]of Object.entries(files))assert.ok((await verified.file(name).async('nodebuffer')).equals(fs.readFileSync(path.join(root,file))),name+' parity');
 const out=path.join(root,'releases/voxelcraft-waterways-and-navigation.zip');fs.writeFileSync(out,bytes);console.log(out+' · '+bytes.length+' bytes · '+Object.keys(verified.files).length+' files · CRC/source parity verified');
})().catch(e=>{console.error(e);process.exitCode=1;});
