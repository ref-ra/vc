const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createServer}=require('node:http');
const {chromium}=require('playwright-core'),mod=require('@sparticuz/chromium'),binary=mod.default||mod;

test('demand-driven rendering: real pass counts, unchanged pixels, consumers and compatibility',{timeout:180000},async t=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');assert.ok(html.includes(fs.readFileSync(path.join(__dirname,'../runtime/render-pipeline.js'),'utf8')));
 const server=createServer((q,r)=>{if(q.url!=='/'){r.writeHead(404);r.end();return;}r.end(html);});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args,headless:true});t.after(()=>browser.close());
 const route=p=>p.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
 const page=await browser.newPage({viewport:{width:640,height:360},hasTouch:true}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/Shader Error|VALIDATE_STATUS/.test(m.text()))errors.push(m.text());});await route(page);
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>Avatar.root&&ModPackages.ready);
 await page.evaluate(()=>{
  Game.loop=()=>{};Game.start('render-pipeline-quality',null,{type:'flat',rules:{structures:false,hostiles:false}});Game.running=Game.ready=Game.paused=true;
  for(const id of ['start','loading','pause'])$(id).classList.add('hidden');$('hud').style.display='none';TouchControls.enabled=true;Input.reset();
  window.consumerMeshes=[];
  window.renderSite=()=>{
   for(const mesh of consumerMeshes)Resources.disposeTree(mesh);consumerMeshes=[];
   world.reset('render-pipeline-quality');Entities.clear();Mobs.clear();Environment.disposeCapture();
   Game.running=Game.ready=Game.paused=true;ChunkManager.pcx=ChunkManager.pcz=0;ChunkManager.genQueue=[];ChunkManager.urgent.clear();
   Settings.preset('High');Object.assign(Settings.value,{shadow:0,clouds:false,bloom:.18,vegetation:0,windIntensity:0,heldLighting:false,emissiveLighting:false});Settings.apply();BuiltinPacks.selectShader('default');
   for(let cx=-1;cx<=1;cx++)for(let cz=-1;cz<=1;cz++){const c=new Chunk(cx,cz);c.state=CH_LIT;c.sky.fill(15);for(let x=0;x<16;x++)for(let z=0;z<16;z++)c.blocks[bidx(x,63,z)]=B.grass_block;c.recomputeHeights();world.chunks.set(c.key,c);}world.lastChunk=null;
   for(const c of world.chunks.values())Mesher.buildChunk(c);
   Object.assign(player,{x:8,y:64,z:12,headInWater:false,dead:false});player.inventory.fill(null);player.offhand=[null];
   Avatar.root.visible=Avatar.hand.visible=false;Interaction.highlight.visible=Interaction.crack.visible=false;
   Game.camera.position.set(8,66,12);Game.camera.lookAt(8,65,-8);Game.camera.layers.enable(2);Game.camera.updateMatrixWorld();
   Weather.amount=Weather.coverage=0;Sky.time=6000;Sky.update(0,Game.camera,Game.scene);Graphics.render(.016);
  };
  window.glassMesh=(x=8,y=65,z=5)=>{const mesh=new THREE.Mesh(Entities.itemGeometry('glass',x,y,z),Mesher.glassMaterial);mesh.layers.set(2);mesh.position.set(x,y,z);Game.scene.add(mesh);consumerMeshes.push(mesh);return mesh;};
  window.pixels=()=>{const r=Game.renderer,gl=r.getContext(),p=new Uint8Array(r.domElement.width*r.domElement.height*4);gl.readPixels(0,0,r.domElement.width,r.domElement.height,gl.RGBA,gl.UNSIGNED_BYTE,p);return p;};
  window.renderComparison=()=>{
   const policy=RenderPipeline.needsRefraction;
   let baseline,forced;
   try{RenderPipeline.needsRefraction=()=>true;Graphics.render(.016);baseline=pixels();forced=RenderPipeline.snapshot();}
   finally{RenderPipeline.needsRefraction=policy;}
   Graphics.render(.016);const actual=pixels(),planned=RenderPipeline.snapshot();let changed=0,max=0;
   for(let i=0;i<actual.length;i++){const d=Math.abs(actual[i]-baseline[i]);if(d)changed++;max=Math.max(max,d);}
   return {forced,planned,changed,max};
  };
  renderSite();
 });
 await t.test('dry High-quality scene skips a complete scene capture with byte-identical output',async()=>{
  const r=await page.evaluate(()=>{renderSite();const settings=JSON.stringify(Settings.value),r=renderComparison();Environment.disposeCapture();Graphics.render(.016);return {...r,unallocated:!Environment.sceneTarget,settings:settings===JSON.stringify(Settings.value),ready:Mesher.glassMaterial.uniforms.uSceneReady.value};});
  assert.equal(r.forced.passes.refraction,1);assert.equal(r.planned.passes.refraction,0);assert.ok(r.forced.draws>r.planned.draws,JSON.stringify(r));assert.equal(r.changed,0);assert.equal(r.max,0);assert.ok(r.unallocated&&r.settings);assert.equal(r.ready,0);
  const record={fixture:'640x360 native dry terrain; High, shadow/clouds off, bloom unchanged',forcedPasses:r.forced.passes,demandPasses:r.planned.passes,forcedDraws:r.forced.draws,demandDraws:r.planned.draws,changedBytes:r.changed,backend:r.planned.backend,revision:r.planned.revision};
  fs.mkdirSync(path.join(__dirname,'../.cache'),{recursive:true});fs.writeFileSync(path.join(__dirname,'../.cache/render-pipeline-comparison.json'),JSON.stringify(record,null,2));t.diagnostic(JSON.stringify(record));
 });
 await t.test('visible water and glass preserve the complete path and identical pixels',async()=>{
  const rows=await page.evaluate(()=>{
   return ['glass','water'].map(name=>{renderSite();world.setBlock(8,65,5,B[name],0,SET_NO_NOTIFY);ChunkManager.flushEdits();const r=renderComparison();return {name,changed:r.changed,capture:r.planned.passes.refraction,ready:Mesher.glassMaterial.uniforms.uSceneReady.value,depth:Mesher.waterMaterial.uniforms.uDepthReady.value};});
  });for(const r of rows){assert.equal(r.capture,1,JSON.stringify(r));assert.equal(r.ready,1);assert.equal(r.changed,0);}
 });
 await t.test('fresh camera rotation, hidden ancestors, material visibility, draw ranges and camera layers are respected',async()=>{
  const r=await page.evaluate(()=>{
   renderSite();const mesh=glassMesh(),parent=new THREE.Group();Game.scene.add(parent);parent.add(mesh);consumerMeshes.push(parent);
   const visible=RenderPipeline.needsRefraction();parent.visible=false;const hidden=!RenderPipeline.needsRefraction();parent.visible=true;
   mesh.material.visible=false;const material=!RenderPipeline.needsRefraction();mesh.material.visible=true;
   const count=mesh.geometry.drawRange.count;mesh.geometry.setDrawRange(0,0);const empty=!RenderPipeline.needsRefraction();mesh.geometry.setDrawRange(0,count);
   Game.camera.layers.disable(2);const layer=!RenderPipeline.needsRefraction();Game.camera.layers.enable(2);
   Game.camera.lookAt(8,66,30);const behind=!RenderPipeline.needsRefraction();Game.camera.lookAt(8,65,-8);const immediate=RenderPipeline.needsRefraction();
   parent.position.x=500;const moved=!RenderPipeline.needsRefraction();parent.position.x=0;const restored=RenderPipeline.needsRefraction();
   return {visible,hidden,material,empty,layer,behind,immediate,moved,restored};
  });for(const [k,v]of Object.entries(r))assert.equal(v,true,k);
 });
 await t.test('held/dropped/mod meshes outside world.chunks are consumers; instanced/skinned/custom bounds are conservative',async()=>{
  const r=await page.evaluate(()=>{
   renderSite();const mesh=glassMesh(8,65,5);const external=RenderPipeline.needsRefraction();mesh.position.z=40;const behind=!RenderPipeline.needsRefraction();
   mesh.frustumCulled=false;const noCull=RenderPipeline.needsRefraction();mesh.frustumCulled=true;mesh.isInstancedMesh=true;const instanced=RenderPipeline.needsRefraction();delete mesh.isInstancedMesh;mesh.isSkinnedMesh=true;const skinned=RenderPipeline.needsRefraction();delete mesh.isSkinnedMesh;
   return {external,behind,noCull,instanced,skinned};
  });for(const [k,v]of Object.entries(r))assert.equal(v,true,k);
 });
 await t.test('explicit custom scene consumers can retain legacy eager capture without a new registry/permission',async()=>{
  const r=await page.evaluate(()=>{
   renderSite();const marker=new THREE.Group();marker.userData.requiresSceneCapture=true;Game.scene.add(marker);consumerMeshes.push(marker);
   Graphics.render(.016);const force=RenderPipeline.snapshot().passes.refraction===1;marker.visible=false;Graphics.render(.016);const hidden=RenderPipeline.snapshot().passes.refraction===0;
   marker.visible=true;delete marker.userData.requiresSceneCapture;Graphics.render(.016);const removed=RenderPipeline.snapshot().passes.refraction===0;
   Environment.disposeCapture();const direct=Environment.capture()===true&&!!Environment.sceneTarget;
   return {force,hidden,removed,direct};
  });assert.deepEqual(r,{force:true,hidden:true,removed:true,direct:true});
 });
 await t.test('beforeRender hooks can reveal a consumer in the same frame and existing runtime ownership is intact',async()=>{
  const r=await page.evaluate(async()=>{
   renderSite();const mesh=glassMesh();mesh.visible=false;
   let off;await VoxelRuntime.mods.load({id:'pipeline_probe',version:'1.0.0',permissions:['render']},ctx=>{off=ctx.hook('beforeRender',()=>{mesh.visible=true;});},{trusted:true,grants:['render']});
   Graphics.render(.016);const sameFrame=RenderPipeline.snapshot().passes.refraction===1;
   off();mesh.visible=false;Graphics.render(.016);const stopped=RenderPipeline.snapshot().passes.refraction===0;await VoxelRuntime.mods.unload('pipeline_probe');
   return {sameFrame,stopped,discoverable:VoxelRuntime.systems['engine:RenderPipeline']===RenderPipeline};
  });assert.deepEqual(r,{sameFrame:true,stopped:true,discoverable:true});
 });
 await t.test('depth fallback, resize reuse, quality disable and capture exceptions restore state',async()=>{
  const r=await page.evaluate(()=>{
   renderSite();glassMesh();const depth=Environment.depthSupported;Environment.depthSupported=false;Environment.disposeCapture();Graphics.render(.016);
   const fallback=!!Environment.sceneTarget&&!Environment.sceneTarget.depthTexture&&Mesher.glassMaterial.uniforms.uDepthReady.value===0;
   const target=Environment.sceneTarget;let disposed=0;target.addEventListener('dispose',()=>disposed++);for(let i=0;i<8;i++)Graphics.render(.016);const reused=target===Environment.sceneTarget;
   const r=Game.renderer,previous=new THREE.WebGLRenderTarget(16,16);r.setRenderTarget(previous);const mask=Game.camera.layers.mask,render=r.render;let threw=false;
   r.render=()=>{throw Error('Injected capture failure');};try{Environment.capture();}catch(e){threw=e.message==='Injected capture failure';}finally{r.render=render;}
   const state=r.getRenderTarget()===previous&&Game.camera.layers.mask===mask&&Mesher.glassMaterial.uniforms.uSceneReady.value===0;r.setRenderTarget(null);previous.dispose();
   Settings.preset('Low');Graphics.render(.016);Environment.depthSupported=depth;const disabled=!Environment.sceneTarget&&Mesher.glassMaterial.uniforms.uSceneReady.value===0;
   return {fallback,reused,threw,state,disabled,disposed,gl:r.getContext().getError()};
  });for(const k of ['fallback','reused','threw','state','disabled'])assert.ok(r[k],JSON.stringify(r));assert.equal(r.disposed,1);assert.equal(r.gl,0);
 });
 await t.test('diagnostics are bounded and honest; mobile-sized resizing does not allocate unused capture targets',async()=>{
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>Viewport.w===390);await page.waitForTimeout(100);
  const r=await page.evaluate(()=>{
   renderSite();for(let i=0;i<125;i++){RenderPipeline.begin();RenderPipeline.end();}Graphics.render(.016);
   const s=RenderPipeline.snapshot();HUD.debug=true;HUD.uiTimer=1;HUD.update(.2);const text=$('debug').textContent;HUD.debug=false;HUD.update(.2);
   return {s,text,capture:!!Environment.sceneTarget,debugOff:$('debug').hidden};
  });assert.equal(r.s.renderCallMs.samples,120);assert.equal(r.s.revision,'128');assert.equal(r.s.webgpuActive,false);assert.ok(['WebGL1','WebGL2'].includes(r.s.backend));assert.ok(r.s.renderCallMs.p95>=r.s.renderCallMs.median);assert.equal(r.capture,false);assert.match(r.text,/not GPU/);assert.equal(r.debugOff,true);
 });
 await t.test('visual inspection captures expose diagnostics without changing the world style',async()=>{
  await page.setViewportSize({width:1000,height:760});await page.waitForFunction(()=>Viewport.w===1000);await page.waitForTimeout(200);
  await page.evaluate(()=>{renderSite();$('hud').style.display='';HUD.debug=true;HUD.uiTimer=1;HUD.update(.2);Graphics.render(.016);});
  await page.screenshot({path:path.join(__dirname,'../.cache/render-pipeline-debug.png')});
  await page.evaluate(()=>{HUD.debug=false;HUD.uiTimer=1;HUD.update(.2);glassMesh(8,65,5);Graphics.render(.016);});
  await page.screenshot({path:path.join(__dirname,'../.cache/render-pipeline-glass.png')});
 });
 await t.test('WebGL1 still renders correctly and reduced-uniform fallback never requests capture',async()=>{
  const p=await browser.newPage({viewport:{width:390,height:420}});await p.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args);};});await route(p);p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(/Shader Error|VALIDATE_STATUS/.test(e.text()))errors.push(e.text());});
  await p.goto('http://127.0.0.1:'+server.address().port);await p.waitForFunction(()=>Avatar.root&&ModPackages.ready);
  const r=await p.evaluate(()=>{Game.loop=()=>{};Settings.preset('High');Graphics.render(.016);const backend=RenderPipeline.snapshot().backend,old=Mesher.advanced;Mesher.advanced=false;const disabled=!RenderPipeline.needsRefraction();Mesher.advanced=old;EngineWorkers.shutdown();return {backend,disabled,gl:Game.renderer.getContext().getError()};});assert.deepEqual(r,{backend:'WebGL1',disabled:true,gl:0});await p.close();
 });
 assert.deepEqual(errors,[]);await page.evaluate(()=>{Game.stop();EngineWorkers.shutdown();});
});
