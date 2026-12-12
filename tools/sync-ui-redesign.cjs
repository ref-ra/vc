const fs=require('node:fs'),path=require('node:path'),root=path.join(__dirname,'..'),target=path.join(root,'index.html');
const begin='/* UI_REDESIGN_BEGIN */',end='/* UI_REDESIGN_END */';
const html=fs.readFileSync(target,'utf8'),i=html.indexOf(begin),j=html.indexOf(end);
if(i<0||j<i)throw Error('Missing UI redesign markers');
const source=fs.readFileSync(path.join(root,'runtime/ui-redesign.css'),'utf8');
const next=html.slice(0,i)+begin+'\n'+source+'\n'+end+html.slice(j+end.length);
if(process.argv.includes('--check')){if(next!==html)throw Error('UI redesign source/HTML out of sync');console.log('UI redesign source/HTML parity OK');}
else fs.writeFileSync(target,next);
