/* Native navigation and waterways. Existing runtime objects own boat/life saves,
   dimensions, raycasts, lifecycle and disposal. No extra worker/render pipeline. */
const Survey = {
  busy:false, serial:0, icons:new Map(), lastClock:-1, elapsed:0,
  coordinates(){return [player.x,player.y,player.z].map(v=>Math.floor(v)).join(' ');},
  timeText(){return Sky.clockString()+' · '+Math.floor(Sky.time)+' ticks · '+(Sky.time>=13000&&Sky.time<23000?'Night':'Day');},
  sync(){if(BuiltinPacks.initialized)BuiltinPacks.update(1);},
  async copy(){
    if(!Game.running||!Game.ready){HUD.message('Start a world to copy coordinates.');return;}
    const text=this.coordinates();try{if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');await navigator.clipboard.writeText(text);HUD.message('Coordinates copied.');}
    catch{const el=document.createElement('textarea');el.id='coordinate-copy-fallback';el.value=text;el.setAttribute('aria-label','Coordinates to copy');document.body.append(el);el.focus();el.select();let copied=false;try{copied=document.execCommand('copy');}catch{}if(copied)el.remove();else{HUD.message('Coordinates selected — use browser Copy.');el.addEventListener('blur',()=>queueMicrotask(()=>el.remove()),{once:true});}}
  },
  parse(tokens){
    if(tokens.length!==3)throw Error('Use /tp x y z, /tp ~ ~ ~, or /tp structure <name>.');
    const values=tokens.map((s,i)=>{if(!/^(?:~(?:[+-]?(?:\d+(?:\.\d*)?|\.\d+))?|[+-]?(?:\d+(?:\.\d*)?|\.\d+))$/.test(s))throw Error('Coordinates must be numbers or ~ offsets.');return s[0]==='~'?[player.x,player.y,player.z][i]+Number(s.slice(1)||0):Number(s);});
    if(!values.every(Number.isFinite)||Math.abs(values[0])>523900||Math.abs(values[2])>523900||values[1]<1||values[1]>125)throw Error('Teleport bounds: X/Z ±523900; Y 1–125.');return values;
  },
  structureNames(){return [...new Set(['life_town','bandit_outpost','dungeon','mineshaft',...Structures.kinds])];},
  candidates(kind){
    if(VoxelRuntime.dimensions.active!=='engine:overworld')throw Error('Native structure search is available in the overworld.');
    if(Game.worldInfo.rules?.structures===false)throw Error('Structure generation is disabled in this world.');
    if(['life_town','bandit_outpost'].includes(kind)){const s=LifeSites.locate(kind);return s?[{kind,x:s.x,y:s.y,z:s.z,large:true,life:s.id}]:[];}
    if(['dungeon','mineshaft'].includes(kind)){const s=DungeonWorld.locate(kind);return s?[{kind,x:s.entrance.x,y:s.entrance.y,z:s.entrance.z,large:true}]:[];}
    if(!Structures.kinds.includes(kind))throw Error('Unknown structure. Use /structures for names.');
    const rx=Math.floor(player.x/192),rz=Math.floor(player.z/192),found=[];
    // One seeded candidate per region; never scan/generate every chunk.
    for(let a=-14;a<=14;a++)for(let b=-14;b<=14;b++){
      const r=new Rand(hashString(Terrain.seed+':discovery:'+(rx+a)+':'+(rz+b))),cx=(rx+a)*12+2+r.int(8),cz=(rz+b)*12+2+r.int(8),site=Structures.candidate(Terrain.seed,cx,cz);if(!site)continue;
      const x=cx*16+8,z=cz*16+8,s=Terrain.sample(x,z),wet=s.h<SEA_LEVEL-5;
      const actual=wet?'shipwreck':site.kind==='shipwreck'?'abandoned_house':site.kind;
      if(actual!==kind||!wet&&(s.h<SEA_LEVEL||s.h>110||!Structures.biomeAllows(actual,s.biome)))continue;
      const points=[[-6,-6],[6,-6],[-6,6],[6,6],[0,0]].map(([dx,dz])=>Terrain.sample(x+dx,z+dz));
      if(Math.max(...points.map(p=>p.h))-Math.min(...points.map(p=>p.h))>(wet?4:3))continue;
      const large=DungeonWorld.forChunk(cx,cz);if(large&&DungeonWorld.plan(large).chunks.has(chunkKey(cx,cz)))continue;
      found.push({kind:actual,x,y:wet?SEA_LEVEL+1:s.h+1,z,cx,cz});
    }
    return found.sort((a,b)=>Math.hypot(a.x-player.x,a.z-player.z)-Math.hypot(b.x-player.x,b.z-player.z)).slice(0,8);
  },
  locate(kind){const s=this.candidates(kind)[0];return s?kind+' site: '+s.x+' / '+s.y+' / '+s.z+'. Use /tp structure '+kind+'. Saved/edited terrain can differ; teleport verifies the generated site.':'No suitable '+kind+' candidate within this bounded search.';},
  safe(x,y,z,ground=false){
    if(!world.isLoaded(floor(x),floor(z)))return false;
    const p={x,y,z,w:.3,h:1.8};if(Physics.intersects(p))return false;
    for(const dy of [0,.9,1.7])if([B.lava,B.fire,B.cactus].includes(world.getBlock(floor(x),floor(y+dy),floor(z))))return false;
    if(ground){const below=world.getDef(floor(x),floor(y-.05),floor(z));return below.solid&&![B.cactus,B.spike_trap].includes(below.id)||below.id===B.water&&!Physics.inFluid(x,y+1.6,z,B.water);}
    return true;
  },
  async warm(x,z,token,epoch){
    const cx=floor(x)>>4,cz=floor(z)>>4;
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
      if(token!==this.serial||world.epoch!==epoch||!Game.running)throw Error('Teleport cancelled by world change.');
      const k=chunkKey(cx+dx,cz+dz);let c=world.getChunk(cx+dx,cz+dz);
      if(!c){const saved=world.stored.get(k);if(!saved&&VoxelRuntime.dimensions.active!=='engine:overworld')throw Error('Explore/load this destination first in a custom dimension.');if(saved){c=world.deserializeChunk(saved);world.stored.delete(k);c.state=CH_GENERATED;}else c=new Chunk(cx+dx,cz+dz);world.chunks.set(k,c);}
      if(c.state<CH_GENERATED){if(VoxelRuntime.dimensions.active!=='engine:overworld')throw Error('Explore/load this destination first in a custom dimension.');WorkerIntegration.cancelChunk(c);Terrain.generateChunk(c);}
      await new Promise(r=>setTimeout(r,0));
    }
    world.lastChunk=null;
  },
  teleport(destination,structure=false){
    if(this.busy)throw Error('A teleport is already preparing.');
    const options=structure?this.candidates(destination):[{x:destination[0],y:destination[1],z:destination[2]}];if(!options.length)throw Error('No suitable structure found in this search.');
    this.busy=true;const token=++this.serial,epoch=world.epoch;
    this.pending=(async()=>{
      try{
        let landing=null;
        for(const s of options){
          await this.warm(s.x,s.z,token,epoch);
          if(s.life&&world.getTile(floor(s.x)-2,floor(s.y),floor(s.z)-3)?.lifeSite!==s.life&&!LifeTowns.towns.has(s.life))continue;
          if(structure&&!s.large&&world.getChunk(s.cx,s.cz)?.discovery?.kind!==s.kind)continue;
          if(!structure){if(!this.safe(s.x,s.y,s.z))throw Error('Destination is blocked or hazardous. Nothing was moved.');landing=[s.x,s.y,s.z];}
          else for(let radius=0;radius<=10&&!landing;radius++)for(let i=0;i<(radius?16:1)&&!landing;i++){
            const x=floor(s.x+Math.cos(i*Math.PI/8)*radius)+.5,z=floor(s.z+Math.sin(i*Math.PI/8)*radius)+.5;
            for(const y of [s.y,world.getHeight(floor(x),floor(z))])if(y>=1&&y<=125&&this.safe(x,y,z,true)){landing=[x,y,z];break;}
          }
          if(landing)break;
        }
        if(!landing)throw Error('No intact structure with a safe landing found. Try from another region or fresh terrain.');
        if(token!==this.serial||epoch!==world.epoch)throw Error('Teleport cancelled.');
        Watercraft.leave(false);RagerMount.leave(false);Fishing.cancel();Input.reset();Object.assign(player,{x:landing[0],y:landing[1],z:landing[2],vx:0,vy:0,vz:0,fallStart:landing[1],visualStep:0,onGround:false,inWater:false,headInWater:false});Avatar.resetMotion();ChunkManager.needsScan=true;
        this.sync();HUD.message('Teleported to '+landing.map(v=>v.toFixed(1)).join(' / '));Chat.add('system','Teleport complete: '+this.coordinates()+'.');return true;
      }catch(e){if(token===this.serial&&epoch===world.epoch){HUD.message(e.message);Chat.add('error',e.message);}return false;}
      finally{if(token===this.serial){
        this.busy=false;ChunkManager.needsScan=true;
        // Failed searches must not accumulate remote resident chunks while the
        // chat/menu keeps ordinary streaming paused. Preserve edits as usual.
        const cx=floor(player.x)>>4,cz=floor(player.z)>>4,keep=ChunkManager.detailDistance()+4;
        for(const c of [...world.chunks.values()])if(Math.max(Math.abs(c.cx-cx),Math.abs(c.cz-cz))>keep){ChunkManager.disposeMesh(c);if(c.modified)world.stored.set(c.key,world.serializeChunk(c));world.chunks.delete(c.key);if(world.lastChunk===c)world.lastChunk=null;}
      }}
    })();return 'Preparing '+(structure?destination+' structure':'destination')+'…';
  },
  drawClock(ctx,size){
    const phase=((Sky.time%DAY_LENGTH)+DAY_LENGTH)%DAY_LENGTH/DAY_LENGTH,night=phase>=13/24&&phase<23/24;
    ctx.clearRect(0,0,size,size);ctx.save();ctx.scale(size/48,size/48);ctx.fillStyle='#312f29';ctx.fillRect(7,2,34,44);ctx.fillRect(2,7,44,34);ctx.fillStyle='#b79d58';ctx.fillRect(7,4,34,40);ctx.fillRect(4,7,40,34);
    ctx.fillStyle=night?'#182c49':'#709eae';ctx.fillRect(9,9,30,30);ctx.fillStyle=night?'#e5e9cc':'#ffe19a';
    const angle=phase*Math.PI*2-Math.PI,px=24+Math.cos(angle)*9,py=24+Math.sin(angle)*9;ctx.fillRect(Math.round(px-4),Math.round(py-4),8,8);
    if(night){ctx.fillStyle='#182c49';ctx.fillRect(Math.round(px),Math.round(py-5),5,6);ctx.fillStyle='#b1c3c9';for(const [x,y]of [[12,12],[33,15],[19,18]])ctx.fillRect(x,y,2,2);}
    ctx.fillStyle='#60774c';ctx.fillRect(9,33,30,6);ctx.fillStyle='#ece3bb';ctx.fillRect(23,23,2,12);ctx.translate(24,24);ctx.rotate(phase*Math.PI*2);ctx.fillStyle='#312f29';ctx.fillRect(-1,-12,2,13);ctx.restore();
  },
  clockIcon(){const frame=Math.floor(Sky.time/750)%32;if(!this.icons.has(frame)){const c=document.createElement('canvas');c.width=c.height=48;this.drawClock(c.getContext('2d'),48);this.icons.set(frame,c.toDataURL());}return this.icons.get(frame);},
  clockRig(mesh){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=48;const texture=new THREE.CanvasTexture(canvas);texture.magFilter=texture.minFilter=THREE.NearestFilter;
    const face=new THREE.Mesh(new THREE.PlaneGeometry(.26,.26),new THREE.MeshLambertMaterial({map:texture,transparent:true}));face.position.set(0,.22,.046);mesh.add(face);mesh.userData.clockRig={canvas,texture,face,frame:-1};
  },
  disposeRig(mesh){const r=mesh.userData.clockRig;if(r){r.texture.dispose();Resources.disposeTree(r.face);delete mesh.userData.clockRig;}},
  update(dt){
    this.elapsed+=dt;if(this.elapsed<.2)return;this.elapsed=0;
    if(!$('settings').classList.contains('hidden'))this.sync();
    const frame=Math.floor(Sky.time/750)%32;
    for(const mesh of [Avatar.firstItem,Avatar.thirdItem,Avatar.firstOffItem,Avatar.thirdOffItem]){const r=mesh?.userData.clockRig;if(r)ActorLighting.sample(r.face,player.x,player.y+player.eyeHeight,player.z);if(r&&r.frame!==frame){r.frame=frame;this.drawClock(r.canvas.getContext('2d'),48);r.texture.needsUpdate=true;}}
    for(const img of document.querySelectorAll('[data-live-clock="true"] img'))img.src=this.clockIcon();
    const held=Game.running&&Game.ready&&!Game.paused&&!Screens.isOpen()&&[Player.held('main'),Player.held('off')].some(s=>s?.name==='clock');$('clock-readout').hidden=!held;$('clock-readout').textContent=held?this.timeText():'';
  }
};

