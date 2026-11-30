// Standalone mod packaging only; never modifies or rebuilds the base engine.
const fs=require('node:fs'),path=require('node:path'),JSZip=require('jszip');
const root=path.resolve(__dirname,'..'),directory=path.join(root,'examples/looking-glass-mod');
function files(dir=directory,prefix=''){
  const out={};for(const e of fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
    if(e.isSymbolicLink())throw Error('Symlinks are not mod package assets');
    const p=path.join(dir,e.name),name=prefix+e.name;if(e.isDirectory())Object.assign(out,files(p,name+'/'));else out[name]=fs.readFileSync(p);
  }return out;
}
async function build(){const sources=files();sources.LICENSE=fs.readFileSync(path.join(root,'LICENSE'));const zip=new JSZip();for(const [name,data]of Object.entries(sources))zip.file(name,data);return zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});}
if(require.main===module)build().then(data=>{const out=path.join(root,'releases/voxelcraft-portal-gun-mirrors-1.0.0.zip');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,data);console.log('Built '+path.relative(root,out)+' ('+data.length+' bytes)');}).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={build,files};
