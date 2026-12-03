// Development-only: keep the single-file game's downloadable ZIP in sync.
// This is NOT required to run the game or import mods.
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
function collect(directory,prefix=''){
  const files={};
  for(const entry of fs.readdirSync(directory,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
    const name=prefix+entry.name,full=path.join(directory,entry.name);
    if(entry.isSymbolicLink())throw new Error('Do not embed symlinks in the starter');
    if(entry.isDirectory())Object.assign(files,collect(full,name+'/'));
    else files[name]=fs.readFileSync(full,'utf8');
  }
  return files;
}
for(const [source,name,marker] of [['starter-mod','ModStarter','MOD_STARTER'],['nexus-mod','ModNexus','MOD_NEXUS'],['odyssey-mod','ModOdyssey','MOD_ODYSSEY'],['simulation-lab','ModSimulationLab','MOD_SIMULATION_LAB']]){
const files=collect(path.join(root,'examples',source));
files['FORMAT.md']=fs.readFileSync(path.join(root,'docs/MOD-FORMAT.md'),'utf8');
files['mod.schema.json']=fs.readFileSync(path.join(root,'docs/mod.schema.json'),'utf8');
files['LICENSE']=fs.readFileSync(path.join(root,'LICENSE'),'utf8');
const begin='/* '+marker+'_BEGIN */',end='/* '+marker+'_END */';
const code=begin+'\nconst '+name+'={files:'+JSON.stringify(files).replace(/<\/script/gi,'<\\/script')+",async zip(){const zip=new JSZip();for(const [path,source]of Object.entries(this.files))zip.file(path,source);return zip.generateAsync({type:'blob',compression:'DEFLATE'});}};\n"+end;
const target=path.join(root,'index.html'),html=fs.readFileSync(target,'utf8');
const first=html.indexOf(begin),last=html.indexOf(end);
if(first<0||last<first||html.indexOf(begin,first+1)>=0)throw new Error('Missing/duplicate starter markers');
const updated=html.slice(0,first)+code+html.slice(last+end.length);
if(process.argv.includes('--check')){if(updated!==html){console.error(name+' ZIP is out of sync. Run node tools/sync-mod-starter.cjs');process.exitCode=1;}else console.log(name+' ZIP, guide, schema and license are in sync.');}
else{fs.writeFileSync(target,updated);console.log('Updated '+name+' ('+Object.keys(files).length+' files).');}

}
