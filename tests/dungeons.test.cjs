const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createServer}=require('node:http');
const {chromium}=require('playwright-core'),mod=require('@sparticuz/chromium'),binary=mod.default||mod;
test('dungeon-led survival: connected large plans, bounded encounters, actors and solid tools',{timeout:300000},async t=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');for(const name of ['solid-tools','dungeon-world','dungeon-actors'])assert.ok(html.includes(fs.readFileSync(path.join(__dirname,'../runtime/'+name+'.js'),'utf8')));
 const server=createServer((q,r)=>{r.setHeader('Content-Type','text/html');r.end(html);});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args,headless:true});t.after(()=>browser.close());const page=await browser.newPage({viewport:{width:1100,height:760},hasTouch:true}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(/Shader Error|VALIDATE_STATUS/.test(e.text()))errors.push(e.text());});
 await page.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>Avatar.root&&ModPackages.ready);
 await page.evaluate(()=>{
  Game.loop=()=>{};Game.start('underworks-tests',null,{type:'flat',rules:{structures:false,hostiles:true}});Game.running=Game.ready=true;Game.paused=false;TouchControls.enabled=true;
  for(const id of ['start','pause','loading'])$(id).classList.add('hidden');
  window.flatChunk=(cx,cz)=>{const c=new Chunk(cx,cz);c.state=CH_GENERATED;c.blocks.fill(B.stone);for(let x=0;x<16;x++)for(let z=0;z<16;z++){c.blocks[bidx(x,0,z)]=B.bedrock;c.blocks[bidx(x,63,z)]=B.grass_block;for(let y=64;y<128;y++)c.blocks[bidx(x,y,z)]=AIR;}c.sky.fill(15);c.recomputeHeights();world.chunks.set(c.key,c);world.lastChunk=null;return c;};
  window.resetDungeon=()=>{world.reset('underworks-tests');Terrain.init('underworks-tests','flat');Mobs.clear();Entities.clear();Scheduler.clear();Game.running=Game.ready=true;Game.paused=false;Game.mode='survival';Game.worldInfo.rules={structures:false,hostiles:true};for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)flatChunk(x,z);Player.reset([.5,64,.5]);Input.reset();TouchControls.enabled=true;ChunkManager.pcx=ChunkManager.pcz=0;};
  window.makePlan=(theme='labyrinth',seed=9,entranceH=63,y=24)=>DungeonWorld.plan({id:'fixture:'+theme+':'+seed,kind:theme==='mineshaft'?'mineshaft':'dungeon',theme,seed,x:0,z:0,y,entranceH,entrance:{x:-36,y:entranceH+1,z:-36}});
  resetDungeon();
 });
 await t.test('all five dungeon themes and giant mine have physical paths to every room and a return stair',async()=>{
  const rows=await page.evaluate(()=>{
   const rows=[];
   for(const theme of [...DungeonWorld.themes,'mineshaft'])for(const seed of [9,14,31]){
    const p=makePlan(theme,seed,seed===31?94:63,seed===14?32:24),blocks=new Map();for(const part of p.chunks.values())for(const b of part.blocks)blocks.set(b.x+','+b.y+','+b.z,b.id);
    const get=(x,y,z)=>blocks.get(x+','+y+','+z)??B.stone,walk=(x,y,z)=>Blocks.byId[get(x,y-1,z)].solid&&!Blocks.byId[get(x,y,z)].solid&&!Blocks.byId[get(x,y+1,z)].solid;
    const start=p.site.entrance,key=(x,y,z)=>x+','+y+','+z,queue=[[start.x,start.y,start.z]],seen=new Set([key(start.x,start.y,start.z)]);let head=0;
    while(head<queue.length&&queue.length<150000){const [x,y,z]=queue[head++];for(const [dx,dz]of [[1,0],[-1,0],[0,1],[0,-1]])for(const dy of [0,1,-1]){
      const nx=x+dx,ny=y+dy,nz=z+dz,k=key(nx,ny,nz);if(Math.abs(nx)>41||Math.abs(nz)>41||ny<8||ny>110||seen.has(k)||!walk(nx,ny,nz))continue;
      if(dy===1&&Blocks.byId[get(x,y+2,z)].solid||dy===-1&&Blocks.byId[get(nx,y+2,nz)].solid)continue;
      seen.add(k);queue.push([nx,ny,nz]);
    }}
    rows.push({theme,seed,blocks:p.blocks,chunks:p.chunks.size,rooms:p.rooms.length,edges:p.edges.length,missing:p.rooms.filter(r=>!seen.has(key(r.x,r.y,r.z))).map(r=>r.index),visited:seen.size});
   }return rows;
  });for(const r of rows){assert.deepEqual(r.missing,[],JSON.stringify(r));assert.ok(r.rooms>=25&&r.chunks>=9&&r.blocks>12000&&r.blocks<65000,JSON.stringify(r));}t.diagnostic(JSON.stringify(rows));
 });
 await t.test('layouts are seeded, varied, cached boundedly and do not depend on generation order',async()=>{
  const r=await page.evaluate(()=>{
   const signature=p=>JSON.stringify([...p.chunks].sort().map(([k,c])=>[k,c.blocks.map(b=>[b.x,b.y,b.z,b.id]),c.tiles]));
   const a=signature(makePlan('labyrinth',3)),b=signature(makePlan('labyrinth',4));DungeonWorld.plans.clear();const again=signature(makePlan('labyrinth',3));
   for(let i=0;i<12;i++)makePlan(DungeonWorld.themes[i%5],i+10);
   return {same:a===again,different:a!==b,cache:DungeonWorld.plans.size,stats:DungeonWorld.stats};
  });assert.ok(r.same&&r.different);assert.ok(r.cache<=4);t.diagnostic(JSON.stringify(r.stats));
 });
 await t.test('real decoration publishes only the owned chunk and skips modified saved chunks / disabled worlds',async()=>{
  const r=await page.evaluate(()=>{
   resetDungeon();const plan=makePlan('archive',2),keys=[...plan.chunks.keys()],coordinates=key=>{const b=plan.chunks.get(key).blocks[0];return [b.x>>4,b.z>>4];};const before=world.pending?.size||0;
   const override=DungeonWorld.forChunk;DungeonWorld.forChunk=()=>plan.site;
   try{
    Game.worldInfo.rules.structures=true;
    const checks=[];for(const key of keys.slice().reverse()){const [cx,cz]=coordinates(key),c=flatChunk(cx,cz);const neighbor=world.getChunk(cx+1,cz),copy=neighbor?.blocks.slice();DungeonWorld.decorate(c);if(neighbor)checks.push(copy.every((v,i)=>neighbor.blocks[i]===v));}
    const valid=keys.every(key=>{const c=world.getChunk(...coordinates(key));return plan.chunks.get(key).blocks.every(b=>c.blocks[bidx(b.x&15,b.y,b.z&15)]===b.id);});
    const c=world.getChunk(...coordinates(keys[0]));c.modified=true;const snapshot=c.blocks.slice();const skipped=DungeonWorld.decorate(c)===false&&snapshot.every((v,i)=>c.blocks[i]===v);
    c.modified=false;Game.worldInfo.rules.structures=false;const disabled=DungeonWorld.decorate(c)===false;
    return {valid,neighbors:checks.every(Boolean),skipped,disabled,noPending:(world.pending?.size||0)===before};
   }finally{DungeonWorld.forChunk=override;}
  });for(const [k,v]of Object.entries(r))assert.equal(v,true,k);
 });
 await t.test('no ambient hostiles at night, in dark caves or Nether; only intact encounter anchors spawn with caps/charges',async()=>{
  const r=await page.evaluate(()=>{
   resetDungeon();Sky.dayFactor=0;Sky.time=18000;for(let i=0;i<400;i++){Scheduler.tick++;Mobs.spawnTick();}const quiet=Mobs.list.every(m=>!m.def.hostile);
   const nether=Nether.active;try{Nether.active=()=>true;for(let i=0;i<100;i++){Scheduler.tick++;Mobs.spawnTick();}}finally{Nether.active=nether;}const netherQuiet=Mobs.list.every(m=>!m.def.hostile);
   const c=world.getChunk(0,0);world.setBlock(5,64,5,B.spawner);world.setTile(5,64,5,{type:'spawner',mob:'zombie',cooldown:0,encounter:'dungeon',charges:2});
   const tile=world.getTile(5,64,5);for(let i=0;i<30;i++){tile.cooldown=0;Mobs.spawnTick();}const count=Mobs.list.filter(m=>m.def.hostile).length;
   tile.charges=3;Mobs.clear();world.setBlock(5,64,5,AIR);for(let i=0;i<20;i++){tile.cooldown=0;Mobs.spawnTick();}const destroyed=Mobs.list.every(m=>!m.def.hostile);
   return {quiet,netherQuiet,count,chargesAfter:tile.charges,destroyed};
  });assert.ok(r.quiet&&r.netherQuiet&&r.destroyed);assert.ok(r.count>0&&r.count<=2,JSON.stringify(r));assert.equal(r.chargesAfter,3);
 });
 await t.test('Disable hostiles in Settings clears existing native enemies and persists the original enabled-rule save contract',async()=>{
  await page.evaluate(()=>{resetDungeon();Mobs.spawnMob('zombie',3,64,3,{variant:'whole'});Mobs.spawnMob('cow',6,64,3);Settings.open();});
  await page.locator('#disable-hostiles').check();
  const r=await page.evaluate(()=>{const data=Save.serialize();Save.validate(data);return {rule:Game.worldInfo.rules.hostiles,live:Mobs.list.filter(m=>!m.dead).map(m=>m.type),saved:data.worldInfo.rules.hostiles,label:$('world-hostiles').parentElement.textContent};});
  assert.equal(r.rule,false);assert.equal(r.saved,false);assert.deepEqual(r.live,['cow']);assert.ok(r.label.includes('Disable hostiles')&&r.label.includes('only'));
  await page.locator('#settings-close').click();await page.evaluate(()=>{Game.paused=false;Game.worldInfo.rules.hostiles=true;});
 });
 await t.test('Walking Dead / Curse Bone role and missing-limb variants are real models with correct crawler bounds',async()=>{
  const rows=await page.evaluate(()=>{
   resetDungeon();const rows=[];for(const type of ['zombie','skeleton'])for(const variant of DungeonActors.variants){
    const m=Mobs.spawnMob(type,3,64,3,{variant,role:'sword'});Mobs.update(.016);
    rows.push({type,variant,head:m.parts.head.visible,left:m.parts.arms[0].visible,legs:m.parts.legs.every(l=>l.visible),height:m.h,name:m.hostileName,weapon:!!m.parts.weapon,finite:m.mesh.position.toArray().every(Number.isFinite)});Mobs.clear();
   }return rows;
  });for(const r of rows){assert.ok(r.finite);assert.equal(r.head,r.variant!=='headless');assert.equal(r.left,r.variant!=='one_arm');assert.equal(r.legs,r.variant!=='crawler');if(r.variant==='crawler')assert.equal(r.height,.85);if(r.type==='skeleton')assert.ok(r.weapon&&r.name==='Curse Bone');else assert.ok(r.name.startsWith('Walking Dead'));}
 });
 await t.test('Curse Bone swords and archers use different actual attacks, not just different names',async()=>{
  const r=await page.evaluate(()=>{
   resetDungeon();const sword=Mobs.spawnMob('skeleton',.5,64,-1,{variant:'whole',role:'sword'});Mobs.tick();const melee=player.health===16&&Entities.list.every(e=>e.kind!=='arrow');
   Mobs.clear();player.damageTimer=0;const archer=Mobs.spawnMob('skeleton',.5,64,-7,{variant:'whole',role:'archer'});Mobs.tick();Mobs.update(.016);return {melee,arrow:Entities.list.some(e=>e.kind==='arrow'&&e.owner==='skeleton'),rig:!!archer.parts.weapon.userData.bowRig};
  });assert.deepEqual(r,{melee:true,arrow:true,rig:true});
 });
 await t.test('TNT Miner has cancellable ignition then a committed, visible fuse; killing before ignition is safe',async()=>{
  const r=await page.evaluate(()=>{
   resetDungeon();let m=Mobs.spawnMob('creeper',.5,64,-2,{variant:'miner'});const humanoid=m.parts.arms.length===2&&m.parts.legs.length===2&&!!m.parts.bomb;
   for(let i=0;i<7;i++)Mobs.tick();const windup=m.igniteStage===7&&m.fuse===-1;player.z=9;for(let i=0;i<8;i++)Mobs.tick();const cancelled=m.fuse===-1&&m.igniteStage===0;
   m.hurt(100,'player');const safe=!Entities.list.some(e=>e.kind==='tnt');Mobs.clear();player.z=.5;m=Mobs.spawnMob('creeper',.5,64,-2);
   for(let i=0;i<14;i++)Mobs.tick();Mobs.update(.016);const lit=m.fuse===46&&m.parts.spark.userData.lit===true;const scale=m.mesh.scale.x;
   player.z=12;for(let i=0;i<5;i++)Mobs.tick();const committed=m.fuse===41;
   m.hurt(100,'player');const drop=Entities.list.find(e=>e.kind==='tnt');return {humanoid,windup,cancelled,safe,lit,scale,committed,drop:!!drop,fuse:drop?.fuse};
  });for(const k of ['humanoid','windup','cancelled','safe','lit','committed','drop'])assert.equal(r[k],true,k+JSON.stringify(r));assert.equal(r.scale,1);assert.equal(r.fuse,41);
 });
 await t.test('TNT Miner explosion really occurs after the escape window and never resets when sight is lost',async()=>{
  const r=await page.evaluate(()=>{
   resetDungeon();const m=Mobs.spawnMob('creeper',.5,64,-2);for(let i=0;i<14;i++)Mobs.tick();player.z=14;for(let i=0;i<45;i++)Mobs.tick();const before=!m.dead;Mobs.tick();return {before,dead:m.dead,crater:world.getBlock(0,63,-2)===AIR,safe:player.health===20};
  });assert.deepEqual(r,{before:true,dead:true,crater:true,safe:true});
 });
 await t.test('spike plates warn, allow escape, damage only at strike, persist spent metadata and can be reset',async()=>{
  const r=await page.evaluate(()=>{
   resetDungeon();world.setBlock(0,63,0,B.spike_trap);DungeonTraps.tick();const warning=world.getMeta(0,63,0)===1&&player.health===20;
   player.x=3;for(let i=0;i<16;i++)DungeonTraps.tick();const escaped=player.health===20&&world.getMeta(0,63,0)===2;
   DungeonTraps.rearm(0,63,0);player.x=.5;for(let i=0;i<16;i++)DungeonTraps.tick();const struck=player.health===15&&world.getMeta(0,63,0)===2;
   const data=Save.serialize();Save.validate(data);const spent=world.serializeChunk(world.getChunk(0,0)).m.includes(2);world.reset('next');return {warning,escaped,struck,spent,cleared:DungeonTraps.active.size===0};
  });for(const [k,v]of Object.entries(r))assert.equal(v,true,k);
 });
 await t.test('solid swords, shields and every native tool tier have physical multi-depth geometry with one material path',async()=>{
  const rows=await page.evaluate(()=>{
   resetDungeon();const rows=[];for(const name of ['shield',...Object.keys(TOOL_TIERS).flatMap(t=>['sword','axe','pickaxe','shovel','hoe'].map(k=>t+'_'+k))]){
    const g=Entities.itemGeometry(name,0,65,0);g.computeBoundingBox();const z=new Set(Array.from(g.attributes.position.array).filter((_,i)=>i%3===2).map(v=>v.toFixed(4)));rows.push({name,solid:g.userData.solidTool,depth:g.boundingBox.max.z-g.boundingBox.min.z,z:z.size,normal:!!g.attributes.normal,finite:Array.from(g.attributes.position.array).every(Number.isFinite)});g.dispose();
   }return rows;
  });for(const r of rows){assert.ok(r.solid&&r.normal&&r.finite,JSON.stringify(r));assert.ok(r.depth>.04&&r.z>=4,JSON.stringify(r));}
 });
 await t.test('native solid tools stay inside the portrait frustum and reframe after orientation changes',async()=>{
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>Viewport.w===390);
  const rows=await page.evaluate(()=>{
   resetDungeon();Settings.value.thirdPerson=false;Input.reset();player.yaw=player.pitch=0;const rows=[];
   for(const kind of ['sword','pickaxe','axe','shovel','hoe']){
    player.inventory[0]={name:'iron_'+kind,count:1};Avatar.update(.016);Game.camera.updateMatrixWorld(true);const mesh=Avatar.firstItem,points=mesh.geometry.attributes.position;
    let max=-Infinity,min=Infinity;for(let i=0;i<points.count;i++){const v=new THREE.Vector3().fromBufferAttribute(points,i).applyMatrix4(mesh.matrixWorld).project(Game.camera);max=Math.max(max,v.x);min=Math.min(min,v.x);}rows.push({kind,min,max,x:mesh.position.x});
   }return rows;
  });for(const r of rows)assert.ok(r.max<1&&r.min>-1,JSON.stringify(r));
  await page.setViewportSize({width:1100,height:760});await page.waitForFunction(()=>Viewport.w===1100);
  assert.equal(await page.evaluate(()=>{Avatar.update(.016);return Avatar.firstItem.position.x;}),.1);
 });
 await t.test('crouch bends torso/head forward in all cardinal orientations, keeps feet grounded and recovers',async()=>{
  const rows=await page.evaluate(()=>{
   resetDungeon();Game.mode='creative';Settings.value.thirdPerson=true;Avatar.reducedMotion=true;const rows=[];
   for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2]){player.yaw=yaw;player.vx=player.vz=0;player.onGround=true;player.sneaking=true;Avatar.resetMotion();for(let i=0;i<80;i++)Avatar.update(1/60);Avatar.root.updateMatrixWorld(true);
    const top=Avatar.body.localToWorld(new THREE.Vector3(0,.3,0)),bottom=Avatar.body.localToWorld(new THREE.Vector3(0,-.3,0)),forward=new THREE.Vector3(...Player.forward());
    const foot=Avatar.legs[0].localToWorld(new THREE.Vector3(0,-.75,0));rows.push({dot:top.sub(bottom).dot(forward),foot:foot.y-player.y,bend:Avatar.body.rotation.x});
   }player.sneaking=false;for(let i=0;i<80;i++)Avatar.update(1/60);rows.push({recovered:Math.abs(Avatar.body.rotation.x)<.001});return rows;
  });for(const r of rows.slice(0,4)){assert.ok(r.dot>.1&&r.bend<-.2,JSON.stringify(r));assert.ok(Math.abs(r.foot)<.015,JSON.stringify(r));}assert.ok(rows[4].recovered);
 });
 await t.test('save round-trip preserves variants, combat roles, lit fuse and new trap IDs while legacy saves remain accepted',async()=>{
  const r=await page.evaluate(()=>{
   resetDungeon();Mobs.spawnMob('zombie',3,64,3,{variant:'crawler'});Mobs.spawnMob('skeleton',6,64,3,{variant:'one_arm',role:'sword'});Mobs.spawnMob('creeper',9,64,3,{fuse:31,igniteStage:14});
   const data=Save.serialize();Save.validate(data);const snapshots=data.mobs;Mobs.clear();Mobs.restore(snapshots);const match=JSON.stringify(Mobs.snapshot().map(m=>[m.type,m.variant,m.role,m.fuse]))===JSON.stringify(snapshots.map(m=>[m.type,m.variant,m.role,m.fuse]));
   const legacy=structuredClone(data);for(const m of legacy.mobs){delete m.variant;delete m.role;delete m.fuse;delete m.igniteStage;}Save.validate(legacy);
   const bad=structuredClone(data);bad.mobs[0].variant='anything';let rejected=false;try{Save.validate(bad);}catch{rejected=true;}
   return {match,rejected,append:B.spike_trap===B.carrot_crop+1,legacy:true};
  });assert.deepEqual(r,{match:true,rejected:true,append:true,legacy:true});
 });
 await t.test('locate command reports a deterministic real surface entrance without changing the world',async()=>{
  const r=await page.evaluate(()=>{resetDungeon();Game.worldInfo.rules.structures=true;const a=Chat.command('/locate dungeon'),b=Chat.command('/locate dungeon'),mine=Chat.command('/locate mineshaft');return {a,same:a===b,mine,chunks:world.chunks.size,plans:DungeonWorld.plans.size};});assert.ok(r.same&&r.a.includes('entrance:')&&r.mine.includes('entrance:'),JSON.stringify(r));assert.equal(r.chunks,9);assert.equal(r.plans,0);
 });
 await t.test('no browser/shader errors',()=>assert.deepEqual(errors,[]));
});
