const defaults={seed:'cubic-planet',size:128,rounding:8,start:0,biomes:['meadow','forest','desert','snow'],structures:['cabin','tower'],temperature:.5,humidity:.5,relief:4,caves:true,oceans:true,weather:true,pregen:'none',detail:2};
const choices={biomes:['meadow','forest','desert','snow'],structures:['cabin','tower'],pregen:['none','face','planet']};
function validate(input={}){
 const c={...defaults,...input};
 for(const [k,lo,hi]of [['size',64,512],['rounding',0,40],['start',0,5],['temperature',0,1],['humidity',0,1],['relief',0,10],['detail',1,2]])if(!Number.isFinite(c[k])||c[k]<lo||c[k]>hi)throw Error('Invalid '+k);
 if(!Number.isInteger(c.size)||c.size%16||!Number.isInteger(c.start)||!Number.isInteger(c.detail))throw Error('Size must be a multiple of 16; face and detail must be integers');
 c.rounding=Math.min(c.rounding,c.size/5);
 if(typeof c.seed!=='string'||!c.seed.length||c.seed.length>128)throw Error('Seed must contain 1–128 characters');
 for(const k of ['biomes','structures']){if(!Array.isArray(c[k])||c[k].length>choices[k].length||c[k].some(n=>!choices[k].includes(n))||new Set(c[k]).size!==c[k].length||k==='biomes'&&!c[k].length)throw Error('Invalid '+k+' filter');c[k]=c[k].slice();}
 for(const k of ['caves','oceans','weather'])if(typeof c[k]!=='boolean')throw Error('Invalid '+k);
 if(!choices.pregen.includes(c.pregen))throw Error('Invalid pre-generation option');return Object.fromEntries(Object.keys(defaults).map(k=>[k,c[k]]));
}
const presets={Balanced:defaults,Archipelago:{...defaults,humidity:.85,relief:6,biomes:['meadow','forest']},Arid:{...defaults,temperature:.9,humidity:.1,oceans:false,biomes:['desert']},Frost:{...defaults,temperature:.05,biomes:['snow'],rounding:12}};
module.exports={defaults,choices,validate,presets};
