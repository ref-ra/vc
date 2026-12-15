// Real classic Blob Workers; no mocked engine or alternative rendering path.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright-core');
const mod=require('@sparticuz/chromium'),binary=mod.default||mod;

test('worker foundation: scheduling, protocol, ownership, recovery and engine integration',{timeout:240000},async t=>{
  const html=readFileSync(join(__dirname,'../index.html'),'utf8');
  const server=createServer((req,res)=>{if(req.url==='/resourcepack.zip'){res.writeHead(404);res.end();return;}res.setHeader('Content-Type','text/html');res.end(html);});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||await binary.executablePath(),args:binary.args,headless:true});t.after(()=>browser.close());
  const errors=[];
  const route=c=>c.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
  const context=await browser.newContext({viewport:{width:640,height:360},hasTouch:true});await route(context);
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  const url=`http://127.0.0.1:${server.address().port}`;
  await page.goto(url);await page.waitForFunction(()=>EngineWorkers&&Avatar.root);
  await page.evaluate(()=>{
    window.newTestPool=options=>{
      const pool=new WorkerManager({limit:1,...options});
      pool.register('test.job',{category:'entity',validate:p=>p&&typeof p.value==='string',
        handler:async function job(p,ctx){
          const start=performance.now();while(performance.now()-start<(p.delay||0)){ctx.progress(.5);await new Promise(r=>setTimeout(r,3));await ctx.cooperate();}
          if(p.fail)throw new Error('Expected task error');return p.value;
        }});return pool;
    };
    window.testPool=newTestPool();
  });
  t.after(async()=>{if(!page.isClosed())await page.evaluate(()=>{testPool.shutdown();EngineWorkers.shutdown();}).catch(()=>{});});

  await t.test('lazy initialization, registration, priority/proximity ordering, dedupe and result IDs',async()=>{
    const r=await page.evaluate(async()=>{
      const m=testPool,initial=m.snapshot().active,order=[];
      const jobs=[['background',4,0],['low',3,0],['far',1,20],['normal',2,0],['critical',0,0],['near',1,1]].map(([value,priority,distance])=>m.submit('test.job',{payload:{value},priority,distance,key:value}));
      const duplicate=m.submit('test.job',{payload:{value:'not executed'},key:'near'});
      for(const h of jobs)h.promise.then(v=>order.push(v));
      const values=await Promise.all(jobs.map(h=>h.promise));m.requestStatus();const snapshot=m.snapshot();
      const plugin={async compute(p){return p.value;}};m.register('environment.method',{category:'environment',handler:plugin.compute});
      const method=await m.submit('environment.method',{payload:{value:'method works'}}).promise;
      return{initial,order,values,method,duplicate:duplicate.id===jobs[5].id,ids:new Set(jobs.map(h=>h.requestId)).size,snapshot};
    });assert.equal(r.initial,0);assert.equal(r.method,'method works');assert.deepEqual(r.order,['critical','near','far','normal','low','background']);assert.equal(r.duplicate,true);assert.equal(r.ids,6);assert.equal(r.snapshot.mode,'workers');assert.equal(r.snapshot.metrics.completed,6);assert.equal(r.snapshot.metrics.initializationFailures,0);assert.equal(r.snapshot.active,1);
  });

  await t.test('queued/running cancellation, replacement, scope cancellation and bounded progress',async()=>{
    const r=await page.evaluate(async()=>{
      const m=testPool;let progress=0;
      const running=m.submit('test.job',{payload:{value:'running',delay:300},onProgress:()=>progress++});
      const queued=m.submit('test.job',{payload:{value:'queued'},key:'replace',scope:'test-scope',priority:'background'});
      const replaced=m.submit('test.job',{payload:{value:'replacement'},key:'replace',scope:'test-scope',replace:true,priority:'background'});
      const old=await queued.promise.catch(e=>e.code);m.cancelScope('test-scope');const scope=await replaced.promise.catch(e=>e.code);
      await new Promise(r=>setTimeout(r,140));running.cancel();const active=await running.promise.catch(e=>e.code);
      const next=await m.submit('test.job',{payload:{value:'after cancel'}}).promise;
      return{old,scope,active,next,progress,cancelled:m.metrics.cancelled,pending:m.tasks.size};
    });assert.deepEqual([r.old,r.scope,r.active],['CANCELLED','CANCELLED','CANCELLED']);assert.equal(r.next,'after cancel');assert.ok(r.progress<=3);assert.ok(r.cancelled>=3);assert.equal(r.pending,0);
  });

  await t.test('critical work preempts replayable background snapshots without duplicating completion',async()=>{
    const r=await page.evaluate(async()=>{
      const m=testPool,order=[];const slow=m.submit('test.job',{priority:'background',payloadFactory:()=>({payload:{value:'slow',delay:250}})});
      slow.promise.then(v=>order.push(v));await new Promise(r=>setTimeout(r,25));
      const fast=m.submit('test.job',{priority:'critical',payload:{value:'fast'}});fast.promise.then(v=>order.push(v));
      await Promise.all([slow.promise,fast.promise]);return{order,preemptions:m.metrics.preemptions,pending:m.tasks.size};
    });assert.deepEqual(r.order,['fast','slow']);assert.ok(r.preemptions>=1);assert.equal(r.pending,0);
  });

  await t.test('task errors, worker crash and malformed responses recover with a bounded failure history',async()=>{
    const r=await page.evaluate(async()=>{
      const m=testPool;
      const taskError=await m.submit('test.job',{payload:{value:'bad',fail:true}}).promise.catch(e=>e.code);
      m.register('test.crash',{category:'physics',handler:async function crash(){setTimeout(()=>{throw new Error('Expected worker crash');},0);await new Promise(()=>{});}});
      const crash=await m.submit('test.crash',{payload:{}}).promise.catch(e=>e.code);
      const recovered=await m.submit('test.job',{payload:{value:'recovered'}}).promise;
      const broken=m.submit('test.job',{payload:{value:'invalid response',delay:200}});
      await new Promise(r=>setTimeout(r,20));const slot=m.slots.find(s=>s.task?.id===broken.id);
      m.receive(slot,{v:1,kind:'result',taskId:'wrong-task-id',requestId:broken.requestId,result:'bad'});
      const malformed=await broken.promise.catch(e=>e.code);const after=await m.submit('test.job',{payload:{value:'after malformed'}}).promise;
      let invalid=false;try{m.submit('test.job',{payload:{value:3}});}catch(_){invalid=true;}
      return{taskError,crash,recovered,malformed,after,invalid,restarts:m.metrics.restarts,history:m.snapshot().failures.length};
    });assert.equal(r.taskError,'TASK_ERROR');assert.equal(r.crash,'WORKER_FAILURE');assert.equal(r.malformed,'WORKER_FAILURE');assert.equal(r.recovered,'recovered');assert.equal(r.after,'after malformed');assert.equal(r.invalid,true);assert.ok(r.restarts>=2);assert.ok(r.history>=2&&r.history<=8);
  });

  await t.test('large ArrayBuffers transfer ownership; live input is preserved and SAB is optional',async()=>{
    const r=await page.evaluate(async()=>{
      const m=new WorkerManager({limit:1});m.register('asset.bytes',{category:'asset',handler:async function bytes(p){p.bytes[0]++;return p.bytes;}});
      const live=new Uint8Array(2*1024*1024);live.fill(7);const owned=live.slice();
      const result=await m.submit('asset.bytes',{payload:{bytes:owned},transfer:[owned.buffer]}).promise;
      const r={detached:owned.byteLength===0,preserved:live[0]===7,result:result instanceof Uint8Array&&result.length===live.length&&result[0]===8&&result[result.length-1]===7,
        sent:m.metrics.bytesSent,received:m.metrics.bytesReceived,sab:m.sharedBuffer(16)===null||crossOriginIsolated};m.shutdown();return r;
    });assert.equal(r.detached,true);assert.equal(r.preserved,true);assert.equal(r.result,true);assert.equal(r.sent,2097152);assert.equal(r.received,2097152);assert.equal(r.sab,true);
  });

  await t.test('worker constructor failures, init timeouts, task timeouts and idle cleanup are safe',async()=>{
    const r=await page.evaluate(async()=>{
      const blocked=newTestPool({workerFactory:()=>{throw new Error('CSP blocks workers');}});
      const value=await blocked.submit('test.job',{payload:{value:'fallback'}}).promise;
      const hanging=newTestPool({initTimeout:25,workerFactory:()=>({postMessage(){},terminate(){}})});
      const timeoutFallback=await hanging.submit('test.job',{payload:{value:'init fallback'}}).promise;
      const timeoutPool=newTestPool({taskTimeout:30,idleTimeout:30});
      const timedOut=await timeoutPool.submit('test.job',{payload:{value:'timeout',delay:500}}).promise.catch(e=>e.code);
      const after=await timeoutPool.submit('test.job',{payload:{value:'next'}}).promise;
      await new Promise(r=>setTimeout(r,70));
      const result={value,timeoutFallback,timedOut,after,idle:timeoutPool.slots.length,blocked:blocked.metrics.initializationFailures,hanging:hanging.metrics.initializationFailures};
      blocked.shutdown();hanging.shutdown();timeoutPool.shutdown();return result;
    });assert.equal(r.value,'fallback');assert.equal(r.timeoutFallback,'init fallback');assert.equal(r.timedOut,'WORKER_FAILURE');assert.equal(r.after,'next');assert.equal(r.idle,0);assert.equal(r.blocked,1);assert.equal(r.hanging,1);
  });

  await t.test('cooperative fallback yields, preempts and cancels without spawning workers',async()=>{
    const r=await page.evaluate(async()=>{
      const m=newTestPool();m.enabled=false;let ticks=0;const timer=setInterval(()=>ticks++,2),order=[];
      const slow=m.submit('test.job',{priority:'background',payloadFactory:()=>({payload:{value:'slow',delay:120}})});slow.promise.then(v=>order.push(v));
      await new Promise(r=>setTimeout(r,20));const fast=m.submit('test.job',{priority:'critical',payload:{value:'fast'}});fast.promise.then(v=>order.push(v));
      await Promise.all([slow.promise,fast.promise]);const cancelled=m.submit('test.job',{payload:{value:'cancel',delay:200}});await new Promise(r=>setTimeout(r,10));cancelled.cancel();const code=await cancelled.promise.catch(e=>e.code);
      clearInterval(timer);const result={order,ticks,code,preemptions:m.metrics.preemptions,workers:m.slots.length};m.shutdown();return result;
    });assert.deepEqual(r.order,['fast','slow']);assert.ok(r.ticks>5);assert.ok(r.preemptions>=1);assert.equal(r.code,'CANCELLED');assert.equal(r.workers,0);
  });

  await t.test('queue backpressure reserves higher-priority work and stalled fallback tasks cannot lock the lane',async()=>{
    const r=await page.evaluate(async()=>{
      const m=newTestPool();m.enabled=false;const queued=Array.from({length:128},(_,i)=>m.submit('test.job',{payload:{value:String(i)},priority:'background'}));
      const critical=m.submit('test.job',{payload:{value:'critical at capacity'},priority:'critical'});const value=await critical.promise;
      const evicted=await queued[0].promise.catch(e=>e.code);m.shutdown();
      const slow=new WorkerManager({taskTimeout:25});slow.enabled=false;slow.register('test.hang',{category:'storage',handler:async function hang(){await new Promise(()=>{});}});
      slow.register('test.next',{category:'asset',handler:async function next(){return 7;}});
      const code=await slow.submit('test.hang',{payload:{}}).promise.catch(e=>e.code);const after=await slow.submit('test.next',{payload:{}}).promise;slow.shutdown();
      return{value,evicted,code,after};
    });assert.deepEqual(r,{value:'critical at capacity',evicted:'CANCELLED',code:'TASK_TIMEOUT',after:7});
  });

  await t.test('shared terrain and geometry kernels match worker outputs including normals and all material buffers',async()=>{
    const r=await page.evaluate(async()=>{
      const terrain=[];
      for(const [seed,cx,cz]of[['worker-parity',-2,3],['frozen-sea',0,0],['mountain-range',12,-7]]){
        const local=Object.create(Terrain);local.init(seed);const c=new Chunk(cx,cz),cols=drainSteps(local.generateBaseSteps(c));
        const result=await EngineWorkers.submit('world.generate',{payload:{seed,cx,cz}}).promise;
        terrain.push(['blocks','meta','height','biomes'].every(k=>c[k].every((v,i)=>v===result[k][i]))&&JSON.stringify(cols)===JSON.stringify(result.cols));
      }
      world.reset('mesh-parity');Game.running=Game.ready=Game.paused=true;
      for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){const c=new Chunk(x,z);c.state=CH_LIT;c.sky.fill(15);world.chunks.set(c.key,c);}
      const names=['stone','glass','water','short_grass','oak_leaves','torch','ladder','oak_door','wheat','redstone_wire','lever','snow','farmland','packed_earth','sandstone_bricks','slate_tiles','carved_oak_planks','carrot_crop'];
      names.forEach((name,i)=>{if(B[name]!==undefined)world.setBlock(1+i%7*2,80,1+Math.floor(i/7)*3,B[name],i%3,SET_SILENT);});
      for(const c of world.chunks.values())c.recomputeHeights();const c=world.getChunk(0,0);
      const reference=drainSteps(Mesher.buildDataSteps(c)),p=WorkerIntegration.meshPayload(c);
      const result=await EngineWorkers.submit('chunk.mesh',p).promise;
      let match=true,normalMatch=true;
      for(const name of['opaque','water','glass']){
        if(!reference[name]||!result[name]){match=match&&reference[name]===result[name];continue;}
        for(const key of['position','normal','uv','tile','light','tint','surface','emissionColor','index'])match=match&&reference[name][key].length===result[name][key].length&&reference[name][key].every((v,i)=>Math.abs(v-result[name][key][i])<1e-6);
        const g=meshGeometry(result[name]),normal=g.getAttribute('normal').array.slice();g.computeVertexNormals();normalMatch=normalMatch&&normal.every((v,i)=>Math.abs(v-g.getAttribute('normal').array[i])<1e-6);g.dispose();
      }
      return{terrain,match,normalMatch,opaque:!!result.opaque,water:!!result.water,glass:!!result.glass,mode:EngineWorkers.snapshot().mode,failed:EngineWorkers.metrics.failed};
    });assert.ok(r.terrain.every(Boolean));for(const k of['match','normalMatch','opaque','water','glass'])assert.equal(r[k],true,k);assert.equal(r.mode,'workers');assert.equal(r.failed,0);
  });

  await t.test('ordered decoration and pending cross-chunk features match synchronous generation',async()=>{
    const r=await page.evaluate(async()=>{
      const coordinates=[[0,0],[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,-1]];
      function setup(){world.reset('worker-decoration-order');Terrain.init(world.seed);for(const [x,z]of coordinates)world.chunks.set(chunkKey(x,z),new Chunk(x,z));}
      function fingerprint(){return JSON.stringify({chunks:[...world.chunks.values()].map(c=>({blocks:Array.from(c.blocks),meta:Array.from(c.meta),height:Array.from(c.height),biomes:Array.from(c.biomes),tiles:[...c.tiles]})),pending:[...world.pendingFeatures]});}
      setup();for(const c of world.chunks.values())Terrain.generateChunk(c);const expected=fingerprint();
      setup();const chunks=[...world.chunks.values()];for(const c of chunks)WorkerIntegration.generation(c,1);await Promise.all(chunks.map(c=>c.generationTask.promise));
      for(const c of chunks){const d=c.baseReady;c.baseReady=null;c.blocks=d.blocks;c.meta=d.meta;c.biomes=d.biomes;c.height=d.height;Terrain.finishGeneration(c,d.cols);}
      return{same:expected===fingerprint(),count:chunks.length};
    });assert.deepEqual(r,{same:true,count:7});
  });

  await t.test('edits/neighbours/atlas/world changes invalidate in-flight work without ghost meshes',async()=>{
    const r=await page.evaluate(async()=>{
      const c=world.getChunk(0,0);Mesher.buildChunk(c);const token=WorkerIntegration.meshToken(c);
      WorkerIntegration.mesh(c,0);const obsolete=c.meshTask;
      world.setBlock(15,81,15,B.glass,0,SET_NO_NOTIFY);world.setBlock(16,81,15,B.stone,0,SET_NO_NOTIFY);ChunkManager.flushEdits();
      await obsolete.promise.catch(()=>{});
      const edited=c.meshRevision===c.revision&&!c.dirty&&!!c.glassMesh&&!WorkerIntegration.current(c,token);
      WorkerIntegration.mesh(c,0);const atlasTask=c.meshTask;WorkerIntegration.refreshAtlas();await atlasTask.promise.catch(()=>{});
      const atlasCancelled=!c.meshTask&&!c.meshReady;
      WorkerIntegration.mesh(c,0);const worldTask=c.meshTask,epoch=world.epoch;world.reset('new-worker-world');await worldTask.promise.catch(()=>{});
      const switched=world.epoch!==epoch&&world.chunks.size===0&&!c.meshReady&&!EngineWorkers.tasks.has(worldTask.id);
      const fresh=await EngineWorkers.submit('world.generate',{payload:{seed:'new-worker-world',cx:0,cz:0}}).promise;
      return{edited,atlasCancelled,switched,fresh:fresh.blocks.length===CHUNK_VOL};
    });assert.deepEqual(r,{edited:true,atlasCancelled:true,switched:true,fresh:true});
  });

  await t.test('movement prunes obsolete preparation and scope cancellation removes running generation',async()=>{
    const r=await page.evaluate(async()=>{
      world.reset('worker-movement');Terrain.init(world.seed);Game.running=Game.ready=Game.paused=true;
      const c=new Chunk(0,0);world.chunks.set(c.key,c);WorkerIntegration.generation(c,0);const handle=c.generationTask;
      ChunkManager.pcx=12;ChunkManager.pcz=12;ChunkManager.setRenderDistance(2);ChunkManager.scan();await handle.promise.catch(()=>{});
      const pruned=!c.generationTask&&!c.baseReady&&world.getChunk(0,0)!==c;
      const next=world.getChunk(12,12);WorkerIntegration.generation(next,0);const pending=next.generationTask;
      world.reset('worker-world-after-pending');await pending.promise.catch(()=>{});
      const scoped=world.chunks.size===0&&!next.baseReady&&!EngineWorkers.tasks.has(pending.id);
      return{pruned,scoped};
    });assert.deepEqual(r,{pruned:true,scoped:true});
  });

  await t.test('worker save/load preparation preserves exact legacy JSON, escapes and world-write guards',async()=>{
    const r=await page.evaluate(async()=>{
      Game.seed='escaped-"seed\\\\[]';Sky.time=0;
      const reference=Save.serialize(),snapshot=Save.snapshot();
      const result=await WorkerIntegration.storage('storage.encode',snapshot,{priority:'background'});
      const decoded=await WorkerIntegration.storage('storage.decode',{raw:result.b64});
      const jsonDecoded=await WorkerIntegration.storage('storage.decode',{raw:' \n'+JSON.stringify(reference)+' \n'});
      const same=JSON.stringify(decoded)===JSON.stringify(reference)&&JSON.stringify(jsonDecoded)===JSON.stringify(reference);
      const before=localStorage.getItem(Save.KEY),pending=Save.save(true);world.reset('do-not-overwrite');const saved=await pending;
      return{same,saved,guard:localStorage.getItem(Save.KEY)===before,midnight:decoded.time===0};
    });assert.deepEqual(r,{same:true,saved:false,guard:true,midnight:true});
  });

  await t.test('CPU preparation responsiveness comparison (not a hardware FPS benchmark)',async()=>{
    const r=await page.evaluate(async()=>{
      async function measure(work){let ticks=0,maxGap=0,last=performance.now();const timer=setInterval(()=>{const now=performance.now();maxGap=Math.max(maxGap,now-last);last=now;ticks++;},2);const start=performance.now();await work();await new Promise(r=>setTimeout(r,8));clearInterval(timer);return{elapsed:performance.now()-start,ticks,maxGap};}
      const sync=await measure(async()=>{for(let i=0;i<20;i++){const terrain=Object.create(Terrain);terrain.init('responsiveness');drainSteps(terrain.generateBaseSteps(new Chunk(i,0)));}});
      const threaded=await measure(()=>Promise.all(Array.from({length:20},(_,i)=>EngineWorkers.submit('world.generate',{payload:{seed:'responsiveness',cx:i,cz:0},priority:'low'}).promise)));
      return{sync,threaded,mode:EngineWorkers.snapshot().mode};
    });assert.equal(r.mode,'workers');assert.ok(r.threaded.ticks>2);t.diagnostic(`20 base chunks: synchronous ${r.sync.elapsed.toFixed(1)} ms / max timer gap ${r.sync.maxGap.toFixed(1)} ms; worker ${r.threaded.elapsed.toFixed(1)} ms / max timer gap ${r.threaded.maxGap.toFixed(1)} ms. Software Chromium, includes worker scheduling.`);
  });

  await t.test('Worker/SAB-unavailable phone fallback stays playable, cancellable and save-compatible',async()=>{
    const mobile=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});await route(mobile);
    await mobile.addInitScript(()=>{window.Worker=undefined;window.SharedArrayBuffer=undefined;});
    const mp=await mobile.newPage();mp.on('pageerror',e=>errors.push(e.message));await mp.goto(url);await mp.waitForFunction(()=>EngineWorkers);
    await mp.locator('#worlds-new').tap();
    await mp.locator('#rd-input').fill('2');await mp.locator('#mode-select').selectOption('creative');await mp.locator('#seed-input').fill('worker-fallback');await mp.locator('#btn-play').tap();
    await mp.waitForFunction(()=>Game.ready,null,{timeout:120000});
    const r=await mp.evaluate(async()=>{
      Game.pause();const x=Math.floor(player.x)+2,z=Math.floor(player.z),y=110;
      world.setBlock(x,y,z,B.stone,0,SET_NO_NOTIFY);ChunkManager.flushEdits();Interaction.target={x,y,z};Interaction.useCooldown=0;Interaction.mine(.2);ChunkManager.flushEdits();
      const edits=world.getBlock(x,y,z)===AIR&&world.chunkAt(x,z).meshRevision===world.chunkAt(x,z).revision;
      const saved=await Save.save(true),loaded=await Save.loadData();
      const box={x:x-.5,y,z:z+.5,w:.3,h:1.8,vx:0,vy:0,vz:0,onGround:false,stepHeight:0};Physics.move(box,.1,0,0);
      return{mode:EngineWorkers.snapshot().mode,active:EngineWorkers.slots.length,completed:EngineWorkers.metrics.completed,edits,saved,seed:loaded.seed,physics:Number.isFinite(box.x),controls:TouchControls.enabled};
    });assert.equal(r.mode,'cooperative');assert.equal(r.active,0);assert.ok(r.completed>10);assert.equal(r.edits,true);assert.equal(r.saved,true);assert.equal(r.seed,'worker-fallback');assert.equal(r.physics,true);assert.equal(r.controls,true);await mobile.close();
  });
  assert.deepEqual(errors,[]);
});
