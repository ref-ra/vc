/* Seeded hidden/polar geography companion. Terrain stays in the native Terrain
   sampler; this system owns bounded presentation, persistent ice and commands. */
class PolarIceberg extends RuntimeEntity {
  constructor(data={}) {
    super(data);this.restore(data);this.kind=this.kind||'medium';this.size=clamp(Number(data.size)||7,2,26);this.siteId=String(data.siteId||'manual').slice(0,80);
    this.yaw=Number.isFinite(data.yaw)?data.yaw:0;this.vx=clamp(Number(data.vx)||0,-1.5,1.5);this.vz=clamp(Number(data.vz)||0,-1.5,1.5);this.vy=clamp(Number(data.vy)||0,-1,1);this.phase=Number.isFinite(data.phase)?data.phase:0;this.integrity=clamp(Number(data.integrity)||1,.1,1);this.age=Math.max(0,Number(data.age)||0);
    this.w=Math.min(16,Math.max(1,this.size*.44));this.h=Math.min(48,this.size*2.2);this.solid=true;this.persistent=true;this.mesh=this.buildMesh();
  }
  buildMesh(){
    const root=new THREE.Group(),ice=new THREE.MeshStandardMaterial({color:0xc6e5ed,roughness:.34,metalness:.015}),deep=new THREE.MeshStandardMaterial({color:0x507f99,roughness:.26,metalness:.04});
    const top=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),ice);top.scale.set(this.size*.56,this.size*.20,this.size*.48);top.position.y=this.size*.04;top.castShadow=true;top.receiveShadow=true;root.add(top);
    const keel=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),deep);keel.scale.set(this.size*.40,this.size*.83,this.size*.38);keel.position.y=-this.size*.77;keel.castShadow=true;keel.receiveShadow=true;root.add(keel);
    if(this.kind==='tabular'){
      const slab=new THREE.Mesh(new THREE.BoxGeometry(this.size*1.02,this.size*.11,this.size*.76),ice);slab.position.y=this.size*.13;slab.castShadow=true;root.add(slab);
    }
    root.rotation.y=this.yaw;return root;
  }
  bounds(){return [this.x-this.w,this.y-this.size*.12,this.z-this.w,this.x+this.w,this.y+this.size*.2,this.z+this.w];}
  restore(d={}){
    super.restore(d);
    if(d.size!==undefined&&(!Number.isFinite(d.size)||d.size<2||d.size>26)||d.siteId!==undefined&&(typeof d.siteId!=='string'||d.siteId.length>80)||['vx','vy','vz','yaw','phase','integrity','age'].some(k=>d[k]!==undefined&&!Number.isFinite(d[k])))throw Error('Invalid saved polar ice fragment');
    return this;
  }
  serialize(){return {x:this.x,y:this.y,z:this.z,size:this.size,kind:this.kind,siteId:this.siteId,yaw:this.yaw,vx:this.vx,vy:this.vy,vz:this.vz,phase:this.phase,integrity:this.integrity,age:this.age};}
  update(dt){
    if(!Game.running||!Game.ready||Game.paused||VoxelRuntime.dimensions.active!=='engine:overworld')return;
    dt=clamp(dt,0,.05);const dx=this.x-player.x,dz=this.z-player.z,d2=dx*dx+dz*dz;
    if(d2>900000){this.mesh.visible=false;return;}this.mesh.visible=true;if(d2>260000)return;
    const wind=Environment.wind,current=Terrain.nRavine.noise2(this.x*.00031,this.z*.00031),targetX=wind.x*.052+Math.cos(current*Math.PI*2)*.07,targetZ=wind.y*.052+Math.sin(current*Math.PI*2)*.07;
    this.vx=Motion.damp(this.vx,targetX,Math.max(.025,this.size*.012),dt);this.vz=Motion.damp(this.vz,targetZ,Math.max(.025,this.size*.012),dt);
    this.x+=this.vx*dt;this.z+=this.vz*dt;const targetY=SEA_LEVEL+.84+Math.sin((this.age+this.phase)*.7)*.055;
    this.vy=Motion.damp(this.vy,clamp((targetY-this.y)*.5,-.25,.25),1.4,dt);this.y+=this.vy*dt;
    const surface=world.getBlock(floor(this.x),SEA_LEVEL,floor(this.z));
    if(world.isLoaded(floor(this.x),floor(this.z))&&surface!==B.water&&surface!==B.ice){this.vx*=-.45;this.vz*=-.45;this.x-=this.vx*dt*2;this.z-=this.vz*dt*2;}
    for(const other of PolarEnvironment.list())if(other!==this){const ox=this.x-other.x,oz=this.z-other.z,d=Math.hypot(ox,oz),minimum=(this.w+other.w)*.72;if(d>0&&d<minimum){const push=(minimum-d)*.35;this.vx+=ox/d*push;this.vz+=oz/d*push;}}
    this.age+=dt;this.phase+=dt*(.32+Math.hypot(this.vx,this.vz)*.45);this.integrity=Math.max(.1,this.integrity-dt*.0000015);
    this.mesh.rotation.set(Math.sin(this.phase*.42)*.018,this.yaw+Math.sin(this.phase*.17)*.012,Math.cos(this.phase*.37)*.016);
  }
  interact({action}){if(action!=='attack')return;PolarEnvironment.breakIceberg(this);}
}

