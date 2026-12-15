// Engine integration tests run real WebGL and game systems, not a replacement demo.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright-core');
const mod = require('@sparticuz/chromium');
const binary = mod.default || mod;

test('engine upgrades: gameplay, presentation and persistence', { timeout: 240000 }, async t => {
  const html = readFileSync(join(__dirname, '../index.html'), 'utf8');
  const server = createServer((req, res) => {
    if (req.url === '/resourcepack.zip') { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', 'text/html'); res.end(html);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || await binary.executablePath(), args: binary.args, headless: true });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 960, height: 540 }, hasTouch: true });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (e.type() === 'error' && /shader|WebGL|THREE\./i.test(e.text())) errors.push(e.text()); });
  await context.route('https://cdnjs.cloudflare.com/**', route => route.fulfill({ path: require.resolve(route.request().url().includes('three.js') ? 'three/build/three.min.js' : 'jszip/dist/jszip.min.js'), contentType: 'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' } }));
  const url = `http://127.0.0.1:${server.address().port}`;
  await page.goto(url); await page.waitForFunction(() => Avatar.root && Game.renderer);
  await page.locator('#worlds-new').click();
  await page.locator('#rd-input').fill('2'); await page.locator('#mode-select').selectOption('creative');
  await page.locator('#seed-input').fill('engine-regression'); await page.locator('#btn-play').tap();
  await page.waitForFunction(() => Game.ready, null, { timeout: 120000 });
  await page.evaluate(() => { Game.pause(); window.testSite = [Math.floor(player.x) + 3, 110, Math.floor(player.z)]; });

  await t.test('placement, mining, world bounds and swept player/mob collision', async () => {
    const result = await page.evaluate(() => {
      const [x,y,z] = testSite;
      for (let dx = -1; dx <= 2; dx++) for (let dz = -1; dz <= 2; dz++) for (let dy = -1; dy <= 4; dy++) world.setBlock(x+dx,y+dy,z+dz,dy === -1 ? B.stone : AIR,0,SET_NO_NOTIFY);
      player.hotbar = 0; player.inventory[0] = { name: 'stone', count: 64 };
      Interaction.target = { x, y: y-1, z, face: FACE_PY }; Interaction.placeHeldBlock(Items.get('stone'));
      const placed = world.getBlock(x,y,z) === B.stone;
      Interaction.target = { x,y,z,face:FACE_PY }; Interaction.breaking = null; Interaction.mine(0.2);
      const mined = world.getBlock(x,y,z) === AIR;
      world.setBlock(x,126,z,B.stone); world.setBlock(x,127,z,AIR);
      Interaction.target = { x,y:126,z,face:FACE_PY }; Interaction.placeHeldBlock(Items.get('oak_door'));
      const doorBound = world.getBlock(x,127,z) === AIR;
      const meta = world.getMeta(x,127,z); world.setMeta(x,128,z,5);
      const safeMeta = world.getMeta(x,127,z) === meta;
      world.setBlock(x+1,y,z,B.stone);
      const e = { x:x+0.5,y,z:z+0.5,w:0.3,h:1.8,vx:20,vy:0,vz:0,onGround:true,stepHeight:0 };
      Physics.move(e,3,-0.05,0);
      const collision = e.x < x+0.701 && !Physics.intersects(e);
      const mob = Mobs.spawnMob('zombie',x-0.5,y,z+0.5); mob.stepHeight = 0;
      Physics.move(mob,3,-0.05,0);
      const mobCollision = !Physics.intersects(mob), legPivot = mob.parts.legs[0].position.y;
      Mobs.remove(mob); Mobs.update(0.016);
      return { placed,mined,doorBound,safeMeta,collision,mobCollision,legPivot };
    });
    assert.deepEqual(result, { placed:true,mined:true,doorBound:true,safeMeta:true,collision:true,mobCollision:true,legPivot:0.75 });
  });

  await t.test('furnace state transitions preserve contents, never drop them, and persist progress', async () => {
    const result = await page.evaluate(() => {
      const [x,y,z] = testSite;
      world.setBlock(x,y,z,B.furnace,0,SET_NO_NOTIFY);
      const tile = Furnace.create(); tile.input = { name:'iron_ore',count:1 }; tile.fuel = { name:'coal',count:1 }; world.setTile(x,y,z,tile);
      const chunk = world.chunkAt(x,z); chunk.modified = false; const before = Entities.list.length;
      Furnace.tick(tile,x,y,z);
      const lit = world.getBlock(x,y,z) === B.furnace_lit && world.getTile(x,y,z) === tile;
      const modified = chunk.modified; tile.cook = 199; Furnace.tick(tile,x,y,z);
      const smelted = tile.output.name === 'iron_ingot' && tile.output.count === 1;
      tile.burn = 1; Furnace.tick(tile,x,y,z);
      return { lit,modified,smelted,unlit:world.getBlock(x,y,z)===B.furnace,preserved:world.getTile(x,y,z)===tile,drops:Entities.list.length-before };
    });
    assert.deepEqual(result,{lit:true,modified:true,smelted:true,unlit:true,preserved:true,drops:0});
  });

  await t.test('container edits save, cursor stacks survive snapshots, shift crafting is atomic', async () => {
    const result = await page.evaluate(() => {
      const [bx,y,z] = testSite, x=bx+2;
      world.setBlock(x,y,z,B.chest,0,SET_NO_NOTIFY);
      const tile={type:'chest',slots:new Array(27).fill(null)}; tile.slots[0]={name:'stone',count:8}; world.setTile(x,y,z,tile);
      const chunk=world.chunkAt(x,z); chunk.modified=false;
      Screens.open('chest',{x,y,z}); Screens.onSlot('chest',0,0,false);
      const modified=chunk.modified;
      const current=Inventory.count(player.inventory,'stone')+Screens.cursor.count;
      const saved=Save.serialize(); const snapshot=Inventory.count(saved.player.inventory,'stone')+Inventory.count(saved.player.pending,'stone');
      Screens.close(); Game.mode='survival'; Screens.open('inventory');
      player.inventory=Array.from({length:36},()=>({name:'oak_planks',count:64})); player.inventory[0].count=63;
      Screens.containers.inv=player.inventory; Screens.craft2[0]={name:'oak_log',count:1}; Screens.refresh();
      const before=Inventory.count(player.inventory,'oak_planks'); Screens.onSlot('result',0,0,true);
      const atomic=Inventory.count(player.inventory,'oak_planks')===before && Screens.craft2[0].count===1;
      player.inventory[0].count=60; Screens.onSlot('result',0,0,true);
      const crafted=Inventory.count(player.inventory,'oak_planks')===36*64 && Screens.craft2[0]===null;
      Screens.close(); Game.mode='creative';
      return {modified,snapshot:current===snapshot,atomic,crafted};
    });
    assert.deepEqual(result,{modified:true,snapshot:true,atomic:true,crafted:true});
  });

  await t.test('entity removal releases owned geometry/material/health textures, not shared atlas materials', async () => {
    const result=await page.evaluate(()=>{
      let geometry=0,material=0,shared=0,health=0;
      Mesher.material.addEventListener('dispose',()=>shared++);
      const e=Entities.spawnArrow(player.x,120,player.z,0,0,0,'player',1);
      e.mesh.geometry.addEventListener('dispose',()=>geometry++); e.mesh.material.addEventListener('dispose',()=>material++); Entities.remove(e); Entities.remove(e);
      const m=Mobs.spawnMob('pig',player.x+2,120,player.z);
      m.parts.hp.material.map.addEventListener('dispose',()=>health++); Mobs.remove(m); Mobs.update(0.016);
      return {geometry,material,shared,health};
    });
    assert.deepEqual(result,{geometry:1,material:1,shared:0,health:1});
  });

  await t.test('drop stress: spatial merging conserves items; relighting reuses GPU geometry; unloaded edits are packed', async()=>{
    const result=await page.evaluate(()=>{
      const [x,y,z]=testSite; Entities.clear();
      for(let i=0;i<200;i++) Entities.spawnItem(x,y+5.5,z,{name:'cobblestone',count:8},0,0,0,1000);
      Scheduler.tick=10; Entities.lastMergeTick=-1; Entities.update(0.001);
      const count=Entities.list.length, total=Entities.list.reduce((sum,e)=>sum+e.stack.count,0);
      Entities.clear();
      const e=Entities.spawnItem(x,y+5.5,z,{name:'stone',count:1},0,0,0,1000), geometry=e.mesh.geometry;
      const c=world.chunkAt(x,z), index=bidx(x&15,y+5,z&15), oldSky=c.sky[index], oldBlock=c.blk[index];
      c.sky[index]=15; c.blk[index]=7; Entities.update(0.001);
      const light=geometry.getAttribute('light').array;
      const relit=e.mesh.geometry===geometry&&light[0]===1&&Math.abs(light[1]-7/15)<0.001;
      c.sky[index]=oldSky; c.blk[index]=oldBlock; Entities.clear();
      const far=new Chunk(100,100); far.state=CH_GENERATED; far.modified=true; far.blocks[0]=B.diamond_block; world.chunks.set(far.key,far);
      ChunkManager.scan(); const snapshot=world.stored.get(far.key);
      const packed=Array.isArray(snapshot.b)&&!snapshot.sky&&!snapshot.blk&&!snapshot.blocks;
      const restored=world.deserializeChunk(snapshot).blocks[0]===B.diamond_block;
      world.stored.delete(far.key);
      return {count,total,relit,packed,restored};
    });
    assert.deepEqual(result,{count:25,total:1600,relit:true,packed:true,restored:true});
  });

  await t.test('all presets render, shadow/post targets allocate and release, invalid custom GLSL rolls back', async()=>{
    await page.evaluate(()=>Settings.open());
    for(const preset of ['Potato','Low','Medium','High','Ultra','Custom']) {
      await page.locator('#graphics-preset').selectOption(preset);
      const result=await page.evaluate(()=>{
        Sky.time=6000; Sky.update(0,Game.camera,Game.scene); Graphics.elapsed=100; Graphics.render(0.016);
        return {preset:Settings.value.preset, shadow:Graphics.shadowTarget?.width||0, post:!!Graphics.postTarget, shaderErrors:Game.renderer.info.programs.filter(p=>p.diagnostics && !p.diagnostics.runnable).length};
      });
      assert.equal(result.preset,preset); assert.equal(result.shaderErrors,0);
      if(process.env.SCREENSHOT_DIR && preset==='High') {
        await page.evaluate(()=>{$('settings').classList.add('hidden');$('pause').classList.add('hidden');});
        await page.screenshot({path:join(process.env.SCREENSHOT_DIR,'world-high.png')});
        await page.evaluate(()=>{$('settings').classList.remove('hidden');$('pause').classList.remove('hidden');});
      }
      if(['High','Ultra','Custom'].includes(preset)) { assert.ok(result.shadow>=512); assert.equal(result.post,true); }
      else { assert.equal(result.shadow,0); assert.equal(result.post,false); }
    }
    const result=await page.evaluate(()=>{
      const working=Graphics.quad.material; let rejected=false;
      try {Graphics.loadGrade('this is not valid GLSL');} catch(_){rejected=true;}
      const retained=Graphics.quad.material===working;
      Graphics.loadGrade('vec4 shade(vec2 uv, vec4 color){ return vec4(color.bgr, color.a); }'); Graphics.render(0.016);
      const replaced=Graphics.quad.material!==working;
      Settings.preset('Low');
      return {rejected,retained,replaced,released:!Graphics.shadowTarget&&!Graphics.postTarget};
    });
    assert.deepEqual(result,{rejected:true,retained:true,replaced:true,released:true});
    await page.locator('#shader-file').setInputFiles(join(__dirname,'../docs/warm-grade.glsl'));
    await page.waitForFunction(()=>$('shader-status').textContent.includes('Loaded warm-grade.glsl'));
    await page.locator('#shader-file').setInputFiles({name:'bad.glsl',mimeType:'text/plain',buffer:Buffer.from('not valid GLSL')});
    await page.waitForFunction(()=>$('shader-status').textContent.includes('Shader rejected:'));
    await page.evaluate(()=>Settings.preset('Low'));
    await page.locator('#settings-close').tap();
  });

  await t.test('third-person camera collides, avatar animates, audio graph is bounded and controllable', async()=>{
    const result=await page.evaluate(async()=>{
      const [x,y,z]=testSite;
      player.x=x-1.5; player.y=y+2; player.z=z+0.5; player.yaw=0; player.pitch=0;
      for(let dy=0;dy<4;dy++) world.setBlock(x-2,y+dy,z+2,B.stone,0,SET_NO_NOTIFY);
      Settings.value.thirdPerson=true; player.vx=4; player.onGround=true; Game.paused=false;
      Avatar.update(0.1); const first=Avatar.legs[0].rotation.x; Avatar.update(0.1);
      const animated=Avatar.legs[0].rotation.x!==first, visible=Avatar.root.visible;
      const collision=Avatar.distance<2;
      Game.pause(); Settings.value.thirdPerson=false; Avatar.update(0.016);
      AudioSystem.unlock(); if(AudioSystem.ctx) await AudioSystem.ctx.resume();
      for(let i=0;i<40;i++) AudioSystem.play('place');
      const bounded=AudioSystem.voices.size<=20;
      Settings.value.volume=0; AudioSystem.gains();
      return {animated,visible,collision,bounded,audio:!!AudioSystem.ctx,handHidden:!Avatar.hand.visible};
    });
    assert.deepEqual(result,{animated:true,visible:true,collision:true,bounded:true,audio:true,handHidden:true});
  });

  await t.test('save/load round trip preserves edits and midnight; malformed imports do not replace current world', async()=>{
    const result=await page.evaluate(async()=>{
      Sky.time=0;
      const data=Save.serialize(); Save.validate(data);
      const seed=Game.seed, count=world.chunks.size;
      const bad=JSON.parse(JSON.stringify(data)); bad.chunks[0].b=[250,CHUNK_VOL+1];
      const rejected=!Save.apply(bad), preserved=Game.seed===seed&&world.chunks.size===count;
      const saved=await Save.save(true); const loaded=await Save.loadData();
      const same=JSON.stringify(data)===JSON.stringify(loaded);
      const applied=Save.apply(loaded); Game.paused=true;
      return {rejected,preserved,saved,same,applied,midnight:Sky.time===0};
    });
    assert.deepEqual(result,{rejected:true,preserved:true,saved:true,same:true,applied:true,midnight:true});
    await page.waitForFunction(()=>Game.ready,null,{timeout:120000});
    assert.equal(await page.evaluate(()=>{const [x,y,z]=testSite;return world.getBlock(x,y,z)===B.furnace&&world.getTile(x,y,z).output.name==='iron_ingot';}),true);
  });

  await t.test('30 FPS cap does not lower resolution unnecessarily; independent distance adaptation stays bounded',async()=>{
    const result=await page.evaluate(()=>{
      const previous={...Settings.value}, paused=Game.paused;
      Game.paused=false; Object.assign(Settings.value,{fpsLimit:30,adaptiveDistance:false});
      RenderQuality.auto=true; RenderQuality.scale=1; RenderQuality.reset(); RenderQuality.warmup=0;
      for(let i=0;i<300;i++)RenderQuality.update(1000/30);
      const stable=RenderQuality.scale===1;
      Object.assign(Settings.value,{fpsLimit:60,adaptiveDistance:true,distance:5});
      RenderQuality.auto=false; RenderQuality.reset(); RenderQuality.warmup=0; ChunkManager.setRenderDistance(5);
      for(let i=0;i<150;i++)RenderQuality.update(100);
      const minimum=ChunkManager.renderDistance;
      for(let i=0;i<2500;i++)RenderQuality.update(16);
      const recovered=ChunkManager.renderDistance;
      Object.assign(Settings.value,previous); Game.paused=paused; Settings.apply();
      return {stable,minimum,recovered};
    });
    assert.deepEqual(result,{stable:true,minimum:2,recovered:5});
  });

  await t.test('settings persist across reload; main settings panel fits a narrow phone',async()=>{
    await page.evaluate(()=>{Settings.value.touchSensitivity=1.7; Settings.value.controlSize=1.2; Settings.persist(); Game.running=false;});
    await page.reload(); await page.waitForFunction(()=>Avatar.root&&Game.renderer);
    assert.equal(await page.evaluate(()=>Settings.value.touchSensitivity),1.7);
    await page.setViewportSize({width:320,height:568}); await page.locator('#btn-title-settings').tap();
    const box=await page.locator('#settings-panel').boundingBox();
    assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=321&&box.y+box.height<=569);
  });
  await t.test('WebGL 1 fallback compiles terrain, water, cloud, shadow and grading passes',async()=>{
    const fallback=await browser.newContext({viewport:{width:640,height:360},hasTouch:true});
    await fallback.addInitScript(()=>{
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){if(type==='webgl2')return null;return get.call(this,type,...args);};
    });
    await fallback.route('https://cdnjs.cloudflare.com/**',route=>route.fulfill({path:require.resolve(route.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
    const fp=await fallback.newPage(); fp.on('pageerror',e=>errors.push(e.message)); fp.on('console',e=>{if(e.type()==='error'&&/shader|WebGL|THREE\./i.test(e.text()))errors.push(e.text());});
    await fp.goto(url); await fp.waitForFunction(()=>Avatar.root&&Game.renderer);
    const result=await fp.evaluate(()=>{
      Settings.preset('High'); Game.running=Game.ready=Game.paused=true; Sky.time=6000;
      Game.camera.position.set(0,81.62,0); Game.camera.rotation.set(0,0,0);
      const geometry=Entities.itemGeometry('stone',0,81,-3);
      const terrain=new THREE.Mesh(geometry,Mesher.material), water=new THREE.Mesh(geometry.clone(),Mesher.waterMaterial);
      terrain.position.set(0,81.3,-3); terrain.scale.setScalar(4); terrain.layers.enable(1);
      water.position.set(1,81.3,-3); water.scale.setScalar(4); Game.scene.add(terrain,water);
      Sky.update(0,Game.camera,Game.scene); Graphics.render(0.2);
      const gl=Game.renderer.getContext();
      return {webgl2:Game.renderer.capabilities.isWebGL2,programs:Game.renderer.info.programs.length,errors:gl.getError(),shadow:Graphics.shadowTarget.width,post:!!Graphics.postTarget};
    });
    assert.equal(result.webgl2,false); assert.ok(result.programs>=4); assert.equal(result.errors,0); assert.equal(result.shadow,512); assert.equal(result.post,true);
    await fallback.close();
  });
  assert.deepEqual(errors,[]);
});
