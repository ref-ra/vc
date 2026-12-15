const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright-core');
const mod=require('@sparticuz/chromium'),binary=mod.default||mod;

test('live runtime, classes, trusted mods and real engine integration',{timeout:240000},async t=>{
  const html=readFileSync(join(__dirname,'../index.html'),'utf8');
  const server=createServer((req,res)=>{if(req.url==='/examples/runtime-mod.mjs'){res.setHeader('Content-Type','text/javascript');res.end(readFileSync(join(__dirname,'../examples/runtime-mod.mjs')));return;}if(req.url==='/resourcepack.zip'){res.writeHead(404);res.end();return;}res.setHeader('Content-Type','text/html');res.end(html);});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||await binary.executablePath(),args:binary.args.filter(arg=>arg!=='--disable-web-security'),headless:true});t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:640,height:360},hasTouch:true});
  await context.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`);await page.waitForFunction(()=>window.VoxelRuntime&&EngineWorkers&&Avatar.root);
  t.after(async()=>{if(!page.isClosed())await page.evaluate(()=>EngineWorkers.shutdown()).catch(()=>{});});

  await t.test('live discovery, descriptors, ownership, versions and missing capability rejection',async()=>{
    const r=await page.evaluate(async()=>{
      const rt=VoxelRuntime;let getterCalls=0;window.runtimeNotifications=[];
      const off=rt.events.on('system:registered',e=>runtimeNotifications.push(e.id));
      let untrusted=false,denied=false,missing=false;
      try{await rt.mods.load({id:'bad',version:'1.0.0'},()=>{});}catch(e){untrusted=true;}
      try{await rt.mods.load({id:'bad',version:'1.0.0',permissions:['render']},()=>{},{trusted:true});}catch(e){denied=true;}
      try{await rt.mods.load({id:'bad',version:'1.0.0',dependencies:{missing:'^1.0.0'}},()=>{},{trusted:true});}catch(e){missing=true;}
      window.baseContext=await rt.mods.load({id:'base',version:'1.2.0',permissions:['classes','systems','events','bindings']},ctx=>{
        ctx.systems.register('base:shared',{count:1,get expensive(){getterCalls++;return 5;}},{metadata:{purpose:'test shared system'},save:o=>({count:o.count}),load:(data,o)=>{o.count=data.count;}});
        ctx.classes.interface('base:Named',['name']);
        ctx.classes.define('base:Counter',{interfaces:['base:Named'],properties:{n:0},methods:{name(){return 'counter';},add(v){this.n+=v;return this.n;}},bindings:{create:true,methods:['add','name']}});
      },{trusted:true,grants:['classes','systems','events','bindings']});
      const desc=rt.inspect('base:shared');off();
      let incompatible=false;try{baseContext.classes.get('base:Counter','^2.0.0');}catch(e){incompatible=true;}
      const live=rt.systems['engine:scene']===Game.scene&&rt.systems['engine:workers']===EngineWorkers;
      return {live,untrusted,denied,missing,incompatible,getterCalls,accessor:desc.members.find(m=>m.name==='expensive').kind,notifications:runtimeNotifications,discovered:rt.discover().systems.some(e=>e.id==='base:shared'),global:Object.keys(window).includes('VoxelRuntime')};
    });assert.deepEqual(r,{live:true,untrusted:true,denied:true,missing:true,incompatible:true,getterCalls:0,accessor:'accessor',notifications:['base:shared'],discovered:true,global:true});
  });

  await t.test('cross-mod inheritance, contracts, tracked lifecycle, duplicate policy and activation rollback',async()=>{
    const r=await page.evaluate(async()=>{
      const rt=VoxelRuntime;let invalidInterface=false,duplicate=false,abstract=false,rollback=false;
      try{baseContext.classes.define('base:Invalid',{interfaces:['base:Named']});}catch(e){invalidInterface=true;}
      try{baseContext.classes.define('base:Counter',{});}catch(e){duplicate=true;}
      try{rt.classes.create('engine:RuntimeEntity');}catch(e){abstract=true;}
      window.extensionContext=await rt.mods.load({id:'extension',version:'1.0.0',dependencies:{base:'^1.0.0'},permissions:['classes','systems']},ctx=>{
        const Counter=ctx.classes.get('base:Counter');ctx.classes.register('extension:Counter',class extends Counter{add(v){return super.add(v*2);}});
      },{trusted:true,grants:['classes','systems']});
      const o=extensionContext.classes.create('extension:Counter'),answer=o.add(3),inherited=rt.classes.isA(o,'base:Counter'),contract=rt.classes.isA(o,'base:Named');
      let blocked=false;try{await rt.mods.unload('base');}catch(e){blocked=true;}
      extensionContext.classes.release(o);
      try{await rt.mods.load({id:'rollback',version:'1.0.0',permissions:['classes','systems','events']},ctx=>{ctx.classes.define('rollback:Thing');ctx.systems.register('rollback:test',{});ctx.events.on('test',()=>{});throw new Error('Expected activation failure');},{trusted:true,grants:['classes','systems','events']});}catch(e){rollback=!rt.mods.records.has('rollback')&&!rt.classes.get('rollback:Thing')&&!rt.systems['rollback:test'];}
      return {invalidInterface,duplicate,abstract,answer,inherited,contract,blocked,rollback};
    });assert.deepEqual(r,{invalidInterface:true,duplicate:true,abstract:true,answer:6,inherited:true,contract:true,blocked:true,rollback:true});
  });

  await t.test('behavior components, explicit conflict resolution and per-object events',async()=>{
    const r=await page.evaluate(()=>{
      baseContext.classes.component('base:Charged',{charge(n){this.n+=n;this.emit('charged',this.n);return this.n;}});
      baseContext.classes.component('base:OtherCharge',{charge(){return -1;}});
      let conflict=false;try{baseContext.classes.define('base:Ambiguous',{components:['base:Charged','base:OtherCharge']});}catch(e){conflict=true;}
      baseContext.classes.define('base:Battery',{extends:'base:Counter',components:['base:Charged']});
      const a=baseContext.classes.create('base:Battery'),b=baseContext.classes.create('base:Battery');let observed=0;const off=a.on('charged',v=>observed=v);a.charge(4);off();a.charge(1);
      const composed=VoxelRuntime.classes.isA(a,'base:Charged'),isolated=b.n===0,metadata=VoxelRuntime.classes.describe('base:Battery').components;
      let liveBlocked=false;try{baseContext.classes.unregister('base:Battery');}catch(e){liveBlocked=true;}
      baseContext.classes.release(a);baseContext.classes.release(b);baseContext.classes.unregister('base:Battery');
      return {conflict,observed,composed,isolated,metadata,liveBlocked};
    });assert.deepEqual(r,{conflict:true,observed:4,composed:true,isolated:true,metadata:['base:Charged'],liveBlocked:true});
  });

  await t.test('custom objects run through actual frame/tick, renderer, collider, animation and interaction paths',async()=>{
    await page.evaluate(async()=>{
      Settings.value.distance=2;Settings.value.shadows=false;Settings.value.reflections=false;Settings.value.post=false;Settings.value.bloom=0;
      Game.start('runtime-test');Game.paused=true;
      // A loaded, empty test area; the real Physics.move still owns sweeping.
      const c=new Chunk(0,0);c.state=CH_LIT;world.chunks.set(c.key,c);world.lastChunk=null;
      window.gameplayContext=await VoxelRuntime.mods.load({id:'gameplay',version:'1.0.0',dependencies:{base:'^1.0.0'},permissions:['classes','systems','events','entities','physics','render','dimensions','workers','resources','input','audio','ui','network','patch','bindings']},ctx=>{
        const Entity=ctx.classes.get('engine:RuntimeEntity');
        ctx.classes.register('gameplay:Beacon',class extends Entity{
          constructor(data={}){super({x:4,y:90,z:4,solid:true,...data});this.frames=0;this.ticks=0;this.actions=[];this.mesh=new THREE.Mesh(new THREE.BoxGeometry(.6,1,.6),new THREE.MeshBasicMaterial({color:0x66aaff}));}
          update(dt){this.frames++;}
          tick(){this.ticks++;}
          animate(dt){this.mesh.rotation.y+=dt;}
          interact(e){this.actions.push(e.action);}
          serialize(){return {...super.serialize(),frames:this.frames};}
          restore(data){super.restore(data);}
        });
        window.renderHookCount=0;ctx.hook('afterRender',({renderer})=>{renderHookCount++;renderer.setScissorTest(true);renderer.autoClear=false;renderer.setViewport(1,2,3,4);});
        ctx.hook('update',()=>{window.frameHookCount=(window.frameHookCount||0)+1;});
        window.beacon=ctx.entities.spawn('gameplay:Beacon');
      },{trusted:true,grants:[...VoxelRuntime.capabilities]});
      Game.ready=true;Game.paused=false;player.flying=true;Game.mode='creative';player.x=8;player.y=90;player.z=8;
    });
    await page.waitForFunction(()=>beacon.frames>1&&beacon.ticks>0&&renderHookCount>0);
    const r=await page.evaluate(()=>{
      Game.paused=true;
      const colliders=Physics.collectBoxes(3,89,3,5,92,5).slice();
      const mover={x:2,y:90,z:4,w:.25,h:1,vy:0,onGround:false,stepHeight:0};Physics.move(mover,4,0,0);
      const hit=VoxelRuntime.objects.raycast([2,90.5,4],[1,0,0],6);Interaction.targetRuntime=hit;Interaction.use();
      const self=Physics.intersects(beacon);gameplayContext.physics.move(beacon,0,0,0);let unboundedMoveDenied=false;try{gameplayContext.physics.move(beacon,1e100,0,0);}catch(e){unboundedMoveDenied=true;}
      const before=Game.renderer.getViewport(new THREE.Vector4()).toArray();Graphics.render(.016);const after=Game.renderer.getViewport(new THREE.Vector4()).toArray();
      return {unboundedMoveDenied,collider:colliders.some((v,i)=>i%6===0&&v===3.7),blocked:mover.x<3.46&&mover.x>3.4,self,hit:hit.instance===beacon,actions:beacon.actions,scene:beacon.mesh.parent===Game.scene,animated:beacon.mesh.rotation.y>0,frames:beacon.frames>1,ticks:beacon.ticks>0,renderRestored:JSON.stringify(before)===JSON.stringify(after)&&!Game.renderer.getScissorTest()&&Game.renderer.autoClear};
    });assert.deepEqual(r,{unboundedMoveDenied:true,collider:true,blocked:true,self:false,hit:true,actions:['use'],scene:true,animated:true,frames:true,ticks:true,renderRestored:true});
  });

  await t.test('custom skeletal animation uses a real Three SkinnedMesh and shared render lifecycle',async()=>{
    const r=await page.evaluate(()=>{
      gameplayContext.classes.define('gameplay:Rig',{extends:'engine:RuntimeEntity',initialize(){this.x=7;this.y=90;this.z=7;this.mesh=new THREE.SkinnedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:0xffffff,skinning:true}));const count=this.mesh.geometry.attributes.position.count;this.mesh.geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(new Uint16Array(count*4),4));const weights=new Float32Array(count*4);for(let i=0;i<count;i++)weights[i*4]=1;this.mesh.geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));this.bone=new THREE.Bone();this.mesh.add(this.bone);this.mesh.bind(new THREE.Skeleton([this.bone]));},methods:{animate(dt){this.bone.rotation.z+=dt;}}});
      const rig=gameplayContext.entities.spawn('gameplay:Rig');VoxelRuntime.objects.update(.05);Graphics.render(.016);rig.mesh.skeleton.update();
      let skeletonDisposed=false;const dispose=rig.mesh.skeleton.dispose;rig.mesh.skeleton.dispose=function(){skeletonDisposed=true;dispose.call(this);};const result={skinned:rig.mesh.isSkinnedMesh,boneAnimated:rig.bone.rotation.z>0,matrixChanged:Math.abs(rig.mesh.skeleton.boneMatrices[1])>0,scene:rig.mesh.parent===Game.scene};gameplayContext.entities.destroy(rig);return {...result,skeletonDisposed};
    });assert.deepEqual(r,{skinned:true,boneAnimated:true,matrixChanged:true,scene:true,skeletonDisposed:true});
  });

  await t.test('real dimension terrain workers, portal traversal, stale work cancellation and edited-world persistence',async()=>{
    const r=await page.evaluate(async()=>{
      const ctx=gameplayContext,Dimension=ctx.classes.get('engine:RuntimeDimension'),Entity=ctx.classes.get('engine:RuntimeEntity');
      ctx.workers.register('gameplay.flat',{category:'world',handler:async function flat(p,job){const blocks=new Uint8Array(32768),meta=new Uint8Array(32768),biomes=new Uint8Array(256),height=new Uint8Array(256);for(let x=0;x<16;x++){for(let z=0;z<16;z++){blocks[(x<<11)|(z<<7)|69]=p.block;height[x*16+z]=70;}await job.cooperate();}return {blocks,meta,biomes,height,cols:Array(256).fill(null)};},validate:p=>Number.isInteger(p.block)});
      ctx.classes.register('gameplay:FlatDimension',class extends Dimension{constructor(o){super(o);this.terrainTask='gameplay.flat';this.terrainPayload={block:B.stone};this.spawn=[.5,70,.5];}});
      ctx.classes.register('gameplay:Portal',class extends Entity{constructor(o){super(o);this.persistent=false;this.destination='gameplay:flat';this.mesh=new THREE.Mesh(new THREE.BoxGeometry(1,2,.1),new THREE.MeshBasicMaterial({color:0x9900ff}));}interact({action}){if(action==='use')ctx.dimensions.transition(this.destination);}serialize(){return super.serialize();}});
      ctx.dimensions.create('gameplay:flat','gameplay:FlatDimension',{seed:'flat-seed'});
      player.equipment[0]={name:'iron_helmet',count:1,dur:4};player.offhand[0]={name:'torch',count:9};
      world.setBlock(2,91,2,B.gold_block);window.originEpoch=world.epoch;
      const obsolete=new Chunk(30,30);world.chunks.set(obsolete.key,obsolete);WorkerIntegration.generation(obsolete,30);window.obsoleteOutcome=obsolete.generationTask.promise.catch(e=>e.code);
      const portal=ctx.entities.spawn('gameplay:Portal',{x:10,y:90,z:10});const hit=VoxelRuntime.objects.raycast([10,91,8],[0,0,1],6);Interaction.targetRuntime=hit;Interaction.use();
      return {hit:hit.instance===portal};
    });assert.equal(r.hit,true);
    await page.waitForFunction(()=>VoxelRuntime.dimensions.active==='gameplay:flat');
    await page.evaluate(()=>{Game.paused=true;Game.running=false;const c=new Chunk(0,0);world.chunks.set(c.key,c);world.lastChunk=null;window.flatChunk=c;WorkerIntegration.generation(c,0);});
    await page.waitForFunction(()=>flatChunk.baseReady);
    const terrain=await page.evaluate(async()=>{
      const obsoleteCancelled=(await obsoleteOutcome)==='CANCELLED';
      ChunkManager.genQueue=[flatChunk];ChunkManager.genHead=0;ChunkManager.pcx=0;ChunkManager.pcz=0;ChunkManager.needsScan=false;ChunkManager.update(.5,.5,100);Game.running=true;Game.ready=true;
      return {active:VoxelRuntime.dimensions.active,seed:Game.seed,epochChanged:world.epoch>originEpoch,obsoleteCancelled,block:world.getBlock(0,69,0),stone:B.stone,state:flatChunk.state,workerCompleted:EngineWorkers.metrics.byCategory.world?.completed||EngineWorkers.metrics.completed};
    });assert.equal(terrain.active,'gameplay:flat');assert.equal(terrain.seed,'flat-seed');assert.equal(terrain.epochChanged,true);assert.equal(terrain.obsoleteCancelled,true);assert.equal(terrain.block,terrain.stone);assert.ok(terrain.state>=1);
    const saved=await page.evaluate(async()=>{
      world.setBlock(1,72,1,B.diamond_block);window.flatSave=Save.serialize();Save.validate(flatSave);
      const encoded=await WorkerIntegration.storage('storage.encode',Save.snapshot());const decoded=await WorkerIntegration.storage('storage.decode',{raw:encoded.b64});Save.validate(decoded);
      VoxelRuntime.dimensions.transition('engine:overworld',[8,90,8]);Game.paused=true;
      const origin=world.stored.get(chunkKey(0,0));const chunk=world.deserializeChunk(origin);
      const restored=chunk.blocks[bidx(2,91,2)]===B.gold_block;
      const beaconRestored=[...VoxelRuntime.objects.records.values()].some(e=>e.type.id==='gameplay:Beacon');
      VoxelRuntime.dimensions.transition('gameplay:flat');Game.paused=true;
      const flat=world.deserializeChunk(world.stored.get(chunkKey(0,0)));const flatRestored=flat.blocks[bidx(1,72,1)]===B.diamond_block;
      const applied=Save.apply(decoded);Game.paused=true;
      let activeUnloadBlocked=false;try{await VoxelRuntime.mods.unload('gameplay',{discardState:true});}catch(e){activeUnloadBlocked=true;}
      let cascadeBlocked=false;try{await VoxelRuntime.mods.unload('base',{cascade:true,discardState:true});}catch(e){cascadeBlocked=VoxelRuntime.mods.records.has('extension');}
      const equipment=player.equipment[0]?.name==='iron_helmet'&&player.equipment[0]?.dur===4&&player.offhand[0]?.count===9;
      return {equipment,cascadeBlocked,restored,beaconRestored,flatRestored,applied,active:VoxelRuntime.dimensions.active,extension:decoded.runtime.version,activeUnloadBlocked};
    });assert.deepEqual(saved,{equipment:true,cascadeBlocked:true,restored:true,beaconRestored:true,flatRestored:true,applied:true,active:'gameplay:flat',extension:1,activeUnloadBlocked:true});
  });

  await t.test('data-only handles, MessagePort boundary and an actual WASM export through a registered class',async()=>{
    const r=await page.evaluate(async()=>{
      const session=baseContext.bindings.open(),handle=session.request({op:'create',classId:'base:Counter'});
      const answer=session.request({op:'call',handle,method:'add',args:[7]});let denied=false;try{session.request({op:'call',handle,method:'dispose'});}catch(e){denied=true;}
      session.request({op:'release',handle});let expired=false;try{session.request({op:'call',handle,method:'add',args:[1]});}catch(e){expired=true;}
      const bytes=new Uint8Array([0,97,115,109,1,0,0,0,1,7,1,96,2,127,127,1,127,3,2,1,0,7,7,1,3,97,100,100,0,0,10,9,1,7,0,32,0,32,1,106,11]);
      const wasm=await WebAssembly.instantiate(bytes);
      baseContext.classes.define('base:WasmMath',{methods:{add(a,b){return wasm.instance.exports.add(a,b);}},bindings:{create:true,methods:['add']}});
      const h=session.request({op:'create',classId:'base:WasmMath'}),wasmAnswer=session.request({op:'call',handle:h,method:'add',args:[20,22]});
      const channel=new MessageChannel(),close=baseContext.bindings.connect(channel.port1);
      const response=await new Promise(resolve=>{channel.port2.onmessage=e=>resolve(e.data);channel.port2.postMessage({id:9,message:{op:'discover'}});});close();channel.port2.close();session.close();
      return {answer,denied,expired,wasmAnswer,messageOk:response.ok&&response.id===9&&response.value.some(e=>e.id==='base:WasmMath')};
    });assert.deepEqual(r,{answer:7,denied:true,expired:true,wasmAnswer:42,messageOk:true});
  });

  await t.test('isolated HTML guest uses only explicit MessagePort handles, not native engine objects',async()=>{
    const r=await page.evaluate(async()=>{
      const frame=document.createElement('iframe');frame.sandbox='allow-scripts';
      frame.srcdoc=`<script>onmessage=e=>{const port=e.ports[0];let blocked=false;try{blocked=!parent.VoxelRuntime;}catch(_){blocked=true;}port.onmessage=e=>{const r=e.data;if(r.id===1)port.postMessage({id:2,message:{op:'call',handle:r.value,method:'add',args:[11]}});else parent.postMessage({tag:'runtime-isolated-result',blocked,answer:r.value},'*');};port.postMessage({id:1,message:{op:'create',classId:'base:Counter'}});};<\/script>`;
      const loaded=new Promise(resolve=>frame.onload=resolve);document.body.append(frame);await loaded;
      const channel=new MessageChannel(),close=baseContext.bindings.connect(channel.port1);
      const result=new Promise(resolve=>{const onmessage=e=>{if(e.source===frame.contentWindow&&e.data.tag==='runtime-isolated-result'){window.removeEventListener('message',onmessage);resolve(e.data);}};window.addEventListener('message',onmessage);});
      frame.contentWindow.postMessage('connect','*',[channel.port2]);const value=await result;close();frame.remove();return value;
    });assert.deepEqual(r,{tag:'runtime-isolated-result',blocked:true,answer:11});
  });

  await t.test('registered data transports actually send and receive selected custom entity state',async()=>{
    const r=await page.evaluate(async()=>{
      const channel=new MessageChannel();
      const adapter=port=>({send:data=>port.postMessage(data),subscribe(fn){const listener=e=>fn(e.data);port.addEventListener('message',listener);port.start();return ()=>port.removeEventListener('message',listener);},close:()=>port.close()});
      const sender=gameplayContext.network.register('gameplay:sender',adapter(channel.port1));gameplayContext.network.register('gameplay:receiver',adapter(channel.port2));
      const entity=gameplayContext.entities.spawn('gameplay:Beacon',{x:12,y:90,z:12});
      const received=new Promise(resolve=>{const off=gameplayContext.events.on('gameplay:network.message',({transport,data})=>{if(transport==='gameplay:receiver'&&data.object===entity.runtimeId&&Number.isFinite(data.x)){entity.x=data.x;off();resolve(true);}});});
      sender.send({object:entity.runtimeId,x:13});await received;VoxelRuntime.objects.sync(entity);
      return {x:entity.x,renderX:entity.mesh.position.x,discoverable:VoxelRuntime.discover().systems.some(e=>e.id==='gameplay:sender'&&e.metadata.kind==='data-transport')};
    });assert.deepEqual(r,{x:13,renderX:13,discoverable:true});
  });

  await t.test('serialization failures preserve entities/disk; malformed or failing extension loads reject/rollback',async()=>{
    const r=await page.evaluate(()=>{
      VoxelRuntime.dimensions.transition('engine:overworld',[8,90,8]);Game.paused=true;
      gameplayContext.classes.define('gameplay:Fallible',{extends:'gameplay:Beacon',methods:{serialize(){if(this.failSerialize)throw new Error('Expected serialization failure');return {x:this.x,y:this.y,z:this.z};},restore(data){if(data.reject)throw new Error('Expected restore failure');Object.assign(this,data);}}});
      const object=gameplayContext.entities.spawn('gameplay:Fallible',{x:6,y:90,z:6});const id=object.runtimeId;
      object.failSerialize=true;const oldDisk=localStorage.getItem(Save.KEY);Save.saveSync();const diskPreserved=localStorage.getItem(Save.KEY)===oldDisk;const entityPreserved=VoxelRuntime.objects.records.has(object);object.failSerialize=false;
      const good=Save.serialize(),bad=JSON.parse(JSON.stringify(good));bad.runtime.mods.push({id:'missing',version:'1.0.0'});const epoch=world.epoch;const rejected=!Save.apply(bad)&&world.epoch===epoch;
      const invalid=JSON.parse(JSON.stringify(good));invalid.runtime.dimensions[0].objects=[{id:'wrong:owner',classId:'gameplay:Beacon',data:{}}];let invalidOwner=false;try{Save.validate(invalid);}catch(e){invalidOwner=true;}
      const failing=JSON.parse(JSON.stringify(good));failing.seed='should-not-survive';failing.runtime.objects.find(e=>e.id===id).data.reject=true;const restored=!Save.apply(failing)&&Game.seed===good.seed&&[...VoxelRuntime.objects.records.values()].some(e=>e.id===id);Game.paused=true;
      const guarded=JSON.parse(JSON.stringify(good));const guard=guarded.runtime.objects.find(e=>e.classId==='gameplay:Beacon');guard.data.mesh={invalid:true};guard.data.ownMesh=false;const safeBaseRestore=Save.apply(guarded)&&[...VoxelRuntime.objects.records.values()].find(e=>e.id===guard.id).instance.mesh.isObject3D;Game.paused=true;
      const persistent=VoxelRuntime.systems['base:shared'];persistent.count=42;const saved=Save.serialize();persistent.count=0;const systemRestored=Save.apply(saved)&&persistent.count===42;Game.paused=true;
      return {diskPreserved,entityPreserved,rejected,invalidOwner,restored,systemRestored,safeBaseRestore};
    });assert.deepEqual(r,{diskPreserved:true,entityPreserved:true,rejected:true,invalidOwner:true,restored:true,systemRestored:true,safeBaseRestore:true});
  });

  await t.test('custom render targets work in direct/composite paths; throwing hooks and patches recover',async()=>{
    const r=await page.evaluate(()=>{
      const rt=VoxelRuntime,target=new THREE.WebGLRenderTarget(16,16);let rendered=0,faultCalls=0,healthyCalls=0;
      const off=gameplayContext.hook('beforeRender',({renderer,scene,camera})=>{renderer.setRenderTarget(target);renderer.render(scene,camera);rendered++;});
      const offBad=gameplayContext.hook('afterRender',({renderer})=>{faultCalls++;renderer.setScissorTest(true);throw new Error('Expected render hook failure');});
      const offGood=gameplayContext.hook('afterRender',({renderer})=>{if(!renderer.getScissorTest())healthyCalls++;});
      Graphics.render(.016);Settings.value.post=true;Graphics.render(.016);Settings.value.post=false;
      off();offBad();offGood();target.dispose();
      let patchCalls=0;const original=Physics.blockIntersects;gameplayContext.patch('engine:Physics','blockIntersects',()=>{patchCalls++;throw new Error('Expected patch failure');});
      const result=Physics.blockIntersects({x:0,y:0,z:0,w:.3,h:1},0,0,0);Physics.blockIntersects({x:0,y:0,z:0,w:.3,h:1},0,0,0);
      const throwing={fail(){throw new Error('Expected original failure');}};gameplayContext.systems.register('gameplay:throws',throwing);gameplayContext.patch('gameplay:throws','fail',next=>next());let originalErrorPreserved=false;try{throwing.fail();}catch(e){originalErrorPreserved=e.message==='Expected original failure';}
      return {originalErrorPreserved,rendered,faultCalls,healthyCalls,state:!Game.renderer.getScissorTest()&&Game.renderer.getRenderTarget()===null,patchCalls,patchRestored:Physics.blockIntersects===original,result,reported:rt.diagnostics.some(e=>e.phase==='afterRender')};
    });assert.deepEqual(r,{originalErrorPreserved:true,rendered:2,faultCalls:1,healthyCalls:2,state:true,patchCalls:1,patchRestored:true,result:true,reported:true});
  });

  await t.test('invalid entity updates are isolated and destroy only the failing custom object',async()=>{
    const r=await page.evaluate(()=>{
      gameplayContext.classes.define('gameplay:BrokenUpdate',{extends:'gameplay:Beacon',methods:{update(){this.x=NaN;}}});
      const entity=gameplayContext.entities.spawn('gameplay:BrokenUpdate',{x:14,y:90,z:14}),mesh=entity.mesh;
      VoxelRuntime.objects.update(.016);
      return {removed:!VoxelRuntime.objects.records.has(entity),detached:mesh.parent===null,othersRemain:VoxelRuntime.objects.records.size>0,reported:VoxelRuntime.diagnostics.some(e=>e.phase==='entity:sync')};
    });assert.deepEqual(r,{removed:true,detached:true,othersRemain:true,reported:true});
  });

  await t.test('mod tasks survive worker-pool recreation and cancel on unregister without leaking handlers',async()=>{
    const r=await page.evaluate(async()=>{
      gameplayContext.workers.register('gameplay.slow',{category:'asset',handler:async function slow(p,job){for(let i=0;i<100;i++){await new Promise(r=>setTimeout(r,2));await job.cooperate();}return p;}});
      EngineWorkers.shutdown();WorkerIntegration.init();
      const preserved=EngineWorkers.registry.has('gameplay.flat')&&EngineWorkers.registry.has('gameplay.slow');
      const task=gameplayContext.workers.submit('gameplay.slow',{payload:{value:1}}),outcome=task.promise.catch(e=>e.code);EngineWorkers.unregister('gameplay.slow');
      const cancelled=await outcome;
      const spec=EngineWorkers.registry.get('gameplay.flat'),p={seed:'fallback',cx:0,cz:0,block:B.stone};
      const fallback=await EngineWorkers.submit('gameplay.flat',{payload:p,forceFallback:true}).promise;
      return {preserved,cancelled,removed:!EngineWorkers.registry.has('gameplay.slow'),fallback:fallback.blocks[69]===B.stone};
    });assert.deepEqual(r,{preserved:true,cancelled:'CANCELLED',removed:true,fallback:true});
  });

  await t.test('owner cleanup: patches, resources, UI, transport, tasks, instances, listeners and revoked contexts',async()=>{
    const r=await page.evaluate(async()=>{
      VoxelRuntime.dimensions.transition('engine:overworld',[8,90,8]);Game.paused=true;
      window.disposed=0;window.transportClosed=0;window.eventCount=0;
      gameplayContext.resources.register('gameplay:resource',{},()=>disposed++);
      gameplayContext.ui.mount(document.createElement('section'),':host { color:red }');
      gameplayContext.network.register('gameplay:transport',{send(){},subscribe(){return ()=>{};},close(){transportClosed++;}});
      gameplayContext.events.on('base:test',()=>eventCount++);baseContext.events.emit('base:test');
      const original=Physics.blockIntersects;gameplayContext.patch('engine:Physics','blockIntersects',()=>true);const patched=Physics.blockIntersects({},0,0,0);
      let preserved=false;try{await VoxelRuntime.mods.unload('gameplay');}catch(e){preserved=true;}
      await VoxelRuntime.mods.unload('gameplay',{discardState:true});baseContext.events.emit('base:test');
      let revoked=false;try{gameplayContext.classes.define('gameplay:Late');}catch(e){revoked=true;}
      await VoxelRuntime.mods.unload('extension');await VoxelRuntime.mods.unload('base');
      return {disposed,transportClosed,eventCount,patched,preserved,revoked,restored:Physics.blockIntersects===original,ui:document.querySelectorAll('[data-runtime-owner]').length,classes:VoxelRuntime.classes.list().filter(e=>e.owner!=='engine').length,objects:VoxelRuntime.objects.records.size,task:EngineWorkers.registry.has('gameplay.flat'),resources:VoxelRuntime.resources.size};
    });assert.deepEqual(r,{disposed:1,transportClosed:1,eventCount:1,patched:true,preserved:true,revoked:true,restored:true,ui:0,classes:0,objects:0,task:false,resources:0});
  });
  await t.test('reloading an owner never resurrects old contexts or stale unregister/patch closures',async()=>{
    const r=await page.evaluate(async()=>{
      const manifest={id:'reuse',version:'1.0.0',permissions:['systems','patch']},approval={trusted:true,grants:['systems','patch']};
      let oldOff,oldPatch;const original=Physics.blockIntersects;
      const old=await VoxelRuntime.mods.load(manifest,ctx=>{oldOff=ctx.systems.register('reuse:state',{generation:1});oldPatch=ctx.patch('engine:Physics','blockIntersects',(next,...args)=>next(...args));},approval);
      await VoxelRuntime.mods.unload('reuse');
      const current=await VoxelRuntime.mods.load(manifest,ctx=>{ctx.systems.register('reuse:state',{generation:2});ctx.patch('engine:Physics','blockIntersects',(next,...args)=>next(...args));},approval);
      oldOff();oldPatch();let revoked=false;try{old.systems.register('reuse:intrusion',{});}catch(e){revoked=true;}
      const generation=current.systems.get('reuse:state').generation,patchStillOwned=VoxelRuntime.patches.has('engine:Physics.blockIntersects');
      await VoxelRuntime.mods.unload('reuse');return {revoked,generation,patchStillOwned,restored:Physics.blockIntersects===original};
    });assert.deepEqual(r,{revoked:true,generation:2,patchStillOwned:true,restored:true});
  });

  await t.test('shipped architectural example imports, creates real objects/terrain and unloads cleanly',async()=>{
    const r=await page.evaluate(async()=>{
      const example=await import('/examples/runtime-mod.mjs');const ctx=await example.installRuntimeExample();
      const count=ctx.entities.list().length;await ctx.dimensions.transition('sample:flat');Game.paused=true;Game.ready=true;
      const objects=ctx.entities.list().map(o=>VoxelRuntime.classes.instances.get(o).id);const current=ctx.dimensions.current();
      const generated=await ctx.workers.submit('sample.flat',{payload:{seed:'example',cx:0,cz:0,block:B.stone}}).promise;
      await ctx.dimensions.transition('engine:overworld',[8,90,8]);Game.paused=true;Game.ready=true;
      await VoxelRuntime.mods.unload('sample',{discardState:true});
      return {count,current,objects,terrain:generated.blocks[69]===B.stone&&generated.blocks[70]===0,removed:!VoxelRuntime.classes.get('sample:Portal')};
    });assert.deepEqual(r,{count:2,current:'sample:flat',objects:['sample:Portal','sample:Beacon'],terrain:true,removed:true});
  });
  assert.deepEqual(errors,[]);
});
