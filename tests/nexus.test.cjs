const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFileSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright-core');
const mod=require('@sparticuz/chromium'),binary=mod.default||mod;

test('Nexus ZIP: live portal pixels, automatic traversal, guns and cleanup',{timeout:240000},async t=>{
  const html=readFileSync(join(__dirname,'../index.html'),'utf8');
  const server=createServer((req,res)=>{if(req.url==='/resourcepack.zip'){res.writeHead(404);res.end();return;}res.setHeader('Content-Type','text/html');res.end(html);});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||await binary.executablePath(),args:binary.args.filter(a=>a!=='--disable-web-security'),headless:true});t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:1000,height:760},hasTouch:true,acceptDownloads:true});
  await context.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`);await page.waitForFunction(()=>window.VoxelRuntime&&ModPackages.ready&&Avatar.root);
  t.after(async()=>{if(!page.isClosed())await page.evaluate(()=>EngineWorkers.shutdown()).catch(()=>{});});
  await t.test('separate downloadable source ZIP, guide and explicit approval',async()=>{
    function collect(dir,prefix=''){return Object.fromEntries(readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?Object.entries(collect(join(dir,e.name),prefix+e.name+'/')):[[prefix+e.name,readFileSync(join(dir,e.name),'utf8')]]));}
    const actual=await page.evaluate(()=>ModNexus.files);for(const [name,value]of Object.entries(collect(join(__dirname,'../examples/nexus-mod'))))assert.equal(actual[name],value,name);
    await page.evaluate(()=>ModUI.open('runtime'));
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#mods-nexus').click()]);assert.equal(download.suggestedFilename(),'voxelcraft-nexus-1.0.0.zip');
    await page.locator('#mods-file').setInputFiles(await download.path());await page.waitForFunction(()=>!ModUI.busy);
    assert.equal(await page.evaluate(()=>VoxelRuntime.mods.records.has('nexus')),false);
    await page.locator('[data-mod-id="nexus"]').getByRole('button',{name:'Read guide',exact:true}).click();await page.waitForFunction(()=>!ModUI.busy);assert.match(await page.locator('#mods-help-body').innerText(),/Travel is automatic/);
    await page.locator('#mods-help-close').click();await page.locator('[data-mod-id="nexus"]').getByRole('button',{name:'Review & enable'}).click();await page.waitForFunction(()=>!ModUI.busy);await page.locator('#mods-confirm-trust').check();await page.locator('#mods-approve').click();await page.waitForFunction(()=>!ModUI.busy);
    assert.equal(await page.evaluate(()=>VoxelRuntime.mods.records.get('nexus')?.status),'active');
    await page.locator('#mods-close').click();
  });
  await t.test('safe automatic placement and persistent endpoints, no terrain edits',async()=>{
    const r=await page.evaluate(()=>{
      window.demo=VoxelRuntime.systems['nexus:demo'];window.originalAttack=Interaction.update;window.nativeAttack=VoxelRuntime.patches.get('engine:Interaction.update');
      Game.start('nexus-test');Game.paused=true;Game.running=false;
      for(let cx=-3;cx<=3;cx++)for(let cz=-3;cz<=3;cz++){const c=new Chunk(cx,cz);c.state=CH_LIT;c.height.fill(70);for(let x=0;x<16;x++)for(let z=0;z<16;z++)c.blocks[bidx(x,69,z)]=B.stone;world.chunks.set(c.key,c);}world.lastChunk=null;
      Object.assign(player,{x:.5,y:70,z:.5,yaw:0,pitch:0,vx:0,vy:0,vz:0});Game.running=true;Game.ready=true;Game.paused=false;
      const before=[...world.chunks.values()].reduce((n,c)=>n+c.revision,0);demo.populate();Game.paused=true;
      const pair=demo.portals.list(),saved=VoxelRuntime.objects.snapshot();
      return {count:pair.length,targets:[...VoxelRuntime.objects.records.values()].filter(e=>e.type.id==='nexus:Target').length,unchanged:before===[...world.chunks.values()].reduce((n,c)=>n+c.revision,0),slots:saved.filter(e=>e.classId==='nexus:Portal').map(e=>e.data.slot)};
    });assert.equal(r.count,2);assert.equal(r.targets,2);assert.equal(r.unchanged,true);assert.deepEqual(r.slots,[0,1]);
  });
  await t.test('actual GPU destination pixels, exit clipping, live updates and render state restoration',async()=>{
    const r=await page.evaluate(()=>{
      const pair=demo.portals.list();Object.assign(pair[0],{x:0,y:70,z:0,yaw:0});Object.assign(pair[1],{x:0,y:70,z:20,yaw:0});pair.forEach(e=>{e.mesh.rotation.y=0;VoxelRuntime.objects.sync(e);});
      const scene=new THREE.Scene();scene.background=new THREE.Color(0x010101);
      const cube=(z,color)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(3,3,.5),new THREE.MeshBasicMaterial({color}));m.position.set(0,71.62,z);scene.add(m);return m;};
      const exit=cube(24,0x00ff00),obstruction=cube(18,0xff0000);
      const camera=new THREE.PerspectiveCamera(70,1,.05,200);camera.position.set(0,71.62,4);camera.lookAt(0,71.62,0);camera.updateMatrixWorld();
      const renderer=Game.renderer,old=renderer.getRenderTarget(),target=new THREE.WebGLRenderTarget(128,128);renderer.setRenderTarget(target);renderer.setViewport(2,3,100,101);renderer.setScissor(4,5,60,61);renderer.setScissorTest(true);renderer.autoClear=false;
      demo.portals.render({renderer,scene,camera});
      const pixel=new Uint8Array(4),a=pair[0];renderer.readRenderTargetPixels(a.target,Math.floor(a.target.width/2),Math.floor(a.target.height/2),1,1,pixel);
      const state=renderer.getRenderTarget()===target&&renderer.getViewport(new THREE.Vector4()).equals(new THREE.Vector4(2,3,100,101))&&renderer.getScissorTest()&&!renderer.autoClear;
      const mapped=a.viewCamera.position.toArray();exit.material.color.setHex(0x0000ff);demo.portals.render({renderer,scene,camera});const live=new Uint8Array(4);renderer.readRenderTargetPixels(a.target,Math.floor(a.target.width/2),Math.floor(a.target.height/2),1,1,live);
      // Sample the actual portal surface, not just its render target.
      const surfaceScene=new THREE.Scene();surfaceScene.add(a.mesh);renderer.setRenderTarget(target);renderer.setViewport(0,0,128,128);renderer.setScissorTest(false);renderer.autoClear=true;renderer.clear();renderer.render(surfaceScene,camera);const surface=new Uint8Array(4);renderer.readRenderTargetPixels(target,64,64,1,1,surface);Game.scene.add(a.mesh);
      // A failing GPU render must still restore visibility/target/state.
      const original=renderer.render;let threw=false;renderer.render=()=>{throw new Error('simulated GPU failure');};try{demo.portals.render({renderer,scene,camera});}catch(e){threw=true;}finally{renderer.render=original;}
      const restored=pair.every(e=>e.mesh.visible)&&renderer.getRenderTarget()===target;
      renderer.setRenderTarget(old);renderer.setViewport(0,0,renderer.domElement.width/renderer.getPixelRatio(),renderer.domElement.height/renderer.getPixelRatio());renderer.setScissorTest(false);target.dispose();Resources.disposeTree(scene);
      return {pixel:[...pixel],live:[...live],surface:[...surface],state,mapped,threw,restored};
    });assert.ok(r.pixel[1]>240&&r.pixel[0]<10,JSON.stringify(r));assert.ok(r.live[2]>240&&r.live[1]<10,JSON.stringify(r));assert.ok(r.surface[2]>240,JSON.stringify(r));assert.equal(r.state,true);assert.deepEqual(r.mapped.map(v=>Math.round(v*100)/100),[0,71.62,16]);assert.equal(r.threw,true);assert.equal(r.restored,true);
  });
  await t.test('swept walk-through, orientation/velocity, reverse travel and blocked exit guard',async()=>{
    const r=await page.evaluate(()=>{
      const portals=demo.portals;Object.assign(player,{x:0,y:70,z:.2,yaw:0,vx:0,vy:0,vz:-3});portals.reset();portals.traverse(.05);player.z=-.1;portals.traverse(.05);
      const travel=player.z>20&&player.vz>0&&Math.abs(player.yaw-Math.PI)<.001;
      player.z=20.2;portals.traverse(.3);player.z=19.9;portals.traverse(.05);const reverse=player.z>0&&player.z<1;
      Object.assign(player,{x:0,y:70,z:.2,yaw:0,vx:0,vy:0,vz:-3});portals.reset();portals.traverse(.05);world.setBlock(0,70,20,B.stone);player.z=-.1;portals.traverse(.05);const blocked=player.z<2;
      world.setBlock(0,70,20,0);player.x=2;player.z=.2;portals.reset();portals.traverse(.05);player.z=-.1;portals.traverse(.05);const outside=player.z<0;
      return {travel,reverse,blocked,outside};
    });assert.deepEqual(r,{travel:true,reverse:true,blocked:true,outside:true});
  });
  await t.test('weapon damage, cover, one-hop portal bullets, reload and native input masking',async()=>{
    const r=await page.evaluate(()=>{
      Game.paused=false;Object.assign(player,{x:8,y:70,z:8,yaw:0,pitch:0});const w=demo.weapons,s=w.state;w.toggle();
      const targets=[...VoxelRuntime.objects.records.values()].filter(e=>e.type.id==='nexus:Target').map(e=>e.instance);targets.forEach((e,i)=>{e.x=8+i*3;e.y=70;e.z=4;VoxelRuntime.objects.sync(e);});
      const fire=w.fire(),hurt=targets[0].hp===22,ammo=s.ammo[0]===23,rate=!w.fire();
      w.update(1);world.setBlock(8,71,6,B.stone);const hp=targets[0].hp;w.fire();const cover=targets[0].hp===hp;world.setBlock(8,71,6,0);
      s.ammo[0]=0;w.reload();const cannotFire=!w.fire();w.update(1.5);const reloaded=s.ammo[0]===24;
      // Same target moved to the opposite end, past the orange exit.
      Object.assign(targets[0],{x:0,y:70,z:24,hp:30});VoxelRuntime.objects.sync(targets[0]);Object.assign(player,{x:0,y:70,z:3,yaw:0,pitch:0});s.cooldown=0;w.fire();const through=targets[0].hp===22;
      let nativeCalls=0;const ray=Interaction.raycast;Interaction.raycast=function(...args){nativeCalls++;return ray.apply(this,args);};Input.buttons[0]=false;Interaction.update(.01);const masked=nativeCalls===0;const oldLock=Input.locked;Input.locked=true;Input.buttons[0]=true;s.cooldown=0;const shots=s.shots;Interaction.update(.02);const inputFired=s.shots===shots+1;Input.buttons[0]=false;Input.locked=oldLock;w.toggle();Interaction.update(.01);const normal=nativeCalls>0;Interaction.raycast=ray;
      w.toggle();w.cycle();const switchGun=s.weapon===1;w.update(1);const shells=s.ammo[1];w.fire();const scatter=s.ammo[1]===shells-1;
      const mob=Mobs.spawnMob('zombie',12,70,4),health=mob.health;w.cast(new THREE.Vector3(12,71.4,8),new THREE.Vector3(0,0,-1),20,8);const nativeMob=mob.health===health-8;Mobs.remove(mob);Mobs.list=Mobs.list.filter(e=>e!==mob);
      targets[0].hp=0;targets[0].update(3.1);const respawn=targets[0].hp===30&&targets[0].mesh.visible;
      Game.paused=true;const paused=!w.fire();return {fire,hurt,ammo,rate,cover,cannotFire,reloaded,through,masked,inputFired,normal,switchGun,scatter,nativeMob,respawn,paused};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+': '+JSON.stringify(r));
  });
  await t.test('mobile panel fits, pause releases firing, world save restores and unload disposes ownership',async()=>{
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>{Game.paused=false;const s=demo.weapons.state;s.armed=false;s.cooldown=0;s.reload=0;VoxelRuntime.render('beforeRender',.016);});
    await page.keyboard.press('v');assert.equal(await page.evaluate(()=>demo.weapons.state.armed),true);
    const fireButton=page.locator('[data-runtime-owner="nexus"] button[data-action="fire"]');
    const before=await page.evaluate(()=>demo.weapons.state.shots);await fireButton.hover();await page.mouse.down();assert.ok(await page.evaluate(()=>demo.weapons.state.shots)>before);
    await page.evaluate(()=>{Game.pause();Game.resume();demo.weapons.state.cooldown=0;window.shotsAtPause=demo.weapons.state.shots;VoxelRuntime.run('update',.2);Game.paused=true;});await page.mouse.up();assert.equal(await page.evaluate(()=>demo.weapons.state.shots===shotsAtPause),true);
    const r=await page.evaluate(async()=>{
      VoxelRuntime.render('beforeRender',.016);const host=document.querySelector('[data-runtime-owner="nexus"]'),panel=host.shadowRoot.querySelector('section'),box=panel.getBoundingClientRect();
      const fit=box.left>=0&&box.right<=innerWidth,buttons=[...panel.querySelectorAll('button')].every(e=>e.getBoundingClientRect().height>=30);
      const saved=VoxelRuntime.objects.snapshot();VoxelRuntime.objects.clear();VoxelRuntime.objects.restore(saved);const persistent=demo.portals.list().length===2;
      const pair=demo.portals.list();let disposed=0;pair.forEach(e=>e.target.addEventListener('dispose',()=>disposed++));const model=demo.weapons.model;
      await VoxelRuntime.mods.unload('nexus');
      return {fit,buttons,persistent,disposed,removed:!document.querySelector('[data-runtime-owner="nexus"]'),modelRemoved:!model.parent,patches:[...VoxelRuntime.patches.values()].filter(e=>e.owner==='nexus').length,objects:[...VoxelRuntime.objects.records.values()].filter(e=>e.owner==='nexus').length,system:!!VoxelRuntime.systems['nexus:demo']};
    });assert.equal(r.fit,true);assert.equal(r.buttons,true);assert.equal(r.persistent,true);assert.equal(r.disposed,2);assert.equal(r.removed,true);assert.equal(r.modelRemoved,true);assert.equal(r.patches,0);assert.equal(r.objects,0);assert.equal(r.system,false);
  });
  assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>VoxelRuntime.diagnostics.filter(e=>e.owner==='nexus').length),0);
});
