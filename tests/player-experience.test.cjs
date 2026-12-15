const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{createServer}=require('node:http');
const {chromium}=require('playwright-core'),mod=require('@sparticuz/chromium'),binary=mod.default||mod;

test('Fieldcraft: native recipes, readable actions, inventory input and save trust',{timeout:180000},async t=>{
 const server=createServer((req,res)=>{if(req.url!=='/'){res.writeHead(404);res.end();return;}res.end(fs.readFileSync(path.join(__dirname,'../index.html')));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args,headless:true});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1000,height:800},hasTouch:true}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/Shader Error|VALIDATE_STATUS/.test(m.text()))errors.push(m.text());});
 await page.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>ModPackages.ready&&Avatar.root);
 await page.evaluate(()=>{
  Game.loop=()=>{};Settings.setDistance(2);Game.start('fieldcraft-quality',null,{type:'flat',rules:{structures:false,hostiles:false}});
  Game.ready=true;Game.running=true;Game.paused=false;TouchControls.enabled=true;
  for(const id of ['start','loading','pause'])document.getElementById(id).classList.add('hidden');
  const c=new Chunk(0,0);c.state=CH_LIT;c.sky.fill(15);c.height.fill(70);c.blocks[bidx(2,70,2)]=B.stone;world.chunks.set(c.key,c);world.lastChunk=null;
  Player.reset([.5,70,.5]);window.resetFieldInventory=()=>{if(Screens.isOpen())Screens.close();player.inventory.fill(null);Screens.craft2.fill(null);Screens.craft9.fill(null);Screens.cursor=null;PlayerExperience.reset();Game.paused=false;Game.mode='survival';Input.reset();};
  resetFieldInventory();
 });
 await t.test('read-only guide is complete and all displayed layouts match the actual native recipe matcher',async()=>{
  const r=await page.evaluate(()=>{
   CraftingGuide.rebuild();const failures=[];
   for(const r of CraftingGuide.entries){if(r.kind==='smelting')continue;const w=r.w||3,h=r.h||3,cells=r.cells||[...r.specs,...Array(9-r.specs.length).fill(null)],grid=cells.map(spec=>spec?{name:CraftingGuide.names(spec)[0],count:1}:null),match=Recipes.match(grid,w,h);if(!match||match.item!==r.result||match.count!==r.count)failures.push(r.result);}
   const before=JSON.stringify(Save.serialize());Screens.open('inventory');const lazy=document.querySelectorAll('.recipe-choice').length===0,count=CraftingGuide.entries.length;CraftingGuide.render();const first=document.querySelector('.recipe-choice');document.getElementById('field-guide').open=true;for(let i=0;i<20;i++)CraftingGuide.refresh();const stable=first===document.querySelector('.recipe-choice');Screens.close();return {lazy,stable,count,expected:Recipes.shaped.length+Recipes.shapeless.length+Object.keys(Recipes.smelting).length,failures,same:JSON.stringify(Save.serialize())===before};
  });assert.equal(r.count,r.expected);assert.ok(r.lazy&&r.stable,JSON.stringify(r));assert.ok(r.count>60);assert.deepEqual(r.failures,[]);assert.equal(r.same,true);
 });
 await t.test('ingredient ownership handles shared tags and missing quantities without double-spending',async()=>{
  const r=await page.evaluate(()=>{resetFieldInventory();player.inventory[0]={name:'oak_planks',count:1};const recipe={specs:['tag:planks','oak_planks']},missing=CraftingGuide.availability(recipe);player.inventory[1]={name:'birch_planks',count:1};const enough=CraftingGuide.availability(recipe);return {missing:missing.ready,matched:missing.matched.size,enough:enough.ready,inventory:player.inventory.slice(0,2)};});assert.equal(r.missing,false);assert.equal(r.matched,1);assert.equal(r.enough,true);assert.deepEqual(r.inventory,[{name:'oak_planks',count:1},{name:'birch_planks',count:1}]);
 });
 await t.test('real guide search, recipe selection, station requirement and no-results states work',async()=>{
  await page.evaluate(()=>{resetFieldInventory();Screens.open('inventory');});await page.locator('#field-guide summary').click();await page.getByRole('searchbox',{name:'Search recipes'}).fill('diamond pickaxe');await page.locator('.recipe-choice').click();await assert.equal(await page.locator('#recipe-list button').count(),1);assert.match(await page.locator('#recipe-detail').textContent(),/Crafting table/);assert.match(await page.locator('#recipe-detail').textContent(),/0\/3/);
  await page.locator('#recipe-search').fill('not a recipe xyz');assert.match(await page.locator('#recipe-list').textContent(),/No matching/);await page.locator('#recipe-search').fill('oak planks');await page.locator('#recipe-available').check();assert.equal(await page.locator('#recipe-list button').count(),0);await page.evaluate(()=>{player.inventory[0]={name:'oak_log',count:1};CraftingGuide.render();});assert.equal(await page.locator('#recipe-list button').count(),1);
 });
 await t.test('keyboard slots really craft; guide Escape closes guide first and inventory second without losing items',async()=>{
  await page.locator('#recipe-search').focus();await page.keyboard.press('Escape');assert.equal(await page.locator('#field-guide').getAttribute('open'),null);assert.equal(await page.evaluate(()=>Screens.isOpen()),true);
  await page.evaluate(()=>{Screens.close();resetFieldInventory();player.inventory[0]={name:'oak_log',count:1};Screens.open('inventory');});
  await page.locator('[data-c=inv][data-i="0"]').focus();await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>Screens.cursor.name),'oak_log');
  await page.locator('[data-c=craft2][data-i="0"]').focus();await page.keyboard.press('Space');await page.locator('[data-c=result]').focus();await page.keyboard.press('Enter');
  const r=await page.evaluate(()=>({cursor:Screens.cursor,grid:Screens.craft2[0],receipt:[...PlayerExperience.receipts.values()],visible:!document.getElementById('inventory-feedback').hidden,feedback:document.getElementById('inventory-feedback').textContent}));assert.deepEqual(r.cursor,{name:'oak_planks',count:4});assert.equal(r.grid,null);assert.equal(r.receipt[0].count,4);assert.equal(r.receipt[0].kind,'Crafted');assert.ok(r.visible);assert.match(r.feedback,/Oak Planks.*4/);
  await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>Screens.isOpen()),false);assert.equal(await page.evaluate(()=>Inventory.count(player.inventory,'oak_planks')),4);
 });
 await t.test('arrow navigation, split/place-one and shift quick craft preserve existing transactions',async()=>{
  await page.evaluate(()=>{resetFieldInventory();player.inventory[9]={name:'stone',count:8};Screens.open('inventory');});
  await page.locator('[data-c=inv][data-i="9"]').focus();await page.keyboard.press('ArrowRight');assert.equal(await page.evaluate(()=>document.activeElement.dataset.i),'10');await page.keyboard.press('ArrowDown');assert.equal(await page.evaluate(()=>document.activeElement.dataset.i),'19');
  await page.locator('#touch-split').check();await page.locator('[data-c=inv][data-i="9"]').focus();await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>Screens.cursor.count),4);await page.locator('[data-c=inv][data-i="10"]').focus();await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>player.inventory[10].count),1);
  const r=await page.evaluate(()=>{Screens.close();resetFieldInventory();Screens.open('inventory');Screens.craft2[0]={name:'oak_log',count:5};Screens.refresh();Screens.onSlot('result',0,0,true);return {planks:Inventory.count(player.inventory,'oak_planks'),receipt:[...PlayerExperience.receipts.values()][0].count};});assert.deepEqual(r,{planks:20,receipt:20});
 });
 await t.test('rejected crafting and full-inventory shift craft never emit success feedback',async()=>{
  const r=await page.evaluate(()=>{Screens.close();resetFieldInventory();Screens.open('inventory');Screens.craft2[0]={name:'oak_log',count:2};Screens.refresh();Screens.cursor={name:'diamond',count:1};Screens.onSlot('result',0,0,false);const rejected=PlayerExperience.receipts.size===0;Screens.cursor=null;player.inventory.fill(null);for(let i=0;i<36;i++)player.inventory[i]={name:'stone',count:64};Screens.onSlot('result',0,0,true);return {rejected,empty:PlayerExperience.receipts.size===0,logs:Screens.craft2[0].count};});assert.deepEqual(r,{rejected:true,empty:true,logs:2});
 });
 await t.test('pickups report only items actually accepted; receipts aggregate with bounded memory and expire',async()=>{
  const r=await page.evaluate(()=>{Screens.close();resetFieldInventory();for(let i=0;i<36;i++)player.inventory[i]={name:'stone',count:64};player.inventory[0].count=62;const left=Inventory.addToPlayer({name:'stone',count:5});const count=[...PlayerExperience.receipts.values()][0].count;Inventory.addToPlayer({name:'stone',count:8});const unchanged=[...PlayerExperience.receipts.values()][0].count;for(const name of ['dirt','sand','diamond','coal','iron_ingot'])PlayerExperience.receipt('Collected',name,1);const bounded=PlayerExperience.receipts.size;PlayerExperience.update(3.1);return {left,count,unchanged,bounded,expired:PlayerExperience.receipts.size};});assert.deepEqual(r,{left:3,count:2,unchanged:2,bounded:4,expired:0});
 });
 await t.test('context warns about missing tool tiers, describes interactions, switches touch/desktop and yields to custom dimensions',async()=>{
  const r=await page.evaluate(()=>{resetFieldInventory();Interaction.target={x:2,y:70,z:2};const warning=PlayerExperience.target();player.inventory[0]={name:'wooden_pickaxe',count:1};const ready=PlayerExperience.target();world.setBlock(2,70,2,B.chest);Interaction.target={x:2,y:70,z:2};const touch=PlayerExperience.target();TouchControls.enabled=false;Input.locked=true;const desktop=PlayerExperience.target();Input.locked=false;TouchControls.enabled=true;const old=VoxelRuntime.dimensions.active;VoxelRuntime.dimensions.active='other:dimension';const custom=PlayerExperience.target();VoxelRuntime.dimensions.active=old;Settings.value.contextHints=false;const off=PlayerExperience.target();Settings.value.contextHints=true;return {warning,ready,touch,desktop,custom,off,active:Input.active(),dim:VoxelRuntime.dimensions.active,running:Game.running,readyGame:Game.ready,paused:Game.paused,mods:ModUI.isOpen(),targetRuntime:!!Interaction.targetRuntime};});assert.ok(r.warning&&r.ready&&r.touch&&r.desktop,JSON.stringify(r));assert.match(r.warning.hint,/no drops/);assert.match(r.ready.hint,/Mine/);assert.match(r.touch.hint,/Use.*Open chest/);assert.match(r.desktop.hint,/Right click/);assert.equal(r.custom,null);assert.equal(r.off,null);
 });
 await t.test('gesture-unlocked audio cues use existing capped mixer, throttle overlaps and respect mute',async()=>{
  await page.locator('#hotbar').click({force:true});
  const r=await page.evaluate(async()=>{await AudioSystem.ctx?.resume();const before=AudioSystem.voices.size;AudioSystem.lastReceipt=-Infinity;AudioSystem.play('craft');const one=AudioSystem.voices.size;AudioSystem.play('pickup');const two=AudioSystem.voices.size;const volume=Settings.value.volume;Settings.value.volume=0;AudioSystem.lastReceipt=-Infinity;AudioSystem.play('pickup');const muted=AudioSystem.voices.size;Settings.value.volume=volume;await new Promise(r=>setTimeout(r,180));return {running:AudioSystem.ctx?.state,delta:one-before,throttled:two===one,muted:muted===two,clean:AudioSystem.voices.size<=before};});assert.equal(r.running,'running');assert.equal(r.delta,1);assert.ok(r.throttled&&r.muted&&r.clean,JSON.stringify(r));
 });
 await t.test('serialization exceptions become persistent actionable save failures, not uncaught rejections',async()=>{
  const r=await page.evaluate(async()=>{const original=Save.serialize;Save.serialize=()=>{throw Error('provider snapshot failed');};const saved=await Save.save(true);Save.serialize=original;PlayerExperience.update(8);return {saved,state:PlayerExperience.saveState,text:document.getElementById('save-status').textContent,hidden:document.getElementById('save-status').hidden};});assert.equal(r.saved,false);assert.equal(r.state,'error');assert.match(r.text,/Export map ZIP/);assert.equal(r.hidden,false);
 });
 await t.test('failed writes and cancelled/stale encodes never report a saved world',async()=>{
  const r=await page.evaluate(async()=>{
   const storage=WorkerIntegration.storage,put=Worlds.put;WorkerIntegration.storage=async()=>({b64:'not-persisted',count:0});Worlds.put=async()=>{throw Object.assign(Error('quota'),{name:'QuotaExceededError'});};const failed=await Save.save(true),failure=PlayerExperience.saveState;
   let resolve;WorkerIntegration.storage=()=>new Promise(r=>resolve=r);const pending=Save.save(true);Save.revision++;resolve({b64:'stale',count:0});const stale=await pending,state=PlayerExperience.saveState;WorkerIntegration.storage=storage;Worlds.put=put;return {failed,failure,stale,state};
  });assert.deepEqual(r,{failed:false,failure:'error',stale:false,state:'idle'});
 });
 await t.test('real worker save/load retains old schema and reports success only after persistence',async()=>{
  const r=await page.evaluate(async()=>{resetFieldInventory();player.inventory[0]={name:'diamond',count:3};const saved=await Save.save(true),state=PlayerExperience.saveState;const raw=await Worlds.raw(Game.worldInfo.id);const decoded=await Save.prepareLoad(raw);Save.validate(decoded);return {saved,state,version:decoded.version,diamond:decoded.player.inventory[0],receiptSaved:!!decoded.receipts};});assert.deepEqual(r,{saved:true,state:'saved',version:1,diamond:{name:'diamond',count:3},receiptSaved:false});
 });
 await t.test('a failed provider preserves the prior saved bytes; older completions cannot overwrite newer status',async()=>{
  const r=await page.evaluate(async()=>{
   const id=Game.worldInfo.id,raw=await Worlds.raw(id),serialize=Save.serialize;
   Save.serialize=()=>{throw Error('provider unavailable');};const failed=await Save.save(true);Save.serialize=serialize;
   const same=raw===await Worlds.raw(id),storage=WorkerIntegration.storage,put=Worlds.put,resolvers=[];
   WorkerIntegration.storage=()=>new Promise(resolve=>resolvers.push(resolve));Worlds.put=async()=>{};
   const older=Save.save(true),newer=Save.save(true);
   resolvers[1]({b64:raw,count:0});const newResult=await newer;
   resolvers[0]({b64:'stale-never-written',count:0});const oldResult=await older;
   WorkerIntegration.storage=storage;Worlds.put=put;
   return {failed,same,newResult,oldResult,state:PlayerExperience.saveState};
  });assert.deepEqual(r,{failed:false,same:true,newResult:true,oldResult:false,state:'saved'});
 });
 await t.test('tooltips and focus containment remain inside the actual visual viewport',async()=>{
  await page.setViewportSize({width:390,height:420});await page.evaluate(()=>{resetFieldInventory();Screens.open('inventory');player.inventory[8]={name:'diamond_pickaxe',count:1,dur:20};Screens.refresh();});
  const slot=page.locator('[data-c=inv][data-i="8"]');await slot.focus();
  const box=await page.locator('#tooltip').boundingBox();assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=391&&box.y+box.height<=421,JSON.stringify(box));
  await page.locator('#screen-close').focus();await page.keyboard.press('Shift+Tab');assert.equal(await page.evaluate(()=>document.getElementById('screen-panel').contains(document.activeElement)),true);
  await page.locator('[data-c=inv][data-i="8"]').focus();await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.getElementById('screen-panel').contains(document.activeElement)),true);
 });
 await t.test('guide and inventory fit desktop, portrait, landscape and reduced-height keyboard viewports',async()=>{
  fs.mkdirSync(path.join(__dirname,'../.cache'),{recursive:true});
  for(const [w,h]of [[1000,800],[390,844],[844,390],[390,420]]){
   await page.setViewportSize({width:w,height:h});await page.evaluate(()=>{if(!Screens.isOpen())Screens.open('inventory');document.getElementById('field-guide').open=true;document.getElementById('recipe-search').value='torch';CraftingGuide.render();Viewport.update();});await page.waitForTimeout(300);
   const r=await page.evaluate(()=>{const p=document.getElementById('screen-panel'),b=p.getBoundingClientRect(),s=document.getElementById('recipe-search').getBoundingClientRect();return {left:b.left,top:b.top,right:b.right,bottom:b.bottom,width:innerWidth,height:innerHeight,scroll:p.scrollHeight>p.clientHeight,search:s.width};});assert.ok(r.left>=-1&&r.top>=-1&&r.right<=w+1&&r.bottom<=h+1&&r.search>80,JSON.stringify(r));
   await page.screenshot({path:path.join(__dirname,'../.cache/fieldcraft-'+w+'x'+h+'.png')});
  }
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('#field-guide')).animationName),'none');
 });
 await t.test('preferences persist, debug-off is clean, reset clears transient data and runtime APIs are discoverable',async()=>{
  const r=await page.evaluate(()=>{Screens.close();Settings.value.contextHints=false;Settings.value.actionReceipts=false;Settings.persist();const prefs=JSON.parse(localStorage.getItem(Settings.key));HUD.debug=false;HUD.update(.2);PlayerExperience.receipt('Collected','diamond',1);const disabled=PlayerExperience.receipts.size===0;PlayerExperience.reset();return {hints:prefs.contextHints,receipts:prefs.actionReceipts,disabled,debug:document.getElementById('debug').hidden,count:PlayerExperience.receipts.size,api:VoxelRuntime.systems['engine:PlayerExperience']===PlayerExperience&&VoxelRuntime.systems['engine:CraftingGuide']===CraftingGuide};});assert.deepEqual(r,{hints:false,receipts:false,disabled:true,debug:true,count:0,api:true});assert.deepEqual(errors,[]);
 });
 await page.evaluate(()=>{Game.stop();EngineWorkers.shutdown();});
});