const PolarEnvironment={
  fractures:new Map(),clock:0,nextScan:2,nextWeatherEvent:180,eventSerial:0,motes:null,voices:new Set(),
  list(){return [...VoxelRuntime.objects.records.keys()].filter(o=>o instanceof PolarIceberg);},
  init(){
    VoxelRuntime.classes.register('engine:PolarIceberg',PolarIceberg,{metadata:{native:true,persistent:true,floating:true}});
    VoxelRuntime.registerSystem('engine:PolarEnvironment',this,{metadata:{native:true,persistentIce:true},save:()=>this.snapshot(),load:d=>this.restore(d)});
    Events.on('tick',()=>this.tick());Events.on('blockBroken',(x,y,z,def)=>{if(def?.id===B.ice&&y===SEA_LEVEL)this.onPackIceBroken(x,z);});Events.on('worldReset',()=>this.reset());
    this.initMotes();
  },
  initMotes(){
    const count=144,pos=new Float32Array(count*3);this.moteOffsets=[];
    for(let i=0;i<count;i++){const u=rng.next()*Math.PI*2,r=2+rng.next()*14,y=rng.range(-8,8),o=[Math.cos(u)*r,y,Math.sin(u)*r];this.moteOffsets.push(o);pos.set(o,i*3);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
    const mat=new THREE.PointsMaterial({color:0x91c4d1,size:.085,transparent:true,opacity:0,depthWrite:false,sizeAttenuation:true,fog:true});this.motes=new THREE.Points(g,mat);this.motes.frustumCulled=false;this.motes.visible=false;Game.scene.add(this.motes);
  },
  activeRegion(x=player.x,z=player.z){return [BIO_ANTARCTIC,BIO_POLAR_OCEAN].includes(Terrain.sample(x,z).biome);},
  currentWeather(x=player.x,z=player.z){
    const bio=Terrain.sample(x,z).biome,polar=[BIO_ANTARCTIC,BIO_POLAR_OCEAN].includes(bio),wind=Environment.wind.length(),storm=Math.max(WorldAtmosphere.storm,Weather.coverage*.55);
    if(!polar)return {region:'temperate',state:Weather.raining?'rain':'fair',wind,visibility:Game.scene?.fog?.far||0};
    const state=storm>.86?'whiteout':Weather.amount>.35?'snow squall':wind>1.1?'blowing snow':Weather.coverage>.35?'overcast': 'clear intervals';
    return {region:'antarctic',state,wind:Number(wind.toFixed(2)),snow:Weather.amount,storm:Number(storm.toFixed(2)),visibility:Game.scene?.fog?.far||0,icebergs:this.list().length,fractures:this.fractures.size};
  },
  tick(){
    if(!Game.running||!Game.ready||Game.paused||VoxelRuntime.dimensions.active!=='engine:overworld')return;
    const dt=TICK_DT;this.nextScan-=dt;
    if(this.activeRegion()){
      this.clock+=dt;
      if(this.nextScan<=0){this.nextScan=5;this.scanIceSites();}
      if(this.clock>=this.nextWeatherEvent){this.nextWeatherEvent=this.clock+150+new Rand(hashString(Terrain.seed+':polar-event:'+Math.floor(this.clock/150))).next()*180;this.weatherFracture();}
    }else this.nextScan=Math.max(this.nextScan,1);
  },
  scanIceSites(){
    if(this.list().length>=22||VoxelRuntime.objects.records.size>228)return;
    const cx=floor(player.x/144),cz=floor(player.z/144),near=this.list().filter(o=>Math.hypot(o.x-player.x,o.z-player.z)<460).length;
    if(near>=10)return;
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
      const gx=cx+dx,gz=cz+dz,r=new Rand(hashString(Terrain.seed+':polar-berg:'+gx+':'+gz)),siteId=gx+':'+gz;
      if(!r.chance(.2)||this.fractures.has('berg:'+siteId)||this.list().some(o=>o.siteId===siteId))continue;
      const x=gx*144+20+r.next()*104,z=gz*144+20+r.next()*104,s=Terrain.sample(x,z);
      if(s.biome!==BIO_POLAR_OCEAN)continue;
      const colX=floor(x),colZ=floor(z);if(!world.isLoaded(colX,colZ))continue;
      if(![B.water,B.ice].includes(world.getBlock(colX,SEA_LEVEL,colZ)))continue;
      const size=4+r.next()*17,kind=size>15?'tabular':size>9?'large':size>5?'medium':'small';
      try{VoxelRuntime.objects.spawn('engine:PolarIceberg',{x:x+.5,y:SEA_LEVEL+.84,z:z+.5,size,kind,siteId,yaw:r.next()*Math.PI*2,phase:r.next()*12,integrity:1});}catch(_){return;}
    }
  },
  onPackIceBroken(x,z){
    if(!this.activeRegion(x,z)||Terrain.sample(x,z).biome!==BIO_POLAR_OCEAN)return;
    const key='crack:'+floor(x/32)+':'+floor(z/32);if(this.fractures.has(key))return;
    this.fractureShelf(x,z,'player');
  },
  weatherFracture(){
    if(Math.max(WorldAtmosphere.storm,Weather.amount)<.82||new Rand(hashString(Terrain.seed+':storm-break:'+Math.floor(this.clock/150))).next()>.24)return;
    const x=floor(player.x)+(new Rand(hashString(Terrain.seed+':storm-x:'+this.eventSerial)).next()-.5)*44,z=floor(player.z)+(new Rand(hashString(Terrain.seed+':storm-z:'+this.eventSerial)).next()-.5)*44;
    if(!world.isLoaded(floor(x),floor(z))||Terrain.sample(x,z).biome!==BIO_POLAR_OCEAN)return;
    this.fractureShelf(floor(x),floor(z),'storm');
  },
  fractureShelf(x,z,source='tide'){
    if(this.fractures.size>=96||!world.isLoaded(x,z)||Terrain.sample(x,z).biome!==BIO_POLAR_OCEAN)return false;
    const key='crack:'+floor(x/32)+':'+floor(z/32);if(this.fractures.has(key))return false;
    const r=new Rand(hashString(Terrain.seed+':ice-fracture:'+key)),angle=r.next()*Math.PI*2,points=[];
    for(let t=-13;t<=13;t++)for(let w=-1;w<=1;w++){
      if(w!==0&&r.next()>.28)continue;const along=t*1.1,side=w*.9+(r.next()-.5)*.5,px=floor(x+Math.cos(angle)*along-Math.sin(angle)*side),pz=floor(z+Math.sin(angle)*along+Math.cos(angle)*side);
      if(!world.isLoaded(px,pz)||world.getBlock(px,SEA_LEVEL,pz)!==B.ice)continue;
      world.setBlock(px,SEA_LEVEL,pz,B.water);points.push([px+.5,pz+.5]);
    }
    if(points.length<3)return false;
    this.fractures.set(key,{x,y:SEA_LEVEL,z,source,at:this.clock,cells:points.length});this.eventSerial++;
    this.iceSound([x,SEA_LEVEL,z],source==='storm'?'distant':'crack');
    if(VoxelRuntime.objects.records.size<242){
      const count=Math.min(3,1+floor(points.length/12));for(let i=0;i<count;i++){const p=points[(i*7+3)%points.length],size=2.6+r.next()*3.4,id=key+':piece:'+i;
        try{VoxelRuntime.objects.spawn('engine:PolarIceberg',{x:p[0],y:SEA_LEVEL+.84,z:p[1],size,kind:'fragment',siteId:id,yaw:r.next()*Math.PI*2,vx:Math.cos(angle)*(.03+r.next()*.08),vz:Math.sin(angle)*(.03+r.next()*.08),phase:r.next()*12});}catch(_){break;}}
    }
    return true;
  },
  breakIceberg(o){
    if(!this.list().includes(o))return false;const children=o.size>5?2:0,angle=o.yaw;this.fractures.set('berg-fracture:'+o.siteId,{x:floor(o.x),y:SEA_LEVEL,z:floor(o.z),source:'impact',at:this.clock,cells:0});
    if(children&&VoxelRuntime.objects.records.size<244)for(let i=0;i<children;i++){const a=angle+(i?1:-1)*.9,size=Math.max(2,o.size*.43),siteId=o.siteId+':fragment:'+i;try{VoxelRuntime.objects.spawn('engine:PolarIceberg',{x:o.x+Math.cos(a)*o.size*.24,y:SEA_LEVEL+.84,z:o.z+Math.sin(a)*o.size*.24,size,kind:'fragment',siteId,yaw:a,vx:o.vx+Math.cos(a)*.16,vz:o.vz+Math.sin(a)*.16,phase:o.phase+i});}catch(_){break;}}
    this.iceSound([o.x,o.y,o.z],'crack');VoxelRuntime.objects.destroy(o);return true;
  },
  iceSound(pos,kind='crack'){
    const c=AudioSystem.ctx;if(!c||c.state!=='running'||!AudioSystem.noise||this.voices.size>=3||Settings.value.ambientVolume<=0)return;
    const dx=pos[0]-player.x,dy=pos[1]-player.y,dz=pos[2]-player.z,d=Math.hypot(dx,dy,dz);if(d>1800)return;
    try{const t=c.currentTime,source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain(),pan=c.createStereoPanner?.();source.buffer=AudioSystem.noise;source.playbackRate.value=kind==='distant'?.19:.31;filter.type='lowpass';filter.frequency.setValueAtTime(kind==='distant'?150:390,t);filter.frequency.exponentialRampToValueAtTime(70,t+2.5);gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime((kind==='distant'?.055:.075)*Math.max(0,1-d/1900),t+.08);gain.gain.exponentialRampToValueAtTime(.0001,t+3.1);source.connect(filter);filter.connect(gain);if(pan){pan.pan.value=clamp((dx*Math.cos(player.yaw)-dz*Math.sin(player.yaw))/Math.max(1,d),-1,1);gain.connect(pan);pan.connect(AudioSystem.ambient);}else gain.connect(AudioSystem.ambient);this.voices.add(source);source.onended=()=>{this.voices.delete(source);source.disconnect();filter.disconnect();gain.disconnect();pan?.disconnect();};source.start(t);source.stop(t+3.2);}catch(_){/* optional browser audio */}
  },
  async travel(x,z,y,description){
    if(Survey.busy)throw Error('Another destination is being prepared.');Survey.busy=true;const token=++Survey.serial,epoch=world.epoch;
    Survey.pending=(async()=>{try{await Survey.warm(x,z,token,epoch);if(token!==Survey.serial||epoch!==world.epoch)throw Error('Travel cancelled by world change.');
      const px=floor(x),pz=floor(z),landing=world.getHeight(px,pz)+.05;
      Object.assign(player,{x:px+.5,y:Math.max(y,landing),z:pz+.5,vx:0,vy:0,vz:0,fallStart:Math.max(y,landing),visualStep:0,onGround:false,inWater:false,headInWater:false});Avatar.resetMotion();ChunkManager.needsScan=true;Survey.sync();return description+' · '+px+' / '+floor(player.y)+' / '+pz+'.';
      }catch(e){HUD.message(e.message);Chat.add('error',e.message);return false;}finally{Survey.pending=null;Survey.busy=false;}})();return 'Preparing environmental destination…';
  },
  hiddenHighlands(){
    if(!Terrain.hiddenRegion||Terrain.worldType==='flat')throw Error('Hidden Highlands require an infinite world.');const r=Terrain.hiddenRegion,x=floor(r.cx+Math.cos(r.gate)*(r.outer-280)),z=floor(r.cz+Math.sin(r.gate)*(r.outer-280)),s=Terrain.sample(x,z);return this.travel(x,z,s.h+1,'Hidden Highlands exterior forest passage');
  },
  antarctic(){
    if(!Terrain.antarcticRegion||Terrain.worldType==='flat')throw Error('Antarctic requires an infinite world.');const r=Terrain.antarcticRegion;let best=null,score=Infinity;
    for(let i=0;i<24;i++){const a=r.phase+i*Math.PI*2/24;for(const offset of [300,700,1200,1900]){const x=floor(r.cx+Math.cos(a)*(r.radius-offset)),z=floor(r.cz+Math.sin(a)*(r.radius-offset)),s=Terrain.sample(x,z);if(s.biome!==BIO_ANTARCTIC)continue;const edge=Terrain.antarcticAt(x,z)?.landDistance??0,cost=Math.abs(edge-180)+Math.abs(i-5)*.05;if(cost<score){score=cost;best={x,z,y:s.h+2};}}}
    if(!best)throw Error('The seeded Antarctic coastline could not be sampled.');return this.travel(best.x,best.z,best.y,'Antarctic coastline');
  },
  info(){
    const x=floor(player.x),z=floor(player.z),s=Terrain.sample(x,z),w=this.currentWeather(x,z),depth=WorldAtmosphere.isSubmerged(Game.camera.position)?WorldAtmosphere.waterDepth(Game.camera.position.x,Game.camera.position.y,Game.camera.position.z):0;
    return 'Biome '+BIOMES[s.biome].name+' · weather '+w.state+' · wind '+w.wind.toFixed(2)+' · fog '+(Game.scene.fog.far||0).toFixed(0)+' blocks · underwater depth '+depth.toFixed(0)+' · sea ice fractures '+this.fractures.size+' · drift ice '+this.list().length+'.';
  },
  oceanVisual(){
    const c=Game.camera.position,under=WorldAtmosphere.isSubmerged(c),depth=under?WorldAtmosphere.waterDepth(c.x,c.y,c.z):Math.max(0,SEA_LEVEL+1-Terrain.heightAt(c.x,c.z)),bio=Terrain.sample(c.x,c.z).biome;
    const wave=clamp(Environment.wind.length()*.38+Weather.amount*.25+WorldAtmosphere.storm*.2,0,1);
    return 'Water diagnostics · biome '+BIOMES[bio].name+' · '+(under?'underwater':'above surface')+' · estimated water column '+depth.toFixed(0)+' blocks · visibility '+Game.scene.fog.far.toFixed(1)+' blocks · quality '+Settings.value.waterQuality+'/2 · refraction '+(Settings.value.refraction&&Mesher.advanced?'active':'off or unsupported')+' · wind '+Environment.wind.length().toFixed(2)+' · wave force '+wave.toFixed(2)+' · underwater motes '+(this.motes?.visible?'active':'inactive')+'.';
  },
  command(args){
    if(!args.length)return this.antarctic();
    if(args.length===1&&args[0]==='weather'){const w=this.currentWeather();return 'Antarctic weather · '+w.state+' · wind '+w.wind+' · snow '+Math.round(w.snow*100)+'% · visibility '+w.visibility.toFixed(0)+' blocks · drift ice '+w.icebergs+' · fractured sites '+w.fractures+'.';}
    if(args.length===1&&args[0]==='ice'){const list=this.list().filter(o=>Math.hypot(o.x-player.x,o.z-player.z)<900);return 'Polar ice · '+list.length+' nearby persistent fragments · '+list.map(o=>o.kind+' '+o.size.toFixed(0)+'m drifting '+Math.hypot(o.vx,o.vz).toFixed(2)+'m/s').slice(0,6).join(' · ')+' · '+this.fractures.size+' saved fracture records.';}
    throw Error('Use /antarctic, /antarctic weather or /antarctic ice.');
  },
  snapshot(){return {version:1,clock:this.clock,nextWeatherEvent:this.nextWeatherEvent,eventSerial:this.eventSerial,fractures:[...this.fractures.entries()].slice(-96)};},
  validate(d){if(!d||d.version!==1||!Number.isFinite(d.clock)||d.clock<0||d.clock>1e9||!Number.isFinite(d.nextWeatherEvent)||d.nextWeatherEvent<0||!Number.isInteger(d.eventSerial)||d.eventSerial<0||!Array.isArray(d.fractures)||d.fractures.length>96)throw Error('Invalid Antarctic simulation save');for(const [k,v]of d.fractures)if(typeof k!=='string'||k.length>100||!v||![v.x,v.y,v.z,v.at,v.cells].every(Number.isFinite)||Math.abs(v.x)>523990||Math.abs(v.z)>523990||v.cells<0||v.cells>128||typeof v.source!=='string')throw Error('Invalid saved ice-fracture record');},
  restore(d){this.validate(d);this.clock=d.clock;this.nextWeatherEvent=d.nextWeatherEvent;this.eventSerial=d.eventSerial;this.fractures=new Map(d.fractures);},
  reset(){this.clock=0;this.nextWeatherEvent=180;this.eventSerial=0;this.fractures.clear();this.nextScan=2;},
  updatePresentation(dt){
    if(!this.motes)return;const c=Game.camera.position,under=Game.running&&Game.ready&&WorldAtmosphere.isSubmerged(c),sample=under?Terrain.sample(c.x,c.z):null;
    this.motes.visible=!!under;if(!under)return;this.motes.position.copy(c);this.motes.rotation.set(0,Graphics.time*.006,0);
    const depth=WorldAtmosphere.waterDepth(c.x,c.y,c.z),biome=sample.biome,polar=[BIO_ANTARCTIC,BIO_POLAR_OCEAN].includes(biome),quality=Settings.value.waterQuality;
    this.motes.material.opacity=quality===0?0:clamp((.08+Math.min(depth,1200)/2400+(polar?.12:0))*Settings.value.fogQuality*.8,.025,.24);
    this.motes.material.color.set(polar?'#b9d8e4':depth>500?'#668fa5':'#9bc5cb');this.motes.material.size=depth>500?.11:.075;
    const a=this.motes.geometry.attributes.position;for(let i=0;i<this.moteOffsets.length;i++){const o=this.moteOffsets[i],t=Graphics.time*.12+i*.71;a.setXYZ(i,o[0]+Math.sin(t)*.4,o[1]+Math.cos(t*.7)*.35,o[2]+Math.sin(t*.83)*.4);}a.needsUpdate=true;
  }
};
