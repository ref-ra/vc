/* Persistent per-world society state; nearby actors use the native object manager.
   Distant rosters/events are frozen snapshots, not always-running simulations. */
const LifeTowns={
  playerId:'local-player',towns:new Map(),reputation:0,clock:0,activeMajor:null,scan:0,ragerTimer:0,notice:0,nearby:null,
  title(){return this.reputation>=40?'Heroic Knight':this.reputation<=-40?'Black Knight':'Traveler';},
  hostile(id){const t=this.towns.get(id);return !!t&&(this.clock<t.alarmUntil||t.local<=-20||this.reputation+t.local*.3<-(35+t.strictness*30));},
  change(id,delta,reason){
    const t=this.towns.get(id);if(!t||!Number.isFinite(delta))return;
    const before=this.title();this.reputation=clamp(this.reputation+delta,-200,200);t.local=clamp(t.local+delta,-200,200);t.incidents.push({at:this.clock,delta,reason:String(reason).slice(0,100)});if(t.incidents.length>16)t.incidents.shift();
    if(delta<0)t.alarmUntil=this.clock+40;
    Events.emit('townReputation',{town:id,delta,reason,title:this.title(),global:this.reputation,local:t.local});
    if(this.clock>=this.notice||before!==this.title()){this.notice=this.clock+3;HUD.message((delta>0?'+':'')+delta+' reputation · '+reason+(before!==this.title()?' · '+this.title():''));}
  },
  ensure(site){
    if(this.towns.has(site.id))return this.towns.get(site.id);
    if(this.towns.size>=96){if(!this.capNotice||this.clock>=this.capNotice){HUD.message('Settlement memory limit (96) reached; existing town histories are retained.');this.capNotice=this.clock+60;}return null;} // Never silently forget a town's serious incidents.
    const plan=LifeSites.plan(site),r=new Rand(site.seed),t={site:{...site},local:0,strictness:r.next(),alarmUntil:0,supplies:12,aidDay:-1,gift:'',cooldown:this.clock+90,incidents:[],members:[],event:null,posts:plan.posts};
    const add=(kind,home,index,equipment)=>{const key=site.id+'.'+index,profile=kind==='bandit'?(index%3===0?'timid':'aggressive'):kind==='guard'?(index%2?'brave':'protective'):kind==='golem'?'protective':index%3===0?'timid':'friendly';t.members.push({key,kind,town:site.id,home:{...home},x:home.x,y:home.y,z:home.z,personality:Personality.create(key,profile),...(equipment?{equipment}:{})});};
    let i=0;
    if(site.kind==='life_town'){
      for(const h of plan.houses.filter(h=>!h.tower))add('civilian',h.home,i++);
      add('trader',{x:site.x+2.5,y:site.y,z:site.z+3.5},i++);
      for(let n=0;n<2+site.variant%3;n++)add('guard',plan.posts[n%plan.posts.length],i++);
      add('golem',{x:site.x+5,y:site.y,z:site.z},i++);
    }else for(let n=0;n<5+site.variant%3;n++)add('bandit',plan.houses[n%plan.houses.length].home,i++,n===0?'leader':n%2?'ranged':'melee');
    this.towns.set(site.id,t);Events.emit('townDiscovered',{id:site.id,site:t.site});return t;
  },
  clearNear(o,p,radius=3){for(let r=0;r<=radius;r++)for(let i=0;i<(r?12:1);i++){const a=i*Math.PI/6,x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r,point=LifeNav.ground(o,x,z,p.y);if(point)return point;}return null;},
  actors(id){return LifeCombat.list().filter(o=>o.town===id);},
  capture(t){for(const o of this.actors(t.site.id)){if(o.event)continue;const at=t.members.findIndex(d=>d.key===o.key);if(at>=0)t.members[at]=o.serialize();}},
  activate(t){
    if(VoxelRuntime.objects.records.size>=180)return;
    const present=new Set(LifeCombat.list().map(o=>o.key));
    for(const d of t.members){
      if(present.has(d.key)||d.dead&&this.clock<d.respawnAt)continue;
      if(d.dead){delete d.dead;delete d.respawnAt;delete d.health;Object.assign(d,{x:d.home.x,y:d.home.y,z:d.home.z});}
      if(['bandit','threat'].includes(d.kind)&&Game.worldInfo.rules?.hostiles===false)continue;
      if(!world.isLoaded(floor(d.x),floor(d.z)))continue;
      const c=world.chunkAt(floor(d.x),floor(d.z));if(!c||c.state<CH_LIT)continue;
      const size={w:d.kind==='golem'?.78:d.kind==='rager'?.8:.3,h:d.kind==='golem'?3.2:1.95};const p=this.clearNear(size,d,4);if(!p)continue;
      VoxelRuntime.objects.spawn('engine:LifeActor',{...d,...p},'engine:'+d.key);if(VoxelRuntime.objects.records.size>=180)break;
    }
  },
  recordDeath(o){const t=this.towns.get(o.town);if(!t||o.event)return;const i=t.members.findIndex(d=>d.key===o.key);if(i>=0)t.members[i]={...o.serialize(),health:1,dead:true,respawnAt:this.clock+900};},
  forget(o){const t=this.towns.get(o.town);if(t&&!o.event){const i=t.members.findIndex(d=>d.key===o.key);if(i>=0)t.members[i]={...o.serialize(),health:Math.max(1,o.health)};}VoxelRuntime.objects.destroy(o);},
  assist(o){
    const t=this.towns.get(o.town);if(!t)return;
    if(this.hostile(o.town)){HUD.message('Stay away! This town remembers what you did.');return;}
    if(Player.held()?.name!=='bread'){HUD.message(this.title()==='Heroic Knight'?'Welcome back, Heroic Knight! Your help is remembered. Offer bread to restock our stores.':o.personality.label==='timid'?'Please keep us safe. Offer bread to help the town.':'Welcome! Offer bread to support our stores (once per town each day).');return;}
    const day=floor((this.clock+1)/1200);if(t.aidDay===day){HUD.message('Our stores have your help today. Thank you.');return;}
    Inventory.consumeHeld();t.aidDay=day;t.supplies=Math.min(24,t.supplies+4);this.change(o.town,4,'supplied town food');
  },
  trade(o){
    const t=this.towns.get(o.town);if(!t)return;
    if(this.hostile(o.town)){HUD.message('No trade. Leave our town.');return;}
    const special=player.sneaking,discount=this.title()==='Heroic Knight'||t.event?.type==='special_trading_day'||o.kind==='merchant'||o.personality.social>.95&&t.local>=8,cost=special?(discount?2:3):(discount?1:2),item=special?'iron_ingot':'bread',count=special?3:4;
    if(t.supplies<1){HUD.message('Stores are empty after recent troubles. Help with bread or wait for the next town event.');return;}
    if(t.event?.type==='celebration'&&t.gift!==t.event.id){t.gift=t.event.id;const left=Inventory.addToPlayer({name:'bread',count:2});if(left)Entities.spawnItem(o.x,o.y+1,o.z,{name:'bread',count:left});HUD.message('Town celebration · two loaves for our guest!');return;}
    if(Player.held()?.name!=='emerald'||Player.held().count<cost){HUD.message(cost+' emerald'+(cost>1?'s':'')+' → '+count+' '+item.replaceAll('_',' ')+'. Hold emeralds and Use; Sneak for iron.');return;}
    for(let n=0;n<cost;n++)Inventory.consumeHeld();const left=Inventory.addToPlayer({name:item,count});if(left)Entities.spawnItem(o.x,o.y+1,o.z,{name:item,count:left});t.supplies--;HUD.refreshHotbar();HUD.message('Traded '+cost+' emeralds for '+count+' '+item.replaceAll('_',' '));Events.emit('townTrade',{town:o.town,item,cost});
  },
  update(dt){
    LifeNav.budget=2;if(!Game.running||!Game.ready||Game.paused||VoxelRuntime.dimensions.active!=='engine:overworld')return;
    this.clock+=Math.min(dt,.1);this.scan-=dt;this.ragerTimer-=dt;
    if(this.scan<=0){this.scan=2;const sites=new Map();
      for(const c of world.chunks.values()){if(c.state<CH_LIT||Math.hypot(c.cx*16+8-player.x,c.cz*16+8-player.z)>100)continue;const site=LifeSites.forChunk(c.cx,c.cz);if(site)sites.set(site.id,site);}
      for(const site of sites.values())if(world.isLoaded(site.x,site.z)){const marker=world.getTile(site.x-2,site.y,site.z-3);if(marker?.lifeSite===site.id)this.ensure(site);}
      for(const o of LifeCombat.list())if(o.kind==='rager'&&!o.tamed&&Math.hypot(o.x-player.x,o.z-player.z)>140)VoxelRuntime.objects.destroy(o);
      this.nearby=null;let dist=90;
      for(const t of this.towns.values()){
        const d=Math.hypot(t.site.x-player.x,t.site.z-player.z);
        if(d<100){this.activate(t);if(t.site.kind==='life_town'&&d<dist){dist=d;this.nearby=t;}}
        else{this.capture(t);for(const o of this.actors(t.site.id))if(!o.event&&!o.tamed)VoxelRuntime.objects.destroy(o);}
      }
    }
    WorldEventDirector.update(dt);
    if(this.ragerTimer<=0){this.ragerTimer=25;this.spawnRager();}
  },
  spawnRager(){
    if(LifeCombat.list().filter(o=>o.kind==='rager').length>=4||VoxelRuntime.objects.records.size>175||!rng.chance(.35))return null;
    const a=rng.next()*Math.PI*2,x=player.x+Math.cos(a)*35,z=player.z+Math.sin(a)*35,y=world.getHeight(floor(x),floor(z));
    if(![BIO_PLAINS,BIO_MEADOW,BIO_FOREST,BIO_TAIGA].includes(world.getBiome(floor(x),floor(z))))return null;
    const p=LifeNav.clearNear({w:.8,h:2},{x,y,z},4,true,12);if(!p)return null;
    const n=rng.next(),profile=n<.015?'friendly':n<.465?'aggressive':n<.815?'territorial':n<.935?'timid':n<.98?'protective':'loyal',key='rager.'+(hashString(Game.seed+':'+this.clock+':'+x)>>>0).toString(36);
    if(Game.worldInfo.rules?.hostiles===false&&['aggressive','territorial'].includes(profile))return null;
    return VoxelRuntime.objects.spawn('engine:LifeActor',{...p,key,town:'',kind:'rager',home:{...p},personality:Personality.create(key,profile),naturalFriendly:profile==='friendly',born:this.clock});
  },
  snapshot(){for(const t of this.towns.values()){this.capture(t);if(t.event)t.event.actors=this.actors(t.site.id).filter(o=>o.event===t.event.id).map(o=>o.serialize());}return JSON.parse(JSON.stringify({version:1,playerId:this.playerId,reputation:this.reputation,clock:this.clock,activeMajor:this.activeMajor,towns:[...this.towns.values()]}));},
  validate(d){
    if(d===undefined)return;if(!d||d.version!==1||!Number.isFinite(d.reputation)||Math.abs(d.reputation)>200||!Number.isFinite(d.clock)||d.clock<0||d.clock>1e10||!Array.isArray(d.towns)||d.towns.length>96)throw Error('Invalid Life Town state');
    if(d.playerId!==undefined&&(typeof d.playerId!=='string'||!/^[a-zA-Z0-9_.-]{1,80}$/.test(d.playerId)))throw Error('Invalid player identity');
    const ids=new Set();for(const t of d.towns){
      const s=t.site;if(!s||typeof s.id!=='string'||s.id.length>80||ids.has(s.id)||!['life_town','bandit_outpost'].includes(s.kind)||!Number.isInteger(s.variant)||s.variant<0||s.variant>11||![s.x,s.y,s.z,s.seed].every(Number.isFinite)||Math.abs(s.x)>523800||Math.abs(s.z)>523800||s.y<2||s.y>100||typeof s.name!=='string'||s.name.length>100)throw Error('Invalid settlement site');ids.add(s.id);
      for(const k of ['local','strictness','supplies','cooldown','alarmUntil','aidDay'])if(!Number.isFinite(t[k])||Math.abs(t[k])>1e10)throw Error('Invalid settlement state');
      if(t.local<-200||t.local>200||t.strictness<0||t.strictness>1||t.supplies<0||t.supplies>24||!Array.isArray(t.members)||t.members.length>32||!Array.isArray(t.incidents)||t.incidents.length>16||!Array.isArray(t.posts)||t.posts.length>4)throw Error('Invalid settlement limits');
      const keys=new Set();for(const o of t.members){NativeLifeActor.validate(o);if(o.town!==s.id||keys.has(o.key))throw Error('Invalid settlement roster');keys.add(o.key);if(o.dead&&(!Number.isFinite(o.respawnAt)||o.respawnAt<0))throw Error('Invalid recovery timer');}
      for(const p of t.posts)if(![p.x,p.y,p.z].every(Number.isFinite)||Math.abs(p.x-s.x)>50||Math.abs(p.z-s.z)>50)throw Error('Invalid guard post');
      for(const i of t.incidents)if(!Number.isFinite(i.at)||!Number.isFinite(i.delta)||typeof i.reason!=='string'||i.reason.length>100)throw Error('Invalid town history');
      if(t.event)WorldEventDirector.validate(t.event);
    }
    if(d.activeMajor!==null&&(typeof d.activeMajor!=='string'||!ids.has(d.activeMajor)))throw Error('Invalid major event owner');
  },
  validateRuntime(d){if(!d)return;const check=list=>{for(const o of list||[])if(o.classId==='engine:LifeActor')NativeLifeActor.validate(o.data);};check(d.objects);for(const dim of d.dimensions||[])check(dim.objects);},
  restore(d){this.validate(d);this.playerId=d?.playerId||'player.'+Date.now().toString(36)+'.'+Math.random().toString(36).slice(2,10);this.towns=new Map((d?.towns||[]).map(t=>[t.site.id,JSON.parse(JSON.stringify(t))]));this.reputation=d?.reputation||0;this.clock=d?.clock||0;this.activeMajor=d?.activeMajor||null;this.scan=0;this.ragerTimer=20;this.notice=0;this.nearby=null;},
  hud(){
    const el=$('town-status'),visible=Game.running&&Game.ready&&!player.dead&&!Game.paused;el.hidden=!visible;if(!visible)return;
    const t=this.nearby&&VoxelRuntime.dimensions.active==='engine:overworld'?this.nearby:null,ev=t?.event;
    el.textContent=(this.title()==='Traveler'&&!t?'':this.title()+' · reputation '+this.reputation)+(t?'\n'+t.site.name+' · '+(this.hostile(t.site.id)?'Hostile':t.local>=12?'Welcoming':'Watchful'):'')+(ev?'\n'+WorldEventDirector.labels[ev.type]+' · '+ev.phase+(ev.phase==='attack'?' · '+this.actors(t.site.id).filter(o=>o.event===ev.id&&['bandit','threat'].includes(o.kind)).length+' threats':''):'');el.hidden=!el.textContent;
  },
  init(){
    VoxelRuntime.classes.register('engine:LifeActor',NativeLifeActor,{metadata:{native:true,personalities:true}});
    for(const [id,value]of Object.entries({LifeSites,LifeTowns,WorldEventDirector,Personality,LifeCombat,RagerMount}))VoxelRuntime.registerSystem('engine:'+id,value);
    Events.on('worldReset',()=>{LifeSites.cache.clear();LifeSites.plans.clear();RagerMount.leave(false);this.scan=0;this.nearby=null;});
  }
};
const WorldEventDirector={
  labels:{bandit_raid:'Bandit Raid',merchant_arrival:'Merchant Arrival',celebration:'Town Celebration',creature_threat:'Creature Threat',guard_patrol:'Guard Patrol',special_trading_day:'Special Trading Day'},
  timer:0,
  validate(e){if(!e||!Object.hasOwn(this.labels,e.type)||!['detection','warning','preparation','attack','active','aftermath'].includes(e.phase)||typeof e.id!=='string'||e.id.length>80||![e.remaining,e.contribution,e.duration].every(Number.isFinite)||e.remaining<0||e.remaining>1000||e.duration<0||e.duration>1000||e.contribution<0||e.contribution>1e8||!Array.isArray(e.actors)||e.actors.length>12)throw Error('Invalid town event');if(e.focusKey!==undefined&&(typeof e.focusKey!=='string'||e.focusKey.length>128))throw Error('Invalid raid focus');for(const d of e.actors)NativeLifeActor.validate(d);},
  start(id,type){
    const t=LifeTowns.towns.get(id);if(!t||t.site.kind!=='life_town'||!Object.hasOwn(this.labels,type)||t.event||LifeTowns.activeMajor)return false;
    const major=['bandit_raid','creature_threat'].includes(type);if(major&&Game.worldInfo.rules?.hostiles===false)return false;
    t.event={id:id+'.event.'+floor(LifeTowns.clock*10),type,phase:major?'detection':'active',remaining:major?3:120,duration:0,contribution:0,actors:[]};
    if(major)LifeTowns.activeMajor=id;
    if(type==='celebration'){t.supplies=Math.min(24,t.supplies+3);for(const o of LifeTowns.actors(id))o.health=Math.min(o.maxHealth,o.health+6);}
    if(type==='merchant_arrival'){t.supplies=Math.min(24,t.supplies+4);this.spawn(t,'merchant',0,false);}
    HUD.message(t.site.name+' · '+this.labels[type]+(major?' — guards are raising the alarm!':''));Events.emit('townEvent',{town:id,type,phase:t.event.phase});return true;
  },
  spawn(t,kind,index,raid=true){
    const e=t.event,angle=index*Math.PI*.55+(t.site.variant%4)*Math.PI/2,radius=raid?60:32,p=LifeTowns.clearNear({w:.3,h:1.95},{x:t.site.x+Math.cos(angle)*radius,y:t.site.y,z:t.site.z+Math.sin(angle)*radius},4);
    if(!p||VoxelRuntime.objects.records.size>=195)return null;
    const key=e.id+'.'+index,profile=kind==='bandit'?(index%4===1?'timid':'aggressive'):kind==='merchant'?'friendly':'territorial';
    const d={...p,key,town:t.site.id,kind,home:kind==='merchant'?{x:t.site.x+2.5,y:t.site.y,z:t.site.z+2.5}:{...p},event:e.id,personality:Personality.create(key,profile),...(kind==='bandit'?{equipment:index===0?'leader':index%3===0?'ranged':'melee'}:{}),expires:LifeTowns.clock+600};
    const o=VoxelRuntime.objects.spawn('engine:LifeActor',d,'engine:'+key);e.actors.push(d);return o;
  },
  cancel(t){const e=t.event;if(!e)return;for(const o of LifeTowns.actors(t.site.id))if(o.event===e.id)VoxelRuntime.objects.destroy(o);if(LifeTowns.activeMajor===t.site.id)LifeTowns.activeMajor=null;t.event=null;t.cooldown=LifeTowns.clock+300;Events.emit('townEvent',{town:t.site.id,type:e.type,phase:'cancelled'});},
  finish(t,success){
    const e=t.event;if(!e)return;
    if(['bandit_raid','creature_threat'].includes(e.type)){
      if(success){t.supplies=Math.min(24,t.supplies+4);if(e.contribution>=3&&!LifeTowns.hostile(t.site.id))LifeTowns.change(t.site.id,e.type==='bandit_raid'?20:10,'defended '+t.site.name);HUD.message(t.site.name+' defended! '+(e.contribution<3?'The guards held the line.':'Your help is remembered.'));}
      else{t.supplies=Math.max(0,t.supplies-8);HUD.message(t.site.name+' suffered losses. Shops have fewer supplies; residents will recover.');}
      LifeTowns.activeMajor=null;
    }
    for(const o of LifeTowns.actors(t.site.id))if(o.event===e.id)VoxelRuntime.objects.destroy(o);
    e.actors=[];e.phase='aftermath';e.remaining=15;e.success=!!success;t.cooldown=LifeTowns.clock+300;
    Events.emit('townEvent',{town:t.site.id,type:e.type,phase:'aftermath',success:!!success});
  },
  update(dt){
    for(const t of LifeTowns.towns.values()){
      const e=t.event;if(!e||Math.hypot(t.site.x-player.x,t.site.z-player.z)>100||!world.isLoaded(t.site.x,t.site.z))continue;
      // Leaving a town freezes its event; no off-screen slaughter or rewards.
      const live=LifeTowns.actors(t.site.id).filter(o=>o.event===e.id);
      if(e.phase==='attack'&&(!e.focusKey||!LifeTowns.actors(t.site.id).some(o=>o.key===e.focusKey))){const defenders=LifeTowns.actors(t.site.id).filter(o=>['guard','golem'].includes(o.kind));e.focusKey=defenders.sort((a,b)=>a.health-b.health)[0]?.key||'';}
      e.remaining=Math.max(0,e.remaining-dt);e.duration+=dt;
      if(Game.worldInfo.rules?.hostiles===false&&['bandit_raid','creature_threat'].includes(e.type)&&e.phase!=='aftermath'){this.cancel(t);continue;}
      if(e.phase==='attack'){
        const residents=LifeTowns.actors(t.site.id).filter(o=>['civilian','guard','trader'].includes(o.kind));
        if(!live.some(o=>['bandit','threat'].includes(o.kind))){this.finish(t,true);continue;}
        if(e.remaining<=0||residents.length<2){this.finish(t,false);continue;}
      }else if(e.remaining<=0){
        if(e.phase==='detection'){e.phase='warning';e.remaining=5;HUD.message('Raid warning · '+t.site.name+'! Residents are seeking shelter.');}
        else if(e.phase==='warning'){e.phase='preparation';e.remaining=10;}
        else if(e.phase==='preparation'){
          const progression=player.equipment.filter(Boolean).length+(Player.held()?.name?.startsWith('diamond')?2:0),count=e.type==='creature_threat'?2:clamp(3+floor(t.members.length/4)+progression,4,10);
          for(let i=0;i<count;i++)this.spawn(t,e.type==='creature_threat'?'threat':'bandit',i,true);
          if(!e.actors.length){this.finish(t,false);continue;}e.phase='attack';e.remaining=180;
        }else if(e.phase==='active')this.finish(t,true);
        else if(e.phase==='aftermath'){t.event=null;}
      }
    }
    this.timer-=dt;if(this.timer>0)return;this.timer=10;
    const t=LifeTowns.nearby;if(!t||t.event||LifeTowns.clock<t.cooldown||LifeTowns.activeMajor||!rng.chance(.15))return;
    const choice=rng.next(),type=choice<.24?'bandit_raid':choice<.44?'merchant_arrival':choice<.58?'celebration':choice<.74?'creature_threat':choice<.88?'guard_patrol':'special_trading_day';this.start(t.site.id,type);
  }
};
