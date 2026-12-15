const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createServer}=require('node:http');
const {chromium}=require('playwright-core'),m=require('@sparticuz/chromium'),binary=m.default||m;
test('native Life Towns, remembered reputation, events, personalities and Rager mounts',{timeout:300000},async t=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');for(const name of ['life-sites','life-actors','life-towns'])assert.ok(html.includes(fs.readFileSync(path.join(__dirname,'../runtime/'+name+'.js'),'utf8')));
 const server=createServer((q,r)=>{r.setHeader('Content-Type','text/html');r.end(q.url==='/'?html:'');});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args,headless:true});t.after(()=>browser.close());const page=await browser.newPage({viewport:{width:1100,height:760},hasTouch:true}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(/Shader Error|VALIDATE_STATUS/.test(e.text()))errors.push(e.text());});
 await page.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>ModPackages.ready&&Avatar.root);await page.evaluate(()=>{
  Game.loop=()=>{};Game.start('life-test',null,{type:'flat',rules:{structures:true,hostiles:true}});Game.running=Game.ready=true;Game.paused=false;TouchControls.enabled=true;
  window.lifeReset=(variant=0,kind='life_town')=>{
   for(const id of ['start','pause','loading','settings'])$(id).classList.add('hidden');Input.reset();VoxelRuntime.objects.clear();Mobs.clear();Entities.clear();world.reset('life-test');Terrain.init('life-test','flat');Scheduler.clear();ChunkManager.pcx=0;ChunkManager.pcz=0;ChunkManager.needsScan=false;Game.ready=Game.running=true;Game.paused=false;Game.mode='survival';Game.worldInfo.rules={structures:true,hostiles:true};LifeTowns.restore();LifeNav.budget=10000;WorldEventDirector.timer=1e6;
   for(let cx=-4;cx<=4;cx++)for(let cz=-4;cz<=4;cz++){const c=new Chunk(cx,cz);c.state=CH_LIT;c.sky.fill(15);c.biomes.fill(BIO_PLAINS);for(let x=0;x<16;x++)for(let z=0;z<16;z++)for(let y=60;y<=63;y++)c.blocks[bidx(x,y,z)]=y===63?B.grass_block:B.stone;c.recomputeHeights();world.chunks.set(c.key,c);}world.lastChunk=null;
   const site={id:'life.fixture',kind,x:0,y:64,z:0,variant,seed:123+variant,name:'Fixture '+variant};const plan=LifeSites.plan(site);
   for(const [key,blocks]of plan.chunks){const c=world.chunks.get(key);if(!c)throw Error('Missing fixture chunk '+key);for(const p of blocks){c.blocks[bidx(p.x&15,p.y,p.z&15)]=p.id;c.meta[bidx(p.x&15,p.y,p.z&15)]=p.meta;}c.recomputeHeights();c.lifeSite={...site};}
   for(const p of plan.tiles)world.getChunk(p.x>>4,p.z>>4).tiles.set(bidx(p.x&15,p.y,p.z&15),structuredClone(p.data));
   Player.reset([.5,64,5.5]);player.inventory.fill(null);const town=LifeTowns.ensure(site);LifeTowns.nearby=town;LifeTowns.activate(town);return town;
  };
  window.lifeStep=(seconds,dt=.05)=>{for(let i=0;i<Math.ceil(seconds/dt);i++){LifeNav.budget=100;LifeTowns.clock+=dt;WorldEventDirector.update(dt);VoxelRuntime.objects.update(dt);Entities.update(dt);player.damageTimer=Math.max(0,player.damageTimer-dt);}};
  window.lifeActor=(kind,x=2,z=3,profile='friendly',extra={})=>{const key='test.'+kind+'.'+VoxelRuntime.objects.serial;return VoxelRuntime.objects.spawn('engine:LifeActor',{kind,x,y:64,z,key,town:'life.fixture',home:{x,y:64,z},personality:Personality.create(key,profile),...extra});};lifeReset();
 });
 await t.test('Coordinates is a persistent Packs toggle beneath the day/time; the old TRAIL label is clarified',async()=>{
  const r=await page.evaluate(()=>{BuiltinPacks.toggle('coordinates');HUD.update(1);BuiltinPacks.update(1);const e=$('coordinate-hud'),a=e.getBoundingClientRect(),b=$('mode').getBoundingClientRect();return {visible:!e.hidden,text:e.textContent,under:a.top>=b.bottom-1,stored:JSON.parse(localStorage.getItem(BuiltinPacks.KEY)).coordinates,settings:!!$('world-coordinates'),label:document.querySelector('[data-builtin-tool="coordinates"]').textContent};});assert.ok(r.visible&&r.stored&&r.under&&!r.settings,JSON.stringify(r));assert.match(r.text,/XYZ/);assert.match(r.label,/Disable/);
  await page.evaluate(()=>{BuiltinPacks.explorer=true;BuiltinPacks.update(1);});assert.match(await page.locator('#builtin-tool-hud').innerText(),/WAYPOINT/);
  await page.evaluate(()=>{BuiltinPacks.explorer=false;BuiltinPacks.coordinates=false;BuiltinPacks.persist();BuiltinPacks.render();BuiltinPacks.update(1);});
 });
 await t.test('all twelve towns and twelve outposts have unique real building arrangements and traversable roads/interiors',async()=>{
  const rows=await page.evaluate(()=>{
   const rows=[];for(const kind of ['life_town','bandit_outpost'])for(let variant=0;variant<12;variant++){
    const site={id:'layout.'+kind+'.'+variant,kind,x:0,y:64,z:0,variant,seed:123+variant,name:'Layout'},plan=LifeSites.plan(site),map=new Map();for(const list of plan.chunks.values())for(const p of list)map.set(p.x+','+p.y+','+p.z,p.id);
    const walk=(x,z)=>![64,65].some(y=>Blocks.byId[map.get(x+','+y+','+z)||AIR].solid)&&Blocks.byId[map.get(x+',63,'+z)||AIR].solid;
    const seen=new Set(['0,0']),queue=[[0,0]];for(let i=0;i<queue.length;i++){const [x,z]=queue[i];for(const [a,b]of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+a,nz=z+b,k=nx+','+nz;if(Math.abs(nx)>38||Math.abs(nz)>38||seen.has(k)||!walk(nx,nz))continue;seen.add(k);queue.push([nx,nz]);}}
    rows.push({kind,variant,signature:JSON.stringify(plan.houses.map(h=>[h.x,h.z,h.rx,h.rz,h.h])),connected:plan.houses.every(h=>seen.has(floor(h.home.x)+','+floor(h.home.z))),houses:plan.houses.filter(h=>!h.tower).length,posts:plan.posts.length,chunks:plan.chunks.size,bounds:[...map.keys()].every(k=>{const [x,y,z]=k.split(',').map(Number);return Math.abs(x)<=40&&Math.abs(z)<=40&&y<116;})});
   }return rows;
  });for(const row of rows)assert.ok(row.connected&&row.bounds&&row.houses>=3&&row.posts>=2&&row.chunks>=16,JSON.stringify(row));for(const kind of ['life_town','bandit_outpost'])assert.equal(new Set(rows.filter(r=>r.kind===kind).map(r=>r.signature)).size,12);assert.equal(rows.length,24);
 });
 await t.test('natural selection is seeded/bounded, obeys rules and dimensions, and publishes only the owning chunk',async()=>{
  const r=await page.evaluate(()=>{
   lifeReset();const s=LifeSites.locate('life_town'),again=LifeSites.locate('life_town');if(!s)throw Error('No fixture-seed town found');const plan=LifeSites.plan(s),key=plan.chunks.keys().next().value,first=plan.chunks.get(key)[0],cx=first.x>>4,cz=first.z>>4,c=new Chunk(cx,cz);const count=world.chunks.size;const built=LifeSites.decorate(c);const owns=built&&c.lifeSite.id===s.id&&world.chunks.size===count;
   Game.worldInfo.rules.structures=false;const denied=!LifeSites.decorate(new Chunk(cx,cz));Game.worldInfo.rules.structures=true;const dim=VoxelRuntime.dimensions.active;VoxelRuntime.dimensions.active='test:other';const isolated=!LifeSites.decorate(new Chunk(cx,cz));VoxelRuntime.dimensions.active=dim;return {seed:s.id===again.id,owns,denied,isolated,kind:s.kind,y:s.y};
  });assert.ok(r.seed&&r.owns&&r.denied&&r.isolated,JSON.stringify(r));assert.equal(r.kind,'life_town');
 });
 await t.test('real structure teleport generates the town marker and activates the seeded inhabitants, with native chest loot in outposts',async()=>{
  const r=await page.evaluate(async()=>{
   lifeReset();const site=LifeSites.locate('life_town');Chat.command('/tp structure life_town');const teleported=await Survey.pending;
   const plan=LifeSites.plan(site);for(const blocks of plan.chunks.values()){const p=blocks[0],cx=p.x>>4,cz=p.z>>4;let c=world.getChunk(cx,cz);if(!c){c=new Chunk(cx,cz);world.chunks.set(c.key,c);Terrain.generateChunk(c);}c.state=CH_LIT;}
   LifeTowns.scan=0;LifeTowns.update(.1);const active=LifeTowns.nearby?.site.id===site.id&&LifeTowns.actors(site.id).length>=8,marker=world.getTile(site.x-2,site.y,site.z-3)?.lifeSite===site.id;
   const out=LifeSites.locate('bandit_outpost'),op=LifeSites.plan(out);return {teleported,marker,active,loot:op.tiles.some(t=>t.data.slots.some(Boolean))};
  });assert.deepEqual(r,{teleported:true,marker:true,active:true,loot:true});
 });
 await t.test('life navigation steps safely down small ledges and ragers reject treetop spawn points',async()=>{
  const r=await page.evaluate(()=>{
   lifeReset();world.setBlock(4,64,4,B.oak_log);world.setBlock(4,65,4,B.oak_leaves);world.setBlock(4,66,4,B.oak_leaves);
   const treeGround=LifeNav.naturalFloor(4.5,67,4.5),nearby=LifeNav.clearNear({w:.8,h:2},{x:4.5,y:67,z:4.5},2,true,12);
   world.setBlock(20,64,20,B.stone);const actor=lifeActor('civilian',20.5,20.5);Object.assign(actor,{x:20.5,y:65,z:20.5,onGround:true,fallStart:65});
   const goal={x:25.5,y:64,z:20.5},route=LifeNav.route(actor,goal),dropStep=route.some(p=>p.y<65);actor.path=route;actor.pathGoal=goal;actor.pathTimer=2;let landed=false;
   for(let i=0;i<180;i++){LifeNav.budget=100;LifeNav.move(actor,goal,.05,1.2);if(actor.x>22&&actor.onGround){landed=true;break;}}
   return {treeGround,nearby,dropStep,landed,x:actor.x,y:actor.y,clear:!Physics.intersects(actor)};
  });
  assert.equal(r.treeGround,false,JSON.stringify(r));assert.ok(r.nearby&&r.nearby.y<67&&Math.hypot(r.nearby.x-4.5,r.nearby.z-4.5)>=.5,JSON.stringify(r));assert.equal(r.dropStep,true,JSON.stringify(r));assert.equal(r.landed,true,JSON.stringify(r));assert.equal(r.clear,true,JSON.stringify(r));assert.ok(Math.abs(r.y-64)<.08,JSON.stringify(r));
 });
 await t.test('settlements contain civilians, equipped guards, real traders and guardian models, without embedded spawn positions',async()=>{
  const r=await page.evaluate(()=>{const t=lifeReset(3),list=LifeTowns.actors(t.site.id);return {kinds:[...new Set(list.map(o=>o.kind))].sort(),safe:list.every(o=>!Physics.intersects(o)),weapons:list.filter(o=>o.kind==='guard').every(o=>!!o.parts.weapon),golem:list.find(o=>o.kind==='golem').maxHealth,traits:list.every(o=>Personality.valid(o.personality))};});assert.deepEqual(r.kinds,['civilian','golem','guard','trader']);assert.ok(r.safe&&r.weapons&&r.traits);assert.equal(r.golem,100);
 });
 await t.test('helping earns Heroic Knight, improves offers and remembers assistance cooldowns',async()=>{
  const r=await page.evaluate(()=>{
   const t=lifeReset(),civilian=LifeTowns.actors(t.site.id).find(o=>o.kind==='civilian');for(let i=0;i<10;i++){LifeTowns.clock=i*1200;player.inventory[0]={name:'bread',count:2};LifeTowns.assist(civilian);}const title=LifeTowns.title(),rep=LifeTowns.reputation,before=rep;LifeTowns.assist(civilian);
   const trader=LifeTowns.actors(t.site.id).find(o=>o.kind==='trader');player.inventory[0]={name:'emerald',count:4};LifeTowns.trade(trader);return {title,rep,once:before===LifeTowns.reputation,paid:player.inventory[0].count,food:player.inventory.some(s=>s?.name==='bread'),history:t.incidents.length};
  });assert.equal(r.title,'Heroic Knight');assert.equal(r.rep,40);assert.ok(r.once&&r.food);assert.equal(r.paid,3);assert.equal(r.history,10);
 });
 await t.test('violence earns Black Knight; unfamiliar towns vary thresholds and guards/golems attack valid hostile players',async()=>{
  const r=await page.evaluate(()=>{
   const t=lifeReset(),c=LifeTowns.actors(t.site.id).find(o=>o.kind==='civilian');for(let i=0;i<6;i++){c.hurtFlash=0;c.hurt(1,'player');}const title=LifeTowns.title();
   const a=LifeTowns.ensure({...t.site,id:'life.strict',variant:1}),b=LifeTowns.ensure({...t.site,id:'life.lenient',variant:2});a.strictness=0;b.strictness=1;const stranger=LifeTowns.hostile(a.site.id)&&!LifeTowns.hostile(b.site.id),g=LifeTowns.actors(t.site.id).find(o=>o.kind==='guard');Object.assign(g,{x:player.x+1,y:64,z:player.z,vx:0,vy:0,vz:0});g.thinkTimer=0;g.attackCooldown=0;player.damageTimer=0;const hp=player.health;g.update(.05);
   const trader=LifeTowns.actors(t.site.id).find(o=>o.kind==='trader');player.inventory[0]={name:'emerald',count:4};LifeTowns.trade(trader);return {title,stranger,hurt:player.health<hp,noTrade:player.inventory[0].count===4,history:t.incidents.length,hostile:LifeTowns.hostile(t.site.id)};
  });assert.equal(r.title,'Black Knight');for(const k of ['stranger','hurt','noTrade','hostile'])assert.ok(r[k],JSON.stringify(r));assert.equal(r.history,6);
 });
 await t.test('raid detection/warning/preparation lead to exterior raiders, shelter and a real player-assisted victory',async()=>{
  const r=await page.evaluate(()=>{
   const t=lifeReset();WorldEventDirector.start(t.site.id,'bandit_raid');const phases=[t.event.phase];for(const seconds of [3.1,5.1,10.1]){lifeStep(seconds);phases.push(t.event.phase);}
   const attackers=LifeTowns.actors(t.site.id).filter(o=>o.event===t.event.id);const outside=attackers.every(o=>Math.max(Math.abs(o.x-t.site.x),Math.abs(o.z-t.site.z))>40);const shelter=LifeTowns.actors(t.site.id).filter(o=>o.kind==='civilian').every(o=>{o.think();return o.state==='shelter';});
   for(const o of attackers){o.hurtFlash=0;o.hurt(200,'player');}WorldEventDirector.update(.05);return {phases,count:attackers.length,outside,shelter,ended:t.event.phase==='aftermath',rep:LifeTowns.reputation,major:LifeTowns.activeMajor};
  });assert.deepEqual(r.phases,['detection','warning','preparation','attack']);assert.ok(r.count>=4&&r.outside&&r.shelter&&r.ended,JSON.stringify(r));assert.ok(r.rep>=20);assert.equal(r.major,null);
 });
 await t.test('autonomous raiders actually approach and exchange damage with town defenders',async()=>{
  const r=await page.evaluate(()=>{
   const t=lifeReset();Game.mode='creative';WorldEventDirector.start(t.site.id,'bandit_raid');lifeStep(18.5);const initial=LifeTowns.actors(t.site.id).filter(o=>o.kind==='bandit'),n=initial.length,positions=initial.map(o=>[o.x,o.z]);lifeStep(75);
   const live=LifeTowns.actors(t.site.id),raiders=live.filter(o=>o.kind==='bandit');return {n,approached:initial.some((o,i)=>Math.hypot(o.x-positions[i][0],o.z-positions[i][1])>2),fought:initial.some(o=>o.health<o.maxHealth)||live.some(o=>o.health<o.maxHealth),remaining:raiders.length,phase:t.event?.phase};
  });assert.ok(r.n>=4&&r.approached&&r.fought,JSON.stringify(r));
 });
 await t.test('raid failure depletes shop stores, never erases town history, and blocks overlapping major events',async()=>{
  const r=await page.evaluate(()=>{
   const t=lifeReset();LifeTowns.change(t.site.id,-4,'test incident');t.alarmUntil=0;const other=LifeTowns.ensure({...t.site,id:'life.other',variant:1});WorldEventDirector.start(t.site.id,'bandit_raid');const blocked=!WorldEventDirector.start(other.site.id,'creature_threat');
   t.event.phase='attack';t.event.remaining=0;WorldEventDirector.spawn(t,'bandit',0);const stock=t.supplies;WorldEventDirector.update(.05);return {blocked,loss:t.supplies<stock,history:t.incidents[0].reason,aftermath:t.event.phase==='aftermath',cooldown:t.cooldown>LifeTowns.clock};
  });assert.ok(r.blocked&&r.loss&&r.aftermath&&r.cooldown,JSON.stringify(r));assert.equal(r.history,'test incident');
 });
 await t.test('merchant, celebration, patrol, trading-day and creature-threat events have gameplay effects',async()=>{
  const r=await page.evaluate(()=>{
   const result={};for(const type of ['merchant_arrival','celebration','guard_patrol','special_trading_day','creature_threat']){
    const t=lifeReset();const civilian=LifeTowns.actors(t.site.id).find(o=>o.kind==='civilian');civilian.health=5;WorldEventDirector.start(t.site.id,type);
    if(type==='merchant_arrival'){const merchant=LifeTowns.actors(t.site.id).find(o=>o.kind==='merchant');result[type]=!!merchant;}
    if(type==='celebration'){const trader=LifeTowns.actors(t.site.id).find(o=>o.kind==='trader');LifeTowns.trade(trader);result[type]=civilian.health>5&&player.inventory.some(s=>s?.name==='bread');}
    if(type==='guard_patrol'){const guard=LifeTowns.actors(t.site.id).find(o=>o.kind==='guard');guard.think();result[type]=guard.state==='patrol'&&!!guard.goal;}
    if(type==='special_trading_day'){const trader=LifeTowns.actors(t.site.id).find(o=>o.kind==='trader');player.inventory[0]={name:'emerald',count:2};LifeTowns.trade(trader);result[type]=player.inventory[0].count===1&&player.inventory.some(s=>s?.name==='bread');}
    if(type==='creature_threat'){lifeStep(18.5);const threat=LifeTowns.actors(t.site.id).find(o=>o.kind==='threat'&&o.event===t.event.id),start=threat&&{x:threat.x,z:threat.z};lifeStep(12);result[type]=!!threat&&Math.hypot(threat.x-start.x,threat.z-start.z)>2;}
   }return result;
  });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
 });
 await t.test('guards/golems fight bandits, cowardly bandits retreat, and ranged shots damage enemies rather than allies',async()=>{
  const r=await page.evaluate(()=>{
   const t=lifeReset();Object.assign(player,{x:0,z:25});const golem=LifeTowns.actors(t.site.id).find(o=>o.kind==='golem'),b=lifeActor('bandit',5,1,'aggressive',{equipment:'melee'});const hp=b.health;golem.x=5;golem.z=0;golem.y=64;golem.thinkTimer=0;golem.update(.05);const struck=b.health<hp;
   const coward=lifeActor('bandit',3,5,'timid',{equipment:'melee'});coward.health=2;coward.think();const flee=coward.state==='flee';
   const guard=LifeTowns.actors(t.site.id).find(o=>o.kind==='guard');Object.assign(guard,{x:0,y:64,z:0});const ranger=lifeActor('bandit',0,8,'aggressive',{equipment:'ranged'});const before=guard.health;ranger.target=guard;ranger.thinkTimer=10;ranger.attackCooldown=0;ranger.update(.05);const shot=Entities.list.some(e=>e.kind==='arrow'&&e.owner===ranger.runtimeId);for(let i=0;i<50;i++)Entities.update(.016);const hit=guard.health<before;
   return {struck,flee,shot,hit};
  });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
 });
 await t.test('player arrows affect society health/reputation, with terrain occlusion and no through-wall hits',async()=>{
  const r=await page.evaluate(()=>{
   const t=lifeReset();for(const o of LifeTowns.actors(t.site.id))VoxelRuntime.objects.destroy(o);const c=lifeActor('civilian',0,3);player.x=0;player.z=9;const hp=c.health;
   const arrow=Entities.spawnArrow(0,65,6,0,0,-20,'player',3);for(let i=0;i<15;i++)Entities.update(.016);const hit=c.health<hp&&LifeTowns.reputation<0;
   c.hurtFlash=0;const before=c.health;for(let y=64;y<68;y++)world.setBlock(0,y,5,B.stone);Entities.spawnArrow(0,65,7,0,0,-20,'player',3);for(let i=0;i<20;i++)Entities.update(.016);const wall=c.health===before;const rep=LifeTowns.reputation;c.hurtFlash=0;Entities.explode(0,65,3,1,'player');return {hit,wall,blast:LifeTowns.reputation<rep};
  });assert.ok(r.hit&&r.wall&&r.blast,JSON.stringify(r));
 });
 await t.test('all six Rager personalities differ, natural friendliness is required, trust is timed and taming enables riding/follow/stay',async()=>{
  const r=await page.evaluate(()=>{
   lifeReset();const rows=[];for(const profile of ['aggressive','territorial','timid','friendly','protective','loyal']){const o=lifeActor('rager',0,12,profile,{naturalFriendly:profile==='friendly'});Object.assign(player,{x:0,z:3});o.think();rows.push({profile,state:o.state,tameable:o.naturalFriendly,traits:Personality.valid(o.personality)});VoxelRuntime.objects.destroy(o);}
   const wild=lifeActor('rager',1,5,'aggressive');player.inventory[0]={name:'apple',count:10};player.sneaking=true;RagerMount.interact(wild);const denied=!wild.tamed&&wild.trust===0;VoxelRuntime.objects.destroy(wild);
   const o=lifeActor('rager',0,5,'friendly',{naturalFriendly:true});const beforeApple=player.inventory[0].count;RagerMount.interact(o);RagerMount.interact(o);const cooldown=o.trust===1&&player.inventory[0].count===beforeApple-1;o.trust=0;o.nextTrust=0;player.inventory[0].count=10;for(let i=0;i<4;i++){LifeTowns.clock=i*21;RagerMount.interact(o);}const tamed=o.tamed&&o.trust===4,spent=player.inventory[0].count===6;
   player.sneaking=false;RagerMount.interact(o);const mounted=RagerMount.riding===o;Input.keys.KeyW=true;const before=o.z;for(let i=0;i<60;i++){Player.update(.016);o.update(.016);}const moved=o.z<before-2&&player.z===o.z;Input.keys.KeyW=false;player.sneaking=true;RagerMount.leave();const dismounted=!RagerMount.riding;RagerMount.interact(o);const stay=o.mode==='stay';RagerMount.interact(o);return {rows,denied,cooldown,tamed,spent,mounted,moved,dismounted,stay,follow:o.mode==='follow'};
  });for(const k of ['denied','cooldown','tamed','spent','mounted','moved','dismounted','stay','follow'])assert.ok(r[k],k+JSON.stringify(r));assert.equal(r.rows.length,6);assert.ok(r.rows.every(row=>row.traits));assert.equal(r.rows.find(row=>row.profile==='timid').state,'flee');assert.equal(r.rows.find(row=>row.profile==='aggressive').state,'combat');
 });
 await t.test('NPCs find doorways instead of crossing walls; civilians reach shelter on actual native collision',async()=>{
  const r=await page.evaluate(()=>{
   const t=lifeReset(),c=LifeTowns.actors(t.site.id).find(o=>o.kind==='civilian');const home={...c.home};Object.assign(c,{x:.5,z:5.5,y:64});WorldEventDirector.start(t.site.id,'bandit_raid');t.event.remaining=1000;let clipped=false;
   for(let i=0;i<1200;i++){LifeNav.budget=100;c.update(.05);clipped||=Physics.intersects(c);}
   return {distance:Math.hypot(c.x-home.x,c.z-home.z),clipped,state:c.state};
  });assert.ok(r.distance<2&&!r.clipped,JSON.stringify(r));assert.equal(r.state,'shelter');
 });
 await t.test('reputation, incidents, resident traits, events and tamed mounts survive saves and dimension round trips',async()=>{
  const r=await page.evaluate(async()=>{
   const t=lifeReset();LifeTowns.change(t.site.id,-48,'remembered crime');const rager=lifeActor('rager',1,5,'friendly',{naturalFriendly:true,tamed:true,trust:4});WorldEventDirector.start(t.site.id,'bandit_raid');
   const data=Save.serialize();Save.validate(data);const copy=JSON.parse(JSON.stringify(data)),id=t.site.id;Game.start(String(copy.seed),copy);Game.ready=true;Game.paused=false;TouchControls.enabled=true;const saved=LifeTowns.title()==='Black Knight'&&LifeTowns.towns.get(id).incidents[0].reason==='remembered crime'&&LifeCombat.list().some(o=>o.kind==='rager'&&o.tamed&&o.ownerId===rager.ownerId)&&LifeTowns.playerId===rager.ownerId&&LifeTowns.towns.get(id).event.phase==='detection';
   VoxelRuntime.dimensions.create('engine:life-test','engine:NetherDimension',{seed:'life-test-nether'});await VoxelRuntime.dimensions.transition('engine:life-test');Game.ready=true;const away=LifeTowns.reputation===-48&&!LifeCombat.list().some(o=>o.kind==='guard');LifeTowns.change(id,-4,'dimension crime memory');await VoxelRuntime.dimensions.transition('engine:overworld');Game.ready=true;const back=LifeTowns.reputation===-52&&LifeTowns.towns.get(id).incidents.length===2&&LifeCombat.list().some(o=>o.kind==='rager'&&o.tamed&&o.ownerId===rager.ownerId);VoxelRuntime.dimensions.reset();
   return {saved,away,back};
  });assert.deepEqual(r,{saved:true,away:true,back:true});
 });
 await t.test('invalid saves are rejected before world mutation; no respawn duplication or inactive town simulation',async()=>{
  const r=await page.evaluate(()=>{
   const t=lifeReset();const count=LifeTowns.actors(t.site.id).length;LifeTowns.activate(t);const dedup=LifeTowns.actors(t.site.id).length===count,original=Save.serialize();let rejected=0;
   for(const mutate of [d=>d.lifeTowns.reputation=Infinity,d=>d.lifeTowns.towns[0].members[0].personality.courage=-1,d=>d.runtime.objects[0].data.trust=100,d=>d.lifeTowns.towns[0].site.variant=12,d=>d.lifeTowns.playerId={},d=>d.runtime.objects[0].data.ownerId=[]]){const d=structuredClone(original);mutate(d);try{Save.validate(d);}catch{rejected++;}}
   WorldEventDirector.start(t.site.id,'bandit_raid');const remaining=t.event.remaining;player.x=300;WorldEventDirector.update(10);return {dedup,rejected,frozen:t.event.remaining===remaining};
  });assert.deepEqual(r,{dedup:true,rejected:6,frozen:true});
 });
 await t.test('distant event actors freeze their AI, damage and lifetime along with the raid, then resume without a false victory',async()=>{
  const r=await page.evaluate(()=>{
   const t=lifeReset();WorldEventDirector.start(t.site.id,'bandit_raid');lifeStep(18.5);const o=LifeTowns.actors(t.site.id).find(o=>o.event===t.event.id),state={x:o.x,z:o.z,health:o.health,remaining:t.event.remaining};
   player.x=200;LifeTowns.clock+=700;WorldEventDirector.update(700);for(let i=0;i<20;i++)o.update(.05);o.hurt(4,'environment');
   const frozen=o.x===state.x&&o.z===state.z&&o.health===state.health&&t.event.remaining===state.remaining&&!o.mesh.visible&&!LifeCombat.valid(o);
   player.x=.5;o.update(.05);WorldEventDirector.update(.05);return {frozen,resumed:VoxelRuntime.objects.records.has(o)&&o.mesh.visible&&t.event.phase==='attack'&&t.event.remaining<state.remaining};
  });assert.deepEqual(r,{frozen:true,resumed:true});
 });
 await t.test('Rager owner identity persists, rejects strangers, and custom personality profiles remain extensible',async()=>{
  const r=await page.evaluate(()=>{
   lifeReset();const o=lifeActor('rager',0,5,'friendly',{naturalFriendly:true,tamed:true,trust:4}),owner=LifeTowns.playerId,data=o.serialize(),society=LifeTowns.snapshot();
   Personality.register('test:watchful',[.2,.8,.7,.9,1]);const custom=Personality.create('test','test:watchful'),traits=Personality.valid(custom)&&custom.caution>.79;
   LifeTowns.playerId='different-player';player.sneaking=false;RagerMount.interact(o);const refused=!RagerMount.riding;o.think();const noFollow=o.state!=='follow';
   LifeTowns.restore(society);const restored=VoxelRuntime.objects.spawn('engine:LifeActor',{...data,key:'test.restored-owner'});const retained=LifeTowns.playerId===owner&&restored.ownerId===owner&&RagerMount.owns(restored);
   RagerMount.interact(restored);const accepted=RagerMount.riding===restored;RagerMount.leave(false);return {traits,refused,noFollow,retained,accepted};
  });assert.deepEqual(r,{traits:true,refused:true,noFollow:true,retained:true,accepted:true});
 });
 await t.test('real mobile Use mounts a tamed Rager, joystick paddles forward and Down safely dismounts',async()=>{
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>Viewport.w===390);
  await page.evaluate(()=>{lifeReset();for(const o of LifeCombat.list())VoxelRuntime.objects.destroy(o);Object.assign(player,{x:0,y:64,z:8.5,yaw:0,pitch:-.1});lifeActor('rager',0,4.5,'friendly',{naturalFriendly:true,tamed:true,trust:4});document.body.classList.add('touch','playing');TouchControls.enabled=true;TouchControls.sync();Interaction.useCooldown=0;});
  const client=await page.context().newCDPSession(page);const press=async(selector,id)=>{const r=await page.locator(selector).boundingBox();assert.ok(r);await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2,id,radiusX:1,radiusY:1,force:1}]});return r;};const release=()=>client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await press('#touch-actions [data-mouse="2"]',20);await page.waitForFunction(()=>Input.buttons[2]);assert.ok(await page.evaluate(()=>{Interaction.update(.016);return !!RagerMount.riding;}));await release();
  const stick=await press('#touch-stick',21);await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:stick.x+stick.width/2,y:stick.y+15,id:21,radiusX:1,radiusY:1,force:1}]});await page.waitForFunction(()=>TouchControls.moveZ>.1);
  const moved=await page.evaluate(()=>{const o=RagerMount.riding,before=o.z;for(let i=0;i<50;i++){Player.update(.016);o.update(.016);}return o.z<before-1&&player.z===o.z;});assert.ok(moved);await release();
  await press('#touch-actions [data-key="ShiftLeft"]',22);await page.waitForFunction(()=>Input.keys.ShiftLeft);assert.ok(await page.evaluate(()=>{Player.update(.016);return !RagerMount.riding&&Survey.safe(player.x,player.y,player.z);}));await release();await client.detach();
 });
 await t.test('world restart retains society state, hostile toggle cancels a raid without punishment, and natural friendly rolls are rare',async()=>{
  const r=await page.evaluate(async()=>{
   const t=lifeReset();LifeTowns.change(t.site.id,44,'earned respect');const data=Save.serialize();await Save.save(true);const raw=await Worlds.raw(Game.worldInfo.id),decoded=await Save.prepareLoad(raw);const stored=decoded.lifeTowns.reputation===44&&decoded.lifeTowns.towns[0].incidents[0].reason==='earned respect';
   WorldEventDirector.start(t.site.id,'bandit_raid');const supplies=t.supplies;Game.worldInfo.rules.hostiles=false;WorldEventDirector.update(.1);const cancelled=!t.event&&t.supplies===supplies&&LifeTowns.reputation===44;Game.worldInfo.rules.hostiles=true;
   const savedNext=rng.next,savedChance=rng.chance;let friendly,aggressive;
   try{rng.chance=()=>true;let values=[0,.001];rng.next=()=>values.shift()??.5;friendly=LifeTowns.spawnRager();values=[0,.2];rng.next=()=>values.shift()??.5;aggressive=LifeTowns.spawnRager();}finally{rng.next=savedNext;rng.chance=savedChance;}
   return {stored,cancelled,friendly:friendly?.naturalFriendly===true,aggressive:aggressive?.naturalFriendly===false&&aggressive.personality.label==='aggressive'};
  });assert.deepEqual(r,{stored:true,cancelled:true,friendly:true,aggressive:true});
 });
 await t.test('portrait/landscape coordinates, titles and raid feedback fit; native scene renders without WebGL errors',async()=>{
  fs.mkdirSync(path.join(__dirname,'../.cache'),{recursive:true});
  for(const [width,height]of [[1100,760],[390,844],[844,390]]){
   await page.setViewportSize({width,height});await page.waitForFunction(w=>Viewport.w===w,width);
   const r=await page.evaluate(()=>{
    const t=lifeReset(3);Settings.preset('High');Settings.setDistance(6);ChunkManager.pcx=0;ChunkManager.pcz=1;$('msgs').replaceChildren();Object.assign(Settings.value,{clouds:false,shadow:0});Settings.apply();BuiltinPacks.coordinates=true;BuiltinPacks.update(1);LifeTowns.reputation=48;WorldEventDirector.start(t.site.id,'bandit_raid');LifeTowns.hud();HUD.update(1);document.body.classList.toggle('touch',innerWidth<900);document.body.classList.add('playing');$('hud').style.display='';
    for(const c of world.chunks.values()){Lighting.initChunk(c);c.state=CH_LIT;Mesher.buildChunk(c);}TerrainLOD.update(1);Object.assign(player,{x:0,y:65,z:34,yaw:0,pitch:-.05});Avatar.update(.016);Sky.time=6000;Sky.update(0,Game.camera,Game.scene);HUD.update(1);BuiltinPacks.update(1);LifeTowns.hud();Graphics.render(.016);const a=$('coordinate-hud').getBoundingClientRect(),b=$('town-status').getBoundingClientRect();return {fits:[a,b].every(r=>r.left>=0&&r.right<=innerWidth),overflow:document.documentElement.scrollWidth>innerWidth,gl:Game.renderer.getContext().getError()};
   });assert.ok(r.fits&&!r.overflow,JSON.stringify(r));assert.equal(r.gl,0);await page.screenshot({path:path.join(__dirname,'../.cache/life-town-'+width+'.png')});
  }
 });
 await t.test('no browser or shader errors',()=>assert.deepEqual(errors,[]));
});