const WaterModels = {
  // One material/draw for many cuboids; no new geometry-merging dependency.
  boxes(parts){
    const pos=[],normal=[],colors=[],indices=[];let offset=0;
    for(const [x,y,z,w,h,d,color]of parts){const g=new THREE.BoxGeometry(w,h,d),p=g.attributes.position,n=g.attributes.normal,c=new THREE.Color(color);
      for(let i=0;i<p.count;i++){pos.push(p.getX(i)+x,p.getY(i)+y,p.getZ(i)+z);normal.push(n.getX(i),n.getY(i),n.getZ(i));colors.push(c.r,c.g,c.b);}for(const i of g.index.array)indices.push(offset+i);offset+=p.count;g.dispose();}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeBoundingSphere();return new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true}));
  },
  item(item,sky,light,b){
    if(!['air_canister','cinder_lantern','clock','fishing_rod',...WaterwayContent.woods.map(w=>w+'_boat')].includes(item?.name))return null;
    const cl=Array.from({length:4},()=>[sky,light,3]);const box=(x0,y0,z0,x1,y1,z1,texture)=>{for(let f=0;f<6;f++)Mesher.emitFace(b,f,x0,y0,z0,x1,y1,z1,Atlas.index(texture),cl,WHITE_RGB,FACE_SHADE[f],null,false);};
    if(item.name==='air_canister'||item.name==='cinder_lantern'){
      if(item.name==='air_canister'){
        box(-.10,-.18,-.09,.10,.18,.09,'diamond_block');
        for(const y of [-.18,-.03,.15])box(-.112,y,-.102,.112,y+.035,.102,'iron_block');
        box(-.035,.18,-.035,.035,.25,.035,'iron_block');box(-.07,.24,-.025,.07,.27,.025,'gold_block');
      }else{
        // Open cage exposes a warm core from EVERY side, including the held
        // model's rear face; a solid iron box hid the light-bearing center.
        box(-.075,-.13,-.075,.075,.13,.075,'glowstone');
        for(const y of [-.18,.14])box(-.12,y,-.12,.12,y+.04,.12,'iron_block');
        for(const x of [-.11,.085])for(const z of [-.11,.085])box(x,-.14,z,x+.025,.14,z+.025,'iron_block');
        box(-.065,.18,-.02,-.04,.27,.02,'iron_block');box(.04,.18,-.02,.065,.27,.02,'iron_block');box(-.065,.25,-.02,.065,.275,.02,'iron_block');
      }
      const g=b.toGeometry();g.userData.waterwayItem=true;return g;
    }
    if(item.name==='fishing_rod'){
      box(-.018,-.06,-.02,.018,.55,.02,'oak_log');box(-.012,.55,-.012,.012,.75,.012,'birch_planks');box(-.04,.03,-.055,.04,.10,.035,'iron_block');box(-.025,.045,-.075,.025,.085,-.055,'spruce_planks');
      box(.008,.30,.04,.014,.75,.046,'white_wool');box(-.01,.29,.028,.03,.33,.062,'red_wool');
    }else if(item.name==='clock'){box(-.15,.06,-.035,.15,.38,.035,'gold_block');box(-.13,.08,.035,.13,.36,.044,'clock');}
    else{const tex=item.name.replace('_boat','_planks');box(-.19,0,-.12,.19,.04,.12,tex);box(-.21,.04,-.14,-.17,.13,.14,tex);box(.17,.04,-.14,.21,.13,.14,tex);box(-.17,.04,-.14,.17,.13,-.10,tex);box(-.17,.04,.10,.17,.13,.14,tex);}
    const g=b.toGeometry();g.userData.waterwayItem=true;return g;
  },
  boat(wood){
    const color={oak:'#aa804f',birch:'#d8c791',spruce:'#71543d'}[wood],g=new THREE.Group();
    g.add(this.boxes([[0,.07,0,1.35,.14,1.8,color],[-.67,.27,0,.13,.4,1.8,color],[.67,.27,0,.13,.4,1.8,color],[0,.27,-.87,1.22,.4,.13,color],[0,.27,.87,1.22,.4,.13,color],[0,.24,.34,1.2,.1,.24,'#b6a077']]));
    const oars=[];for(const sign of [-1,1]){const pivot=new THREE.Group();pivot.position.set(sign*.69,.34,0);const oar=this.boxes([[sign*.32,0,.10,.7,.045,.055,'#b89a67'],[sign*.66,0,.10,.20,.065,.30,'#c5a875']]);pivot.add(oar);g.add(pivot);oars.push(pivot);}g.userData.oars=oars;return g;
  }
};

