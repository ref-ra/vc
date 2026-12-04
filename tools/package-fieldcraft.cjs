// Optional distribution helper; uses the existing standalone offline packager.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process'),Zip=require('jszip');
const root=path.join(__dirname,'..');
(async()=>{
 execFileSync(process.execPath,[path.join(__dirname,'package-offline.cjs')],{cwd:root,stdio:'inherit'});
 const zip=new Zip(),add=(name,file)=>zip.file(name,fs.readFileSync(path.join(root,file)));
 add('voxelcraft-offline.html','releases/voxelcraft-offline.html');add('LICENSE','LICENSE');
 add('THIRD-PARTY-LICENSES.txt','releases/voxelcraft-offline-LICENSES.txt');
 add('FIELDCRAFT-UPDATE.md','docs/FIELDCRAFT-UPDATE.md');add('QUALITY-AUDIT.md','docs/QUALITY-AUDIT.md');
 zip.file('START-HERE.txt',`VOXELCRAFT · FIELDCRAFT\n\nExtract and open voxelcraft-offline.html in a WebGL browser.\nThis is the native game, not a mod ZIP: do not import it through Mods.\nThree.js and JSZip are bundled; no network is required.\n\nBag / E → Field guide · recipes: browse real recipes and required stations.\nNative target/tool hints, pickup/craft receipts and keyboard inventory are built in.\nSettings → Controls & camera controls hints/receipts; audio uses existing volume.\nSave status confirms success or explains failures. Export backups regularly.\nRead FIELDCRAFT-UPDATE.md for controls, exact scope and limits.\nRead QUALITY-AUDIT.md for the broader quality roadmap, not a completion claim.\n\nIMPORTANT: Export your world from the OLD launch file before switching.\nBrowser saves are associated with its URL/origin. Import your JSON here.\nKeep matching mod ZIPs with modded saves. World format/terrain are unchanged.\n`);
 const bytes=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});
 await Zip.loadAsync(bytes,{checkCRC32:true});const out=path.join(root,'releases/voxelcraft-fieldcraft.zip');fs.writeFileSync(out,bytes);console.log(out+' · '+bytes.length+' bytes');
})().catch(e=>{console.error(e);process.exitCode=1;});
