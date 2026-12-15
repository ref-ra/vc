/* Native bounded world presentation. No mod, network assets or second worker pool. */
const WorldAtmosphere = {
  time:0,storm:0,thunder:false,flash:0,nextBolt:12,rumble:-1,phase:-1,regions:[],ripples:[],windDirection:new THREE.Vector2(),windRight:new THREE.Vector2(),skyTint:new THREE.Color(.42,.45,.56),oceanTint:new THREE.Color(),fogTint:new THREE.Color(),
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
    // Empty space has no terrain fragment. Fog the existing sky/background too,
    // otherwise a deep opening still shows bright sky between the mist wisps.
    if(Mesher.advanced){
      const sky=Sky.dome.material;Object.assign(sky.uniforms,this.fogUniforms);
      sky.fragmentShader='uniform vec4 uRegionCenter[4];uniform vec4 uRegionColor[4];uniform float uRegionEnabled;uniform float uOceanAbsorb;\n'+this.fogSource+sky.fragmentShader.replace('gl_FragColor=vec4(col,1.0);','gl_FragColor=vec4(regionalFog(col,cameraPosition+normalize(vP)*600.),1.0);');sky.needsUpdate=true;
    }
    // Soft vertical wisps span the regional medium down through exposed holes,
    // rather than hovering as horizontal cards above empty space.
    const mistGeometry=new THREE.PlaneGeometry(2,2);
    this.floorMist=Array.from({length:12},()=>{
      const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{tint:{value:new THREE.Color()},alpha:{value:0},time:{value:0},top:{value:0}},
        vertexShader:'varying vec2 vUv;varying float worldY;void main(){vUv=uv;vec4 p=modelMatrix*vec4(position,1.);worldY=p.y;gl_Position=projectionMatrix*viewMatrix*p;}',
        fragmentShader:'varying vec2 vUv;varying float worldY;uniform vec3 tint;uniform float alpha;uniform float time;uniform float top;void main(){float p=(vUv.x-.5)*2.;float edge=1.-smoothstep(.3,1.,abs(p));float ceiling=1.-smoothstep(top-1.7,top,worldY);float wisps=.65+.35*sin(p*12.+sin(worldY*.7+time*.12)+time*.09);gl_FragColor=vec4(tint,edge*ceiling*wisps*alpha);}'});
      const mesh=new THREE.Mesh(mistGeometry,material);mesh.visible=false;this.group.add(mesh);return mesh;
    });
    this.celestial(Sky.sun,false);this.celestial(Sky.moon,true);
    Events.on('worldReset',()=>{this.reset();Beds.cancel();});
    Events.on('playerHurt',()=>Beds.cancel('Sleep interrupted'));

  },
  fogSource:`
  vec3 regionalFog(vec3 col,vec3 endpoint){
    if(uRegionEnabled<.5)return col;
    vec3 ray=endpoint-cameraPosition;float len=length(ray);vec3 dir=ray/max(len,.001);
    for(int i=0;i<4;i++){
      vec4 region=uRegionCenter[i];vec4 tint=uRegionColor[i];if(tint.w<=.00001)continue;
      // A radial mist column, not a thin horizontal disc: exposed shafts and
      // depressions remain filled all the way down to the supported world floor.
      vec2 o=(cameraPosition.xz-region.xz)/max(region.w,1.),d=dir.xz/max(region.w,1.);
      float a=dot(d,d),b=dot(o,d),c=dot(o,o)-1.;float enter=0.,exitT=len;
      if(a<.00000001){if(c>0.)exitT=-1.;}
      else{float disc=b*b-a*c;if(disc<0.)exitT=-1.;else{float root=sqrt(disc);enter=max(0.,(-b-root)/a);exitT=min(len,(-b+root)/a);}}
      float lower=-8192.,upper=region.y+1.7;
      if(abs(dir.y)<.00001){if(cameraPosition.y<lower||cameraPosition.y>upper)exitT=-1.;}
      else{float t0=(lower-cameraPosition.y)/dir.y,t1=(upper-cameraPosition.y)/dir.y;enter=max(enter,min(t0,t1));exitT=min(exitT,max(t0,t1));}
      if(exitT>enter&&uRegionEnabled>.5){vec3 midpoint=cameraPosition+dir*(enter+exitT)*.5;float radial=1.-smoothstep(.5,1.,length((midpoint.xz-region.xz)/max(region.w,1.)));float ceiling=1.-smoothstep(upper-1.7,upper,midpoint.y);float fog=1.-exp(-(exitT-enter)*tint.w*radial*ceiling);col=mix(col,tint.rgb,min(.88,fog));}
    }
    // Depth changes sky irradiance upstream, never the final torch-lit color.
    return col;
  }`,
  celestial(mesh,moon){
    const old=mesh.material;if(old.map)old.map.dispose();old.dispose();
    mesh.material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,side:THREE.DoubleSide,uniforms:{opacity:{value:1},phase:{value:0},isMoon:{value:moon?1:0}},
      vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 vUv;uniform float opacity;uniform float phase;uniform float isMoon;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      void main(){vec2 p=(vUv-.5)*2.;float edge=max(abs(p.x),abs(p.y));if(edge>.8)discard;
        vec2 pixel=floor(p*20.)/20.;float grain=hash(pixel);
        if(isMoon<.5){vec3 sun=mix(vec3(1.,.69,.27),vec3(1.,.95,.69),1.-edge*.45);gl_FragColor=vec4(sun*(.96+grain*.04),opacity);}
        else{vec3 n=normalize(vec3(p/.8,sqrt(max(.02,1.-dot(p,p)/1.28))));float a=phase*6.2831853;vec3 light=vec3(sin(a),.08,cos(a));float lit=smoothstep(-.035,.06,dot(n,light));float pits=smoothstep(.78,.98,grain)*.23;vec3 col=mix(vec3(.014,.02,.035),vec3(.73,.79,.87)*(1.-pits),lit);gl_FragColor=vec4(col,opacity);}
      }`});
    mesh.scale.setScalar(moon?.44:.42);
  },
  phaseName(){return ['Full Moon','Waning Gibbous','Last Quarter','Waning Crescent','New Moon','Waxing Crescent','First Quarter','Waxing Gibbous'][((Sky.day%8)+8)%8];},
  sky(){
    if(!this.group||!this.overworld())return;
    this.phase=((Sky.day%8)+8)%8;Sky.moon.material.uniforms.phase.value=this.phase/8;
    Sky.sun.material.uniforms.opacity.value=Sky.sun.material.opacity;
    Sky.moon.material.uniforms.opacity.value=1-Math.max(Weather.amount,Weather.coverage)*.72;
    const c=Game.camera.position;
    const submerged=this.isSubmerged(c);
    // The sky sphere is inside the visible scene, not the renderer background.
    // Hiding it is essential: changing clearColor alone leaves sky in mesh gaps.
    Sky.group.visible=!submerged;
    if(submerged){
      const depth=this.waterDepth(c.x,c.y,c.z),waterBiome=world.getBiome(floor(c.x),floor(c.z)),bio=BIOMES[waterBiome];
      const visibility=waterBiome===BIO_TRENCH?22:waterBiome===BIO_POLAR_OCEAN?30:waterBiome===BIO_DEEP_OCEAN?36:[BIO_BEACH,BIO_MARSH].includes(waterBiome)?31:42;
      const tint=this.oceanTint.set(bio.water),light=(.08+.42*Sky.skyBright)*DeepOcean.lightFactor(depth)*(1-Weather.coverage*.18);
      Sky.fogColor.copy(tint).multiplyScalar(light);Game.scene.fog.color.copy(Sky.fogColor);Game.scene.fog.near=2;Game.scene.fog.far=visibility-12*smoothstep(1000,1950,depth);Game.renderer.setClearColor(Sky.fogColor);
    }
    if(this.flash>0&&!Avatar.reducedMotion){Sky.dome.material.uniforms.hor.value.lerp(this.skyTint,Math.min(.3,this.flash));}
  },
  isSubmerged(c){
    if(!Game.running)return false;
    const x=floor(c.x),y=floor(c.y),z=floor(c.z),block=world.getBlock(x,y,z);
    if(block===B.water)return true;if(!Terrain.nCont)return false;
    // A missing stream column must not become air/sky for a swimming camera.
    return !world.isLoaded(x,z)&&c.y<SEA_LEVEL+1&&Terrain.sample(x,z).h<c.y;
  },
  waterDepth(x,y,z){if(y<0&&DeepOcean.enabled())return Math.max(0,SEA_LEVEL+1-y);let top=floor(y);while(top<CHUNK_H-1&&world.getBlock(floor(x),top+1,floor(z))===B.water)top++;return Math.max(0,top+1-y);},
  regionAt(rx,rz){
    const r=new Rand(hashString(Terrain.seed+':mist:'+rx+':'+rz)),x=rx*80+15+r.next()*50,z=rz*80+15+r.next()*50,s=Terrain.sample(x,z);
    const wet=s.biome===BIO_MARSH||s.biome===BIO_RAINFOREST,cold=[BIO_TAIGA,BIO_SNOWY,BIO_MOUNTAINS].includes(s.biome),dry=[BIO_DESERT,BIO_BADLANDS].includes(s.biome);
    const present=r.chance(wet?.28:.11)&&s.h>=SEA_LEVEL;
    return {present,x,z,y:Math.max(SEA_LEVEL+1,s.h+1.1),radius:wet?38:22+r.next()*12,density:wet?.052:cold?.04:dry?.025:.038,color:wet?'#739d89':cold?'#b2c9d5':dry?'#c5a074':'#a6b8ae'};
  },
  fog(){
    if(!Terrain.nCont){this.fogUniforms.uRegionEnabled.value=0;this.fogUniforms.uOceanAbsorb.value=0;return;}
    const c=Game.camera.position,rx=Math.floor(c.x/80),rz=Math.floor(c.z/80),key=rx+':'+rz+':'+Terrain.seed;
    if(key!==this.regionKey){const regions=[];for(let x=rx-1;x<=rx+1;x++)for(let z=rz-1;z<=rz+1;z++){const region=this.regionAt(x,z);if(region.present)regions.push(region);}regions.sort((a,b)=>Math.hypot(c.x-a.x,c.z-a.z)-Math.hypot(c.x-b.x,c.z-b.z));this.regions=regions.slice(0,4);this.regionKey=key;}
    const u=this.fogUniforms;u.uRegionEnabled.value=this.regions.length>0&&Settings.value.fogQuality>0&&this.overworld()&&!this.isSubmerged(c)?1:0;
    for(let i=0;i<4;i++){const r=this.regions[i];if(!r){u.uRegionColor.value[i].set(0,0,0,0);continue;}u.uRegionCenter.value[i].set(r.x,r.y,r.z,r.radius);const color=this.fogTint.set(r.color).multiplyScalar(.025+.65*Sky.skyBright);u.uRegionColor.value[i].set(color.r,color.g,color.b,r.density*(.4+.6*(1-Sky.dayFactor)+Weather.coverage*.6));}
    u.uOceanAbsorb.value=this.isSubmerged(c)?Math.max(0,this.waterDepth(c.x,c.y,c.z)-1000):0;
    for(let i=0;i<(this.floorMist?.length||0);i++){
      const mesh=this.floorMist[i],region=this.regions[Math.floor(i/3)];mesh.visible=!!region&&u.uRegionEnabled.value===1;
      if(!mesh.visible)continue;const layer=i%3,top=region.y+1.7,bottom=DeepOcean.MIN_Y;mesh.position.set(region.x,(top+bottom)/2,region.z);mesh.scale.set(region.radius,(top-bottom)/2,1);mesh.rotation.set(0,layer*Math.PI/3,0);mesh.material.uniforms.top.value=top;
      mesh.material.uniforms.tint.value.set(region.color).multiplyScalar(.025+.65*Sky.skyBright);
      mesh.material.uniforms.alpha.value=.065*(1-layer*.16);mesh.material.uniforms.time.value=this.time;
    }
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
    const wind=Environment.wind,mag=wind.length(),v=this.windDirection.copy(wind).normalize(),right=this.windRight.set(-v.y,v.x),count=TouchControls.enabled?2:3;
    this.nextWind=(this.nextWind??8)-dt;this.gust=Math.max(0,(this.gust||0)-dt);
    if(this.nextWind<=0){this.gust=5.5;this.nextWind=(mag>.9?10:20)*(.9+rng.next()*.2);}
    this.windLines.visible=this.gust>0&&mag>.2&&!player.headInWater&&world.getSky(floor(player.x),floor(player.y+2),floor(player.z))>8;
    const envelope=this.gust>0?Math.min(1,this.gust/1.1,(5.5-this.gust)/1.1):0;
    this.windLines.material.opacity=Math.min(.3,mag*.15)*(.04+.96*Sky.skyBright)*Math.max(0,envelope);
    for(let i=0;i<count;i++)for(let j=0;j<8;j++)for(let end=0;end<2;end++){
      const phase=this.time*.35+i*2.1,t=(j+end)/8,length=5.5+(Math.sin(i*127.1)*.5+.5)*3;
      const along=((this.time*(.9+Math.min(mag,2)*.3)+i*13)%42)-21+t*length;
      const across=Math.sin(i*127.1)*12+Math.sin(t*Math.PI*1.5+phase)*.45;
      const k=(i*8+j)*6+end*3;this.windData[k]=player.x+v.x*along+right.x*across;this.windData[k+1]=player.y+1.5+i*1.2+Math.sin(t*3+phase*.7)*.22;this.windData[k+2]=player.z+v.y*along+right.y*across;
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
  reset(){this.deathTime=0;this.time=0;this.nextWind=8;this.gust=0;this.storm=0;this.thunder=false;this.flash=0;this.nextBolt=12;this.rumble=-1;this.regionKey=null;for(const r of this.ripples){r.age=1;r.mesh.visible=false;}if(this.group)this.group.visible=false;}
};

const Beds={
  active:false,choosing:false,elapsed:0,midpoint:false,
  init(){
    const el=document.createElement('div');el.id='sleep-cinema';el.setAttribute('aria-live','polite');el.style.cssText='position:absolute;inset:0;z-index:16;display:none;pointer-events:none;background:#080e19;color:#e5e7db;align-items:center;justify-content:center;text-align:center;font:15px monospace;letter-spacing:4px;';
    el.innerHTML='<div><small style="display:block;color:#aab9a3;font-size:10px;letter-spacing:6px;margin-bottom:16px">VOXELCRAFT · REST</small><span id="sleep-caption">Night falls quiet</span><small style="display:block;font-size:10px;letter-spacing:1px;margin-top:20px">Escape or tap to leave bed</small><button type="button" id="sleep-cancel" class="btn" style="pointer-events:auto;margin-top:24px;font-size:11px;letter-spacing:1px">Leave bed</button></div>';document.getElementById('app').appendChild(el);this.overlay=el;document.getElementById('sleep-cancel').onclick=()=>{this.cancel('You leave the bed');Input.lock();};
    const menu=document.createElement('div');menu.id='bed-choice';menu.className='overlay';menu.style.cssText='display:none;z-index:17;padding:18px;';menu.innerHTML='<section role="dialog" aria-modal="true" aria-labelledby="bed-title" style="background:#18211e;border:1px solid #53634e;border-radius:12px;padding:24px;max-width:340px;width:100%;box-shadow:0 12px 50px #0008"><h2 id="bed-title" style="margin:0 0 10px">A moment to rest</h2><p id="bed-hint" style="font-size:13px;color:#bac5b5;line-height:1.5"></p><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn" id="bed-lay">Lay down</button><button class="btn" id="bed-sleep">Sleep</button><button class="btn" id="bed-back">Cancel</button></div></section>';document.getElementById('app').appendChild(menu);this.menu=menu;
    for(const mode of ['lay','sleep'])document.getElementById('bed-'+mode).onclick=()=>{const bed=this.pending?.slice();this.closeChoice();if(bed)this.use(...bed,mode);};
    document.getElementById('bed-back').onclick=()=>{this.closeChoice();Input.lock();};
  },
  direction(meta){return [[0,0,-1],[1,0,0],[0,0,1],[-1,0,0]][meta&3];},
  place(t){
    if(!t)return false;const def=world.getDef(t.x,t.y,t.z),d=DIRS[t.face],x=t.x+(def.replaceable?0:d[0]),y=t.y+(def.replaceable?0:d[1]),z=t.z+(def.replaceable?0:d[2]),meta=Interaction.facingFromPlayer(),dir=this.direction(meta),hx=x+dir[0],hz=z+dir[2];
    if(y<(DeepOcean.enabled()?DeepOcean.MIN_Y+1:1)||y>CHUNK_H-2||![ [x,z],[hx,hz] ].every(([a,b])=>world.isLoaded(a,b)&&world.getDef(a,y,b).replaceable&&world.isSolid(a,y-1,b)&&!Physics.blockIntersects(player,a,y,b)&&!Mobs.list.some(m=>!m.dead&&Physics.blockIntersects(m,a,y,b)))){HUD.message('Bed needs two clear, supported blocks');return false;}
    world.setBlock(x,y,z,B.bed,meta);world.setBlock(hx,y,hz,B.bed_head,meta);if(!Player.isCreative())Inventory.consumeHeld();Events.emit('blockPlaced',x,y,z,Blocks.byId[B.bed]);HUD.message('Use bed to lay down, or sleep at night / in rain');return true;
  },
  removeOther(x,y,z,id,meta){const d=this.direction(meta),sign=id===B.bed?1:-1,other=id===B.bed?B.bed_head:B.bed,nx=x+d[0]*sign,nz=z+d[2]*sign;if(world.getBlock(nx,y,nz)===other)world.setBlock(nx,y,nz,AIR);if(this.active)this.cancel('Bed removed');},
  exit(x,y,z){for(const [dx,dz]of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1]])for(const dy of [0,1]){const p={...player,x:x+dx+.5,y:y+dy,z:z+dz+.5,h:1.8};if(world.isLoaded(floor(p.x),floor(p.z))&&world.isSolid(floor(p.x),floor(p.y)-1,floor(p.z))&&![B.bed,B.bed_head].includes(world.getBlock(floor(p.x),floor(p.y)-1,floor(p.z)))&&!Physics.intersects(p)&&![B.water,B.lava,B.fire,B.cactus].includes(world.getBlock(floor(p.x),floor(p.y),floor(p.z)))&&!Mobs.list.some(m=>!m.dead&&Math.abs(m.x-p.x)<m.w+p.w&&Math.abs(m.z-p.z)<m.w+p.w&&m.y<p.y+p.h&&m.y+m.h>p.y))return [p.x,p.y,p.z];}return null;},
  canSleep(){return Sky.dayFactor<=.2||Weather.raining;},
  closeChoice(){this.choosing=false;this.pending=null;if(this.menu)this.menu.style.display='none';Input.reset();},
  use(x,y,z,mode){
    if(this.active)return false;
    if(!WorldAtmosphere.overworld()){HUD.message('You can only rest in the Overworld');return false;}
    if(player.dead||player.inWater||player.fire>0||Math.hypot(player.x-x,player.y-y,player.z-z)>6)return false;
    const id=world.getBlock(x,y,z);if(id!==B.bed&&id!==B.bed_head)return false;
    const meta=world.getMeta(x,y,z),dir=this.direction(meta),fx=id===B.bed?x:x-dir[0],fz=id===B.bed?z:z-dir[2];
    if(world.getBlock(fx,y,fz)!==B.bed||world.getBlock(fx+dir[0],y,fz+dir[2])!==B.bed_head){HUD.message('This bed is incomplete');return false;}
    const exit=this.exit(fx,y,fz);if(!exit){HUD.message('No safe space beside this bed');return false;}
    if(Mobs.list.some(m=>!m.dead&&m.def.hostile&&Math.hypot(m.x-x,m.y-y,m.z-z)<10)){HUD.message('Monsters are too close to rest');return false;}
    player.spawn=exit.slice();
    if(!mode){
      this.choosing=true;this.pending=[fx,y,fz];Input.reset();Interaction.breaking=null;Input.unlock();
      this.menu.style.display='flex';document.getElementById('bed-sleep').disabled=!this.canSleep();
      document.getElementById('bed-hint').textContent=this.canSleep()?'Lay down without skipping time, or sleep until the next clear morning. Spawn set.':'Lay down any time. Sleep becomes available at night or while raining. Spawn set.';
      document.getElementById('bed-lay').focus();return true;
    }
    if(!['lay','sleep'].includes(mode))return false;
    if(mode==='sleep'&&!this.canSleep()){HUD.message('Spawn set. Sleep is available at night or while raining');return false;}
    this.closeChoice();this.mode=mode;this.bed=[fx,y,fz];this.dir=dir;this.dimension=VoxelRuntime.dimensions.active;this.active=true;this.elapsed=0;this.midpoint=false;this.damage=player.health;this.exitPosition=exit;this.entry=[player.x,player.y,player.z,player.yaw,player.pitch];
    this.cameraStart=Game.camera.position.clone();this.cameraRotation=Game.camera.rotation.clone();
    Object.assign(player,{x:fx+.5+dir[0]*.5,y:y+9/16,z:fz+.5+dir[2]*.5,h:.35,eyeHeight:.27,lowPose:false,vx:0,vy:0,vz:0,fallStart:y+9/16});
    Input.reset();Interaction.breaking=null;if(mode==='sleep')WorldAtmosphere.sound('sleep');HUD.message(mode==='sleep'?'Resting until morning…':'Lying on the bed · no time skip');return true;
  },
  update(dt){
    if(this.choosing){if(player.dead||!Game.running||!WorldAtmosphere.overworld()){this.closeChoice();return;}document.getElementById('bed-sleep').disabled=!this.canSleep();return;}
    if(!this.active||Game.paused)return;
    const [x,y,z]=this.bed,dir=this.dir;
    if(player.dead||player.health<this.damage||VoxelRuntime.dimensions.active!==this.dimension||world.getBlock(x,y,z)!==B.bed||world.getBlock(x+dir[0],y,z+dir[2])!==B.bed_head){this.cancel('Rest interrupted');return;}
    this.elapsed+=dt;const t=this.elapsed,sleep=this.mode==='sleep',a=Avatar.reducedMotion?1:smoothstep(0,1.1,t);
    this.overlay.style.display='flex';this.overlay.style.alignItems=sleep?'center':'flex-end';this.overlay.style.paddingBottom=sleep?'0':'32px';this.overlay.style.opacity=String(sleep?(t<1.6?smoothstep(0,1.6,t):t>3.7?1-smoothstep(3.7,5.2,t):1):1);
    document.getElementById('sleep-caption').textContent=!sleep?'Resting · time passes normally':this.midpoint?'A new day awaits':Weather.raining?'Rain taps softly above':'Night falls quiet';
    this.overlay.style.background=!sleep?'transparent':this.midpoint?'radial-gradient(ellipse at 65% 80%,#514330,#151e24 60%,#090e17)':'radial-gradient(ellipse at 65% 20%,#162333,#080e19 65%)';
    // Position both the authoritative body and the actual avatar on the mattress.
    Avatar.hand.visible=false;Avatar.offHand.visible=false;
    Avatar.root.position.set(x+.5-dir[0]*.32,y+9/16+.04,z+.5-dir[2]*.32);Avatar.root.rotation.set(Math.PI/2,Math.atan2(dir[0],dir[2]),0,'YXZ');
    for(const limb of [...Avatar.arms,...Avatar.legs])limb.rotation.set(0,0,0);Avatar.body.rotation.set(0,0,0);Avatar.head.rotation.set(0,0,0);
    if(!Settings.value.thirdPerson){
      Game.camera.position.lerpVectors(this.cameraStart,new THREE.Vector3(x+.5+dir[0]*1.05,y+.93,z+.5+dir[2]*1.05),a);
      Game.camera.rotation.set(lerp(this.cameraRotation.x,-.16,a),this.cameraRotation.y+Motion.delta(this.cameraRotation.y,Math.atan2(-dir[0],-dir[2]))*a,Avatar.reducedMotion?0:-.12*a);
    }
    if(sleep&&t>3.7&&!Avatar.reducedMotion&&!Settings.value.thirdPerson){const wake=smoothstep(3.7,5.2,t);Game.camera.position.lerp(new THREE.Vector3(this.exitPosition[0],this.exitPosition[1]+1.62,this.exitPosition[2]),wake);Game.camera.rotation.z*=1-wake;}
    if(sleep&&t>=2.8&&!this.midpoint){const safe=this.exit(x,y,z);if(!safe){this.cancel('Wake-up space is blocked');return;}this.exitPosition=safe;Sky.time=1000;Sky.day++;Weather.raining=false;WorldAtmosphere.thunder=false;player.health=Math.min(player.maxHealth,player.health+4);player.air=300;this.midpoint=true;}
    if(sleep&&t>=5.2){this.cancel();player.spawn=[player.x,player.y,player.z];WorldAtmosphere.spawn(player.x,player.y,player.z);HUD.message('Good morning · spawn set');}
  },
  cancel(message){
    this.closeChoice();const was=this.active;this.active=false;this.elapsed=0;if(this.overlay)this.overlay.style.display='none';if(Game.camera)Game.camera.rotation.z=0;
    if(was){
      if(!player.dead&&this.dimension===VoxelRuntime.dimensions.active){const position=this.exit(...this.bed)||this.exitPosition;[player.x,player.y,player.z]=position;player.yaw=this.entry[3];player.pitch=this.entry[4];}
      player.h=1.8;player.eyeHeight=1.62;player.lowPose=false;player.vx=player.vy=player.vz=0;player.fallStart=player.y;
      Input.reset();if(message)HUD.message(message);
    }
  }
};