const Watercraft = {
  riding:null,
  list(){return [...VoxelRuntime.objects.records.keys()].filter(o=>o instanceof NativeBoat);},
  surface(x,z,near){for(let y=Math.min(126,Math.ceil(near+3));y>=Math.max(0,Math.floor(near-4));y--)if(world.getBlock(floor(x),y,floor(z))===B.water&&world.getBlock(floor(x),y+1,floor(z))===AIR)return y+.875;return null;},
  place(wood,t){
    if(!t||world.getBlock(t.x,t.y,t.z)!==B.water){HUD.message('Aim at open water to launch a boat.');return true;}
    if(this.list().length>=12){HUD.message('Boat limit reached (12 per active dimension). Recover an unused boat.');return true;}
    const x=t.x+.5,z=t.z+.5,surface=this.surface(x,z,t.y);if(surface===null||Physics.intersects({x,y:surface+.05,z,w:.8,h:.8})||this.list().some(b=>Math.hypot(b.x-x,b.z-z)<2)){HUD.message('The boat needs a clear patch of open water.');return true;}
    const boat=VoxelRuntime.objects.spawn('engine:Boat',{x,y:surface-.16,z,wood,yaw:player.yaw});Inventory.consumeHeld();HUD.message('Boat launched. Aim at it and Use to board; Sneak to leave.');return !!boat;
  },
  mount(b){if(Survey.busy||this.riding||Math.hypot(b.x-player.x,b.y-player.y,b.z-player.z)>5)return;if(this.surface(b.x,b.z,b.y)===null){HUD.message('This boat is beached. Recover it and launch on water.');return;}if(Physics.intersects({x:b.x,y:b.y+.55,z:b.z,w:.3,h:1.8})){HUD.message('Not enough headroom to board.');return;}Fishing.cancel();this.riding=b;b.speed=0;HUD.message('Paddle with movement controls. Sneak / touch Sneak to dismount.');},
  leave(safe=true){const b=this.riding;if(!b)return true;if(safe){let p=null;for(let i=0;i<12&&!p;i++){const a=i*Math.PI/6,x=b.x+Math.cos(a)*2,z=b.z+Math.sin(a)*2,y=Math.max(b.y+.5,world.getHeight(floor(x),floor(z)));if(y<126&&Survey.safe(x,y,z))p=[x,y,z];}if(!p){HUD.message('No clear space to dismount. Move away from the obstruction.');return false;}[player.x,player.y,player.z]=p;player.fallStart=player.y;}this.riding=null;b.throttle=0;player.vx=player.vy=player.vz=0;return true;},
  drive(dt,mx,mz){const b=this.riding;if(!b)return false;if(!VoxelRuntime.objects.records.has(b)||player.dead){this.leave(false);return false;}if(player.sneaking){this.leave();return !!this.riding;}b.throttle=Input.active()?clamp(mz,-.5,1):0;b.steer=Input.active()?mx:0;b.targetYaw=player.yaw;player.flying=player.swimming=player.lowPose=player.sprinting=false;player.h=1.8;player.eyeHeight=.95;player.inWater=player.headInWater=player.inLava=false;player.vx=player.vy=player.vz=0;player.fallStart=player.y;return true;}
};
class NativeBoat extends RuntimeEntity {
  constructor(data={}){super();this.restore(data);this.w=.8;this.h=.5;this.stepHeight=0;this.solid=false;this.speed=0;this.throttle=0;this.steer=0;this.phase=0;this.mesh=WaterModels.boat(this.wood);}
  restore(d){for(const key of ['x','y','z']){if(d[key]!==undefined&&(!Number.isFinite(d[key])||Math.abs(d[key])>(key==='y'?1000000:523950)))throw Error('Invalid saved boat position');this[key]=d[key]??this[key];}if(d.wood!==undefined&&!WaterwayContent.woods.includes(d.wood))throw Error('Invalid boat wood');if(d.yaw!==undefined&&!Number.isFinite(d.yaw))throw Error('Invalid boat heading');this.wood=d.wood||'oak';this.yaw=d.yaw||0;this.health=Number.isInteger(d.health)&&d.health>0&&d.health<=6?d.health:6;}
  serialize(){return {...super.serialize(),wood:this.wood,yaw:this.yaw,health:this.health};}
  update(dt){
    if(!Game.running||Game.paused)return;dt=Math.min(dt,.05);if(!world.isLoaded(floor(this.x),floor(this.z)))return;
    if(Watercraft.riding===this&&player.dead)Watercraft.leave(false);
    const rider=Watercraft.riding===this,surface=Watercraft.surface(this.x,this.z,this.y),old=[this.x,this.y,this.z];
    if(rider&&!Input.active())this.throttle=0;
    if(rider)this.yaw=Motion.angle(this.yaw,(this.targetYaw??this.yaw)-this.steer*.65,3,dt);
    this.speed=Motion.damp(this.speed,surface!==null?this.throttle*5:0,2.5,dt);
    if(surface!==null){this.vy=0;const dy=clamp(surface-.16-this.y,-2*dt,2*dt);Physics.move(this,-Math.sin(this.yaw)*this.speed*dt,dy,-Math.cos(this.yaw)*this.speed*dt);}
    else{this.speed*=Math.exp(-5*dt);Physics.move(this,0,Physics.gravityStep(this,dt),0);}
    if(rider&&Physics.intersects({x:this.x,y:this.y+.55,z:this.z,w:.3,h:1.8})){[this.x,this.y,this.z]=old;this.speed=0;}
    if(rider){Object.assign(player,{x:this.x,y:this.y+.55,z:this.z,vx:0,vy:0,vz:0,fallStart:this.y+.55,onGround:true,inWater:false,headInWater:false});}
    if(this.y< -5){if(rider)Watercraft.leave(false);VoxelRuntime.objects.destroy(this);}
    this.phase+=Math.abs(this.speed)*dt*3;this.mesh.rotation.y=this.yaw;for(const [i,oar]of this.mesh.userData.oars.entries()){oar.rotation.y=Math.sin(this.phase)*(rider?.6:.03)*(i?1:-1);oar.rotation.z=(i?1:-1)*(.15+Math.cos(this.phase)*Math.abs(this.speed)*.025);}ActorLighting.sample(this.mesh,this.x,this.y+.4,this.z);
  }
  interact({action}){if(action==='use'){if(player.sneaking&&!Watercraft.riding)this.recover();else Watercraft.mount(this);}if(action==='attack'&&Watercraft.riding!==this){this.health-=2;if(this.health<=0)this.recover();}}
  recover(){Entities.spawnItem(this.x,this.y+.5,this.z,{name:this.wood+'_boat',count:1});VoxelRuntime.objects.destroy(this);}
  onDestroy(){if(Watercraft.riding===this)Watercraft.leave(false);}
}

