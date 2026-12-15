const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFileSync,readdirSync,mkdirSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright-core');
const mod=require('@sparticuz/chromium'),binary=mod.default||mod;
const timeline=require('../examples/odyssey-mod/lib/timeline');

test('Odyssey deterministic cinematic timeline and acceleration',()=>{
  assert.equal(timeline.countdown,10);assert.equal(timeline.duration,130);
  for(const t of [0,3,10,13.99,14,30,38,50,80,110,200,NaN]){
    const s=timeline.sample(t);assert.ok(s.position.every(Number.isFinite));assert.ok(s.density>=0&&s.density<=1);assert.ok(s.cloud>=0&&s.cloud<=1);assert.ok(s.progress>=0&&s.progress<=1);
  }
  assert.ok(timeline.sample(12).position[1]-timeline.sample(11).position[1]>timeline.sample(2).position[1]-timeline.sample(1).position[1]);
  assert.equal(timeline.sample(14).cloud,1);assert.equal(timeline.sample(0).space,false);assert.equal(timeline.sample(14).space,true);assert.equal(timeline.sample(38).stage,2);assert.equal(timeline.sample(38).phase,'STAGE SEPARATION');assert.equal(timeline.sample(50).density,0);assert.equal(timeline.sample(50).stars,1);assert.equal(timeline.sample(110).arrived,false);
  assert.deepEqual(timeline.sample(110).position,[86,160,-824]);assert.equal(timeline.sample(130).arrived,true);assert.equal(timeline.sample(130).landingHeight,0);assert.equal(timeline.sample(130).speed,0);assert.equal(timeline.sample(-100).t,0);assert.equal(timeline.sample(Infinity).t,0);
});

