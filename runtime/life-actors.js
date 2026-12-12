/* Shared traits, native collision/pathing and faction-aware combat. */
const Personality={
  profiles:{aggressive:[.95,.85,.2,.15,.25],territorial:[.7,.75,.25,.4,.6],timid:[.15,.15,.4,.95,.4],friendly:[.05,.55,.95,.5,.8],protective:[.35,.95,.65,.3,.95],loyal:[.2,.9,.8,.4,1],brave:[.45,1,.55,.15,.85]},
  register(id,values){if(!/^[a-z][\w:-]{0,63}$/.test(id)||!Array.isArray(values)||values.length!==5||!values.every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error('Invalid personality profile');this.profiles[id]=values.slice();},
  create(seed,label='friendly'){const base=this.profiles[label];if(!base)throw Error('Unknown personality');const r=new Rand(hashString(String(seed)));const t=base.map(v=>clamp(v+r.range(-.1,.1),0,1));return {label,aggression:t[0],courage:t[1],social:t[2],caution:t[3],loyalty:t[4]};},
  valid(p){return p&&typeof p.label==='string'&&p.label.length<=64&&['aggression','courage','social','caution','loyalty'].every(k=>Number.isFinite(p[k])&&p[k]>=0&&p[k]<=1);}
};
const LifeNav={
  budget:2,
  naturalFloor(x,y,z){const def=world.getDef(floor(x),floor(y)-1,floor(z)),name=def?.name||'';return !!def?.solid&&!def.liquid&&!/(?:leaves|_log|_wood|_planks|_fence|_gate|_ladder|_scaffolding)$/.test(name);},
  clear(o,x,y,z){return world.isLoaded(floor(x),floor(z))&&!Physics.intersects({x,y,z,w:o.w,h:o.h})&&![B.water,B.lava,B.fire,B.cactus].includes(world.getBlock(floor(x),floor(y),floor(z)))&&world.isSolid(floor(x),floor(y-.05),floor(z));},
  ground(o,x,z,near,natural=false,maxDrop=3){const ys=[0,1,...Array.from({length:maxDrop},(_,i)=>-i-1)];for(const dy of ys){const y=floor(near)+dy;if(y>0&&y<124&&(!natural||this.naturalFloor(x,y,z))&&this.clear(o,x,y,z))return {x,y,z};}return null;},
  clearNear(o,p,radius=3,natural=false,maxDrop=3){for(let r=0;r<=radius;r++)for(let i=0;i<(r?12:1);i++){const a=i*Math.PI/6,x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r,point=this.ground(o,x,z,p.y,natural,maxDrop);if(point)return point;}return null;},


  route(o,goal){
    const sx=floor(o.x),sz=floor(o.z),tx=floor(goal.x),tz=floor(goal.z);
    if(this.budget<=0)return null;this.budget--;
    const queue=[{x:sx,z:sz,y:floor(o.y),g:0}],seen=new Map([[sx+','+sz,null]]),points=new Map([[sx+','+sz,queue[0]]]);let end=null,nodes=0,best=Math.abs(sx-tx)+Math.abs(sz-tz);
    while(queue.length&&nodes++<500){
      queue.sort((a,b)=>(a.g+Math.abs(a.x-tx)+Math.abs(a.z-tz))-(b.g+Math.abs(b.x-tx)+Math.abs(b.z-tz)));
      const a=queue.shift(),key=a.x+','+a.z,distance=Math.abs(a.x-tx)+Math.abs(a.z-tz);
      // Return useful bounded progress for exterior raiders whose destination
      // lies beyond the local search window, then replan as they approach.
      if(distance<best){best=distance;end=key;}if(distance<=1){end=key;break;}
      for(const [dx,dz]of [[1,0],[-1,0],[0,1],[0,-1]]){const x=a.x+dx,z=a.z+dz,k=x+','+z;if(seen.has(k)||Math.abs(x-sx)>48||Math.abs(z-sz)>48)continue;const p=this.ground(o,x+.5,z+.5,a.y);if(!p)continue;seen.set(k,key);points.set(k,{x,z,y:p.y});queue.push({x,z,y:p.y,g:a.g+1});}
    }
    if(!end)return [];const path=[];for(let k=end;k&&seen.get(k)!==null;k=seen.get(k)){const p=points.get(k);path.push({x:p.x+.5,y:p.y,z:p.z+.5});}return path.reverse();
  },
  move(o,goal,dt,speed){
    if(LandWater.wet(o)||((o.waterLift||0)>0&&o.waterRoute)){const dx=(goal?.x??o.x)-o.x,dz=(goal?.z??o.z)-o.z;LandWater.move(o,dt,speed,dx,dz);o.path=[];o.pathTimer=0;return;}
    LandWater.dry(o);if(!goal)return;
    o.pathTimer-=dt;const moved=!o.pathGoal||Math.hypot(o.pathGoal.x-goal.x,o.pathGoal.z-goal.z)>3;
    const drift=o.navPosition?Math.hypot(o.x-o.navPosition.x,o.z-o.navPosition.z):1;o.navPosition={x:o.x,z:o.z};
    o.navStuck=drift<.025&&o.path?.length?(o.navStuck||0)+dt:0;
    if(o.navStuck>.85){o.path=[];o.pathTimer=0;o.navStuck=0;if(o.onGround)o.vy=Math.max(o.vy||0,Physics.JUMP_VEL*.72);}
    if(moved||o.pathTimer<=0){const route=this.route(o,goal);if(route){o.pathTimer=1.5+o.personality.caution;o.pathGoal={x:goal.x,y:goal.y,z:goal.z};o.path=route;}}
    while(o.path?.length&&Math.hypot(o.path[0].x-o.x,o.path[0].z-o.z)<.28)o.path.shift();
    const target=o.path?.[0];if(!target){o.vx=o.vz=0;Physics.move(o,0,Physics.gravityStep(o,dt),0);return;}
    const dx=target.x-o.x,dz=target.z-o.z,len=Math.hypot(dx,dz)||1;
    if(target.y>o.y+.5&&o.onGround)o.vy=Physics.JUMP_VEL;
    o.yaw=Motion.angle(o.yaw,Math.atan2(-dx,-dz),8,dt);o.vx=dx/len*speed;o.vz=dz/len*speed;
    Physics.move(o,o.vx*dt,Physics.gravityStep(o,dt),o.vz*dt);
  }
};
const LifeModels={
  build(o){
    const g=new THREE.Group(),p={legs:[],arms:[]},box=(...a)=>Mobs.box(...a),r=new Rand(hashString(o.key));
    if(o.kind==='rager'||o.kind==='threat'){
      const color=o.kind==='threat'?'#5b4540':o.naturalFriendly?'#a28867':'#756854';
      p.body=box(g,19,15,27,0,18,0,color);p.head=box(g,15,14,14,0,24,-19,color,{neck:true});
      for(const x of [-6,6]){box(p.head,3,8,3,x,6,-5,'#ded0a3');box(p.head,2,2,1,x*.7,1,-7.2,o.naturalFriendly?'#8fc6a4':'#be6653');}
      box(p.head,12,5,7,0,-1,-10,'#524a40');
      for(const [x,z]of [[-6,-9],[6,-9],[-6,9],[6,9]])p.legs.push(box(g,5,13,5,x,13,z,'#45443a',{pivotTop:true}));
      if(o.tamed){box(g,19,2,17,0,27,0,'#815a3b');box(g,3,4,18,-10,21,0,'#c0a978');}
      if(o.kind==='threat')g.scale.setScalar(.72);
    }else if(o.kind==='golem'){
      p.body=box(g,18,23,12,0,28,0,'#7b8279');p.head=box(g,12,11,10,0,46,-1,'#95988b',{neck:true});
      for(const x of [-6,6])p.legs.push(box(g,7,17,8,x,17,0,'#646e67',{pivotTop:true}));
      for(const x of [-13,13])p.arms.push(box(g,8,27,9,x,38,0,'#727b71',{pivotTop:true}));
      for(const x of [-3,3])box(p.head,2,2,1,x,1,-5.2,'#b5c88f');box(p.body,5,10,1,-4,1,-6.2,'#526a43');
    }else{
      const bandit=o.kind==='bandit',guard=o.kind==='guard',trade=['trader','merchant'].includes(o.kind),skin=['#b78c69','#9d7155','#ceab82'][r.int(3)],coat=bandit?['#6a4239','#49454a','#63543c'][o.equipment==='leader'?2:o.equipment==='ranged'?1:0]:guard?'#718283':trade?'#4d7366':['#87755c','#7d645e','#65776b'][r.int(3)];
      p.body=box(g,8,12,5,0,18,0,coat);p.head=box(g,7.5,8,7.5,0,28,0,skin,{face:Mobs.faceTexture('player',skin),neck:true});
      for(const x of [-2.2,2.2])p.legs.push(box(g,4,12,4,x,12,0,'#414e4c',{pivotTop:true}));
      for(const x of [-6,6])p.arms.push(box(g,4,12,4,x,24,0,coat,{pivotTop:true}));
      box(p.body,8.5,1.4,5.5,0,-3,0,'#3c332c');
      if(guard||bandit){box(p.head,9,3,9,0,6,0,bandit?'#4c3b32':'#7b8c89');box(p.head,9,3,1.5,0,2,-4,bandit?'#5d4a41':'#9da49b');}
      if(trade){box(p.head,10,2,9,0,6,0,'#a59762');box(g,7,9,5,0,18,5,'#78583c');}
      if(guard||bandit){
        const name=bandit?(o.equipment==='ranged'?'bow':o.equipment==='leader'?'iron_axe':'stone_axe'):'iron_sword',geometry=Entities.itemGeometry(name,o.x,o.y+1,o.z),uv=geometry.attributes.uv,tiles=geometry.attributes.tile;
        for(let i=0;i<uv.count;i++){const t=tiles.getX(i);uv.setXY(i,((t%Atlas.tilesPerRow)+clamp(uv.getX(i),.002,.998))/Atlas.tilesPerRow,(floor(t/Atlas.tilesPerRow)+clamp(uv.getY(i),.002,.998))/Atlas.tilesPerRow);}
        const weapon=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({map:Atlas.texture,alphaTest:.1}));weapon.position.set(0,-.65,-.1);p.arms[1].add(weapon);if(name==='bow')BowDraw.rig(weapon);p.weapon=weapon;
      }
    }
    // Small health bar only appears briefly after injury; no permanent labels.
    p.hp=new THREE.Mesh(new THREE.PlaneGeometry(.7,.07),new THREE.MeshBasicMaterial({color:'#b4c98c',depthTest:true}));p.hp.position.y=o.h+.25;p.hp.visible=false;g.add(p.hp);
    o.mesh=g;o.parts=p;
  },
  animate(o,dt){
    const speed=Math.hypot(o.vx,o.vz),reduced=Avatar.reducedMotion,scale=reduced?.3:1;
    o.gait=Motion.damp(o.gait||0,Math.min(1,speed/1.5),8,dt);o.phase+=speed*dt*(o.kind==='golem'?3.2:5);o.idleTime=(o.idleTime||0)+dt;
    for(const [i,leg]of o.parts.legs.entries()){const phase=o.parts.legs.length===4?[0,Math.PI,Math.PI,0][i]:i*Math.PI;leg.rotation.x=Motion.damp(leg.rotation.x,Math.sin(o.phase+phase)*o.gait*.6*scale,12,dt);}
    const attack=clamp(1-o.attackFlash/.45,0,1),swing=o.attackFlash>0?-Math.sin(attack*Math.PI)*1.5:0;
    for(const [i,arm]of o.parts.arms.entries())arm.rotation.x=Motion.damp(arm.rotation.x,o.attackFlash>0?swing:Math.sin(o.phase+i*Math.PI)*o.gait*.25*scale,15,dt);
    if(o.parts.body)o.parts.body.rotation.z=Math.sin(o.phase)*o.gait*(o.kind==='golem'?.035:.015)*scale;
    if(o.parts.head)o.parts.head.rotation.x=Motion.damp(o.parts.head.rotation.x,o.attackFlash>0?-.08:Math.sin(o.idleTime*1.8)*.018*scale,5,dt);
    o.mesh.rotation.y=o.yaw;o.parts.hp.visible=o.hurtFlash>0;o.parts.hp.scale.x=Math.max(.01,o.health/o.maxHealth);
    o.parts.hp.quaternion.copy(o.mesh.quaternion).invert().multiply(Game.camera.quaternion);
    o.lightTimer-=dt;if(o.lightTimer<=0){o.lightTimer=.3;ActorLighting.sample(o.mesh,o.x,o.y+o.h*.7,o.z);}
    if(o.parts.weapon?.userData.bowRig)BowDraw.pose(o.parts.weapon,o.target?clamp(1-o.attackCooldown/2.4,0,1):0);
  }
};
const LifeCombat={
  list(){return [...VoxelRuntime.objects.records.keys()].filter(o=>o instanceof NativeLifeActor&&!o.dead);},
  faction(o){if(o===player)return 'player';if(o instanceof NativeLifeActor)return ['bandit','threat'].includes(o.kind)?'raider':o.kind==='rager'?'wild':'town';return o?.def?.hostile?'raider':'neutral';},
  active(o){const t=LifeTowns.towns.get(o.town);return !t||Math.hypot(t.site.x-player.x,t.site.z-player.z)<=100;},
  valid(o){return o===player?!player.dead&&!Player.isCreative():!!o&&!o.dead&&(o instanceof NativeLifeActor?VoxelRuntime.objects.records.has(o)&&this.active(o)&&world.isLoaded(floor(o.x),floor(o.z)):Mobs.list.includes(o));},
  enemy(a,b){
    if(a===b||!this.valid(b))return false;
    if(a.kind==='rager')return b===a.attacker&&LifeTowns.clock<a.angryUntil||!a.tamed&&b===player&&['aggressive','territorial'].includes(a.personality.label)&&Math.hypot(a.x-player.x,a.z-player.z)<(a.personality.label==='territorial'?6:13)||((a.tamed||a.personality.label==='protective')&&['bandit','threat'].includes(b.kind)&&Math.hypot(b.x-a.x,b.z-a.z)<16);
    const fa=this.faction(a),fb=this.faction(b);
    if(fa==='raider')return fb==='town'||b===player;
    if(fa==='town')return fb==='raider'||b===player&&(LifeTowns.hostile(a.town)||LifeTowns.clock<a.angryUntil);
    return false;
  },
  nearest(o,radius=24){let best=null,dist=radius;for(const t of [...this.list(),...Mobs.list,player]){if(!this.enemy(o,t))continue;const d=Math.hypot(t.x-o.x,t.z-o.z);if(d<dist){best=t;dist=d;}}return best;},
  hit(target,amount,source){if(!this.valid(target))return;if(target===player)Player.damage(amount,'was struck by '+(source.kind==='golem'?'a Rocky Golem':source.kind==='rager'?'a Rager':'bandits'),[Math.sin(source.yaw)*-2,1,Math.cos(source.yaw)*-2],{x:source.x,z:source.z});else if(target instanceof NativeLifeActor)target.hurt(amount,source);else target.hurt(amount,'life');},
  nativeTurn(m,playerDistance){
    if(!m.def.hostile)return false;let target=null,best=Math.min(22,playerDistance);
    for(const o of this.list())if(this.faction(o)==='town'&&this.valid(o)){const d=Math.hypot(m.x-o.x,m.z-o.z);if(d<best){target=o;best=d;}}
    if(!target)return false;const dx=target.x-m.x,dy=target.y+target.h*.6-(m.y+m.h*.7),dz=target.z-m.z,len=Math.hypot(dx,dy,dz)||1;
    if(Interaction.raycast(m.x,m.y+m.h*.7,m.z,dx/len,dy/len,dz/len,len))return false;
    m.state='chase';m.yaw=Math.atan2(-dx,-dz);m.moveX=best>1.6?dx/(best||1):0;m.moveZ=best>1.6?dz/(best||1):0;
    if(m.def.explodes){DungeonActors.explosiveTick(m,best,true);return true;}
    if(m.attackCooldown<=0&&Math.abs(target.y-m.y)<3){
      if(m.def.ranged&&m.role!=='sword'&&best<16){m.attackCooldown=40;Entities.spawnArrow(m.x,m.y+m.h*.7,m.z,dx/len*22,dy/len*22,dz/len*22,'skeleton',3);}
      else if(best<2){m.attackCooldown=20;target.hurt(m.def.damage,m);}
    }
    return true;
  },
  arrow(e,nx,ny,nz,terrain){
    const dx=nx-e.x,dy=ny-e.y,dz=nz-e.z,len=Math.hypot(dx,dy,dz);if(!len)return false;
    const source=e.owner==='player'?player:this.list().find(o=>o.runtimeId===e.owner),dirs=[dx/len,dy/len,dz/len];let best=null,max=Math.min(len,terrain);
    const native=Mobs.raycast([e.x,e.y,e.z],dirs,max);if(e.owner==='player'&&native)max=native.dist;
    if(source&&source!==player&&!Player.isCreative()&&!player.dead){const h=rayBox(e.x,e.y,e.z,...dirs,...[player.x-.3,player.y,player.z-.3,player.x+.3,player.y+player.h,player.z+.3]);if(h&&h[0]>=0&&h[0]<max){max=h[0];best=player;}}
    for(const o of this.list()){
      if(!this.valid(o)||o===source||source&&source!==player&&!this.enemy(source,o)||!source&&this.faction(o)!=='town')continue;
      const h=rayBox(e.x,e.y,e.z,...dirs,...o.bounds());if(h&&h[0]>=0&&h[0]<=max){best=o;max=h[0];}
    }
    if(!best)return false;if(best===player)this.hit(best,e.damage,source);else best.hurt(e.damage,source||'hostile');return true;
  }
};
class NativeLifeActor extends RuntimeEntity{
  constructor(data={}){
    super();NativeLifeActor.validate(data);this.restore(data);this.w=this.kind==='golem'?.78:this.kind==='rager'?.8:this.kind==='threat'?.55:.3;this.h=this.kind==='golem'?3.2:this.kind==='rager'?2:this.kind==='threat'?1.5:1.95;this.stepHeight=.6;
    this.maxHealth=this.kind==='golem'?100:this.kind==='rager'?45:this.equipment==='leader'?40:this.kind==='guard'?28:18;this.health=data.health??this.maxHealth;
    this.phase=0;this.lightTimer=0;this.thinkTimer=0;this.attackCooldown=0;this.attackFlash=0;this.hurtFlash=0;this.pathTimer=0;this.path=[];this.target=null;this.attacker=null;this.goal=null;this.fallStart=this.y;this.environmentTimer=0;LifeModels.build(this);
  }
  static validate(d){
    if(!d||!['civilian','guard','trader','golem','bandit','merchant','threat','rager'].includes(d.kind)||![d.x,d.y,d.z].every(Number.isFinite)||Math.abs(d.x)>523950||Math.abs(d.z)>523950||d.y< -1000000||d.y>126||!Personality.valid(d.personality)||typeof d.key!=='string'||d.key.length>128||!/^[a-zA-Z][a-zA-Z0-9_.-]*$/.test(d.key)||typeof d.town!=='string'||d.town.length>80)throw Error('Invalid Life actor');
    for(const k of ['health','yaw','trust','nextTrust','angryUntil','born','expires'])if(d[k]!==undefined&&(!Number.isFinite(d[k])||Math.abs(d[k])>1e10))throw Error('Invalid Life actor number');
    const max=d.kind==='golem'?100:d.kind==='rager'?45:d.equipment==='leader'?40:d.kind==='guard'?28:18;
    for(const k of ['tamed','naturalFriendly'])if(d[k]!==undefined&&typeof d[k]!=='boolean')throw Error('Invalid Life actor flag');
    if(d.health!==undefined&&(d.health<=0||d.health>max)||d.trust!==undefined&&(!Number.isInteger(d.trust)||d.trust<0||d.trust>4)||d.tamed&&!d.naturalFriendly||d.naturalFriendly&&d.personality.label!=='friendly')throw Error('Invalid Life actor trust/health');
    if(d.ownerId!==undefined&&(typeof d.ownerId!=='string'||!/^[a-zA-Z0-9_.-]{1,80}$/.test(d.ownerId)))throw Error('Invalid Rager owner');
    if(!d.home||![d.home.x,d.home.y,d.home.z].every(Number.isFinite)||Object.values(d.home).some(v=>Math.abs(v)>524000))throw Error('Invalid Life actor home');
    if(d.equipment!==undefined&&!['melee','ranged','leader'].includes(d.equipment)||d.event!==undefined&&(typeof d.event!=='string'||d.event.length>80)||d.mode!==undefined&&!['follow','stay'].includes(d.mode))throw Error('Invalid Life actor role');
  }
  restore(d){for(const k of ['x','y','z','kind','key','town','home','personality','equipment','event','naturalFriendly','tamed','trust','nextTrust','angryUntil','yaw','born','expires','mode','ownerId'])this[k]=d[k]??({trust:0,nextTrust:0,angryUntil:0,yaw:0,tamed:false,naturalFriendly:false,mode:'follow'}[k]??this[k]);if(d.health!==undefined)this.health=d.health;if(this.tamed&&!this.ownerId)this.ownerId=LifeTowns.playerId;}
  serialize(){const d={};for(const k of ['x','y','z','health','kind','key','town','home','personality','equipment','event','naturalFriendly','tamed','trust','nextTrust','angryUntil','yaw','born','expires','mode','ownerId'])if(this[k]!==undefined)d[k]=this[k];return JSON.parse(JSON.stringify(d));}
  think(){
    this.state='idle';this.goal=null;const town=LifeTowns.towns.get(this.town),ev=town?.event;
    const danger=LifeCombat.nearest(this,this.kind==='golem'?32:12+this.personality.aggression*16);this.target=null;
    if(this.kind==='rager'){
      if(LifeTowns.clock<this.angryUntil&&LifeCombat.valid(this.attacker))this.target=this.attacker;
      else if(!this.tamed&&['aggressive','territorial'].includes(this.personality.label)&&!player.dead&&!Player.isCreative()&&Math.hypot(this.x-player.x,this.z-player.z)<(this.personality.label==='territorial'?6:13))this.target=player;
      else if(this.tamed||this.personality.label==='protective')this.target=danger;
      if((this.personality.label==='timid'||this.naturalFriendly&&player.sprinting)&&!this.tamed&&Math.hypot(this.x-player.x,this.z-player.z)<10){this.state='flee';this.goal={x:this.x+(this.x-player.x)*2,y:this.y,z:this.z+(this.z-player.z)*2};}
      else if(RagerMount.owns(this)&&this.mode==='follow'&&Math.hypot(this.x-player.x,this.z-player.z)>4&&Math.hypot(this.x-player.x,this.z-player.z)<55){this.state='follow';this.goal={x:player.x,y:player.y,z:player.z};}
    }else if(['civilian','trader','merchant'].includes(this.kind)){
      const scared=!!danger&&this.personality.courage<.5||LifeTowns.hostile(this.town)||!!ev&&['bandit_raid','creature_threat'].includes(ev.type)||LifeTowns.clock<this.angryUntil;
      if(scared){this.state='shelter';this.goal=this.home;}
      else if(ev?.type==='celebration'){this.state='celebrate';this.goal={x:town.site.x+2,y:town.site.y,z:town.site.z+2};}
      else if(this.personality.social>.6&&Math.hypot(this.x-player.x,this.z-player.z)<7&&LifeTowns.reputation>=0){this.state='greet';this.yaw=Math.atan2(this.x-player.x,this.z-player.z);}
    }else{
      this.target=danger;
      if(this.kind==='bandit'&&ev?.focusKey&&this.equipment!=='ranged'){const focus=LifeTowns.actors(this.town).find(o=>o.key===ev.focusKey);if(LifeCombat.valid(focus))this.target=focus;}
      if(this.kind==='golem'&&this.personality.loyalty>.7){const civilians=LifeTowns.actors(this.town).filter(o=>o.kind==='civilian');const threats=LifeCombat.list().filter(o=>LifeCombat.enemy(this,o)&&Math.hypot(o.x-this.x,o.z-this.z)<32);threats.sort((a,b)=>Math.min(Infinity,...civilians.map(c=>Math.hypot(c.x-a.x,c.z-a.z)))-Math.min(Infinity,...civilians.map(c=>Math.hypot(c.x-b.x,c.z-b.z))));if(threats[0])this.target=threats[0];}
      if(danger&&this.personality.courage<.35&&(this.health<this.maxHealth*.65||this.kind==='bandit'&&LifeTowns.actors(this.town).filter(o=>o.kind==='bandit').length<2)){this.state='flee';this.goal=this.home;this.target=null;}
      else if(!danger&&ev&&['detection','warning','preparation'].includes(ev.phase)&&['guard','golem'].includes(this.kind)){this.state='defend';this.goal=town.posts?.[0]||this.home;}
      else if(!danger&&['bandit','threat'].includes(this.kind)&&town?.site){this.state='advance';if(town.site.kind==='bandit_outpost'){const angle=LifeTowns.clock*.025+(hashString(this.key)%6);this.state='patrol';this.goal={x:town.site.x+Math.cos(angle)*22,y:town.site.y,z:town.site.z+Math.sin(angle)*22};}else{const focus=LifeTowns.actors(this.town).find(o=>o.key===ev?.focusKey);if(focus&&this.equipment!=='ranged')this.target=focus;const flank=this.equipment==='ranged'?10:0;this.goal={x:town.site.x+flank,y:town.site.y,z:town.site.z};}}
      else if(!danger&&ev?.type==='guard_patrol'&&this.kind==='guard'){this.state='patrol';const angle=LifeTowns.clock*.03+(hashString(this.key)%6);this.goal={x:town.site.x+Math.cos(angle)*29,y:town.site.y,z:town.site.z+Math.sin(angle)*29};}
    }
    if(this.target){this.state='combat';this.goal=this.target;}
    if(this.kind==='rager'&&!this.tamed&&this.personality.label==='loyal'&&!this.target){const peer=LifeCombat.list().find(o=>o!==this&&o.kind==='rager'&&Math.hypot(o.x-this.x,o.z-this.z)<20);if(peer&&Math.hypot(peer.x-this.x,peer.z-this.z)>4){this.state='follow';this.goal=peer;}}
    if(!this.goal&&this.state==='idle'){
      const r=new Rand(hashString(this.key+':'+floor(LifeTowns.clock/8))),a=r.next()*Math.PI*2,d=2+r.next()*5;
      this.goal={x:this.home.x+Math.cos(a)*d,y:this.home.y,z:this.home.z+Math.sin(a)*d};
    }
  }
  update(dt){
    if(Game.paused||!Game.ready||!Game.running)return;dt=Math.min(dt,.05);const near=Math.hypot(this.x-player.x,this.z-player.z)<110;
    this.mesh.visible=near&&LifeCombat.active(this)&&world.isLoaded(floor(this.x),floor(this.z));if(!this.mesh.visible)return;
    if(Game.worldInfo.rules?.hostiles===false&&['bandit','threat'].includes(this.kind)){LifeTowns.forget(this);return;}
    if(this.expires&&!this.event&&LifeTowns.clock>this.expires){LifeTowns.forget(this);return;}
    this.environmentTimer-=dt;
    this.underwater=Physics.inFluid(this.x,this.y+this.h*.9,this.z,B.water)?(this.underwater||0)+dt:0;
    if(this.environmentTimer<=0){this.environmentTimer=1;if(this.underwater>10){this.hurt(2,'drowned');if(this.dead)return;}const b=world.getBlock(floor(this.x),floor(this.y+.2),floor(this.z));if([B.lava,B.fire,B.cactus].includes(b)){this.hurt(b===B.lava?6:2,'environment');if(this.dead)return;}}
    if(this.onGround){const fall=this.fallStart-this.y;if(fall>3){this.hurt(floor(fall-3),'fall');if(this.dead)return;}this.fallStart=this.y;}else this.fallStart=Math.max(this.fallStart,this.y);
    this.attackCooldown-=dt;this.attackFlash=Math.max(0,this.attackFlash-dt);this.hurtFlash=Math.max(0,this.hurtFlash-dt);
    if(RagerMount.riding===this){RagerMount.update(this,dt);LifeModels.animate(this,dt);return;}
    if(this.thinkTimer<=0){this.thinkTimer=.5+this.personality.caution*.3;this.think();}else this.thinkTimer-=dt;
    if(this.target&&!LifeCombat.valid(this.target)){this.target=null;this.goal=null;}
    const distance=this.target?Math.hypot(this.x-this.target.x,this.z-this.target.z):Infinity,range=this.kind==='golem'?2.7:this.equipment==='ranged'?15:2;
    if(this.target&&distance<range&&Math.abs(this.target.y-this.y)<3&&LifeCombat.enemy(this,this.target)){
      const eye=[this.x,this.y+this.h*.75,this.z],dest=[this.target.x,this.target.y+(this.target.h||1.8)*.6,this.target.z],delta=dest.map((v,i)=>v-eye[i]),len=Math.hypot(...delta),blocked=Interaction.raycast(...eye,...delta.map(v=>v/len),len);
      if(!blocked&&this.attackCooldown<=0){
        this.attackCooldown=this.equipment==='ranged'?2.4:this.kind==='golem'?1.5:1.15;this.attackFlash=.45;
        if(this.equipment==='ranged'){const horizontal=Math.max(.1,Math.hypot(delta[0],delta[2])),time=horizontal/19;Entities.spawnArrow(...eye,delta[0]/horizontal*19,delta[1]/time+10*time,delta[2]/horizontal*19,this.runtimeId,3);}
        else LifeCombat.hit(this.target,this.kind==='golem'?12:this.kind==='rager'?6:this.equipment==='leader'?6:3,this);
      }
      if(!blocked&&this.equipment!=='ranged')this.goal=null;
      else if(!blocked&&distance>7)this.goal=null;
    }
    this.vx=this.vz=0;
    if(this.goal)LifeNav.move(this,this.goal,dt,this.state==='flee'?2.8:this.kind==='golem'?1.7:this.kind==='rager'?3:this.state==='combat'||this.state==='advance'?2.3:1.2);
    else if(LandWater.wet(this))LandWater.move(this,dt,1.4);
    else {LandWater.dry(this);Physics.move(this,0,Physics.gravityStep(this,dt),0);}
    // A moved/edited home cannot trap an NPC forever inside a solid wall.
    if(Physics.intersects(this)&&this.onGround!==true){this.stuck=(this.stuck||0)+dt;if(this.stuck>2){const p=LifeTowns.clearNear(this,this.home,4);if(p)Object.assign(this,p);this.stuck=0;}}else this.stuck=0;
    LifeModels.animate(this,dt);
  }
  hurt(amount,source){
    if(this.dead||!LifeCombat.active(this)||!Number.isFinite(amount)||amount<=0||this.hurtFlash>0)return;this.hurtFlash=.25;this.health-=amount;this.attacker=source==='player'?player:source;this.angryUntil=LifeTowns.clock+35;this.thinkTimer=0;
    const byPlayer=source===player||source==='player';
    if(byPlayer&&['civilian','guard','trader','golem','merchant'].includes(this.kind))LifeTowns.change(this.town,this.kind==='golem'?-12:-8,'attacked '+this.kind);
    if(byPlayer&&['bandit','threat'].includes(this.kind)){const town=LifeTowns.towns.get(this.town);if(town?.event)town.event.contribution+=amount;}
    if(this.health<=0){
      this.dead=true;const town=LifeTowns.towns.get(this.town);
      if(byPlayer&&['civilian','guard','trader','golem','merchant'].includes(this.kind))LifeTowns.change(this.town,-25,'killed '+this.kind);
      if(byPlayer&&['bandit','threat'].includes(this.kind)&&town?.site.kind==='life_town')LifeTowns.change(this.town,2,'defeated a town attacker');
      if(town&&['civilian','trader'].includes(this.kind))town.supplies=Math.max(0,town.supplies-3);
      if(['bandit','threat'].includes(this.kind))Entities.spawnItem(this.x,this.y+.5,this.z,{name:this.kind==='bandit'?'emerald':'leather',count:1});
      LifeTowns.recordDeath(this);VoxelRuntime.objects.destroy(this);
    }
  }
  interact({action}){
    if(action==='attack'){this.hurt(Items.get(Player.held()?.name)?.damage||1,'player');Inventory.damageHeldTool();return;}
    if(action!=='use'||LifeTowns.clock<(this.nextTalk||0))return;this.nextTalk=LifeTowns.clock+.75;
    if(this.kind==='rager'){RagerMount.interact(this);return;}
    if(['trader','merchant'].includes(this.kind)){LifeTowns.trade(this);return;}
    if(this.kind==='civilian'){LifeTowns.assist(this);return;}
    if(this.kind==='guard'||this.kind==='golem')HUD.message(LifeTowns.hostile(this.town)?'Leave. Your actions are remembered.':LifeTowns.title()==='Heroic Knight'?'Welcome, Heroic Knight. We remember your help.':'We keep this town safe. Protect our people.');
  }
  onDestroy(){if(RagerMount.riding===this)RagerMount.leave(false);}
}
const RagerMount={
  riding:null,
  owns(o){return o.tamed&&o.ownerId===LifeTowns.playerId;},
  interact(o){
    if(o.tamed&&!this.owns(o)){HUD.message('This Rager recognizes a different owner.');return;}
    if(o.tamed){if(player.sneaking){o.mode=o.mode==='follow'?'stay':'follow';HUD.message('Rager: '+o.mode);return;}if(this.riding||Watercraft.riding)return;
      if(!LifeNav.clear({...o,w:.35,h:3},o.x,o.y,o.z)){HUD.message('The Rager needs more headroom.');return;}this.riding=o;Fishing.cancel();Input.reset();HUD.message('Riding Rager · move to steer, Jump, Sneak / Down to dismount.');return;}
    if(!o.naturalFriendly){HUD.message('This '+o.personality.label+' Rager cannot be tamed.');return;}
    if(!player.sneaking||player.sprinting){HUD.message('A friendly Rager. Sneak and offer an apple calmly.');return;}
    if(LifeTowns.clock<o.nextTrust){HUD.message('Let the Rager get used to you before offering another apple.');return;}
    if(Player.held()?.name!=='apple'){HUD.message('Offer an apple to earn its trust.');return;}
    Inventory.consumeHeld();o.trust=Math.min(4,o.trust+1);o.nextTrust=LifeTowns.clock+20;
    HUD.message('Rager trust '+o.trust+'/4'+(o.trust===4?' · Tamed! Use to ride.':' · It is beginning to trust you.'));
    if(o.trust===4){o.tamed=true;o.ownerId=LifeTowns.playerId;o.mode='follow';Resources.disposeTree(o.mesh);LifeModels.build(o);Game.scene.add(o.mesh);VoxelRuntime.objects.sync(o);Events.emit('ragerTamed',o);}
  },
  drive(dt,mx,mz){const o=this.riding;if(!o)return false;if(player.dead||!VoxelRuntime.objects.records.has(o)){this.leave(false);return false;}if(player.sneaking){this.leave();return !!this.riding;}o.riderInput=Input.active()?{mx,mz,jump:!!Input.keys.Space}:null;player.flying=player.swimming=player.lowPose=false;player.h=1.8;player.eyeHeight=1.4;player.vx=player.vy=player.vz=0;return true;},
  update(o,dt){
    if(player.dead){this.leave(false);return;}const i=Input.active()?o.riderInput:null,dir=Player.forward(),right=[Math.cos(player.yaw),-Math.sin(player.yaw)],mx=i?.mx||0,mz=i?.mz||0,len=Math.max(1,Math.hypot(mx,mz)),speed=7;
    o.vx=(dir[0]*mz+right[0]*mx)/len*speed;o.vz=(dir[2]*mz+right[1]*mx)/len*speed;o.yaw=Motion.angle(o.yaw,player.yaw,7,dt);if(i?.jump&&o.onGround)o.vy=8;
    const old=[o.x,o.y,o.z];if(LandWater.wet(o))LandWater.move(o,dt,speed,o.vx/speed,o.vz/speed,true);else{LandWater.dry(o);Physics.move(o,o.vx*dt,Physics.gravityStep(o,dt),o.vz*dt);}
    if(Physics.intersects({x:o.x,y:o.y+1.25,z:o.z,w:.3,h:1.8})){[o.x,o.y,o.z]=old;o.vx=o.vz=0;}
    Object.assign(player,{x:o.x,y:o.y+1.25,z:o.z,onGround:true,fallStart:o.y+1.25,inWater:false,headInWater:false});
  },
  leave(safe=true){const o=this.riding;if(!o)return true;if(safe){let p=null;for(let i=0;i<12&&!p;i++){const a=i*Math.PI/6;p=LifeNav.ground(player,o.x+Math.cos(a)*2.3,o.z+Math.sin(a)*2.3,o.y);}if(!p){HUD.message('Move to clear ground before dismounting.');return false;}Object.assign(player,p,{vx:0,vy:0,vz:0,fallStart:p.y});}this.riding=null;o.riderInput=null;o.vx=o.vz=0;return true;}
};
