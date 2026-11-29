module.exports=function(ctx,portals){
  const get=n=>ctx.systems.get('engine:'+n),T=get('THREE'),p=get('player'),game=get('Game'),input=get('Input'),native=get('Interaction'),resources=get('Resources');
  const Entity=ctx.classes.get('engine:RuntimeEntity');
  ctx.classes.register('nexus:Target',class Target extends Entity{
    constructor(d={}){super(d);this.hp=Number.isFinite(d.hp)?Math.max(0,Math.min(30,d.hp)):30;this.w=.5;this.h=2;this.timer=0;this.mesh=new T.Group();
      const disc=new T.Mesh(new T.CylinderGeometry(.55,.55,.12,24),new T.MeshBasicMaterial({color:0xff684c}));disc.rotation.x=Math.PI/2;disc.position.y=1.4;this.mesh.add(disc);
      const bull=new T.Mesh(new T.TorusGeometry(.28,.06,6,24),new T.MeshBasicMaterial({color:0xffedbd}));bull.position.set(0,1.4,.08);this.mesh.add(bull);
      const pole=new T.Mesh(new T.BoxGeometry(.09,1.1,.09),new T.MeshBasicMaterial({color:0xb8d5df}));pole.position.y=.55;this.mesh.add(pole);
    }
    update(dt){if(this.hp<=0){this.timer+=dt;this.mesh.visible=false;if(this.timer>=3){this.hp=30;this.timer=0;this.mesh.visible=true;}}}
    serialize(){return {...super.serialize(),hp:this.hp};}
  });
  const specs=[{name:'Pulse rifle',capacity:24,damage:8,delay:.14,reload:1.4,pellets:1},{name:'Scattergun',capacity:6,damage:5,delay:.7,reload:1.9,pellets:7}];
  const state={armed:false,weapon:0,ammo:[24,6],cooldown:0,reload:0,hits:0,shots:0,hitTime:0};let reloadingWeapon=0;
  const model=new T.Group();
  const box=(x,y,z,w,h,d,color)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color,depthTest:false,depthWrite:false}));m.position.set(x,y,z);m.renderOrder=1000;model.add(m);};
  box(0,0,0,.14,.16,.5,0x243749);box(0,.09,-.12,.045,.025,.22,0x62e8ff);box(0,-.14,.1,.08,.24,.1,0x122230);box(0,0,-.34,.07,.07,.28,0xd4e7ec);
  game.camera.add(model);model.visible=false;
  const traces=[];
  function clear(){for(const t of traces)resources.disposeTree(t.line);traces.length=0;}
  ctx.defer(()=>{clear();resources.disposeTree(model);});
  function ready(){return game.running&&game.ready&&!game.paused&&!p.dead&&!get('Screens').isOpen()&&ctx.dimensions.current()==='engine:overworld';}
  function toggle(){if(ready()){state.armed=!state.armed;input.buttons[0]=false;native.breaking=null;}}
  function cycle(){if(ready()&&!state.reload)state.weapon=1-state.weapon;}
  function reload(){if(!ready()||!state.armed||state.reload||state.ammo[state.weapon]>=specs[state.weapon].capacity)return;reloadingWeapon=state.weapon;state.reload=specs[state.weapon].reload;}
  function rayDistance(origin,dir,min,max){const hit=new T.Ray(origin,dir).intersectBox(new T.Box3(min,max),new T.Vector3());return hit?origin.distanceTo(hit):Infinity;}
  function tracer(a,b){
    const line=new T.Line(new T.BufferGeometry().setFromPoints([a,b]),new T.LineBasicMaterial({color:0x8ef7ff}));game.scene.add(line);traces.push({line,time:.09});if(traces.length>32)resources.disposeTree(traces.shift().line);
  }
  function cast(origin,direction,range,damage,hop=0){
    const block=native.raycast(...origin.toArray(),...direction.toArray(),range);let limit=block?block.dist:range,victim=null,portal=null;
    const pair=portals.list();
    if(hop===0&&pair.length===2)for(const a of pair){const hit=portals.crossing(a,origin,origin.clone().addScaledVector(direction,limit));if(hit){const dist=origin.distanceTo(hit.point);if(dist<limit){limit=dist;portal=a;}}}
    const mob=get('Mobs').raycast(origin.toArray(),direction.toArray(),limit);
    if(mob){const dist=rayDistance(origin,direction,new T.Vector3(mob.x-mob.w,mob.y,mob.z-mob.w),new T.Vector3(mob.x+mob.w,mob.y+mob.h,mob.z+mob.w));if(dist<limit){limit=dist;victim=mob;portal=null;}}
    for(const e of ctx.entities.list().filter(e=>e instanceof ctx.classes.get('nexus:Target')&&e.hp>0)){
      const dist=rayDistance(origin,direction,new T.Vector3(e.x-.5,e.y,e.z-.5),new T.Vector3(e.x+.5,e.y+2,e.z+.5));if(dist<limit){limit=dist;victim=e;portal=null;}
    }
    const end=origin.clone().addScaledVector(direction,limit);tracer(origin,end);
    if(portal){const b=pair.find(e=>e!==portal),next=portals.map(end,portal,b).addScaledVector(portals.normal(b),.025),d=direction.clone().applyQuaternion(portals.rotation(portal,b));return cast(next,d,range-limit,damage,1);}
    if(victim){if(typeof victim.hurt==='function')victim.hurt(damage,'player',direction.clone().multiplyScalar(.5).toArray());else victim.hp=Math.max(0,victim.hp-damage);state.hits++;state.hitTime=.15;return true;}
    return false;
  }
  function fire(){
    if(!ready()||!state.armed||state.cooldown>0||state.reload>0)return false;
    const s=specs[state.weapon];if(state.ammo[state.weapon]<=0){reload();return false;}
    state.ammo[state.weapon]--;state.cooldown=s.delay;state.shots++;
    const origin=new T.Vector3(...get('Player').eye()),direction=new T.Vector3(...get('Player').lookDir());
    for(let i=0;i<s.pellets;i++){const d=direction.clone();if(i){d.x+=(Math.random()-.5)*.11;d.y+=(Math.random()-.5)*.11;d.z+=(Math.random()-.5)*.11;d.normalize();}cast(origin,d,64,s.damage);}
    p.pitch=Math.min(1.5,p.pitch+.012);ctx.audio.play('break');return true;
  }
  ctx.patch('engine:Interaction','update',function(next,dt){
    if(state.armed&&ready()){
      native.breaking=null;native.highlight.visible=false;native.crack.visible=false;document.getElementById('breakhint').style.display='none';native.eatTimer=0;native.target=null;native.targetMob=null;native.targetRuntime=null;p.damageTimer=Math.max(0,p.damageTimer-dt);
      if(input.active()&&input.buttons[0])fire();return;
    }return next(dt);
  });
  ctx.patch('engine:Avatar','update',function(next,dt){const r=next(dt);if(state.armed&&ready())get('Avatar').hand.visible=false;return r;});
  function update(dt){
    state.cooldown=Math.max(0,state.cooldown-dt);state.hitTime=Math.max(0,state.hitTime-dt);
    if(state.reload>0){state.reload=Math.max(0,state.reload-dt);if(!state.reload)state.ammo[reloadingWeapon]=specs[reloadingWeapon].capacity;}
    for(let i=traces.length-1;i>=0;i--){const t=traces[i];t.time-=dt;if(t.time<=0){resources.disposeTree(t.line);traces.splice(i,1);}}
  }
  function present(){model.visible=ready()&&state.armed&&!get('Settings').value.thirdPerson;model.position.set(.31,-.27,-.62+state.cooldown*.12);model.rotation.x=state.reload?-.55:state.cooldown*.2;}
  function reset(){state.armed=false;state.ammo=[24,6];state.cooldown=state.reload=state.hitTime=state.shots=state.hits=0;clear();model.visible=false;}
  return {state,specs,toggle,cycle,reload,fire,cast,update,present,reset,model,ready};
};
