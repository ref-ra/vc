const fs=require('node:fs'),path=require('node:path'),root=path.join(__dirname,'..'),file=path.join(root,'index.html');
let html=fs.readFileSync(file,'utf8');const original=html;
for(const [name,tag]of [['waterway-content','WATERWAY_CONTENT'],['waterways','WATERWAYS']]){
 const begin='/* '+tag+'_BEGIN */',end='/* '+tag+'_END */',i=html.indexOf(begin),j=html.indexOf(end);if(i<0||j<i)throw Error('Missing '+tag+' markers');
 html=html.slice(0,i)+begin+'\n'+fs.readFileSync(path.join(root,'runtime/'+name+'.js'),'utf8')+'\n'+end+html.slice(j+end.length);
}
if(process.argv.includes('--check')){if(html!==original)throw Error('Waterways source/HTML mismatch');console.log('Waterways source/HTML parity OK');}else fs.writeFileSync(file,html);
