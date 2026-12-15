const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createServer}=require('node:http'),JSZip=require('jszip');
const root=path.join(__dirname,'..'),dir=path.join(root,'examples/cubic-planet-mod'),math=require('../examples/cubic-planet-mod/lib/math'),C=require('../examples/cubic-planet-mod/lib/config'),kernel=require('../examples/cubic-planet-mod/lib/kernel');
function collect(p,prefix=''){return Object.fromEntries(fs.readdirSync(p,{withFileTypes:true}).flatMap(e=>e.isDirectory()?Object.entries(collect(path.join(p,e.name),prefix+e.name+'/')):[[prefix+e.name,fs.readFileSync(path.join(p,e.name),'utf8')]]));}
test('planet frames, shared density and configuration are deterministic and connected',()=>{
 for(let f=0;f<6;f++){const p=math.local(f,3,-7,32),v=math.project(p);assert.equal(v.face,f);assert.equal(v.u,3);assert.equal(v.v,-7);assert.equal(v.h,32);}
 let edges=0;for(let a=0;a<6;a++)for(let b=a+1;b<6;b++)if(math.dot(math.faces[a].n,math.faces[b].n)===0){const p=math.add(math.mul(math.faces[a].n,32),math.mul(math.faces[b].n,32)),pa=math.rounded(a,math.dot(p,math.faces[a].u),math.dot(p,math.faces[a].v),32,6),pb=math.rounded(b,math.dot(p,math.faces[b].u),math.dot(p,math.faces[b].v),32,6);pa.forEach((n,i)=>assert.ok(Math.abs(n-pb[i])<1e-8));edges++;}assert.equal(edges,12);
 for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){const p=[x*32,y*32,z*32],samples=math.faces.map((f,i)=>({f,i})).filter(o=>math.dot(p,o.f.n)===32).map(o=>math.rounded(o.i,math.dot(p,o.f.u),math.dot(p,o.f.v),32,6));for(const s of samples)s.forEach((n,i)=>assert.ok(Math.abs(n-samples[0][i])<1e-8));}
 assert.throws(()=>C.validate({biomes:[]}));assert.throws(()=>C.validate({size:80.5}));assert.throws(()=>C.validate({temperature:NaN}));assert.throws(()=>C.validate({structures:['village']}));
 const ids={bedrock:1,stone:2,snow_block:3,sand:4,grass_block:5,dirt:6,water:7,ice:8,oak_planks:9,chest:10,glowstone:11,stone_bricks:12},config=C.validate({size:64,relief:0,caves:false,oceans:false,structures:[]}),a=kernel(config,ids),b=kernel(config,ids);
 for(let f=0;f<6;f++){const pos=a.point(f,0,0,-1).map(Math.floor);assert.notEqual(a.block(...pos),0);const air=a.point(f,0,0,8).map(Math.floor);assert.equal(a.block(...air),0);assert.deepEqual(a.surface(pos),b.surface(pos));}
 assert.equal(a.block(0,0,0),ids.bedrock);assert.equal(a.block(300,300,300),0);const cast=require('../examples/cubic-planet-mod/lib/raycast');assert.equal(cast((x,y,z)=>y===180?1:0,[{},{}],[4.5,184,4.5],[0,-1,0],6).y,180);
});
test('atlas tile selection and UV directions rotate with all six gravity frames',async()=>{
 const frame=require('../examples/cubic-planet-mod/lib/orientation'),worker=require('../examples/cubic-planet-mod/lib/worker');
 const config=C.validate({size:64,relief:0,oceans:false,caves:false,structures:[]}),frames=kernel(config,{}).frames;
 const vertices=[[1,0,1],[1,0,0],[1,1,0],[1,1,1]];
 for(let f=0;f<6;f++){
  const [up,right]=frames[f],back=[right[1]*up[2]-right[2]*up[1],right[2]*up[0]-right[0]*up[2],right[0]*up[1]-right[1]*up[0]],o=frame(frames,f);
  assert.equal(o.face(up),2);assert.equal(o.face(up.map(n=>-n)),3);
  assert.equal(o.face(right),0);assert.equal(o.face(back),4);
  for(const local of vertices){const world=up.map((n,i)=>.5+right[i]*(local[0]-.5)+n*(local[1]-.5)+back[i]*(local[2]-.5));assert.deepEqual(o.uv(world,0),[1-local[2],local[1]]);}
  const cell=up.map(n=>n*37),id=2,defs=[{},{opaque:true,tiles:[1,1,1,1,1,1]},{opaque:true,tiles:[20,21,22,23,24,25],tint:{top:'grass'}}];
  const payload={config,ids:{stone:1,bedrock:1,grass_block:1,dirt:1,snow_block:1,sand:1},defs,cx:Math.floor(cell[0]/16),cy:Math.floor(cell[1]/16),cz:Math.floor(cell[2]/16),edits:[[cell.join(','),id]]};
  const data=await worker.direct(payload,{cooperate:async()=>{},check(){}}),generated=await worker.handler()(payload,{cooperate:async()=>{},check(){}});
  assert.deepEqual(data.tile,generated.tile);
  let top=0,side=0;
  for(let i=0;i<data.tile.length;i++)if(data.tile[i]>=20){const n=[...data.normal.slice(i*3,i*3+3)];assert.equal(data.tile[i],20+o.face(n));if(o.face(n)===2){assert.ok(data.tint[i*3]<1);top++;}else{assert.equal(data.tint[i*3],1);side++;}}
  assert.equal(top,4);assert.equal(side,20);
 }
});
test('atmosphere takes a long continuous ascent; daylight/night terrain stays readable',()=>{
 const {sample,SPACE_HEIGHT}=require('../examples/cubic-planet-mod/lib/atmosphere');let previous=1;
 for(let h=0;h<=SPACE_HEIGHT+100;h+=10){const p=sample(h);assert.ok(p.density<=previous+1e-8&&p.density>=0);assert.ok(previous-p.density<.02);previous=p.density;}
 assert.ok(sample(64).density>.9);assert.ok(sample(512).density>.6);assert.ok(sample(1200).density>.3);assert.equal(sample(SPACE_HEIGHT).density,0);assert.ok(SPACE_HEIGHT>=2000);
 for(const t of [0,6000,12000,18000])assert.ok(sample(0,t).terrainBrightness>=.58);
});
test('Cubic Planet actual trusted ZIP, six-face physics, shared edits, streaming, saves and cleanup',{timeout:240000},async t=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),server=createServer((q,r)=>{if(q.url!=='/'){r.writeHead(404);r.end();return;}r.end(html);});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const {chromium}=require('playwright-core'),m=require('@sparticuz/chromium'),bin=m.default||m,browser=await chromium.launch({executablePath:await bin.executablePath(),args:bin.args,headless:true});t.after(()=>browser.close());const page=await browser.newPage({viewport:{width:1000,height:760},hasTouch:true}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(/Shader Error|VALIDATE_STATUS/.test(e.text()))errors.push(e.text());});await page.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>ModPackages.ready&&Avatar.root);const zip=new JSZip();for(const [k,v]of Object.entries(collect(dir)))zip.file(k,v);const bytes=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});
 await t.test('imports inertly and requires explicit trust; activation does not change the ordinary world',async()=>{
  await page.evaluate(()=>ModUI.open('runtime'));await page.locator('#mods-file').setInputFiles({name:'cubic-planet.zip',mimeType:'application/zip',buffer:bytes});await page.waitForFunction(()=>!ModUI.busy);assert.equal(await page.evaluate(()=>VoxelRuntime.mods.records.has('cubic_planet')),false);await page.locator('[data-mod-id="cubic_planet"]').getByRole('button',{name:'Review & enable'}).click();await page.waitForFunction(()=>!ModUI.busy);await page.locator('#mods-confirm-trust').check();await page.locator('#mods-approve').click();await page.waitForFunction(()=>!ModUI.busy);assert.deepEqual(await page.evaluate(()=>({status:VoxelRuntime.mods.records.get('cubic_planet')?.status,dim:VoxelRuntime.dimensions.active,diag:VoxelRuntime.diagnostics})),{status:'active',dim:'engine:overworld',diag:[]});await page.locator('#mods-close').click();
  const entered=await page.evaluate(async()=>{window.nativePlanetLoop=Game.loop;Game.loop=()=>{};Settings.setDistance(2);Game.start('planet-source',null,{type:'flat',rules:{structures:false,hostiles:false}});window.planet=VoxelRuntime.systems['cubic_planet:planet'];window.baseWorldBlock=world.getBlock(0,64,0);window.sourcePlanetFar=Game.camera.far;return planet.enter({...planet.config.defaults,size:64,relief:0,rounding:6,structures:[],caves:false,oceans:false,detail:1});});assert.equal(entered,true);await page.evaluate(()=>{Game.running=Game.ready=true;Game.paused=false;TouchControls.enabled=true;for(const id of ['start','loading','pause'])document.getElementById(id).classList.add('hidden');planet.ready();window.stepPlanet=(n,dt=.016)=>{for(let i=0;i<n;i++)planet.current.G.update(dt);};});
 });
 await t.test('configuration fits a phone viewport, pauses/resumes without leaving the native pause overlay',async()=>{
  await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'◈ Cubic Planet · P'}).click();const dialog=page.getByRole('dialog',{name:'Cubic Planet configuration'});await dialog.waitFor({state:'visible'});const box=await dialog.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=391&&box.y>=0&&box.height<844,JSON.stringify(box));assert.equal(await page.evaluate(()=>Game.paused),true);await page.getByRole('button',{name:'Close planet configuration'}).click();assert.deepEqual(await page.evaluate(()=>({paused:Game.paused,overlay:!document.getElementById('pause').classList.contains('hidden')})),{paused:false,overlay:false});await page.setViewportSize({width:1000,height:760});
 });
 await t.test('settles and lands on all six actual voxel faces under six different gravity vectors',async()=>{
  const r=await page.evaluate(()=>{const {W,G}=planet.current;Input.reset();return planet.math.faces.map((f,i)=>{[player.x,player.y,player.z]=G.spawn(i);G.initialize({forward:f.v});stepPlanet(220);const pos=[player.x,player.y,player.z],up=G.state.up.toArray(),ground=player.onGround;G.camera(.1);return {face:W.state.kernel.face(pos),expected:i,ground,up,camera:Game.camera.up.toArray(),finite:Game.camera.quaternion.toArray().every(Number.isFinite),vel:G.state.velocity.toArray(),flying:player.flying,depth:W.state.kernel.surface(pos).depth};});});for(const row of r){assert.equal(row.face,row.expected,JSON.stringify(r));assert.ok(row.ground&&row.finite,JSON.stringify(r));assert.ok(Math.abs(row.depth)<2,JSON.stringify(r));}
 });
 await t.test('walks continuously across all twelve cube edges without coordinate remaps or a disconnected dimension',async()=>{
  const r=await page.evaluate(()=>{const {W,G}=planet.current,T=THREE,faces=planet.math.faces,rows=[],r=W.state.kernel.r;Input.reset();Input.keys.KeyW=true;for(let a=0;a<6;a++)for(let b=a+1;b<6;b++)if(planet.math.dot(faces[a].n,faces[b].n)===0){const start=W.state.kernel.point(a,planet.math.dot(faces[b].n,faces[a].u)*(r-12),planet.math.dot(faces[b].n,faces[a].v)*(r-12),.1);[player.x,player.y,player.z]=start;G.initialize({forward:faces[b].n});let maxStep=0,crossed=false;for(let i=0;i<550;i++){const before=new T.Vector3(player.x,player.y,player.z);G.update(.016);maxStep=Math.max(maxStep,before.distanceTo(new T.Vector3(player.x,player.y,player.z)));if(W.state.kernel.face([player.x,player.y,player.z])===b){crossed=true;break;}}rows.push({a,b,crossed,maxStep,dist:Math.hypot(player.x,player.y,player.z)});}Input.reset();return rows;});assert.equal(r.length,12);for(const row of r){assert.equal(row.crossed,true,JSON.stringify(r));assert.ok(row.maxStep<.5,JSON.stringify(row));}assert.equal(await page.evaluate(()=>VoxelRuntime.dimensions.active),'cubic_planet:world');
 });
 await t.test('all eight rounded corners have finite multi-axis gravity and collision, without a special map jump',async()=>{
  const r=await page.evaluate(()=>{const {W,G}=planet.current,rows=[],r=W.state.kernel.r;for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){const face=y>0?0:1,f=planet.math.faces[face],raw=[x*r,y*r,z*r],at=W.state.kernel.point(face,planet.math.dot(raw,f.u),planet.math.dot(raw,f.v),2);[player.x,player.y,player.z]=at;G.initialize();Input.reset();stepPlanet(160);rows.push({up:G.state.up.toArray(),ground:player.onGround,finite:[player.x,player.y,player.z].every(Number.isFinite)});}return rows;});for(const row of r){assert.ok(row.finite&&row.ground,JSON.stringify(r));assert.ok(row.up.filter(n=>Math.abs(n)>.1).length>=2,JSON.stringify(r));}
 });
 await t.test('block edits and containers share Cartesian neighbours on both sides of every face orientation',async()=>{
  const r=await page.evaluate(()=>{const {W,G}=planet.current,rows=[];for(let f=0;f<6;f++){const a=W.state.kernel.point(f,4,4,3).map(Math.floor);const placed=world.setBlock(...a,W.ids.chest),tile={type:'chest',slots:[{name:'diamond',count:2},...Array(26).fill(null)]};world.setTile(...a,tile);const saved=world.getTile(...a).slots[0].count;const removed=world.setBlock(...a,0);rows.push({placed,saved,removed,empty:world.getBlock(...a)===0});}return rows;});for(const row of r)assert.deepEqual(row,{placed:true,saved:2,removed:true,empty:true});
 });
 await t.test('actual mining/placement rays work below zero and beyond native Y=128 on every face',async()=>{
  const r=await page.evaluate(()=>{const {W,G}=planet.current,rows=[];for(let f=0;f<6;f++){[player.x,player.y,player.z]=G.spawn(f);G.initialize();stepPlanet(180);const eye=G.eye(),dir=G.state.up.clone().negate().toArray(),hit=Interaction.raycast(...eye,...dir,6);if(!hit){rows.push({f,hit:false});continue;}const old=world.getBlock(hit.x,hit.y,hit.z);Interaction.breakBlock(hit.x,hit.y,hit.z,false);const removed=world.getBlock(hit.x,hit.y,hit.z)===0;world.setBlock(hit.x,hit.y,hit.z,old);Interaction.target=hit;const at=W.state.kernel.point(f,8,8,3).map(Math.floor),n=planet.math.faces[f].n,axis=n.findIndex(v=>v!==0),face=axis*2+(n[axis]<0?1:0);world.setBlock(...at,W.ids.stone);Interaction.target={x:at[0],y:at[1],z:at[2],face};Game.mode='creative';Interaction.placeHeldBlock(Items.get('gold_block'));Game.mode='survival';const target=at.map((v,i)=>v+n[i]);rows.push({f,hit:true,removed,placed:world.getBlock(...target)===W.ids.gold_block});}return {rows};});for(const row of r.rows)assert.ok(row.hit&&row.removed&&row.placed,JSON.stringify(r));
 });
 await t.test('jumping, local-axis fluid neighbours, Steadfast and mod-owned entities use the planetary frame',async()=>{
  const r=await page.evaluate(()=>{const {W,G}=planet.current;Input.reset();[player.x,player.y,player.z]=G.spawn(1);G.initialize();stepPlanet(180);const y=player.y;Input.keys.Space=true;G.update(.016);Input.reset();stepPlanet(10);const jumped=player.y<y-.2;const source=W.state.kernel.point(1,6,6,8).map(Math.floor);W.state.ticks=[];world.setBlock(...source,W.ids.water);W.tick();const q=source.map((n,i)=>n+(i===1?1:0)),flow=world.getBlock(...q)===W.ids.water;const glow=W.state.kernel.point(1,7,7,3).map(Math.floor);world.setBlock(...glow,W.ids.glowstone);Interaction.target={x:glow[0],y:glow[1],z:glow[2]};Interaction.use();const buff=W.state.steadfast===30;const drop=planet.actors.drop(player.x+3,player.y,player.z,{name:'diamond',count:1});VoxelRuntime.update(.016);return {jumped,flow,buff,finite:[drop.x,drop.y,drop.z].every(Number.isFinite),entities:VoxelRuntime.objects.records.size};});assert.ok(r.jumped&&r.flow&&r.buff&&r.finite,JSON.stringify(r));
 });
 await t.test('asynchronous surface pre-generation persists real meshes, reports progress and cancels cleanly',async()=>{
  const r=await page.evaluate(async()=>{const {W}=planet.current;let progress=0;const result=await W.pregenerate('face',p=>{progress=p.done;if(progress===2)W.cancelPregen();});return {result,progress,bytes:W.cache.bytes,running:W.state.pregen.running,error:W.state.error};});assert.equal(r.progress,2,JSON.stringify(r));assert.ok(r.bytes>0,JSON.stringify(r));assert.equal(r.running,false);assert.equal(r.error,'');
 });
 await t.test('custom shared-pool mesh executes on worker and cooperative fallback; atlas geometry renders with space environment',async()=>{
  const r=await page.evaluate(async()=>{const {W,G}=planet.current;[player.x,player.y,player.z]=G.spawn(0);G.initialize();const c=player.x/16|0,payload=W.payload({cx:c,cy:Math.floor((player.y-4)/16),cz:0}),spec=EngineWorkers.registry.get('cubic_planet.mesh');const a=await EngineWorkers.submit('cubic_planet.mesh',{payload,priority:'high'}).promise,b=await EngineWorkers.submit('cubic_planet.mesh',{payload,forceFallback:true}).promise;const start=performance.now();while(performance.now()-start<12000){W.update();if([...W.state.chunks.values()].some(c=>c.mesh))break;await new Promise(r=>setTimeout(r,8));}G.camera(.1);Environment.update(.016);Graphics.render(.016);return {equal:a.position.length===b.position.length&&a.position.every((n,i)=>n===b.position[i]),verts:a.position.length/3,meshes:[...W.state.chunks.values()].filter(c=>c.mesh).length,material:W.material.uniforms.uAtlas.value===Atlas.texture,diag:VoxelRuntime.diagnostics};});assert.ok(r.equal&&r.verts>0&&r.meshes>0&&r.material,JSON.stringify(r));assert.deepEqual(r.diag,[]);assert.deepEqual(errors,[]);
 });
 await t.test('a one-block ledge is jumpable on all faces, with Heavy Boots and at 20 Hz',async()=>{
  const results=await page.evaluate(()=>{
   const {W,G}=planet.current,rows=[];Input.reset();player.flying=false;Game.mode='survival';
   for(let face=0;face<6;face++)for(const boots of [false,true]){
    const [up,right]=W.state.kernel.frames[face],back=new THREE.Vector3(...right).cross(new THREE.Vector3(...up)).toArray(),origin=up.map(n=>n*(W.state.kernel.r+(boots?20:8)));
    for(let u=-4;u<=7;u++)for(let v=-2;v<=2;v++)for(let h=0;h<=(u>=1?1:0);h++){
     const at=origin.map((n,i)=>Math.floor(n+right[i]*u+back[i]*v+up[i]*h));W.set(...at,W.ids.stone);
    }
    const base=origin.map((n,i)=>Math.floor(n)+.5+up[i]*.5001),start=base.map((n,i)=>n-right[i]*2);
    [player.x,player.y,player.z]=start;G.initialize({forward:right});W.state.boots=boots;W.state.steadfast=0;
    stepPlanet(10,.05);Input.keys.KeyW=true;stepPlanet(30,.05);
    const height0=new THREE.Vector3(...base).dot(new THREE.Vector3(...up));Input.keys.Space=true;G.update(.05);Input.keys.Space=false;
    let apex=0;for(let i=0;i<24;i++){G.update(.05);apex=Math.max(apex,new THREE.Vector3(player.x,player.y,player.z).dot(new THREE.Vector3(...up))-height0);}
    Input.reset();stepPlanet(30,.05);
    const height=new THREE.Vector3(player.x,player.y,player.z).dot(new THREE.Vector3(...up))-height0;
    rows.push({face,boots,apex,height,ground:player.onGround});
   }
   W.state.boots=false;return rows;
  });
  for(const r of results)assert.ok(r.apex>1.05&&r.height>.95&&r.height<1.1&&r.ground,JSON.stringify(results));
 });
 await t.test('jumping never tunnels through a low ceiling on any face',async()=>{
  const rows=await page.evaluate(()=>{const {W,G}=planet.current,out=[];Input.reset();Game.mode='survival';player.flying=false;
   for(let f=0;f<6;f++){
    const [up,right]=W.state.kernel.frames[f],back=new THREE.Vector3(...right).cross(new THREE.Vector3(...up)).toArray(),origin=up.map(n=>n*(W.state.kernel.r+34));
    for(const h of [0,3])for(let u=-2;u<=2;u++)for(let v=-2;v<=2;v++)W.set(...origin.map((n,i)=>Math.floor(n+right[i]*u+back[i]*v+up[i]*h)),W.ids.stone);
    const start=origin.map((n,i)=>Math.floor(n)+.5+up[i]*.5001);[player.x,player.y,player.z]=start;G.initialize({forward:right});stepPlanet(10,.05);Input.keys.Space=true;let max=0;
    for(let i=0;i<40;i++){G.update(.05);max=Math.max(max,[player.x,player.y,player.z].reduce((sum,n,j)=>sum+(n-start[j])*up[j],0));}Input.reset();stepPlanet(10,.05);out.push({f,max,ground:player.onGround});
   }return out;
  });for(const r of rows)assert.ok(r.max<.22&&r.ground,JSON.stringify(rows));
 });
 await t.test('all faces have a lit sky; atmosphere fades to space without altitude respawn and restores render state',async()=>{
  const results=await page.evaluate(()=>{
   const {W,G,env}=planet.current,rows=[];W.state.time=6000;W.state.weather=0;
   for(let f=0;f<6;f++){
    [player.x,player.y,player.z]=G.spawn(f);G.initialize();G.camera(.1);
    const before={fog:Game.scene.fog,background:Game.scene.background,color:Game.renderer.getClearColor(new THREE.Color()).getHex()};
    Graphics.render(.016);const gl=Game.renderer.getContext(),size=Game.renderer.getDrawingBufferSize(new THREE.Vector2()),pixel=new Uint8Array(4);gl.readPixels(size.x>>1,Math.floor(size.y*.95),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);rows.push({f,pixel:[...pixel],...env.profile,brightness:W.material.uniforms.uSkyBright.value,restored:Game.scene.fog===before.fog&&Game.scene.background===before.background&&Game.renderer.getClearColor(new THREE.Color()).getHex()===before.color});
   }
   const levels=[];Game.mode='creative';player.flying=true;
   for(const h of [64,512,1200,2400]){[player.x,player.y,player.z]=W.state.kernel.point(0,0,0,h);G.initialize();G.update(.016);G.camera(.1);Graphics.render(.016);levels.push({...env.profile,y:player.y,far:Game.camera.far});}
   player.flying=false;Game.mode='survival';return {rows,levels,diagnostics:VoxelRuntime.diagnostics};
  });
  for(const r of results.rows)assert.ok(r.day>.99&&r.density>.99&&r.brightness>.95&&r.pixel[2]>35&&r.restored,JSON.stringify(results));
  assert.ok(results.levels[0].density>.9);assert.ok(results.levels[2].density>.3);assert.equal(results.levels[3].density,0);assert.ok(results.levels[3].y>2400&&results.levels[3].far>6000);assert.deepEqual(results.diagnostics,[]);assert.deepEqual(errors,[]);
 });
 await t.test('save/load preserves shared edited volume, gravity frame, loot and normal source snapshot',async()=>{
  const r=await page.evaluate(()=>{const {W,G}=planet.current,a=W.state.kernel.point(1,3,3,3).map(Math.floor);world.setBlock(...a,W.ids.gold_block);window.savedPlanet=Save.serialize();Save.validate(savedPlanet);const snapshot=JSON.stringify(savedPlanet.runtime.dimensions.find(d=>d.id==='cubic_planet:world').state);const applied=Save.apply(savedPlanet);Game.ready=true;Game.paused=false;return {applied,id:VoxelRuntime.dimensions.active,preserved:world.getBlock(...a)===planet.current.W.ids.gold_block,frame:planet.current.G.state.forward.toArray().every(Number.isFinite),snapshot:snapshot.length};});assert.ok(r.applied&&r.preserved&&r.frame,JSON.stringify(r));assert.equal(r.id,'cubic_planet:world');
 });
 await t.test('real RAF game loop loads the bottom face without native upright collision teleport',async()=>{
  await page.evaluate(()=>{const {G}=planet.current;[player.x,player.y,player.z]=G.spawn(1);G.initialize();Game.ready=false;Game.paused=false;Input.reset();Game.loop=window.nativePlanetLoop;Game.last=performance.now();Game.loop(performance.now());});await page.waitForTimeout(1200);const r=await page.evaluate(()=>{Game.loop=()=>{};return {ready:Game.ready,y:player.y,finite:Game.camera.quaternion.toArray().every(Number.isFinite),diag:VoxelRuntime.diagnostics};});assert.ok(r.ready&&r.y<0&&r.finite,JSON.stringify(r));assert.deepEqual(r.diag,[]);assert.deepEqual(errors,[]);
 });
 await t.test('return/unload restores ordinary terrain and methods, disposes resources and removes UI/worker registrations',async()=>{
  const r=await page.evaluate(async()=>{const left=await planet.leave();const ordinary=VoxelRuntime.dimensions.active==='engine:overworld'&&!planet.active;await VoxelRuntime.mods.unload('cubic_planet',{discardState:true});return {left,ordinary,own:!!Object.getOwnPropertyDescriptor(world,'getBlock'),farRestored:Game.camera.far===window.sourcePlanetFar,registered:EngineWorkers.registry.has('cubic_planet.mesh'),ui:document.querySelectorAll('[data-runtime-owner=cubic_planet]').length,diag:VoxelRuntime.diagnostics};});assert.ok(r.left&&r.ordinary,JSON.stringify(r));assert.equal(r.own,false);assert.equal(r.farRestored,true);assert.equal(r.registered,false);assert.equal(r.ui,0);assert.deepEqual(r.diag,[]);assert.deepEqual(errors,[]);
 });
 await page.evaluate(()=>{Game.stop();EngineWorkers.shutdown();});
});
