const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createServer}=require('node:http');
const {chromium}=require('playwright-core'),mod=require('@sparticuz/chromium'),binary=mod.default||mod;
test('coordinates, verified travel, live clock and native waterways',{timeout:300000},async t=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');for(const name of ['waterways','waterway-content'])assert.ok(html.includes(fs.readFileSync(path.join(__dirname,'../runtime/'+name+'.js'),'utf8')));
 const server=createServer((q,r)=>{r.setHeader('Content-Type','text/html');r.end(q.url==='/'?html:'');});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args,headless:true});t.after(()=>browser.close());const page=await browser.newPage({viewport:{width:1100,height:760},hasTouch:true}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(/Shader Error|VALIDATE_STATUS|NaN/.test(e.text()))errors.push(e.text());});
 await page.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>Avatar.root&&ModPackages.ready);
 await page.evaluate(()=>{
  Game.loop=()=>{};Game.start('waterways-fixture',null,{type:'flat',rules:{structures:true,hostiles:false}});Game.running=Game.ready=true;Game.paused=false;TouchControls.enabled=true;
  for(const id of ['start','pause','loading'])$(id).classList.add('hidden');
  window.waterReset=()=>{
   for(const id of ['start','pause','loading','settings'])$(id).classList.add('hidden');
   VoxelRuntime.objects.clear();world.reset('waterways-fixture');Terrain.init('waterways-fixture','flat');Mobs.clear();Entities.clear();Scheduler.clear();Game.running=Game.ready=true;Game.paused=false;Game.mode='survival';Game.worldInfo.rules={structures:false,hostiles:false};TouchControls.enabled=true;Settings.value.thirdPerson=false;
   for(let cx=-2;cx<=2;cx++)for(let cz=-2;cz<=2;cz++){const c=new Chunk(cx,cz);c.state=CH_LIT;c.sky.fill(15);for(let x=0;x<16;x++)for(let z=0;z<16;z++)for(let y=0;y<=63;y++)c.blocks[bidx(x,y,z)]=y===0?B.bedrock:y===63?B.grass_block:B.stone;c.recomputeHeights();world.chunks.set(c.key,c);}world.lastChunk=null;
   for(let x=-12;x<=12;x++)for(let z=-20;z<=12;z++)for(let y=60;y<=63;y++){const c=world.chunkAt(x,z);c.blocks[bidx(x&15,y,z&15)]=B.water;c.meta[bidx(x&15,y,z&15)]=0;}
   Player.reset([.5,64,18.5]);player.yaw=0;player.pitch=-.2;player.inventory.fill(null);player.inventory[0]={name:'fishing_rod',count:1};Input.reset();ChunkManager.pcx=0;ChunkManager.pcz=1;ChunkManager.needsScan=false;
  };
  window.waterCast=(power=1)=>{
   Input.buttons[2]=true;Fishing.latch=false;Fishing.use();
   for(let n=0;n<Math.ceil(power*11);n++)Fishing.update(.1);
   Input.buttons[2]=false;Fishing.update(.016);
   for(let n=0;n<240&&Fishing.state?.phase==='flight';n++)Fishing.update(.016);
   return Fishing.state;
  };waterReset();
 });
 await t.test('Packs coordinates shows live floor positions, copies plain coordinates and offers a selected-text fallback',async()=>{
  await page.evaluate(()=>{waterReset();Object.assign(player,{x:12.75,y:64.2,z:-3.1});BuiltinPacks.coordinates=true;BuiltinPacks.render();BuiltinPacks.update(1);Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copied=text;}}});});
  assert.equal(await page.locator('#coordinate-hud').innerText(),'XYZ 12 64 -4');await page.evaluate(()=>Survey.copy());assert.equal(await page.evaluate(()=>window.copied),'12 64 -4');
  const r=await page.evaluate(async()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined});const original=document.execCommand;document.execCommand=()=>false;try{await Survey.copy();const e=$('coordinate-copy-fallback');return {start:e.selectionStart,end:e.selectionEnd,text:e.value};}finally{document.execCommand=original;$('coordinate-copy-fallback')?.remove();}});assert.equal(r.start,0);assert.equal(r.end,r.text.length);
  await page.evaluate(()=>{BuiltinPacks.coordinates=false;BuiltinPacks.update(1);});
 });
 await t.test('coordinate commands accept strict absolute/relative values without resetting inventory, survival state or spawn',async()=>{
  const r=await page.evaluate(async()=>{
   waterReset();player.inventory[1]={name:'diamond',count:3};player.health=13;const spawn=JSON.stringify(player.spawn),relative=Survey.parse(['~2','~','~-4']);
   const started=Chat.command('/tp 8.5 65 18.5'),ok=await Survey.pending;
   let rejected=0;for(const command of ['/tp 1e9 64 0','/tp NaN 64 0','/tp 0 126 0','/tp 0x10 64 0','/tp 1 2','/tp ~Infinity ~ ~'])try{Chat.command(command);}catch{rejected++;}
   return {started,ok,relative,coords:Chat.command('/coords'),item:player.inventory[1],health:player.health,spawn:JSON.stringify(player.spawn)===spawn,rejected};
  });assert.ok(r.started.includes('Preparing')&&r.ok&&r.spawn);assert.deepEqual(r.relative,[2.5,64,14.5]);assert.match(r.coords,/8 65 18/);assert.deepEqual(r.item,{name:'diamond',count:3});assert.equal(r.health,13);assert.equal(r.rejected,6);
 });
 await t.test('teleport refuses blocked targets, preserves edited chunks, excludes concurrent requests and cancels across reset',async()=>{
  const r=await page.evaluate(async()=>{
   waterReset();world.setBlock(8,65,18,B.gold_block);const before=[player.x,player.y,player.z];Chat.command('/tp 8.5 65 18.5');let concurrent=false;try{Chat.command('/tp 2 65 18');}catch{concurrent=true;}const blocked=await Survey.pending===false&&JSON.stringify(before)===JSON.stringify([player.x,player.y,player.z])&&world.getBlock(8,65,18)===B.gold_block;
   Chat.command('/tp 1000 80 1000');const promise=Survey.pending;world.reset('changed');const cancelled=await promise===false;return {concurrent,blocked,cancelled};
  });assert.deepEqual(r,{concurrent:true,blocked:true,cancelled:true});
 });
 await t.test('all structure names are discoverable; cabin search is seeded/bounded and actual teleport verifies a generated site',async()=>{
  const r=await page.evaluate(async()=>{
   waterReset();Game.worldInfo.rules.structures=true;const before=world.chunks.size,a=Chat.command('/locate cabin'),b=Chat.command('/locate cabin'),notGenerated=before===world.chunks.size;
   const names=Chat.command('/structures'),started=Chat.command('/tp structure cabin'),ok=await Survey.pending;const c=world.chunkAt(floor(player.x),floor(player.z));
   const nearby=[...world.chunks.values()].some(c=>c.discovery?.kind==='cabin'&&Math.hypot(c.discovery.x-player.x,c.discovery.z-player.z)<20);
   return {a,same:a===b,notGenerated,names,ok,nearby,ground:Survey.safe(player.x,player.y,player.z,true)};
  });assert.ok(r.same&&r.notGenerated&&r.ok&&r.nearby&&r.ground,JSON.stringify(r));for(const name of ['shipwreck','portal','hamlet','dungeon','mineshaft'])assert.ok(r.names.includes(name));
 });
 await t.test('large dungeon teleport uses the surface entrance and disabled structure rules fail explicitly',async()=>{
  const r=await page.evaluate(async()=>{waterReset();let disabled=false;try{Chat.command('/tp dungeon');}catch{disabled=true;}Game.worldInfo.rules.structures=true;const site=DungeonWorld.locate('dungeon');Chat.command('/tp dungeon');const ok=await Survey.pending;return {disabled,ok,distance:Math.hypot(player.x-site.entrance.x,player.z-site.entrance.z),safe:Survey.safe(player.x,player.y,player.z,true)};});assert.ok(r.disabled&&r.ok&&r.safe);assert.ok(r.distance<12);
 });
 await t.test('clock has numeric time, a live day/night inventory icon and held face without unlimited texture allocation',async()=>{
  const r=await page.evaluate(()=>{
   waterReset();player.inventory[0]={name:'clock',count:1};Sky.time=6000;Avatar.update(.016);Survey.update(1);const day=Atlas.getIcon('clock'),text=$('clock-readout').textContent,face=!!Avatar.firstItem.userData.clockRig;
   Sky.time=18000;Survey.update(1);const night=Atlas.getIcon('clock'),changed=day!==night;HUD.refreshHotbar();const slot=$('hotbar').children[0];
   for(let time=0;time<48000;time+=250){Sky.time=time%24000;Survey.clockIcon();Survey.update(1);}return {face,changed,text,nightText:Survey.timeText(),cache:Survey.icons.size,live:slot.dataset.liveClock,finite:Array.from(Avatar.firstItem.geometry.attributes.position.array).every(Number.isFinite)};
  });assert.ok(r.face&&r.changed&&r.finite);assert.match(r.text,/12:00.*6000/);assert.ok(r.cache<=32);assert.equal(r.live,'true');
 });
 await t.test('rod/clock/boats use actual 3D geometry and all recipes/cooking use the existing field guide tables',async()=>{
  const r=await page.evaluate(()=>{
   waterReset();const rows=[];for(const name of ['clock','fishing_rod','oak_boat','birch_boat','spruce_boat']){const g=Entities.itemGeometry(name,0,65,18);g.computeBoundingBox();rows.push({name,model:g.userData.waterwayItem,depth:g.boundingBox.max.z-g.boundingBox.min.z,vertices:g.attributes.position.count});g.dispose();}
   const match=grid=>Recipes.match(grid.map(n=>n?{name:n,count:1}:null),3,3)?.item;
   return {rows,clock:match([null,'gold_ingot',null,'gold_ingot','redstone','gold_ingot',null,'gold_ingot',null]),rod:match([null,null,'stick',null,'stick','string','stick',null,'string']),boats:WaterwayContent.woods.map(w=>match([w+'_planks',null,w+'_planks',w+'_planks',w+'_planks',w+'_planks',null,null,null])),cooking:Recipes.smelting.raw_fish};
  });for(const row of r.rows)assert.ok(row.model&&row.depth>.04&&row.vertices>24,JSON.stringify(row));assert.equal(r.clock,'clock');assert.equal(r.rod,'fishing_rod');assert.deepEqual(r.boats,['oak_boat','birch_boat','spruce_boat']);assert.equal(r.cooking,'cooked_fish');
 });
 await t.test('boat placement requires real open water, spends one item and all three variants have distinct solid hulls/oars',async()=>{
  const r=await page.evaluate(()=>{
   waterReset();const rows=[];for(const [i,wood]of WaterwayContent.woods.entries()){player.inventory[0]={name:wood+'_boat',count:1};Watercraft.place(wood,{x:-6+i*6,y:63,z:0});const b=Watercraft.list().at(-1);rows.push({wood:b.wood,item:Player.held()===null,mesh:b.mesh.children.length,oars:b.mesh.userData.oars.length});}
   const count=Watercraft.list().length;player.inventory[0]={name:'oak_boat',count:1};Watercraft.place('oak',{x:0,y:63,z:20});const refused=Watercraft.list().length===count&&Player.held().count===1;
   return {rows,refused};
  });assert.ok(r.refused);for(const row of r.rows)assert.ok(row.item&&row.mesh===3&&row.oars===2,JSON.stringify(row));assert.deepEqual(r.rows.map(r=>r.wood),['oak','birch','spruce']);
 });
 await t.test('mounted boat floats, paddles using real controls, carries the player, respects walls and safely dismounts',async()=>{
  const r=await page.evaluate(()=>{
   waterReset();const b=VoxelRuntime.objects.spawn('engine:Boat',{x:.5,y:63.715,z:4.5,wood:'birch',yaw:0});Object.assign(player,{x:.5,y:64,z:6.5,pitch:0,yaw:0});Watercraft.mount(b);const mounted=Watercraft.riding===b;Input.keys.KeyW=true;
   for(let i=0;i<180;i++){Player.update(1/60);b.update(1/60);}const moved=b.z<1,carried=player.z===b.z&&Math.abs(player.y-b.y-.55)<.001,float=Math.abs(b.y-63.715)<.02;
   for(let x=-2;x<=2;x++)for(let y=63;y<68;y++)world.setBlock(x,y,-10,B.stone);for(let i=0;i<240;i++){Player.update(1/60);b.update(1/60);}const wall=b.z>=-9.2;
   Input.keys.KeyW=false;Input.keys.ShiftLeft=true;Player.update(.016);const left=!Watercraft.riding&&Survey.safe(player.x,player.y,player.z);return {mounted,moved,carried,float,wall,left};
  });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
 });
 await t.test('boat recovery drops the matching variant once and native objects survive save/restore without saving a rider',async()=>{
  const r=await page.evaluate(()=>{
   waterReset();const b=VoxelRuntime.objects.spawn('engine:Boat',{x:.5,y:63.715,z:4.5,wood:'spruce',yaw:1});for(let i=0;i<3;i++)b.interact({action:'attack'});const drop=Entities.list.filter(e=>e.stack?.name==='spruce_boat').length===1;
   VoxelRuntime.objects.spawn('engine:Boat',{x:3,y:63.7,z:3,wood:'birch',yaw:.5});VoxelRuntime.objects.spawn('engine:Aquatic',{x:1,y:61,z:1,species:'fish',variant:6,yaw:1});
   const data=Save.serialize();Save.validate(data);const snap=VoxelRuntime.objects.snapshot();VoxelRuntime.objects.clear();VoxelRuntime.objects.restore(snap);const match=JSON.stringify(snap.map(s=>s.data))===JSON.stringify(VoxelRuntime.objects.snapshot().map(s=>s.data));const bad=structuredClone(data);bad.runtime.objects[0].data.wood='evil';let rejected=false;try{Save.validate(bad);}catch{rejected=true;}
   return {drop,match,rejected,rider:Watercraft.riding===null};
  });assert.deepEqual(r,{drop:true,match:true,rejected:true,rider:true});
 });
 await t.test('native boats and aquatic variants follow existing dimension capture/return ownership',async()=>{
  const r=await page.evaluate(async()=>{
   waterReset();VoxelRuntime.objects.spawn('engine:Boat',{x:0,y:63.7,z:0,wood:'birch',yaw:.3});VoxelRuntime.objects.spawn('engine:Aquatic',{x:1,y:61,z:1,species:'turtle',variant:2,yaw:.8});
   VoxelRuntime.dimensions.create('engine:water-test','engine:NetherDimension',{seed:'water-test'});await VoxelRuntime.dimensions.transition('engine:water-test');const isolated=Watercraft.list().length===0&&AquaticLife.list().length===0;
   Game.ready=true;await VoxelRuntime.dimensions.transition('engine:overworld');const restored=Watercraft.list()[0]?.wood==='birch'&&AquaticLife.list()[0]?.species==='turtle';Game.ready=true;const save=Save.serialize();Save.validate(save);VoxelRuntime.dimensions.reset();return {isolated,restored,rider:Watercraft.riding===null};
  });assert.deepEqual(r,{isolated:true,restored:true,rider:true});
 });
 await t.test('fishing charges and zooms while held, casts a moving float only on release and rejects land',async()=>{
  const r=await page.evaluate(()=>{
   waterReset();Input.buttons[2]=true;Fishing.use();for(let i=0;i<11;i++)Fishing.update(.1);
   const charging=!!Fishing.draw&&!Fishing.state&&Fishing.charge>.99&&Player.fovTarget<Settings.value.fov-11;
   const d=Fishing.draw;Fishing.use();const latched=Fishing.draw===d;
   Input.buttons[2]=false;Fishing.update(.016);const flight=Fishing.state?.phase==='flight',z=Fishing.state?.z;Fishing.update(.1);const moves=Fishing.state?.z<z;
   for(let i=0;i<240&&Fishing.state?.phase==='flight';i++)Fishing.update(.016);const cast=Fishing.state?.phase==='wait';
   const resetZoom=Fishing.charge===0&&Player.fovTarget===Settings.value.fov;Input.buttons[2]=true;Fishing.use();const cleared=!Fishing.state&&player.inventory[0].dur===1;
   Fishing.cancel();Input.buttons[2]=false;Fishing.update(.01);player.pitch=-1;waterCast();const land=!Fishing.state;
   return {charging,latched,flight,moves,cast,resetZoom,cleared,land};
  });for(const [key,v]of Object.entries(r))assert.equal(v,true,key+JSON.stringify(r));
 });
 await t.test('cast power changes range, taps spend nothing, and swept float flight cannot pass through a wall',async()=>{
  const r=await page.evaluate(()=>{
   const ranges=[];for(const power of [.3,1]){waterReset();player.z=14.5;const s=waterCast(power);ranges.push(s?.phase==='wait'?14.5-s.z:0);}
   waterReset();Input.buttons[2]=true;Fishing.use();Fishing.update(.03);Input.buttons[2]=false;Fishing.update(.016);const tap=!Fishing.draw&&!Fishing.state&&!player.inventory[0].dur;
   for(let x=-2;x<=2;x++)for(let y=63;y<69;y++)world.setBlock(x,y,16,B.stone);waterCast();const wall=!Fishing.state&&!player.inventory.some(s=>s?.name==='raw_fish');
   return {ranges,tap,wall};
  });assert.ok(r.ranges[0]>0&&r.ranges[1]>r.ranges[0]+1,JSON.stringify(r));assert.ok(r.tap&&r.wall,JSON.stringify(r));
 });
 await t.test('fishing bite window, pressure skill game, fish/rare treasure delivery and failure have real outcomes',async()=>{
  const r=await page.evaluate(()=>{
   waterReset();const results=[];for(const chance of [.9,.001]){
    const s=waterCast();s.chance=chance;s.wait=0;Input.buttons[2]=false;Fishing.update(.01);const bite=s.phase==='bite';Input.buttons[2]=true;Fishing.use();const hooked=s.phase==='reel';
    for(let i=0;i<1500&&Fishing.state;i++){const target=.5+Math.sin((s.timer+.016)*1.8+s.motion)*.27;Input.buttons[2]=s.needle<target;Fishing.update(.016);}results.push({bite,hooked,done:Fishing.state===null});
   }
   const fish=player.inventory.some(s=>s?.name==='raw_fish'),treasure=player.inventory.some(s=>s?.name==='diamond');
   waterCast();Fishing.state.wait=0;Input.buttons[2]=false;Fishing.update(.01);for(let i=0;i<120;i++)Fishing.update(.016);const missed=!Fishing.state;
   const rare=Array.from({length:10000},(_,i)=>Fishing.roll(i/10000)).filter(n=>n!=='raw_fish').length;return {results,fish,treasure,missed,rare,dur:player.inventory[0].dur};
  });for(const row of r.results)assert.ok(row.bite&&row.hooked&&row.done,JSON.stringify(r));assert.ok(r.fish&&r.treasure&&r.missed,JSON.stringify(r));assert.equal(r.rare,500);assert.equal(r.dur,3);
 });
 await t.test('fishing cancels cleanly on inventory/input/world lifecycle changes and never farms while paused',async()=>{
  const r=await page.evaluate(()=>{
   waterReset();waterCast();const s=Fishing.state;player.inventory[0]={name:'clock',count:1};Fishing.update(.016);const swapped=!Fishing.state&&!s.bobber.parent&&!s.line.parent;
   player.inventory[0]={name:'fishing_rod',count:1};Input.buttons[2]=true;Fishing.latch=false;Fishing.use();Input.reset();const input=!Fishing.state&&!Fishing.draw&&Fishing.charge===0&&$('fishing-panel').hidden;
   return {swapped,input,empty:!Save.serialize().fishing};
  });assert.deepEqual(r,{swapped:true,input:true,empty:true});
 });
 await t.test('offhand rod charges/releases independently and item changes, pause or touch cancellation never cast',async()=>{
  const r=await page.evaluate(()=>{
   waterReset();player.inventory[0]={name:'clock',count:1};player.offhand[0]={name:'fishing_rod',count:1};Input.keys.KeyV=true;Player.withHand('off',()=>Fishing.use());for(let i=0;i<11;i++)Fishing.update(.1);
   const off=Fishing.draw?.hand==='off'&&Fishing.charge>.99;Input.keys.KeyV=false;Fishing.update(.016);const flight=Fishing.state?.hand==='off'&&Fishing.state.phase==='flight';Fishing.cancel();
   const cancelled=[];for(const reason of ['swap','pause','reset']){
    waterReset();Input.buttons[2]=true;Fishing.use();Fishing.update(.1);
    if(reason==='swap')player.inventory[0]={name:'clock',count:1};else if(reason==='pause')Game.paused=true;else Input.reset();
    Fishing.update(.016);cancelled.push(!Fishing.draw&&!Fishing.state&&Fishing.charge===0&&Player.fovTarget===Settings.value.fov);
   }
   Game.paused=false;return {off,flight,cancelled};
  });assert.ok(r.off&&r.flight&&r.cancelled.every(Boolean),JSON.stringify(r));
 });
 await t.test('fish variants and other aquatic animals use distinct bounded models, stay in water and drop real fish',async()=>{
  const r=await page.evaluate(()=>{
   waterReset();const rows=[];for(const species of AquaticLife.species)for(const variant of species==='fish'?[0,1,2,3,4,5,6,7]:[0]){
    const o=VoxelRuntime.objects.spawn('engine:Aquatic',{x:0,y:61,z:0,species,variant,yaw:0});for(let i=0;i<60;i++)o.update(.016);rows.push({species,variant,water:Physics.inFluid(o.x,o.y+.1,o.z,B.water),meshes:o.mesh.children.length,finite:o.mesh.position.toArray().every(Number.isFinite)});VoxelRuntime.objects.destroy(o);
   }
   const fish=VoxelRuntime.objects.spawn('engine:Aquatic',{x:0,y:61,z:0,species:'fish',variant:3,yaw:0});player.inventory[0]={name:'iron_sword',count:1};fish.interact({action:'attack'});return {rows,drop:Entities.list.some(e=>e.stack?.name==='raw_fish'),removed:!VoxelRuntime.objects.records.has(fish)};
  });assert.equal(r.rows.length,11);for(const row of r.rows)assert.ok(row.water&&row.finite&&row.meshes===2,JSON.stringify(row));assert.ok(r.drop&&r.removed);
 });
 await t.test('aquatic swimmers ascend, dive and move in both horizontal axes instead of staying on spawn planes',async()=>{
  const r=await page.evaluate(()=>{
   waterReset();const rows=[];
   for(const species of ['fish','turtle','jellyfish']){
    const o=VoxelRuntime.objects.spawn('engine:Aquatic',{x:0,y:61,z:0,species,variant:2,yaw:0});
    for(const delta of [[2,1.4,2],[-2,-1.4,-2]]){
     const start=[o.x,o.y,o.z];o.vx=o.vy=o.vz=0;o.goal={x:o.x+delta[0],y:o.y+delta[1],z:o.z+delta[2]};o.timer=20;
     for(let i=0;i<120;i++)o.update(1/60);
     rows.push({species,delta:[o.x-start[0],o.y-start[1],o.z-start[2]],water:o.clearWater(o.x,o.y,o.z)});
    }
    VoxelRuntime.objects.destroy(o);
   }
   return rows;
  });for(let i=0;i<r.length;i++){const row=r[i],sign=i%2?-1:1;assert.ok(row.water&&row.delta.every(d=>d*sign>.12),JSON.stringify(row));}
 });
 await t.test('autonomous fish/turtles/jellyfish explore the water volume and crabs descend to crawl on the seabed',async()=>{
  const r=await page.evaluate(()=>{
   waterReset();const rows=[];
   for(const species of AquaticLife.species){
    const o=VoxelRuntime.objects.spawn('engine:Aquatic',{x:0,y:61,z:0,species,variant:0,yaw:0}),min=[0,61,0],max=[0,61,0];let contained=true;
    for(let i=0;i<1800;i++){o.update(.05);const p=[o.x,o.y,o.z];for(let a=0;a<3;a++){min[a]=Math.min(min[a],p[a]);max[a]=Math.max(max[a],p[a]);}contained&&=o.clearWater(...p);}
    rows.push({species,span:max.map((v,a)=>v-min[a]),y:o.y,contained});VoxelRuntime.objects.destroy(o);
   }
   return rows;
  });for(const row of r){assert.ok(row.contained&&row.span[0]>.5&&row.span[2]>.5,JSON.stringify(row));if(row.species==='crab')assert.ok(row.y<60.3,JSON.stringify(row));else assert.ok(row.span[1]>.5,JSON.stringify(row));}
 });
 await t.test('blocked ascent does not freeze swimming, banks retain the whole body and nearby obstacles are avoided',async()=>{
  const r=await page.evaluate(()=>{
   waterReset();const o=VoxelRuntime.objects.spawn('engine:Aquatic',{x:0,y:63.59,z:0,species:'fish',variant:0,yaw:0});o.goal={x:4,y:66,z:4};o.timer=20;
   for(let i=0;i<240;i++)o.update(1/60);const surface=o.y+o.h<64.01,moved=Math.hypot(o.x,o.z)>.5;
   o.x=11.69;o.y=61;o.z=0;o.vx=o.vy=o.vz=0;o.goal={x:16,y:62,z:5};o.timer=20;let contained=true;
   for(let i=0;i<600;i++){o.update(1/60);contained&&=o.clearWater(o.x,o.y,o.z);}
   const changed=Math.abs(o.z)>.1;
   const t=VoxelRuntime.objects.spawn('engine:Aquatic',{x:12.49,y:61,z:0,species:'turtle',variant:0,yaw:0});const embedded=!t.clearWater(t.x,t.y,t.z);for(let i=0;i<60;i++)t.update(1/60);const recovered=embedded&&t.clearWater(t.x,t.y,t.z)&&t.x<12.4;
   world.setBlock(0,61,0,AIR);const dryMiddle=!t.clearWater(.5,61,.5);
   return {surface,moved,contained,changed,recovered,dryMiddle};
  });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
 });
 await t.test('water and lava cannot be mined or broken in survival/creative while buckets still collect water',async()=>{
  const r=await page.evaluate(()=>{
   waterReset();const rows=[];
   for(const mode of ['survival','creative'])for(const name of ['fishing_rod','bucket','oak_boat']){
    Game.mode=mode;player.inventory[0]={name,count:1};Interaction.target={x:0,y:63,z:0,face:FACE_PY};Interaction.useCooldown=0;
    for(let i=0;i<180;i++)Interaction.mine(.1);Interaction.breakBlock(0,63,0,true);
    rows.push({mode,name,water:world.getBlock(0,63,0)===B.water,crack:!Interaction.breaking});
   }
   world.setBlock(2,64,16,B.lava);Interaction.breakBlock(2,64,16,false);const lava=world.getBlock(2,64,16)===B.lava;
   Game.mode='survival';player.inventory[0]={name:'bucket',count:1};Player.withHand('main',()=>Items.get('bucket').onUse({x:0,y:63,z:0}));const bucket=world.getBlock(0,63,0)===AIR&&player.inventory.some(s=>s?.name==='water_bucket');
   world.setBlock(0,63,0,B.stone);Interaction.breakBlock(0,63,0,false);const solid=world.getBlock(0,63,0)===AIR;
   return {rows,lava,bucket,solid};
  });for(const row of r.rows)assert.ok(row.water&&row.crack,JSON.stringify(row));assert.ok(r.lava&&r.bucket&&r.solid,JSON.stringify(r));
 });
 await t.test('water life spawns only in loaded aquatic habitat, caps population and does not alter custom dimensions',async()=>{
  const r=await page.evaluate(()=>{
   waterReset();for(let i=0;i<400;i++)AquaticLife.update(2);const count=AquaticLife.list().length,water=AquaticLife.list().every(o=>o.clearWater(o.x,o.y,o.z));
   const active=VoxelRuntime.dimensions.active;try{VoxelRuntime.dimensions.active='test:custom';for(let i=0;i<50;i++)AquaticLife.update(2);}finally{VoxelRuntime.dimensions.active=active;}return {count,water,unchanged:AquaticLife.list().length===count};
  });assert.ok(r.count>0&&r.count<=18&&r.water&&r.unchanged,JSON.stringify(r));
 });
 await t.test('real touch Use casts once, releases the latch and hooks the bite using the same mobile control',async()=>{
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>Viewport.w===390);
  await page.evaluate(()=>{waterReset();document.body.classList.add('touch','playing');$('hud').style.display='';TouchControls.sync();Interaction.useCooldown=0;});
  const client=await page.context().newCDPSession(page),button=page.locator('#touch-actions [data-mouse="2"]'),rect=await button.boundingBox();assert.ok(rect);
  const down=()=>client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2,radiusX:1,radiusY:1,force:1,id:9}]}),up=()=>client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await down();await page.waitForFunction(()=>Input.buttons[2],null,{timeout:3000});const draw=await page.evaluate(()=>{Interaction.update(.016);for(let i=0;i<11;i++)Fishing.update(.1);return {charging:!!Fishing.draw,empty:!Fishing.state,charge:Fishing.charge,zoom:Player.fovTarget<Settings.value.fov};});assert.ok(draw.charging&&draw.empty&&draw.charge>.99&&draw.zoom,JSON.stringify(draw));
  await up();await page.waitForFunction(()=>!Input.buttons[2]);const flight=await page.evaluate(()=>{Fishing.update(.016);return Fishing.state?.phase;});assert.equal(flight,'flight');
  await page.evaluate(()=>{for(let i=0;i<240&&Fishing.state?.phase==='flight';i++)Fishing.update(.016);});assert.equal(await page.evaluate(()=>Fishing.state?.phase),'wait');
  await page.evaluate(()=>{Fishing.state.wait=0;Fishing.update(.016);Interaction.useCooldown=0;});
  await down();await page.waitForFunction(()=>Input.buttons[2],null,{timeout:3000});const r=await page.evaluate(()=>{Interaction.update(.016);return {hooked:Fishing.state?.phase==='reel',using:Input.buttons[2]};});await up();await page.waitForFunction(()=>!Input.buttons[2]);await page.evaluate(()=>{Fishing.cancel();Interaction.useCooldown=0;Fishing.latch=false;});
  await down();await page.waitForFunction(()=>Input.buttons[2]);await page.evaluate(()=>{Interaction.update(.016);Fishing.update(.1);});await client.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await page.waitForFunction(()=>!Input.buttons[2]);assert.ok(await page.evaluate(()=>!Fishing.draw&&!Fishing.state&&Fishing.charge===0));
  await client.detach();assert.deepEqual(r,{hooked:true,using:true});
 });
 await t.test('desktop right-button hold zooms and slows movement; release outside the canvas launches once',async()=>{
  await page.setViewportSize({width:1100,height:760});await page.waitForFunction(()=>Viewport.w===1100);
  await page.evaluate(()=>{waterReset();document.body.classList.remove('touch');TouchControls.enabled=false;Input.locked=true;Interaction.useCooldown=0;});
  await page.mouse.move(550,300);await page.mouse.down({button:'right'});
  const draw=await page.evaluate(()=>{
   Interaction.update(.016);Input.keys.KeyD=Input.keys.ControlLeft=true;
   for(let i=0;i<80;i++){Player.update(.016);Fishing.update(.016);}
   const result={charging:!!Fishing.draw,notCast:!Fishing.state,zoom:Player.fovTarget<=Settings.value.fov-11.9,slow:Math.hypot(player.vx,player.vz)<1.4,sprint:!player.sprinting};Input.keys.KeyD=Input.keys.ControlLeft=false;
   Object.assign(player,{x:.5,y:64,z:18.5,vx:0,vy:0,vz:0,yaw:0,pitch:-.2});return result;
  });for(const [k,v]of Object.entries(draw))assert.equal(v,true,k+JSON.stringify(draw));
  await page.mouse.move(1,1);await page.mouse.up({button:'right'});
  const r=await page.evaluate(()=>{Fishing.update(.016);const s=Fishing.state;for(let i=0;i<240&&Fishing.state?.phase==='flight';i++)Fishing.update(.016);const result={flight:!!s,wait:Fishing.state===s&&s.phase==='wait',zoom:Fishing.charge===0&&Player.fovTarget===Settings.value.fov};Fishing.cancel();TouchControls.enabled=true;Input.locked=false;return result;});assert.deepEqual(r,{flight:true,wait:true,zoom:true});
 });
 await t.test('portrait/landscape settings and the fishing skill HUD fit without page overflow',async()=>{
  for(const [width,height]of [[390,844],[844,390]]){
   await page.setViewportSize({width,height});await page.waitForFunction(w=>Viewport.w===w,width);
   const r=await page.evaluate(()=>{waterReset();document.body.classList.add('touch','playing');BuiltinPacks.coordinates=true;BuiltinPacks.update(1);const a=$('coordinate-hud').getBoundingClientRect();Game.paused=false;Input.buttons[2]=true;Fishing.use();Fishing.update(.016);const b=$('fishing-panel').getBoundingClientRect();Avatar.update(.016);Graphics.render(.016);return {coord:a.left>=0&&a.right<=innerWidth,panel:b.left>=0&&b.right<=innerWidth,overflow:document.documentElement.scrollWidth<=innerWidth,gl:Game.renderer.getContext().getError()};});assert.ok(r.coord&&r.panel&&r.overflow,JSON.stringify(r));assert.equal(r.gl,0);
  }
 });
 await t.test('native presentation: inspect floating wood variants, rod/skill HUD, aquatic silhouettes and clock in both orientations',async()=>{
  fs.mkdirSync(path.join(__dirname,'../.cache'),{recursive:true});await page.setViewportSize({width:1100,height:760});await page.waitForFunction(()=>Viewport.w===1100);
  await page.evaluate(()=>{
   waterReset();Settings.preset('High');Object.assign(Settings.value,{clouds:false,shadow:0});Settings.apply();Sky.time=6000;Weather.raining=false;Weather.amount=0;document.body.classList.remove('touch');$('hud').style.display='';$('msgs').replaceChildren();
   for(const c of world.chunks.values()){Lighting.initChunk(c);c.state=CH_LIT;}for(const c of world.chunks.values())Mesher.buildChunk(c);ChunkManager.urgent.clear();TerrainLOD.update(1);
   for(const [i,wood]of WaterwayContent.woods.entries())VoxelRuntime.objects.spawn('engine:Boat',{x:-5+i*5,y:63.715,z:3,wood,yaw:.4});
   for(let i=0;i<8;i++)VoxelRuntime.objects.spawn('engine:Aquatic',{x:-4+i*1.1,y:61,z:2,species:'fish',variant:i,yaw:.4});
   for(const [i,species]of ['turtle','crab','jellyfish'].entries())VoxelRuntime.objects.spawn('engine:Aquatic',{x:-3+i*3,y:60.7,z:-1,species,variant:i,yaw:.4});
   VoxelRuntime.objects.update(.016);player.pitch=-.2;Avatar.update(.016);Sky.update(0,Game.camera,Game.scene);HUD.refreshHotbar();HUD.update(.1);Waterways.presentation(1);Graphics.render(.016);
  });await page.screenshot({path:path.join(__dirname,'../.cache/waterways-boats-rod.png')});
  await page.evaluate(()=>{Input.buttons[2]=true;Fishing.use();for(let i=0;i<11;i++)Fishing.update(.1);Game.camera.fov=Player.fovTarget;Game.camera.updateProjectionMatrix();Avatar.update(.016);Waterways.presentation(.016);Graphics.render(.016);});await page.screenshot({path:path.join(__dirname,'../.cache/waterways-charged-cast.png')});await page.evaluate(()=>{Fishing.cancel();Input.reset();Game.camera.fov=Settings.value.fov;Game.camera.updateProjectionMatrix();});
  await page.evaluate(()=>{Object.assign(player,{x:0,y:64,z:5,yaw:0,pitch:-.1});Watercraft.mount(Watercraft.list()[1]);Settings.value.thirdPerson=true;Player.update(.016);VoxelRuntime.objects.update(.016);Avatar.update(.016);Waterways.presentation(.016);Sky.update(0,Game.camera,Game.scene);Graphics.render(.016);});await page.screenshot({path:path.join(__dirname,'../.cache/waterways-mounted.png')});await page.evaluate(()=>{Watercraft.leave(false);Settings.value.thirdPerson=false;});
  await page.evaluate(()=>{const eye=[.5,61.7,6];player.x=eye[0];player.y=eye[1]-1.62;player.z=eye[2];Game.camera.position.set(...eye);Game.camera.lookAt(.5,61.3,0);Game.camera.updateMatrixWorld();Avatar.hand.visible=false;Sky.update(0,Game.camera,Game.scene);Graphics.render(.016);});await page.screenshot({path:path.join(__dirname,'../.cache/waterways-aquatic.png')});
  await page.evaluate(()=>{Object.assign(player,{x:.5,y:64,z:18.5,yaw:0,pitch:-.2,eyeHeight:1.62});Avatar.update(.016);waterCast();Fishing.state.wait=0;Input.buttons[2]=false;Fishing.update(.016);Input.buttons[2]=true;Fishing.use();Fishing.update(.016);Sky.update(0,Game.camera,Game.scene);Graphics.render(.016);});await page.screenshot({path:path.join(__dirname,'../.cache/waterways-fishing-desktop.png')});
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>Viewport.w===390);await page.evaluate(()=>{document.body.classList.add('touch');TouchControls.enabled=true;TouchControls.sync();Avatar.update(.016);Sky.update(0,Game.camera,Game.scene);Fishing.update(.016);Graphics.render(.016);});await page.screenshot({path:path.join(__dirname,'../.cache/waterways-fishing-phone.png')});
  await page.evaluate(()=>{Fishing.cancel();Input.reset();player.inventory[0]={name:'clock',count:1};Sky.time=18000;Avatar.update(.016);HUD.refreshHotbar();Waterways.presentation(1);Sky.update(0,Game.camera,Game.scene);Graphics.render(.016);});await page.screenshot({path:path.join(__dirname,'../.cache/waterways-clock-phone.png')});await page.evaluate(()=>{Sky.time=6000;Sky.update(0,Game.camera,Game.scene);HUD.update(1);Waterways.presentation(1);Graphics.render(.016);});await page.screenshot({path:path.join(__dirname,'../.cache/waterways-clock-day-phone.png')});
  await page.evaluate(()=>{BuiltinPacks.coordinates=true;BuiltinPacks.update(1);});await page.screenshot({path:path.join(__dirname,'../.cache/waterways-coordinates-phone.png')});
 });
 await t.test('no browser or shader errors',()=>assert.deepEqual(errors,[]));
});
