/* Bounded presentation and real expedition tools; reuse native render/physics,
   item/inventory/save/audio systems. No extra render pass or simulation world. */
const Expedition={
  time:0,toolCooldown:0,lastRegion:'',regionTime:0,
  canister(){
    const stack=Player.held();if(stack?.name!=='air_canister')return true;
    if(this.toolCooldown>0)return true;
    const submerged=Physics.inFluid(player.x,player.y+player.eyeHeight,player.z,B.water),spent=clamp(stack.dur??0,0,3),charges=3-spent;
    if(!submerged){
      const head=world.getBlock(floor(player.x),floor(player.y+player.eyeHeight),floor(player.z));
      if(VoxelRuntime.dimensions.active!=='engine:overworld'||head!==AIR){HUD.message('Refill in open overworld air, not underwater or in the Nether.');this.toolCooldown=1;return true;}
      stack.dur=0;this.toolCooldown=2;HUD.refreshHotbar();HUD.message('Air canister refilled · 3 emergency breaths');return true;
    }
    if(charges<=0){HUD.message('Air canister empty · surface to refill');this.toolCooldown=1;return true;}
    if(player.air>200){HUD.message('Save the canister for lower air (10 seconds or less).');this.toolCooldown=1;return true;}
    if(!Player.isCreative())stack.dur=spent+1;player.air=Math.min(300,Math.max(0,player.air)+100);this.toolCooldown=2;
    HUD.refreshHotbar();HUD.message('Emergency breath · '+(3-(stack.dur??0))+' charges');AudioSystem.play('pickup');return true;
  },
  region(x,z){
    if(this.netherSeed!==Terrain.seed){this.netherSeed=Terrain.seed;this.netherNoise=new Noise(Terrain.seed+':nether');}
    const v=this.netherNoise.noise2(x*.006+830,z*.006-210);return v<-.16?'Obsidian Reaches':v>.16?'Glowstone Vaults':'Ember Wastes';
  },
  init(){
    this.status=document.createElement('div');this.status.id='expedition-status';this.status.hidden=true;
    const label=document.createElement('strong'),text=document.createElement('span'),track=document.createElement('div'),fill=document.createElement('i');track.append(fill);this.status.append(label,text,track);$('hud').append(this.status);this.label=label;this.text=text;this.track=track;this.fill=fill;
    const geometry=new THREE.BufferGeometry();this.data=new Float32Array(72*3);this.life=new Float32Array(72);
    geometry.setAttribute('position',new THREE.BufferAttribute(this.data,3).setUsage(THREE.DynamicDrawUsage));
    this.material=new THREE.PointsMaterial({color:'#9cc3c2',size:.035,transparent:true,opacity:.3,depthWrite:false,depthTest:true,fog:true,sizeAttenuation:true});
    this.motes=new THREE.Points(geometry,this.material);this.motes.frustumCulled=false;this.motes.visible=false;Game.scene.add(this.motes);
    VoxelRuntime.registerSystem('engine:Expedition',this,{metadata:{native:true}});
    Events.on('worldReset',()=>this.reset());
  },
  reset(){this.time=this.toolCooldown=this.regionTime=0;this.lastRegion='';this.life?.fill(0);if(this.motes)this.motes.visible=false;if(this.status)this.status.hidden=true;},
  update(dt){
    if(!this.status)return;const active=Game.running&&Game.ready&&!Game.paused&&!player.dead&&!Screens.isOpen();
    if(!active){this.status.hidden=true;this.motes.visible=false;return;}
    dt=clamp(dt,0,.1);this.time+=dt;this.toolCooldown=Math.max(0,this.toolCooldown-dt);
    const dim=VoxelRuntime.dimensions.active,under=dim==='engine:overworld'&&player.headInWater,nether=dim==='engine:nether';
    if(under&&!Player.isCreative()){
      const seconds=Math.max(0,player.air)/20,depth=Math.max(0,WorldAtmosphere.waterDepth(player.x,player.y+player.eyeHeight,player.z));
      this.status.hidden=false;this.status.dataset.danger=String(seconds<5);this.label.textContent='AIR · '+seconds.toFixed(0)+' s';this.text.textContent=Math.round(depth)+' m deep · '+(seconds<5?'Surface now':TouchControls.enabled?'Jump ↑ · Down ↓':'Space ↑ · Sneak ↓');this.track.hidden=false;this.fill.style.width=clamp(player.air/3,0,100)+'%';
    }else if(nether){
      const region=this.region(player.x,player.z);if(this.lastRegion!==region){this.lastRegion=region;this.regionTime=4;}
      this.regionTime=Math.max(0,this.regionTime-dt);this.status.hidden=this.regionTime<=0;this.status.dataset.danger='false';this.label.textContent=region;this.text.textContent='THE NETHER · mark your return route';this.track.hidden=true;
    }else{this.status.hidden=true;this.lastRegion='';}
    // One small depth-tested point batch. No glow through stone, no magical
    // lighting in sealed dark oceans. Reduced-motion disables moving dust.
    const enabled=(under||nether)&&!Avatar.reducedMotion&&Settings.value.particles!==false;
    this.motes.visible=enabled;if(!enabled)return;
    const count=TouchControls.enabled?32:72,c=Game.camera.position;
    this.material.color.set(nether?'#ecac68':'#99c4c8');this.material.opacity=nether?.35:Math.min(.32,.35*Sky.skyBright+.01);this.material.size=nether?.045:.028;
    for(let i=0;i<count;i++){
      this.life[i]-=dt;const k=i*3;
      if(this.life[i]<=0||Math.abs(this.data[k]-c.x)>9||Math.abs(this.data[k+1]-c.y)>6||Math.abs(this.data[k+2]-c.z)>9){
        // Stable presentation-only noise; never consumes gameplay RNG.
        const a=Math.sin(i*93.7+Math.floor(this.time*.3)*7.1),b=Math.sin(i*39.2+5.8),d=Math.cos(i*67.4+this.time*.07);
        this.data[k]=c.x+a*8;this.data[k+1]=c.y+b*5;this.data[k+2]=c.z+d*8;this.life[i]=3+(i%7);
      }
      this.data[k+1]+=dt*(nether?.12:.035);const block=world.getBlock(floor(this.data[k]),floor(this.data[k+1]),floor(this.data[k+2]));
      const valid=world.isLoaded(floor(this.data[k]),floor(this.data[k+2]))&&(under?block===B.water:block===AIR);
      if(!valid){this.life[i]=0;this.data[k+1]=c.y-100;}
    }
    this.motes.geometry.setDrawRange(0,count);this.motes.geometry.attributes.position.needsUpdate=true;
  }
};
