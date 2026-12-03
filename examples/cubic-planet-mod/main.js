const configAPI=require('./lib/config'),math=require('./lib/math'),makeWorld=require('./lib/world'),makeGravity=require('./lib/gravity'),makeEnvironment=require('./lib/environment'),registerEntities=require('./lib/entities'),meshWorker=require('./lib/worker'),makeUI=require('./lib/ui'),cast=require('./lib/raycast');
exports.activate=function(ctx){
 const E={};for(const n of ['THREE','Game','player','Player','world','Input','Physics','Graphics','Avatar','Resources','Screens','Sky','HUD','Weather','Environment','Blocks','Items','Mesher','Atlas','Settings','TouchControls','Interaction','Inventory','ChunkManager','Entities','Mobs','Particles','WorldAtmosphere','Events'])E[n]=ctx.systems.get('engine:'+n);
 const T=E.THREE,p=E.player,DIM='cubic_planet:world',Dimension=ctx.classes.get('engine:RuntimeDimension');let current=null,traveling=false,ui,sourceCameraFar=null;
 const active=()=>!!current&&ctx.dimensions.current()===DIM,get=()=>current;
 const actors=registerEntities(ctx,E,active,get);
 ctx.workers.register('cubic_planet.mesh',{category:'world',handler:meshWorker.handler(),validate:p=>p&&p.config&&[p.cx,p.cy,p.cz].every(n=>Number.isInteger(n)&&Math.abs(n)<64)&&Array.isArray(p.edits)&&p.edits.length<=32768&&p.ids&&Array.isArray(p.defs),validateResult:d=>d&&d.position instanceof Float32Array&&d.position.length<=16*16*16*6*12&&d.position.length%3===0&&d.index instanceof Uint32Array&&d.index.length%3===0&&d.position.every(Number.isFinite)});
 ctx.workers.register('cubic_planet.empty',{category:'world',handler:async function emptyPlanetBacking(p,job){await job.cooperate();return {blocks:new Uint8Array(32768),meta:new Uint8Array(32768),biomes:new Uint8Array(256),height:new Uint8Array(256),cols:Array(256).fill(null)};},validate:p=>p&&Number.isInteger(p.cx)&&Number.isInteger(p.cz)});
 ctx.classes.register('cubic_planet:Planet',class Planet extends Dimension{
  constructor(options={}){super(options);this.config=configAPI.validate(options.config);this.seed=this.config.seed;this.terrainTask='cubic_planet.empty';this.decorate=false;this.W=makeWorld(ctx,E,this.config);this.G=makeGravity(E,this.W);this.env=makeEnvironment(E,this.W,this.G);this.W.group.visible=false;this.spawn=this.G.spawn();this.frame=null;this.startedPregen=false;}
  onEnter(){if(sourceCameraFar===null)sourceCameraFar=E.Game.camera.far;current=this;this.W.group.visible=true;this.W.rebuildFar();this.G.initialize(this.frame);this.W.update();}
  onLeave(){E.Game.camera.up.set(0,1,0);E.Game.camera.far=sourceCameraFar||1000;E.Game.camera.updateProjectionMatrix();this.W.group.visible=false;this.W.reset();if(current===this)current=null;}
  serialize(){const d=this.W.serialize();d.gravity=this.G.snapshot();return d;}
  restore(d){this.W.restore(d);this.frame=d?.gravity||null;if(active()){this.G.initialize(this.frame);}}
  dispose(){this.W.dispose();this.env.dispose();if(current===this)current=null;super.dispose();}
 });
 // Runtime patch API owns the wrappers. World is a class instance: install
 // reversible own method descriptors so the same managed patches can wrap it.
 function patch(system,method,fn){const object=E[system],descriptor=Object.getOwnPropertyDescriptor(object,method);if(!descriptor){const inherited=object[method];if(typeof inherited!=='function')throw Error('Missing engine method '+system+'.'+method);Object.defineProperty(object,method,{value:inherited,writable:true,configurable:true});ctx.defer(()=>{delete object[method];});}ctx.patch('engine:'+system,method,fn);}
 for(const [method,fn]of Object.entries({getBlock:(x,y,z)=>current.W.block(x,y,z),getMeta:(x,y,z)=>current.W.state.meta.get(current.W.key(x,y,z))||0,setBlock:(x,y,z,id,m=0)=>current.W.set(x,y,z,id,m),setMeta:(x,y,z,m)=>current.W.set(x,y,z,current.W.block(x,y,z),m),getTile:(x,y,z)=>current.W.tile(x,y,z),setTile:(x,y,z,t)=>{if(t?.type!=='chest'||!Array.isArray(t.slots)||t.slots.length!==27||t.slots.some(s=>s&&(!E.Items.get(s.name)||!Number.isInteger(s.count)||s.count<1||s.count>64))||current.W.state.tiles.size>=2048)return false;current.W.state.tiles.set(current.W.key(x,y,z),t);return true;},isLoaded:()=>true,getSky:(x,y,z)=>current.W.state.kernel.surface([x,y,z]).depth>-.5?15:0,getBlockLight:(x,y,z)=>{let light=0;for(const [key,id]of current.W.state.edits)if(E.Blocks.byId[id]?.light){const pos=key.split(',').map(Number),d=Math.hypot(pos[0]-x,pos[1]-y,pos[2]-z);if(d<8)light=Math.max(light,15-Math.ceil(d*2));}return light;}}))patch('world',method,function(next,...args){return active()?fn(...args):next(...args);});
 patch('Player','eye',(next)=>active()?current.G.eye():next());patch('Player','lookDir',(next)=>active()?current.G.look():next());patch('Player','forward',(next)=>active()?current.G.state.forward.toArray():next());patch('Player','update',(next,dt)=>active()?current.G.update(dt):next(dt));patch('Player','respawn',(next)=>active()?current.G.respawn():next());
 patch('Physics','intersects',(next,body)=>active()&&body===p?false:next(body));
 patch('Avatar','update',(next,dt)=>active()?current.G.camera(dt):next(dt));
 patch('ChunkManager','update',(next,...a)=>active()?current.W.update():next(...a));patch('ChunkManager','isReady',(next,...a)=>active()?true:next(...a));patch('ChunkManager','spawnProgress',(next,...a)=>active()?1:next(...a));patch('Game','settleSpawn',(next,...a)=>{if(!active())return next(...a);});
 for(const [system,method]of [['Mobs','update'],['Mobs','spawnTick'],['Entities','update'],['Particles','update'],['WorldAtmosphere','update'],['Weather','update'],['Weather','tick']])patch(system,method,(next,...a)=>{if(!active())return next(...a);});
 patch('Entities','spawnItem',(next,...a)=>active()?actors.drop(...a):next(...a));
 patch('Particles','blockBreak',(next,...a)=>{if(!active())return next(...a);});
 patch('Game','tick',(next)=>{if(!active())return next();const W=current.W;W.tick();p.ticksAlive++;p.hurtTimer=Math.max(0,p.hurtTimer-.05);if(!E.Player.isCreative()&&!p.dead){if(p.headInWater){p.air--;if(p.air<0&&p.ticksAlive%20===0)E.Player.damage(2,'drowned on Cubic Planet');}else p.air=Math.min(300,p.air+4);if(p.ticksAlive%1200===0)p.hunger=Math.max(0,p.hunger-1);if(!p.hunger&&p.ticksAlive%80===0)E.Player.damage(1,'starved');if(p.hunger>=18&&p.health<20&&p.ticksAlive%100===0)p.health++;}E.Events.emit('tick');window.VoxelRuntime.tick();});
 patch('Sky','update',(next,dt,...a)=>{if(!active())return next(dt,...a);});
 patch('Environment','update',(next,...a)=>{if(!active())return next(...a);const W=current.W,u=W.material.uniforms;u.uTime.value=W.state.time;u.uAtlas.value=E.Atlas.texture;u.uTiles.value=E.Atlas.tilesPerRow;u.uHeldPosition.value.fromArray(current.G.eye());const held=E.Player.held(),torch=held?.name==='torch'||p.offhand[0]?.name==='torch';u.uHeldIntensity.value=torch?1.2:0;u.uHeldRadius.value=8;u.uHeldColor.value.set('#ffce82');});
 patch('Graphics','render',(next,dt)=>active()&&E.Game.ready?current.env.render(next,dt):next(dt));
 patch('Interaction','raycast',(next,ox,oy,oz,dx,dy,dz,reach,liquid)=>active()?cast(current.W.block,E.Blocks.byId,[ox,oy,oz],[dx,dy,dz],reach,liquid):next(ox,oy,oz,dx,dy,dz,reach,liquid));
 patch('Interaction','placeHeldBlock',(next,item)=>{
  if(!active())return next(item);const W=current.W,t=E.Interaction.target;if(!t)return;const def=E.Blocks.byId[item.block];if(!def)return;
  if(!['cube','liquid'].includes(def.model)||['furnace','crafting_table','piston','sticky_piston'].includes(def.name)){E.HUD.message('This oriented/mechanical block is not supported by Cubic Planet 0.1; see the compatibility guide.');return;}
  let at=[t.x,t.y,t.z];if(!E.Blocks.byId[W.block(...at)].replaceable){const d=W.state.kernel.dirs[t.face];if(!d)return;at=at.map((n,i)=>n+d[i]);}
  if(!E.Blocks.byId[W.block(...at)].replaceable)return;
  const up=current.G.state.up;for(const h of [.3,.9,1.5]){const c=new T.Vector3(p.x,p.y,p.z).addScaledVector(up,h);if(at.every((v,i)=>Math.abs(c.getComponent(i)-(v+.5))<.8))return;}
  if(W.set(...at,def.id)&&!E.Player.isCreative())E.Inventory.consumeHeld();
 });
 patch('Interaction','use',(next)=>{if(!active())return next();const W=current.W,t=E.Interaction.target,held=E.Player.held(),item=held&&E.Items.get(held.name);
  if(t){const id=W.block(t.x,t.y,t.z);if(id===W.ids.chest){if(!W.tile(t.x,t.y,t.z)){E.HUD.message(W.state.error);return;}E.Screens.open('chest',{x:t.x,y:t.y,z:t.z});return;}if(id===W.ids.glowstone){W.state.steadfast=30;E.HUD.message('Steadfast · 30 seconds of heavy gravity');return;}}
  if(item?.armor){return next();}if(item?.type==='block')return E.Interaction.placeHeldBlock(item);
  if(item&&['bucket','water_bucket','lava_bucket'].includes(item.name))return item.onUse?.(t,held);
  if(item?.name==='bow'){if(E.Interaction.attackCooldown>0)return;if(!E.Player.isCreative()&&!E.Inventory.removeItem(p.inventory,'arrow',1)){E.HUD.message('No arrows');return;}E.Interaction.attackCooldown=.8;E.Inventory.damageHeldTool();const at=current.G.eye(),d=current.G.look();ctx.entities.spawn('cubic_planet:Traveler',{kind:'projectile',x:at[0]+d[0],y:at[1]+d[1],z:at[2]+d[2],vx:d[0]*24,vy:d[1]*24,vz:d[2]*24});return;}
  if(!item||item.food)return;E.HUD.message('This tool interaction is not adapted to planetary gravity in 0.1.');
 });
 patch('Interaction','breakBlock',(next,x,y,z,drop,...a)=>{if(!active())return next(x,y,z,drop,...a);const W=current.W,id=W.block(x,y,z);if(id===W.ids.bedrock)return;const container=W.tile(x,y,z);if(W.set(x,y,z,0)){if(drop&&!E.Player.isCreative()){const name=E.Blocks.byId[id]?.name;if(E.Items.get(name))actors.drop(x+.5,y+.5,z+.5,{name,count:1});}if(container)for(const stack of container.slots)if(stack)actors.drop(x+.5,y+.5,z+.5,stack);}});
 patch('Interaction','checkSupport',(next,...a)=>{if(!active())return next(...a);});
 patch('HUD','update',(next,...a)=>{const out=next(...a);if(active())document.getElementById('mode').textContent='CUBIC PLANET · '+math.faces[math.faceAt([p.x,p.y,p.z])].name.toUpperCase()+' · '+(E.Player.isCreative()?'CREATIVE':'SURVIVAL');return out;});
 async function enter(config){if(traveling)return false;traveling=true;try{config=configAPI.validate(config);if(!E.Game.running){E.Game.start(config.seed,null,{name:'Cubic Planet',type:'flat',rules:{structures:false,hostiles:false}});}
   if(!ctx.discover().dimensions.some(d=>d.id===DIM))ctx.dimensions.create(DIM,'cubic_planet:Planet',{config});
   await ctx.dimensions.transition(DIM);return true;
  }catch(e){E.HUD.message('Planet entry failed safely: '+e.message);return false;}finally{traveling=false;ui?.refresh();}}
 async function leave(){if(traveling||!active())return false;traveling=true;try{await ctx.dimensions.transition('engine:overworld');return true;}finally{traveling=false;ui?.refresh();}}
 function ready(){if(!active())return;const W=current.W,G=current.G;if(!G.state.initialized)G.initialize(current.frame);W.group.visible=true;W.update();if(!ctx.entities.list().some(e=>e.kind==='grazer')){for(const [face,u,v]of [[0,8,6],[1,-8,7],[2,8,0],[3,0,8],[4,7,-5],[5,-5,8]]){const at=W.state.kernel.point(face,u,v,3);actors.spawn('grazer',at);}if(E.Game.worldInfo.rules.hostiles)actors.spawn('sentinel',W.state.kernel.point(W.state.config.start,12,12,3));}
  if(!current.startedPregen){current.startedPregen=true;if(W.state.config.pregen!=='none')void W.pregenerate(W.state.config.pregen);}
  E.HUD.message('CUBIC PLANET: walk across edges; gravity follows the surface. P / Planet opens controls. Export saves with this mod ZIP.');
 }
 ctx.hook('ready',ready);ctx.hook('start',()=>ui?.refresh());ctx.hook('stop',()=>{if(current){current.W.group.visible=false;current.W.reset();}ui?.refresh();});
 ctx.hook('update',dt=>{if(!active())return;const W=current.W;W.state.time=(W.state.time+dt*20)%24000;W.state.boots=(p.equipment[3]?.name==='iron_boots')||W.state.steadfast>0;ui?.refresh();});
 ctx.hook('beforeRender',()=>ui?.refresh());ctx.events.onEngine('keypress',code=>{if(code==='KeyP')ui?.toggle();});
 ctx.events.onEngine('atlasRebuilt',()=>{if(active()){current.W.reset();current.W.rebuildFar();}});
 const api={math,config:configAPI,enter,leave,ready,get active(){return active();},get current(){return current;},get traveling(){return traveling;},actors};
 ui=makeUI(ctx,E,api);ctx.systems.register('cubic_planet:planet',api);
 ctx.defer(()=>{if(current){current.W.group.visible=false;}E.Avatar.hand.visible=false;});
};
