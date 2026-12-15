const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{createServer}=require('node:http');
const {chromium}=require('playwright-core'),mod=require('@sparticuz/chromium'),binary=mod.default||mod;
test('combat recovery, filled local mist, grounded discoveries and coherent terrain',{timeout:180000},async t=>{
  const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8'),errors=[];
  const server=createServer((q,r)=>{r.setHeader('Content-Type','text/html');r.end(q.url==='/'?html:'');});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args,headless:true});t.after(()=>browser.close());const page=await browser.newPage({viewport:{width:960,height:640},hasTouch:true});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(e.type()==='error'&&/WebGL|shader|THREE\./i.test(e.text()))errors.push(e.text());});
  await page.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
  await page.goto(`http://127.0.0.1:${server.address().port}`);await page.waitForFunction(()=>WorldAtmosphere.group&&Beds.menu&&EngineWorkers);
  await page.evaluate(()=>{
    Game.loop=()=>{};Game.start('landscape-refinement',null,{type:'flat',rules:{hostiles:false,structures:false}});Game.ready=Game.running=true;Game.paused=false;Game.mode='creative';TouchControls.enabled=true;
    window.site=(cx=0,cz=0,h=63,bio=BIO_PLAINS)=>{const c=new Chunk(cx,cz);c.state=CH_GENERATED;c.biomes.fill(bio);c.sky.fill(15);for(let x=0;x<16;x++)for(let z=0;z<16;z++)for(let y=0;y<=h;y++)c.blocks[bidx(x,y,z)]=y===0?B.bedrock:y===h?B.grass_block:B.stone;c.recomputeHeights();world.chunks.set(c.key,c);world.lastChunk=null;return c;};
    for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)site(x,z);Player.reset([.5,64,.5]);Input.reset();$('loading').classList.add('hidden');$('start').classList.add('hidden');
  });
  await t.test('rapid mouse/touch presses cannot reset successful melee recovery; held attacks and tool damage obey it',async()=>{
    const r=await page.evaluate(()=>{
      const ray=Mobs.raycast;let hits=0;const mob={dead:false,dist:2,hurt(){hits++;}};Mobs.raycast=()=>mob;Input.buttons[0]=true;player.inventory[0]=null;Interaction.attackCooldown=0;
      try{Interaction.attack(mob);for(let i=0;i<100;i++){Events.emit('mousedown',0);Interaction.attack(mob);}const instant=hits===1;
        for(let i=0;i<60;i++){Events.emit('mousedown',0);Interaction.update(1/60);}const held=hits>=3&&hits<=4;
        const cd=Interaction.attackCooldown;Input.reset();Events.emit('mousedown',0);const reset=Interaction.attackCooldown===cd;
        Game.mode='survival';player.inventory[0]={name:'iron_axe',count:1,dur:200};Interaction.attackCooldown=0;const before=player.inventory[0].dur;Interaction.attack(mob);const axe=Interaction.attackCooldown===.5;for(let i=0;i<20;i++){Events.emit('mousedown',0);Interaction.attack(mob);}const durability=player.inventory[0].dur===before+1;
        return {instant,held,reset,axe,durability,hits};
      }finally{Mobs.raycast=ray;Game.mode='creative';player.inventory[0]=null;Interaction.attackCooldown=0;Input.reset();}
    });for(const k of ['instant','held','reset','axe','durability'])assert.equal(r[k],true,k+JSON.stringify(r));
  });
  await t.test('regional fog GPU integrates into shafts far below its surface, but not above the ceiling or outside its footprint',async()=>{
    const r=await page.evaluate(()=>{
      const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(45,1,.1,100),u=WorldAtmosphere.fogUniforms;u.uRegionEnabled.value=1;for(let i=0;i<4;i++){u.uRegionCenter.value[i].set(1000,0,1000,1);u.uRegionColor.value[i].set(0,0,0,0);}u.uRegionCenter.value[0].set(0,64,-8,7);u.uRegionColor.value[0].set(.15,.35,.25,.3);
      const mat=new THREE.ShaderMaterial({uniforms:u,vertexShader:'varying vec3 endpoint;void main(){endpoint=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec4 uRegionCenter[4];uniform vec4 uRegionColor[4];uniform float uRegionEnabled;uniform float uOceanAbsorb;varying vec3 endpoint;'+WorldAtmosphere.fogSource+'void main(){gl_FragColor=vec4(regionalFog(vec3(1.),endpoint),1.);}'}),mesh=new THREE.Mesh(new THREE.PlaneGeometry(20,20),mat),target=new THREE.WebGLRenderTarget(16,16),pixels=new Uint8Array(4);scene.add(mesh);
      const sample=(x,y)=>{camera.position.set(x,y,0);camera.lookAt(x,y,-20);mesh.position.set(x,y,-20);Game.renderer.setRenderTarget(target);Game.renderer.render(scene,camera);Game.renderer.readRenderTargetPixels(target,8,8,1,1,pixels);Game.renderer.setRenderTarget(null);return [...pixels];};
      try{return {shaft:sample(0,-30),deep:sample(0,-1200),above:sample(0,70),outside:sample(30,-30)};}finally{mesh.geometry.dispose();mat.dispose();target.dispose();WorldAtmosphere.regionKey=null;}
    });assert.ok(r.shaft[0]<120&&r.shaft[1]>r.shaft[0],JSON.stringify(r));assert.deepEqual(r.deep,r.shaft);assert.ok(r.above[0]>250&&r.outside[0]>250);assert.deepEqual(errors,[]);
  });
  await t.test('regional mist also fogs GPU-rendered empty-space sky rays, closing the bright gaps between geometry',async()=>{
    const r=await page.evaluate(()=>{
      Sky.time=6000;Sky.update(0,Game.camera,Game.scene);const u=WorldAtmosphere.fogUniforms;for(let i=0;i<4;i++)u.uRegionColor.value[i].set(0,0,0,0);u.uRegionCenter.value[0].set(0,64,-8,7);u.uRegionColor.value[0].set(.15,.35,.25,.3);
      const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(45,1,.1,600),sky=new THREE.Mesh(Sky.dome.geometry,Sky.dome.material),target=new THREE.WebGLRenderTarget(16,16),pixels=new Uint8Array(4);camera.position.set(0,-30,0);camera.lookAt(0,-30,-20);sky.position.copy(camera.position);scene.add(sky);
      const sample=enabled=>{u.uRegionEnabled.value=enabled;Game.renderer.setRenderTarget(target);Game.renderer.render(scene,camera);Game.renderer.readRenderTargetPixels(target,8,8,1,1,pixels);Game.renderer.setRenderTarget(null);return [...pixels];};try{return {clear:sample(0),mist:sample(1),patched:Sky.dome.material.fragmentShader.includes('regionalFog(col,cameraPosition')};}finally{target.dispose();WorldAtmosphere.regionKey=null;}
    });assert.equal(r.patched,true);assert.ok(r.clear.slice(0,3).reduce((s,n,i)=>s+Math.abs(n-r.mist[i]),0)>50,JSON.stringify(r));assert.deepEqual(errors,[]);
  });
  await t.test('visible mist wisps span the empty column to the world floor, never horizontal floating cards',async()=>{
    const r=await page.evaluate(()=>{
      Terrain.init('mist-shaft','flat');Game.camera.position.set(8,65,8);WorldAtmosphere.regionKey='0:0:'+Terrain.seed;WorldAtmosphere.regions=[{x:8,y:64,z:8,radius:20,color:'#a6b8ae',density:.04}];Settings.value.fogQuality=2;WorldAtmosphere.fog();
      const rows=WorldAtmosphere.floorMist.filter(m=>m.visible).map(m=>({bottom:m.position.y-m.scale.y,top:m.position.y+m.scale.y,rotation:m.rotation.x,height:m.scale.y*2}));Graphics.render(.1);return rows;
    });assert.equal(r.length,3);for(const row of r){assert.ok(Math.abs(row.bottom+8192)<.001);assert.ok(Math.abs(row.top-65.7)<.001);assert.equal(row.rotation,0);assert.ok(row.height>8000);}assert.deepEqual(errors,[]);
  });
  await t.test('complete-footprint structure checks reject deep cracks and clipping atomically, then build on supported ground',async()=>{
    const r=await page.evaluate(()=>{
      Game.worldInfo.rules.structures=false;const c=site(),test=()=>{const before=c.blocks.slice(),tiles=c.tiles.size,built=Structures.build('cabin',c,64,new Rand(9),{natural:true});return !built&&before.every((n,i)=>n===c.blocks[i])&&c.tiles.size===tiles;};
      for(let y=50;y<=63;y++)c.blocks[bidx(8,y,8)]=AIR;const crack=test();site();const clipped=world.getChunk(0,0);clipped.blocks[bidx(8,66,8)]=B.stone;const before=clipped.blocks.slice(),clip=!Structures.build('cabin',clipped,64,new Rand(9),{natural:true})&&before.every((n,i)=>n===clipped.blocks[i]);
      const good=site(),built=Structures.build('cabin',good,64,new Rand(9),{natural:true}),chest=[...good.tiles.values()].some(t=>t.type==='chest');return {crack,clip,built,chest};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await t.test('natural selection enforces biome suitability and all 169 footprint columns, not five sample points',async()=>{
    const r=await page.evaluate(()=>{
      const candidate=Structures.candidate;Structures.candidate=()=>({kind:'obelisk',seed:4});Game.worldInfo.rules.structures=true;
      const cols=bio=>Array.from({length:256},()=>({h:63,biome:bio}));
      try{const a=site(),before=a.blocks.slice(),wrong=!Structures.decorate(a,cols(BIO_PLAINS))&&before.every((n,i)=>n===a.blocks[i]);const b=site(0,0,63,BIO_DESERT),right=Structures.decorate(b,cols(BIO_DESERT));Structures.candidate=()=>({kind:'cabin',seed:4});const c=site(),profile=cols(BIO_PLAINS);profile[14*16+14].h=83;const ridge=!Structures.decorate(c,profile);return {wrong,right,ridge,wet:!Structures.biomeAllows('hamlet',BIO_MARSH),greenhouse:!Structures.biomeAllows('greenhouse',BIO_DESERT)};}finally{Structures.candidate=candidate;Game.worldInfo.rules.structures=false;}
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await t.test('dungeons and ruined portals reject exposed water rooms and unsupported chest/frame footprints',async()=>{
    const r=await page.evaluate(()=>{
      const c=site();for(let i=0;i<c.blocks.length;i++)if(c.blocks[i]!==B.bedrock&&c.blocks[i]!==AIR)c.blocks[i]=B.water;
      const before=c.blocks.slice(),dungeon=!Terrain.placeDungeon(c,new Rand(2))&&before.every((n,i)=>n===c.blocks[i]);
      const p=site(),cols=Array.from({length:256},()=>({h:63,biome:BIO_PLAINS}));for(let x=0;x<16;x++)for(let z=0;z<16;z++)for(let y=55;y<=63;y++)p.blocks[bidx(x,y,z)]=AIR;const portal=!Terrain.placeRuinedPortal(p,cols,new Rand(2));return {dungeon,portal};
    });assert.equal(r.dungeon,true);assert.equal(r.portal,true);
  });
  await t.test('detached seabed caps are removed and decorative rocks require actual three-block support after carving',async()=>{
    const r=await page.evaluate(()=>{
      const c=site(0,0,30,BIO_DEEP_OCEAN),cols=Array.from({length:256},()=>({h:42,biome:BIO_DEEP_OCEAN,temp:.5,hum:.5}));for(let x=0;x<16;x++)for(let z=0;z<16;z++)for(let y=31;y<=62;y++)c.blocks[bidx(x,y,z)]=B.water;c.blocks[bidx(8,42,8)]=B.stone;drainSteps(Terrain.stabilizeOceanSteps(c,cols));const cap=c.blocks[bidx(8,42,8)]===B.water;
      const rand=Terrain.chunkRand,type=Terrain.worldType;Terrain.worldType='infinite';Terrain.chunkRand=()=>({chance:()=>true,next:()=>.5,int:()=>0,pick:a=>a[0]});
      try{Terrain.decorateChunk(c,cols);const unsupported=!c.blocks.includes(B.mossy_cobblestone);for(let x=0;x<16;x++)for(let z=0;z<16;z++)for(let y=39;y<=42;y++)c.blocks[bidx(x,y,z)]=B.stone;Terrain.decorateChunk(c,cols);const supported=c.blocks.includes(B.mossy_cobblestone);return {cap,unsupported,supported};}finally{Terrain.chunkRand=rand;Terrain.worldType=type;}
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await t.test('water cools source/flowing lava in either placement order; downward flow into water makes stone',async()=>{
    const r=await page.evaluate(()=>{
      site();const rows=[];for(const dir of [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,1,0]])for(const order of [0,1])for(const meta of [0,4]){
        const x=8,y=70,z=8;for(const d of DIRS)world.setBlock(x+d[0],y+d[1],z+d[2],AIR,0,SET_SILENT);world.setBlock(x,y,z,AIR,0,SET_SILENT);
        if(order===0){world.setBlock(x+dir[0],y+dir[1],z+dir[2],B.water,0,SET_SILENT);world.setBlock(x,y,z,B.lava,meta);}else{world.setBlock(x,y,z,B.lava,meta,SET_SILENT);world.setBlock(x+dir[0],y+dir[1],z+dir[2],B.water);}
        rows.push(world.getBlock(x,y,z)===(meta===0?B.obsidian:B.cobblestone));
      }
      for(const d of DIRS)world.setBlock(8+d[0],70+d[1],8+d[2],AIR,0,SET_SILENT);world.setBlock(8,69,8,B.water,0,SET_SILENT);world.setBlock(8,70,8,B.lava,0,SET_SILENT);Fluids.tick(8,70,8);return {rows,stone:world.getBlock(8,69,8)===B.stone};
    });assert.ok(r.rows.every(Boolean),JSON.stringify(r));assert.equal(r.stone,true);
  });
  await t.test('generated and streamed cross-chunk lava/water contacts reconcile without waiting for random fluid ticks',async()=>{
    const r=await page.evaluate(()=>{
      const c=site();c.blocks[bidx(8,30,8)]=B.lava;c.blocks[bidx(9,30,8)]=B.water;drainSteps(Terrain.solidifyContactsSteps(c));const generated=c.blocks[bidx(8,30,8)]===B.obsidian;
      const n=site(1,0);c.blocks[bidx(15,30,8)]=B.lava;n.blocks[bidx(0,30,8)]=B.water;Fluids.reconcileChunk(n);const border=c.blocks[bidx(15,30,8)]===B.obsidian;
      const type=Terrain.worldType;Terrain.worldType='infinite';world.setBlock(8,-100,8,B.lava,3,SET_SILENT);world.setBlock(9,-100,8,B.water);const deep=world.getBlock(8,-100,8)===B.cobblestone;Terrain.worldType=type;return {generated,border,deep};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await t.test('landscape sampling makes broad seeded ranges, varied tapered summits and connected lowlands within honest height limits',async()=>{
    const r=await page.evaluate(()=>{
      Terrain.init('range-mapping','infinite');let peak={h:0},mountains=0,cap=0,steep=0,samples=0;for(let x=-4096;x<=4096;x+=48)for(let z=-4096;z<=4096;z+=48){const s=Terrain.sample(x,z);samples++;if(s.biome===BIO_MOUNTAINS)mountains++;if(s.h===122)cap++;if(s.h>peak.h)peak={x,z,...s};}
      const profile=[];for(let dx=-128;dx<=128;dx+=8)profile.push(Terrain.sample(peak.x+dx,peak.z).h);for(let i=1;i<profile.length;i++)if(Math.abs(profile[i]-profile[i-1])>12)steep++;
      const repeated=JSON.stringify(Terrain.sample(peak.x,peak.z))===JSON.stringify(Terrain.sample(peak.x,peak.z));return {peak,mountains,cap,samples,steep,width:profile.filter(h=>h>85).length*8,repeated};
    });assert.ok(r.peak.h>105&&r.peak.h<123,JSON.stringify(r));assert.ok(r.mountains>50);assert.ok(r.cap<r.samples*.002);assert.ok(r.width>=80,JSON.stringify(r));assert.ok(r.steep<5,JSON.stringify(r));assert.equal(r.repeated,true);t.diagnostic(JSON.stringify(r));
  });
  await t.test('new landscape, seabed stabilization and static solidification retain native worker/cooperative parity',async()=>{
    const r=await page.evaluate(async()=>{
      const p={seed:'range-mapping',cx:12,cz:-7,worldType:'infinite'},c=new Chunk(p.cx,p.cz),terrain=Object.create(Terrain);terrain.init(p.seed,p.worldType);const cols=drainSteps(terrain.generateBaseSteps(c));const run=forceFallback=>EngineWorkers.submit('world.generate',{scope:WorkerIntegration.scope(),forceFallback,payloadFactory:()=>({payload:p})}).promise;
      const worker=await run(false),fallback=await run(true);return {worker:c.blocks.every((n,i)=>n===worker.blocks[i]),fallback:c.blocks.every((n,i)=>n===fallback.blocks[i]),cols:JSON.stringify(cols)===JSON.stringify(worker.cols)};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await t.test('alpine wind ambience uses the existing sound bus and is suppressed by shelter and pause',async()=>{
    const r=await page.evaluate(()=>{
      const a=AudioSystem,old={ctx:a.ctx,gains:a.gains,environment:a.environment,filter:a.environmentFilter,sky:world.getSky,bio:world.getBiome};let gain=0,frequency=0;let biome=BIO_MOUNTAINS,open=true;
      a.ctx={currentTime:0};a.gains=()=>{};a.environment={gain:{setTargetAtTime:v=>gain=v}};a.environmentFilter={frequency:{setTargetAtTime:v=>frequency=v}};world.getSky=()=>open?15:0;world.getBiome=()=>biome;player.y=112;player.inWater=false;player.onGround=false;Environment.wind.set(1,0);Weather.amount=0;Game.paused=false;
      try{a.update(.11);const mountain=gain,air=frequency;biome=BIO_PLAINS;a.update(.11);const plains=gain;biome=BIO_MOUNTAINS;open=false;a.update(.11);const sheltered=gain;Game.paused=true;a.update(.11);return {mountain,plains,sheltered,air,paused:gain===0};}finally{a.ctx=old.ctx;a.gains=old.gains;a.environment=old.environment;a.environmentFilter=old.filter;world.getSky=old.sky;world.getBiome=old.bio;Game.paused=false;}
    });assert.ok(r.mountain>r.plains*2);assert.ok(r.sheltered<r.mountain*.2);assert.ok(r.air>1500);assert.equal(r.paused,true);
  });
  assert.deepEqual(errors,[]);await page.evaluate(()=>{Game.stop();EngineWorkers.shutdown();});
});
