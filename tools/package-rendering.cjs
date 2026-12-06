// Optional standalone distribution; preserves exact offline dependencies.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process'),Zip=require('jszip');
const root=path.join(__dirname,'..');
(async()=>{
 execFileSync(process.execPath,[path.join(__dirname,'package-offline.cjs')],{cwd:root,stdio:'inherit'});
 const zip=new Zip();
 for(const [name,file]of Object.entries({'voxelcraft-offline.html':'releases/voxelcraft-offline.html','LICENSE':'LICENSE','THIRD-PARTY-LICENSES.txt':'releases/voxelcraft-offline-LICENSES.txt','RENDERING-MODERNIZATION.md':'docs/RENDERING-MODERNIZATION.md','DRAW-AND-LIGHT.md':'docs/DRAW-AND-LIGHT.md','ENGINEERING-BLUEPRINT.md':'docs/ENGINEERING-BLUEPRINT.md'}))zip.file(name,fs.readFileSync(path.join(root,file)));
 zip.file('START-HERE.txt',`VOXELCRAFT — DEMAND-DRIVEN RENDERING\n\nExtract and open voxelcraft-offline.html in a WebGL browser.\nThis is the native game, NOT a mod ZIP. Do not import it through Mods.\nThree.js, JSZip and worker save compression are bundled for offline launch.\n\nHigh/Ultra avoid refraction scene captures when no visible consumer needs them.\nF3: actual backend, native pass counts, CPU render-call timings (not GPU).\nStill Three r128 / WebGL, not a Three version upgrade or WebGPU backend.\nRead RENDERING-MODERNIZATION.md for measurements and limitations.\nPrior bow hold/release and four styles are included; see DRAW-AND-LIGHT.md.\nEngineering remains DESIGN ONLY; cars/aircraft/machines are not implemented.\n\nExport your world from the OLD launch file before switching.\nBrowser saves belong to the launch URL/origin. Import your JSON here.\nKeep matching mod ZIPs with modded saves and retain backups.\n`);
 const bytes=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});await Zip.loadAsync(bytes,{checkCRC32:true});
 const out=path.join(root,'releases/voxelcraft-rendering.zip');fs.writeFileSync(out,bytes);console.log(out+' · '+bytes.length+' bytes');
})().catch(e=>{console.error(e);process.exitCode=1;});
