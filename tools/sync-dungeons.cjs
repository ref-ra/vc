const fs=require('node:fs'),path=require('node:path'),root=path.join(__dirname,'..'),file=path.join(root,'index.html');
let html=fs.readFileSync(file,'utf8');const original=html;
for(const [name,tag]of [['solid-tools','SOLID_TOOLS'],['dungeon-world','DUNGEON_WORLD'],['dungeon-actors','DUNGEON_ACTORS']]){
 const begin='/* '+tag+'_BEGIN */',end='/* '+tag+'_END */',i=html.indexOf(begin),j=html.indexOf(end);
 if(i<0||j<i)throw Error('Missing '+tag+' markers');
 html=html.slice(0,i)+begin+'\n'+fs.readFileSync(path.join(root,'runtime/'+name+'.js'),'utf8')+'\n'+end+html.slice(j+end.length);
}
if(process.argv.includes('--check')){if(html!==original)throw Error('Dungeon source/HTML mismatch');console.log('Dungeon actors/world and solid tool parity OK');}else fs.writeFileSync(file,html);
