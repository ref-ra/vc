/* Native bounded world presentation. No mod, network assets or second worker pool. */
const WorldAtmosphere = {
  time:0,storm:0,thunder:false,flash:0,nextBolt:12,rumble:-1,phase:-1,regions:[],ripples:[],
  overworld(){return VoxelRuntime.dimensions.active==='engine:overworld'&&!Nether.active();},
  init(){
    this.group=new THREE.Group();Game.scene.add(this.group);
    const g=new THREE.BufferGeometry();this.windData=new Float32Array(48*8*6);g.setAttribute('position',new THREE.BufferAttribute(this.windData,3).setUsage(THREE.DynamicDrawUsage));
    this.windLines=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0xd6e5df,transparent:true,opacity:0,depthWrite:false,fog:true}));this.windLines.frustumCulled=false;this.group.add(this.windLines);
    this.boltData=new Float32Array(12*6);const bg=new THREE.BufferGeometry();bg.setAttribute('position',new THREE.BufferAttribute(this.boltData,3).setUsage(THREE.DynamicDrawUsage));
    this.bolt=new THREE.LineSegments(bg,new THREE.LineBasicMaterial({color:0xe0e6ff,transparent:true,opacity:0,depthWrite:false}));this.bolt.frustumCulled=false;this.group.add(this.bolt);
    const rg=new THREE.RingGeometry(.7,1,16);rg.rotateX(-Math.PI/2);this.ringGeometry=rg;
    this.rippleMaterial=new THREE.MeshBasicMaterial({color:0x94b6c7,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide,fog:true});
    for(let i=0;i<48;i++){const mesh=new THREE.Mesh(rg,this.rippleMaterial.clone());mesh.visible=false;this.group.add(mesh);this.ripples.push({mesh,age:1,water:false});}
    this.fogUniforms={uRegionCenter:{value:Array.from({length:4},()=>new THREE.Vector4())},uRegionColor:{value:Array.from({length:4},()=>new THREE.Vector4())},uRegionEnabled:{value:0},uOceanAbsorb:{value:0}};
    for(const mat of Environment.materials()){
      Object.assign(mat.uniforms,this.fogUniforms);
      const pars='uniform vec4 uRegionCenter[4];uniform vec4 uRegionColor[4];uniform float uRegionEnabled;uniform float uOceanAbsorb;\n'+this.fogSource;
      const fragment=mat.fragmentShader;
      mat.fragmentShader=pars+fragment.replace('void main()', 'void main()').replace(/\n}\s*$/, '\ngl_FragColor.rgb=regionalFog(gl_FragColor.rgb,vWorld);\n}');
      // Low-uniform fallback avoids the volume arrays; underwater distance fog
      // still darkens through Sky/Environment on those devices.
      if(!Mesher.advanced)mat.fragmentShader=fragment;
      mat.needsUpdate=true;
    }
    this.celestial(Sky.sun,false);this.celestial(Sky.moon,true);
    Events.on('worldReset',()=>{this.reset();Beds.cancel();});
    Events.on('playerHurt',()=>Beds.cancel('Sleep interrupted'));
    document.addEventListener('keydown',e=>{if(e.code==='Escape'&&Beds.active){e.preventDefault();Beds.cancel('You leave the bed');}});
  },
  fogSource:`
  vec3 regionalFog(vec3 col,vec3 endpoint){
    vec3 ray=endpoint-cameraPosition;float len=length(ray);vec3 dir=ray/max(len,.001);
    for(int i=0;i<4;i++){
      vec4 region=uRegionCenter[i];vec4 tint=uRegionColor[i];
      vec3 scale=vec3(max(region.w,1.),5.,max(region.w,1.));
      vec3 o=(cameraPosition-region.xyz)/scale,d=dir/scale;
      float a=dot(d,d),b=dot(o,d),c=dot(o,o)-1.;float disc=b*b-a*c;
      if(disc>0.&&uRegionEnabled>.5){float root=sqrt(disc);float enter=max(0.,(-b-root)/a),exitT=min(len,(-b+root)/a);float distanceInside=max(0.,exitT-enter);float fog=1.-exp(-distanceInside*tint.w);col=mix(col,tint.rgb,min(.85,fog));}
    }
    // Beer-Lambert absorption, not fullbright blue at great ocean depths.
    if(uOceanAbsorb>0.)col*=exp(-vec3(.055,.027,.014)*uOceanAbsorb);
    return col;
  }`,
  celestial(mesh,moon){
    const old=mesh.material;if(old.map)old.map.dispose();old.dispose();
    mesh.material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,side:THREE.DoubleSide,uniforms:{opacity:{value:1},phase:{value:0},isMoon:{value:moon?1:0}},
      vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 vUv;uniform float opacity;uniform float phase;uniform float isMoon;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      void main(){vec2 p=(vUv-.5)*2.;float r=length(p);float disc=1.-smoothstep(.77,.81,r);float halo=exp(-r*r*5.)*.2;
        if(isMoon<.5){float spots=hash(floor(p*22.))*.06;vec3 sun=mix(vec3(1.,.45,.12),vec3(1.,.94,.62),sqrt(max(0.,1.-r*r)));gl_FragColor=vec4(sun*(1.-spots),opacity*(disc+halo*(1.-disc)));}
        else{if(r>.8)discard;vec3 n=vec3(p/.8,sqrt(max(0.,1.-dot(p,p)/.64)));float a=phase*6.2831853;vec3 light=vec3(sin(a),.08,cos(a));float lit=smoothstep(-.05,.08,dot(n,light));float crater=hash(floor(p*19.));float pits=smoothstep(.82,.98,crater)*.25;vec3 col=mix(vec3(.018,.025,.045),vec3(.73,.79,.87)*(1.-pits),lit);gl_FragColor=vec4(col,opacity*disc);}
      }`});
    mesh.scale.setScalar(moon?1.15:1.1);
  },
  phaseName(){return ['Full Moon','Waning Gibbous','Last Quarter','Waning Crescent','New Moon','Waxing Crescent','First Quarter','Waxing Gibbous'][((Sky.day%8)+8)%8];},
  sky(){
    if(!this.group||!this.overworld())return;
    this.phase=((Sky.day%8)+8)%8;Sky.moon.material.uniforms.phase.value=this.phase/8;
    Sky.sun.material.uniforms.opacity.value=Sky.sun.material.opacity;
    Sky.moon.material.uniforms.opacity.value=1-Math.max(Weather.amount,Weather.coverage)*.72;
    const c=Game.camera.position;
    if(world.getBlock(floor(c.x),floor(c.y),floor(c.z))===B.water){
      const depth=this.waterDepth(c.x,c.y,c.z),bio=BIOMES[world.getBiome(floor(c.x),floor(c.z))];
      const tint=new THREE.Color(bio.water),light=(.08+.42*Sky.skyBright)*Math.exp(-depth*.065);
      Sky.fogColor.copy(tint).multiplyScalar(light);Game.scene.fog.color.copy(Sky.fogColor);Game.scene.fog.near=.4;Game.scene.fog.far=Math.max(3,18-depth*.35);Game.renderer.setClearColor(Sky.fogColor);
    }
    if(this.flash>0&&!Avatar.reducedMotion){Sky.dome.material.uniforms.hor.value.lerp(new THREE.Color(.42,.45,.56),Math.min(.3,this.flash));}
  },
  waterDepth(x,y,z){let top=floor(y);while(top<CHUNK_H-1&&world.getBlock(floor(x),top+1,floor(z))===B.water)top++;return Math.max(0,top+1-y);},
  regionAt(rx,rz){
    const r=new Rand(hashString(Terrain.seed+':mist:'+rx+':'+rz)),x=rx*80+15+r.next()*50,z=rz*80+15+r.next()*50,s=Terrain.sample(x,z);
    const wet=s.biome===BIO_MARSH||s.biome===BIO_RAINFOREST,cold=[BIO_TAIGA,BIO_SNOWY,BIO_MOUNTAINS].includes(s.biome),dry=[BIO_DESERT,BIO_BADLANDS].includes(s.biome);
    return {x,z,y:Math.max(SEA_LEVEL+1,s.h+1.4),radius:wet?38:22+r.next()*12,density:wet?.035:cold?.018:dry?.009:.012,color:wet?'#739d89':cold?'#b2c9d5':dry?'#c5a074':'#a6b8ae'};
  },
  fog(){
    if(!Terrain.nCont){this.fogUniforms.uRegionEnabled.value=0;this.fogUniforms.uOceanAbsorb.value=0;return;}
    const c=Game.camera.position,rx=Math.floor(c.x/80),rz=Math.floor(c.z/80),key=rx+':'+rz+':'+Terrain.seed;
    if(key!==this.regionKey){const regions=[];for(let x=rx-1;x<=rx+1;x++)for(let z=rz-1;z<=rz+1;z++)regions.push(this.regionAt(x,z));regions.sort((a,b)=>Math.hypot(c.x-a.x,c.z-a.z)-Math.hypot(c.x-b.x,c.z-b.z));this.regions=regions.slice(0,4);this.regionKey=key;}
    const u=this.fogUniforms;u.uRegionEnabled.value=Settings.value.fogQuality>0&&this.overworld()&&!player.headInWater?1:0;
    for(let i=0;i<4;i++){const r=this.regions[i];if(!r)continue;u.uRegionCenter.value[i].set(r.x,r.y,r.z,r.radius);const color=new THREE.Color(r.color).multiplyScalar(.025+.65*Sky.skyBright);u.uRegionColor.value[i].set(color.r,color.g,color.b,r.density*(.4+.6*(1-Sky.dayFactor)+Weather.coverage*.6));}
    u.uOceanAbsorb.value=this.overworld()&&world.getBlock(floor(c.x),floor(c.y),floor(c.z))===B.water?this.waterDepth(c.x,c.y,c.z):0;
  },
  setWeather(kind){this.thunder=kind==='thunder';Weather.raining=kind!=='clear';Weather.timer=5000;HUD.message(this.thunder?'Thunder front approaching':kind==='rain'?'Rain clouds gathering':'Weather clearing');},
  strike(){
    if(!this.overworld()||!Weather.raining||this.storm<.25)return false;
    const a=rng.next()*Math.PI*2,d=28+rng.next()*45,x=player.x+Math.cos(a)*d,z=player.z+Math.sin(a)*d,y=world.getHeight(floor(x),floor(z));
    let px=x,py=y+45,pz=z;for(let i=0;i<12;i++){const nx=x+(rng.next()-.5)*3,ny=y+(11-i)*45/12,nz=z+(rng.next()-.5)*3,k=i*6;this.boltData.set([px,py,pz,nx,ny,nz],k);px=nx;py=ny;pz=nz;}
    this.bolt.geometry.attributes.position.needsUpdate=true;this.flash=.28;this.rumble=d/45;this.nextBolt=12+rng.next()*22;return true;
  },
  ripple(x,y,z,water=false){const r=this.ripples.find(r=>r.age>=.6);if(!r)return;r.age=0;r.water=water;r.mesh.position.set(x,y,z);r.mesh.visible=true;},
  spawn(x,y,z){Particles.burst(x,y+.15,z,22,[.59,.81,.57],.8);this.spawnTimer=1.4;},
  death(x,y,z,cause){const fire=/fire|lava|burn/.test(cause),water=/drown/.test(cause)||world.getBlock(floor(x),floor(y+.2),floor(z))===B.water;Particles.burst(x,y+.5,z,18,fire?[1,.43,.12]:water?[.24,.52,.65]:/fall/.test(cause)?[.56,.49,.38]:[.65,.67,.63],fire?1.4:water?.5:1.2);},
  sound(kind){
    const a=AudioSystem,c=a.ctx;if(!c||c.state!=='running'||!a.noise||!Settings.value.volume||a.voices.size>16)return;
    const thunder=kind==='thunder',duration=thunder?3.8:kind==='sleep'?1.2:.18,t=c.currentTime,source=thunder?c.createBufferSource():c.createOscillator(),filter=c.createBiquadFilter(),gain=c.createGain();
    filter.type='lowpass';filter.frequency.value=kind==='bird'?2800:1200;
    if(thunder){source.buffer=a.noise;source.loop=true;source.playbackRate.value=.35;filter.type='lowpass';filter.frequency.value=190;}else{source.type='sine';source.frequency.setValueAtTime(kind==='sleep'?392:kind==='bird'?1100:80,t);source.frequency.exponentialRampToValueAtTime(kind==='sleep'?196:kind==='bird'?1700:40,t+duration);}
    gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(thunder?.32:kind==='bird'?.018:.07,t+.06);gain.gain.exponentialRampToValueAtTime(.0001,t+duration);source.connect(filter);filter.connect(gain);gain.connect(thunder?a.ambient:a.fx);a.voices.add(source);source.onended=()=>{a.voices.delete(source);source.disconnect();filter.disconnect();gain.disconnect();};source.start();source.stop(t+duration+.02);
  },
  update(dt){
    if(!this.group)return;const active=Game.running&&Game.ready&&this.overworld();this.group.visible=active;
    if(!active){this.fogUniforms.uRegionEnabled.value=0;this.fogUniforms.uOceanAbsorb.value=0;return;}
    this.fog();if(Game.paused)return;
    this.time+=dt;this.storm=Motion.damp(this.storm,Weather.raining&&(this.thunder||Weather.coverage>.97)?smoothstep(.65,1,Weather.coverage):0,.18,dt);
    if(Weather.raining&&this.storm>.5){this.nextBolt-=dt;if(this.nextBolt<=0)this.strike();}
    this.flash=Math.max(0,this.flash-dt);this.bolt.material.opacity=Avatar.reducedMotion?0:Math.min(1,this.flash*5);
    if(this.rumble>=0){this.rumble-=dt;if(this.rumble<0)this.sound('thunder');}
    const wind=Environment.wind,mag=wind.length(),v=wind.clone().normalize(),right=new THREE.Vector2(-v.y,v.x),count=TouchControls.enabled?16:32;
    this.windLines.visible=mag>.2&&!player.headInWater&&world.getSky(floor(player.x),floor(player.y+2),floor(player.z))>8;
    this.windLines.material.opacity=Math.min(.33,mag*.12)*(.04+.96*Sky.skyBright);
    for(let i=0;i<count;i++)for(let j=0;j<8;j++)for(let end=0;end<2;end++){
      const phase=(this.time*(.055+mag*.05)+i*.618)%1,t=(j+end)/8,along=(phase-.5)*56+t*3,across=Math.sin(i*127.1)*17+Math.sin(t*Math.PI*2+phase*7)*.14;
      const k=(i*8+j)*6+end*3;this.windData[k]=player.x+v.x*along+right.x*across;this.windData[k+1]=player.y+1+(i%7)*.8+Math.sin(t*4+phase*8)*.13;this.windData[k+2]=player.z+v.y*along+right.y*across;
    }
    this.windLines.geometry.setDrawRange(0,count*16);this.windLines.geometry.attributes.position.needsUpdate=true;
    for(const r of this.ripples){r.age+=dt;r.mesh.visible=r.age<.6;if(!r.mesh.visible)continue;const scale=.035+r.age*(r.water?.65:.25);r.mesh.scale.setScalar(scale);r.mesh.material.opacity=(1-r.age/.6)*(r.water?.35:.18)*Sky.skyBright;}
    this.birdTimer=(this.birdTimer||0)-dt;if(this.birdTimer<=0){this.birdTimer=8+rng.next()*16;if(Sky.dayFactor>.6&&Weather.amount<.05&&!player.inWater&&world.getSky(floor(player.x),floor(player.y+2),floor(player.z))>12&&BIOMES[world.getBiome(floor(player.x),floor(player.z))].trees>.02)this.sound('bird');}
    if(this.spawnTimer>0)this.spawnTimer-=dt;
  },
  deathCamera(dt){
    if(!player.dead){this.deathTime=0;return;}this.deathTime=(this.deathTime||0)+(Game.paused?0:dt);if(Avatar.reducedMotion)return;
    const t=smoothstep(0,.8,this.deathTime),kind=this.deathKind;
    Game.camera.rotation.z=kind==='water'?Math.sin(this.deathTime*1.2)*.08:kind==='fall'?-t*.75:kind==='fire'?t*.12:t*.38;
    Game.camera.position.y-=kind==='water'?t*.2:t*.65;
  },
  reset(){this.deathTime=0;this.time=0;this.storm=0;this.thunder=false;this.flash=0;this.nextBolt=12;this.rumble=-1;this.regionKey=null;for(const r of this.ripples){r.age=1;r.mesh.visible=false;}if(this.group)this.group.visible=false;}
};

const Beds={
  active:false,elapsed:0,midpoint:false,
  init(){
    const el=document.createElement('div');el.id='sleep-cinema';el.setAttribute('aria-live','polite');el.style.cssText='position:absolute;inset:0;z-index:16;display:none;pointer-events:none;background:#080e19;color:#e5e7db;align-items:center;justify-content:center;text-align:center;font:15px monospace;letter-spacing:4px;';
    el.innerHTML='<div><small style="display:block;color:#aab9a3;font-size:10px;letter-spacing:6px;margin-bottom:16px">VOXELCRAFT · REST</small><span id="sleep-caption">Night falls quiet</span><small style="display:block;font-size:10px;letter-spacing:1px;margin-top:20px">Escape or tap to leave bed</small><button type="button" id="sleep-cancel" class="btn" style="pointer-events:auto;margin-top:24px;font-size:11px;letter-spacing:1px">Leave bed</button></div>';document.getElementById('app').appendChild(el);this.overlay=el;document.getElementById('sleep-cancel').onclick=()=>this.cancel('You leave the bed');
  },
  direction(meta){return [[0,0,-1],[1,0,0],[0,0,1],[-1,0,0]][meta&3];},
  place(t){
    if(!t)return false;const def=world.getDef(t.x,t.y,t.z),d=DIRS[t.face],x=t.x+(def.replaceable?0:d[0]),y=t.y+(def.replaceable?0:d[1]),z=t.z+(def.replaceable?0:d[2]),meta=Interaction.facingFromPlayer(),dir=this.direction(meta),hx=x+dir[0],hz=z+dir[2];
    if(y<1||y>CHUNK_H-2||![ [x,z],[hx,hz] ].every(([a,b])=>world.isLoaded(a,b)&&world.getDef(a,y,b).replaceable&&world.isSolid(a,y-1,b)&&!Physics.blockIntersects(player,a,y,b)&&!Mobs.list.some(m=>!m.dead&&Physics.blockIntersects(m,a,y,b)))){HUD.message('Bed needs two clear, supported blocks');return false;}
    world.setBlock(x,y,z,B.bed,meta);world.setBlock(hx,y,hz,B.bed_head,meta);if(!Player.isCreative())Inventory.consumeHeld();Events.emit('blockPlaced',x,y,z,Blocks.byId[B.bed]);HUD.message('Use bed at night to rest and set spawn');return true;
  },
  removeOther(x,y,z,id,meta){const d=this.direction(meta),sign=id===B.bed?1:-1,other=id===B.bed?B.bed_head:B.bed,nx=x+d[0]*sign,nz=z+d[2]*sign;if(world.getBlock(nx,y,nz)===other)world.setBlock(nx,y,nz,AIR);if(this.active)this.cancel('Bed removed');},
  exit(x,y,z){for(const [dx,dz]of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1]])for(const dy of [0,1]){const p={...player,x:x+dx+.5,y:y+dy,z:z+dz+.5,h:1.8};if(world.isLoaded(floor(p.x),floor(p.z))&&world.isSolid(floor(p.x),floor(p.y)-1,floor(p.z))&&!Physics.intersects(p)&&![B.water,B.lava,B.fire,B.cactus].includes(world.getBlock(floor(p.x),floor(p.y),floor(p.z)))&&!Mobs.list.some(m=>!m.dead&&Math.abs(m.x-p.x)<m.w+p.w&&Math.abs(m.z-p.z)<m.w+p.w&&m.y<p.y+p.h&&m.y+m.h>p.y))return [p.x,p.y,p.z];}return null;},
  use(x,y,z){
    if(this.active)return false;
    if(!WorldAtmosphere.overworld()){HUD.message('You can only sleep in the Overworld');return false;}
    if(player.dead||player.inWater||player.fire>0||Math.hypot(player.x-x,player.y-y,player.z-z)>6)return false;
    const id=world.getBlock(x,y,z);if(id!==B.bed&&id!==B.bed_head)return false;
    const exit=this.exit(x,y,z);if(!exit){HUD.message('No safe space beside this bed');return false;}
    if(Mobs.list.some(m=>!m.dead&&m.def.hostile&&Math.hypot(m.x-x,m.y-y,m.z-z)<10)){HUD.message('Monsters are too close to rest');return false;}
    player.spawn=exit.slice();
    if(Sky.dayFactor>.2){HUD.message('Spawn set. Sleep is available at night');return false;}
    this.bed=[x,y,z];this.dimension=VoxelRuntime.dimensions.active;this.active=true;this.elapsed=0;this.midpoint=false;this.damage=player.health;this.exitPosition=exit;
    Input.reset();Interaction.breaking=null;WorldAtmosphere.sound('sleep');HUD.message('Resting until dawn…');return true;
  },
  update(dt){
    if(!this.active)return;if(Game.paused)return;
    const [x,y,z]=this.bed,id=world.getBlock(x,y,z);
    if(player.dead||player.health<this.damage||VoxelRuntime.dimensions.active!==this.dimension||(id!==B.bed&&id!==B.bed_head)){this.cancel('Sleep interrupted');return;}
    this.elapsed+=dt;const t=this.elapsed;
    this.overlay.style.display='flex';this.overlay.style.opacity=String(t<1.6?smoothstep(0,1.6,t):t>3.7?1-smoothstep(3.7,5.2,t):1);
    document.getElementById('sleep-caption').textContent=this.midpoint?'A new day awaits':'Night falls quiet';
    this.overlay.style.background=this.midpoint?'radial-gradient(ellipse at 65% 80%,#514330,#151e24 60%,#090e17)':'radial-gradient(ellipse at 65% 20%,#162333,#080e19 65%)';
    if(!Avatar.reducedMotion&&t<1.6){const a=smoothstep(0,1.6,t);Game.camera.rotation.z=-a*.9;Game.camera.position.y=lerp(player.y+player.eyeHeight,y+.7,a);}
    if(t>=2.8&&!this.midpoint){const safe=this.exit(x,y,z);if(!safe){this.cancel('Wake-up space is blocked');return;}this.exitPosition=safe;Sky.time=1000;Sky.day++;Weather.raining=false;WorldAtmosphere.thunder=false;player.health=Math.min(player.maxHealth,player.health+4);player.air=300;this.midpoint=true;}
    if(t>=5.2){const position=this.exitPosition;this.cancel();[player.x,player.y,player.z]=position;player.h=1.8;player.lowPose=false;player.eyeHeight=1.62;player.vx=player.vy=player.vz=0;player.fallStart=player.y;player.spawn=position.slice();WorldAtmosphere.spawn(...position);HUD.message('Good morning · spawn set');}
  },
  cancel(message){const was=this.active;this.active=false;this.elapsed=0;if(this.overlay)this.overlay.style.display='none';if(Game.camera)Game.camera.rotation.z=0;if(was){Input.reset();if(message)HUD.message(message);}}
};