const Fishing = {
  state:null,draw:null,charge:0,latch:false,castPulse:0,
  held(control){return control==='off'?!!Input.keys.KeyV:!!Input.buttons[2];},
  validWater(x,y,z){if(world.getBlock(x,y,z)!==B.water||world.getBlock(x,y+1,z)!==AIR)return false;let water=0;for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)if(world.getBlock(x+dx,y,z+dz)===B.water&&world.getBlock(x+dx,y-1,z+dz)===B.water)water++;return water>=6;},
  use(){
    if(this.latch)return true;this.latch=true;
    if(this.state){if(this.state.phase==='bite'){this.state.phase='reel';this.state.timer=0;this.state.progress=.15;this.state.needle=.5;this.state.tension=.15;HUD.message('Keep the white marker inside the moving green zone. Hold Use to pull; release to ease.');}else if(this.state.phase==='wait'){this.finish(false,'Line reeled in too soon.');}return true;}
    if(this.draw||!Input.active()||Survey.busy)return true;
    const control=Input.keys.KeyV?'off':'main';
    if(Player.held()?.name!=='fishing_rod'||!this.held(control))return true;
    this.draw={stack:Player.held(),hand:Player.useHand||'main',control,seconds:0};this.charge=0;return true;
  },
  release(){
    const d=this.draw,power=this.charge;this.draw=null;this.charge=0;Player.fovTarget=Settings.value.fov;
    if(!d||power<.12)return; // Accidental taps do not spend durability.
    const eye=Player.eye(),dir=Player.lookDir(),speed=8+14*power;
    const s={phase:'flight',timer:0,wait:4+rng.next()*6,x:eye[0],y:eye[1]-.15,z:eye[2],stack:d.stack,hand:d.hand,control:d.control,chance:rng.next(),motion:rng.next()*6.28,vx:dir[0]*speed,vy:dir[1]*speed+1.5*power,vz:dir[2]*speed};
    s.bobber=WaterModels.boxes([[0,0,0,.10,.13,.10,'#d16b48'],[0,.085,0,.06,.04,.06,'#eee1b4']]);s.bobber.position.set(s.x,s.y,s.z);Game.scene.add(s.bobber);
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3));s.line=new THREE.Line(geometry,new THREE.LineBasicMaterial({color:'#d8d8bf',transparent:true,opacity:.8}));s.line.frustumCulled=false;Game.scene.add(s.line);this.state=s;this.castPulse=1;
  },
  cancel(){if(this.draw)Player.fovTarget=Settings.value.fov;this.draw=null;this.charge=0;this.castPulse=0;if(this.state){Resources.disposeTree(this.state.bobber);Resources.disposeTree(this.state.line);}this.state=null;if($('fishing-panel'))$('fishing-panel').hidden=true;},
  finish(success,message){const s=this.state;if(!s)return;
    if(success){const item=this.roll(s.chance);const left=Inventory.addToPlayer({name:item,count:1});if(left)Entities.spawnItem(player.x,player.y+1,player.z,{name:item,count:left});HUD.message((item==='raw_fish'?'Caught a fish! ':'Rare treasure! ')+Items.get(item).displayName);Events.emit('fishingCatch',{item,treasure:item!=='raw_fish'});}
    else if(message)HUD.message(message);
    if(Player.held(s.hand)===s.stack)Player.withHand(s.hand,()=>Inventory.damageHeldTool());this.cancel();
  },
  roll(value){return value<.01?'diamond':value<.02?'emerald':value<.035?'gold_ingot':value<.05?'book':'raw_fish';},
  update(dt){
    dt=Math.min(dt,.1);this.castPulse=Math.max(0,this.castPulse-dt*4);
    if(!Input.buttons[2]&&!Input.keys.KeyV)this.latch=false;
    const d=this.draw;
    if(d){
      if(!Game.running||player.dead||Survey.busy||!Input.active()||Player.held(d.hand)!==d.stack||(this.held(d.control==='off'?'main':'off'))){this.cancel();return;}
      if(!this.held(d.control))this.release();
      else{d.seconds=Math.min(1.1,d.seconds+dt);this.charge=d.seconds/1.1;player.sprinting=false;Player.fovTarget=Settings.value.fov-this.charge*12;
        $('fishing-panel').hidden=false;$('fishing-label').textContent='Hold Use to charge · release to cast';$('fishing-track').hidden=true;$('fishing-progress').textContent='Cast power '+Math.round(this.charge*100)+'%';return;}
    }
    const s=this.state;if(!s){$('fishing-panel').hidden=true;return;}
    if(!Game.running||player.dead||Survey.busy||!Input.active()||Player.held(s.hand)!==s.stack||Math.hypot(player.x-s.x,player.y-s.y,player.z-s.z)>32){this.cancel();return;}
    const held=this.held(s.control);s.timer+=dt;
    if(s.phase==='flight'){
      // Sweep short ballistic segments so a fast float cannot tunnel through a
      // bank, wall or thin water surface at low frame rates.
      for(let remaining=dt;remaining>1e-6&&s.phase==='flight';){
        const step=Math.min(remaining,1/120);remaining-=step;
        const dx=s.vx*step,dy=s.vy*step-6*step*step,dz=s.vz*step,len=Math.hypot(dx,dy,dz);
        const hit=len?Interaction.raycast(s.x,s.y,s.z,dx/len,dy/len,dz/len,len,true):null;s.vy-=12*step;
        if(hit){
          if(this.validWater(hit.x,hit.y,hit.z)){Object.assign(s,{x:hit.x+.5,y:hit.y+.87,z:hit.z+.5,phase:'wait',timer:0});}
          else{this.finish(false,'The float hit land — aim into deep open water.');return;}
        }else{s.x+=dx;s.y+=dy;s.z+=dz;}
      }
      if(s.phase==='flight'&&(s.timer>4||s.y<1)){this.finish(false,'The cast fell short of open water.');return;}
    }else if(!this.validWater(floor(s.x),floor(s.y),floor(s.z))){this.finish(false,'The fishing spot is no longer open water.');return;}
    if(s.phase==='wait'&&s.timer>=s.wait){s.phase='bite';s.timer=0;HUD.message('Bite! Tap Use to hook it.');}
    else if(s.phase==='bite'&&s.timer>1.6){this.finish(false,'The fish slipped away.');return;}
    if(s.phase==='reel'){
      s.target=.5+Math.sin(s.timer*1.8+s.motion)*.27;
      s.needle=clamp(s.needle+(held?.55:-.40)*dt,.03,.97);
      const inside=Math.abs(s.needle-s.target)<.17;
      s.progress=clamp(s.progress+(inside?.32:-.055)*dt,0,1);s.tension=clamp(s.tension+(inside?-.24:.31)*dt,0,1);
      if(s.progress>=1){this.finish(true);return;}if(s.tension>=1||s.timer>18){this.finish(false,'The fish escaped — keep the marker in the green zone next time.');return;}
    }
    s.bobber.position.set(s.x,s.y+(s.phase==='flight'?0:s.phase==='bite'?-.1:Math.sin(s.timer*4)*.025),s.z);ActorLighting.sample(s.bobber,s.x,s.y,s.z);
    const a=s.line.geometry.attributes.position,eye=Player.eye();a.setXYZ(0,eye[0],eye[1]-.3,eye[2]);a.setXYZ(1,s.x,s.bobber.position.y,s.z);a.needsUpdate=true;
    $('fishing-panel').hidden=false;$('fishing-label').textContent=s.phase==='flight'?'Casting…':s.phase==='wait'?'Watching the float…':s.phase==='bite'?'BITE — tap Use!':'Hold Use to pull · release to ease';
    $('fishing-track').hidden=s.phase!=='reel';$('fishing-zone').style.left=((s.target??.5)-.17)*100+'%';$('fishing-needle').style.left=(s.needle??.5)*100+'%';$('fishing-progress').textContent=s.phase==='reel'?'Catch '+Math.round(s.progress*100)+'% · Tension '+Math.round(s.tension*100)+'%':s.phase==='flight'?'Float in flight':'Open water · '+(s.phase==='bite'?'Hook now':'wait for a bite');
  }
};

