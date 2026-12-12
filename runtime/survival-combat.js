/* Native combat feedback and renderer selection. No extra loop or mod patches. */
const RendererChoice = {
  key:'voxelcraft_renderer_v1', requested:'auto', pending:'auto', storageOK:true,
  valid(value){return ['auto','webgl2','webgl1'].includes(value);},
  create(canvas) {
    try{const value=localStorage.getItem(this.key);if(this.valid(value))this.requested=value;}catch(_){this.storageOK=false;}
    this.pending=this.requested;
    const attributes={alpha:true,depth:true,stencil:true,antialias:false,premultipliedAlpha:true,preserveDrawingBuffer:false,powerPreference:'high-performance'};
    let context=null;
    if(this.requested!=='webgl1')context=canvas.getContext('webgl2',attributes);
    if(!context)context=canvas.getContext('webgl',attributes)||canvas.getContext('experimental-webgl',attributes);
    if(!context&&this.requested==='webgl1')context=canvas.getContext('webgl2',attributes);
    if(!context)throw Error('No supported WebGL rendering context is available.');
    return new THREE.WebGLRenderer({canvas,context,...attributes});
  },
  init() {
    $('rendering-engine').onchange=e=>{
      if(!this.valid(e.target.value))return;
      const previous=this.pending;this.pending=e.target.value;
      try{localStorage.setItem(this.key,this.pending);this.storageOK=true;}
      catch(_){this.storageOK=false;this.pending=previous;}
      this.sync();
    };
    $('renderer-restart').onclick=()=>{if(!Game.running&&this.storageOK&&this.pending!==this.requested)location.reload();};
    this.sync();
  },
  sync() {
    if(!$('rendering-engine')||!Game.renderer)return;
    $('rendering-engine').value=this.pending;
    const actual=Game.renderer.capabilities.isWebGL2?'WebGL2':'WebGL1';
    const pending=this.pending!==this.requested;
    $('renderer-status').textContent=`Active: Three.js r${THREE.REVISION} / ${actual}. `+
      (!this.storageOK?'Browser storage is blocked; selection was not saved.':pending?
      (Game.running?'Choice saved. Save & quit to title, then restart to apply.':'Choice saved. Restart to apply.'):
      this.requested!=='auto'&&this.requested!==actual.toLowerCase()?`${this.requested.toUpperCase()} unavailable; using ${actual} fallback.`:'Auto prefers WebGL2; WebGL1 is a compatibility option, not a guaranteed speed boost.')+
      ' Both use Three.js. Babylon/WebGPU are not implemented.';
    $('renderer-restart').disabled=Game.running||!pending||!this.storageOK;
  }
};

const ShieldGuard = {
  hand() {
    if(!Input.active()||BowDraw.stack||player.dead)return null;
    if(Input.keys.KeyV)return Player.held('off')?.name==='shield'?'off':null;
    if(!Input.buttons[2])return null;
    const main=Player.held('main');
    if(main?.name==='shield')return 'main';
    // Main-hand food, placement, bow and special tools keep their use priority.
    const kind=main&&Items.get(main.name)?.tool?.kind;
    if(Player.held('off')?.name==='shield'&&(!main||kind==='sword'||kind==='axe'||kind==='pickaxe'))return 'off';
    return null;
  },
  block(amount,impact) {
    const hand=this.hand();if(!hand||!impact||!Number.isFinite(impact.x)||!Number.isFinite(impact.z))return false;
    const dx=impact.x-player.x,dz=impact.z-player.z,length=Math.hypot(dx,dz);
    if(length<.001)return false;
    const forward=Player.forward();
    // A 120-degree frontal cone. Explicit source positions only: falls/fire and
    // unknown mod damage never become blockable by accident.
    if((forward[0]*dx+forward[2]*dz)/length<.5)return false;
    const stack=Player.held(hand);
    if(!Player.isCreative()){
      stack.dur=(stack.dur||0)+Math.max(1,Math.ceil(amount));
      if(stack.dur>=Items.get('shield').tool.durability){Player.setHeld(null,hand);HUD.message('Shield broke!');}
    }
    player.damageTimer=.18;player.exhaustion+=.08;
    HUD.refreshHotbar();CombatFeedback.blocked=.45;Events.emit('shieldBlocked',amount,hand);
    return true;
  },
  pose() {
    const hand=this.hand();if(!hand)return;
    Avatar.arms[hand==='off'?0:1].rotation.x=1.1;
    const root=hand==='off'?Avatar.offHand:Avatar.hand;
    if(hand==='off'){root.position.y+=.15;root.position.x+=Game.camera.aspect<.8?-.035:.10;root.rotation.y=-.55;}
    else{root.position.x+=Game.camera.aspect<.8?.025:-.16;root.position.y+=.14;root.rotation.y=.55;}
  }
};

const CombatFeedback = {
  duration:.32, blocked:0, critical:0,
  recover(seconds){Interaction.attackCooldown=seconds;this.duration=seconds;},
  criticalHit(damage){
    this.critical=1.15;
    const fx=$('critical-hit-fx'),value=$('critical-hit-value');
    if(fx&&value){value.textContent=Number.isFinite(damage)?`${Number(damage.toFixed(1))} DAMAGE · 1.5×`:'1.5× DAMAGE';fx.classList.remove('show');void fx.offsetWidth;fx.classList.add('show');}
    const crosshair=$('crosshair');crosshair?.classList.remove('critical');if(crosshair){void crosshair.offsetWidth;crosshair.classList.add('critical');}
  },
  update(dt) {
    this.blocked=Math.max(0,this.blocked-dt);
    const wasCritical=this.critical>0;this.critical=Math.max(0,this.critical-dt);
    if(wasCritical&&this.critical<=0){$('critical-hit-fx')?.classList.remove('show');$('crosshair')?.classList.remove('critical');}
    const active=Input.active(),guard=ShieldGuard.hand(),remaining=Math.max(0,Interaction.attackCooldown);
    const visible=Settings.value.attackIndicator&&active&&(remaining>0||Interaction.targetMob||Interaction.targetRuntime||guard||this.blocked>0||this.critical>0);
    const element=$('attack-readiness');element.hidden=!visible;
    if(!visible)return;
    const progress=clamp(1-remaining/Math.max(.001,this.duration),0,1),percent=Math.round(progress*100);
    element.firstElementChild.style.transform=`scaleX(${progress})`;
    element.classList.toggle('ready',remaining<=0);element.classList.toggle('critical',this.critical>0);
    element.setAttribute('aria-valuenow',String(percent));
    element.setAttribute('aria-valuetext',this.critical>0?'Critical hit · 1.5× damage':guard?'Shield raised':remaining>0?`Attack recovering: ${percent}%`:'Attack ready');
    element.lastElementChild.textContent=this.critical>0?'CRITICAL · 1.5×':this.blocked>0?'Blocked':guard?'Guard':remaining>0?'Recovering':'Ready';
  }
};

const CarrotCrop = {
  canPlant(t){return !!t&&t.face===FACE_PY&&world.getBlock(t.x,t.y,t.z)===B.farmland&&world.getBlock(t.x,t.y+1,t.z)===AIR;},
  plant(t){if(!this.canPlant(t))return false;world.setBlock(t.x,t.y+1,t.z,B.carrot_crop,0);Inventory.consumeHeld();return true;}
};
