// Extract only the required assets from the user-supplied archive and build a
// Voxelcraft ZIP. Original third-party assets stay in the supplied archive.
const {execFileSync}=require('node:child_process');
const {resolve,join}=require('node:path');
const fs=require('node:fs');
const os=require('node:os');
const source=resolve(__dirname,'../examples/tacz-mod');
const archive=resolve(__dirname,'../TACZ_v17_public.mcaddon');
const output=resolve(process.argv[2]||'tacz-voxelcraft.zip');
const temp=fs.mkdtempSync(join(os.tmpdir(),'voxelcraft-tacz-'));
try{
  for(const file of ['mod.json','main.js','model.js','style.css','HOW-TO-PLAY.md'])fs.copyFileSync(join(source,file),join(temp,file));
  fs.mkdirSync(join(temp,'assets'));
  for(const gun of ['m1911','m16a1','m870'])for(const [entry,name] of [
    [`models/entity/${gun}.geo.json`,`${gun}.geo.json`],
    [`animations/${gun}.animation.json`,`${gun}.animation.json`],
    [`textures/gun/${gun}.png`,`${gun}.png`],
    [`sounds/${gun}/shoot.ogg`,`${gun}-shoot.ogg`]
  ])fs.writeFileSync(join(temp,'assets',name),execFileSync('unzip',['-p',archive,'TACZ_RP/'+entry],{maxBuffer:16*1024*1024}));
  try{fs.unlinkSync(output);}catch(e){if(e.code!=='ENOENT')throw e;}
  execFileSync('zip',['-q','-r',output,'mod.json','main.js','model.js','style.css','HOW-TO-PLAY.md','assets'],{cwd:temp});
  console.log('Built '+output);
}finally{fs.rmSync(temp,{recursive:true,force:true});}
