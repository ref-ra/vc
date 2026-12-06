// Optional standalone distribution; no game build step or new dependency.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process'),Zip=require('jszip');
const root=path.join(__dirname,'..');
(async()=>{
 execFileSync(process.execPath,[path.join(__dirname,'package-offline.cjs')],{cwd:root,stdio:'inherit'});
 const zip=new Zip();
 for(const [name,file]of Object.entries({'voxelcraft-offline.html':'releases/voxelcraft-offline.html','LICENSE':'LICENSE','THIRD-PARTY-LICENSES.txt':'releases/voxelcraft-offline-LICENSES.txt','DRAW-AND-LIGHT.md':'docs/DRAW-AND-LIGHT.md','ENGINEERING-BLUEPRINT.md':'docs/ENGINEERING-BLUEPRINT.md','CHAT-PACKS-AND-LIGHTING.md':'docs/CHAT-PACKS-AND-LIGHTING.md'}))zip.file(name,fs.readFileSync(path.join(root,file)));
 zip.file('START-HERE.txt',`VOXELCRAFT — DRAW & LIGHT\n\nExtract and open voxelcraft-offline.html in a WebGL browser.\nThis is the native game, NOT a mod ZIP. Do not import it through Mods.\nThree.js, JSZip and worker save compression are bundled for offline launch.\n\nBow: hold right-click / touch Use to draw; release to fire.\nPacks: Original, Retro dusk, Nostalgic light, Graphite.\nRead DRAW-AND-LIGHT.md for controls and exact behavior.\nEngineering is DESIGN ONLY: ENGINEERING-BLUEPRINT.md.\nCars, aircraft and automated farms are not implemented in this release.\n\nExport your world from the OLD launch file before switching.\nBrowser saves belong to the launch URL/origin. Import your JSON here.\nKeep matching mod ZIPs with modded saves and retain backups.\nImported mods and texture packs are not deleted by the new Packs shelf.\n`);
 const bytes=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});await Zip.loadAsync(bytes,{checkCRC32:true});
 const out=path.join(root,'releases/voxelcraft-draw-and-light.zip');fs.writeFileSync(out,bytes);console.log(out+' · '+bytes.length+' bytes');
})().catch(e=>{console.error(e);process.exitCode=1;});
