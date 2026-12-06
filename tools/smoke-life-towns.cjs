// Optional release verification. Requires the same dev-only Chromium packages as tests/.
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core'),m=require('@sparticuz/chromium'),binary=m.default||m;
(async()=>{
 const browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args,headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1100,height:760},hasTouch:true}),errors=[],network=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(/Shader Error|VALIDATE_STATUS/.test(e.text()))errors.push(e.text());});
  for(const scheme of ['http','https'])await page.route(scheme+'://**',r=>{network.push(r.request().url());r.abort();});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../releases/voxelcraft-offline.html')).href);
  await page.waitForFunction(()=>ModPackages.ready&&Avatar.root);
  await page.locator('#worlds-new').click();await page.locator('#world-type').selectOption('flat');await page.locator('#rd-input').fill('2');await page.locator('#seed-input').fill('life-test');await page.locator('#btn-play').click();
  await page.waitForFunction(()=>Game.ready,null,{timeout:120000});
  const result=await page.evaluate(async()=>{
   Game.loop=()=>{};Game.paused=false;TouchControls.enabled=true;Input.reset();Settings.preset('Low');
   Chat.command('/tp structure life_town');const travel=await Survey.pending,site=LifeSites.locate('life_town');
   // Warm the full footprint beyond Survey's immediate landing neighborhood.
   const plan=LifeSites.plan(site);for(const blocks of plan.chunks.values()){
    const p=blocks[0],cx=p.x>>4,cz=p.z>>4;let c=world.getChunk(cx,cz);if(!c){c=new Chunk(cx,cz);world.chunks.set(c.key,c);Terrain.generateChunk(c);}c.state=CH_LIT;
   }
   LifeTowns.scan=0;LifeTowns.update(.1);const town=LifeTowns.towns.get(site.id),actors=LifeTowns.actors(site.id),residents=actors.some(o=>o.kind==='golem')&&actors.some(o=>o.kind==='trader');
   const marker=world.getTile(site.x-2,site.y,site.z-3)?.lifeSite===site.id;
   if(!BuiltinPacks.coordinates)BuiltinPacks.toggle('coordinates');HUD.update(1);BuiltinPacks.update(1);LifeTowns.hud();
   const coordinates=!$('coordinate-hud').hidden&&$('coordinate-hud').textContent.includes('XYZ')&&!$('world-coordinates');
   LifeTowns.change(site.id,44,'offline defense verification');const title=LifeTowns.title()==='Heroic Knight';
   const key='offline.rager',home={x:player.x+2,y:player.y,z:player.z};
   const mount=VoxelRuntime.objects.spawn('engine:LifeActor',{...home,key,kind:'rager',town:'',home,personality:Personality.create(key,'friendly'),naturalFriendly:true,tamed:true,trust:4});
   const ownership=RagerMount.owns(mount)&&mount.serialize().ownerId===LifeTowns.playerId;
   const event=WorldEventDirector.start(site.id,'bandit_raid');const data=Save.serialize();Save.validate(data);const stored=await Save.save(true),owner=LifeTowns.playerId;
   Game.start(String(data.seed),data);Game.ready=true;Game.paused=false;
   const restored=LifeTowns.playerId===owner&&LifeTowns.title()==='Heroic Knight'&&LifeTowns.towns.get(site.id).event.phase==='detection'&&LifeCombat.list().some(o=>o.key===key&&RagerMount.owns(o));
   Graphics.render(.016);const gl=Game.renderer.getContext().getError();
   Game.running=false;EngineWorkers.shutdown();return {travel,marker,residents,coordinates,title,ownership,event,stored,restored,gl};
  });
  for(const [key,value]of Object.entries(result))assert.equal(value,key==='gl'?0:true,key);
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log(JSON.stringify({result,errors,network}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
