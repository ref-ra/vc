// Bundle the selected assets from the supplied third-party archive into one
// generated module. This avoids runtime lookups for separate geometry files.
const {execFileSync}=require('node:child_process');
const {resolve,join}=require('node:path');
const fs=require('node:fs');
const os=require('node:os');
const source=resolve(__dirname,'../examples/tacz-mod');
const archive=resolve(__dirname,'../TACZ_v17_public.mcaddon');
const output=resolve(process.argv[2]||'tacz-voxelcraft-1.0.1.zip');
const temp=fs.mkdtempSync(join(os.tmpdir(),'voxelcraft-tacz-'));
try{
  for(const file of ['mod.json','main.js','model.js','style.css','HOW-TO-PLAY.md'])fs.copyFileSync(join(source,file),join(temp,file));
  const extract=path=>execFileSync('unzip',['-p',archive,'TACZ_RP/'+path],{maxBuffer:16*1024*1024});
  const assets={};
  for(const gun of ['m1911','m16a1','m870'])assets[gun]={
    geometry:JSON.parse(extract(`models/entity/${gun}.geo.json`).toString('utf8')),
    animations:JSON.parse(extract(`animations/${gun}.animation.json`).toString('utf8')),
    texture:'data:image/png;base64,'+extract(`textures/gun/${gun}.png`).toString('base64'),
    sound:'data:audio/ogg;base64,'+extract(`sounds/${gun}/shoot.ogg`).toString('base64')
  };
  const bundled='// Generated from the supplied TACZ v17 archive.\nmodule.exports='+JSON.stringify(assets)+';\n';
  // Voxelcraft enforces a 2 MiB limit per JS source file.
  if(Buffer.byteLength(bundled)>2*1024*1024)throw new Error('Bundled assets exceed Voxelcraft script limit');
  fs.writeFileSync(join(temp,'assets.js'),bundled);
  try{fs.unlinkSync(output);}catch(e){if(e.code!=='ENOENT')throw e;}
  execFileSync('zip',['-q','-r',output,'mod.json','main.js','model.js','style.css','HOW-TO-PLAY.md','assets.js'],{cwd:temp});
  console.log('Built '+output);
}finally{fs.rmSync(temp,{recursive:true,force:true});}
