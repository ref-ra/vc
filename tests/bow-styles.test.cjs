const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createServer}=require('node:http');
const {chromium}=require('playwright-core'),mod=require('@sparticuz/chromium'),binary=mod.default||mod;
test('draw-release bow and reference-inspired visual styles',{timeout:180000},async t=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'));
 const server=createServer((q,r)=>{if(q.url!=='/'){r.writeHead(404);r.end();return;}r.end(html);});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args,headless:true});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1000,height:740},hasTouch:true}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(/Shader Error|VALIDATE_STATUS/.test(e.text()))errors.push(e.text());});
 await page.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>ModPackages.ready&&Avatar.root);
 await page.evaluate(()=>{
  Game.loop=()=>{};Settings.setDistance(2);Game.start('bow-and-style',null,{type:'flat',rules:{structures:false,hostiles:false}});Game.ready=Game.running=true;Game.paused=false;TouchControls.enabled=true;
  for(const id of ['start','loading','pause'])$(id).classList.add('hidden');
  for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){const c=new Chunk(x,z);c.state=CH_LIT;c.sky.fill(15);for(let a=0;a<16;a++)for(let b=0;b<16;b++)c.blocks[bidx(a,63,b)]=B.grass_block;c.recomputeHeights();world.chunks.set(c.key,c);}world.lastChunk=null;
  window.resetBow=()=>{if(Screens.isOpen())Screens.close();Input.reset();Game.mode='survival';Game.paused=false;player.dead=false;Player.reset([.5,64,.5]);player.onGround=true;player.inventory.fill(null);player.inventory[0]={name:'bow',count:1};player.inventory[9]={name:'arrow',count:8};Interaction.target=Interaction.targetMob=Interaction.targetRuntime=null;Interaction.useCooldown=Interaction.attackCooldown=0;Entities.clear();BowDraw.update(0);};resetBow();
  window.holdBow=(seconds,dt=1/60)=>{Input.buttons[2]=true;Interaction.use();for(let n=0;n<Math.round(seconds/dt);n++)BowDraw.update(dt);};
 });
 await t.test('holding never autofires; full release fires once, consumes one arrow and wears the actual bow',async()=>{
  const r=await page.evaluate(()=>{resetBow();holdBow(3);const before={count:Entities.list.length,ammo:player.inventory[9].count,charge:BowDraw.charge};Input.buttons[2]=false;BowDraw.update(.016);for(let n=0;n<100;n++)BowDraw.update(.016);const a=Entities.list[0];return {before,count:Entities.list.length,ammo:player.inventory[9].count,dur:player.inventory[0].dur,speed:Math.hypot(a.vx,a.vy,a.vz),damage:a.damage,draw:!!BowDraw.stack};});
  assert.deepEqual(r,{before:{count:0,ammo:8,charge:1},count:1,ammo:7,dur:1,speed:30,damage:5,draw:false});
 });
 await t.test('draw power is bounded and frame-rate independent; taps cost nothing and weaker shots travel slower',async()=>{
  const rows=await page.evaluate(()=>[30,60,120].map(fps=>{resetBow();holdBow(.5,1/fps);const charge=BowDraw.charge;Input.buttons[2]=false;BowDraw.update(1/fps);return {charge,speed:Math.abs(Entities.list[0].vz),damage:Entities.list[0].damage};}));for(const row of rows){assert.ok(row.speed>15&&row.speed<24);assert.ok(row.damage<5);assert.ok(Math.abs(row.charge-rows[0].charge)<.00001);}
  const tap=await page.evaluate(()=>{resetBow();holdBow(.05);Input.buttons[2]=false;BowDraw.update(.016);return {arrows:Entities.list.length,ammo:player.inventory[9].count,dur:player.inventory[0].dur||0};});assert.deepEqual(tap,{arrows:0,ammo:8,dur:0});
 });
 await t.test('draw slows real movement, suppresses sprint and targets gradual relative zoom; release restores movement and FOV',async()=>{
  const r=await page.evaluate(()=>{
   resetBow();Input.keys.KeyW=true;for(let n=0;n<40;n++)Player.update(.016);const normal=Math.hypot(player.vx,player.vz);
   resetBow();Input.keys.KeyW=Input.keys.ControlLeft=true;Input.buttons[2]=true;Interaction.use();const fov=[];
   for(let n=0;n<80;n++){Player.update(.016);if(n%20===0)fov.push(Player.fovTarget);}
   const aimed={speed:Math.hypot(player.vx,player.vz),fov:Player.fovTarget,sprint:player.sprinting};
   Input.buttons[2]=false;Input.keys.ControlLeft=false;for(let n=0;n<50;n++)Player.update(.016);
   return {normal,aimed,fov,released:Player.fovTarget,speed:Math.hypot(player.vx,player.vz),base:Settings.value.fov};
  });assert.ok(r.aimed.speed<r.normal*.4,JSON.stringify(r));assert.equal(r.aimed.sprint,false);assert.equal(r.aimed.fov,r.base-12);assert.ok(r.fov[0]>r.fov[1]&&r.fov[1]>r.fov[2]);assert.equal(r.released,r.base);assert.ok(r.speed>r.aimed.speed*2);
 });
 await t.test('reset, inventory, hand swap, dead/inactive input and world reset cancel without spending ammo',async()=>{
  const rows=await page.evaluate(()=>{
   const cases=[()=>Input.reset(),()=>Screens.open('inventory'),()=>{Player.swapHands();},()=>{player.dead=true;},()=>Events.emit('worldReset')];
   return cases.map(fn=>{resetBow();holdBow(.7);fn();BowDraw.update(.016);Input.buttons[2]=false;BowDraw.update(.016);return {arrows:Entities.list.length,ammo:player.inventory[9].count,draw:!!BowDraw.stack};});
  });for(const row of rows)assert.deepEqual(row,{arrows:0,ammo:8,draw:false});
 });
 await t.test('missing ammo does not begin or spam; ammo removed while drawing cannot produce a free arrow; creative can shoot',async()=>{
  const r=await page.evaluate(()=>{
   resetBow();player.inventory[9]=null;holdBow(1);const empty=!BowDraw.stack&&!Entities.list.length;
   resetBow();holdBow(.8);player.inventory[9]=null;Input.buttons[2]=false;BowDraw.update(.016);const lost=!Entities.list.length&&!player.inventory[0].dur;
   resetBow();Game.mode='creative';player.inventory[9]=null;holdBow(1.2);Input.buttons[2]=false;BowDraw.update(.016);return {empty,lost,creative:Entities.list.length===1&&!player.inventory[0].dur};
  });assert.deepEqual(r,{empty:true,lost:true,creative:true});
 });
 await t.test('offhand draw uses KeyV and wears the offhand bow, not the main-hand tool',async()=>{
  const r=await page.evaluate(()=>{resetBow();player.inventory[0]={name:'iron_pickaxe',count:1};player.offhand[0]={name:'bow',count:1};Input.keys.KeyV=true;Player.withHand('off',()=>Interaction.use());for(let n=0;n<80;n++)BowDraw.update(.016);const hand=BowDraw.hand;Input.keys.KeyV=false;BowDraw.update(.016);return {hand,arrows:Entities.list.length,ammo:player.inventory[9].count,off:player.offhand[0].dur,main:player.inventory[0].dur||0};});assert.deepEqual(r,{hand:'off',arrows:1,ammo:7,off:1,main:0});
 });
 await t.test('real touch Use release fires; pointer cancellation never fires',async()=>{
  await page.evaluate(()=>{resetBow();TouchControls.sync();});const use=page.locator('#touch-actions [data-mouse="2"]');
  const client=await page.context().newCDPSession(page),box=await use.boundingBox();
  const down=()=>client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2,id:7}]});
  await down();await page.evaluate(()=>{Interaction.use();for(let n=0;n<80;n++)BowDraw.update(.016);});
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await page.evaluate(()=>{BowDraw.update(.016);return Entities.list.length;}),1);
  await page.evaluate(()=>resetBow());await down();await page.evaluate(()=>{Interaction.use();for(let n=0;n<80;n++)BowDraw.update(.016);});
  await client.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  assert.equal(await page.evaluate(()=>{BowDraw.update(.016);return Entities.list.length;}),0);
  await client.detach();
 });
 await t.test('desktop right-button hold and release outside the canvas fires only on release',async()=>{
  await page.evaluate(()=>{resetBow();TouchControls.enabled=false;Input.locked=true;});
  await page.mouse.move(500,300);await page.mouse.down({button:'right'});
  const during=await page.evaluate(()=>{Interaction.use();for(let n=0;n<80;n++)BowDraw.update(.016);return Entities.list.length;});assert.equal(during,0);
  await page.mouse.move(1,1);await page.mouse.up({button:'right'});
  assert.equal(await page.evaluate(()=>{BowDraw.update(.016);TouchControls.enabled=true;Input.locked=false;return Entities.list.length;}),1);
 });
 await t.test('procedural bow visibly bends and nocks, repeated item switches dispose rig resources',async()=>{
  const r=await page.evaluate(()=>{
   resetBow();Avatar.update(.016);const mesh=Avatar.firstItem,rig=mesh.userData.bowRig;BowDraw.pose(mesh,0);const idle=rig.strings[0].scale.y;BowDraw.pose(mesh,1);const drawn=rig.strings[0].scale.y,nocked=rig.arrow.visible;BowDraw.pose(mesh,0);const unnocked=!rig.arrow.visible;
   let disposed=0;rig.limbs[0].geometry.addEventListener('dispose',()=>disposed++);player.inventory[0]={name:'stick',count:1};Avatar.update(.016);
   return {idle,drawn,nocked,unnocked,disposed,removed:!mesh.userData.bowRig,children:mesh.children.length};
  });assert.ok(r.drawn>r.idle+.1,JSON.stringify(r));assert.ok(r.nocked&&r.unnocked&&r.removed);assert.equal(r.disposed,1);assert.equal(r.children,0);
 });
 await t.test('reference styles improve outdoor moonlight without fullbright caves, daylight changes or custom-dimension overrides',async()=>{
  const r=await page.evaluate(()=>{
   const out=[];Sky.time=18000;Weather.coverage=Weather.amount=0;
   for(const id of ['default','retro','nostalgic','graphite']){BuiltinPacks.selectShader(id);Sky.update(0,Game.camera,Game.scene);const night=Sky.skyBright;Sky.time=6000;Sky.update(0,Game.camera,Game.scene);const day=Sky.skyBright;Sky.time=18000;out.push({id,night,day});}
   BuiltinPacks.selectShader('retro');const old=VoxelRuntime.dimensions.active;VoxelRuntime.dimensions.active='test:unknown';const custom=BuiltinPacks.nightLight();VoxelRuntime.dimensions.active=old;
   // Actual actor irradiance receives no unoccluded global moonlight.
   const getSky=world.getSky,getBlock=world.getBlockLight;world.getSky=world.getBlockLight=()=>0;Sky.update(0,Game.camera,Game.scene);const cave=ActorLighting.sample(Avatar.root,player.x,player.y+1,player.z).toArray();world.getSky=getSky;world.getBlockLight=getBlock;
   BuiltinPacks.selectShader('default');Sky.update(0,Game.camera,Game.scene);return {out,custom,cave,restored:Sky.skyBright};
  });assert.equal(r.out[0].night,.025);assert.equal(r.out[1].night,.19);assert.equal(r.out[2].night,.14);assert.equal(r.out[3].night,.025);for(const x of r.out)assert.equal(x.day,1);assert.equal(r.custom,.025);assert.deepEqual(r.cave,[.002,0,0]);assert.equal(r.restored,.025);
 });
 await t.test('styles produce materially different real pixels, compile in WebGL1, preserve settings, aliases migrate',async()=>{
  const r=await page.evaluate(()=>{
   resetBow();const renderer=Game.renderer,size=64,data=new Uint8Array(size*size*4);
   for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4;data[i]=x*4;data[i+1]=y*4;data[i+2]=(x+y)%2?40:190;data[i+3]=255;}
   const tex=new THREE.DataTexture(data,size,size);tex.needsUpdate=true;const target=new THREE.WebGLRenderTarget(size,size),result={},settings=JSON.stringify(Settings.value);
   try{for(const id of Object.keys(BuiltinPacks.shaders)){BuiltinPacks.selectShader(id);const u=Graphics.quad.material.uniforms;u.uScene.value=tex;u.uResolution.value.set(size,size);u.uGrade.value=id==='default'?0:1;u.uBloomStrength.value=0;u.uUnderwater.value=0;renderer.setRenderTarget(target);renderer.render(Graphics.postScene,Graphics.postCamera);const bytes=new Uint8Array(size*size*4);renderer.readRenderTargetPixels(target,0,0,size,size,bytes);result[id]=Array.from(bytes);}}
   finally{renderer.setRenderTarget(null);target.dispose();tex.dispose();}
   const differences={};for(const a of Object.keys(result))for(const b of Object.keys(result))if(a<b){let sum=0;for(let i=0;i<result[a].length;i++)if(i%4!==3)sum+=Math.abs(result[a][i]-result[b][i]);differences[a+'/'+b]=sum/(size*size*3);}
   BuiltinPacks.selectShader('amber');const alias=BuiltinPacks.style;BuiltinPacks.selectShader('default');return {differences,alias,settings:settings===JSON.stringify(Settings.value),cards:document.querySelectorAll('[data-builtin-shader]').length};
  });for(const [pair,diff]of Object.entries(r.differences))assert.ok(diff>8,pair+': '+diff);assert.equal(r.alias,'nostalgic');assert.ok(r.settings);assert.equal(r.cards,4);t.diagnostic(JSON.stringify(r.differences));
  // Use the existing real WebGL1 fallback renderer, not just GLSL string checks.
  const fallback=await browser.newPage();await fallback.addInitScript(()=>{const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:orig.call(this,type,...args);};});
  await fallback.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));fallback.on('pageerror',e=>errors.push(e.message));fallback.on('console',e=>{if(/Shader Error|VALIDATE_STATUS/.test(e.text()))errors.push(e.text());});await fallback.goto('http://127.0.0.1:'+server.address().port);await fallback.waitForFunction(()=>BuiltinPacks.initialized);await fallback.evaluate(()=>{Game.loop=()=>{};for(const id of Object.keys(BuiltinPacks.shaders)){BuiltinPacks.selectShader(id);Graphics.render(.016);}EngineWorkers.shutdown();});await fallback.close();
 });
 assert.deepEqual(errors,[]);await page.evaluate(()=>{Game.stop();EngineWorkers.shutdown();});
});
