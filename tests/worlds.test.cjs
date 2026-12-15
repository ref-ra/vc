const {test}=require('node:test'),assert=require('node:assert/strict');
const {createServer}=require('node:http'),{readFileSync,mkdirSync}=require('node:fs'),{join}=require('node:path');
const {chromium}=require('playwright-core'),mod=require('@sparticuz/chromium'),binary=mod.default||mod;
test('world library, UI and native Nether',{timeout:240000},async t=>{
  const html=readFileSync(join(__dirname,'../index.html'),'utf8'),server=createServer((req,res)=>{if(req.url==='/resourcepack.zip'){res.writeHead(404);res.end();return;}res.setHeader('Content-Type','text/html');res.end(html);});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||await binary.executablePath(),args:binary.args.filter(a=>a!=='--disable-web-security'),headless:true});t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:1100,height:900},hasTouch:true,acceptDownloads:true});
  await context.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/Shader Error|VALIDATE_STATUS/.test(m.text()))errors.push(m.text());});
  const url=`http://127.0.0.1:${server.address().port}`;await page.goto(url);await page.waitForFunction(()=>Avatar.root&&Worlds.ready);await page.evaluate(()=>Worlds.ready);
  let flatId,infiniteId;
  await t.test('create named flat world through UI; actual worker terrain is flat and saved atomically',async()=>{
    await page.locator('#worlds-new').click();
    await page.locator('#world-name').fill('Green notebook');await page.locator('#world-type').selectOption('flat');await page.locator('#seed-input').fill('flat-world');await page.locator('#mode-select').selectOption('creative');await page.locator('#rd-input').fill('2');await page.locator('#btn-play').click();await page.waitForFunction(()=>Game.ready,null,{timeout:90000});
    const r=await page.evaluate(async()=>{Game.pause();world.setBlock(4,64,4,B.gold_block);const pig=Mobs.spawnMob('pig',3.5,64,3.5);pig.health=6;const info={...Game.worldInfo};const okay=await Save.save(true);return {info,okay,height:world.getHeight(8,8),grass:world.getBlock(8,63,8)===B.grass_block,bedrock:world.getBlock(8,0,8)===B.bedrock,edits:world.getBlock(4,64,4)===B.gold_block};});
    assert.equal(r.info.name,'Green notebook');assert.equal(r.info.type,'flat');assert.equal(r.height,64);for(const k of ['okay','grass','bedrock','edits'])assert.equal(r[k],true,JSON.stringify(r));flatId=r.info.id;
    await page.locator('#btn-newworld').click();await page.waitForFunction(()=>!Game.running);await page.locator(`[data-world-id="${flatId}"]`).waitFor();
  });
  await t.test('second infinite world stays separate; rename/search/export; loading restores original edits and native mob',async()=>{
    await page.locator('#worlds-new').click();await page.locator('#world-name').fill('Mountain journal');await page.locator('#world-type').selectOption('infinite');await page.locator('#seed-input').fill('mountain-world');await page.locator('#rd-input').fill('2');await page.locator('#btn-play').click();await page.waitForFunction(()=>Game.ready,null,{timeout:90000});
    infiniteId=await page.evaluate(async()=>{Game.pause();await Save.save(true);return Game.worldInfo.id;});assert.notEqual(infiniteId,flatId);await page.locator('#btn-newworld').click();await page.waitForFunction(()=>!Game.running);
    const card=page.locator(`[data-world-id="${flatId}"]`);await card.getByRole('button',{name:'Rename',exact:true}).click();await page.locator('#world-rename').fill('<b>Meadow</b>');await page.locator('#world-confirm-ok').click();await page.waitForFunction(()=>document.getElementById('world-confirm').classList.contains('hidden'));
    assert.equal(await card.locator('h3').innerText(),'<b>Meadow</b>');assert.equal(await card.locator('h3 b').count(),0);
    await page.locator('#worlds-search').fill('Meadow');assert.equal(await page.locator('.world-card').count(),1);await page.locator('#worlds-search').fill('');
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator(`[data-world-id="${flatId}"]`).getByRole('button',{name:'Export',exact:true}).click()]);assert.equal(download.suggestedFilename(),'voxelcraft-map.zip');
    await page.locator(`[data-world-id="${flatId}"]`).getByRole('button',{name:'Play',exact:true}).click();await page.waitForFunction(()=>Game.ready,null,{timeout:90000});
    assert.equal(await page.evaluate(()=>{Game.pause();return Game.worldInfo.name==='<b>Meadow</b>'&&world.getBlock(4,64,4)===B.gold_block&&Mobs.list.some(m=>m.type==='pig'&&m.health===6);}),true);
  });
  await t.test('real flint and steel activates both frame orientations; invalid/broken frames are rejected',async()=>{
    const r=await page.evaluate(()=>{
      window.frame=(x,y,z,axis='x')=>{const p={x,y,z,w:2,h:3,axis,dim:VoxelRuntime.dimensions.active};for(let u=-1;u<=2;u++)for(let v=-1;v<=3;v++){const cell=Nether.cell(p,u,v);world.setBlock(...cell,u===-1||u===2||v===-1||v===3?B.obsidian:AIR,0,SET_NO_NOTIFY);}return p;};
      frame(6,64,0);frame(11,64,6,'z');Game.mode='survival';player.inventory[0]={name:'flint_and_steel',count:1};player.hotbar=0;
      const fn=Items.get('flint_and_steel').onUse,one=fn({x:6,y:63,z:0,face:FACE_PY}),two=fn({x:11,y:63,z:6,face:FACE_PY});
      const count=Nether.data.portals.length,dur=Player.held().dur,invalid=!Nether.ignite(15,64,15);world.setBlock(5,65,0,AIR);Game.paused=false;Nether.checkTimer=0;Nether.update(.1);Game.paused=true;const broken=Nether.data.portals.length===count-1;
      frame(6,64,0);Nether.ignite(6,64,0);Game.mode='creative';return {one,two,count,dur,invalid,broken,visuals:Nether.visuals.length};
    });assert.equal(r.one,true);assert.equal(r.two,true);assert.equal(r.count,2);assert.equal(r.dur,2);assert.equal(r.invalid,true);assert.equal(r.broken,true);assert.equal(r.visuals,2);
  });
  await t.test('walk/dwell portal travel, real Nether worker terrain/return frame, saved edits and safe Earth return',async()=>{
    await page.evaluate(()=>{Game.resume();Object.assign(player,{x:6.5,y:64,z:2.5,vx:0,vy:0,vz:0});Nether.update(3.1);player.z=.5;for(let i=0;i<8&&Game.ready;i++)Nether.update(.05);});
    await page.waitForFunction(()=>Game.ready&&Nether.active(),null,{timeout:90000});
    const r=await page.evaluate(()=>{Game.pause();Sky.update(0,Game.camera,Game.scene);world.setBlock(5,50,5,B.diamond_block);const roof=world.getBlock(0,127,0)===B.bedrock,ground=world.getBlock(7,49,7)===B.netherrack,portal=Nether.data.portals.find(p=>p.dim==='engine:nether');window.netherWorldId=Game.worldInfo.id;return {roof,ground,portal:!!portal&&Nether.valid(portal),fog:Game.scene.fog.color.getHex(),sky:!Sky.group.visible,worldType:Game.worldInfo.type};});
    mkdirSync(join(__dirname,'../.cache'),{recursive:true});await page.evaluate(()=>{$('pause').classList.add('hidden');Game.camera.position.set(.5,51.62,7);Game.camera.rotation.set(-.08,0,0);Graphics.render(.016);});await page.screenshot({path:join(__dirname,'../.cache/native-nether.png')});
    for(const k of ['roof','ground','portal','sky'])assert.equal(r[k],true,JSON.stringify(r));assert.equal(r.worldType,'flat');
    await page.evaluate(async()=>{Game.pause();await Save.save(true);window.netherSave=Save.serialize();Save.validate(netherSave);Game.start(Game.seed,netherSave);});await page.waitForFunction(()=>Game.ready&&Nether.active(),null,{timeout:90000});
    assert.equal(await page.evaluate(()=>{Game.pause();return world.getBlock(5,50,5)===B.diamond_block&&Game.worldInfo.id===netherWorldId;}),true);
    await page.locator('#nether-return').click();await page.waitForFunction(()=>Game.ready&&!Nether.active(),null,{timeout:90000});
    const back=await page.evaluate(()=>{Game.pause();Sky.update(0,Game.camera,Game.scene);return world.getBlock(4,64,4)===B.gold_block&&Game.worldInfo.id===netherWorldId&&Terrain.worldType==='flat'&&Sky.group.visible&&VoxelRuntime.dimensions.records.has('engine:nether');});assert.equal(back,true);
  });
  await t.test('native mobs follow food, cannot melee through walls, and remain saved as native entities',async()=>{
    const r=await page.evaluate(()=>{
      Mobs.clear();Game.mode='survival';Game.paused=false;Object.assign(player,{x:2.5,y:64,z:8.5,dead:false});player.inventory[0]={name:'wheat',count:3};const cow=Mobs.spawnMob('cow',6.5,64,8.5);Mobs.tick();const follow=cow.state==='follow'&&cow.moveX<0;
      const zombie=Mobs.spawnMob('zombie',2.5,64,10);world.setBlock(2,64,9,B.stone);world.setBlock(2,65,9,B.stone);player.damageTimer=0;const hp=player.health;Mobs.tick();const wall=player.health===hp;Game.paused=true;return {follow,wall,saved:Mobs.snapshot().length===2};
    });assert.deepEqual(r,{follow:true,wall:true,saved:true});
  });
  await t.test('flat/Nether no-worker parity, malformed data rejection and import-as-copy semantics',async()=>{
    const r=await page.evaluate(async()=>{
      Game.pause();const p={seed:'parity',worldType:'flat',cx:2,cz:-3},job={cooperate:async()=>{},check:()=>{}};
      const sync=await terrainJob(p,job),worker=await WorkerIntegration.storage('world.generate',p);
      const np={seed:'parity:nether',cx:3,cz:3},ns=await netherTerrainJob(np,job),nw=await WorkerIntegration.storage('engine.nether',np);
      const parity=sync.blocks.every((n,i)=>n===worker.blocks[i])&&ns.blocks.every((n,i)=>n===nw.blocks[i]);
      const data=Save.serialize();let rejected=0;for(const change of [d=>d.worldInfo=null,d=>d.worldInfo.type='bad',d=>d.nether.portals=[{x:0,y:0,z:0,w:2,h:3}],d=>d.mobs=[{type:'zombie',x:Infinity,y:60,z:0,health:2}]]){const d=structuredClone(data);change(d);try{Save.validate(d);}catch{rejected++;}}try{Save.validate(null);}catch{rejected++;}
      window.importOriginal=data.worldInfo.id;window.importRaw=JSON.stringify(data);return {parity,rejected};
    });assert.deepEqual(r,{parity:true,rejected:5});
    const raw=await page.evaluate(()=>importRaw);await page.locator('#import-file').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(raw)});await page.waitForFunction(()=>WorldPacks.templates.length===1,null,{timeout:60000});const copy=await page.evaluate(()=>WorldPacks.createTemplate(WorldPacks.templates[0].id));assert.equal(await page.evaluate(id=>Worlds.play(id),copy),true);await page.waitForFunction(()=>Game.ready,null,{timeout:90000});
    assert.equal(await page.evaluate(()=>Worlds.items.length===3&&Worlds.items.some(w=>w.id===importOriginal)),true);
    await page.evaluate(async()=>{await Save.save(true);Game.stop();});
    // Remove only the copy; keep both originals for the reload/deletion test.
    await page.evaluate(()=>{const id=Game.worldInfo.id;Worlds.confirm(id,true,document.getElementById('worlds-new'));});await page.locator('#world-confirm-ok').click();await page.waitForFunction(()=>Worlds.items.length===2);
  });
  await t.test('legacy migration and explicit session library when IndexedDB/Workers are unavailable',async()=>{
    const legacy=await page.evaluate(()=>{const d=Save.serialize();delete d.worldInfo;delete d.runtime;delete d.nether;delete d.mobs;return JSON.stringify(d);});
    const isolated=await browser.newContext({viewport:{width:390,height:844}});await isolated.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
    await isolated.addInitScript(raw=>{localStorage.setItem('voxelcraft_save_v1',raw);Object.defineProperty(window,'indexedDB',{get(){throw Error('Storage denied');}});Object.defineProperty(window,'Worker',{value:undefined});},legacy);
    const p=await isolated.newPage();await p.goto(url);await p.waitForFunction(()=>Avatar.root&&Worlds.ready);await p.evaluate(()=>Worlds.ready);
    assert.equal(await p.locator('.world-card').count(),1);assert.match(await p.locator('#worlds-status').innerText(),/unavailable|session/i);
    const r=await p.evaluate(()=>({id:Worlds.items[0].id,db:Worlds.db,fallback:typeof Worker==='undefined',raw:!!localStorage.getItem(Save.KEY)}));assert.deepEqual(r,{id:'legacy-world',db:null,fallback:true,raw:true});
    await p.evaluate(()=>EngineWorkers.shutdown());await isolated.close();
  });
  await t.test('world library survives reload, deletion requires confirmation, reduced motion/UI audio and mobile layout',async()=>{
    await page.evaluate(async()=>{if(Game.running){await Save.save(true);Game.stop();}});await page.reload();await page.waitForFunction(()=>Avatar.root&&Worlds.ready);await page.evaluate(()=>Worlds.ready);
    assert.equal(await page.locator('.world-card').count(),2);
    const card=page.locator(`[data-world-id="${infiniteId}"]`);await card.getByRole('button',{name:'Delete',exact:true}).click();await page.locator('#world-confirm-cancel').click();assert.equal(await card.count(),1);await card.getByRole('button',{name:'Delete',exact:true}).click();await page.locator('#world-confirm-ok').click();await page.waitForFunction(()=>Worlds.items.length===1);
    for(const size of [{width:360,height:740},{width:740,height:360},{width:1100,height:900}]){await page.setViewportSize(size);await page.evaluate(()=>Viewport.update());const b=await page.locator('#start>.panel').boundingBox();assert.ok(b.x>=-1&&b.x+b.width<=size.width+1,JSON.stringify({b,size}));}
    await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('#start>.panel').evaluate(el=>getComputedStyle(el).animationName),'none');
    const audio=await page.evaluate(()=>{AudioSystem.unlock();Settings.value.uiSounds=false;const n=AudioSystem.voices.size;AudioSystem.play('ui');return AudioSystem.voices.size===n;});assert.equal(audio,true);
    mkdirSync(join(__dirname,'../.cache'),{recursive:true});await page.screenshot({path:join(__dirname,'../.cache/worlds-hub.png')});assert.deepEqual(errors,[]);
  });
});
