const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright-core');
const mod=require('@sparticuz/chromium'),binary=mod.default||mod;

test('TACZ ZIP imports, animates, shoots, reloads and cleans up',{timeout:240000},async t=>{
  execFileSync('node',['tools/build-tacz-mod.cjs']);
  const html=readFileSync(join(__dirname,'../index.html'));
  const server=createServer((req,res)=>{if(req.url==='/resourcepack.zip'){res.writeHead(404);res.end();return;}res.setHeader('Content-Type','text/html');res.end(html);});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||await binary.executablePath(),args:binary.args.filter(a=>a!=='--disable-web-security'),headless:true});t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:1000,height:760},hasTouch:true});await context.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript'}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(`http://127.0.0.1:${server.address().port}`);await page.waitForFunction(()=>window.VoxelRuntime&&ModPackages.ready&&Avatar.root);t.after(async()=>{if(!page.isClosed())await page.evaluate(()=>EngineWorkers.shutdown()).catch(()=>{});});
  await page.locator('#btn-title-mods').click();await page.locator('#mods-file').setInputFiles(join(__dirname,'../tacz-voxelcraft-1.0.1.zip'));await page.waitForFunction(()=>!ModUI.busy);await page.locator('[data-mod-id="tacz_port"]').getByRole('button',{name:'Review & enable'}).click();await page.waitForFunction(()=>!ModUI.busy);await page.locator('#mods-confirm-trust').check();await page.locator('#mods-approve').click();await page.waitForFunction(()=>!ModUI.busy);
  assert.equal(await page.evaluate(()=>VoxelRuntime.mods.records.get('tacz_port')?.status),'active');
  await page.waitForFunction(()=>VoxelRuntime.systems['tacz_port:armory'].models.every(m=>m.texture.image?.width>0));
  assert.equal(await page.evaluate(()=>VoxelRuntime.mods.records.get('tacz_port').version),'1.0.1');
  await page.locator('#mods-close').click();
  const result=await page.evaluate(()=>{
    window.armory=VoxelRuntime.systems['tacz_port:armory'];Game.start('tacz-test');Game.paused=true;Game.running=false;
    for(let cx=-2;cx<=2;cx++)for(let cz=-2;cz<=2;cz++){const c=new Chunk(cx,cz);c.state=CH_LIT;c.height.fill(70);for(let x=0;x<16;x++)for(let z=0;z<16;z++)c.blocks[bidx(x,69,z)]=B.stone;world.chunks.set(c.key,c);}world.lastChunk=null;Object.assign(player,{x:8,y:70,z:8,yaw:0,pitch:0,vx:0,vy:0,vz:0});Game.running=true;Game.ready=true;Game.paused=false;
    const w=armory,s=w.state,meshes=w.models.map(m=>{let n=0;m.root.traverse(o=>{if(o.isMesh)n++;});return n;});w.toggle();w.update(1);
    const mob=Mobs.spawnMob('zombie',8,70,4),health=mob.health;const fired=w.fire(),hurt=mob.health<health,rate=!w.fire();w.update(1);const firstAmmo=s.ammo[0];w.reload();const blocked=!w.fire();w.update(3);const reloaded=s.ammo[0]===7;
    w.cycle();w.update(1);const rifle=s.weapon===1&&w.fire();const bolt=w.models[1].nodes.bolt;w.update(.0333);w.present();const boltMoved=bolt.position.distanceTo(bolt.userData.basePos)>1;w.update(1);w.cycle();w.update(1);const shotgun=s.weapon===2&&w.fire();w.update(1.04);const pump=s.animation==='fp.pump';w.update(.25);w.present();const pumpMoved=w.models[2].nodes.slide2.position.distanceTo(w.models[2].nodes.slide2.userData.basePos)>0.01;w.update(1);
    w.reload();w.present();w.update(.4);w.present();const reloadMoved=Math.abs(w.models[2].nodes.rot.rotation.z-w.models[2].nodes.rot.userData.baseRot.z)>.1;
    Game.paused=true;const paused=!w.fire();Mobs.remove(mob);return {meshes,fired,hurt,rate,firstAmmo,blocked,reloaded,rifle,boltMoved,shotgun,pump,pumpMoved,reloadMoved,paused};
  });
  assert.ok(result.meshes.every(n=>n>100),JSON.stringify(result));assert.equal(result.firstAmmo,6);for(const k of ['fired','hurt','rate','blocked','reloaded','rifle','boltMoved','shotgun','pump','pumpMoved','reloadMoved','paused'])assert.equal(result[k],true,k+JSON.stringify(result));
  const cleanup=await page.evaluate(async()=>{const holder=armory.holder;await VoxelRuntime.mods.unload('tacz_port');return {removed:!holder.parent,ui:!document.querySelector('[data-runtime-owner="tacz_port"]'),system:!VoxelRuntime.systems['tacz_port:armory']};});assert.deepEqual(cleanup,{removed:true,ui:true,system:true});assert.deepEqual(errors,[]);
});
