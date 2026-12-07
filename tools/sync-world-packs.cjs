const fs=require('node:fs'),path=require('node:path'),root=path.join(__dirname,'..'),file=path.join(root,'index.html'),html=fs.readFileSync(file,'utf8');
const begin='/* WORLD_PACKS_BEGIN */',end='/* WORLD_PACKS_END */',i=html.indexOf(begin),j=html.indexOf(end);if(i<0||j<i)throw Error('World packs markers missing');
const next=html.slice(0,i)+begin+'\n'+fs.readFileSync(path.join(root,'runtime/world-packs.js'),'utf8')+'\n'+html.slice(j);
if(process.argv.includes('--check')){if(next!==html)throw Error('World packs source/HTML mismatch');console.log('World packs source/HTML parity OK');}else fs.writeFileSync(file,next);
