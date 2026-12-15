const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createServer}=require('node:http');
const {chromium}=require('playwright-core'),mod=require('@sparticuz/chromium'),binary=mod.default||mod;

test('survival combat, usable content and real renderer choices',{timeout:240000},async t=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');assert.ok(html.includes(fs.readFileSync(path.join(__dirname,'../runtime/survival-combat.js'),'utf8')));
 const server=createServer((q,r)=>{r.setHeader('Content-Type','text/html');r.end(html);});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args,headless:true});t.after(()=>browser.close());
 const url='http://127.0.0.1:'+server.address().port,errors=[];
 const setup=async p=>{
  p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(/Shader Error|VALIDATE_STATUS/.test(e.text()))errors.push(e.text());});
  await p.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
 };
 const page=await browser.newPage({viewport:{width:1000,height:740},hasTouch:true});await setup(page);await page.goto(url);await page.waitForFunction(()=>ModPackages.ready&&Avatar.root);
 await page.evaluate(()=>{
  Game.loop=()=>{};Settings.setDistance(2);Game.start('survival-ready',null,{type:'flat',rules:{structures:false,hostiles:true}});Game.ready=Game.running=true;Game.paused=false;TouchControls.enabled=true;
  for(const id of ['start','loading','pause'])$(id).classList.add('hidden');
  for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){const c=new Chunk(x,z);c.state=CH_LIT;c.sky.fill(15);for(let a=0;a<16;a++)for(let b=0;b<16;b++)c.blocks[bidx(a,63,b)]=B.grass_block;c.recomputeHeights();world.chunks.set(c.key,c);}world.lastChunk=null;
  window.resetCombat=()=>{
   if(Screens.isOpen())Screens.close();Input.reset();Game.mode='survival';Game.paused=false;player.dead=false;Player.reset([.5,64,.5]);player.yaw=player.pitch=0;player.onGround=true;player.inventory.fill(null);player.inventory[0]={name:'iron_sword',count:1};player.offhand=[{name:'shield',count:1}];
   Interaction.target=Interaction.targetMob=Interaction.targetRuntime=null;Interaction.useCooldown=Interaction.attackCooldown=0;CombatFeedback.blocked=0;Mobs.clear();Entities.clear();BowDraw.cancel();BowDraw.update(0);
  };resetCombat();
 });
 await t.test('attack readiness follows the actual recovery, not the newly selected weapon',async()=>{
  const r=await page.evaluate(()=>{
   resetCombat();player.inventory[0]={name:'iron_axe',count:1};const mob=Mobs.spawnMob('zombie',.5,64,-2);Interaction.attack(mob);CombatFeedback.update(0);
   const start={label:$('attack-readiness').textContent,value:+$('attack-readiness').getAttribute('aria-valuenow'),hp:mob.health};
   player.inventory[0]={name:'iron_sword',count:1};Interaction.update(.25);CombatFeedback.update(.25);const half=+$('attack-readiness').getAttribute('aria-valuenow');
   const denied=Interaction.attack(mob)===false;Interaction.update(.25);Interaction.targetMob=mob;CombatFeedback.update(.25);const ready=+$('attack-readiness').getAttribute('aria-valuenow');
   return {start,half,denied,ready,second:Interaction.attack(mob)};
  });assert.deepEqual(r,{start:{label:'Recovering',value:0,hp:11},half:50,denied:true,ready:100,second:true});
 });
 await t.test('falling jump attacks crit for 1.5x and exclusions stay ordinary; saturation rewards cooked food',async()=>{
  const r=await page.evaluate(()=>{
   resetCombat();const ordinary=Mobs.spawnMob('zombie',.5,64,-2);Interaction.attack(ordinary);const normalDamage=20-ordinary.health;
   resetCombat();const falling=Mobs.spawnMob('zombie',.5,64,-2);player.onGround=false;player.vy=-2;player.fallStart=65;const crit=Interaction.attack(falling);CombatFeedback.update(0);const criticalDamage=20-falling.health,criticalLabel=$('attack-readiness').textContent,criticalParticles=Particles.n>0,criticalVisual=$('critical-hit-fx').classList.contains('show')&&getComputedStyle($('critical-hit-fx')).opacity==='1',criticalAnimation=getComputedStyle(document.querySelector('.critical-hit-ring')).animationName,criticalValue=$('critical-hit-value').textContent;
   resetCombat();const rising=Mobs.spawnMob('zombie',.5,64,-2);player.onGround=false;player.vy=3;player.fallStart=64;Interaction.attack(rising);const risingDamage=20-rising.health;
   resetCombat();player.health=10;player.hunger=20;player.saturation=20;for(let i=0;i<40;i++)Player.tick();const fedHeal=player.health===11;
   player.health=10;player.hunger=20;player.saturation=0;player.exhaustion=0;player.regenTimer=0;for(let i=0;i<40;i++)Player.tick();const unfedNoEarlyHeal=player.health===10;for(let i=0;i<40;i++)Player.tick();const unfedHeal=player.health===11;
   player.saturation=10;const cooked=Items.get('cooked_beef').food.saturation>Items.get('beef').food.saturation;
   HUD.drawBars();const ctx=$('bars').getContext('2d'),pixels=ctx.getImageData(0,0,364,40).data;let blue=false;for(let i=0;i<pixels.length;i+=4)if(pixels[i+2]>pixels[i]+35&&pixels[i+2]>pixels[i+1]+15&&pixels[i+2]>130){blue=true;break;}
   resetCombat();player.hunger=10;player.saturation=0;player.inventory[0]={name:'cooked_beef',count:1};Input.buttons[2]=true;Interaction.eatTimer=0;Interaction.update(1.61);
   const nutritionReceipt=$('msgs').lastElementChild?.textContent,receiptBlue=$('msgs').lastElementChild?.classList.contains('nutrition-receipt');
   return {normalDamage,crit,criticalDamage,criticalLabel,criticalParticles,criticalVisual,criticalAnimation,criticalValue,risingDamage,fedHeal,unfedNoEarlyHeal,unfedHeal,cooked,blue,nutritionReceipt,receiptBlue};
  });
  assert.deepEqual(r,{normalDamage:6,crit:true,criticalDamage:9,criticalLabel:'CRITICAL · 1.5×',criticalParticles:true,criticalVisual:true,criticalAnimation:'critical-ring-in',criticalValue:'9 DAMAGE · 1.5×',risingDamage:6,fedHeal:true,unfedNoEarlyHeal:true,unfedHeal:true,cooked:true,blue:true,nutritionReceipt:'Ate Cooked Beef · +8 hunger · +12.8 saturation',receiptBlue:true});
 });
 await t.test('natural spawning rejects tree canopies, and ground mobs can descend safe ledges',async()=>{
  const r=await page.evaluate(()=>{
   resetCombat();const spots=[[8,64,8],[8,65,8],[8,66,8],[11,66,10],[13,65,10]],before=spots.map(([x,y,z])=>world.getBlock(x,y,z));
   world.setBlock(8,64,8,B.oak_log);world.setBlock(8,65,8,B.oak_leaves);world.setBlock(8,66,8,B.oak_leaves);
   const treeTop=world.getHeight(8,8),canopySpawn=Mobs.spawnY(8,8,MOB_TYPES.pig,treeTop,12),clearingSpawn=Mobs.spawnY(9,8,MOB_TYPES.pig);
   world.setBlock(11,66,10,B.stone);const mob={x:10.5,y:70,z:10.5};const safeDrop=Mobs.safeAhead(mob,1,0);
   world.setBlock(13,65,10,B.stone);mob.x=12.5;const deepDrop=Mobs.safeAhead(mob,1,0);
   world.setBlock(20,64,20,B.stone);const walker=Mobs.spawnMob('pig',20.5,65,20.5);Object.assign(walker,{state:'wander',stateTimer:10,moveX:1,moveZ:0,onGround:true,fallStart:65});for(let i=0;i<100;i++)Mobs.update(.05);const walkedDown=walker.x>22&&walker.onGround&&Math.abs(walker.y-64)<.08;
   spots.forEach(([x,y,z],i)=>world.setBlock(x,y,z,before[i]));world.setBlock(20,64,20,AIR);return {treeTop,canopySpawn,clearingSpawn,safeDrop,deepDrop,walkedDown,walkerX:walker.x,walkerY:walker.y};
  });
  assert.equal(r.canopySpawn,null,JSON.stringify(r));assert.equal(r.clearingSpawn,64,JSON.stringify(r));assert.equal(r.safeDrop,true,JSON.stringify(r));assert.equal(r.deepDrop,false,JSON.stringify(r));assert.equal(r.walkedDown,true,JSON.stringify(r));
 });
 await t.test('indicator hides in menus/death, can be disabled, and world reset clears recovery',async()=>{
  const r=await page.evaluate(()=>{
   resetCombat();CombatFeedback.recover(.2);CombatFeedback.update(0);const visible=!$('attack-readiness').hidden;
   Game.paused=true;CombatFeedback.update(0);const paused=$('attack-readiness').hidden;Game.paused=false;
   Settings.value.attackIndicator=false;CombatFeedback.update(0);const disabled=$('attack-readiness').hidden;Settings.value.attackIndicator=true;
   player.dead=true;CombatFeedback.update(0);const dead=$('attack-readiness').hidden;player.dead=false;Events.emit('worldReset');CombatFeedback.update(0);
   return {visible,paused,disabled,dead,reset:$('attack-readiness').hidden};
  });for(const [k,v]of Object.entries(r))assert.equal(v,true,k);
 });
 await t.test('shield blocks frontal impacts, wears the actual offhand, and leaves rear/environment damage intact',async()=>{
  const r=await page.evaluate(()=>{
   resetCombat();Input.buttons[2]=true;Player.damage(4,'was slain by a Zombie',[0,3,6],{x:.5,z:-2});const front={health:player.health,dur:player.offhand[0].dur,vy:player.vy};
   player.damageTimer=0;Player.damage(4,'was slain by a Zombie',[0,3,-6],{x:.5,z:3});const rear=player.health;
   player.damageTimer=0;Player.damage(2,'fell from a high place');const fall=player.health;
   player.damageTimer=0;Input.buttons[2]=false;Player.damage(2,'was slain by a Zombie',null,{x:.5,z:-2});
   return {front,rear,fall,released:player.health,dur:player.offhand[0].dur};
  });assert.deepEqual(r,{front:{health:20,dur:4,vy:0},rear:16,fall:14,released:12,dur:4});
 });
 await t.test('guard cone, hand priority, breakage, pause and simultaneous attack are enforced',async()=>{
  const r=await page.evaluate(()=>{
   resetCombat();Input.buttons[2]=true;
   const side=!ShieldGuard.block(2,{x:4,z:.5});player.offhand[0].dur=179;const broke=ShieldGuard.block(2,{x:.5,z:-2})&&player.offhand[0]===null;
   resetCombat();Input.buttons[2]=true;player.inventory[0]={name:'bread',count:1};const food=!ShieldGuard.hand();
   player.inventory[0]={name:'bow',count:1};const bow=!ShieldGuard.hand();Input.keys.KeyV=true;const explicit=ShieldGuard.hand()==='off';
   Game.paused=true;const paused=!ShieldGuard.hand();Game.paused=false;const mob=Mobs.spawnMob('zombie',.5,64,-2);const denied=Interaction.attack(mob)===false;
   Input.reset();player.inventory[0]={name:'shield',count:1};Input.buttons[2]=true;const main=ShieldGuard.hand()==='main';ShieldGuard.block(3,{x:.5,z:-2});
   return {side,broke,food,bow,explicit,paused,denied,main,dur:player.inventory[0].dur};
  });assert.equal(r.dur,3);for(const [k,v]of Object.entries(r))if(k!=='dur')assert.equal(v,true,k);
 });
 await t.test('guard slows real movement and releases immediately on reset or item swap',async()=>{
  const r=await page.evaluate(()=>{
   resetCombat();Input.keys.KeyW=true;for(let i=0;i<30;i++)Player.update(.016);const normal=Math.hypot(player.vx,player.vz);
   resetCombat();Input.keys.KeyW=Input.keys.ControlLeft=true;Input.buttons[2]=true;for(let i=0;i<30;i++)Player.update(.016);const guard=Math.hypot(player.vx,player.vz);
   Input.reset();const release=!ShieldGuard.hand();Input.buttons[2]=true;player.offhand[0]=null;const swap=!ShieldGuard.hand();return {normal,guard,release,swap,sprint:player.sprinting};
  });assert.ok(r.guard<r.normal*.55,JSON.stringify(r));assert.ok(r.release&&r.swap);assert.equal(r.sprint,false);
 });
 await t.test('all new recipes match and food cooking, consumption and crop growth are functional',async()=>{
  const r=await page.evaluate(()=>{
   resetCombat();const stack=name=>name?{name,count:1}:null;
   const shield=Recipes.match(['oak_planks','iron_ingot','birch_planks','spruce_planks','oak_planks','oak_planks',null,'oak_planks',null].map(stack),3,3);
   const blocks=[['packed_earth',['dirt','gravel','gravel','dirt']],['sandstone_bricks',Array(4).fill('sandstone')],['slate_tiles',Array(4).fill('andesite')]].map(([name,grid])=>Recipes.match(grid.map(stack),2,2)?.item===name);
   blocks.push(Recipes.match([null,'oak_planks',null,'oak_planks',null,'oak_planks',null,'oak_planks',null].map(stack),3,3)?.item==='carved_oak_planks');
   const fruit=Recipes.match(['bread','apple',null,null].map(stack),2,2),ration=Recipes.match(['cooked_rabbit','roasted_carrot','bread',null].map(stack),2,2);
   const t=Furnace.create();t.input={name:'rabbit',count:1};t.fuel={name:'coal',count:1};for(let i=0;i<202;i++)Furnace.tick(t);
   player.hunger=10;player.inventory[0]={name:'fried_egg',count:1};Input.buttons[2]=true;for(let i=0;i<17;i++)Interaction.update(.1);const ate=player.hunger===14&&player.inventory[0]===null;
   Input.reset();player.inventory[0]={name:'carrot',count:3};world.setBlock(2,63,2,B.farmland,7);const target={x:2,y:63,z:2,face:FACE_PY};const planted=Items.get('carrot').onUse(target);let tries=0;while(world.getMeta(2,64,2)<7&&tries++<300)Blocks.byName.carrot_crop.onRandomTick(2,64,2,world.getMeta(2,64,2));
   const drops=blockDrops(Blocks.byName.carrot_crop,7,null,new Rand(7));return {shield,blocks,fruit,ration,cooked:t.output?.name,ate,planted,stage:world.getMeta(2,64,2),carrots:player.inventory[0].count,drops};
  });assert.deepEqual(r.shield,{item:'shield',count:1});assert.ok(r.blocks.every(Boolean));assert.equal(r.fruit.item,'fruit_loaf');assert.equal(r.ration.item,'trail_ration');assert.equal(r.cooked,'cooked_rabbit');assert.ok(r.ate&&r.planted);assert.equal(r.stage,7);assert.equal(r.carrots,2);assert.ok(r.drops[0].count>=2);
 });
 await t.test('carrot planting wins over eating on farmland; support loss drops a usable carrot',async()=>{
  const r=await page.evaluate(()=>{
   resetCombat();world.setBlock(2,64,2,AIR);world.setBlock(2,63,2,B.farmland,7);player.inventory[0]={name:'carrot',count:3};player.hunger=10;Input.buttons[2]=true;
   const ray=Interaction.raycast;Interaction.raycast=()=>({x:2,y:63,z:2,face:FACE_PY,dist:2});try{Interaction.update(.1);}finally{Interaction.raycast=ray;}
   const planted=world.getBlock(2,64,2)===B.carrot_crop&&player.hunger===10&&player.inventory[0].count===2;
   world.setBlock(2,63,2,B.dirt,0);Interaction.checkSupport(2,64,2);return {planted,removed:world.getBlock(2,64,2)===AIR,dropped:Entities.list.some(e=>e.stack?.name==='carrot')};
  });assert.deepEqual(r,{planted:true,removed:true,dropped:true});
 });
 await t.test('boars retaliate only after provocation, rabbits flee/follow, spiders attack and chickens lay eggs',async()=>{
  const r=await page.evaluate(()=>{
   resetCombat();const boar=Mobs.spawnMob('boar',.5,64,-1);boar.stateTimer=2;Mobs.tick();const calm=player.health===20;
   boar.hurt(1,'player');Mobs.tick();const angry=boar.state==='chase'&&player.health===16;
   Mobs.clear();player.damageTimer=0;const spider=Mobs.spawnMob('cave_spider',.5,64,-1);Mobs.tick();const spiderHit=player.health===14&&spider.parts.legs.length===8;
   Mobs.clear();const rabbit=Mobs.spawnMob('rabbit',.5,64,-4);player.inventory[0]={name:'carrot',count:1};Mobs.tick();const follow=rabbit.state==='follow';rabbit.hurt(1,'player');Mobs.tick();const flee=rabbit.state==='flee';
   Mobs.clear();const chicken=Mobs.spawnMob('chicken',3,64,3);chicken.age=2399;Mobs.tick();const egg=Entities.list.some(e=>e.stack?.name==='egg');return {calm,angry,spiderHit,follow,flee,egg};
  });for(const [k,v]of Object.entries(r))assert.equal(v,true,k);
 });
 await t.test('new mob deaths produce usable loot and existing save format round-trips their types/blocks/shield',async()=>{
  const r=await page.evaluate(async()=>{
   resetCombat();const rabbit=Mobs.spawnMob('rabbit',3,64,2);rabbit.hurt(10,'player');const loot=Entities.list.some(e=>e.stack?.name==='rabbit');Mobs.clear();
   for(const [i,type]of ['boar','rabbit','cave_spider'].entries())Mobs.spawnMob(type,3+i*2,64,-5);
   player.offhand[0].dur=13;world.setBlock(3,64,3,B.slate_tiles);const save=Save.serialize();Save.validate(save);
   const before=Mobs.snapshot().map(m=>m.type);Mobs.clear();Mobs.restore(save.mobs);const after=Mobs.snapshot().map(m=>m.type);
   const cooked=Recipes.smelting.rabbit==='cooked_rabbit';const ids=Blocks.byName.bed_head.id+1===B.packed_earth&&B.carrot_crop<256;
   return {loot,cooked,ids,before,after,dur:save.player.offhand[0].dur,block:world.getBlock(3,64,3)===B.slate_tiles};
  });assert.ok(r.loot&&r.cooked&&r.ids&&r.block);assert.deepEqual(r.before,r.after);assert.equal(r.dur,13);
 });
 await t.test('real mobile offhand hold/cancel controls the shield and cooldown fits portrait',async()=>{
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>Viewport.w===390);
  await page.evaluate(()=>{resetCombat();$('hud').style.display='';document.body.classList.add('touch','playing');TouchControls.enabled=true;player.inventory[0]={name:'bow',count:1};});
  const button=await page.locator('#touch-actions [data-key="KeyV"]').boundingBox();assert.ok(button);const cdp=await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:button.x+button.width/2,y:button.y+button.height/2}]});
  assert.equal(await page.evaluate(()=>ShieldGuard.hand()),'off');await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await page.waitForFunction(()=>!Input.keys.KeyV);assert.equal(await page.evaluate(()=>ShieldGuard.hand()),null);
  const r=await page.evaluate(()=>{CombatFeedback.recover(.5);CombatFeedback.update(0);const r=$('attack-readiness').getBoundingClientRect();return {x:r.x,right:r.right,screen:innerWidth};});assert.ok(r.x>=0&&r.right<=r.screen);
  await cdp.detach();
 });
 await t.test('native presentation: inspect the raised shield, new fauna and building palette in both orientations',async()=>{
  await page.setViewportSize({width:1100,height:760});await page.waitForFunction(()=>Viewport.w===1100);
  await page.evaluate(()=>{
   resetCombat();Object.assign(player,{x:.5,y:64,z:8,yaw:0,pitch:0});Settings.preset('High');Object.assign(Settings.value,{shadow:0,clouds:false});Settings.apply();HUD.debug=false;HUD.flashTimer=0;$('damage-flash').style.background='transparent';$('msgs').replaceChildren();BuiltinPacks.selectShader('default');document.body.classList.remove('touch');
   ChunkManager.pcx=ChunkManager.pcz=0;Game.ready=Game.running=true;Game.paused=false;
   for(const [i,name]of ['packed_earth','sandstone_bricks','slate_tiles','carved_oak_planks'].entries())for(let x=0;x<2;x++)for(let y=0;y<3;y++)world.setBlock(-4+i*2+x,64+y,-6,B[name],0,SET_NO_NOTIFY);
   for(const c of world.chunks.values())Mesher.buildChunk(c);
   Mobs.spawnMob('boar',-2,64,0);Mobs.spawnMob('rabbit',.5,64,1);Mobs.spawnMob('cave_spider',3,64,-1);
   Sky.time=6000;Sky.update(0,Game.camera,Game.scene);Mobs.update(.016);Input.buttons[2]=true;Avatar.update(.016);Game.camera.position.set(.5,65.62,8);Game.camera.lookAt(.5,65,-4);
   $('hud').style.display='';CombatFeedback.recover(.5);Interaction.attackCooldown=.22;HUD.refreshHotbar();HUD.update(.1);Graphics.render(.016);
  });
  fs.mkdirSync(path.join(__dirname,'../.cache'),{recursive:true});await page.waitForTimeout(200);await page.screenshot({path:path.join(__dirname,'../.cache/survival-desktop.png')});
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>Viewport.w===390);
  await page.evaluate(()=>{document.body.classList.add('touch','playing');TouchControls.enabled=true;Avatar.update(.016);Game.camera.position.set(.5,65.62,8);Game.camera.lookAt(.5,65,-4);HUD.update(.1);Graphics.render(.016);});
  await page.screenshot({path:path.join(__dirname,'../.cache/survival-portrait.png')});
 });
 await t.test('settings persist a pending backend without live renderer replacement or unsafe world reload',async()=>{
  await page.evaluate(()=>{Input.reset();Settings.open();});await page.locator('#rendering-engine').selectOption('webgl1');
  const r=await page.evaluate(()=>({pending:RendererChoice.pending,saved:localStorage.getItem(RendererChoice.key),actual:Game.renderer.capabilities.isWebGL2,disabled:$('renderer-restart').disabled,text:$('renderer-status').textContent}));assert.equal(r.pending,'webgl1');assert.equal(r.saved,'webgl1');assert.ok(r.actual&&r.disabled&&r.text.includes('Save & quit'));
  await page.evaluate(()=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('blocked');};try{$('rendering-engine').value='webgl2';$('rendering-engine').dispatchEvent(new Event('change'));}finally{Storage.prototype.setItem=set;}});
  assert.ok(await page.evaluate(()=>$('renderer-status').textContent.includes('not saved')&&$('renderer-restart').disabled&&RendererChoice.pending==='webgl1'));
 });
 await t.test('selected WebGL1 survives reload and renders real terrain/new models; WebGL2 selects a different context',async()=>{
  await page.evaluate(()=>{Game.running=false;localStorage.setItem(RendererChoice.key,'webgl1');});await page.reload();await page.waitForFunction(()=>Avatar.root&&ModPackages.ready);
  assert.equal(await page.evaluate(()=>Game.renderer.capabilities.isWebGL2),false);
  await page.evaluate(()=>{Game.loop=()=>{};Settings.preset('Low');world.reset('webgl1-survival');Mobs.clear();const c=new Chunk(0,0);c.state=CH_LIT;c.sky.fill(15);for(let x=0;x<16;x++)for(let z=0;z<16;z++)c.blocks[bidx(x,63,z)]=B.packed_earth;c.blocks[bidx(7,64,7)]=B.carrot_crop;c.meta[bidx(7,64,7)]=7;c.recomputeHeights();world.chunks.set(c.key,c);Mesher.buildChunk(c);Object.assign(player,{x:8,y:64,z:12});Mobs.spawnMob('cave_spider',8,64,5);Mobs.update(.016);Game.camera.position.set(8,66,12);Game.camera.lookAt(8,64,0);Graphics.render(.016);});assert.equal(await page.evaluate(()=>Game.renderer.getContext().getError()),0);
  await page.evaluate(()=>{Game.running=false;localStorage.setItem(RendererChoice.key,'webgl2');});await page.reload();await page.waitForFunction(()=>Avatar.root&&ModPackages.ready);
  assert.equal(await page.evaluate(()=>Game.renderer.capabilities.isWebGL2),true);
 });
 await t.test('unavailable WebGL2 safely falls back and invalid stored choices use Auto',async()=>{
  const p=await browser.newPage();await setup(p);try{
   await p.addInitScript(()=>{localStorage.setItem('voxelcraft_renderer_v1','webgl2');const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args);};});
   await p.goto(url);await p.waitForFunction(()=>Avatar.root);assert.equal(await p.evaluate(()=>Game.renderer.capabilities.isWebGL2),false);assert.ok(await p.evaluate(()=>$('renderer-status').textContent.includes('fallback')));
  }finally{await p.close();}
  const invalid=await browser.newPage();await setup(invalid);try{await invalid.addInitScript(()=>localStorage.setItem('voxelcraft_renderer_v1','invented-engine'));await invalid.goto(url);await invalid.waitForFunction(()=>Avatar.root);assert.equal(await invalid.evaluate(()=>RendererChoice.requested),'auto');}finally{await invalid.close();}
 });
 await t.test('no browser/shader errors',()=>assert.deepEqual(errors,[]));
});
