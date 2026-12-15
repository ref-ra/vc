const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{createServer}=require('node:http');
const {chromium}=require('playwright-core'),mod=require('@sparticuz/chromium'),binary=mod.default||mod;
test('30-chunk horizon, bounded surface LOD and near-first exploration',{timeout:180000},async t=>{
  const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8'),errors=[];
  const server=createServer((q,r)=>{if(q.url!=='/'){r.writeHead(404);r.end();return;}r.setHeader('Content-Type','text/html');r.end(html);});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args,headless:true});t.after(()=>browser.close());const context=await browser.newContext({viewport:{width:1000,height:650}}),page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(e.type()==='error'&&/WebGL|shader|THREE\./i.test(e.text()))errors.push(e.text());});
  await context.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
  await page.goto(`http://127.0.0.1:${server.address().port}`);await page.waitForFunction(()=>WorldAtmosphere.group&&EngineWorkers);
  await page.evaluate(()=>{Game.loop=()=>{};Game.paused=true;Settings.preset('Low');Game.start('view-lod',null,{type:'flat',rules:{structures:false,hostiles:false}});Game.ready=Game.running=true;Game.paused=false;window.sleep=ms=>new Promise(r=>setTimeout(r,ms));window.nativeSite=(cx=0,cz=0)=>{const c=new Chunk(cx,cz);c.state=CH_LIT;c.sky.fill(15);c.biomes.fill(BIO_PLAINS);for(let x=0;x<16;x++)for(let z=0;z<16;z++)for(let y=60;y<=63;y++)c.blocks[bidx(x,y,z)]=y===63?B.grass_block:B.stone;c.recomputeHeights();world.chunks.set(c.key,c);world.lastChunk=null;return c;};});
  await t.test('all three controls, persisted settings, camera clip and fog support 20 and 30 rather than silently clamping at 12',async()=>{
    const r=await page.evaluate(()=>{
      const max=[...document.querySelectorAll('#rd-input,#rd-slider,[data-setting="distance"]')].map(e=>+e.max);Settings.setDistance(20);Game.camera.position.set(0,80,0);Sky.update(0,Game.camera,Game.scene);Environment.update(0);const twenty={far:Game.scene.fog.far,near:Game.scene.fog.near,density:Mesher.material.uniforms.uFogEnvironment.value.x};
      Settings.setDistance(30);Sky.update(0,Game.camera,Game.scene);Environment.update(0);const thirty={far:Game.scene.fog.far,near:Game.scene.fog.near,density:Mesher.material.uniforms.uFogEnvironment.value.x};return {max,twenty,thirty,chosen:Settings.value.distance,actual:ChunkManager.renderDistance,clip:Game.camera.far,persisted:JSON.parse(localStorage.getItem(Settings.key)).distance,adaptive:Settings.value.adaptiveDistance};
    });assert.deepEqual(r.max,[30,30,30]);assert.equal(r.chosen,30);assert.equal(r.actual,30);assert.equal(r.persisted,30);assert.equal(r.twenty.far,320);assert.equal(r.thirty.far,480);assert.equal(r.thirty.near,360);assert.ok(r.clip>700);assert.ok(r.thirty.density<r.twenty.density);assert.equal(r.adaptive,false);
  });
  await t.test('distance fog changes actual GPU pixels instead of only changing the slider number',async()=>{
    const r=await page.evaluate(()=>{
      const scene=new THREE.Scene();scene.fog=new THREE.Fog(0xff00ff,1,32);const camera=new THREE.PerspectiveCamera(45,1,.1,1000),b=new MeshBuilder(),cl=[[15,0,3],[15,0,3],[15,0,3],[15,0,3]];Mesher.emitFace(b,FACE_PZ,-20,0,-100,20,40,-100,Blocks.byId[B.stone].tiles[0],cl,WHITE_RGB,1,null,false);const mesh=new THREE.Mesh(b.toGeometry(),Mesher.material);scene.add(mesh);camera.position.set(0,20,0);camera.lookAt(0,20,-100);const u=Mesher.material.uniforms;u.uAtmosphere.value=0;WorldAtmosphere.fogUniforms.uRegionEnabled.value=0;u.uSkyBright.value=1;const target=new THREE.WebGLRenderTarget(16,16),pixels=new Uint8Array(4);const sample=far=>{scene.fog.near=far*.75;scene.fog.far=far;Game.renderer.setRenderTarget(target);Game.renderer.render(scene,camera);Game.renderer.readRenderTargetPixels(target,8,8,1,1,pixels);Game.renderer.setRenderTarget(null);return [...pixels];};try{return {short:sample(32),long:sample(480)};}finally{mesh.geometry.dispose();target.dispose();}
    });assert.ok(r.short[0]>245&&r.short[1]<10&&r.short[2]>245,JSON.stringify(r));assert.ok(Math.abs(r.long[0]-r.long[1])<20&&r.long[1]>20,JSON.stringify(r));assert.deepEqual(errors,[]);
  });
  await t.test('LOD worker uses the exact seeded terrain sampler, with validated bounded buffers and cooperative fallback parity',async()=>{
    const r=await page.evaluate(async()=>{
      const p={seed:'lod-parity',worldType:'infinite',tx:-3,tz:2,step:8},ctx={check(){},async cooperate(){}};
      const direct=await terrainLodJob(p,ctx),worker=await EngineWorkers.submit('terrain.lod',{payload:p,priority:'high'}).promise,cooperative=await EngineWorkers.submit('terrain.lod',{payload:p,forceFallback:true}).promise;
      const terrain=Object.create(Terrain);terrain.init(p.seed,p.worldType);const exact=[...direct.height].every((h,i)=>h===Math.max(terrain.sample(p.tx*64+Math.floor(i/9)*8,p.tz*64+(i%9)*8).h+1,SEA_LEVEL+.875));
      const spec=EngineWorkers.registry.get('terrain.lod');return {exact,worker:worker.height.every((n,i)=>n===direct.height[i])&&worker.biome.every((n,i)=>n===direct.biome[i]),fallback:cooperative.height.every((n,i)=>n===direct.height[i]),bad:!spec.validate({...p,step:1})&&!spec.validate({...p,tx:Infinity})&&!spec.validateResult({height:new Float32Array(81).fill(NaN),biome:new Uint8Array(81)}),size:direct.height.length};
    });for(const k of ['exact','worker','fallback','bad'])assert.equal(r[k],true,k);assert.equal(r.size,81);
  });
  await t.test('a delayed first generation job cannot block another ready nearby chunk from committing',async()=>{
    const r=await page.evaluate(async()=>{
      world.reset('head-of-line');Terrain.init('head-of-line','flat');ChunkManager.pcx=ChunkManager.pcz=0;ChunkManager.needsScan=false;const blocked=new Chunk(0,0),ready=new Chunk(1,0);world.chunks.set(blocked.key,blocked);world.chunks.set(ready.key,ready);ready.baseReady=await terrainJob({seed:'head-of-line',worldType:'flat',cx:1,cz:0},{check(){},async cooperate(){}});ChunkManager.genQueue=[blocked,ready];ChunkManager.genHead=0;const original=WorkerIntegration.generation;WorkerIntegration.generation=()=>{};Game.ready=false;
      try{ChunkManager.update(.5,.5,20);return {blocked:blocked.state,ready:ready.state,head:ChunkManager.genHead};}finally{WorkerIntegration.generation=original;Game.ready=true;}
    });assert.equal(r.blocked,0);assert.ok(r.ready>=1);assert.equal(r.head,0);
  });
  await t.test('three LOD resolutions reduce geometry, preserve finite textured surfaces and share the live atlas without per-chunk texture loads',async()=>{
    const r=await page.evaluate(async()=>{
      world.reset('lod-geometry');Terrain.init('lod-geometry','infinite');ChunkManager.pcx=ChunkManager.pcz=0;ChunkManager.renderDistance=30;const result=[];
      for(const step of [4,8,16]){const tile={tx:0,tz:0,step,mask:''},data=await terrainLodJob({seed:'lod-geometry',worldType:'infinite',tx:0,tz:0,step},{check(){},async cooperate(){}});TerrainLOD.build(tile,data);const g=tile.mesh.geometry;result.push({step,triangles:g.index.count/3,finite:[...g.attributes.position.array].every(Number.isFinite),textured:g.attributes.tile.count===g.attributes.position.count&&g.attributes.uv.count===g.attributes.position.count,shared:tile.mesh.material===Mesher.material&&tile.mesh.material.uniforms.uAtlas.value===Atlas.texture,ranges:tile.ranges.length});TerrainLOD.dispose(tile);}
      return {result,blocks:world.chunks.size};
    });assert.equal(r.blocks,0);for(const row of r.result){assert.ok(row.finite&&row.textured&&row.shared);assert.equal(row.ranges,16);}assert.ok(r.result[0].triangles>r.result[1].triangles&&r.result[1].triangles>r.result[2].triangles);t.diagnostic(JSON.stringify(r.result));
  });
  await t.test('native publication atomically masks its exact LOD footprint, including edits, while unloaded footprints restore without changing saved data',async()=>{
    const r=await page.evaluate(async()=>{
      world.reset('lod-handoff');Terrain.init('lod-handoff','flat');ChunkManager.pcx=ChunkManager.pcz=0;ChunkManager.renderDistance=30;const tile={key:chunkKey(0,0),tx:0,tz:0,step:4,mask:''};TerrainLOD.tiles.set(tile.key,tile);TerrainLOD.build(tile,await terrainLodJob({seed:'lod-handoff',worldType:'flat',tx:0,tz:0,step:4},{check(){},async cooperate(){}}));const before=tile.mask,indices=tile.mesh.geometry.drawRange.count,c=nativeSite();Mesher.buildChunk(c);TerrainLOD.visibility(tile);const masked=tile.mask[0]==='0'&&tile.mesh.geometry.drawRange.count<indices&&c.mesh.visible;world.setBlock(8,64,8,B.gold_block);TerrainLOD.visibility(tile);const edits=tile.mask[0]==='0'&&world.getBlock(8,64,8)===B.gold_block,stored=world.serializeChunk(c);ChunkManager.disposeMesh(c);world.chunks.delete(c.key);world.lastChunk=null;TerrainLOD.visibility(tile);return {before:before==='1111111111111111',masked,edits,restored:tile.mask==='1111111111111111'&&tile.mesh.geometry.drawRange.count===indices,save:stored.b.includes(B.gold_block),onlyNative:!('lod' in stored)};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await t.test('persisted LOD toggle is independent of presets; off uses native detail and on restores previews immediately',async()=>{
    const r=await page.evaluate(()=>{
      Settings.setDistance(8);const el=document.querySelector('[data-setting="lod"]');el.checked=false;el.dispatchEvent(new Event('input'));const off=!Settings.value.lod&&TerrainLOD.tiles.size===0&&ChunkManager.detailDistance()===8&&JSON.parse(localStorage.getItem(Settings.key)).lod===false;
      Settings.preset('High');const preset=Settings.value.lod===false;Settings.setDistance(8);ChunkManager.update(player.x,player.z,0);const native=world.chunks.size===(2*(8+3)+1)**2;
      return {off,preset,native,label:el.parentElement.textContent};
    });assert.ok(r.off&&r.preset&&r.native,JSON.stringify(r));assert.match(r.label,/LOD/);
    const second=await page.context().newPage();await second.goto(page.url());await second.waitForFunction(()=>WorldAtmosphere.group&&EngineWorkers);assert.equal(await second.evaluate(()=>Settings.value.lod),false);await second.evaluate(()=>{Game.loop=()=>{};EngineWorkers.shutdown();});await second.close();
    const on=await page.evaluate(()=>{const el=document.querySelector('[data-setting="lod"]');el.checked=true;el.dispatchEvent(new Event('input'));Settings.setDistance(30);return Settings.value.lod&&JSON.parse(localStorage.getItem(Settings.key)).lod===true&&ChunkManager.detailDistance()===6&&TerrainLOD.tiles.size>0;});assert.equal(on,true);assert.deepEqual(errors,[]);
  });
  await t.test('every newly exposed footprint gets a coarse polygon even before workers finish, across negative coordinates, rapid moves and new world seeds',async()=>{
    const r=await page.evaluate(()=>{
      const enqueue=WorkerIntegration.enqueue,rows=[];WorkerIntegration.enqueue=()=>null;
      try{for(const [seed,cx,cz]of [['lod-new-A',0,0],['lod-new-B',-127,93],['lod-new-C',154,-311]]){
        world.reset(seed);Terrain.init(seed,'infinite');Game.ready=false;ChunkManager.pcx=cx;ChunkManager.pcz=cz;ChunkManager.renderDistance=30;TerrainLOD.update(0);let holes=0;
        for(let x=cx-30;x<=cx+30;x++)for(let z=cz-30;z<=cz+30;z++){const tile=TerrainLOD.tiles.get(chunkKey(Math.floor(x/4),Math.floor(z/4))),slot=(x-Math.floor(x/4)*4)*4+z-Math.floor(z/4)*4;if(!tile?.mesh?.visible||tile.mask[slot]!=='1')holes++;}
        rows.push({holes,tiles:TerrainLOD.tiles.size,approximate:[...TerrainLOD.tiles.values()].every(t=>t.approximate),ready:Game.ready,world:world.chunks.size});
      }return rows;}finally{WorkerIntegration.enqueue=enqueue;Game.ready=true;}
    });for(const row of r){assert.equal(row.holes,0,JSON.stringify(r));assert.equal(row.world,0);assert.equal(row.approximate,true);assert.equal(row.ready,false);assert.ok(row.tiles<=289);}assert.deepEqual(errors,[]);
  });
  await t.test('hidden or detached native meshes cannot suppress their LOD polygon and leave an empty footprint',async()=>{
    const r=await page.evaluate(()=>{
      world.reset('lod-native-visibility');Terrain.init('lod-native-visibility','flat');ChunkManager.pcx=ChunkManager.pcz=0;ChunkManager.renderDistance=8;TerrainLOD.update(0);const tile=TerrainLOD.tiles.get(chunkKey(0,0)),c=nativeSite();Mesher.buildChunk(c);TerrainLOD.update(0);const published=tile.mask[0]==='0';c.mesh.visible=false;TerrainLOD.update(0);const hidden=tile.mask[0]==='1';c.mesh.visible=true;Game.scene.remove(c.mesh);TerrainLOD.update(0);const detached=tile.mask[0]==='1';Game.scene.add(c.mesh);TerrainLOD.update(0);return {published,hidden,detached,restored:tile.mask[0]==='0'};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await t.test('worker refinement replaces coarse safety surfaces without dropping coverage or leaking the replaced geometry',async()=>{
    const r=await page.evaluate(async()=>{
      const start=performance.now();let lost=false;const old=[...TerrainLOD.tiles.values()].filter(t=>t.approximate).map(t=>t.mesh);while(performance.now()-start<12000){TerrainLOD.update(2);for(const tile of TerrainLOD.tiles.values())if(!tile.mesh)lost=true;if([...TerrainLOD.tiles.values()].every(t=>!t.approximate&&t.builtStep===t.step))break;await sleep(4);}
      const refined=[...TerrainLOD.tiles.values()].every(t=>!t.approximate&&t.builtStep===t.step),replaced=old.every(m=>!Game.scene.children.includes(m)),sealed=[...TerrainLOD.tiles.values()].every(t=>{const y=t.mesh.geometry.attributes.position;let low=Infinity;for(let i=0;i<y.count;i++)low=Math.min(low,y.getY(i));return low<=0;});return {lost,refined,replaced,sealed};
    });assert.equal(r.lost,false);assert.ok(r.refined&&r.replaced&&r.sealed,JSON.stringify(r));assert.deepEqual(errors,[]);
  });
  await t.test('real 30-chunk streaming reaches a complete distant horizon with bounded native allocation, then prioritizes exploration after a move',async()=>{
    const r=await page.evaluate(async()=>{
      Settings.setDistance(30);Game.start('lod-stream-bench',null,{type:'flat',rules:{hostiles:false,structures:false}});Game.ready=false;const start=performance.now();let readyMs=0,firstHorizon=0;
      while(performance.now()-start<35000){ChunkManager.update(player.x,player.z,4);if(!readyMs&&ChunkManager.isReady(player.x,player.z)){readyMs=performance.now()-start;Game.ready=true;Game.settleSpawn();}if(TerrainLOD.snapshot().visible&&!firstHorizon)firstHorizon=performance.now()-start;if(readyMs&&ChunkManager.progress()===1)break;await sleep(4);}
      const before={readyMs,firstHorizon,fullMs:performance.now()-start,coverage:ChunkManager.progress(),chunks:world.chunks.size,...TerrainLOD.snapshot()};
      player.x+=96;const moveStart=performance.now();let movedReady=false;
      while(performance.now()-moveStart<12000){ChunkManager.update(player.x,player.z,4);if(ChunkManager.isReady(player.x,player.z)){movedReady=true;break;}await sleep(4);}
      return {before,moveMs:performance.now()-moveStart,movedReady,chunks:world.chunks.size,tiles:TerrainLOD.tiles.size,requests:[...EngineWorkers.tasks.values()].filter(t=>t.type==='terrain.lod').length,worldFar:!world.getChunk(ChunkManager.pcx+30,ChunkManager.pcz),failures:EngineWorkers.metrics.initializationFailures};
    });assert.ok(r.before.readyMs>0&&r.before.readyMs<10000,JSON.stringify(r));assert.equal(r.before.coverage,1,JSON.stringify(r));assert.ok(r.before.chunks<=441&&r.chunks<=441,JSON.stringify(r));assert.ok(r.tiles<=289&&r.requests<=2,JSON.stringify(r));assert.equal(r.movedReady,true,JSON.stringify(r));assert.equal(r.worldFar,true);assert.equal(r.failures,0);assert.deepEqual(errors,[]);t.diagnostic(JSON.stringify(r));
  });
  await t.test('exploring beyond the prefetched native ring still loads actual collision/lighting/meshes, not just a distant proxy',async()=>{
    const r=await page.evaluate(async()=>{
      player.x+=320;player.z-=224;const start=performance.now();let ready=false;
      while(performance.now()-start<12000){ChunkManager.update(player.x,player.z,4);if(ChunkManager.isReady(player.x,player.z)){ready=true;break;}await sleep(4);}
      const cx=ChunkManager.pcx,cz=ChunkManager.pcz,near=[];for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){const c=world.getChunk(cx+x,cz+z);near.push(!!(c&&c.state===CH_LIT&&c.meshed&&c.mesh?.visible&&c.sky.some(n=>n>0)));}
      return {ready,near,ms:performance.now()-start,chunks:world.chunks.size,tiles:TerrainLOD.tiles.size};
    });assert.equal(r.ready,true,JSON.stringify(r));assert.ok(r.near.every(Boolean),JSON.stringify(r));assert.ok(r.chunks<=441&&r.tiles<=289);t.diagnostic(JSON.stringify(r));
  });
  await t.test('decreasing distance unloads native/LOD geometry and cancels stale work; world reset leaves no horizon jobs or meshes',async()=>{
    const r=await page.evaluate(()=>{
      const old=[...TerrainLOD.tiles.values()].map(t=>t.mesh).filter(Boolean),scope=WorkerIntegration.scope();Settings.setDistance(2);ChunkManager.update(player.x,player.z,4);const reduced=TerrainLOD.tiles.size<=4&&world.chunks.size<=169,removed=old.filter(m=>!Game.scene.children.includes(m)).length;
      world.reset('lod-reset');return {reduced,removed,tiles:TerrainLOD.tiles.size,queue:TerrainLOD.queue.length,oldJobs:[...EngineWorkers.tasks.values()].filter(t=>t.scope===scope).length,oldMeshes:old.filter(m=>Game.scene.children.includes(m)).length};
    });assert.equal(r.reduced,true);assert.ok(r.removed>0);for(const k of ['tiles','queue','oldJobs','oldMeshes'])assert.equal(r[k],0,k+JSON.stringify(r));
  });
  await t.test('low-uniform renderer compiles the LOD material path and shares square edge fog',async()=>{
    const r=await page.evaluate(async()=>{
      Terrain.init('lod-low','flat');ChunkManager.pcx=ChunkManager.pcz=0;ChunkManager.renderDistance=30;const tile={tx:0,tz:-1,step:8,mask:''};TerrainLOD.build(tile,await terrainLodJob({seed:'lod-low',worldType:'flat',tx:0,tz:-1,step:8},{check(){},async cooperate(){}}));const original=tile.mesh.material,mat=original.clone();mat.fragmentShader=CHUNK_FALLBACK_FRAG;mat.needsUpdate=true;tile.mesh.material=mat;Game.camera.position.set(8,76,8);Game.camera.lookAt(8,64,-20);Sky.update(0,Game.camera,Game.scene);Game.renderer.render(Game.scene,Game.camera);const square=mat.fragmentShader.includes('max(abs(vWorld.x-cameraPosition.x)');TerrainLOD.dispose(tile);mat.dispose();return {square};
    });assert.equal(r.square,true);assert.deepEqual(errors,[]);
  });
  await page.evaluate(()=>{Game.stop();EngineWorkers.shutdown();});
});
