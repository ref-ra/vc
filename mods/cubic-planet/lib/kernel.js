// Closure-free shared kernel. The exact same source executes in terrain workers.
function createKernel() {
  const faces={
    top:{n:[0,1,0],u:[1,0,0],v:[0,0,-1]},
    bottom:{n:[0,-1,0],u:[1,0,0],v:[0,0,1]},
    front:{n:[0,0,1],u:[1,0,0],v:[0,1,0]},
    back:{n:[0,0,-1],u:[-1,0,0],v:[0,1,0]},
    left:{n:[-1,0,0],u:[0,0,1],v:[0,1,0]},
    right:{n:[1,0,0],u:[0,0,-1],v:[0,1,0]}
  };
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const add=(a,b)=>a.map((v,i)=>v+b[i]);
  const scale=(a,s)=>a.map(v=>v*s);
  const norm=a=>scale(a,1/(Math.hypot(...a)||1));
  const center=[0,64,0];
  const defaults={size:64,rounding:6,relief:2,caves:true,biomes:['temperate','desert','tundra'],temperature:0,humidity:0,startingFace:'top',pregen:'none'};
  function config(o={}) {
    const number=(k,min,max)=>Number.isFinite(o[k])?Math.min(max,Math.max(min,o[k])):defaults[k];
    return {size:Math.round(number('size',32,80)/2)*2,rounding:number('rounding',2,12),relief:number('relief',0,4),caves:o.caves!==false,
      biomes:Array.isArray(o.biomes)&&o.biomes.some(b=>defaults.biomes.includes(b))?[...new Set(o.biomes.filter(b=>defaults.biomes.includes(b)))]:defaults.biomes.slice(),
      temperature:number('temperature',-1,1),humidity:number('humidity',-1,1),startingFace:faces[o.startingFace]?o.startingFace:'top',pregen:['none','face','planet'].includes(o.pregen)?o.pregen:'none'};
  }
  function faceAt(p) {
    const q=p.map((v,i)=>v-center[i]),a=q.map(Math.abs);
    // Fixed tie order makes corner coordinates deterministic on every peer.
    const i=a[1]>=a[0]&&a[1]>=a[2]?1:a[0]>=a[2]?0:2;
    return i===1?(q[i]>=0?'top':'bottom'):i===0?(q[i]>=0?'right':'left'):(q[i]>=0?'front':'back');
  }
  function toWorld(face,u,v,alt,c) {const f=faces[face];if(!f)throw Error('Unknown planet face');return add(center,add(scale(f.n,c.size/2+alt),add(scale(f.u,u),scale(f.v,v))));}
  function toFace(p,c) {const face=faceAt(p),f=faces[face],q=p.map((v,i)=>v-center[i]);return {face,u:dot(q,f.u),v:dot(q,f.v),alt:dot(q,f.n)-c.size/2};}
  function distance(p,c) {
    const r=Math.min(c.rounding,c.size/4),q=p.map((v,i)=>Math.abs(v-center[i])-(c.size/2-r));
    return Math.hypot(...q.map(v=>Math.max(0,v)))+Math.min(Math.max(...q),0)-r;
  }
  function normal(p,c) {
    const r=Math.min(c.rounding,c.size/4),q=p.map((v,i)=>Math.max(0,Math.abs(v-center[i])-(c.size/2-r))*Math.sign(v-center[i]));
    return Math.hypot(...q)>1e-8?norm(q):faces[faceAt(p)].n.slice();
  }
  function hashSeed(seed) {let h=2166136261;for(const v of String(seed)){h=Math.imul(h^v.charCodeAt(0),16777619);}return h>>>0;}
  function noise(x,y,z,seed) {
    const hash=(a,b,c)=>{let n=Math.imul(a,374761393)^Math.imul(b,668265263)^Math.imul(c,2147483647)^seed;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/2147483648-1;};
    const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z),s=t=>t*t*(3-2*t),fx=s(x-ix),fy=s(y-iy),fz=s(z-iz);
    let v=0;for(let a=0;a<2;a++)for(let b=0;b<2;b++)for(let c=0;c<2;c++)v+=hash(ix+a,iy+b,iz+c)*(a?fx:1-fx)*(b?fy:1-fy)*(c?fz:1-fz);return v;
  }
  function sample(p,c,seed) {
    const n=norm(p.map((v,i)=>v-center[i])),q=scale(n,c.size/2);
    const wet=noise(q[0]*.045,q[1]*.045,q[2]*.045,seed+77)+c.humidity;
    const temp=.5-Math.abs(n[1])*.65+c.temperature+noise(...scale(q,.04),seed+8)*.4;
    const wanted=temp<-.15?'tundra':wet<-.2?'desert':'temperate';
    const biome=c.biomes.includes(wanted)?wanted:c.biomes[0];
    return {elevation:c.relief*(noise(...scale(q,.075),seed)+.3*noise(...scale(q,.18),seed+1)),biome};
  }
  async function generate(p,job) {
    const c=config(p.config),seed=hashSeed(p.seed),ids=p.ids;
    const blocks=new Uint8Array(32768),meta=new Uint8Array(32768),biomes=new Uint8Array(256),height=new Uint8Array(256);
    for(let x=0;x<16;x++) {
      for(let z=0;z<16;z++) {
        const wx=p.cx*16+x+.5,wz=p.cz*16+z+.5,base=(x<<11)|(z<<7);
        if(Math.abs(wx)>c.size/2+c.relief*1.5||Math.abs(wz)>c.size/2+c.relief*1.5)continue;
        for(let y=1;y<127;y++) {
          const pos=[wx,y+.5,wz],d=distance(pos,c);if(d>c.relief*1.4)continue;
          const s=sample(pos,c,seed),depth=s.elevation-d;if(depth<0)continue;
          if(c.caves&&depth>4&&d>-c.size*.35&&Math.abs(noise(wx*.12,(y+.5)*.12,wz*.12,seed+99))<.065)continue;
          blocks[base|y]=depth>3?ids.stone:depth>1?ids.dirt:ids[s.biome];height[x*16+z]=y+1;
        }
      }
      if(job){job.check();await job.cooperate();job.progress((x+1)/16);}
    }
    return {blocks,meta,biomes,height,cols:Array(256).fill(null)};
  }
  return {faces,center,defaults,config,dot,add,scale,norm,faceAt,toWorld,toFace,distance,normal,hashSeed,noise,sample,generate};
}
module.exports=createKernel;
