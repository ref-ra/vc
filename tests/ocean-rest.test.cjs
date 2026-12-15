const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createServer}=require('node:http');
const {chromium}=require('playwright-core'),mod=require('@sparticuz/chromium'),binary=mod.default||mod;
test('ocean and rest refinements: real depth, bounded shared workers, steady light and bed choices',{timeout:180000},async t=>{
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');assert.ok(html.includes(fs.readFileSync(path.join(__dirname,'../runtime/deep-ocean.js'),'utf8')));
  const server=createServer((q,r)=>{r.setHeader('Content-Type','text/html');r.end(q.url==='/'?html:'');});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args,headless:true});t.after(()=>browser.close());const page=await browser.newPage({viewport:{width:960,height:640},hasTouch:true}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(e.type()==='error'&&/WebGL|shader|THREE\./i.test(e.text()))errors.push(e.text());});
  await page.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
  await page.goto(`http://127.0.0.1:${server.address().port}`);await page.waitForFunction(()=>WorldAtmosphere.group&&Beds.menu&&EngineWorkers);
  await page.evaluate(()=>{
    Game.loop=()=>{};Game.start('mariana-regression',null,{type:'infinite',rules:{hostiles:false,structures:false}});Game.running=Game.ready=true;Game.paused=false;Game.mode='creative';
    ChunkManager.pcx=ChunkManager.pcz=0;ChunkManager.genQueue=[];ChunkManager.needsScan=false;
    window.oceanSeed=Terrain.seed;window.trench=null;
    for(let rx=-16;rx<=16&&!window.trench;rx++)for(let rz=-16;rz<=16;rz++){
      const t=Terrain.trenchAt(rx*4096+2048,rz*4096+2048);if(t.cx===undefined)continue;
      const x=Math.floor(t.cx),z=Math.floor(t.cz),s=Terrain.sample(x,z);if(s.h<-1200){window.trench={...t,x,z,h:s.h,cx:x>>4,cz:z>>4};break;}
    }
    if(!window.trench)throw Error('No genuine trench found');
    window.loadOcean=(x,z)=>{const cx=x>>4,cz=z>>4;for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++){const c=new Chunk(cx+dx,cz+dz);c.state=CH_LIT;c.sky.fill(15);c.biomes.fill(BIO_TRENCH);for(let a=0;a<16;a++)for(let b=0;b<16;b++)for(let y=0;y<=SEA_LEVEL;y++)c.blocks[bidx(a,y,b)]=B.water;c.recomputeHeights();world.chunks.set(c.key,c);}world.lastChunk=null;ChunkManager.pcx=cx;ChunkManager.pcz=cz;};
    loadOcean(trench.x,trench.z);Player.reset([trench.x+.5,-700,trench.z+.5]);TouchControls.enabled=true;Input.reset();$('loading').classList.add('hidden');$('start').classList.add('hidden');
  });
  await t.test('shelf oceans are moderate, and rare kilometer-scale trenches have real water columns over 1,200 blocks',async()=>{
    const r=await page.evaluate(()=>{
      let seas=0,shelves=0,trenches=0,samples=0;for(let x=-6000;x<=6000;x+=128)for(let z=-6000;z<=6000;z+=128){const s=Terrain.sample(x,z);samples++;if(s.h<SEA_LEVEL-1){seas++;if(s.h>=SEA_LEVEL-20)shelves++;if(s.biome===BIO_TRENCH)trenches++;}}
      const s=Terrain.sample(trench.x,trench.z),cells=[-1,-127,-128,-255,-700,-1000,trench.h+1].map(y=>world.getBlock(trench.x,y,trench.z));
      return {seas,shelves,trenches,samples,h:s.h,biome:s.biome,water:cells.every(b=>b===B.water),floor:world.isSolid(trench.x,trench.h,trench.z),a:trench.a,b:trench.b,deterministic:JSON.stringify(s)===JSON.stringify(Terrain.sample(trench.x,trench.z))};
    });assert.ok(r.seas>100);assert.ok(r.shelves/r.seas>.85,JSON.stringify(r));assert.ok(r.trenches/r.samples<.04,JSON.stringify(r));assert.ok(r.h<-1200);assert.equal(r.biome,14);for(const key of ['water','floor','deterministic'])assert.equal(r[key],true,key);assert.ok(r.a>=500&&r.b>=1300);t.diagnostic(JSON.stringify(r));
  });
  await t.test('native worker, cooperative fallback and main terrain agree at a negative-depth trench',async()=>{
    const r=await page.evaluate(async()=>{
      const payload={seed:oceanSeed,worldType:'infinite',cx:trench.cx,cz:trench.cz},c=new Chunk(trench.cx,trench.cz),cols=drainSteps(Terrain.generateBaseSteps(c));
      const run=forceFallback=>EngineWorkers.submit('world.generate',{scope:WorkerIntegration.scope(),priority:'high',forceFallback,payloadFactory:()=>({payload})}).promise;
      const worker=await run(false),fallback=await run(true),equal=(a,b)=>a.length===b.length&&a.every((n,i)=>n===b[i]);
      return {worker:equal(c.blocks,worker.blocks)&&equal(c.biomes,worker.biomes),fallback:equal(c.blocks,fallback.blocks),cols:JSON.stringify(cols)===JSON.stringify(worker.cols),water:c.blocks[bidx(trench.x&15,0,trench.z&15)]===B.water,height:c.height[0],legacyLength:c.blocks.length};
    });for(const key of ['worker','fallback','cols','water'])assert.equal(r[key],true,key+JSON.stringify(r));assert.equal(r.legacyLength,32768);assert.equal(r.height,63);
  });
  await t.test('negative-Y physics crosses zero and section seams, collides with the real floor and raycasts it',async()=>{
    const r=await page.evaluate(()=>{
      const p={...player,x:trench.x+.5,y:1,z:trench.z+.5,vx:0,vy:0,vz:0,stepHeight:0,noStep:true};Physics.move(p,0,-3,0);const zero=p.y===-2;
      p.y=-126;Physics.move(p,0,-4,0);const seam=p.y===-130;
      p.y=trench.h+3;Physics.move(p,0,-5,0);const floor=p.onGround&&Math.abs(p.y-(trench.h+1))<.01;
      const hit=Interaction.raycast(trench.x+.5,trench.h+4,trench.z+.5,0,-1,0,6);
      Player.reset([trench.x+.5,-700,trench.z+.5]);Input.keys.Space=true;for(let i=0;i<60;i++)Player.update(1/60);const swims=player.y>-699&&player.inWater;Input.reset();
      return {zero,seam,floor,ray:hit?.y===trench.h,swims,negativeKey:posKey(1,-1,0)!==posKey(0,255,0)};
    });for(const [key,value]of Object.entries(r))assert.equal(value,true,key+JSON.stringify(r));
  });
  await t.test('daylight and underwater haze remain stable to 1,000 real blocks; abyss darkens gradually, never multiplying torch light',async()=>{
    const r=await page.evaluate(()=>{
      Sky.time=6000;const rows=[];for(const depth of [10,50,500,999,1000,1100,1400,1750]){
        Game.camera.position.set(trench.x+.5,SEA_LEVEL+1-depth,trench.z+.5);Sky.update(0,Game.camera,Game.scene);WorldAtmosphere.sky();rows.push({depth,light:Sky.fogColor.r+Sky.fogColor.g+Sky.fogColor.b,far:Game.scene.fog.far,sky:world.getSky(trench.x,SEA_LEVEL+1-depth,trench.z),hidden:!Sky.group.visible});
      }
      player.offhand[0]={name:'torch',count:1};Avatar.update(.1);for(let i=0;i<60;i++)Environment.update(1/60);const shallow=Environment.lightIntensity;player.y=-1300;Avatar.update(.1);for(let i=0;i<60;i++)Environment.update(1/60);const deep=Environment.lightIntensity;
      // At a streamed-out underwater edge the terrain sample, not missing air, decides the background.
      const c=world.chunkAt(trench.x,trench.z);world.chunks.delete(c.key);world.lastChunk=null;Game.camera.position.set(trench.x+.5,40,trench.z+.5);Sky.update(0,Game.camera,Game.scene);WorldAtmosphere.sky();Environment.update(.1);const gap=!Sky.group.visible&&Environment.submerged&&Game.renderer.getClearColor(new THREE.Color()).equals(Sky.fogColor);world.chunks.set(c.key,c);world.lastChunk=null;
      return {rows,shallow,deep,gap,noFinalAbsorption:!WorldAtmosphere.fogSource.includes('col*=exp')};
    });for(let i=1;i<=4;i++){assert.equal(r.rows[i].light,r.rows[0].light);assert.equal(r.rows[i].sky,15);assert.equal(r.rows[i].far,38);}assert.ok(r.rows[5].light<r.rows[4].light&&r.rows[6].light<r.rows[5].light&&r.rows[7].light<r.rows[6].light);assert.ok(r.rows.every(n=>n.hidden));assert.ok(r.shallow>.1&&Math.abs(r.deep-r.shallow)<.01);assert.equal(r.gap,true);assert.equal(r.noFinalAbsorption,true);
  });
  await t.test('negative edits, metadata, torches, inventory tiles and scheduler coordinates round-trip without touching old array formats',async()=>{
    const r=await page.evaluate(()=>{
      const {x,z,h}=trench,y=h+1;world.setBlock(x,y,z,B.stone,0,SET_NO_NOTIFY);world.setBlock(x,y+1,z,B.torch,0,SET_NO_NOTIFY);world.setBlock(x+1,y,z,B.chest,1,SET_NO_NOTIFY);world.setTile(x+1,y,z,{type:'chest',slots:[{name:'diamond',count:2},...Array(26).fill(null)]});
      const light=world.getBlockLight(x+1,y+1,z)>8;const save=Save.serialize();Save.validate(save);const legacy=save.chunks.every(c=>!c.height&&c.b.length>0),round=JSON.parse(JSON.stringify(save.deepOcean));DeepOcean.reset();DeepOcean.restore(round);
      const restored=world.getBlock(x,y+1,z)===B.torch&&world.getMeta(x+1,y,z)===1&&world.getTile(x+1,y,z).slots[0].count===2;
      Scheduler.clear();Scheduler.add(1,-1,0,1,1);Scheduler.add(0,255,0,1,1);const distinct=Scheduler.pending.size===2;Scheduler.clear();
      let invalid=0;for(const bad of [{version:2,cells:[]},{version:1,cells:[{x,y:-9999,z,id:B.stone,meta:0}]},{version:1,cells:[round.cells[0],round.cells[0]]}]){try{DeepOcean.validate(bad);}catch{invalid++;}}
      return {light,legacy,restored,distinct,invalid,save};
    });for(const key of ['light','legacy','restored','distinct'])assert.equal(r[key],true,key);assert.equal(r.invalid,3);assert.ok(r.save.deepOcean.cells.length>=3);
  });
  await t.test('deep floor meshes run in the shared pool, publish at negative Y, invalidate and dispose on reset',async()=>{
    await page.evaluate(()=>{
      Player.reset([trench.x+.5,trench.h+4,trench.z+.5]);const cy=Math.floor(trench.h/128),key=trench.cx+','+cy+','+trench.cz,s={key,cx:trench.cx,cy,cz:trench.cz,dirty:true,meshes:[]};DeepOcean.sections.set(key,s);window.sectionKey=key;DeepOcean.dispatch(s,0);
    });await page.waitForFunction(()=>DeepOcean.sections.get(sectionKey)?.ready,{timeout:30000});
    const r=await page.evaluate(async()=>{
      const s=DeepOcean.sections.get(sectionKey),count=s.meshes.length,bounds=s.meshes[0].position.y<0&&s.meshes[0].geometry.attributes.position.count>0;
      Game.camera.position.set(trench.x+8,trench.h+8,trench.z+10);Game.camera.lookAt(trench.x+.5,trench.h,trench.z+.5);Game.camera.updateMatrixWorld();Sky.update(0,Game.camera,Game.scene);WorldAtmosphere.sky();Graphics.render(.1);
      world.setBlock(trench.x,trench.h,trench.z,AIR,0,SET_NO_NOTIFY);const dirty=s.dirty;
      const pending=DeepOcean.payload(s).payload;pending.compute=false;const fallback=await EngineWorkers.submit('chunk.mesh',{scope:WorkerIntegration.scope(),forceFallback:true,payloadFactory:()=>({payload:pending})}).promise;const valid=WorkerIntegration.validMesh(fallback.opaque);
      const meshes=s.meshes.slice();DeepOcean.reset();return {count,bounds,dirty,valid,disposed:meshes.every(m=>!m.parent)&&DeepOcean.sections.size===0};
    });assert.ok(r.count>0);for(const key of ['bounds','dirty','valid','disposed'])assert.equal(r[key],true,key+JSON.stringify(r));assert.deepEqual(errors,[]);
  });
  await t.test('wind is sparse, slowly wavy, moderately long and timed near 20 seconds / 10 seconds when windy',async()=>{
    const r=await page.evaluate(()=>{
      player.headInWater=false;player.y=64;const sky=world.getSky;world.getSky=()=>15;Sky.skyBright=1;WorldAtmosphere.reset();Environment.wind.set(.5,0);let before,normal,windy;
      try{WorldAtmosphere.update(1);before=!WorldAtmosphere.windLines.visible;WorldAtmosphere.nextWind=0;WorldAtmosphere.update(.01);normal=WorldAtmosphere.nextWind;WorldAtmosphere.update(1);const count=WorldAtmosphere.windLines.geometry.drawRange.count,lines=WorldAtmosphere.windData.slice(),visible=WorldAtmosphere.windLines.visible;WorldAtmosphere.update(.1);const displacement=Math.hypot(lines[0]-WorldAtmosphere.windData[0],lines[1]-WorldAtmosphere.windData[1],lines[2]-WorldAtmosphere.windData[2]);WorldAtmosphere.update(6);const expires=!WorldAtmosphere.windLines.visible;Environment.wind.set(1.5,0);WorldAtmosphere.nextWind=0;WorldAtmosphere.update(.01);windy=WorldAtmosphere.nextWind;const length=Math.hypot(lines[0]-lines[45],lines[2]-lines[47]);return {before,normal,windy,count,visible,expires,displacement,length};}finally{world.getSky=sky;}
    });for(const k of ['before','visible','expires'])assert.equal(r[k],true,k+JSON.stringify(r));assert.ok(r.normal>=18&&r.normal<=22);assert.ok(r.windy>=9&&r.windy<=11);assert.ok(r.count<=48);assert.ok(r.displacement<.3&&r.displacement>0);assert.ok(r.length>5&&r.length<9);
  });
  await t.test('floor fog is rare and seeded, has its own soft ground geometry and does not require rain or distance fog density',async()=>{
    const r=await page.evaluate(()=>{
      let count=0,land=0,region;for(let x=-20;x<20;x++)for(let z=-20;z<20;z++){const r=WorldAtmosphere.regionAt(x,z);if(Terrain.sample(r.x,r.z).h>=SEA_LEVEL)land++;if(r.present){count++;region=r;}}
      WorldAtmosphere.regionKey=null;Game.camera.position.set(region.x,region.y+3,region.z);player.headInWater=false;Weather.raining=false;Weather.coverage=0;Settings.value.fogQuality=2;WorldAtmosphere.fog();
      const visible=WorldAtmosphere.floorMist.some(m=>m.visible),bounded=WorldAtmosphere.floorMist.length===12,transparent=WorldAtmosphere.floorMist.every(m=>m.material.transparent&&!m.material.depthWrite),seeded=JSON.stringify(region)===JSON.stringify(WorldAtmosphere.regionAt(Math.floor(region.x/80),Math.floor(region.z/80)));
      return {count,land,visible,bounded,transparent,seeded};
    });assert.ok(r.count>0&&r.count/r.land<.3,JSON.stringify(r));for(const k of ['visible','bounded','transparent','seeded'])assert.equal(r[k],true,k+JSON.stringify(r));
  });
  await t.test('GPU torch contribution does not diminish with ocean depth, and solid walls occlude placed deep block light',async()=>{
    const r=await page.evaluate(()=>{
      const renderer=Game.renderer,scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(60,1,.1,50),g=new THREE.PlaneGeometry(4,4),n=g.attributes.position.count;
      for(const [name,size,value]of [['tile',1,Atlas.index('stone')],['light',2,0],['tint',3,1],['surface',4,0],['emissionColor',3,0]]){const a=new Float32Array(n*size);a.fill(value);g.setAttribute(name,new THREE.BufferAttribute(a,size));}
      const material=Mesher.material.clone(),mesh=new THREE.Mesh(g,material);scene.add(mesh);scene.fog=new THREE.Fog(0x0b3443,2,38);
      const u=material.uniforms;u.uSkyBright.value=0;u.uHeldColor.value.setRGB(1,.65,.3);u.uHeldRadius.value=8;u.uLocalIntensity.value=0;u.uRegionEnabled.value=0;u.uShadowStrength.value=0;u.uCloudShadow.value=0;u.uWetness.value=0;u.uFogEnvironment.value.w=1;
      const target=new THREE.WebGLRenderTarget(32,32),p=new Uint8Array(4),rows=[];
      try{for(const y of [-50,-1450]){camera.position.set(0,y,0);camera.lookAt(0,y,-3);camera.updateMatrixWorld();mesh.position.set(0,y,-3);u.uHeldPosition.value.set(0,y,0);u.uOceanAbsorb.value=Math.max(0,63-y-1000);const row=[];for(const intensity of [0,1]){u.uHeldIntensity.value=intensity;renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.readRenderTargetPixels(target,16,16,1,1,p);renderer.setRenderTarget(null);row.push(p[0]);}rows.push(row);} }finally{target.dispose();material.dispose();g.dispose();}
      const {x,z,h}=trench,y=h+8;world.setBlock(x,y,z,B.torch,0,SET_NO_NOTIFY);const open=world.getBlockLight(x+1,y,z)>10;
      for(const [dx,dy,dz]of DIRS)world.setBlock(x+dx,y+dy,z+dz,B.stone,0,SET_NO_NOTIFY);const blocked=world.getBlockLight(x+2,y,z)===0;
      const cave=world.getSky(x,h-5,z)===0;return {rows,open,blocked,cave};
    });assert.ok(r.rows[0][1]-r.rows[0][0]>20,JSON.stringify(r));assert.ok(Math.abs((r.rows[0][1]-r.rows[0][0])-(r.rows[1][1]-r.rows[1][0]))<3,JSON.stringify(r));for(const k of ['open','blocked','cave'])assert.equal(r[k],true,k+JSON.stringify(r));assert.deepEqual(errors,[]);
  });
  await t.test('automatic deep streaming always dispatches despite a tiny frame budget, stays bounded and evicts old sections',async()=>{
    await page.evaluate(()=>{DeepOcean.clearMeshes();Player.reset([trench.x+.5,trench.h+4,trench.z+.5]);DeepOcean.update(.00001);});
    assert.equal(await page.evaluate(()=>[...DeepOcean.sections.values()].some(s=>s.job)),true);
    await page.waitForFunction(()=>[...DeepOcean.sections.values()].some(s=>s.ready),{timeout:30000});
    const r=await page.evaluate(()=>{const sections=[...DeepOcean.sections.values()],bounded=sections.length<=243,jobs=sections.filter(s=>s.job).length;player.x+=500;DeepOcean.update(.00001);const evicted=sections.every(s=>!DeepOcean.sections.has(s.key));DeepOcean.clearMeshes();return {bounded,jobs,evicted};});assert.equal(r.bounded,true);assert.equal(r.evicted,true);
  });
  await t.test('actual save/start restores negative player depth, edits and tile inventories; old saves need no extension field',async()=>{
    const r=await page.evaluate(()=>{
      Player.reset([trench.x+.5,-700,trench.z+.5]);const {x,z,h}=trench;world.setBlock(x+2,h+1,z,B.chest,1,SET_NO_NOTIFY);world.setTile(x+2,h+1,z,{type:'chest',slots:[{name:'diamond',count:2},...Array(26).fill(null)]});
      const save=Save.serialize(),old={...save};delete old.deepOcean;Save.validate(old);Game.start(save.seed,save);Game.ready=true;const restored=player.y===-700&&world.getBlock(x+2,h+1,z)===B.chest&&world.getTile(x+2,h+1,z).slots[0].count===2;
      loadOcean(trench.x,trench.z);const dimension=VoxelRuntime.dimensions.active;VoxelRuntime.dimensions.active='engine:nether';const isolated=!DeepOcean.enabled()&&DeepOcean.snapshot()===undefined;VoxelRuntime.dimensions.active=dimension;return {restored,isolated};
    });assert.equal(r.restored,true);assert.equal(r.isolated,true);
  });
  await t.test('deep furnaces use native smelting ticks and keep inventory through lit/unlit swaps without duplicate drops',async()=>{
    const r=await page.evaluate(()=>{
      const {x,z,h}=trench,y=h+4;world.setBlock(x+5,y,z,B.furnace,1,SET_NO_NOTIFY);const t=Furnace.create();t.input={name:'iron_ore',count:1};t.fuel={name:'coal',count:1};world.setTile(x+5,y,z,t);const drops=Entities.list.length;
      for(let i=0;i<200;i++)DeepOcean.tick();const smelted=t.output?.name==='iron_ingot'&&t.output.count===1&&world.getTile(x+5,y,z)===t&&world.getBlock(x+5,y,z)===B.furnace_lit;
      const noDrops=Entities.list.length===drops;const save=Save.serialize();Save.validate(save);world.setBlock(x+5,y,z,AIR);return {smelted,noDrops,dropped:Entities.list.some(e=>e.stack?.name==='iron_ingot')};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await t.test('bed choice offers daytime lay without skip and sleep during daytime rain; poses and save positions are real',async()=>{
    const r=await page.evaluate(()=>{
      Beds.cancel();Game.start('bed-refinement',null,{type:'flat',rules:{hostiles:false,structures:false}});Game.ready=Game.running=true;Game.paused=false;
      for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){const c=new Chunk(dx,dz);Terrain.generateChunk(c);c.state=CH_LIT;c.sky.fill(15);world.chunks.set(c.key,c);}world.lastChunk=null;
      Player.reset([1.5,64,1.5]);world.setBlock(2,64,2,B.bed,1);world.setBlock(3,64,2,B.bed_head,1);Sky.time=6000;Sky.dayFactor=1;Weather.raining=false;
      const opened=Beds.use(2,64,2)&&Beds.choosing&&!Beds.active&&document.getElementById('bed-sleep').disabled;
      document.getElementById('bed-lay').click();const onBed=Beds.active&&Beds.mode==='lay'&&player.y===64+9/16&&player.x===3&&player.z===2.5;
      const day=Sky.day,time=Sky.time;for(let i=0;i<70;i++){Avatar.update(.1);Beds.update(.1);}const noSkip=Sky.day===day&&Sky.time===time&&Beds.active;
      const camera=Game.camera.position.y>64.7&&Game.camera.position.x>3,body=Math.abs(Avatar.root.rotation.x-Math.PI/2)<.001;
      const save=Save.serialize();Save.validate(save);const safeSave=save.player.y===64&&save.player.lowPose===false;
      Beds.cancel();const exit=!Physics.intersects(player)&&player.h===1.8;
      Weather.raining=true;Sky.dayFactor=1;const rain=Beds.use(2,64,2,'sleep');for(let i=0;i<56;i++){Avatar.update(.1);Beds.update(.1);}const morning=!Beds.active&&Sky.day===day+1&&Sky.time===1000&&!Weather.raining&&!Physics.intersects(player);
      return {opened,onBed,noSkip,camera,body,safeSave,exit,rain,morning};
    });for(const [key,value]of Object.entries(r))assert.equal(value,true,key+JSON.stringify(r));
  });
  await t.test('mobile choice, keyboard focus/Escape and lay cancellation do not pause or strand a shortened player',async()=>{
    await page.setViewportSize({width:390,height:844});await page.evaluate(()=>{player.x=player.z=1.5;Sky.dayFactor=1;Weather.raining=false;Beds.use(2,64,2);});
    assert.equal(await page.locator('#bed-lay').isVisible(),true);const box=await page.locator('#bed-choice section').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=390);
    await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.activeElement.id),'bed-back');await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>!Beds.choosing&&!Game.paused),true);
    await page.evaluate(()=>Beds.use(2,64,2));await page.locator('#bed-lay').tap();await page.evaluate(()=>{Avatar.update(.1);Beds.update(1.2);});await page.locator('#sleep-cancel').tap();assert.equal(await page.evaluate(()=>!Beds.active&&!Game.paused&&player.h===1.8&&!Physics.intersects(player)),true);
    assert.deepEqual(errors,[]);
  });
  await t.test('snow uses a feathered flake texture, slow variable fall and gentle drift; particles stay out of underwater views',async()=>{
    const r=await page.evaluate(()=>{
      const biome=world.getBiome;world.getBiome=()=>BIO_SNOWY;Player.reset([.5,64,.5]);Game.camera.position.set(.5,65.62,.5);Weather.raining=true;Weather.coverage=Weather.amount=1;Weather.wasVisible=true;Weather.pos.set([.5,74,.5],0);const y=Weather.pos[1];Weather.update(.5);const fall=y-Weather.pos[1],snow=Weather.snowMode&&Weather.points.visible&&!Weather.rain.visible;
      const canvas=Weather.flakeTexture.image,ctx=canvas.getContext('2d'),center=ctx.getImageData(16,16,1,1).data[3],corner=ctx.getImageData(0,0,1,1).data[3];
      world.setBlock(0,65,0,B.water,0,SET_NO_NOTIFY);Weather.update(.1);const hidden=!Weather.points.visible&&!Weather.rain.visible;world.setBlock(0,65,0,AIR,0,SET_NO_NOTIFY);world.getBiome=biome;return {fall,snow,soft:center>corner+100,hidden,finite:Weather.pos.every(Number.isFinite)};
    });assert.ok(r.fall>.2&&r.fall<.5,JSON.stringify(r));for(const k of ['snow','soft','hidden','finite'])assert.equal(r[k],true,k+JSON.stringify(r));assert.deepEqual(errors,[]);
  });
  await page.evaluate(()=>{Game.stop();EngineWorkers.shutdown();});
});
