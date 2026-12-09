// Native offline release. Reuse the existing complete world/mod/map distribution.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),Zip=require('jszip');
const root=path.join(__dirname,'..');
(async()=>{
 for(const tool of ['sync-expedition.cjs','sync-player-experience.cjs','sync-shores-structures.cjs','sync-life-towns.cjs','sync-waterways.cjs'])execFileSync(process.execPath,[path.join(__dirname,tool),'--check'],{cwd:root,stdio:'inherit'});
 execFileSync(process.execPath,[path.join(__dirname,'package-world-packs.cjs')],{cwd:root,stdio:'inherit'});
 const zip=await Zip.loadAsync(fs.readFileSync(path.join(root,'releases/voxelcraft-world-packs.zip')),{checkCRC32:true});
 const notes=fs.readFileSync(path.join(root,'docs/EXPEDITION-POLISH.md'));
 zip.file('docs/EXPEDITION-POLISH.md',notes);
 const previous=await zip.file('START-HERE.txt').async('string');
 zip.file('START-HERE.txt',`VOXELCRAFT — EXPEDITION UPDATE

Extract and open voxelcraft-offline.html. This is the full native game,
NOT an importable mod ZIP. Runtime dependencies are included offline.
Back up valuable worlds and matching mod ZIPs before switching files.

PRIORITY FIX: fish, turtles and jellyfish navigate up/down and across
water with swept body clearance, vertical escapes and depth-aware spawns.
Crabs intentionally crawl. Wildlife tails/flippers/tentacles articulate.

Craft an air canister: iron at top/bottom, glass at left/right.
Use submerged with 10 seconds of air or less for a 5-second breath.
Three charges; Use with head in overworld air to refill; 2-second cooldown.
Craft a cinder lantern: same recipe plus glowstone dust in the center.
Hold in either hand for native light; respects lighting quality settings.
Mariner ration: cooked fish + bread + carrot (shapeless).

Diving air/depth HUD; paused/reduced-motion-safe underwater/Nether motes.
Nether: regional obsidian spires/crust, hanging glowstone and gold seams.
Added terrain features only occur in NEW chunks; old edits remain intact.
Read docs/EXPEDITION-POLISH.md for recipes, compatibility and honest limits.

Existing world-owned mod choices, map templates and living towns remain.
The earlier library/gameplay instructions follow:

${previous}`);
 const bytes=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'}),verified=await Zip.loadAsync(bytes,{checkCRC32:true});
 assert.ok((await verified.file('docs/EXPEDITION-POLISH.md').async('nodebuffer')).equals(notes));
 assert.ok((await verified.file('voxelcraft-offline.html').async('nodebuffer')).equals(fs.readFileSync(path.join(root,'releases/voxelcraft-offline.html'))));
 const out=path.join(root,'releases/voxelcraft-expedition.zip');fs.writeFileSync(out,bytes);console.log(out+' · '+bytes.length+' bytes · '+Object.keys(verified.files).length+' files · CRC/source parity verified');
})().catch(e=>{console.error(e);process.exitCode=1;});