test('Odyssey ZIP: rocket boarding, cinematic flight, safe world state and complete cleanup',{timeout:240000},async t=>{
  const html=readFileSync(join(__dirname,'../index.html'),'utf8');
  const server=createServer((req,res)=>{if(req.url==='/resourcepack.zip'){res.writeHead(404);res.end();return;}res.setHeader('Content-Type','text/html');res.end(html);});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||await binary.executablePath(),args:binary.args.filter(a=>a!=='--disable-web-security'),headless:true});t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:1000,height:760},hasTouch:true,acceptDownloads:true});
  await context.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
  const page=await context.newPage(),errors=[],shaderErrors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/Shader Error|VALIDATE_STATUS|VALIDATE.*false/.test(m.text()))shaderErrors.push(m.text());});
  await page.goto(`http://127.0.0.1:${server.address().port}`);await page.waitForFunction(()=>window.VoxelRuntime&&ModPackages.ready&&Avatar.root);
  t.after(async()=>{if(!page.isClosed())await page.evaluate(()=>{AudioSystem.ctx?.suspend();EngineWorkers.shutdown();}).catch(()=>{});});
  await t.test('separate downloadable package, inert instructions, source parity and trust review',async()=>{
    function collect(dir,prefix=''){return Object.fromEntries(readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?Object.entries(collect(join(dir,e.name),prefix+e.name+'/')):[[prefix+e.name,readFileSync(join(dir,e.name),'utf8')]]));}
    const actual=await page.evaluate(()=>ModOdyssey.files);for(const [name,value]of Object.entries(collect(join(__dirname,'../examples/odyssey-mod'))))assert.equal(actual[name],value,name);
    await page.evaluate(()=>ModUI.open('runtime'));const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#mods-odyssey').click()]);assert.equal(download.suggestedFilename(),'voxelcraft-odyssey-1.0.0.zip');
    await page.locator('#mods-file').setInputFiles(await download.path());await page.waitForFunction(()=>!ModUI.busy);assert.equal(await page.evaluate(()=>VoxelRuntime.mods.records.has('odyssey')),false);
    const card=page.locator('[data-mod-id="odyssey"]');await card.getByRole('button',{name:'Read guide',exact:true}).click();await page.waitForFunction(()=>!ModUI.busy);assert.match(await page.locator('#mods-help-body').innerText(),/playable Moon/);assert.equal(await page.evaluate(()=>VoxelRuntime.mods.records.has('odyssey')),false);
    await page.locator('#mods-help-close').click();await card.getByRole('button',{name:'Review & enable'}).click();await page.waitForFunction(()=>!ModUI.busy);await page.locator('#mods-confirm-trust').check();await page.locator('#mods-approve').click();await page.waitForFunction(()=>!ModUI.busy);assert.equal(await page.evaluate(()=>VoxelRuntime.mods.records.get('odyssey')?.status),'active');await page.locator('#mods-close').click();
  });
  await t.test('safe spawn/proximity/boarding, real rocket, no terrain edits and preserved player',async()=>{
    const r=await page.evaluate(()=>{
      window.mission=VoxelRuntime.systems['odyssey:mission'];window.nativeGraphics=Graphics.render;Settings.value.distance=2;Game.start('odyssey-test');Game.running=false;Game.paused=true;
      for(let cx=-2;cx<=2;cx++)for(let cz=-2;cz<=2;cz++){const c=new Chunk(cx,cz);c.state=CH_LIT;c.modified=true;c.height.fill(70);for(let x=0;x<16;x++)for(let z=0;z<16;z++)c.blocks[bidx(x,69,z)]=B.stone;world.chunks.set(c.key,c);}world.lastChunk=null;
      Object.assign(player,{x:.5,y:70,z:.5,yaw:0,pitch:0,vx:0,vy:0,vz:0});player.inventory[0]={name:'diamond',count:3};Game.running=true;Game.ready=true;Game.paused=false;document.getElementById('loading').classList.add('hidden');
      const revisions=[...world.chunks.values()].map(c=>c.revision).join(),spawn=mission.spawn(),ship=[...VoxelRuntime.objects.records.values()].find(e=>e.type.id==='odyssey:Rocket').instance;
      player.x=ship.x+20;const tooFar=!mission.board();player.x=ship.x;player.z=ship.z+3;window.beforeFlight=JSON.stringify({x:player.x,y:player.y,z:player.z,health:player.health,hunger:player.hunger,inventory:player.inventory,mode:Game.mode});
      const board=mission.board(),hidden=document.getElementById('hud').style.visibility==='hidden',touchHidden=document.getElementById('touch-controls').style.visibility==='hidden';Game.paused=true;
      return {spawn,tooFar,board,hidden,touchHidden,model:ship.mesh.parent===Game.scene,changed:revisions!==[...world.chunks.values()].map(c=>c.revision).join(),visuals:!!mission.visuals,state:mission.state.mode};
    });assert.deepEqual(r,{spawn:true,tooFar:true,board:true,hidden:true,touchHidden:true,model:true,changed:false,visuals:true,state:'boarded'});
  });
  await t.test('countdown, accelerating departure, survival freeze, sound/pause and safe save contract',async()=>{
    const r=await page.evaluate(()=>{
      Game.paused=false;AudioSystem.unlock();const launched=mission.launch();for(let i=0;i<9;i++)mission.advance(1);const count=mission.state.countdown,stillWaiting=mission.state.mode==='countdown';
      Game.pause();mission.advance(1);const pause=mission.state.countdown===count;Game.resume();mission.advance(1);const ignition=mission.state.mode==='flight';for(let i=0;i<16;i++)mission.advance(1);
      const altitude=mission.timeline.sample(mission.state.time).space;
      const tick=Scheduler.tick,originalPos=player.x;Input.keys.KeyW=true;Player.update(.05);Player.damage(8,'test');Game.tick();Interaction.update(.016);Screens.open('inventory');
      const frozen=Scheduler.tick===tick&&player.x===originalPos&&!Screens.isOpen();
      const unchanged=beforeFlight===JSON.stringify({x:player.x,y:player.y,z:player.z,health:player.health,hunger:player.hunger,inventory:player.inventory,mode:Game.mode});
      const save=Save.serialize();Save.validate(save);const savedPose=save.player.x===player.x&&save.player.y===70;
      const savedRocket=save.runtime.objects.find(e=>e.classId==='odyssey:Rocket');const noFlightData=!JSON.stringify(save.runtime).includes('countdown');
      Game.paused=true;Graphics.render(.016);const pauseTime=mission.state.time;Graphics.render(.016);const stableTime=mission.state.time===pauseTime;return {launched,count,stillWaiting,pause,ignition,altitude,frozen,unchanged,savedPose,noFlightData,rocketSaved:!!savedRocket,stableTime};
    });assert.equal(r.count,1);for(const [k,v]of Object.entries(r))if(k!=='count')assert.equal(v,true,k+': '+JSON.stringify(r));
  });
  await t.test('real GPU world launch, Earth atmosphere/day-night/clouds, Moon and camera frames',async()=>{
    const r=await page.evaluate(()=>{
      const v=mission.visuals,renderer=Game.renderer,target=new THREE.WebGLRenderTarget(320,200),old=new THREE.WebGLRenderTarget(16,16);renderer.setRenderTarget(old);renderer.setViewport(2,3,10,11);renderer.setScissor(1,2,8,9);renderer.setScissorTest(true);renderer.autoClear=false;
      const images=[];
      for(const [time,view]of [[3,'director'],[14,'director'],[35,'director'],[67,'earth'],[103,'director'],[103,'cockpit'],[124,'director'],[130,'cockpit']]){
        v.render(renderer,time,view,mission.rocket,true,true,mission.rocket,target);const pixels=new Uint8Array(320*200*4);renderer.readRenderTargetPixels(target,0,0,320,200,pixels);let lit=0,blue=0,gray=0,hash=0;for(let i=0;i<pixels.length;i+=4){if(pixels[i]+pixels[i+1]+pixels[i+2]>50)lit++;if(pixels[i+2]>pixels[i]*1.3&&pixels[i+2]>30)blue++;if(Math.abs(pixels[i]-pixels[i+2])<30&&pixels[i]>50)gray++;hash=(hash+pixels[i]*3+pixels[i+1]*7+pixels[i+2]*13)>>>0;}images.push({time,view,lit,blue,gray,hash});
      }
      const restored=renderer.getRenderTarget()===old&&renderer.getViewport(new THREE.Vector4()).equals(new THREE.Vector4(2,3,10,11))&&renderer.getScissorTest()&&!renderer.autoClear&&!v.worldGroup.visible;
      const original=renderer.render;let failed=false;renderer.render=()=>{throw Error('GPU test');};try{v.render(renderer,35,'director',mission.rocket,true,true,mission.rocket,target);}catch(e){failed=true;}finally{renderer.render=original;}
      const faultRestored=renderer.getRenderTarget()===old&&mission.rocket.mesh.visible&&!v.worldGroup.visible;
      renderer.setRenderTarget(null);renderer.setViewport(0,0,renderer.domElement.width/renderer.getPixelRatio(),renderer.domElement.height/renderer.getPixelRatio());renderer.setScissorTest(false);renderer.autoClear=true;target.dispose();old.dispose();
      mission.state.time=35;mission.state.mode='flight';Graphics.render(.016);
      return {images,restored,failed,faultRestored,earth:v.planets.surface.isMesh,clouds:v.planets.cloudSphere.isMesh,atmosphere:v.planets.atmosphere.isMesh,moon:v.planets.moon.material.bumpMap.isTexture,stars:v.planets.stars.geometry.attributes.position.count,stage:v.ship.booster.visible};
    });assert.equal(r.restored,true);assert.equal(r.failed,true);assert.equal(r.faultRestored,true);for(const k of ['earth','clouds','atmosphere','moon'])assert.equal(r[k],true);assert.equal(r.stars,2400);assert.ok(r.images[2].blue>1000,JSON.stringify(r.images));assert.ok(r.images[4].gray>1000,JSON.stringify(r.images));assert.equal(new Set(r.images.map(i=>i.hash)).size,8,JSON.stringify(r.images));assert.ok(r.images.every(i=>i.lit>1000),JSON.stringify(r.images));
    mkdirSync(join(__dirname,'../.cache'),{recursive:true});await page.screenshot({path:join(__dirname,'../.cache/odyssey-earth.png')});
    await page.evaluate(()=>{mission.state.time=103;Graphics.render(.016);});await page.screenshot({path:join(__dirname,'../.cache/odyssey-moon.png')});await page.evaluate(()=>{mission.state.time=103;mission.state.view='cockpit';Graphics.render(.016);});await page.screenshot({path:join(__dirname,'../.cache/odyssey-clear-window.png')});await page.evaluate(()=>{mission.state.time=124;mission.state.view='director';Graphics.render(.016);});await page.screenshot({path:join(__dirname,'../.cache/odyssey-touchdown.png')});assert.deepEqual(shaderErrors,[]);
  });
  await t.test('touchdown, keyboard/touch return and mobile layouts without losing player state',async()=>{
    const r=await page.evaluate(()=>{
      Game.paused=false;mission.state.time=129;mission.advance(1);const arrived=mission.state.mode==='landed';const replay=!mission.launch();mission.end();Game.paused=true;
      return {arrived,replay,ui:document.getElementById('hud').style.visibility==='',touch:document.getElementById('touch-controls').style.visibility==='',audioStopped:!mission.audio.live,unchanged:beforeFlight===JSON.stringify({x:player.x,y:player.y,z:player.z,health:player.health,hunger:player.hunger,inventory:player.inventory,mode:Game.mode})};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k);
    await page.setViewportSize({width:390,height:844});await page.evaluate(()=>{Game.paused=false;Graphics.render(.016);});
    const host=page.locator('[data-runtime-owner="odyssey"]');await host.locator('button[data-action="board"]').click();assert.equal(await page.evaluate(()=>mission.state.active),true);await page.keyboard.press('c');assert.equal(await page.evaluate(()=>mission.state.view),'cockpit');await host.locator('button[data-action="launch"]').click();assert.equal(await page.evaluate(()=>mission.state.mode),'countdown');
    const fits=async()=>page.evaluate(()=>{const panel=document.querySelector('[data-runtime-owner="odyssey"]').shadowRoot;return [...panel.querySelectorAll('button')].filter(e=>!e.hidden).every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&r.height>=35;});});assert.equal(await fits(),true);
    await page.setViewportSize({width:844,height:390});assert.equal(await fits(),true);await host.locator('button[data-action="return"]').click();assert.equal(await page.evaluate(()=>mission.state.active),false);
    await page.keyboard.press('k');assert.equal(await page.evaluate(()=>mission.state.active),true);await page.keyboard.press('o');assert.equal(await page.evaluate(()=>mission.state.active),false);await page.evaluate(()=>Game.paused=true);
  });
  await t.test('glazed cockpit shows outside, drag look and pre-ignition shake respect calm and pause',async()=>{
    const r=await page.evaluate(()=>{
      Game.paused=false;mission.board();const v=mission.visuals,a=mission.rocket;
      v.frame(0,'cockpit',a,false,false,{countdown:1});const shaken=v.camera.position.clone();v.frame(0,'cockpit',a,false,true,{countdown:1});const quiet=v.camera.position.clone();
      const shake=shaken.distanceTo(quiet)>.001;v.frame(0,'cockpit',a,false,true,{countdown:1});const stable=quiet.distanceTo(v.camera.position)<.00001;
      v.frame(0,'cockpit',a,false,true,{lookYaw:.4});const turned=v.camera.quaternion.clone();v.frame(0,'cockpit',a,false,true);const look=turned.angleTo(v.camera.quaternion)>.3;
      return {shake,stable,look,glass:v.glass.material.transparent&&!v.glass.material.depthWrite,outside:!v.groundShip.root.visible};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k);
    await page.evaluate(()=>{mission.state.view='cockpit';Graphics.render(.016);});
    await page.mouse.move(500,250);await page.mouse.down();await page.mouse.move(580,275);await page.mouse.up();assert.ok(await page.evaluate(()=>Math.abs(mission.state.lookYaw)>.1));
    await page.evaluate(()=>{mission.end();Game.paused=true;});
  });
  await t.test('actual Moon landing, worker terrain, EVA gravity, samples, save/load and Earth return',async()=>{
    const transferred=await page.evaluate(async()=>{
      Game.paused=false;mission.board();mission.state.mode='flight';mission.state.time=129;mission.advance(1);const touchdown=mission.state.mode==='landed';
      const ok=await mission.disembark();return {touchdown,ok,dimension:VoxelRuntime.dimensions.active};
    });assert.deepEqual(transferred,{touchdown:true,ok:true,dimension:'odyssey:moon'});
    await page.waitForFunction(()=>Game.ready,null,{timeout:90000});
    const surface=await page.evaluate(()=>{
      Game.paused=true;const height=world.getHeight(0,0),ground=world.getDef(0,69,0).name,air=world.getBlock(0,70,0)===0;
      const objects=[...VoxelRuntime.objects.records.values()],lander=objects.some(e=>e.type.id==='odyssey:Lander'),samples=objects.filter(e=>e.type.id==='odyssey:Sample');
      let protectedUnload=false;try{VoxelRuntime.mods.preflightUnload('odyssey',{});}catch(e){protectedUnload=/active mod dimension/.test(e.message);}
      const sample=samples[0].instance;sample.interact({action:'use'});sample.interact({action:'use'});const collected=mission.moon.samples===1&&sample.taken;
      const g=Physics.GRAVITY,j=Physics.JUMP_VEL;player.onGround=false;player.vy=0;player.y=74;player.fallStart=74;Player.update(.05);const low=player.vy<0&&player.vy>-.4,restored=Physics.GRAVITY===g&&Physics.JUMP_VEL===j;
      const health=player.health;Player.damage(4,'fell from a high place');const boots=player.health===health;
      player.x=.5;player.z=5.5;player.y=70;player.vy=0;player.fallStart=70;world.setBlock(3,70,3,B.gold_block);window.lunarSave=Save.serialize();Save.validate(lunarSave);
      Graphics.render(.016);return {height,ground,air,lander,solid:Physics.intersects({x:.5,y:70,z:.5,w:.3,h:1.8}),samples:samples.length,collected,low,restored,boots,protectedUnload,active:mission.moon.active,frozen:mission.state.active};
    });assert.equal(surface.height,70);assert.equal(surface.ground,'andesite');assert.equal(surface.samples,4);for(const k of ['air','lander','solid','collected','low','restored','boots','protectedUnload','active'])assert.equal(surface[k],true,k+': '+JSON.stringify(surface));assert.equal(surface.frozen,false);
    await page.setViewportSize({width:1000,height:760});await page.evaluate(()=>{Avatar.update(.016);Graphics.render(.016);});await page.screenshot({path:join(__dirname,'../.cache/odyssey-eva.png')});
    await page.evaluate(()=>{Game.start(lunarSave.seed,lunarSave);});await page.waitForFunction(()=>Game.ready,null,{timeout:90000});
    const loaded=await page.evaluate(()=>{Game.paused=true;return {moon:mission.moon.active,samples:mission.moon.samples,edit:world.getBlock(3,70,3)===B.gold_block,control:!mission.state.active};});assert.deepEqual(loaded,{moon:true,samples:1,edit:true,control:true});
    assert.equal(await page.evaluate(async()=>{Game.paused=false;return mission.returnHome();}),true);await page.waitForFunction(()=>Game.ready,null,{timeout:90000});
    const home=await page.evaluate(()=>{Game.paused=true;const before=JSON.parse(beforeFlight);return {id:VoxelRuntime.dimensions.active,position:Math.hypot(player.x-before.x,player.z-before.z)<.01,inventory:player.inventory[0].name==='diamond'&&player.inventory[0].count===3,landerAbsent:![...VoxelRuntime.objects.records.values()].some(e=>e.type.id==='odyssey:Lander'),rocket:[...VoxelRuntime.objects.records.values()].some(e=>e.type.id==='odyssey:Rocket'),gravity:Physics.GRAVITY===32,ui:document.getElementById('hud').style.visibility===''};});assert.equal(home.id,'engine:overworld');for(const k of ['position','inventory','landerAbsent','rocket','gravity','ui'])assert.equal(home[k],true,k+': '+JSON.stringify(home));
  });
  await t.test('render failure exits safely; world reset, entity persistence and unload restore owned resources',async()=>{
    const r=await page.evaluate(async()=>{
      Game.paused=false;mission.board();mission.launch();const render=Game.renderer.render;let first=true;Game.renderer.render=function(...a){if(first){first=false;throw Error('recoverable draw failure');}return render.apply(this,a);};try{Graphics.render(.016);}finally{Game.renderer.render=render;}const recovered=!mission.state.active&&/interrupted/.test(mission.state.message)&&document.getElementById('hud').style.visibility==='';
      mission.board();const save=Save.serialize();Game.start('odyssey-test',save);Game.paused=true;Game.running=false;const reset=!mission.state.active;
      const savedRocket=[...VoxelRuntime.objects.records.values()].find(e=>e.type.id==='odyssey:Rocket');const restored=!!savedRocket;
      Game.running=true;Game.ready=true;Game.paused=false;const activeUnload=mission.board()&&mission.launch();Game.paused=true;
      const visuals=mission.visuals;let textures=0;for(const texture of visuals.planets.textures)texture.addEventListener('dispose',()=>textures++);
      await VoxelRuntime.mods.unload('odyssey',{discardState:true});
      return {recovered,reset,restored,activeUnload,disposed:visuals.disposed,textures,removed:!document.querySelector('[data-runtime-owner="odyssey"]'),worldGroupRemoved:!visuals.worldGroup.parent,audioStopped:!mission.audio.live,patches:[...VoxelRuntime.patches.values()].filter(e=>e.owner==='odyssey').length,objects:[...VoxelRuntime.objects.records.values()].filter(e=>e.owner==='odyssey').length,ui:document.getElementById('hud').style.visibility===''};
    });for(const k of ['recovered','reset','restored','activeUnload','disposed','removed','worldGroupRemoved','audioStopped','ui'])assert.equal(r[k],true,k+': '+JSON.stringify(r));assert.equal(r.textures,4);assert.equal(r.patches,0);assert.equal(r.objects,0);
  });
  assert.deepEqual(errors,[]);assert.deepEqual(shaderErrors,[]);assert.deepEqual(await page.evaluate(()=>VoxelRuntime.diagnostics.filter(e=>e.owner==='odyssey')),[]);
});