const AquaticLife = {
  species:['fish','turtle','crab','jellyfish'],colors:['#b6c6bc','#d38360','#e0ba69','#76b9bf','#676f9c','#b48cba','#84a577','#c2b689'],elapsed:0,
  list(){return [...VoxelRuntime.objects.records.keys()].filter(o=>o instanceof NativeAquatic);},
  update(dt){
    if(!Game.running||!Game.ready||Game.paused||VoxelRuntime.dimensions.active!=='engine:overworld')return;this.elapsed+=dt;if(this.elapsed<2)return;this.elapsed=0;
    const list=this.list();for(const o of list)if(Math.hypot(o.x-player.x,o.z-player.z)>100)VoxelRuntime.objects.destroy(o);
    if(this.list().length>=18||VoxelRuntime.objects.records.size>=200)return;
    for(let tries=0;tries<8;tries++){
      const x=floor(player.x)+rng.irange(-28,28),z=floor(player.z)+rng.irange(-28,28),c=world.chunkAt(x,z);if(!c||c.state<CH_LIT)continue;
      const top=Math.min(124,world.getHeight(x,z)-1);
      // Read the actual water column: terrain estimates ignore player edits,
      // and a twelve-block fallback pins every deep diver's wildlife overhead.
      const bottom=Math.max(top-128,DeepOcean.enabled()?Math.min(1,Terrain.heightAt(x,z)):1);
      let floorY=top;while(floorY>bottom&&world.getBlock(x,floorY-1,z)===B.water)floorY--;
      const openBelow=world.getBlock(x,floorY-1,z)===B.water,minSwimY=openBelow?DeepOcean.MIN_Y+1:floorY+.5;
      const roll=rng.next(),species=roll<.70?'fish':roll<.82?'turtle':roll<.92?'jellyfish':'crab';
      let depth;if(species==='crab'){if(!world.isSolid(x,floorY-1,z))continue;depth=floorY+.02;}
      else if(player.headInWater)depth=clamp(player.y+rng.range(-7,7),minSwimY,top-.9);
      else depth=top-1-rng.next()*Math.max(1,Math.min(10,top-floorY-1));
      if(depth>top-.4||!world.isLoaded(x,z)||world.getBlock(x,floor(depth),z)!==B.water)continue;
      const o=VoxelRuntime.objects.spawn('engine:Aquatic',{x:x+.5,y:depth,z:z+.5,species,variant:rng.int(8),yaw:rng.next()*Math.PI*2});
      if(!o.clearWater(o.x,o.y,o.z)){VoxelRuntime.objects.destroy(o);continue;}break;
    }
  }
};
class NativeAquatic extends RuntimeEntity {
  constructor(data={}){
    super();this.restore(data);this.w=this.species==='turtle'?.65:this.species==='fish'?.53:this.species==='crab'?.42:.24;this.h=this.species==='jellyfish'?.75:.4;this.timer=0;this.stalled=0;this.turn=0;this.pitch=0;this.steerTimer=0;this.swimAge=0;this.phase=0;this.lightTimer=0;this.mesh=new THREE.Group();const color=AquaticLife.colors[this.variant];
    let body,tail;
    if(this.species==='fish'){
      const deep=this.variant%3===0?.38:.22,len=this.variant%2?.62:.78;
      body=[[0,.18,0,.19,deep,len,color],[0,.18,-len/2,.16,.18,.16,color],[-.101,.23,-len/2,.015,.045,.045,'#202f32'],[.101,.23,-len/2,.015,.045,.045,'#202f32'],[0,deep*.8+.1,0,.035,.14,.3,'#c6b899']];
      if(this.variant%2)body.push([0,.20,.05,.205,.07,.35,'#ece2c0']);
      tail=[[0,.18,.43,.035,.35,.19,color]];
    }else if(this.species==='turtle'){body=[[0,.20,0,.75,.30,.9,'#68734b'],[0,.36,0,.53,.10,.65,'#89905b'],[0,.16,-.57,.30,.23,.30,'#8c9f6b'],[-.16,.22,-.64,.04,.04,.05,'#222c27'],[.16,.22,-.64,.04,.04,.05,'#222c27']];tail=[[-.48,.09,-.25,.28,.07,.30,'#849565'],[.48,.09,-.25,.28,.07,.30,'#849565'],[-.45,.09,.29,.23,.07,.24,'#849565'],[.45,.09,.29,.23,.07,.24,'#849565']];}
    else if(this.species==='crab'){body=[[0,.13,0,.44,.20,.35,'#b27650'],[-.13,.28,-.15,.05,.16,.05,'#3f4234'],[.13,.28,-.15,.05,.16,.05,'#3f4234']];tail=[];for(const side of [-1,1])for(let i=0;i<3;i++)tail.push([side*.29,.09,-.13+i*.13,.24,.045,.045,'#c2885e']);tail.push([-.32,.15,-.30,.18,.13,.19,'#ce9870'],[.32,.15,-.30,.18,.13,.19,'#ce9870']);}
    else{body=[[0,.48,0,.45,.28,.45,'#a4b9c9'],[0,.66,0,.30,.10,.30,'#c2cdd4']];tail=[[-.13,.19,-.13,.035,.40,.035,'#8d9bb2'],[.13,.19,-.13,.035,.40,.035,'#8d9bb2'],[-.13,.19,.13,.035,.40,.035,'#8d9bb2'],[.13,.19,.13,.035,.40,.035,'#8d9bb2']];}
    this.body=WaterModels.boxes(body);this.mesh.add(this.body);this.tail=new THREE.Group();this.mesh.add(this.tail);this.appendages=[];
    // Actual articulated tail/flippers/tentacles, each rotating at its root.
    for(const [i,part]of tail.entries()){
      const pivot=new THREE.Group(),piece=part.slice();
      const center=this.species==='fish'?[0,.18,.34]:this.species==='turtle'?[part[0]*.7,part[1],part[2]]:this.species==='jellyfish'?[part[0],.4,part[2]]:[part[0]*.6,part[1],part[2]];
      pivot.position.set(...center);piece[0]-=center[0];piece[1]-=center[1];piece[2]-=center[2];pivot.add(WaterModels.boxes([piece]));this.tail.add(pivot);this.appendages.push(pivot);
    }

  }
  restore(d){for(const key of ['x','y','z']){if(d[key]!==undefined&&(!Number.isFinite(d[key])||Math.abs(d[key])>(key==='y'?1000000:523950)))throw Error('Invalid aquatic position');this[key]=d[key]??this[key];}if(d.species!==undefined&&!AquaticLife.species.includes(d.species)||d.variant!==undefined&&(!Number.isInteger(d.variant)||d.variant<0||d.variant>7)||d.yaw!==undefined&&!Number.isFinite(d.yaw))throw Error('Invalid aquatic variant');this.species=d.species||'fish';this.variant=d.variant??0;this.yaw=d.yaw||0;this.health=Number.isFinite(d.health)&&d.health>0&&d.health<=12?d.health:this.species==='turtle'?12:4;}
  serialize(){return {...super.serialize(),species:this.species,variant:this.variant,yaw:this.yaw,health:this.health};}
  clearWater(x,y,z){
    if(Physics.intersects({x,y,z,w:this.w,h:this.h}))return false;
    // Test the full occupied volume, not only the center: both banks and the
    // surface are real boundaries, and no unloaded column is a swim target.
    for(let xx=floor(x-this.w+.001);xx<=floor(x+this.w-.001);xx++)for(let zz=floor(z-this.w+.001);zz<=floor(z+this.w-.001);zz++){
      if(!world.isLoaded(xx,zz))return false;
      for(let yy=floor(y+.01);yy<=floor(y+this.h-.01);yy++)if(world.getBlock(xx,yy,zz)!==B.water||Math.min(y+this.h-.01,yy+1)>yy+Physics.fluidHeight(xx,yy,zz,B.water)+.001)return false;
    }
    return true;
  }
  recoverWater(){
    // Old saves/edits can leave a body straddling a bank or surface. A small,
    // bounded nudge into the nearest clear water avoids permanent spawn locks.
    for(const r of [.25,.5,1,1.5])for(const dy of [0,-1,1])for(const [dx,dz]of [[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){
      const x=this.x+dx*r,y=this.y+dy*r,z=this.z+dz*r;
      if(this.clearWater(x,y,z)){Object.assign(this,{x,y,z,vx:0,vy:0,vz:0,goal:null});return true;}
    }
    return false;
  }
  passage(x,y,z){
    // A clear endpoint behind a bank is not a reachable destination. Sample
    // the body along a bounded swept segment before committing to a heading.
    const dx=x-this.x,dy=y-this.y,dz=z-this.z,n=Math.max(1,Math.ceil(Math.hypot(dx,dy,dz)/.45));
    if(n>24)return false;for(let i=1;i<=n;i++){const t=i/n;if(!this.clearWater(this.x+dx*t,this.y+dy*t,this.z+dz*t))return false;}return true;
  }
  chooseGoal(){
    this.goal=null;this.timer=this.species==='fish'?7:this.species==='jellyfish'?19:13;this.steerTimer=0;
    if(this.species==='crab'){
      // Crabs really settle to the floor; swimmers must never inherit this.
      if(this.clearWater(this.x,this.y-.65,this.z)){this.goal={x:this.x,y:this.y-.65,z:this.z};return;}
      for(let i=0;i<14;i++){const a=rng.next()*Math.PI*2,r=.6+rng.next()*2,x=this.x+Math.sin(a)*r,z=this.z+Math.cos(a)*r;let y=floor(this.y)+1;for(let j=0;j<4&&world.getBlock(floor(x),floor(y-1),floor(z))===B.water;j++)y--;if(world.isSolid(floor(x),floor(y-1),floor(z))&&this.passage(x,y+.02,z)){this.goal={x,y:y+.02,z};return;}}
      return;
    }
    // Alternate substantial dives/ascents instead of accepting almost-flat
    // random goals forever near a surface. All 3 axes remain independent.
    const nearSurface=!this.clearWater(this.x,this.y+3,this.z);
    const dive=nearSurface||((this.excursion=(this.excursion||0)+1)%2===1)?-1:1;
    for(let i=0;i<20;i++){
      const a=rng.next()*Math.PI*2,r=1+rng.next()*3.5,x=this.x+Math.sin(a)*r,z=this.z+Math.cos(a)*r;
      const vertical=i<10?dive*(.9+rng.next()*2.4):rng.range(-2.8,2.8),y=this.y+vertical;
      if(this.passage(x,y,z)){this.goal={x,y,z};return;}
    }
    // Escape candidates include PURE vertical travel, essential in deep shafts
    // and narrow water lanes where every diagonal candidate hits a wall.
    for(const [dx,dy,dz]of [[0,-1,0],[0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]])if(this.passage(this.x+dx,this.y+dy,this.z+dz)){this.goal={x:this.x+dx,y:this.y+dy,z:this.z+dz};return;}
    this.timer=.5;
  }
  steer(g){
    const d=[g.x-this.x,g.y-this.y,g.z-this.z],len=Math.hypot(...d)||1;this.heading=d.map(v=>v/len);
    // Probe ahead, not just one tiny frame into the bank. Slide locally around
    // obstacles in 3D without discarding a valid dive because X was blocked.
    if(this.passage(this.x+this.heading[0]*.9,this.y+this.heading[1]*.9,this.z+this.heading[2]*.9))return;
    let best=-Infinity,heading=null;
    for(const [x,y,z]of [[0,-1,0],[0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],[1,-1,0],[-1,-1,0],[0,-1,1],[0,-1,-1],[1,1,0],[-1,1,0],[0,1,1],[0,1,-1]]){
      if(this.species==='crab'&&y>0)continue;const n=Math.hypot(x,y,z),h=[x/n,y/n,z/n];if(!this.passage(this.x+h[0]*.8,this.y+h[1]*.8,this.z+h[2]*.8))continue;
      const score=h[0]*this.heading[0]+h[1]*this.heading[1]+h[2]*this.heading[2]+(h[0]*this.vx+h[1]*this.vy+h[2]*this.vz)*.12;if(score>best){best=score;heading=h;}
    }
    this.heading=heading||[0,0,0];
  }
  animate(dt){
    const speed=Math.hypot(this.vx,this.vy,this.vz),reduced=Avatar.reducedMotion;
    this.phase+=dt*(this.species==='turtle'?2.8:this.species==='jellyfish'?2.4:4+speed*6);
    const amplitude=reduced?.35:1;
    for(const [i,p]of this.appendages.entries()){
      if(this.species==='fish')p.rotation.y=Math.sin(this.phase)*.55*amplitude;
      else if(this.species==='turtle'){p.rotation.z=Math.sin(this.phase+(i%2)*Math.PI)*.35*amplitude;p.rotation.y=Math.cos(this.phase+i)*.18*amplitude;}
      else if(this.species==='jellyfish'){p.rotation.z=Math.sin(this.phase+i*1.5)*.13*amplitude;p.rotation.x=Math.cos(this.phase+i)*.12*amplitude;}
      else p.rotation.y=Math.sin(this.phase+i*1.7)*.3*amplitude;
    }
    if(this.species==='jellyfish')this.body.scale.set(1+Math.sin(this.phase)*.07*amplitude,1-Math.sin(this.phase)*.08*amplitude,1+Math.sin(this.phase)*.07*amplitude);
    const horizontal=Math.hypot(this.vx,this.vz);if(horizontal>.035){const yaw=Math.atan2(-this.vx,-this.vz),old=this.yaw;this.yaw=Motion.angle(this.yaw,yaw,5,dt);this.turn=Motion.damp(this.turn,clamp(Motion.delta(old,yaw),-.5,.5)*speed,4,dt);}
    this.pitch=Motion.damp(this.pitch,this.species==='crab'?0:clamp(Math.atan2(this.vy,horizontal),-.85,.85),5,dt);
    this.mesh.rotation.set(this.pitch,this.yaw,this.species==='fish'?-this.turn*.28*amplitude:0,'YXZ');
    this.lightTimer-=dt;if(this.lightTimer<=0){this.lightTimer=.3;ActorLighting.sample(this.mesh,this.x,this.y+.3,this.z);}
  }
  update(dt){
    if(Game.paused||!world.isLoaded(floor(this.x),floor(this.z)))return;dt=clamp(dt,0,.05);this.timer-=dt;this.swimAge+=dt;
    const water=Physics.inFluid(this.x,this.y+.1,this.z,B.water);
    if(water){
      this.recoveryTimer=(this.recoveryTimer||0)-dt;
      if(!this.clearWater(this.x,this.y,this.z)&&this.recoveryTimer<=0){this.recoveryTimer=.5;this.recoverWater();}
      if(!this.goal||this.timer<=0||Math.hypot(this.goal.x-this.x,this.goal.y-this.y,this.goal.z-this.z)<.3)this.chooseGoal();
      const g=this.goal||this;this.steerTimer-=dt;if(this.steerTimer<=0){this.steerTimer=.3;this.steer(g);}
      const h=this.heading||[0,0,0],speed=this.species==='fish'?1.1:this.species==='jellyfish'?.4:.55,pulse=this.species==='jellyfish'?.65+.35*Math.sin(this.phase):1;
      this.vx=Motion.damp(this.vx,h[0]*speed*pulse,3,dt);this.vy=Motion.damp(this.vy,h[1]*speed*pulse,3,dt);this.vz=Motion.damp(this.vz,h[2]*speed*pulse,3,dt);
      const old=[this.x,this.y,this.z];let blocked=false;
      for(const [axis,velocity]of [['y','vy'],['x','vx'],['z','vz']]){
        const next={x:this.x,y:this.y,z:this.z};next[axis]+=this[velocity]*dt;
        if(this.clearWater(next.x,next.y,next.z))this[axis]=next[axis];else{this[velocity]=0;blocked=true;}
      }
      if(blocked)this.steerTimer=0;
      const moved=Math.hypot(this.x-old[0],this.y-old[1],this.z-old[2]);this.stalled=moved<dt*.025?this.stalled+dt:0;
      if(this.stalled>.8){this.goal=null;this.stalled=0;}
    }else{this.goal=null;Physics.move(this,0,Physics.gravityStep(this,dt),0);this.health-=dt;if(this.health<=0){VoxelRuntime.objects.destroy(this);return;}}
    this.animate(dt);
  }
  interact({action}){if(action!=='attack')return;const item=Player.held(),damage=item?Items.get(item.name)?.damage||1:1;this.health-=damage;Inventory.damageHeldTool();if(this.health<=0){if(['fish','crab'].includes(this.species))Entities.spawnItem(this.x,this.y+.2,this.z,{name:'raw_fish',count:1});VoxelRuntime.objects.destroy(this);}else{this.yaw+=Math.PI;this.timer=0;}}
}

const Waterways = {
  validateRuntime(data){
    if(!data)return;
    const check=list=>{for(const o of list||[]){if(!['engine:Boat','engine:Aquatic'].includes(o.classId))continue;const d=o.data;if(!d||![d.x,d.y,d.z].every(Number.isFinite)||Math.abs(d.x)>523950||Math.abs(d.z)>523950||Math.abs(d.y)>1000000||!Number.isFinite(d.yaw)||!Number.isFinite(d.health)||d.health<=0||d.health>(o.classId==='engine:Boat'?6:12))throw Error('Invalid saved waterway entity');if(o.classId==='engine:Boat'&&!WaterwayContent.woods.includes(d.wood)||o.classId==='engine:Aquatic'&&(!AquaticLife.species.includes(d.species)||!Number.isInteger(d.variant)||d.variant<0||d.variant>7))throw Error('Invalid saved waterway variant');}};
    check(data.objects);for(const d of data.dimensions||[])check(d.objects);
  },
  init(){
    VoxelRuntime.classes.register('engine:Boat',NativeBoat,{metadata:{native:true}});VoxelRuntime.classes.register('engine:Aquatic',NativeAquatic,{metadata:{native:true}});
    for(const [id,system]of Object.entries({Survey,Watercraft,Fishing,AquaticLife,WaterModels}))VoxelRuntime.registerSystem('engine:'+id,system);
    Events.on('worldReset',()=>{Survey.serial++;Survey.busy=false;Watercraft.leave(false);Fishing.cancel();Fishing.latch=false;AquaticLife.elapsed=0;Survey.icons.clear();$('clock-readout').hidden=true;});
  },
  update(dt){Fishing.update(dt);AquaticLife.update(dt);},
  presentation(dt){Survey.update(dt);
    for(const [mesh,hand]of [[Avatar.firstItem,'main'],[Avatar.thirdItem,'main'],[Avatar.firstOffItem,'off'],[Avatar.thirdOffItem,'off']])if(Player.held(hand)?.name==='fishing_rod'){
      const drawing=Fishing.draw?.hand===hand?Fishing.charge:0;
      mesh.rotation.x=-.18+drawing*.9-(Fishing.state?.hand===hand?Fishing.castPulse*.55:0);
    }
    const riding=!!Watercraft.riding;if(riding&&Settings.value.thirdPerson){for(const leg of Avatar.legs)leg.rotation.x=Math.PI/2;Avatar.root.position.y-=.96;}}
};
