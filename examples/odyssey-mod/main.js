const rocketModel=require('./lib/rocket');
const buildVisuals=require('./lib/visuals');
const makeAudio=require('./lib/audio');
const timeline=require('./lib/timeline');
exports.activate=function(ctx){
  const engine={};for(const n of ['THREE','Game','player','Player','world','Input','Physics','Graphics','Avatar','Resources','AudioSystem','Screens','Sky'])engine[n]=ctx.systems.get('engine:'+n);
  const {THREE:T,Game:game,player:p,world,Input:input,AudioSystem:nativeAudio}=engine;
  const Entity=ctx.classes.get('engine:RuntimeEntity');
  const state={active:false,mode:'ground',countdown:10,time:0,view:'director',calm:matchMedia('(prefers-reduced-motion: reduce)').matches,message:'Spawn your rocket to begin.',mission:0};
  const audio=makeAudio(nativeAudio);let visuals=null,rocket=null,parked=null,inOverworld=true,mutedEnvironment=null,last=performance.now(),lastBeep=10;
  const hiddenUI=new Map();
  const panel=document.createElement('section');panel.setAttribute('aria-label','Odyssey Moon flight');
  panel.innerHTML='<div class="letterbox top"></div><div class="letterbox bottom"></div><header><div class="brand"><i></i> ODYSSEY <span>01 / MOONSHOT</span></div><div class="live">FLIGHT SYSTEMS · STANDBY</div></header><div class="ground-card"><div class="eyebrow">THE LAST FRONTIER</div><h2>Your world. A new perspective.</h2><p class="ground-help"></p></div><div class="countdown" aria-live="polite"><span>LAUNCH SEQUENCE</span><strong>10</strong></div><div class="chapter"><div class="eyebrow">MISSION CONTROL</div><h1>READY FOR DEPARTURE</h1><p class="caption" aria-live="polite"></p></div><div class="telemetry"><div><small>MISSION TIME</small><b class="timer">T−00:10</b></div><div><small>ALTITUDE</small><b class="altitude">0.0 km</b></div><div><small>VELOCITY</small><b class="velocity">0 m/s</b></div><div><small>ATMOSPHERE</small><b class="density">100%</b></div></div><div class="route"><span>EARTH</span><div><i></i></div><span>MOON</span></div><nav aria-label="Rocket controls"><button data-action="spawn">Spawn rocket · J</button><button data-action="board">Board · K</button><button data-action="launch" class="primary">Launch · L</button><button data-action="view">Camera · C</button><button data-action="calm">Calm motion</button><button data-action="pause">Pause</button><button data-action="return">Return · O</button></nav><div class="footnote">CINEMATIC FLIGHT · COMPRESSED DISTANCE & TIME</div>';
  const shadow=ctx.ui.mount(panel,ctx.package.text('style.css'));
  const el=selector=>panel.querySelector(selector),button=name=>el('[data-action="'+name+'"]');
  const allowed=()=>game.running&&game.ready&&!game.paused&&!p.dead&&!engine.Screens.isOpen()&&ctx.dimensions.current()==='engine:overworld';
  function hideWorldUI(){
    for(const node of document.querySelectorAll('#hud,#touch-controls,[data-runtime-owner]')){
      if(node===shadow.host)continue;hiddenUI.set(node,node.style.visibility);node.style.visibility='hidden';
    }
  }
  function restoreWorldUI(){for(const [node,value]of hiddenUI)if(node.style.visibility==='hidden')node.style.visibility=value;hiddenUI.clear();}
  // No player teleport/survival/inventory state is written by the cinematic.
  function end(message='Back at the launch site. Your world is unchanged.'){
    state.active=false;state.mode='ground';state.time=0;state.countdown=10;state.message=message;rocket=null;audio.stop();restoreWorldUI();input.reset();
    if(mutedEnvironment!==null&&nativeAudio.ctx&&nativeAudio.environment)nativeAudio.environment.gain.setTargetAtTime(mutedEnvironment,nativeAudio.ctx.currentTime,.08);mutedEnvironment=null;
    last=performance.now();refresh();
  }
  ctx.classes.register('odyssey:Rocket',class Rocket extends Entity{
    constructor(d={}){
      super(d);parked=this;this.w=1.7;this.h=10.6;this.mesh=new T.Group();this.model=rocketModel(T);this.mesh.add(this.model.root);
      const pad=new T.Mesh(new T.CylinderGeometry(2.8,3,.25,32),new T.MeshStandardMaterial({color:0x243342,roughness:.7,metalness:.45}));pad.position.y=.08;this.mesh.add(pad);
      const ring=new T.Mesh(new T.TorusGeometry(2.2,.045,6,64),new T.MeshBasicMaterial({color:0x8ce3df}));ring.rotation.x=Math.PI/2;ring.position.y=.23;this.mesh.add(ring);
    }
    interact({action}){if(action==='use')board(this);}
    onDestroy(){if(parked===this)parked=null;if(rocket===this&&state.active)end('Rocket removed. Safely returned to your world.');}
  });
  const list=()=>ctx.entities.list().filter(e=>e instanceof ctx.classes.get('odyssey:Rocket'));
  function findSite(){
    for(let radius=5;radius<=26;radius+=3)for(let k=0;k<20;k++){
      const a=p.yaw+k*Math.PI/10,x=Math.floor(p.x-Math.sin(a)*radius)+.5,z=Math.floor(p.z-Math.cos(a)*radius)+.5;
      if(!world.isLoaded(Math.floor(x),Math.floor(z)))continue;
      const y=world.getHeight(Math.floor(x),Math.floor(z));let good=y>1&&y<116;
      for(let dx=-1;dx<=1&&good;dx++)for(let dz=-1;dz<=1&&good;dz++){
        if(!world.isLoaded(Math.floor(x+dx),Math.floor(z+dz))){good=false;break;}
        const floor=world.getDef(Math.floor(x+dx),y-1,Math.floor(z+dz));if(!floor.solid||floor.liquid){good=false;break;}
        for(let dy=0;dy<11;dy++){const b=world.getDef(Math.floor(x+dx),y+dy,Math.floor(z+dz));if(b.solid||b.liquid){good=false;break;}}
      }
      if(good)return {x,y,z};
    }return null;
  }
  function spawn(){
    if(!allowed()||state.active)return false;const site=findSite();
    if(!site){state.message='Find open, flat land with clear sky, then try Spawn rocket again. No blocks were changed.';refresh();return false;}
    for(const old of list())ctx.entities.destroy(old);
    ctx.entities.spawn('odyssey:Rocket',site);state.message='Rocket spawned! Walk within 8 blocks, then Board / K. You can also aim and Use.';refresh();return true;
  }
  function board(candidate){
    if(!allowed()||state.active)return false;const ship=candidate||list()[0];
    if(!ship||Math.hypot(ship.x-p.x,ship.z-p.z)>8||Math.abs(ship.y-p.y)>4){state.message='Walk closer to the rocket (within 8 blocks horizontally and 4 vertically), then Board / K.';refresh();return false;}
    try{if(!visuals)visuals=buildVisuals(T,game,engine.Avatar,engine.Resources);}catch(error){state.message='Flight deck could not be prepared: '+error.message;refresh();return false;}
    rocket=ship;state.active=true;state.mode='boarded';state.countdown=10;state.time=0;state.view='director';state.mission++;last=performance.now();input.unlock();hideWorldUI();
    mutedEnvironment=nativeAudio.environment?.gain.value??null;state.message='Flight deck secure. Select Launch for the ten-second countdown.';refresh();return true;
  }
  function launch(){if(!allowed()||!state.active||!['boarded','arrived'].includes(state.mode))return false;state.mode='countdown';state.countdown=10;state.time=0;lastBeep=10;last=performance.now();audio.start();audio.beep();refresh();return true;}
  function view(){if(!state.active||game.paused)return;const modes=['director','cockpit','earth'];state.view=modes[(modes.indexOf(state.view)+1)%modes.length];refresh();}
  function advance(dt){
    if(!state.active||game.paused||document.hidden||!Number.isFinite(dt)||dt<0||dt>1)return;
    if(state.mode==='countdown'){
      state.countdown=Math.max(0,state.countdown-dt);const n=Math.ceil(state.countdown);
      if(n!==lastBeep){lastBeep=n;audio.beep(n===0);}
      if(state.countdown<=.000001){state.countdown=0;state.mode='flight';state.time=0;}
    }else if(state.mode==='flight'){
      state.time=Math.min(timeline.duration,state.time+dt);if(state.time>=timeline.duration)state.mode='arrived';
    }
  }
  // Freeze only while seated. Saves still serialize the real player at the pad.
  for(const [system,method]of [['Player','update'],['Player','damage'],['Player','handleKey'],['Game','tick'],['Mobs','update'],['Entities','update'],['Particles','update'],['Weather','update'],['ChunkManager','update'],['Screens','open'],['Input','lock']])
    ctx.patch('engine:'+system,method,function(next,...args){if(!state.active)return next(...args);});
  ctx.patch('engine:Input','active',function(next){return state.active?false:next();});
  ctx.patch('engine:Sky','update',function(next,dt,...args){return next(state.active?0:dt,...args);});
  ctx.patch('engine:AudioSystem','update',function(next,dt){
    if(!state.active)return next(dt);nativeAudio.gains();if(nativeAudio.environment&&nativeAudio.ctx)nativeAudio.environment.gain.setTargetAtTime(0,nativeAudio.ctx.currentTime,.05);
  });
  ctx.patch('engine:Graphics','render',function(next,dt){
    if(!state.active){const result=next(dt);refresh();return result;}
    if(!game.running||!game.ready||p.dead){end();return next(dt);}
    const now=performance.now(),elapsed=Math.min(.25,Math.max(0,(now-last)/1000));last=now;
    advance(elapsed);
    const s=timeline.sample(state.time);audio.update(state.mode==='boarded'?0:state.mode==='countdown'?(state.countdown<3?.35:.03):s.throttle,s.density,game.paused||document.hidden);
    try{visuals.render(game.renderer,state.time,state.view,rocket,state.mode==='flight'||state.mode==='arrived',state.calm,rocket);}
    catch(error){end('Flight interrupted safely: '+error.message);return next(dt);}
    refresh();
  });
  for(const method of ['start','stop'])ctx.patch('engine:Game',method,function(next,...args){if(state.active)end('Flight ended. Ready for another journey.');return next(...args);});
  const actions={spawn,board:()=>board(),launch,view,calm:()=>{state.calm=!state.calm;refresh();},pause:()=>{if(game.running)game.pause();},return:()=>end()};
  for(const [name,fn]of Object.entries(actions))button(name).onclick=()=>{fn();};
  ctx.events.onEngine('keypress',code=>{if(!allowed())return;const name={KeyJ:'spawn',KeyK:'board',KeyL:'launch',KeyC:'view',KeyO:'return'}[code];if(name)actions[name]();});
  ctx.hook('start',()=>{inOverworld=ctx.dimensions.current()==='engine:overworld';state.message='Spawn a rocket to begin your Moon flight.';refresh();});
  ctx.hook('stop',()=>{if(state.active)end();refresh();});
  const visibility=()=>{last=performance.now();if(document.hidden)audio.update(0,0,true);};document.addEventListener('visibilitychange',visibility);
  function refresh(){
    shadow.host.hidden=!game.running||!game.ready||!inOverworld;panel.classList.toggle('flying',state.active);panel.classList.toggle('paused',game.paused);panel.classList.toggle('boarding',state.active&&state.mode==='boarded');
    if(!state.active){
      const ship=parked;
      const where=ship?'Rocket '+Math.round(Math.hypot(ship.x-p.x,ship.z-p.z))+' blocks away · X '+Math.floor(ship.x)+' Y '+Math.floor(ship.y)+' Z '+Math.floor(ship.z)+'. ':'';
      el('.ground-help').textContent=where+state.message;
    }
    const s=timeline.sample(state.time),counting=state.active&&state.mode==='countdown';
    el('.countdown').hidden=!counting;el('.countdown strong').textContent=String(Math.ceil(state.countdown));
    el('.live').textContent=game.paused?'MISSION PAUSED':state.active?'● '+state.view.toUpperCase()+' CAMERA · '+(state.calm?'CALM':'CINEMATIC'):'FLIGHT SYSTEMS · STANDBY';
    el('h1').textContent=state.mode==='boarded'?'FLIGHT DECK SECURE':counting?'ALL SYSTEMS GO':s.phase;
    el('.caption').textContent=state.mode==='boarded'?'Your seat is secure. Select Launch when you are ready.':counting?'Guidance internal. Engines standing by.':s.caption;
    el('.timer').textContent=(counting?'T−':'T+')+String(Math.floor((counting?state.countdown:state.time)/60)).padStart(2,'0')+':'+String(Math.floor((counting?state.countdown:state.time)%60)).padStart(2,'0');
    el('.altitude').textContent=s.altitude.toLocaleString(undefined,{minimumFractionDigits:1,maximumFractionDigits:s.altitude<1?3:1})+' km';el('.velocity').textContent=Math.round(s.speed).toLocaleString()+' m/s';el('.density').textContent=Math.round(s.density*100)+'%';el('.route i').style.width=(s.progress*100)+'%';
    button('spawn').hidden=state.active;button('board').hidden=state.active;button('launch').hidden=!state.active||!['boarded','arrived'].includes(state.mode);button('launch').textContent=state.mode==='arrived'?'Replay launch · L':'Launch · L';
    for(const name of ['view','calm','return','pause'])button(name).hidden=!state.active;button('calm').setAttribute('aria-pressed',String(state.calm));
    for(const name of ['spawn','board','launch','view'])button(name).disabled=game.paused||!game.running||!game.ready;
  }
  ctx.defer(()=>{end();visuals?.dispose();document.removeEventListener('visibilitychange',visibility);});
  ctx.systems.register('odyssey:mission',{state,spawn,board,launch,end,advance,view,timeline,audio,get visuals(){return visuals;},get rocket(){return rocket;}});
  inOverworld=ctx.dimensions.current()==='engine:overworld';refresh();
};
