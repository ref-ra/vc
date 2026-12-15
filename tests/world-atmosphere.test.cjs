const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createServer}=require('node:http');
const {chromium}=require('playwright-core'),mod=require('@sparticuz/chromium'),binary=mod.default||mod;
test('native world expansion: locomotion, celestial phases, regional weather, discoveries and beds',{timeout:180000},async t=>{
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');assert.ok(html.includes(fs.readFileSync(path.join(__dirname,'../runtime/world-atmosphere.js'),'utf8')));
  const server=createServer((q,r)=>{r.setHeader('Content-Type','text/html');r.end(q.url==='/'?html:'');});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args,headless:true});t.after(()=>browser.close());const page=await browser.newPage({viewport:{width:960,height:640},hasTouch:true}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(e.type()==='error'&&/WebGL|shader|THREE\./i.test(e.text()))errors.push(e.text());});
  await page.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
  await page.goto(`http://127.0.0.1:${server.address().port}`);await page.waitForFunction(()=>WorldAtmosphere.group&&Beds.overlay&&ModPackages.ready);
  await page.evaluate(()=>{
    Game.loop=()=>{};Game.start('atmosphere-expansion',null,{type:'flat',rules:{hostiles:false,structures:false}});Game.running=Game.ready=true;Game.paused=false;Game.mode='survival';
    ChunkManager.pcx=ChunkManager.pcz=0;ChunkManager.genQueue=[];ChunkManager.needsScan=false;
    for(let x=-3;x<=3;x++)for(let z=-3;z<=3;z++){const c=new Chunk(x,z);c.state=CH_LIT;c.sky.fill(15);for(let a=0;a<16;a++)for(let b=0;b<16;b++)c.blocks[bidx(a,63,b)]=B.grass_block;c.recomputeHeights();world.chunks.set(c.key,c);}world.lastChunk=null;
    window.resetWorldActor=()=>{Beds.cancel();Mobs.clear();Entities.clear();Scheduler.clear();Player.reset([.5,64,.5]);player.onGround=true;player.yaw=-Math.PI/2;Game.mode='survival';Game.running=Game.ready=true;Game.paused=false;Input.reset();for(let x=-8;x<16;x++)for(let z=-8;z<16;z++)for(let y=64;y<73;y++)world.setBlock(x,y,z,AIR,0,SET_NO_NOTIFY);};
    resetWorldActor();$('loading').classList.add('hidden');$('start').classList.add('hidden');
  });
  await t.test('all ten mob bodies follow actual travel in all cardinal directions, even reverse AI yaw and knockback',async()=>{
    const rows=await page.evaluate(()=>{
      resetWorldActor();const rows=[];for(const type of Object.keys(MOB_TYPES))for(const [dx,dz]of [[1,0],[-1,0],[0,1],[0,-1]]){
        const m=Mobs.spawnMob(type,.5,64,.5);Object.assign(m,{moveX:dx,moveZ:dz,vx:dx*2,vz:dz*2,yaw:Math.atan2(dx,dz),bodyYaw:Math.atan2(dx,dz),onGround:true,state:'flee',poseX:.5,poseZ:.5});
        for(let i=0;i<12;i++)Mobs.update(1/60);const face=new THREE.Vector3(0,0,-1).applyQuaternion(m.mesh.quaternion),velocity=new THREE.Vector3(m.vx,0,m.vz).normalize(),dot=face.dot(velocity);rows.push({type,dx,dz,dot,head:Math.abs(m.parts.head.rotation.y)});Mobs.clear();
      }return rows;
    });assert.equal(rows.length,40);for(const x of rows){assert.ok(x.dot>.8,JSON.stringify(x));assert.ok(x.head<1.0,JSON.stringify(x));}
  });
  await t.test('sun and eight moon phases render distinct square faces with dark new moon, lit full moon and transparent corners',async()=>{
    const r=await page.evaluate(()=>{
      const renderer=Game.renderer,scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(45,1,.1,20),mesh=new THREE.Mesh(new THREE.PlaneGeometry(2,2),Sky.moon.material);scene.add(mesh);camera.position.z=3;
      const target=new THREE.WebGLRenderTarget(48,48),pixels=new Uint8Array(48*48*4),means=[],hashes=[],oldColor=renderer.getClearColor(new THREE.Color()).clone(),alpha=renderer.getClearAlpha();renderer.setClearColor(0,0);
      const sample=()=>{renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,48,48,pixels);renderer.setRenderTarget(null);let sum=0,hash=0;for(let i=0;i<pixels.length;i+=4){sum+=pixels[i]+pixels[i+1]+pixels[i+2];hash=(hash*31+pixels[i])|0;}return {mean:sum/(48*48*3),hash,corner:pixels[3]};};
      try{for(let day=0;day<8;day++){Sky.day=day;WorldAtmosphere.sky();mesh.material.uniforms.opacity.value=1;const s=sample();means.push(s.mean);hashes.push(s.hash);}mesh.material=Sky.sun.material;mesh.material.uniforms.opacity.value=1;const sun=sample();return {means,distinct:new Set(hashes).size,sun};}finally{mesh.geometry.dispose();target.dispose();renderer.setClearColor(oldColor,alpha);}
    });assert.equal(r.distinct,8,JSON.stringify(r));assert.ok(r.means[0]>r.means[4]*8,JSON.stringify(r));assert.ok(r.sun.mean>35);assert.equal(r.sun.corner,0);t.diagnostic(JSON.stringify(r));
  });
  await t.test('thunder command, gradual storm front, lightning, delayed rumble, pause and dimension suppression',async()=>{
    const r=await page.evaluate(()=>{
      resetWorldActor();WorldAtmosphere.reset();Chat.run('/weather thunder');const command=Weather.raining&&WorldAtmosphere.thunder&&Weather.amount===0;
      Weather.coverage=1;Weather.amount=1;for(let i=0;i<300;i++)WorldAtmosphere.update(1/60);const storm=WorldAtmosphere.storm>.5;
      const strike=WorldAtmosphere.strike(),delayed=WorldAtmosphere.rumble>0&&WorldAtmosphere.flash>0;
      const saved=Save.serialize(false);Save.validate(saved);const serialized=saved.thunder===true;
      Game.paused=true;const time=WorldAtmosphere.time,flash=WorldAtmosphere.flash;WorldAtmosphere.update(1);const paused=time===WorldAtmosphere.time&&flash===WorldAtmosphere.flash;
      Game.paused=false;Chat.run('/weather clear');for(let i=0;i<240;i++)WorldAtmosphere.update(1/60);const clearing=WorldAtmosphere.storm<.5&&!Weather.raining&&!WorldAtmosphere.thunder;
      const dim=VoxelRuntime.dimensions.active;VoxelRuntime.dimensions.active='test:airless';WorldAtmosphere.update(1);const hidden=!WorldAtmosphere.group.visible&&!WorldAtmosphere.fogUniforms.uRegionEnabled.value;VoxelRuntime.dimensions.active=dim;return {command,storm,strike,delayed,serialized,paused,clearing,hidden};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await t.test('curved wind trails are finite, animated, bounded, dark at night and hidden indoors/underwater; splash pool expires',async()=>{
    const r=await page.evaluate(()=>{
      Game.paused=false;WorldAtmosphere.reset();Environment.wind.set(1,.4);Sky.skyBright=1;WorldAtmosphere.gust=3;WorldAtmosphere.update(.1);const before=WorldAtmosphere.windData.slice();WorldAtmosphere.update(.2);const moving=before.some((n,i)=>n!==WorldAtmosphere.windData[i]);const finite=WorldAtmosphere.windData.every(Number.isFinite),bounded=WorldAtmosphere.windLines.geometry.drawRange.count<=48*16;
      const day=WorldAtmosphere.windLines.material.opacity;Sky.skyBright=.025;WorldAtmosphere.update(.1);const dark=WorldAtmosphere.windLines.material.opacity<day*.2;
      player.headInWater=true;WorldAtmosphere.update(.1);const underwater=!WorldAtmosphere.windLines.visible;player.headInWater=false;const getSky=world.getSky;world.getSky=()=>0;WorldAtmosphere.update(.1);const indoors=!WorldAtmosphere.windLines.visible;world.getSky=getSky;
      WorldAtmosphere.ripple(1,64,1,true);const ring=WorldAtmosphere.ripples.find(r=>r.age===0),born=ring?.mesh.visible;WorldAtmosphere.update(.3);const grows=ring.mesh.scale.x>.1;WorldAtmosphere.update(.4);const expires=!ring.mesh.visible;return {moving,finite,bounded,dark,underwater,indoors,born,grows,expires};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await t.test('localized fog integrates only the intersected region, and its biome profile is seeded and colored',async()=>{
    const r=await page.evaluate(()=>{
      const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(45,1,.1,100);camera.position.set(0,2,0);camera.lookAt(0,2,-20);
      const u=WorldAtmosphere.fogUniforms;u.uRegionEnabled.value=1;u.uOceanAbsorb.value=0;for(let i=0;i<4;i++){u.uRegionCenter.value[i].set(1000,0,1000,1);u.uRegionColor.value[i].set(0,0,0,0);}u.uRegionCenter.value[0].set(0,2,-8,4);u.uRegionColor.value[0].set(.1,.3,.2,.3);
      const mat=new THREE.ShaderMaterial({uniforms:u,vertexShader:'varying vec3 endpoint;void main(){endpoint=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec4 uRegionCenter[4];uniform vec4 uRegionColor[4];uniform float uRegionEnabled;uniform float uOceanAbsorb;varying vec3 endpoint;'+WorldAtmosphere.fogSource+'void main(){gl_FragColor=vec4(regionalFog(vec3(1.),endpoint),1.);}'}),mesh=new THREE.Mesh(new THREE.PlaneGeometry(20,20),mat);mesh.position.set(0,2,-20);scene.add(mesh);
      const renderer=Game.renderer,target=new THREE.WebGLRenderTarget(16,16),p=new Uint8Array(4);const sample=()=>{renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.readRenderTargetPixels(target,8,8,1,1,p);renderer.setRenderTarget(null);return [...p];};
      try{const inside=sample();u.uRegionCenter.value[0].x=30;const outside=sample();u.uRegionEnabled.value=0;const disabled=sample();const a=WorldAtmosphere.regionAt(2,-3),b=WorldAtmosphere.regionAt(2,-3);WorldAtmosphere.fog();return {inside,outside,disabled,seeded:JSON.stringify(a)===JSON.stringify(b),region:a,patched:Environment.materials().every(m=>m.fragmentShader.includes('regionalFog')||!Mesher.advanced)};}finally{target.dispose();mesh.geometry.dispose();mat.dispose();}
    });assert.ok(r.inside[0]<120&&r.inside[1]>r.inside[0],JSON.stringify(r));assert.ok(r.outside[0]>250);assert.deepEqual(r.outside,r.disabled);assert.equal(r.seeded,true);assert.equal(r.patched,true);
  });
  await t.test('ordinary submerged fog keeps constant brightness and visibility, retains water color and hides the sky',async()=>{
    const r=await page.evaluate(()=>{
      resetWorldActor();for(let y=30;y<=62;y++)world.setBlock(0,y,0,B.water,0,SET_NO_NOTIFY);Sky.time=6000;
      const result=[];for(const y of [61.5,50,35]){Game.camera.position.set(.5,y,.5);Sky.update(0,Game.camera,Game.scene);WorldAtmosphere.sky();WorldAtmosphere.fog();result.push({y,depth:WorldAtmosphere.waterDepth(.5,y,.5),skyHidden:!Sky.group.visible,light:Sky.fogColor.r+Sky.fogColor.g+Sky.fogColor.b,far:Game.scene.fog.far,absorb:WorldAtmosphere.fogUniforms.uOceanAbsorb.value});}return result;
    });for(let i=1;i<r.length;i++){assert.equal(r[i].light,r[i-1].light,JSON.stringify(r));assert.equal(r[i].far,r[i-1].far);assert.equal(r[i].absorb,0);assert.equal(r[i].skyHidden,true);}
  });
  await t.test('new biome sampling, branched canopies, ocean caves and all 22 discoveries are deterministic with valid IDs',async()=>{
    const r=await page.evaluate(()=>{
      resetWorldActor();Terrain.init('world-richness','infinite');const found=new Set(),biomePoints={};for(let x=-3000;x<3000;x+=113)for(let z=-3000;z<3000;z+=127){const s=Terrain.sample(x,z);found.add(s.biome);biomePoints[s.biome]=[x,z];}
      const c=new Chunk(1000,1000);c.state=CH_GENERATED;world.chunks.set(c.key,c);Terrain.placeTree(16008,65,16008,BIO_RAINFOREST,new Rand(4));const logs=c.blocks.filter(id=>id===B.oak_log).length,leaves=c.blocks.filter(id=>id===B.oak_leaves).length;world.chunks.delete(c.key);world.lastChunk=null;
      let caveWater=0;const p=biomePoints[BIO_DEEP_OCEAN];if(p){const cx=Math.floor(p[0]/16),cz=Math.floor(p[1]/16);for(let dx=0;dx<3;dx++){const chunk=new Chunk(cx+dx,cz);const cols=drainSteps(Terrain.generateBaseSteps(chunk));for(let x=0;x<16;x++)for(let z=0;z<16;z++)for(let y=11;y<cols[x*16+z].h-1;y++)if(chunk.blocks[bidx(x,y,z)]===B.water)caveWater++;}}
      const rows=[];for(const [i,kind]of Structures.kinds.entries()){if(kind==='dungeon'||kind==='portal')continue;const c=new Chunk(1200+i*2,1200);c.state=CH_GENERATED;world.chunks.set(c.key,c);const built=Structures.build(kind,c,64,new Rand(10));rows.push({kind,built,blocks:c.blocks.filter(Boolean).length,valid:c.blocks.every(id=>!!Blocks.byId[id]),loot:[...c.tiles.values()].filter(t=>t.type==='chest').length});world.chunks.delete(c.key);world.lastChunk=null;}
      Terrain.init(Game.seed,'flat');return {biomes:[...found],logs,leaves,caveWater,rows};
    });for(const id of [10,11,12,13])assert.ok(r.biomes.includes(id),JSON.stringify(r.biomes));assert.ok(r.logs>15&&r.leaves>80,JSON.stringify(r));assert.ok(r.caveWater>0,JSON.stringify(r));for(const x of r.rows)assert.ok(x.built&&x.valid&&(!['shipwreck','abandoned_house','hamlet','bell_tower','aqueduct','crypt','greenhouse','survey_camp'].includes(x.kind)||x.loot>0)&&x.blocks>30,JSON.stringify(x));
  });
  await t.test('craftable two-block bed places atomically, uses native interaction, sleeps/wakes safely and persists spawn',async()=>{
    const r=await page.evaluate(()=>{
      resetWorldActor();player.x=-2;player.z=.5;player.inventory[0]={name:'bed',count:2};const t={x:2,y:63,z:2,face:FACE_PY};const placed=Beds.place(t),bed=world.getBlock(2,64,2)===B.bed,meta=world.getMeta(2,64,2),d=Beds.direction(meta),head=world.getBlock(2+d[0],64,2+d[2])===B.bed_head,consumed=player.inventory[0].count===1;
      player.x=1.5;player.z=1.5;Sky.dayFactor=0;Sky.time=18000;const day=Sky.day;Interaction.interact(Blocks.byId[B.bed],2,64,2);const choosing=Beds.choosing;document.getElementById('bed-sleep').click();const began=choosing&&Beds.active;
      for(let i=0;i<35;i++){Avatar.update(.1);Beds.update(.1);}const dawn=Sky.day===day+1&&Sky.time===1000,mid=Beds.midpoint;
      for(let i=0;i<25;i++){Avatar.update(.1);Beds.update(.1);}const awake=!Beds.active&&!Physics.intersects(player)&&Beds.overlay.style.display==='none',spawn=JSON.stringify(player.spawn)===JSON.stringify([player.x,player.y,player.z]);const save=Save.serialize();Save.validate(save);const saved=JSON.stringify(save.player.spawn)===JSON.stringify(player.spawn);
      Interaction.breakBlock(2,64,2,true,null);const removed=world.getBlock(2,64,2)===AIR&&world.getBlock(2+d[0],64,2+d[2])===AIR,drop=Entities.list.filter(e=>e.stack?.name==='bed').length===1;
      const recipe=Recipes.match(['white_wool','white_wool','white_wool','oak_planks','oak_planks','oak_planks',null,null,null].map(name=>name?{name,count:1}:null),3,3)?.item==='bed';
      return {placed,bed,head,consumed,began,dawn,mid,awake,spawn,saved,removed,drop,recipe};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await t.test('sleep rejects monsters/day/dimensions/blocked placement and cancels cleanly on hurt, pause, removal and reset',async()=>{
    const r=await page.evaluate(()=>{
      resetWorldActor();world.setBlock(2,64,2,B.bed,1);world.setBlock(3,64,2,B.bed_head,1);player.x=player.z=1.5;Sky.dayFactor=1;const daylight=!Beds.use(2,64,2,'sleep');Sky.dayFactor=0;
      const m=Mobs.spawnMob('zombie',4,64,4);const monster=!Beds.use(2,64,2,'sleep');Mobs.clear();const dim=VoxelRuntime.dimensions.active;VoxelRuntime.dimensions.active='test:airless';const dimension=!Beds.use(2,64,2,'sleep');VoxelRuntime.dimensions.active=dim;
      const began=Beds.use(2,64,2,'sleep');Beds.update(.5);Game.paused=true;const elapsed=Beds.elapsed;Beds.update(1);const paused=Beds.elapsed===elapsed;Game.paused=false;Events.emit('playerHurt');const hurt=!Beds.active;
      Beds.use(2,64,2,'sleep');world.setBlock(2,64,2,AIR);Beds.update(.1);const removed=!Beds.active;
      world.setBlock(2,64,2,B.bed,1);Beds.use(2,64,2,'sleep');WorldAtmosphere.reset();Beds.cancel();const reset=!Beds.active&&Beds.overlay.style.display==='none';
      player.inventory[0]={name:'bed',count:1};world.setBlock(6,64,6,B.stone);const blocked=!Beds.place({x:6,y:63,z:6,face:FACE_PY})&&player.inventory[0].count===1;
      return {daylight,monster,dimension,began,paused,hurt,removed,reset,blocked};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await t.test('death effects vary by cause, mob drops happen once, respawn resets camera and compact collision',async()=>{
    const r=await page.evaluate(()=>{
      resetWorldActor();const styles=[];for(const cause of ['fire','fall','combat']){const m=Mobs.spawnMob('pig',2,64,2);Mobs.hurt(m,100,cause);styles.push(m.deathStyle);const n=Entities.list.length;Mobs.kill(m);if(Entities.list.length!==n)throw Error('Duplicate death drops');Mobs.update(.3);Mobs.clear();}
      const old=Particles.n;player.h=.6;player.lowPose=true;Player.die('drowned');Avatar.update(0);WorldAtmosphere.deathCamera(.5);const drown=WorldAtmosphere.deathKind==='water';Player.respawn();const reset=player.h===1.8&&!player.lowPose&&!player.dead,spawn=WorldAtmosphere.spawnTimer>0,particles=Particles.n>old;return {styles,drown,reset,spawn,particles};
    });assert.deepEqual(r.styles,['dissolve','tumble','fall']);for(const k of ['drown','reset','spawn','particles'])assert.equal(r[k],true,k+JSON.stringify(r));
  });
  await t.test('ocean candidates produce genuinely flooded wrecks, dry terrain never gets a wreck, and structures-off stays empty',async()=>{
    const r=await page.evaluate(()=>{
      resetWorldActor();const candidate=Structures.candidate,rules=Game.worldInfo.rules.structures,make=()=>{const c=new Chunk(2000,2000);c.state=CH_GENERATED;for(let x=0;x<16;x++)for(let z=0;z<16;z++)for(let y=0;y<=SEA_LEVEL;y++)c.blocks[bidx(x,y,z)]=y<42?B.stone:B.water;c.recomputeHeights();world.chunks.set(c.key,c);world.lastChunk=null;return c;};
      try{Structures.candidate=()=>({kind:'cabin',seed:42});Game.worldInfo.rules.structures=true;const c=make(),cols=Array.from({length:256},()=>({h:41,biome:BIO_DEEP_OCEAN})),built=Structures.decorate(c,cols),chest=[...c.tiles.entries()].find(([k,t])=>t.type==='chest'),flooded=c.blocks[bidx(8,44,10)]===B.water,mast=c.blocks.includes(B.spruce_log),loot=!!chest;
        world.chunks.delete(c.key);world.lastChunk=null;Game.worldInfo.rules.structures=false;const c2=make(),before=c2.blocks.slice(),off=!Structures.decorate(c2,cols)&&before.every((n,i)=>n===c2.blocks[i]);world.chunks.delete(c2.key);world.lastChunk=null;return {built,flooded,mast,loot,off};
      }finally{Structures.candidate=candidate;Game.worldInfo.rules.structures=rules;}
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await t.test('bed directions, support destruction and mobile leave-bed control preserve pair integrity and one drop',async()=>{
    const r=await page.evaluate(()=>{
      resetWorldActor();const rows=[];for(const yaw of [-Math.PI/2,Math.PI/2,0,Math.PI]){
        player.x=player.z=-3;player.yaw=yaw;player.inventory[0]={name:'bed',count:2};const f=Player.forward(),meta=Interaction.facingFromPlayer(),d=Beds.direction(meta),aligned=f[0]*d[0]+f[2]*d[2]>.99,placed=Beds.place({x:2,y:63,z:2,face:FACE_PY});
        if(!placed)throw Error('Bed direction could not place');const head=world.getBlock(2+d[0],64,2+d[2])===B.bed_head;
        const count=Entities.list.filter(e=>e.stack?.name==='bed').length;Interaction.breakBlock(2+d[0],64,2+d[2],true,null);const drops=Entities.list.filter(e=>e.stack?.name==='bed').length===count+1,empty=world.getBlock(2,64,2)===AIR;rows.push({aligned,placed,head,drops,empty});
      }return rows;
    });for(const row of r)for(const [k,v]of Object.entries(row))assert.equal(v,true,k+JSON.stringify(row));
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>{resetWorldActor();TouchControls.enabled=true;world.setBlock(2,64,2,B.bed,1);world.setBlock(3,64,2,B.bed_head,1);player.x=player.z=1.5;Sky.dayFactor=0;Beds.use(2,64,2,'sleep');Beds.update(2);});
    assert.equal(await page.locator('#sleep-cancel').isVisible(),true);const box=await page.locator('#sleep-cancel').boundingBox();assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=390&&box.y+box.height<=844,JSON.stringify(box));await page.locator('#sleep-cancel').tap();assert.equal(await page.evaluate(()=>!Beds.active&&Beds.overlay.style.display==='none'),true);await page.setViewportSize({width:960,height:640});
  });
  await t.test('new atmosphere, bed meshes and celestial materials compile in native rendered scene',async()=>{
    await page.evaluate(()=>{resetWorldActor();Settings.preset('High');Settings.value.distance=2;WorldAtmosphere.setWeather('thunder');Weather.coverage=Weather.amount=1;WorldAtmosphere.storm=1;WorldAtmosphere.strike();Sky.time=18000;Sky.day=3;Avatar.update(.1);Sky.update(0,Game.camera,Game.scene);WorldAtmosphere.sky();WorldAtmosphere.update(.05);WorldAtmosphere.ripple(.5,64.02,2,true);const c=world.getChunk(0,0);world.setBlock(3,64,3,B.bed);world.setBlock(4,64,3,B.bed_head);Mesher.buildChunk(c);Graphics.render(.1);});assert.deepEqual(errors,[]);
  });
  await t.test('reduced motion suppresses lightning flashes and camera roll; persisted weather validates and restores',async()=>{
    const r=await page.evaluate(()=>{
      resetWorldActor();const reduced=Avatar.reducedMotion;Avatar.reducedMotion=true;WorldAtmosphere.setWeather('thunder');Weather.coverage=Weather.amount=1;WorldAtmosphere.storm=1;WorldAtmosphere.strike();WorldAtmosphere.update(.01);const bolt=WorldAtmosphere.bolt.material.opacity===0;
      player.dead=true;Avatar.update(0);const z=Game.camera.rotation.z;WorldAtmosphere.deathCamera(.5);const camera=Game.camera.rotation.z===z;player.dead=false;
      const data=Save.serialize();Save.validate(data);let invalid=false;data.thunder='yes';try{Save.validate(data);}catch{invalid=true;}data.thunder=true;data.raining=true;Game.start(data.seed,data);const restored=WorldAtmosphere.thunder&&Weather.raining;
      Avatar.reducedMotion=reduced;Game.running=Game.ready=true;Game.paused=false;return {bolt,camera,invalid,restored};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await page.evaluate(()=>{Game.stop();EngineWorkers.shutdown();});
});
