const makeKernel=require('./kernel'),makeCache=require('./cache');
module.exports=function(ctx,E,config){
 const T=E.THREE,ids=Object.fromEntries(Object.entries(E.Blocks.byName).map(([n,d])=>[n,d.id])),defs=E.Blocks.byId.map(d=>({opaque:d.opaque,tiles:d.tiles,tint:d.tint&&typeof d.tint==='object'?d.tint.top:d.tint}));
 if(!ids.snow_block)ids.snow_block=ids.white_wool;
 const state={config,kernel:makeKernel(config,ids),edits:new Map(),meta:new Map(),tiles:new Map(),chunks:new Map(),cache:new Map(),epoch:1,revision:0,ticks:[],time:6000,weather:0,boots:false,steadfast:0,pregen:{running:false,done:0,total:0,cursor:0,mode:'none'},error:''};
 const cache=makeCache(JSON.stringify(config)+JSON.stringify(defs));
 const group=new T.Group();group.name='CubicPlanet';E.Game.scene.add(group);
 let far=null,signature='',queue=[],prejob=null,taskSerial=0,faceGeometry=[];
 const key=(x,y,z)=>[Math.floor(x),Math.floor(y),Math.floor(z)].join(','),chunk=(x,y,z)=>[Math.floor(x/16),Math.floor(y/16),Math.floor(z/16)].join(',');
 const near=(x,y,z)=>Math.hypot(x-E.player.x,y-E.player.y,z-E.player.z)<128;
 function block(x,y,z){x=Math.floor(x);y=Math.floor(y);z=Math.floor(z);const a=key(x,y,z);if(state.edits.has(a))return state.edits.get(a);if(state.cache.has(a))return state.cache.get(a);const id=state.kernel.block(x,y,z);if(state.cache.size>=65536)state.cache.clear();state.cache.set(a,id);return id;}
 function dirty(x,y,z){state.revision++;for(const [dx,dy,dz]of [[0,0,0],...state.kernel.dirs]){const t=state.chunks.get(chunk(x+dx,y+dy,z+dz));if(t){t.dirty=true;if(t.job)t.job.cancel();t.job=null;}}signature='';}
 function set(x,y,z,id,meta=0){if(![x,y,z,id,meta].every(Number.isInteger)||meta<0||meta>255||!E.Blocks.byId[id]||Math.max(Math.abs(x),Math.abs(y),Math.abs(z))>state.kernel.r+64)return false;const a=key(x,y,z);if(!state.edits.has(a)&&state.edits.size>=32768){state.error='Planet edit budget reached (32768 cells); export a backup.';return false;}if(block(x,y,z)===ids.bedrock)return false;if(block(x,y,z)===id&&(state.meta.get(a)||0)===meta)return true;state.edits.set(a,id);state.cache.delete(a);if(meta)state.meta.set(a,meta);else state.meta.delete(a);if(id!==ids.chest&&id!==ids.furnace)state.tiles.delete(a);dirty(x,y,z);if(state.ticks.length<4096){state.ticks.push([x,y,z]);for(const d of state.kernel.dirs)state.ticks.push([x+d[0],y+d[1],z+d[2]]);}return true;}
 function tile(x,y,z){const a=key(x,y,z);if(!state.tiles.has(a)&&block(x,y,z)===ids.chest){if(state.tiles.size>=2048){state.error='Planet container budget reached (2048); export a backup.';return null;}state.tiles.set(a,{type:'chest',slots:[{name:'iron_boots',count:1},{name:'bread',count:4},...Array(25).fill(null)]});}return state.tiles.get(a)||null;}
 function makeGeometry(data){const g=new T.BufferGeometry();for(const [name,n]of Object.entries({position:3,normal:3,uv:2,tile:1,tint:3,light:2}))g.setAttribute(name,new T.BufferAttribute(data[name],n));const count=data.position.length/3;g.setAttribute('surface',new T.BufferAttribute(new Uint8Array(count*4),4,true));g.setAttribute('emissionColor',new T.BufferAttribute(new Uint8Array(count*3).fill(255),3,true));g.setIndex(new T.BufferAttribute(data.index,1));g.computeBoundingSphere();return g;}
 // Shared native shader/atlas, owned uniforms: no writing engine materials.
 const material=E.Mesher.material.clone();material.uniforms=T.UniformsUtils.clone(E.Mesher.material.uniforms);material.uniforms.uAtlas.value=E.Atlas.texture;material.uniforms.uTiles.value=E.Atlas.tilesPerRow;material.uniforms.uEffects.value=0;material.uniforms.uAtmosphere.value=0;material.uniforms.uVegetation.value=0;material.uniforms.uShadowStrength.value=0;if(material.uniforms.uRegionEnabled)material.uniforms.uRegionEnabled.value=0;material.side=T.DoubleSide;
 function rebuildFar(){
  if(far){group.remove(far);far.geometry.dispose();far.material.dispose();}faceGeometry=[];const positions=[],colors=[],indices=[],r=state.kernel.r,step=Math.max(2,r/24);
  for(let f=0;f<6;f++)for(let u=-r;u<r-.001;u+=step)for(let v=-r;v<r-.001;v+=step){
   const pts=[[u,v],[Math.min(r,u+step),v],[Math.min(r,u+step),Math.min(r,v+step)],[u,Math.min(r,v+step)]].map(a=>state.kernel.point(f,...a));
   const s=state.kernel.surface(pts[0]),color=s.sea<s.height&&s.height>0?(s.biome==='desert'?new T.Color('#bca35d'):s.biome==='snow'?new T.Color('#dfe9ed'):new T.Color('#709e53')):config.oceans?new T.Color('#356dab'):new T.Color('#7e9b56');const start=positions.length/3;
   for(const p of pts){positions.push(...p);colors.push(color.r,color.g,color.b);}indices.push(start,start+1,start+2,start,start+2,start+3);faceGeometry.push({points:pts,indices:indices.slice(-6)});
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();far=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));far.name='Whole connected planet safety surface';group.add(far);maskFar();
 }
 function maskFar(){if(!far)return;const indices=[];for(const t of faceGeometry){const covered=t.points.every(p=>{const n=state.kernel.normal(p);return [-1,0,1].every(d=>!!state.chunks.get(chunk(p[0]+n[0]*d,p[1]+n[1]*d,p[2]+n[2]*d))?.mesh);});if(!covered)indices.push(...t.indices);}far.geometry.setIndex(indices);}
 function disposeChunk(t){if(t.job)t.job.cancel();if(t.mesh){group.remove(t.mesh);t.mesh.geometry.dispose();}state.chunks.delete(t.key);}
 function scan(){const p=E.player,cx=Math.floor(p.x/16),cy=Math.floor(p.y/16),cz=Math.floor(p.z/16),sig=[cx,cy,cz,state.config.detail,state.revision].join(':');if(sig===signature)return;signature=sig;const radius=state.config.detail;queue=[];
  for(const t of [...state.chunks.values()])if(Math.max(Math.abs(t.cx-cx),Math.abs(t.cy-cy),Math.abs(t.cz-cz))>radius+1)disposeChunk(t);
  for(let x=cx-radius;x<=cx+radius;x++)for(let y=cy-radius;y<=cy+radius;y++)for(let z=cz-radius;z<=cz+radius;z++){
   const d=state.kernel.sdf([x*16+8,y*16+8,z*16+8]);if(d>state.config.relief+22||d<-(state.config.relief+35))continue;const a=[x,y,z].join(',');let t=state.chunks.get(a);if(!t){t={key:a,cx:x,cy:y,cz:z,dirty:true,mesh:null,job:null};state.chunks.set(a,t);}t.distance=Math.hypot(x-cx,y-cy,z-cz);if(t.dirty)queue.push(t);
  }queue.sort((a,b)=>a.distance-b.distance);maskFar();
 }
 function payload(t){return {config:state.config,ids,defs,cx:t.cx,cy:t.cy,cz:t.cz,edits:[...state.edits].filter(([k])=>k.split(',').every((n,i)=>+n>=[t.cx,t.cy,t.cz][i]*16-1&&+n<=[t.cx,t.cy,t.cz][i]*16+16))};}
 function update(){scan();let jobs=0;for(const t of state.chunks.values())if(t.job)jobs++;
  for(const t of queue){if(jobs>=2)break;if(t.job||!t.dirty||performance.now()<(t.retry||0))continue;const epoch=state.epoch,revision=state.revision;
   let worker=null,cancelled=false;const handle={cancel(){cancelled=true;worker?.cancel();}};t.job=handle;jobs++;
   const obtain=async()=>{if(!state.edits.size){const stored=await cache.get(t.key);if(stored)return stored;}if(cancelled||epoch!==state.epoch)return null;worker=ctx.workers.submit('cubic_planet.mesh',{priority:t.distance<=1?'high':'low',distance:t.distance,key:'surface:'+t.key+':'+(++taskSerial),payload:payload(t)});return worker.promise;};
   obtain().then(data=>{if(!data||cancelled||epoch!==state.epoch||t.job!==handle||!state.chunks.has(t.key))return;if(revision!==state.revision){t.dirty=true;return;}const mesh=new T.Mesh(makeGeometry(data),material);mesh.position.set(t.cx*16,t.cy*16,t.cz*16);if(t.mesh){group.remove(t.mesh);t.mesh.geometry.dispose();}t.mesh=mesh;t.dirty=false;group.add(mesh);maskFar();}).catch(e=>{if(e.code!=='CANCELLED'){state.error=e.message;t.retry=performance.now()+1000;}}).finally(()=>{if(t.job===handle)t.job=null;});
  }
 }
 function tick(){
  state.steadfast=Math.max(0,state.steadfast-.05);let count=0;const visited=new Set();while(state.ticks.length&&count++<32){const p=state.ticks.shift(),a=key(...p);if(visited.has(a)||!near(...p))continue;visited.add(a);const id=block(...p),n=state.kernel.normal(p),axis=n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs))),down=[0,0,0];down[axis]=-Math.sign(n[axis]);const q=p.map((v,i)=>v+down[i]);
   if(id===ids.sand||id===ids.gravel){if(!block(...q)){set(...q,id);set(...p,0);}}
   if(id===ids.water||id===ids.lava){const other=id===ids.water?ids.lava:ids.water;for(const d of state.kernel.dirs){const v=p.map((n,i)=>n+d[i]);if(block(...v)===other){set(...(id===ids.lava?p:v),ids.obsidian);}}
    if(state.meta.get(a)!==15){if(!block(...q)){set(...q,id,15);}else for(const d of state.kernel.dirs.filter(d=>!d[axis])){const v=p.map((n,i)=>n+d[i]);if(!block(...v))set(...v,id,15);}}
   }
  }
 }
 function serialize(){return {version:1,config:state.config,edits:[...state.edits],meta:[...state.meta],tiles:[...state.tiles],time:state.time,weather:state.weather,boots:state.boots,steadfast:state.steadfast,pregen:{done:state.pregen.done,total:state.pregen.total,mode:state.pregen.mode},gravity:null};}
 function restore(data){if(!data||!Object.keys(data).length)return;if(data.version!==1||!Array.isArray(data.edits)||data.edits.length>32768)throw Error('Invalid planet save');const bounds=state.kernel.r+64,valid=k=>typeof k==='string'&&/^-?\d+,-?\d+,-?\d+$/.test(k)&&k.split(',').every(n=>Math.abs(+n)<=bounds);
  for(const [k,id]of data.edits)if(!valid(k)||!Number.isInteger(id)||!E.Blocks.byId[id])throw Error('Invalid planet cell');
  if(!Array.isArray(data.tiles)||data.tiles.length>2048||!Array.isArray(data.meta)||data.meta.length>32768)throw Error('Invalid planet metadata');
  for(const [k,m]of data.meta)if(!valid(k)||!Number.isInteger(m)||m<0||m>255)throw Error('Invalid cell metadata');
  for(const [k,t]of data.tiles)if(!valid(k)||t?.type!=='chest'||!Array.isArray(t.slots)||t.slots.length!==27||t.slots.some(s=>s!==null&&(!E.Items.get(s.name)||!Number.isInteger(s.count)||s.count<1||s.count>64)))throw Error('Invalid planetary container');
  state.edits=new Map(data.edits);state.meta=new Map(data.meta);state.tiles=new Map(data.tiles);state.time=Number.isFinite(data.time)?Math.max(0,data.time)%24000:6000;state.weather=data.weather===1?1:0;state.boots=!!data.boots;state.steadfast=Number.isFinite(data.steadfast)?Math.max(0,Math.min(60,data.steadfast)):0;state.cache.clear();state.revision++;
 }
 function reset(){state.epoch++;for(const t of [...state.chunks.values()])disposeChunk(t);signature='';queue=[];if(prejob)prejob.cancel();prejob=null;state.pregen.running=false;}
 function dispose(){reset();if(far){far.geometry.dispose();far.material.dispose();}material.dispose();cache.close();group.parent?.remove(group);}
 // Generate real surface-band voxel meshes into optional IndexedDB, not
 // thousands of active chunks. The deep homogeneous core stays implicit.
 async function pregenerate(mode,onProgress=()=>{}){
  if(state.pregen.running)return false;if(mode==='none')return true;
  const epoch=state.epoch,r=state.kernel.r,addresses=new Map(),selected=mode==='face'?[config.start]:[0,1,2,3,4,5];
  for(const face of selected)for(let u=-r+8;u<r;u+=16)for(let v=-r+8;v<r;v+=16)for(const depth of [-16,0,16]){const at=state.kernel.point(face,u,v,depth),a=at.map(n=>Math.floor(n/16));addresses.set(a.join(','),a);}
  state.pregen={running:true,done:0,total:addresses.size,cursor:0,mode};
  try{for(const [a,coords]of addresses){if(epoch!==state.epoch||!state.pregen.running)return false;let data=await cache.get(a);if(!data){prejob=ctx.workers.submit('cubic_planet.mesh',{priority:'background',key:'pregen:'+a,payload:{config:state.config,ids,defs,cx:coords[0],cy:coords[1],cz:coords[2],edits:[]}});data=await prejob.promise;if(epoch!==state.epoch)return false;await cache.put(a,data);}state.pregen.done++;onProgress({...state.pregen});await new Promise(r=>setTimeout(r,0));}return true;
  }catch(e){if(e.code!=='CANCELLED')state.error=e.message;return false;}finally{if(epoch===state.epoch)state.pregen.running=false;prejob=null;}
 }
 function cancelPregen(){state.pregen.running=false;prejob?.cancel();prejob=null;}

 return {state,ids,defs,group,material,block,set,tile,update,tick,serialize,restore,reset,dispose,dirty,key,chunk,payload,makeGeometry,rebuildFar,pregenerate,cancelPregen,cache,get far(){return far;}};
};
