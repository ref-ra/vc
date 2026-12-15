/* Bounded, visual-only surface LOD. Native chunks remain authoritative for play. */
async function terrainLodJob(p,ctx){
  const terrain=Object.create(Terrain);terrain.init(p.seed,p.worldType);
  const n=64/p.step+1,height=new Float32Array(n*n),biome=new Uint8Array(n*n);
  for(let x=0;x<n;x++){for(let z=0;z<n;z++){
    const s=terrain.sample(p.tx*64+x*p.step,p.tz*64+z*p.step),i=x*n+z;
    height[i]=Math.max(s.h+1,SEA_LEVEL+.875);biome[i]=s.biome;
  }ctx.check();await ctx.cooperate();}
  return {height,biome};
}
const TerrainLOD={
  tiles:new Map(),queue:[],epoch:-1,signature:'',enabled:false,
  active(){return Settings.value.lod!==false&&this.supported();},
  supported(){return VoxelRuntime.dimensions.active==='engine:overworld'&&!Nether.active();},
  init(){
    Events.on('worldReset',()=>this.reset());
    Events.on('atlasRebuilt',()=>{this.reset();});
    Events.on('chunkMeshed',c=>{const t=this.tiles.get(chunkKey(Math.floor(c.cx/4),Math.floor(c.cz/4)));if(t)t.mask='';});
  },
  reset(){for(const t of this.tiles.values())this.dispose(t);this.tiles.clear();this.queue=[];this.signature='';this.epoch=world.epoch;},
  dispose(t){if(t.job)t.job.cancel();t.job=null;if(t.mesh){ChunkManager.scene.remove(t.mesh);t.mesh.geometry.dispose();t.mesh=null;}},
  scan(){
    const cx=ChunkManager.pcx,cz=ChunkManager.pcz,rd=ChunkManager.renderDistance,key=[world.epoch,cx,cz,rd,this.active()].join(':');
    if(key===this.signature)return;this.signature=key;this.enabled=this.active();
    if(!this.enabled){this.reset();return;}
    const keep=new Set();this.queue=[];
    for(let tx=Math.floor((cx-rd)/4);tx<=Math.floor((cx+rd)/4);tx++)for(let tz=Math.floor((cz-rd)/4);tz<=Math.floor((cz+rd)/4);tz++){
      const k=chunkKey(tx,tz),d=Math.max(Math.abs(tx*4+1.5-cx),Math.abs(tz*4+1.5-cz)),step=d<9?4:d<19?8:16;keep.add(k);
      let t=this.tiles.get(k);if(!t){t={key:k,tx,tz,step,mask:'',retry:0};this.tiles.set(k,t);}
      // Keep old geometry until replacement is ready. Jobs are never duplicated.
      if(t.step!==step){if(t.job)t.job.cancel();t.job=null;t.ready=null;t.step=step;}
      t.distance=d;if(!t.mesh)this.cover(t);this.visibility(t);if(t.approximate||t.builtStep!==step)this.queue.push(t);
      if(t.job)t.job.setPriority(d<4?'normal':'low',d);
    }
    for(const [k,t]of this.tiles)if(!keep.has(k)){this.dispose(t);this.tiles.delete(k);}
    this.queue.sort((a,b)=>a.distance-b.distance);
  },
  invalidateChunk(c){const t=this.tiles.get(chunkKey(Math.floor(c.cx/4),Math.floor(c.cz/4)));if(t)t.mask='';},
  // Immediate, low-cost safety surface. Four seeded corner samples interpolate
  // a shared-edge grid; worker samples replace it without removing coverage.
  cover(t){
    const sample=(x,z)=>Terrain.sample(t.tx*64+x,t.tz*64+z),corners=[sample(0,0),sample(64,0),sample(0,64),sample(64,64)];
    const height=new Float32Array(25),biome=new Uint8Array(25);
    for(let x=0;x<5;x++)for(let z=0;z<5;z++){
      const h=lerp(lerp(corners[0].h,corners[1].h,x/4),lerp(corners[2].h,corners[3].h,x/4),z/4);
      height[x*5+z]=Math.max(h+1,SEA_LEVEL+.875);biome[x*5+z]=corners[(x>=2?1:0)+(z>=2?2:0)].biome;
    }
    const target=t.step;t.step=16;this.build(t,{height,biome});t.step=target;t.approximate=true;
  },
  visibility(t){
    if(!t.mesh)return;
    const cx=ChunkManager.pcx,cz=ChunkManager.pcz,rd=ChunkManager.renderDistance;let mask='';
    for(let x=0;x<4;x++)for(let z=0;z<4;z++){
      const wx=t.tx*4+x,wz=t.tz*4+z,c=world.getChunk(wx,wz);
      // Never paint a height field over real caves, water, edited blocks or builds.
      const meshes=c?[c.mesh,c.waterMesh,c.glassMesh].filter(Boolean):[];
      const native=!!c?.meshed&&(!meshes.length||meshes.some(m=>m.visible&&m.parent===ChunkManager.scene));
      mask+=Math.max(Math.abs(wx-cx),Math.abs(wz-cz))<=rd&&!native?'1':'0';
    }
    if(mask===t.mask)return;t.mask=mask;
    const indices=[];for(let i=0;i<16;i++)if(mask[i]==='1'){const [a,b]=t.ranges[i];for(let j=a;j<b;j++)indices.push(t.indices[j]);}
    const g=t.mesh.geometry;g.index.array.set(indices);g.index.needsUpdate=true;g.setDrawRange(0,indices.length);t.mesh.visible=indices.length>0;
  },
  build(t,data){
    const builder=this.builder||(this.builder=new MeshBuilder()),ranges=[],step=t.step,n=64/step+1;builder.reset();
    const point=(x,z)=>({y:data.height[(x/step)*n+z/step],bio:data.biome[(x/step)*n+z/step]});
    const quad=(points,tile,tint,shade=1)=>{const ids=points.map(([x,y,z],i)=>builder.vertex(x,y,z,(i===1||i===2)?step:0,i<2?step:0,tile,shade,0,...tint));builder.quad(...ids,false);};
    for(let cx=0;cx<4;cx++)for(let cz=0;cz<4;cz++){
      const begin=builder.index.n;
      for(let x=cx*16;x<(cx+1)*16;x+=step)for(let z=cz*16;z<(cz+1)*16;z+=step){
        const a=point(x,z),b=point(x+step,z),c=point(x+step,z+step),d=point(x,z+step),bio=BIOMES[a.bio];
        const water=a.y<=SEA_LEVEL+1,ice=water&&[BIO_SNOWY,BIO_POLAR_OCEAN].includes(a.bio);
        let id=water?(ice?B.ice:B.water):a.bio===BIO_ANTARCTIC?B.snow:a.bio===BIO_BADLANDS?B.sandstone:[BIO_DESERT,BIO_BEACH].includes(a.bio)?B.sand:a.bio===BIO_MOUNTAINS?(a.y>93?B.snow:B.stone):a.bio===BIO_SNOWY?B.snow:B.grass_block;
        const def=Blocks.byId[id],tile=def.tiles[FACE_PY],tint=Mesher.tintFor(def,FACE_PY,bio);
        quad([[x,d.y,z+step],[x+step,c.y,z+step],[x+step,b.y,z],[x,a.y,z]],tile,tint);
        // Skirts bridge mixed-resolution and native/LOD boundaries, without
        // overlapping the top of an already-published native chunk. Reach the
        // surface-world base so even a large safety/exact height mismatch seals.
        if(x===cx*16)quad([[x,Math.min(0,a.y-12),z],[x,Math.min(0,d.y-12),z+step],[x,d.y,z+step],[x,a.y,z]],tile,tint,.7);
        if(x+step===(cx+1)*16)quad([[x+step,Math.min(0,c.y-12),z+step],[x+step,Math.min(0,b.y-12),z],[x+step,b.y,z],[x+step,c.y,z+step]],tile,tint,.7);
        if(z===cz*16)quad([[x+step,Math.min(0,b.y-12),z],[x,Math.min(0,a.y-12),z],[x,a.y,z],[x+step,b.y,z]],tile,tint,.8);
        if(z+step===(cz+1)*16)quad([[x,Math.min(0,d.y-12),z+step],[x+step,Math.min(0,c.y-12),z+step],[x+step,c.y,z+step],[x,d.y,z+step]],tile,tint,.8);
      }
      ranges.push([begin,builder.index.n]);
    }
    const geometry=builder.toGeometry();if(!geometry)return;geometry.index.setUsage(THREE.DynamicDrawUsage);
    const mesh=new THREE.Mesh(geometry,this.material());mesh.position.set(t.tx*64,0,t.tz*64);mesh.matrixAutoUpdate=false;mesh.updateMatrix();
    if(t.mesh){ChunkManager.scene.remove(t.mesh);t.mesh.geometry.dispose();}
    t.mesh=mesh;t.indices=builder.index.slice();t.ranges=ranges;t.builtStep=t.step;t.approximate=false;t.mask='';ChunkManager.scene.add(mesh);this.visibility(t);
  },
  material(){
    // Reuse atlas, lighting, distance/region fog, and low-uniform shader fallback.
    // Shared material means resource-pack/sky/fog changes are immediate, no fetch
    // or per-tile texture upload and no extra shader programs.
    return Mesher.material;
  },
  update(budget=1.5){
    if(this.epoch!==world.epoch){this.reset();this.epoch=world.epoch;}
    if(!Terrain.nCont||!Number.isFinite(ChunkManager.pcx)||Math.abs(ChunkManager.pcx)>32768)return;
    this.scan();if(!this.enabled)return;
    const start=performance.now();let jobs=0;for(const t of this.tiles.values())if(t.job)jobs++;
    // At most one completed tile upload/frame; nearest missing detail wins.
    for(const t of this.queue){
      if(t.ready){const data=t.ready;t.ready=null;this.build(t,data);break;}
      if(performance.now()-start>=budget)break;
    }
    for(const t of this.queue){
      if(t.mesh&&!t.approximate&&t.builtStep===t.step||t.job||t.ready||performance.now()<t.retry)continue;
      if(jobs>=2||performance.now()-start>=budget)break;
      const epoch=world.epoch,step=t.step;
      const job=WorkerIntegration.enqueue('terrain.lod',{scope:WorkerIntegration.scope(),key:'lod:'+t.key,priority:t.distance<4?'normal':'low',distance:t.distance,payload:{seed:String(world.seed),worldType:Terrain.worldType,tx:t.tx,tz:t.tz,step}});
      if(!job){t.retry=performance.now()+250;continue;}t.job=job;jobs++;
      job.promise.then(data=>{if(world.epoch===epoch&&this.tiles.get(t.key)===t&&t.step===step&&t.job===job)t.ready=data;}).catch(e=>{if(e.code!=='CANCELLED')t.retry=performance.now()+1000;}).finally(()=>{if(t.job===job)t.job=null;});
    }
    // Publishing native chunks dirties only their owning tile's mask.
    for(const t of this.tiles.values())if(t.mesh&&(!t.mask||t.distance<ChunkManager.detailDistance()+6))this.visibility(t);
  },
  snapshot(){let triangles=0,visible=0,pending=0;for(const t of this.tiles.values()){if(t.mesh?.visible){visible++;triangles+=t.mesh.geometry.drawRange.count/3;}if(t.job||t.ready)pending++;}return {tiles:this.tiles.size,visible,triangles,pending,detailRadius:ChunkManager.detailDistance()};}
};
