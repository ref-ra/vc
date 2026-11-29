const buildModel=require('./model');
const assets=require('./assets');
exports.activate=function(ctx){
  const get=n=>ctx.systems.get('engine:'+n),T=get('THREE'),game=get('Game'),p=get('player'),input=get('Input'),native=get('Interaction'),resources=get('Resources');
  const specs=[{id:'m1911',name:'M1911',capacity:7,damage:9,delay:.25,pellets:1},{id:'m16a1',name:'M16A1',capacity:30,damage:7,delay:.1,pellets:1},{id:'m870',name:'M870',capacity:5,damage:4,delay:1.82,pellets:8}];
  const state={armed:false,weapon:0,ammo:specs.map(s=>s.capacity),cooldown:0,reload:0,shots:0,hits:0,hitTime:0,animation:'',animationTime:0};
  const models=specs.map(s=>buildModel(ctx,s.id,assets)),holder=new T.Group();game.camera.add(holder);models.forEach(m=>holder.add(m.container));
  let firing=false,reloadingWeapon=0,idleTime=0;const traces=[];
  const sounds=specs.map(s=>Array.from({length:4},()=>new Audio(assets[s.id].sound)));let soundIndex=0;
  function sound(){const a=sounds[state.weapon][soundIndex++%4],v=get('Settings').value;a.volume=Math.max(0,Math.min(1,v.volume*v.effectsVolume));a.currentTime=0;a.play().catch(()=>{});}
  function clear(){for(const t of traces)resources.disposeTree(t.line);traces.length=0;}
  ctx.defer(()=>{clear();sounds.flat().forEach(a=>{a.pause();a.removeAttribute('src');a.load();});resources.disposeTree(holder);models.forEach(m=>m.texture.dispose());});
  function ready(){return game.running&&game.ready&&!game.paused&&!p.dead&&!get('Screens').isOpen();}
  function animate(name){state.animation=name;state.animationTime=0;}
  function toggle(){if(!ready())return;state.armed=!state.armed;input.buttons[0]=false;native.breaking=null;firing=false;if(state.armed)animate('draw');else {state.reload=0;state.animation='';}}
  function cycle(){if(!ready()||!state.armed||state.reload)return;state.weapon=(state.weapon+1)%specs.length;input.buttons[0]=false;firing=false;state.cooldown=0;animate('draw');}
  function reload(){if(!ready()||!state.armed||state.reload||state.ammo[state.weapon]>=specs[state.weapon].capacity)return;reloadingWeapon=state.weapon;state.reload=models[state.weapon].length('fp.reload');animate('fp.reload');}
  function tracer(a,b){const line=new T.Line(new T.BufferGeometry().setFromPoints([a,b]),new T.LineBasicMaterial({color:0xffdb8a}));game.scene.add(line);traces.push({line,time:.08});if(traces.length>32)resources.disposeTree(traces.shift().line);}
  function cast(origin,direction,range,damage){const block=native.raycast(...origin.toArray(),...direction.toArray(),range);let limit=block?block.dist:range;const mob=get('Mobs').raycast(origin.toArray(),direction.toArray(),limit);
    if(mob){const hit=new T.Ray(origin,direction).intersectBox(new T.Box3(new T.Vector3(mob.x-mob.w,mob.y,mob.z-mob.w),new T.Vector3(mob.x+mob.w,mob.y+mob.h,mob.z+mob.w)),new T.Vector3());if(hit){limit=origin.distanceTo(hit);mob.hurt(damage,'player',direction.clone().multiplyScalar(.5).toArray());state.hits++;state.hitTime=.15;}}
    tracer(origin,origin.clone().addScaledVector(direction,limit));}
  function fire(){if(!ready()||!state.armed||state.cooldown>0||state.reload>0||state.animation==='draw')return false;const spec=specs[state.weapon];if(!state.ammo[state.weapon]){reload();return false;}
    state.ammo[state.weapon]--;state.cooldown=spec.delay;state.shots++;animate('shoot');const origin=new T.Vector3(...get('Player').eye()),direction=new T.Vector3(...get('Player').lookDir());
    for(let i=0;i<spec.pellets;i++){const d=direction.clone();if(i){d.x+=(Math.random()-.5)*.12;d.y+=(Math.random()-.5)*.12;d.z+=(Math.random()-.5)*.12;d.normalize();}cast(origin,d,64,spec.damage);}
    p.pitch=Math.min(1.5,p.pitch+(state.weapon===2?.025:.008));sound();return true;}
  ctx.patch('engine:Interaction','update',function(next,dt){if(state.armed&&ready()){native.breaking=null;native.highlight.visible=false;native.crack.visible=false;document.getElementById('breakhint').style.display='none';native.eatTimer=0;native.target=null;native.targetMob=null;native.targetRuntime=null;p.damageTimer=Math.max(0,p.damageTimer-dt);if(input.active()&&input.buttons[0])fire();return;}return next(dt);});
  ctx.patch('engine:Avatar','update',function(next,dt){const result=next(dt);if(state.armed&&ready())get('Avatar').hand.visible=false;return result;});
  ctx.patch('engine:Input','reset',function(next,...args){firing=false;return next(...args);});
  const panel=document.createElement('section');panel.setAttribute('aria-label','TACZ armory');panel.innerHTML='<div class="brand">TACZ <span>V17 / ARMORY</span></div><div class="status"></div><div class="actions"><button data-action="toggle">Equip · V</button><button data-action="cycle">Switch · B</button><button data-action="reload">Reload · X</button><button data-action="fire">FIRE</button></div><div class="tip"></div>';
  const shadow=ctx.ui.mount(panel,ctx.package.text('style.css'));
  const actions={toggle,cycle,reload};for(const [name,fn] of Object.entries(actions))panel.querySelector('[data-action="'+name+'"]').onclick=()=>{fn();refresh();};
  const fireButton=panel.querySelector('[data-action="fire"]');fireButton.onpointerdown=e=>{e.preventDefault();if(!ready())return;fireButton.setPointerCapture(e.pointerId);firing=true;fire();};fireButton.onpointerup=fireButton.onpointercancel=fireButton.onlostpointercapture=()=>firing=false;
  ctx.events.onEngine('unlock',()=>firing=false);ctx.events.onEngine('keypress',code=>{const action={KeyV:'toggle',KeyB:'cycle',KeyX:'reload'}[code];if(action)actions[action]();});
  function refresh(){shadow.host.hidden=!(game.running&&game.ready);const s=specs[state.weapon];panel.querySelector('.status').textContent=state.armed?s.name+' · '+state.ammo[state.weapon]+' / '+s.capacity+(state.reload?' · RELOADING':'')+(state.hitTime?' · HIT ✕':''):'Holstered · normal mining';panel.querySelector('[data-action="toggle"]').textContent=state.armed?'Holster · V':'Equip · V';panel.querySelector('.tip').textContent=game.paused?'Paused — resume the game.':'Hold left click / Mine / FIRE · infinite reserve ammo';}
  function update(dt){idleTime+=dt;state.cooldown=Math.max(0,state.cooldown-dt);state.hitTime=Math.max(0,state.hitTime-dt);if(state.reload>0){state.reload=Math.max(0,state.reload-dt);if(!state.reload)state.ammo[reloadingWeapon]=specs[reloadingWeapon].capacity;}
    if(state.animation){state.animationTime+=dt;const duration=models[state.weapon].length(state.animation);if(state.animationTime>=duration){if(state.animation==='shoot'&&state.weapon===2){animate('fp.pump');}else state.animation='';}}
    for(let i=traces.length-1;i>=0;i--){traces[i].time-=dt;if(traces[i].time<=0){resources.disposeTree(traces[i].line);traces.splice(i,1);}}
    if(firing&&input.active())fire();}
  function present(){holder.visible=ready()&&state.armed&&!get('Settings').value.thirdPerson;holder.position.set(.30,-.28,-.88);holder.rotation.set(0,-.12,0);models.forEach((m,i)=>m.container.visible=i===state.weapon);const m=models[state.weapon];m.pose(state.animation?[[state.animation,state.animationTime]]:[['fp.hold',idleTime%(m.length('fp.hold')||1)]]);refresh();}
  function reset(){state.armed=false;state.weapon=0;state.ammo=specs.map(s=>s.capacity);state.cooldown=state.reload=state.hitTime=state.shots=state.hits=0;state.animation='';state.animationTime=0;firing=false;clear();holder.visible=false;}
  ctx.hook('start',reset);ctx.hook('stop',()=>{reset();refresh();});ctx.hook('update',update);ctx.hook('beforeRender',present);ctx.systems.register('tacz_port:armory',{state,specs,models,holder,toggle,cycle,reload,fire,cast,update,present,ready});
  refresh();
};
