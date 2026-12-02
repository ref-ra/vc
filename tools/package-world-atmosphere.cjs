// Optional release packaging; no runtime/build requirement for players.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process'),JSZip=require('jszip'),root=path.join(__dirname,'..');
(async()=>{
  execFileSync(process.execPath,[path.join(__dirname,'package-offline.cjs')],{cwd:root,stdio:'inherit'});
  const zip=new JSZip(),read=p=>fs.readFileSync(path.join(root,p));
  zip.file('voxelcraft-offline.html',read('releases/voxelcraft-offline.html'));
  zip.file('LICENSE',read('LICENSE'));zip.file('THIRD-PARTY-LICENSES.txt',read('releases/voxelcraft-offline-LICENSES.txt'));
  zip.file('WORLD-UPDATE.md',read('docs/WORLD-ATMOSPHERE-UPDATE.md'));
  zip.file('VIEW-DISTANCE-AND-LOD.md',read('docs/VIEW-DISTANCE-AND-LOD.md'));
  zip.file('START-HERE.txt',`VOXELCRAFT — WILDER WORLDS

Extract this ZIP, then open voxelcraft-offline.html in a modern WebGL browser.
The native game, Three.js and JSZip are included. No mod is required.

Latest: 2-30 chunk overworld view distance, range-following fog, near-first
exploration streaming and bounded 4/8/16-block surface LOD. Nearby blocks remain
native; distant trees/builds/caves appear when native detail loads.
Settings > Graphics > Distant terrain LOD is a saved on/off choice (default on).
With it on, coarse safety surfaces cover newly exposed areas immediately while
accurate detail refines. Off uses full native chunks: lower distance first on
phones because large ranges cost much more memory without LOD. Read
VIEW-DISTANCE-AND-LOD.md for measurements, exact scope and limitations.

Also: spam-resistant melee recovery; local mist filling shafts/empty space;
broader tapered mountain ranges; biome/support/clearance-checked discoveries;
supported seabed rocks and generated/runtime water-lava cooling.
Mountain peaks remain within the native 128-block upper terrain model.

Also: movement-aligned mobs, procedural sun/eight moon phases, thunder fronts,
occasional long wavy wind trails, rare floor mist, softer snow, square sky bodies,
moderate shelf seas and rare real Mariana trenches, five biome variants,
22 rare discovery types, craftable beds with rest/wake transitions, improved
rain impacts, procedural audio and cause-dependent death/spawn effects.

BED: three white wool above three planks on a crafting table. Use for Lay down
(no time skip) or Sleep (night OR rain). Escape / Leave bed cancels.
WEATHER: Chat > /weather thunder, /weather rain, or /weather clear.
Weather builds gradually; close Chat to let simulation continue.
Depth darkness begins after 1,000 actual blocks; local torch light stays useful.
Medium/High/Ultra fog settings enable local mist. Low is a lighter renderer.
Read WORLD-UPDATE.md for exact behavior, safety, scope and limitations.

IMPORTANT: Export your world from the OLD game before changing launch files.
Saves are browser-local and associated with the launch URL/origin. Import the
exported JSON here. Back up required mod ZIPs with your saved worlds.
New terrain features appear in newly generated areas, not inside old builds.
Open trench saves in THIS version; older game files cannot represent them.
Negative-Y edited cells have a 32,768-cell budget, including fluid changes.
The separate Portal Gun & Mirrors mod still imports through Mods; it is not
automatically enabled or included as part of this native update.

Browser file/storage policies differ. If direct-file launching is restricted,
serve the extracted folder locally. Physical phone performance is not certified.
`);
  const bytes=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'}),file=path.join(root,'releases/voxelcraft-wilder-worlds.zip');fs.writeFileSync(file,bytes);
  const check=await JSZip.loadAsync(bytes,{checkCRC32:true});if(await check.file('voxelcraft-offline.html').async('string')!==read('releases/voxelcraft-offline.html').toString())throw Error('Release HTML mismatch');
  console.log(`Verified ${path.relative(root,file)}: ${bytes.length} bytes, ${Object.keys(check.files).length} entries`);
})().catch(e=>{console.error(e);process.exitCode=1;});
