const {test}=require('node:test'),assert=require('node:assert/strict');
const {createServer}=require('node:http'),{readFileSync}=require('node:fs'),{join}=require('node:path');
const {chromium}=require('playwright-core'),mod=require('@sparticuz/chromium'),binary=mod.default||mod;

test('native actor darkness, input-safe local chat, useful built-in packs and near visibility repair',{timeout:180000},async t=>{
  const html=readFileSync(join(__dirname,'../index.html'),'utf8');
  assert.ok(html.includes(readFileSync(join(__dirname,'../runtime/game-features.js'),'utf8')),'standalone feature source parity');
  const server=createServer((q,r)=>{r.setHeader('Content-Type','text/html');r.end(q.url==='/'?html:'');});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||await binary.executablePath(),args:binary.args,headless:true});t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:1100,height:800}});
  const route=async c=>c.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));await route(context);
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(e.type()==='error'&&/WebGL|shader|THREE\./i.test(e.text()))errors.push(e.text());});
  const url=`http://127.0.0.1:${server.address().port}`;await page.goto(url);await page.waitForFunction(()=>BuiltinPacks.initialized&&ControlLayout.initialized);await page.evaluate(()=>{Game.loop=()=>{};});
  await t.test('Packs styles compile, select exclusively, persist and restore without altering quality settings',async()=>{
    await page.locator('#launcher-packs').click();assert.equal(await page.locator('#builtin-packs .builtin-card').count(),5);assert.equal(await page.locator('#dropzone').isVisible(),false);
    const r=await page.evaluate(()=>{const settings=JSON.stringify(Settings.value),sources=[];Settings.value.post=false;for(const id of Object.keys(BuiltinPacks.shaders)){BuiltinPacks.selectShader(id);Graphics.render(.016);sources.push(Graphics.quad.material.fragmentShader);}const exclusive=document.querySelectorAll('[data-builtin-shader][aria-pressed=true]').length;BuiltinPacks.selectShader('slate');Settings.value.post=JSON.parse(settings).post;return {count:new Set(sources).size,exclusive,settings:settings===JSON.stringify(Settings.value),stored:JSON.parse(localStorage.getItem(BuiltinPacks.KEY)).style};});assert.equal(r.count,4);assert.equal(r.exclusive,1);assert.equal(r.settings,true);assert.equal(r.stored,'graphite');
    await page.reload();await page.waitForFunction(()=>BuiltinPacks.initialized);assert.equal(await page.evaluate(()=>BuiltinPacks.style),'graphite');await page.evaluate(()=>{Game.loop=()=>{};BuiltinPacks.selectShader('default');});
    await page.locator('#launcher-packs').click();await page.locator('#pack-tab-imported').click();await page.locator('#pack-import-mods').click();assert.equal(await page.locator('#dropzone').isVisible(),true);assert.equal(await page.locator('#mods-drop').isVisible(),true);await page.locator('#mods-close').click();
  });
  // Real terrain + lighting, but no GPU main loop during CPU setup.
  await page.evaluate(async()=>{Settings.setDistance(2);Game.mode='creative';Game.start('chat-and-packs',null,{type:'flat',rules:{structures:false,hostiles:false}});const start=performance.now();while(!ChunkManager.isReady(player.x,player.z)&&performance.now()-start<20000){ChunkManager.update(player.x,player.z,6);await new Promise(r=>setTimeout(r,8));}if(!ChunkManager.isReady(player.x,player.z))throw Error('Fixture did not become ready');Game.ready=true;document.getElementById('loading').classList.add('hidden');player.x=player.z=.5;player.y=64;Game.paused=false;TouchControls.enabled=false;Chat.sync();});
  await t.test('Lambert sky is occluded in darkness; daylight, block and real point lights remain visible on real WebGL',async()=>{
    const r=await page.evaluate(()=>{
      const getSky=world.getSky,getBlock=world.getBlockLight,day=Sky.dayFactor,brightness=Sky.skyBright;let sky=0,block=0;world.getSky=()=>sky;world.getBlockLight=()=>block;Sky.dayFactor=1;Sky.skyBright=1;
      const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(50,1,.1,10);camera.position.z=3;
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshLambertMaterial({color:0xffffff}));scene.add(mesh);
      scene.add(new THREE.HemisphereLight(0xffffff,0xffffff,1));const dir=new THREE.DirectionalLight(0xffffff,1);dir.position.set(0,0,2);scene.add(dir);
      const point=new THREE.PointLight(0xffffff,0,8);point.position.set(0,0,2);scene.add(point);
      const target=new THREE.WebGLRenderTarget(32,32),data=new Uint8Array(4),renderer=Game.renderer;
      const sample=()=>{ActorLighting.sample(mesh,0,65,0);renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.readRenderTargetPixels(target,16,16,1,1,data);renderer.setRenderTarget(null);return (data[0]+data[1]+data[2])/3;};
      try{
        const dark=sample();sky=15;const sun=sample();Sky.dayFactor=0;Sky.skyBright=.025;const night=sample();sky=0;block=15;const torch=sample();block=0;point.intensity=1;const held=sample();
        const m=Mobs.spawnMob('cow',2,64,2),a=Entities.spawnArrow(0,65,0,0,0,0,'player',1),t=Entities.spawnTNT(0,65,0);ActorLighting.update();
        const native=[Avatar.firstArm.material,Avatar.firstOffArm.material,m.parts.body.userData.mesh.material,a.mesh.material].every(mat=>!!mat.userData.voxelLighting);
        const tntDark=t.mesh.geometry.getAttribute('light').getX(0)===0&&t.mesh.geometry.getAttribute('light').getY(0)===0;
        block=15;ActorLighting.update();const tntRelit=t.mesh.geometry.getAttribute('light').getY(0)===1;
        Mobs.clear();Entities.clear();return {dark,sun,night,torch,held,native,tntDark,tntRelit};
      }finally{world.getSky=getSky;world.getBlockLight=getBlock;Sky.dayFactor=day;Sky.skyBright=brightness;Resources.disposeTree(mesh);target.dispose();}
    });
    assert.ok(r.dark<10,JSON.stringify(r));assert.ok(r.sun>r.dark*10,JSON.stringify(r));assert.ok(r.night<r.sun*.4,JSON.stringify(r));assert.ok(r.torch>r.dark*10,JSON.stringify(r));assert.ok(r.held>r.dark*10,JSON.stringify(r));assert.equal(r.native,true);assert.equal(r.tntDark,true);assert.equal(r.tntRelit,true);t.diagnostic(JSON.stringify(r));
  });
  await t.test('actual player body, first-person arms, cow and arrow pixels stay dark without voxel light',async()=>{
    const r=await page.evaluate(()=>{
      const renderer=Game.renderer,scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(50,1,.01,100),target=new THREE.WebGLRenderTarget(48,48),pixels=new Uint8Array(48*48*4);
      scene.add(new THREE.HemisphereLight(0xffffff,0xffffff,2));const sun=new THREE.DirectionalLight(0xffffff,2);scene.add(sun);
      const original={sky:world.getSky,block:world.getBlockLight,brightness:Sky.skyBright,day:Sky.dayFactor,color:renderer.getClearColor(new THREE.Color()).clone(),alpha:renderer.getClearAlpha()};
      let light=0;world.getSky=()=>light;world.getBlockLight=()=>0;Sky.skyBright=Sky.dayFactor=1;renderer.setClearColor(0,1);
      const cow=Mobs.spawnMob('cow',2,64,2),arrow=Entities.spawnArrow(0,65,0,0,0,0,'player',1),results=[];
      try{
        for(const [name,root] of [['body',Avatar.root],['arms',Avatar.hand],['cow',cow.mesh],['arrow',arrow.mesh]]){
          const parent=root.parent,visible=root.visible;scene.add(root);root.visible=true;root.updateMatrixWorld(true);
          const box=new THREE.Box3().setFromObject(root),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());camera.position.copy(center).add(new THREE.Vector3(0,0,Math.max(size.x,size.y,size.z)*2.5));camera.lookAt(center);camera.updateMatrixWorld();
          const sample=l=>{light=l;ActorLighting.sample(root,0,65,0);renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,48,48,pixels);renderer.setRenderTarget(null);let max=0;for(let i=0;i<pixels.length;i+=4)max=Math.max(max,(pixels[i]+pixels[i+1]+pixels[i+2])/3);return max;};
          results.push({name,dark:sample(0),lit:sample(15)});parent.add(root);root.visible=visible;
        }return results;
      }finally{world.getSky=original.sky;world.getBlockLight=original.block;Sky.skyBright=original.brightness;Sky.dayFactor=original.day;renderer.setClearColor(original.color,original.alpha);target.dispose();Mobs.clear();Entities.clear();}
    });for(const x of r){assert.ok(x.dark<10,JSON.stringify(x));assert.ok(x.lit>x.dark*5+15,JSON.stringify(x));}t.diagnostic(JSON.stringify(r));
  });
  await t.test('visible desktop chat, escaped messages, command validation, history and gameplay shortcut isolation',async()=>{
    assert.equal(await page.locator('#chat-open').isVisible(),true);await page.locator('#chat-open').click();assert.equal(await page.locator('#chat').isVisible(),true);assert.equal(await page.evaluate(()=>Game.paused&&!Input.active()),true);
    const mode=await page.evaluate(()=>Game.mode);await page.locator('#chat-input').fill('<img src=x onerror=alert(1)> W E G R T');await page.locator('#chat-input').press('Enter');assert.equal(await page.locator('#chat-log img').count(),0);assert.match(await page.locator('#chat-log').innerText(),/You › <img/);assert.equal(await page.evaluate(()=>Game.mode),mode);
    for(const [cmd,value] of [['/time set night',18000],['/day',6000],['/time set 23999',23999]]){await page.locator('#chat-input').fill(cmd);await page.locator('#chat-input').press('Enter');assert.equal(await page.evaluate(()=>Sky.time),value);}
    await page.locator('#chat-input').fill('/time set -1');await page.locator('#chat-input').press('Enter');assert.equal(await page.evaluate(()=>Sky.time),23999);assert.match(await page.locator('#chat-log .error').last().innerText(),/Time must/);
    await page.locator('[data-chat-command="/weather rain"]').click();assert.equal(await page.evaluate(()=>Weather.raining),true);assert.equal(await page.evaluate(()=>Weather.amount),0);await page.locator('[data-chat-command="/weather clear"]').click();assert.equal(await page.evaluate(()=>Weather.raining),false);
    await page.locator('#chat-input').focus();await page.keyboard.press('ArrowUp');assert.equal(await page.locator('#chat-input').inputValue(),'/weather clear');await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>!Chat.opened&&!Game.paused&&Object.values(Input.keys).every(v=>!v)),true);
    await page.keyboard.press('t');assert.equal(await page.locator('#chat-input').inputValue(),'');assert.equal(await page.evaluate(()=>Chat.opened),true);await page.keyboard.press('Escape');await page.keyboard.press('/');assert.equal(await page.locator('#chat-input').inputValue(),'/');await page.keyboard.press('Escape');
    // Modal focus containment and editable browser-shell exceptions.
    await page.evaluate(()=>Chat.open());await page.locator('#chat-form button').focus();await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.activeElement.id),'chat-close');await page.keyboard.press('Shift+Tab');assert.equal(await page.evaluate(()=>document.activeElement.type),'submit');await page.keyboard.press('Escape');
    await page.evaluate(()=>Game.pause());await page.locator('#pause>.panel').evaluate(async e=>{await Promise.all(e.getAnimations().map(a=>a.finished.catch(()=>{})));});// Let the compositor commit the animated panel hit-test region.
    await page.waitForTimeout(250);
    // With the GPU loop deliberately stopped, exercise the real keyboard
    // activation path rather than SwiftShader's intermittently stale hit-test
    // region. Pointer entry is independently covered by the Chat button above.
    await page.screenshot();await page.locator('#pause-chat').focus();await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>Chat.opened),true);await page.locator('#chat-close').click();assert.equal(await page.evaluate(()=>Game.paused&&!Chat.opened),true);await page.evaluate(()=>{document.getElementById('pause').classList.add('hidden');Game.paused=false;});
  });
  await t.test('waypoint/ruler tools work, survive reload where appropriate, and disable without changing world blocks',async()=>{
    const r=await page.evaluate(()=>{
      BuiltinPacks.toggle('explorer');BuiltinPacks.toggle('ruler');const revision=[...world.chunks.values()].reduce((n,c)=>n+c.revision,0);
      Chat.run('/waypoint set');Interaction.target={x:1,y:64,z:1};Chat.run('/ruler a');Interaction.target={x:4,y:66,z:5};Chat.run('/ruler b');BuiltinPacks.update(1);
      const text=document.getElementById('builtin-tool-hud').textContent,outline=!!BuiltinPacks.outline,stored=JSON.parse(localStorage.getItem(BuiltinPacks.KEY)),unchanged=revision===[...world.chunks.values()].reduce((n,c)=>n+c.revision,0);BuiltinPacks.toggle('ruler');const disposed=!BuiltinPacks.outline&&BuiltinPacks.marks.length===0;BuiltinPacks.toggle('explorer');BuiltinPacks.update(1);const hidden=document.getElementById('builtin-tool-hud').classList.contains('hidden');
      return {text,outline,stored:!!stored.waypoints[Game.worldInfo.id],unchanged,disposed,hidden};
    });assert.match(r.text,/4 × 3 × 5 · 60 blocks/);for(const k of ['outline','stored','unchanged','disposed','hidden'])assert.equal(r[k],true,k);
  });
  await t.test('retired tool cards stay absent; Chat enables waypoint and measuring tools directly',async()=>{
    assert.equal(await page.locator('[data-builtin-tool=explorer], [data-builtin-tool=ruler]').count(),0);
    await page.evaluate(()=>{BuiltinPacks.explorer=BuiltinPacks.ruler=false;Chat.open();});
    await page.locator('#chat-pin').click();assert.equal(await page.evaluate(()=>BuiltinPacks.explorer),true);
    await page.evaluate(()=>{Interaction.target={x:1,y:64,z:1};});await page.locator('#chat-ruler-a').click();
    assert.equal(await page.evaluate(()=>BuiltinPacks.ruler&&BuiltinPacks.marks.length===1),true);
    await page.locator('#chat-ruler-clear').click();assert.equal(await page.evaluate(()=>BuiltinPacks.marks.length),0);
    await page.locator('#chat-tools-hide').click();assert.equal(await page.evaluate(()=>!BuiltinPacks.explorer&&!BuiltinPacks.ruler&&$('builtin-tool-hud').classList.contains('hidden')),true);
    await page.locator('#chat-close').click();
  });
  await t.test('one overdue visible mesh, including the far view edge, is repaired per update even when the worker mesh lane is stalled',async()=>{
    const r=await page.evaluate(async()=>{
      const start=performance.now();while(ChunkManager.progress()<1&&performance.now()-start<15000){ChunkManager.update(player.x,player.z,5);await new Promise(r=>setTimeout(r,8));}
      const cx=floor(player.x)>>4,cz=floor(player.z)>>4,targets=[world.getChunk(cx,cz),world.getChunk(cx+ChunkManager.renderDistance,cz)],original=WorkerIntegration.mesh,gen=ChunkManager.genQueue;ChunkManager.genQueue=[];ChunkManager.genHead=0;
      try{
        for(const c of targets){ChunkManager.disposeMesh(c);c.state=CH_LIT;c.dirty=true;c.visualWaitAt=performance.now()-400;}
        WorkerIntegration.mesh=()=>{};const before=ChunkManager.visualRepairs||0;ChunkManager.update(player.x,player.z,3);const first=targets.filter(c=>c.meshed).length;ChunkManager.update(player.x,player.z,3);const both=targets.every(c=>c.meshed&&c.mesh?.visible&&c.meshRevision===c.revision);return {first,both,count:(ChunkManager.visualRepairs||0)-before};
      }finally{WorkerIntegration.mesh=original;ChunkManager.genQueue=gen;ChunkManager.genHead=0;}
    });assert.equal(r.first,1);assert.equal(r.both,true,JSON.stringify(r));assert.equal(r.count,2);
  });
  await t.test('mobile Chat is a movable control and typing works in portrait, landscape and keyboard-sized viewport',async()=>{
    const mobile=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});await route(mobile);const p=await mobile.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(url);await p.waitForFunction(()=>ControlLayout.initialized);
    await p.evaluate(()=>{Game.loop=()=>{};Game.running=Game.ready=true;Game.paused=false;document.getElementById('start').classList.add('hidden');TouchControls.sync();Chat.sync();});
    assert.equal(await p.locator('#touch-chat').isVisible(),true);assert.equal(await p.locator('#chat-open').isVisible(),false);await p.locator('#touch-chat').tap();assert.equal(await p.locator('#chat').isVisible(),true);assert.equal(await p.evaluate(()=>Input.active()),false);
    for(const size of [{width:390,height:844},{width:844,height:390},{width:390,height:410}]){await p.setViewportSize(size);await p.waitForFunction(s=>Viewport.w===s.width&&Viewport.h===s.height,size);const b=await p.locator('#chat-panel').boundingBox();assert.ok(b.x>=-1&&b.y>=-1&&b.x+b.width<=size.width+1&&b.y+b.height<=size.height+1,JSON.stringify({b,size}));await p.locator('#chat-input').fill('mobile message');await p.locator('#chat-form button').tap();}
    assert.equal(await p.locator('#chat-log .player').count(),3);await p.locator('#chat-close').tap();assert.equal(await p.evaluate(()=>!Chat.opened&&!Game.paused&&TouchControls.visible),true);await p.evaluate(()=>EngineWorkers.shutdown());await mobile.close();
  });
  const waypoints=await page.evaluate(()=>JSON.stringify(BuiltinPacks.waypoints));await page.reload();await page.waitForFunction(()=>BuiltinPacks.initialized);assert.equal(await page.evaluate(()=>JSON.stringify(BuiltinPacks.waypoints)),waypoints);assert.equal(await page.evaluate(()=>BuiltinPacks.marks.length),0);
  assert.deepEqual(errors,[]);await page.evaluate(()=>{Game.stop();EngineWorkers.shutdown();});
});
