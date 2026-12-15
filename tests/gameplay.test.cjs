// Real-engine tests for movement, living poses and persistent equipment.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createServer}=require('node:http'),{readFileSync,mkdirSync}=require('node:fs'),{join}=require('node:path');
const {chromium}=require('playwright-core'),mod=require('@sparticuz/chromium'),binary=mod.default||mod;
test('gameplay: smooth traversal, living poses, swimming and equipment',{timeout:180000},async t=>{
  const html=readFileSync(join(__dirname,'../index.html'),'utf8'),server=createServer((req,res)=>{if(req.url==='/resourcepack.zip'){res.writeHead(404);res.end();return;}res.setHeader('Content-Type','text/html');res.end(html);});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||await binary.executablePath(),args:binary.args.filter(a=>a!=='--disable-web-security'),headless:true});t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:1000,height:760},hasTouch:true});
  await context.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/Shader Error|VALIDATE_STATUS/.test(m.text()))errors.push(m.text());});
  await page.goto(`http://127.0.0.1:${server.address().port}`);await page.waitForFunction(()=>Avatar.root&&Game.renderer&&ModPackages.ready);
  await page.evaluate(()=>{
    Settings.value.distance=2;Game.start('gameplay-regression');Game.running=false;Game.paused=true;
    for(let cx=-2;cx<=2;cx++)for(let cz=-2;cz<=2;cz++){const c=new Chunk(cx,cz);c.state=CH_LIT;c.sky.fill(15);c.height.fill(70);c.modified=true;for(let x=0;x<16;x++)for(let z=0;z<16;z++)c.blocks[bidx(x,69,z)]=B.stone;world.chunks.set(c.key,c);}world.lastChunk=null;
    window.resetActor=(x=.5,y=70,z=.5)=>{Input.reset();if(Screens.isOpen())Screens.close();Player.reset([x,y,z]);player.inventory.fill(null);Object.assign(player,{onGround:true,yaw:-Math.PI/2,fallStart:y});Game.running=true;Game.ready=true;Game.paused=false;Game.mode='survival';TouchControls.enabled=true;};
    window.clearArea=()=>{for(let x=-6;x<=12;x++)for(let z=-6;z<=6;z++)for(let y=70;y<=77;y++)world.setBlock(x,y,z,AIR,0,SET_NO_NOTIFY);};
    clearArea();resetActor();Game.paused=true;document.getElementById('loading').classList.add('hidden');
    // Freeze the browser RAF only; subtests exercise the actual simulation explicitly.
    window.gameplayNativeLoop=Game.loop;Game.loop=()=>{};
  });
  await t.test('full block is a real jump arc; slabs ease visually; no jumping into low ceilings or tall walls',async()=>{
    const r=await page.evaluate(()=>{
      clearArea();resetActor();world.setBlock(2,70,0,B.stone,0,SET_NO_NOTIFY);Input.keys.KeyW=true;
      const frames=[];for(let i=0;i<120;i++){Player.update(1/60);Avatar.update(1/60);frames.push([player.x,player.y,player.vy]);}
      const jump=frames.some(f=>f[2]>7),over=frames.some(f=>f[0]>2.3&&f[1]>70.99),delta=Math.max(...frames.slice(1).map((f,i)=>Math.abs(f[1]-frames[i][1])));
      clearArea();resetActor(1.69);world.setBlock(2,70,0,B.stone);world.setBlock(2,71,0,B.stone);const tall=!Physics.canAutoJump(player,1,0);world.setBlock(2,71,0,AIR);world.setBlock(1,72,0,B.stone);const low=!Physics.canAutoJump(player,1,0);
      clearArea();resetActor(1.69);const box=Blocks.byId[B.stone].box,model=Blocks.byId[B.stone].model;Blocks.byId[B.stone].box=[0,0,0,16,8,16];Blocks.byId[B.stone].model='box';world.setBlock(2,70,0,B.stone);Avatar.update(1/60);Physics.move(player,.05,-.01,0);Blocks.byId[B.stone].box=box;Blocks.byId[B.stone].model=model;const slab=player.y>70.49&&player.y<70.51,offset=player.visualStep;Avatar.update(1/60);const eased=Avatar.root.position.y<player.y-.1;for(let i=0;i<60;i++)Avatar.update(1/60);const settled=player.visualStep<.001;
      clearArea();resetActor(1.69);world.setBlock(2,70,0,B.stone);Input.keys.KeyW=Input.keys.ShiftLeft=true;for(let i=0;i<45;i++)Player.update(1/60);const sneak=player.y<70.01&&player.x<1.71;
      Game.paused=true;return {jump,over,delta,tall,low,slab,offset,eased,settled,sneak};
    });for(const key of ['jump','over','tall','low','slab','eased','settled','sneak'])assert.equal(r[key],true,JSON.stringify(r));assert.ok(r.delta<.15,JSON.stringify(r));assert.ok(r.offset>.45);
  });
  await t.test('player manual/auto jumps and every native mob land on a full block at 20, 30, 60 and 120 Hz',async()=>{
    const rows=await page.evaluate(()=>{
      const rows=[],originalAuto=Settings.value.autoJump;
      function ledge(){clearArea();for(let x=2;x<=6;x++)for(let z=-2;z<=2;z++)world.setBlock(x,70,z,B.stone,0,SET_NO_NOTIFY);}
      for(const hz of [20,30,60,120]){
        for(const mode of ['manual','auto']){
          ledge();resetActor(1.69);Settings.value.autoJump=mode==='auto';Input.keys.KeyW=true;Input.keys.Space=mode==='manual';
          let landed=false,peak=70,maxRise=0;
          for(let i=0;i<hz*3;i++){const y=player.y;Player.update(1/hz);peak=Math.max(peak,player.y);maxRise=Math.max(maxRise,player.y-y);if(player.onGround&&player.y>70.99&&player.x>1.71){landed=true;break;}}
          rows.push({kind:mode,hz,landed,peak,maxRise});
        }
        for(const kind of Object.keys(MOB_TYPES)){
          ledge();resetActor(-3,70,-3);Mobs.clear();const m=Mobs.spawnMob(kind,2-MOB_TYPES[kind].w-.01,70,.5);m.onGround=true;m.moveX=1;m.moveZ=0;
          let landed=false,peak=70,maxRise=0;
          for(let i=0;i<hz*3;i++){const y=m.y;Mobs.update(1/hz);peak=Math.max(peak,m.y);maxRise=Math.max(maxRise,m.y-y);if(m.onGround&&m.y>70.99){landed=true;break;}}
          rows.push({kind,hz,landed,peak,maxRise});Mobs.clear();
        }
      }
      Settings.value.autoJump=originalAuto;clearArea();Game.paused=true;return rows;
    });
    assert.deepEqual(rows.filter(r=>!r.landed),[],JSON.stringify(rows));
    for(const row of rows)assert.ok(row.maxRise<.43,JSON.stringify(row));
  });
  await t.test('mob bodies turn via shortest arc, heads track independently, horns follow, idle poses live and pause holds',async()=>{
    const r=await page.evaluate(()=>{
      clearArea();resetActor(3,70,2);const m=Mobs.spawnMob('cow',.5,70,.5);m.yaw=Math.PI-.05;m.bodyYaw=m.yaw;m.mesh.rotation.y=m.yaw;m.onGround=true;m.moveX=m.moveZ=0;m.yaw=-Math.PI+.1;
      const before=m.mesh.rotation.y;Mobs.update(1/60);const turn=Math.abs(Motion.delta(before,m.mesh.rotation.y)),head=m.parts.head.rotation.y,independent=Math.abs(head)>.001;const first=m.parts.head.position.y;
      for(let i=0;i<40;i++)Mobs.update(1/60);const alive=first!==m.parts.head.position.y,horns=m.parts.head.children.filter(o=>o.isGroup).length===2,neck=Math.abs(m.parts.head.rotation.y)<=.96;
      Game.paused=true;const pose=m.mesh.rotation.y;Mobs.update(.5);const frozen=m.mesh.rotation.y===pose;Mobs.remove(m);Mobs.clear();return {turn,independent,alive,horns,neck,frozen};
    });assert.ok(r.turn>0&&r.turn<.05,JSON.stringify(r));for(const k of ['independent','alive','horns','neck','frozen'])assert.equal(r[k],true,JSON.stringify(r));
  });
  await t.test('player head leads body, blended crouch/swim/stride and pause; no saved camera offsets',async()=>{
    const r=await page.evaluate(()=>{
      resetActor();Settings.value.thirdPerson=true;Avatar.update(.016);const body=Avatar.bodyYaw;player.yaw+=.5;Avatar.update(.016);const head=Math.abs(Avatar.head.rotation.y)>.1,still=Math.abs(Avatar.bodyYaw-body)<.01;
      player.sneaking=true;Avatar.update(.016);const crouch=Avatar.crouch>0&&Avatar.crouch<.25;
      player.inWater=player.headInWater=player.swimming=true;Avatar.update(.05);const swim=Avatar.swim>0&&Avatar.swim<1&&Avatar.root.rotation.x<0;
      Game.paused=true;const pose=Avatar.root.rotation.x;Avatar.update(.2);const frozen=Avatar.root.rotation.x===pose;
      const save=Save.serialize();return {head,still,crouch,swim,frozen,clean:!('visualStep'in save.player)};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await t.test('swim rises smoothly to a breathable surface, descends, follows pitch and climbs a bank without teleporting',async()=>{
    const r=await page.evaluate(()=>{
      clearArea();resetActor(.5,70,.5);for(let x=-4;x<=4;x++)for(let z=-4;z<=4;z++)for(let y=70;y<=73;y++)world.setBlock(x,y,z,B.water,0,SET_NO_NOTIFY);
      player.onGround=false;Input.keys.Space=true;const ys=[];for(let i=0;i<300;i++){Player.update(1/60);ys.push(player.y);}
      Player.update(1/60);const breathable=!player.headInWater,stable=Math.max(...ys.slice(-60))-Math.min(...ys.slice(-60))<.03,surface=player.y;
      Input.keys.Space=false;Input.keys.ShiftLeft=true;for(let i=0;i<35;i++)Player.update(1/60);const sink=player.y<surface-.6;
      Input.keys.ShiftLeft=false;Input.keys.KeyW=Input.keys.ControlLeft=true;player.pitch=.5;player.y=70.2;for(let i=0;i<12;i++)Player.update(1/60);const directed=player.swimming&&player.vy>0&&player.vx>0;
      clearArea();for(let x=-2;x<=0;x++)for(let z=-1;z<=1;z++)for(let y=70;y<=71;y++)world.setBlock(x,y,z,B.water,0,SET_NO_NOTIFY);world.setBlock(1,70,0,B.stone);world.setBlock(1,71,0,B.stone);
      resetActor(.65,70.31,.5);player.onGround=false;Input.keys.KeyW=Input.keys.Space=true;const bank=[];for(let i=0;i<180;i++){Player.update(1/60);bank.push([player.x,player.y]);}
      const bankExit=bank.some(f=>f[0]>1.3&&f[1]>71.99),delta=Math.max(...bank.slice(1).map((f,i)=>Math.max(0,f[1]-bank[i][1])));
      Game.paused=true;clearArea();return {breathable,stable,sink,directed,bankExit,delta,surface};
    });for(const k of ['breathable','stable','sink','directed','bankExit'])assert.equal(r[k],true,JSON.stringify(r));assert.ok(r.delta<.15,JSON.stringify(r));
  });
  await t.test('actual compact swim collision crosses a one-block-wide/high tunnel and restores standing only with clearance',async()=>{
    const r=await page.evaluate(()=>{
      clearArea();resetActor(.5,70,.5);player.onGround=false;
      for(let x=-1;x<=8;x++){
        world.setBlock(x,70,0,B.water,0,SET_NO_NOTIFY);
        for(let z=-1;z<=1;z++)if(z!==0)world.setBlock(x,70,z,B.stone,0,SET_NO_NOTIFY);
        if(x>=2&&x<=5)world.setBlock(x,71,0,B.stone,0,SET_NO_NOTIFY);
      }
      Input.keys.KeyW=Input.keys.ControlLeft=true;
      let collision=false;for(let i=0;i<180&&player.x<3;i++){Player.update(1/60);collision ||= Physics.intersects(player);}
      const entered=player.x>2.6&&player.h===.6&&player.eyeHeight<.5&&player.swimming;
      Input.keys.ControlLeft=false;player.sprinting=false;
      for(let i=0;i<10;i++)Player.update(1/60);
      const locked=player.h===.6&&!Physics.intersects(player);
      for(let i=0;i<300&&player.x<6.5;i++){Player.update(1/60);collision ||= Physics.intersects(player);}
      Input.reset();for(let i=0;i<30;i++)Player.update(1/60);
      const standing=player.x>6.3&&player.h===1.8&&!player.lowPose&&player.eyeHeight>1.5;
      const x=player.x;Game.paused=true;clearArea();return {entered,locked,standing,collision,x};
    });for(const k of ['entered','locked','standing'])assert.equal(r[k],true,JSON.stringify(r));assert.equal(r.collision,false,JSON.stringify(r));
  });
  await t.test('unsupported snow layers fall with their metadata after placement and support removal; supported layers stay',async()=>{
    const r=await page.evaluate(()=>{
      clearArea();Scheduler.clear();
      world.setBlock(0,73,0,B.stone);world.setBlock(0,74,0,B.snow,3);
      for(let i=0;i<6;i++)Scheduler.run(runScheduledTick);
      const supported=world.getBlock(0,74,0)===B.snow;
      world.setBlock(0,73,0,AIR);
      for(let i=0;i<14;i++)Scheduler.run(runScheduledTick);
      const fallen=world.getBlock(0,70,0)===B.snow&&world.getBlock(0,74,0)===AIR&&world.getMeta(0,70,0)===3;
      world.setBlock(1,75,0,B.snow,2);for(let i=0;i<16;i++)Scheduler.run(runScheduledTick);
      const placed=world.getBlock(1,70,0)===B.snow&&world.getMeta(1,70,0)===2;
      Scheduler.clear();Game.paused=true;clearArea();return {supported,fallen,placed};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await t.test('armor recipes, restricted slots, shift equip, damage reduction, bypass and breakage',async()=>{
    const r=await page.evaluate(()=>{
      resetActor();player.inventory[0]={name:'iron_chestplate',count:1};Screens.open('inventory');Screens.onSlot('inv',0,0,true);const quick=player.equipment[1]?.name==='iron_chestplate';
      Screens.cursor={name:'stone',count:1};Screens.onSlot('armor',0,0,false);const restrict=!player.equipment[0]&&Screens.cursor.name==='stone';Screens.cursor=null;Screens.close();
      player.damageTimer=0;Player.damage(10,'was slain by a zombie');const armor=player.health===12.4&&player.equipment[1].dur===2;
      player.health=20;player.damageTimer=0;Player.damage(5,'fell from a high place');const bypass=player.health===15;
      player.health=20;player.damageTimer=0;player.equipment[1].dur=Items.get('iron_chestplate').armor.durability-1;Player.damage(4,'was shot');const broken=!player.equipment[1];
      const grid=['iron_ingot',null,'iron_ingot','iron_ingot','iron_ingot','iron_ingot','iron_ingot','iron_ingot','iron_ingot'].map(name=>name?{name,count:1}:null);const recipe=Recipes.match(grid,3,3)?.item==='iron_chestplate';
      Game.paused=true;return {quick,restrict,armor,bypass,broken,recipe};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await t.test('any offhand item swaps, mines with main hand while torch lights, places/uses/consumes only offhand',async()=>{
    const r=await page.evaluate(()=>{
      clearArea();resetActor();player.inventory[0]={name:'diamond_pickaxe',count:1};player.offhand[0]={name:'torch',count:8};
      Settings.preset('Medium');Settings.value.thirdPerson=false;Avatar.update(.1);for(let i=0;i<20;i++)Environment.update(.1);const light=Environment.lightIntensity>.2&&Avatar.offHand.visible&&Avatar.offHand.parent===Avatar.hand;
      const tip=new THREE.Vector3(0,Avatar.firstOffItem.geometry.boundingBox.max.y-.015,0);Avatar.firstOffItem.localToWorld(tip);const location=tip.distanceTo(Environment.lightPosition)<.001;
      world.setBlock(3,70,0,B.stone);Interaction.target={x:3,y:70,z:0,face:FACE_PY};Interaction.breaking=null;Interaction.mine(.05);const mining=Interaction.breaking?.progress>0&&player.offhand[0].count===8;
      Interaction.use();const placed=world.getBlock(3,71,0)===B.torch&&player.offhand[0].count===7&&Player.held().name==='diamond_pickaxe';
      const names=Items.list.map(it=>it.name),all=names.every(name=>{player.offhand[0]={name,count:1};Player.swapHands();const okay=Player.held().name===name;Player.swapHands();return okay&&player.offhand[0].name===name;});
      player.offhand[0]={name:'water_bucket',count:1};Interaction.target={x:4,y:69,z:0,face:FACE_PY};Player.withHand('off',()=>Interaction.use());const bucket=world.getBlock(4,70,0)===B.water&&player.offhand[0].name==='bucket'&&Player.held().name==='diamond_pickaxe';
      player.offhand[0]={name:'apple',count:2};player.hunger=10;Input.keys.KeyV=true;for(let i=0;i<100;i++)Interaction.update(1/60);const food=player.offhand[0].count===1&&player.hunger>10;
      let restored=false;try{Player.withHand('off',()=>{throw Error('test');});}catch{}restored=Player.useHand===undefined;
      Game.paused=true;return {light,location,mining,placed,all,bucket,food,restored};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k+JSON.stringify(r));
  });
  await t.test('equipment serializes deeply, validates, migrates old saves and drops once on death',async()=>{
    const r=await page.evaluate(()=>{
      resetActor();player.equipment[0]={name:'diamond_helmet',count:1,dur:3};player.offhand[0]={name:'torch',count:12};const data=Save.serialize();Save.validate(data);data.player.equipment[0].dur=4;const deep=player.equipment[0].dur===3;
      let rejected=0;for(const [k,v]of [['equipment',[{name:'stone',count:1},null,null,null]],['offhand',[{name:'torch',count:65}]],['equipment',[]]]){const bad=JSON.parse(JSON.stringify(data));bad.player[k]=v;try{Save.validate(bad);}catch{rejected++;}}
      const legacy=JSON.parse(JSON.stringify(data));delete legacy.player.equipment;delete legacy.player.offhand;Save.validate(legacy);
      const before=Entities.list.length;Player.die('test');const drops=Entities.list.slice(before).filter(e=>e.kind==='item');const death=drops.filter(e=>e.stack.name==='diamond_helmet').length===1&&drops.filter(e=>e.stack.name==='torch').reduce((n,e)=>n+e.stack.count,0)===12&&player.offhand[0]===null&&player.equipment.every(s=>!s);
      window.equipmentSave=data;window.legacyEquipmentSave=legacy;Player.respawn();Game.paused=true;return {deep,rejected,death};
    });assert.deepEqual(r,{deep:true,rejected:3,death:true});
    await page.evaluate(()=>{Settings.value.distance=2;Game.loop=gameplayNativeLoop;Game.start(equipmentSave.seed,equipmentSave);Game.loop(performance.now());});await page.waitForFunction(()=>Game.ready,null,{timeout:90000});
    assert.deepEqual(await page.evaluate(()=>{Game.pause();Game.loop=()=>{};return [player.equipment[0]?.name,player.equipment[0]?.dur,player.offhand[0]?.count];}),['diamond_helmet',4,12]);
    await page.evaluate(()=>{Game.loop=gameplayNativeLoop;Game.start(legacyEquipmentSave.seed,legacyEquipmentSave);Game.loop(performance.now());});await page.waitForFunction(()=>Game.ready,null,{timeout:90000});
    assert.equal(await page.evaluate(()=>{Game.pause();Game.loop=()=>{};return player.equipment.every(s=>!s)&&player.offhand[0]===null;}),true);
  });
  await t.test('actual inventory/touch slots, offhand HUD and responsive equipment layout; GPU draws both hands/armor',async()=>{
    await page.evaluate(()=>{Game.resume();Game.mode='survival';player.equipment=ARMOR_SLOTS.map(slot=>({name:'diamond_'+slot,count:1}));player.inventory[0]={name:'iron_pickaxe',count:1};player.offhand[0]={name:'torch',count:8};Screens.open('inventory');HUD.refreshHotbar();});
    for(const viewport of [{width:360,height:740},{width:740,height:360},{width:1000,height:760}]){
      await page.setViewportSize(viewport);await page.evaluate(()=>Viewport.update());
      const bounds=await page.locator('[data-c="offhand"]').boundingBox();assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=viewport.width+1&&bounds.y+bounds.height<=viewport.height+1,JSON.stringify({bounds,viewport}));
    }
    mkdirSync(join(__dirname,'../.cache'),{recursive:true});await page.screenshot({path:join(__dirname,'../.cache/gameplay-inventory.png')});
    await page.evaluate(()=>{Screens.close();Game.resume();Settings.value.thirdPerson=false;Avatar.update(.1);Graphics.render(.016);});
    await page.screenshot({path:join(__dirname,'../.cache/gameplay-dual-hands.png')});
    assert.equal(await page.evaluate(()=>Avatar.offHand.visible&&Avatar.firstOffItem.visible&&Avatar.armorParts.every(parts=>parts.every(p=>p.visible))),true);
    await page.evaluate(()=>{Settings.value.thirdPerson=true;Avatar.update(.1);Graphics.render(.016);});await page.screenshot({path:join(__dirname,'../.cache/gameplay-armored-player.png')});
    // Exercise the new controls through actual DOM/pointer/keyboard bindings.
    await page.keyboard.press('x');assert.equal(await page.evaluate(()=>Player.held().name),'torch');
    await page.locator('#offhand-hud').tap();assert.equal(await page.evaluate(()=>Player.held().name),'iron_pickaxe');
    await page.evaluate(()=>{player.inventory[1]={name:'iron_chestplate',count:1};Screens.open('inventory');});
    await page.locator('[data-c="inv"][data-i="1"]').tap();await page.locator('[data-c="armor"][data-i="1"]').tap();await page.locator('[data-c="inv"][data-i="1"]').tap();
    assert.deepEqual(await page.evaluate(()=>[player.equipment[1].name,player.inventory[1].name]),['iron_chestplate','diamond_chestplate']);
    await page.locator('#screen-close').tap();
    await page.evaluate(()=>{Game.paused=false;TouchControls.enabled=true;TouchControls.sync();player.offhand[0]={name:'apple',count:2};player.hunger=10;});
    const use=page.locator('[data-key="KeyV"]');const ub=await use.boundingBox();await page.mouse.move(ub.x+ub.width/2,ub.y+ub.height/2);await page.mouse.down();
    assert.equal(await page.evaluate(()=>Input.keys.KeyV),true);await page.evaluate(()=>{for(let i=0;i<100;i++)Interaction.update(1/60);});
    await page.mouse.up();assert.equal(await page.evaluate(()=>Input.keys.KeyV),false);assert.equal(await page.evaluate(()=>player.offhand[0].count),1);
    assert.deepEqual(errors,[]);
  });
  await t.test('compact stance survives save/load; old saves still default to standing and invalid stances are rejected',async()=>{
    const r=await page.evaluate(()=>{
      Game.loop=()=>{};player.lowPose=true;player.h=.6;player.eyeHeight=.4;
      const data=Save.serialize();Save.validate(data);Game.start(data.seed,data);
      const compact=player.lowPose&&player.h===.6&&player.eyeHeight===.4;
      data.player.lowPose='yes';let rejected=false;try{Save.validate(data);}catch{rejected=true;}
      delete data.player.lowPose;Save.validate(data);Game.start(data.seed,data);
      const legacy=!player.lowPose&&player.h===1.8;Game.stop();EngineWorkers.shutdown();return {compact,rejected,legacy};
    });for(const [k,v]of Object.entries(r))assert.equal(v,true,k);
  });

});
