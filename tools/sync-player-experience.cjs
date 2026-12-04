// Development-only embedding; shipped game remains a standalone HTML file.
const fs=require('node:fs'),path=require('node:path'),root=path.join(__dirname,'..'),target=path.join(root,'index.html');
let html=fs.readFileSync(target,'utf8');
for(const [type,file]of [['JS','runtime/player-experience.js'],['CSS','runtime/player-experience.css']]){
 const begin='/* PLAYER_EXPERIENCE_'+type+'_BEGIN */',end='/* PLAYER_EXPERIENCE_'+type+'_END */',i=html.indexOf(begin),j=html.indexOf(end);
 if(i<0||j<i)throw Error('Missing player experience '+type+' markers');
 html=html.slice(0,i)+begin+'\n'+fs.readFileSync(path.join(root,file),'utf8')+'\n'+end+html.slice(j+end.length);
}
if(process.argv.includes('--check')){if(html!==fs.readFileSync(target,'utf8'))throw Error('Player experience embedding out of sync');console.log('Player experience source/CSS/HTML parity OK');}else fs.writeFileSync(target,html);
