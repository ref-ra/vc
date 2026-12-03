/* One source-visible, dependency-free kernel for main and shared-pool workers. */
function createKernel(c,ids){
 const r=c.size/2,round=c.rounding,dirs=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],frames=[[[0,1,0],[1,0,0],[0,0,-1]],[[0,-1,0],[1,0,0],[0,0,1]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]],[[-1,0,0],[0,0,1],[0,1,0]],[[1,0,0],[0,0,-1],[0,1,0]]];
 let seed=2166136261;for(const char of c.seed)seed=Math.imul(seed^char.charCodeAt(0),16777619);
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),mix=(a,b,t)=>a+(b-a)*t;
 const hash=(x,y,z)=>{let n=seed^Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,2147483647);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
 function noise(x,y,z){const a=Math.floor(x),b=Math.floor(y),d=Math.floor(z),f=[x-a,y-b,z-d].map(n=>n*n*(3-2*n));return mix(mix(mix(hash(a,b,d),hash(a+1,b,d),f[0]),mix(hash(a,b+1,d),hash(a+1,b+1,d),f[0]),f[1]),mix(mix(hash(a,b,d+1),hash(a+1,b,d+1),f[0]),mix(hash(a,b+1,d+1),hash(a+1,b+1,d+1),f[0]),f[1]),f[2])*2-1;}
 function sdf(p){const q=p.map(n=>Math.abs(n)-(r-round));return Math.hypot(...q.map(n=>Math.max(0,n)))+Math.min(Math.max(...q),0)-round;}
 function normal(p){const q=p.map(n=>Math.max(0,Math.abs(n)-(r-round))),len=Math.hypot(...q);if(len>.001)return q.map((n,i)=>n/len*Math.sign(p[i]));const a=p.map(Math.abs),m=Math.max(...a),w=a.map((n,i)=>Math.max(0,1-(m-n)/2)**2*Math.sign(p[i])),l=Math.hypot(...w)||1;return w.map(n=>n/l);}
 function field(p){const len=Math.hypot(...p)||1,q=p.map(n=>n*r/len),continental=noise(...q.map(n=>n*.025));return {height:c.relief*(continental*.85+noise(...q.map(n=>n*.075))*.15)+c.relief*.15,temp:clamp(c.temperature+.22*noise(q[0]*.017+22,q[1]*.017,q[2]*.017)-.18*Math.abs(q[1])/r,0,1),wet:clamp(c.humidity+.3*noise(q[0]*.023,q[1]*.023+33,q[2]*.023),0,1)};}
 function face(p){const a=p.map(Math.abs),m=Math.max(...a);return a[1]===m?(p[1]>0?0:1):a[2]===m?(p[2]>0?2:3):(p[0]>0?5:4);}
 function biome(f){const desired=f.temp<.3?'snow':f.temp>.65&&f.wet<.5?'desert':f.wet>.55?'forest':'meadow';return c.biomes.includes(desired)?desired:c.biomes[Math.min(c.biomes.length-1,Math.floor(f.wet*c.biomes.length))];}
 function surface(p){const n=normal(p),s=sdf(p),f=field(p);return {normal:n,depth:s-f.height,sea:s,biome:biome(f),...f};}
 function structure(p,s){
  if(!c.structures.length)return 0;const f=frames[face(p)],u=Math.round(dot(p,f[1])),v=Math.round(dot(p,f[2])),a=Math.round(r*.32),b=Math.round(r*.18),du=u-a,dv=v-b;
  if(Math.abs(du)>3||Math.abs(dv)>3)return 0;
  const center=f[0].map((n,i)=>n*r+f[1][i]*a+f[2][i]*b),h=Math.ceil(r+field(center).height),y=Math.round(dot(p,f[0]))-h;
  if(y<0||y>6)return 0;
  if(c.structures.includes('cabin')){if(y===0)return ids.stone;if(y===4)return ids.oak_planks;if(y<4&&(Math.abs(du)===3||Math.abs(dv)===3)&&!(du===0&&dv===-3&&y<3))return ids.oak_planks;if(du===1&&dv===1&&y===1)return ids.chest;return -1;}
  if(Math.abs(du)<=1&&Math.abs(dv)<=1)return y===6?ids.glowstone:ids.stone_bricks;return 0;
 }
 function block(x,y,z){
  const p=[x+.5,y+.5,z+.5],d=sdf(p);if(d>c.relief+8)return 0;
  if(d<-(c.relief+20))return ids.bedrock;
  const s=surface(p),decor=structure(p,s);if(decor)return decor<0?0:decor;
  if(s.depth>0){if(c.oceans&&s.sea<0)return s.biome==='snow'&&s.sea>-.9?ids.ice:ids.water;return 0;}
  if(c.caves&&s.depth<-3&&s.depth>-18&&Math.abs(noise(x*.105,y*.105,z*.105))<.075&&noise(x*.04+8,y*.04,z*.04)>.1)return s.sea<-5&&c.oceans?ids.water:0;
  if(s.depth<-3)return ids.stone;
  return s.biome==='snow'?ids.snow_block:s.biome==='desert'?ids.sand:s.depth>-.95?ids.grass_block:ids.dirt;
 }
 function point(face,u,v,alt=0){const f=frames[face],p=f[0].map((n,i)=>n*r+f[1][i]*u+f[2][i]*v),b=r-round,q=p.map(n=>clamp(n,-b,b)),d=p.map((n,i)=>n-q[i]),l=Math.hypot(...d)||1;if(round===0)return p.map((n,i)=>n+f[0][i]*(Math.max(field(p).height,c.oceans?0:-20)+alt));const at=q.map((n,i)=>n+d[i]/l*round),h=Math.max(field(at).height,c.oceans?0:-20)+alt;return at.map((n,i)=>n+d[i]/l*h);}
 return {r,dirs,frames,hash,noise,sdf,normal,field,surface,block,point,face};
}
module.exports=createKernel;
