// Optional source embedding; the distributed game still runs from one HTML.
const fs=require('node:fs'),path=require('node:path'),root=path.join(__dirname,'..'),file=path.join(root,'index.html');
const html=fs.readFileSync(file,'utf8'),begin='/* RENDER_PIPELINE_BEGIN */',end='/* RENDER_PIPELINE_END */',i=html.indexOf(begin),j=html.indexOf(end);
if(i<0||j<i)throw Error('Missing render pipeline markers');
const next=html.slice(0,i)+begin+'\n'+fs.readFileSync(path.join(root,'runtime/render-pipeline.js'),'utf8')+'\n'+end+html.slice(j+end.length);
if(process.argv.includes('--check')){if(next!==html)throw Error('Render pipeline source/HTML mismatch');console.log('Render pipeline source/HTML parity OK');}else fs.writeFileSync(file,next);
