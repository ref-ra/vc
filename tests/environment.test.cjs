// Environmental integration tests: actual WebGL, world buffers and attachment matrices.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright-core');
const mod=require('@sparticuz/chromium'),binary=mod.default||mod;

test('environment: edit correctness, item models, materials and bounded GPU passes',{timeout:240000},async t=>{
  const html=readFileSync(join(__dirname,'../index.html'),'utf8');
  const server=createServer((req,res)=>{if(req.url==='/resourcepack.zip'){res.writeHead(404);res.end();return;}res.setHeader('Content-Type','text/html');res.end(html);});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||await binary.executablePath(),args:binary.args,headless:true});t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:640,height:360},hasTouch:true});
  await context.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(e.type()==='error'&&/shader|WebGL|THREE\./i.test(e.text()))errors.push(e.text());});
  await page.goto(`http://127.0.0.1:${server.address().port}`);await page.waitForFunction(()=>Environment.actorLight&&Avatar.root);
  await page.evaluate(()=>{
    // Isolated real chunks make expected geometry deterministic. Normal engine
    // tests separately cover streaming seeded terrain and gameplay startup.
    window.makeSite=()=>{
      world.reset('environment-regression');Entities.clear();Mobs.clear();
      Game.running=Game.ready=Game.paused=true;Game.mode='creative';
      // Native meshes must actually be visible to request a refraction pass.
      ChunkManager.pcx=ChunkManager.pcz=0;
      player.x=8;player.y=80;player.z=12;player.hotbar=0;player.yaw=0;player.pitch=0;
      for(let cx=-1;cx<=1;cx++)for(let cz=-1;cz<=1;cz++){
        const c=new Chunk(cx,cz);c.state=CH_LIT;c.sky.fill(15);world.chunks.set(c.key,c);
      }
      world.lastChunk=null;Game.camera.position.set(8,81.62,12);Game.camera.rotation.set(0,0,0);
      for(const c of world.chunks.values())Mesher.buildChunk(c);
    };makeSite();Settings.preset('Low');
  });

  await t.test('rapid opaque/glass/water corner edits flush atomically despite generation starvation',async()=>{
    const r=await page.evaluate(()=>{
      makeSite();
      for(const [x,z]of[[15,15],[16,15],[15,16],[16,16]]){
        world.setBlock(x,80,z,B.stone,0,SET_NO_NOTIFY);
        world.setBlock(x,81,z,B.glass,0,SET_NO_NOTIFY);
        world.setBlock(x,82,z,B.water,0,SET_NO_NOTIFY);
      }
      ChunkManager.flushEdits();
      const chunks=[[0,0],[1,0],[0,1],[1,1]].map(([x,z])=>world.getChunk(x,z));
      const buffers=chunks.every(c=>c.mesh&&c.waterMesh&&c.glassMesh);
      const disposed=[];for(const c of chunks)for(const key of['mesh','waterMesh','glassMesh'])c[key].geometry.addEventListener('dispose',()=>disposed.push(key));
      // Neighbour readiness deliberately fails and pending generation is not serviced.
      world.getChunk(-1,-1).state=CH_GENERATED;
      ChunkManager.genQueue=Array.from({length:100},()=>new Chunk(20,20));ChunkManager.genHead=0;
      Interaction.target={x:15,y:80,z:15};Interaction.breaking={x:15,y:80,z:15,progress:.5};Interaction.highlight.visible=Interaction.crack.visible=true;
      for(const [x,z]of[[15,15],[16,15],[15,16],[16,16]])for(let y=80;y<=82;y++)world.setBlock(x,y,z,AIR,0,SET_NO_NOTIFY);
      // Repeated edits coalesce into one published final state, not intermediate snapshots.
      for(let i=0;i<20;i++){world.setBlock(15,80,15,B.stone,0,SET_NO_NOTIFY);world.setBlock(15,80,15,AIR,0,SET_NO_NOTIFY);}
      const invalidated=!Interaction.target&&!Interaction.breaking&&!Interaction.highlight.visible&&!Interaction.crack.visible;
      const t=performance.now();ChunkManager.flushEdits();const flushMs=performance.now()-t;
      const fresh=chunks.every(c=>c.meshed&&!c.dirty&&c.meshRevision===c.revision&&!c.mesh&&!c.waterMesh&&!c.glassMesh);
      const collision=Physics.collectBoxes(14,79,14,18,84,18).length===0;
      const ray=Interaction.raycast(15.5,84,15.5,0,-1,0,6)===null;
      ChunkManager.genQueue=[];ChunkManager.genHead=0;
      return{buffers,invalidated,fresh,collision,ray,disposed:disposed.length,queued:ChunkManager.urgent.size,flushMs};
    });
    for(const k of['buffers','invalidated','fresh','collision','ray'])assert.equal(r[k],true,k);
    assert.equal(r.disposed,12);assert.equal(r.queued,0);assert.ok(Number.isFinite(r.flushMs));
    t.diagnostic(`Four edited chunks flushed in ${r.flushMs.toFixed(1)} ms (software test; not phone FPS).`);
  });

  await t.test('stale chunk revisions, world epochs and replaced chunk identities cannot publish',async()=>{
    const r=await page.evaluate(()=>{
      makeSite();const c=world.getChunk(0,0),token={revision:c.revision,epoch:world.epoch};let disposed=0;
      const reject=tok=>{const g=new THREE.BoxGeometry();g.addEventListener('dispose',()=>disposed++);return Mesher.publish(c,tok,g,null,null)===false;};
      ChunkManager.invalidate(c);const revision=reject(token),epoch=reject({revision:c.revision,epoch:world.epoch-1});
      world.chunks.set(c.key,new Chunk(0,0));const identity=reject({revision:c.revision,epoch:world.epoch});
      world.chunks.set(c.key,c);makeSite();return{revision,epoch,identity,disposed};
    });assert.deepEqual(r,{revision:true,epoch:true,identity:true,disposed:3});
  });

  await t.test('all registered item categories use finite full-tile geometry and compatible hand transforms',async()=>{
    const r=await page.evaluate(()=>{
      const bad=[],tools=new Set();let count=0;
      for(const item of Items.list){
        const g=Entities.itemGeometry(item.name,8,81,8),pos=g.getAttribute('position'),uv=g.getAttribute('uv');
        if(!pos||!Array.from(pos.array).every(Number.isFinite)||!g.index)bad.push(item.name+':geometry');
        const def=item.block!==null?Blocks.byId[item.block]:null;
        if(!def||def.icon!=='cube'&&def.model!=='torch'){
          const u=Array.from(uv.array);if(Math.min(...u)>.01||Math.max(...u)<.99)bad.push(item.name+':cropped');
          if(pos.count<=8)bad.push(item.name+':missing silhouette sides');
        }
        if(def&&def.model==='cube'){
          const u=Array.from(uv.array);if(Math.min(...u)!==0||Math.max(...u)!==1)bad.push(item.name+':cube UV');
        }
        for(const third of[false,true]){const mesh=new THREE.Mesh(g,Mesher.material);ItemModels.attach(mesh,item,third);if(![...mesh.position.toArray(),...mesh.rotation.toArray().slice(0,3),...mesh.scale.toArray()].every(Number.isFinite))bad.push(item.name+':transform');}
        if(item.tool)tools.add(item.tool.kind);g.dispose();count++;
      }
      return{bad,count,tools:[...tools].sort(),maskCount:ItemModels.masks.size};
    });assert.deepEqual(r.bad,[]);assert.ok(r.count>=155);assert.deepEqual(r.tools,['air_canister','axe','bow','fishing_rod','hoe','igniter','pickaxe','shears','shield','shovel','sword']);assert.ok(r.maskCount>30);
  });

  await t.test('wind attributes are anchored, packed and absent from item collision geometry; wetness respects roofs',async()=>{
    const r=await page.evaluate(()=>{
      makeSite();
      world.setBlock(5,80,5,B.short_grass,0,SET_NO_NOTIFY);world.setBlock(7,80,5,B.oak_leaves,0,SET_NO_NOTIFY);
      world.setBlock(9,80,5,B.stone,0,SET_NO_NOTIFY);world.setBlock(11,80,5,B.stone,0,SET_NO_NOTIFY);world.setBlock(11,83,5,B.stone,0,SET_NO_NOTIFY);
      ChunkManager.flushEdits();const g=world.getChunk(0,0).mesh.geometry,p=g.getAttribute('position'),s=g.getAttribute('surface');
      let base=0,tips=0,leaves=0,exposed=0,sheltered=0;
      for(let i=0;i<p.count;i++){
        if(s.getX(i)>120&&s.getX(i)<140){if(p.getY(i)===80&&s.getY(i)===0)base++;if(p.getY(i)>80&&s.getY(i)>0)tips++;}
        if(s.getX(i)>250)leaves++;
        if(p.getY(i)===81&&p.getX(i)>=9&&p.getX(i)<=10&&s.getZ(i)>.5)exposed++;
        if(p.getY(i)===81&&p.getX(i)>=11&&p.getX(i)<=12&&s.getZ(i)===0)sheltered++;
      }
      const item=Entities.itemGeometry('oak_leaves',8,81,8),noItemWind=Array.from(item.getAttribute('surface').array).filter((v,i)=>i%4===0).every(v=>v===0);item.dispose();
      return{base,tips,leaves,exposed,sheltered,noItemWind,bytes:s.array.BYTES_PER_ELEMENT,normalized:s.normalized,collision:world.getBlock(5,80,5)===B.short_grass};
    });for(const k of['base','tips','leaves','exposed','sheltered'])assert.ok(r[k]>0,k);assert.equal(r.noItemWind,true);assert.equal(r.bytes,1);assert.equal(r.normalized,true);assert.equal(r.collision,true);
  });

  await t.test('held light follows both actual attachment matrices, fades, colors and separates emission',async()=>{
    const r=await page.evaluate(()=>{
      Settings.preset('Medium');player.inventory[0]={name:'torch',count:1};const positions=[];
      for(const third of[false,true]){
        Settings.value.thirdPerson=third;Avatar.update(.2);Environment.update(.2);
        const mesh=third?Avatar.thirdItem:Avatar.firstItem,tip=new THREE.Vector3(0,mesh.geometry.boundingBox.max.y-.015,0);mesh.localToWorld(tip);
        positions.push(tip.distanceTo(Environment.lightPosition));
      }
      const lit=Environment.lightIntensity>.5&&Environment.actorLight.intensity>.5&&Mesher.material.uniforms.uHeldIntensity.value>.5;
      Settings.value.emissive=false;Environment.update(.2);const separate=Mesher.material.uniforms.uEmission.value===0&&Environment.lightIntensity>.5;
      Settings.value.heldLighting=false;for(let i=0;i<30;i++)Environment.update(.1);const faded=Environment.lightIntensity<.001;
      const profiles=['torch','lava_bucket','glowstone_dust'].every(name=>Environment.itemLight(Items.get(name))?.intensity>0);
      const mod=Items.define('regression_lantern',{tex:'torch',emission:.7,emissionColor:'#55aaff',light:{color:'#55aaff',intensity:.8,radius:5}});
      const g=Entities.itemGeometry(mod.name,8,81,8),emission=Math.max(...g.getAttribute('surface').array.filter((v,i)=>i%4===3))>0;g.dispose();
      Settings.value.thirdPerson=false;return{positions,lit,separate,faded,profiles,emission};
    });assert.ok(r.positions.every(d=>d<1e-6));for(const k of['lit','separate','faded','profiles','emission'])assert.equal(r[k],true,k);
  });

  await t.test('independent controls drive weather, clouds, fog, glass, water and nearest entity illumination',async()=>{
    const r=await page.evaluate(()=>{
      makeSite();Settings.preset('High');Game.paused=false;Weather.amount=1;Weather.snowMode=false;
      Environment.update(1);const wet=Environment.wetness;Weather.amount=0;Environment.update(1);const dry=Environment.wetness<wet;
      Game.paused=true;Settings.value.cloudQuality=3;Settings.value.fogQuality=2;Settings.value.glassTint=1;Settings.value.vegetation=2;Environment.update(.1);
      const effects=Sky.dome.material.uniforms.uClouds.value===3&&Mesher.material.uniforms.uAtmosphere.value===2&&Mesher.glassMaterial.uniforms.uGlassTint.value.b>Mesher.glassMaterial.uniforms.uGlassTint.value.r;
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(.2,.2,.2),new THREE.MeshLambertMaterial({color:'#333333',emissive:'#55aaff',emissiveIntensity:.8}));mesh.position.set(8,81,8);Game.scene.add(mesh);
      const unregister=Environment.registerEmitter(mesh,{color:'#55aaff',intensity:1,radius:6});Environment.update(1);
      const local=Environment.localIntensity>.5&&Mesher.material.uniforms.uLocalIntensity.value>.5;
      Settings.value.emissive=false;Environment.update(.1);const visualOff=mesh.material.emissiveIntensity===0&&Environment.localIntensity>.5;
      Settings.value.emissiveLighting=false;Environment.update(1);const off=Environment.localIntensity<.001;
      unregister();Resources.disposeTree(mesh);return{wet,dry,effects,local,off,visualOff};
    });assert.ok(r.wet>0);for(const k of['dry','effects','local','off','visualOff'])assert.equal(r[k],true,k);
  });

  await t.test('capture/depth fallback, bloom, grading uploads and preset disposal produce no GL errors',async()=>{
    const r=await page.evaluate(()=>{
      makeSite();Settings.preset('High');world.setBlock(8,81,7,B.glass,0,SET_NO_NOTIFY);world.setBlock(9,80,7,B.water,0,SET_NO_NOTIFY);ChunkManager.flushEdits();
      Sky.time=6000;Sky.update(0,Game.camera,Game.scene);Graphics.render(.2);
      const capture=!!Environment.sceneTarget&&Environment.sceneTarget.width===(Game.renderer.domElement.width>>1);
      const bloom=!!Environment.bloomA&&!!Environment.bloomB;
      const depthSupported=Environment.depthSupported;Environment.disposeCapture();Environment.depthSupported=false;Graphics.render(.2);
      const fallback=!Environment.sceneTarget.depthTexture&&Mesher.waterMaterial.uniforms.uDepthReady.value===0;Environment.depthSupported=depthSupported;
      const working=Graphics.quad.material;let rejected=false;try{Graphics.loadGrade('bad shader');}catch(_){rejected=true;}
      const retained=working===Graphics.quad.material;Graphics.loadGrade('vec4 shade(vec2 uv,vec4 color){return vec4(color.bgr,color.a);}');Graphics.render(.2);
      const targets=[Environment.sceneTarget,Environment.bloomA,Environment.bloomB,Graphics.postTarget,Graphics.shadowTarget];let disposed=0;for(const rt of targets)rt.addEventListener('dispose',()=>disposed++);
      Settings.preset('Potato');Graphics.render(.2);
      return{capture,bloom,fallback,rejected,retained,disposed,cleared:!Environment.sceneTarget&&!Environment.bloomA&&!Environment.bloomB&&!Graphics.postTarget&&!Graphics.shadowTarget,depthWrite:Mesher.glassMaterial.depthWrite||Mesher.waterMaterial.depthWrite,gl:Game.renderer.getContext().getError()};
    });for(const k of['capture','bloom','fallback','rejected','retained','cleared'])assert.equal(r[k],true,k);assert.equal(r.disposed,5);assert.equal(r.depthWrite,false);assert.equal(r.gl,0);
  });

  await t.test('underwater camera fog/distortion and repeated quality switches remain bounded',async()=>{
    const r=await page.evaluate(()=>{
      makeSite();Settings.preset('Low');Settings.value.water=true;Settings.value.waterQuality=2;Settings.apply();
      world.setBlock(8,81,12,B.water,0,SET_NO_NOTIFY);ChunkManager.flushEdits();Game.camera.position.set(8.5,81.5,12.5);
      Sky.update(0,Game.camera,Game.scene);Graphics.render(.2);
      const underwater=Environment.submerged&&Game.scene.fog.near===2&&Game.scene.fog.far===38&&Graphics.quad.material.uniforms.uUnderwater.value===1&&!!Graphics.postTarget;
      Settings.value.water=false;Settings.apply();Graphics.render(.2);const released=!Graphics.postTarget;
      Settings.preset('Low');Graphics.render(.2);const before={...Game.renderer.info.memory};
      for(let i=0;i<5;i++){Settings.preset('High');Graphics.render(.2);Settings.preset('Low');Graphics.render(.2);}
      const after={...Game.renderer.info.memory};return{underwater,released,before,after,gl:Game.renderer.getContext().getError()};
    });assert.equal(r.underwater,true);assert.equal(r.released,true);assert.ok(r.after.textures<=r.before.textures+1);assert.ok(r.after.geometries<=r.before.geometries+1);assert.equal(r.gl,0);
    t.diagnostic(`GPU resources after five High/Low cycles: ${r.after.textures} textures, ${r.after.geometries} geometries (baseline ${r.before.textures}/${r.before.geometries}).`);
  });

  if(process.env.SCREENSHOT_DIR){
    await page.evaluate(()=>{
      makeSite();Settings.preset('High');Graphics.loadGrade(Graphics.defaultGrade);
      for(let x=0;x<16;x++)for(let z=0;z<16;z++){
        world.setBlock(x,79,z,B.stone,0,SET_SILENT);world.setBlock(x,80,z,x>=3&&x<=7&&z>=4&&z<=9?B.water:B.grass_block,0,SET_SILENT);
        if(x<3&&z<10&&z%2===0)world.setBlock(x,81,z,B.short_grass,0,SET_SILENT);
      }
      for(let y=81;y<84;y++)for(let z=4;z<9;z++)world.setBlock(10,y,z,B.glass,0,SET_SILENT);
      world.setBlock(11,81,6,B.glowstone,0,SET_SILENT);
      for(const c of world.chunks.values()){c.recomputeHeights();Lighting.initChunk(c);Mesher.buildChunk(c);}
      player.x=8;player.y=82;player.z=15;Game.camera.position.set(8,84,16);Game.camera.lookAt(8,81.2,6);
      Sky.time=6000;Weather.amount=.3;Environment.wetness=.8;Sky.update(0,Game.camera,Game.scene);Graphics.render(.2);
      for(const id of ['start','pause','settings','touch-controls'])$(id).classList.add('hidden');
    });
    await page.screenshot({path:join(process.env.SCREENSHOT_DIR,'environment.png')});
  }
  await t.test('environment controls persist through existing UI and atlas rebuild invalidates silhouettes',async()=>{
    await page.evaluate(()=>{Settings.open();document.querySelector('details:has([data-setting="windIntensity"])').open=true;});
    await page.locator('[data-setting="windIntensity"]').fill('1.7');
    await page.locator('[data-setting="fogQuality"]').selectOption('2');
    const r=await page.evaluate(()=>{
      const saved=JSON.parse(localStorage.getItem(Settings.key));
      const g=Entities.itemGeometry('iron_pickaxe',8,81,8);g.dispose();const hadMasks=ItemModels.masks.size>0;
      Events.emit('atlasRebuilt');const cleared=ItemModels.masks.size===0;Avatar.update(.1);
      return{savedWind:saved.windIntensity,savedFog:saved.fogQuality,preset:saved.preset,hadMasks,cleared};
    });assert.deepEqual(r,{savedWind:1.7,savedFog:2,preset:'Custom',hadMasks:true,cleared:true});
    await page.reload();await page.waitForFunction(()=>Environment.actorLight);assert.equal(await page.evaluate(()=>Settings.value.windIntensity),1.7);assert.equal(await page.evaluate(()=>Settings.value.fogQuality),2);
    // Preferences saved by the previous release have no environmental fields.
    await page.evaluate(()=>localStorage.setItem(Settings.key,JSON.stringify({preset:'High',distance:2,shadow:512,post:true})));
    await page.reload();await page.waitForFunction(()=>Environment.actorLight);
    assert.deepEqual(await page.evaluate(()=>({clouds:Settings.value.cloudQuality,vegetation:Settings.value.vegetation,bloom:Settings.value.bloom,distance:Settings.value.distance})),{clouds:2,vegetation:2,bloom:.18,distance:2});
  });
  await t.test('low-uniform WebGL1 shader fallback compiles and disables unsupported controls',async()=>{
    const low=await browser.newContext({viewport:{width:480,height:320},hasTouch:true});
    await low.addInitScript(()=>{
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        if(type==='webgl2')return null;const gl=get.call(this,type,...args);
        if(gl&&type==='webgl'&&!gl.budgetPatched){const param=gl.getParameter.bind(gl);gl.getParameter=p=>p===gl.MAX_FRAGMENT_UNIFORM_VECTORS?32:param(p);gl.budgetPatched=true;}return gl;
      };
    });
    await low.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
    const lp=await low.newPage();lp.on('pageerror',e=>errors.push(e.message));lp.on('console',e=>{if(e.type()==='error'&&/shader|WebGL|THREE\./i.test(e.text()))errors.push(e.text());});
    await lp.goto(`http://127.0.0.1:${server.address().port}`);await lp.waitForFunction(()=>Environment.actorLight);
    const r=await lp.evaluate(()=>{
      Settings.preset('High');Game.running=Game.ready=Game.paused=true;
      const g=Entities.itemGeometry('stone',0,81,-3),mesh=new THREE.Mesh(g,Mesher.material);mesh.position.set(0,81,-3);Game.scene.add(mesh);Game.camera.position.set(0,81,0);
      Sky.update(0,Game.camera,Game.scene);Graphics.render(.2);
      return{advanced:Mesher.advanced,disabled:document.querySelector('[data-setting="refraction"]').disabled,capture:!!Environment.sceneTarget,gl:Game.renderer.getContext().getError()};
    });assert.deepEqual(r,{advanced:false,disabled:true,capture:false,gl:0});await low.close();
  });
  assert.deepEqual(errors,[]);
});
