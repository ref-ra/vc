// Release smoke: real file:// launch, no HTTP(S), scoped code and template copies.
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url'),Zip=require('jszip');
const {chromium}=require('playwright-core'),m=require('@sparticuz/chromium'),binary=m.default||m;
(async()=>{
 const browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args,headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1100,height:900},hasTouch:true}),errors=[],network=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(/Shader Error|VALIDATE_STATUS/.test(e.text()))errors.push(e.text());});
  for(const scheme of ['http','https'])await page.route(scheme+'://**',r=>{network.push(r.request().url());r.abort();});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../releases/voxelcraft-offline.html')).href);await page.waitForFunction(()=>ModPackages.ready&&Worlds.ready&&Avatar.root);
  const z=new Zip();z.file('mod.json',JSON.stringify({format:'voxelcraft-mod',formatVersion:1,id:'offline',name:'Offline map verification',version:'1.0.0',engine:'^1.0.0',permissions:['systems']}));
  z.file('main.js','exports.activate=ctx=>{window.offlineRuns=(window.offlineRuns||0)+1;ctx.systems.register("offline:state",{value:41},{save:s=>s.value,load:(d,s)=>s.value=d});};');
  await page.locator('#launcher-packs').click();await page.locator('#pack-tab-imported').click();await page.locator('#pack-import-mods').click();await page.locator('#mods-file').setInputFiles({name:'offline.zip',mimeType:'application/zip',buffer:await z.generateAsync({type:'nodebuffer'})});await page.waitForFunction(()=>!ModUI.busy);
  assert.equal(await page.evaluate(()=>window.offlineRuns||0),0);await page.locator('#mods-close').click();await page.locator('#launcher-pack-back').click();await page.locator('#worlds-new').click();await page.locator('#world-type').selectOption('flat');await page.locator('#rd-input').fill('2');await page.locator('#world-mod-coordinates').check();await page.locator('#world-mod-add').click();
  await page.locator('[data-mod-id="offline"]').getByRole('button',{name:'Review & add to world'}).click();await page.waitForFunction(()=>!ModUI.busy);await page.locator('#mods-confirm-trust').check();await page.locator('#mods-approve').click();await page.waitForFunction(()=>!ModUI.busy);assert.equal(await page.evaluate(()=>window.offlineRuns||0),0);await page.locator('#mods-close').click();await page.locator('#btn-play').click();await page.waitForFunction(()=>Game.ready,null,{timeout:120000});
  const result=await page.evaluate(async()=>{
   Game.pause();VoxelRuntime.systems['offline:state'].value=42;const original=Game.worldInfo.id,data=Save.serialize();Save.validate(data);const scoped=!!VoxelRuntime.mods.records.has('offline')&&BuiltinPacks.coordinates;
   const {blob,missing}=await WorldPacks.bundle(data),imported=await WorldPacks.importFile(new File([blob],'offline-map.zip')),id=WorldPacks.templates.at(-1).id;
   const copy=await WorldPacks.createTemplate(id),second=await WorldPacks.createTemplate(id),copied=!!copy&&!!second&&copy!==second&&copy!==original;
   const template=(await WorldPacks.templateGet(id)).data.runtime.systems.find(s=>s.id==='offline:state').data===42;
   const loaded=await Worlds.play(copy);return {scoped,imported,copied,template,loaded,complete:missing.length===0,copy};
  });
  await page.waitForFunction(()=>Game.ready,null,{timeout:120000});
  const restored=await page.evaluate(()=>{Game.pause();return VoxelRuntime.systems['offline:state'].value===42&&BuiltinPacks.coordinates&&Game.worldInfo.modProfile.mods[0].id==='offline';});
  await page.evaluate(()=>{Game.pause();VoxelRuntime.systems['offline:state'].value=99;});await page.locator('#btn-load').click();await page.waitForFunction(()=>Game.ready&&VoxelRuntime.systems['offline:state']?.value===42,null,{timeout:120000});
  const reloaded=await page.evaluate(()=>VoxelRuntime.systems['offline:state'].value===42);
  await page.evaluate(async()=>{await Save.save(true);Game.stop();WorldPacks.newWorld();});await page.locator('#btn-play').click();await page.waitForFunction(()=>Game.ready,null,{timeout:120000});
  const final=await page.evaluate(()=>{Game.pause();Graphics.render(.016);const independent=VoxelRuntime.mods.records.size===0&&!BuiltinPacks.coordinates,gl=Game.renderer.getContext().getError();Game.running=false;EngineWorkers.shutdown();return {independent,gl};});
  for(const key of ['scoped','imported','copied','template','loaded','complete'])assert.equal(result[key],true,key);assert.equal(restored,true);assert.equal(reloaded,true);assert.equal(final.independent,true);assert.equal(final.gl,0);assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log(JSON.stringify({result,restored,reloaded,...final,errors,network}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
