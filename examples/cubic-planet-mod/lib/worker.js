/* Factory compiles only this package's own visible source, never save data. */
const kernel=require('./kernel'),orientation=require('./orientation');
exports.handler=()=>new Function('return async function planetMesh(p,job){const createKernel='+kernel.toString()+',blockFrame='+orientation.toString()+';\n'+meshBody.toString()+';return meshBody(p,job,createKernel,blockFrame);} ')();
async function meshBody(p,job,createKernel,blockFrame){
 const k=createKernel(p.config,p.ids),edits=new Map(p.edits),cache=new Map(),at=(x,y,z)=>{const key=x+','+y+','+z;if(edits.has(key))return edits.get(key);if(cache.has(key))return cache.get(key);const id=k.block(x,y,z);cache.set(key,id);return id;};
 const frames=k.frames.map((_,f)=>blockFrame(k.frames,f));
 const pos=[],nor=[],uv=[],tile=[],tint=[],light=[],index=[],N=16,ox=p.cx*N,oy=p.cy*N,oz=p.cz*N;
 const faces=[[[1,0,0],[1,0,1],[1,0,0],[1,1,0],[1,1,1]], [[-1,0,0],[0,0,0],[0,0,1],[0,1,1],[0,1,0]],[[0,1,0],[0,1,1],[1,1,1],[1,1,0],[0,1,0]],[[0,-1,0],[0,0,0],[1,0,0],[1,0,1],[0,0,1]],[[0,0,1],[0,0,1],[1,0,1],[1,1,1],[0,1,1]],[[0,0,-1],[1,0,0],[0,0,0],[0,1,0],[1,1,0]]];
 for(let x=0;x<N;x++){for(let y=0;y<N;y++)for(let z=0;z<N;z++){
  const wx=ox+x,wy=oy+y,wz=oz+z,id=at(wx,wy,wz);if(!id)continue;const def=p.defs[id];if(!def)continue;const center=[wx+.5,wy+.5,wz+.5],s=k.surface(center),frame=frames[k.face(center)];
  for(let f=0;f<6;f++){const n=faces[f][0],other=at(wx+n[0],wy+n[1],wz+n[2]),adj=p.defs[other];if(other&&(adj?.opaque||other===id))continue;
   const localFace=frame.face(n),tintKey=typeof def.tint==='object'&&def.tint?def.tint[localFace===2?'top':localFace===3?'bottom':'side']:def.tint;
   const start=pos.length/3,shade=(.65+.35*Math.max(0,n.reduce((sum,v,i)=>sum+v*s.normal[i],0)))*Math.max(.05,1+Math.min(0,s.depth)/10),col=tintKey==='water'?[.22,.46,.75]:tintKey==='grass'||tintKey==='foliage'?s.biome==='desert'?[.7,.65,.32]:s.biome==='snow'?[.55,.7,.6]:[.4,.68,.28]:[1,1,1];
   for(let i=0;i<4;i++){const v=faces[f][i+1];pos.push(x+v[0],y+v[1],z+v[2]);nor.push(...n);uv.push(...frame.uv(v,localFace));tile.push(def.tiles[localFace]??0);tint.push(...col);light.push(Math.max(.12,shade),id===p.ids.glowstone?1:0);}
   index.push(start,start+1,start+2,start,start+2,start+3);
  }
 }await job.cooperate();job.check();}
 return {position:new Float32Array(pos),normal:new Float32Array(nor),uv:new Float32Array(uv),tile:new Float32Array(tile),tint:new Float32Array(tint),light:new Float32Array(light),index:new Uint32Array(index)};
}
exports.direct=(p,job)=>meshBody(p,job,kernel,orientation);
