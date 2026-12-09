// Native offline release. Reuse the existing complete world/mod/map distribution.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),Zip=require('jszip');
const root=path.join(__dirname,'..');
(async()=>{
 for(const tool of ['sync-shores-structures.cjs','sync-life-towns.cjs','sync-waterways.cjs','sync-expedition.cjs','sync-player-experience.cjs'])execFileSync(process.execPath,[path.join(__dirname,tool),'--check'],{cwd:root,stdio:'inherit'});
 execFileSync(process.execPath,[path.join(__dirname,'package-world-packs.cjs')],{cwd:root,stdio:'inherit'});
 const zip=await Zip.loadAsync(fs.readFileSync(path.join(root,'releases/voxelcraft-world-packs.zip')),{checkCRC32:true});
 const notes=fs.readFileSync(path.join(root,'docs/SHORES-AND-STRUCTURES.md'));
 zip.file('docs/SHORES-AND-STRUCTURES.md',notes);
 const previous=await zip.file('START-HERE.txt').async('string');
 zip.file('START-HERE.txt',`VOXELCRAFT — SHORES & STRUCTURES UPDATE

Extract and open voxelcraft-offline.html. This is the full native game,
NOT an importable mod ZIP. Runtime dependencies are included offline.
Back up valuable worlds and matching mod ZIPs before switching files.

PRIORITY FIX: land mobs, townsfolk and Ragers now swim to the bank and
climb out of the water instead of bobbing in place. Aquatic animals are
unchanged and still swim freely up/down and sideways.

PHONES: Settings > Volumetric clouds OFF uses fast shaded cloud layers
instead of costly 3D raymarched clouds. Phones start with it off.
Cloud layers: Two layers / Three layers. Fast layers are cheap at any count.

CREATIVE: Settings > Delay block. When ON in Creative, destroying a
block needs a short 0.25-second hold instead of one click. Off = instant.

STRUCTURES: 12 new kinds (windmill, watermill, hunting lodge, desert
temple, forest ruins, quarry, orchard, caravanserai, signal tower,
herbalist hut, ruined keep, monastery) — 34 kinds total, each with
FOUR seeded variants. More discovery chances per region. /locate works.

Read docs/SHORES-AND-STRUCTURES.md for details, compatibility and limits.

Existing world-owned mod choices, map templates and living towns remain.
The earlier library/gameplay instructions follow:

${previous}`);
 const bytes=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'}),verified=await Zip.loadAsync(bytes,{checkCRC32:true});
 assert.ok((await verified.file('docs/SHORES-AND-STRUCTURES.md').async('nodebuffer')).equals(notes));
 assert.ok((await verified.file('voxelcraft-offline.html').async('nodebuffer')).equals(fs.readFileSync(path.join(root,'releases/voxelcraft-offline.html'))));
 const out=path.join(root,'releases/voxelcraft-shores.zip');fs.writeFileSync(out,bytes);console.log(out+' · '+bytes.length+' bytes · '+Object.keys(verified.files).length+' files · CRC/source parity verified');
})().catch(e=>{console.error(e);process.exitCode=1;});
