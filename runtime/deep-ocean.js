/* Sparse negative-Y ocean extension. Reuses native 128-cell meshing jobs and
   materials; pure water/solid sections are implicit, never giant dense columns. */
const DeepOcean={
  MIN_Y:-8192,edits:new Map(),sections:new Map(),columns:new Map(),lightFields:new Map(),tileKeys:new Set(),randomKeys:new Set(),serial:0,siteCache:new Map(),featureCells:new Map(),testSites:new Map(),voidRadius:4096,caveChance:1/32,busy:false,
  enabled(){return VoxelRuntime.dimensions.active==='engine:overworld'&&!!Terrain.nCont&&Terrain.worldType!=='flat';},
  init(){Events.on('tick',()=>this.tick());Events.on('worldReset',()=>this.reset());Events.on('atlasRebuilt',()=>this.clearMeshes());},
  key(x,y,z){return x+','+y+','+z;},
  column(x,z){
    if(this.seed!==Terrain.seed){this.columns.clear();this.siteCache.clear();this.featureCells.clear();this.testSites.clear();this.seed=Terrain.seed;}
    x=floor(x);z=floor(z);const key=x+','+z;let c=this.columns.get(key);
    if(!c){c=Terrain.sample(x,z);if(this.columns.size>60000)this.columns.clear();this.columns.set(key,c);}return c;
  },
  siteRegion(rx,rz,force=false){
    if(this.seed!==Terrain.seed){this.columns.clear();this.siteCache.clear();this.featureCells.clear();this.testSites.clear();this.seed=Terrain.seed;}
    const key=rx+','+rz;if(this.testSites.has(key))return this.testSites.get(key);if(!force&&this.siteCache.has(key))return this.siteCache.get(key);
    const trench=Terrain.trenchRegion(rx,rz);if(!trench){if(!force){this.siteCache.set(key,null);if(this.siteCache.size>512)this.siteCache.delete(this.siteCache.keys().next().value);}return null;}
    const roll=new Rand(hashString(Terrain.seed+':abyss-seam:v1:'+rx+':'+rz));if(!force&&!roll.chance(this.caveChance)){this.siteCache.set(key,null);return null;}
    // Enter from the long axis of an existing Mariana trench. The first viable
    // negative-Y floor point is the unobtrusive cave mouth; no marker is placed.
    let start=null;
    for(let i=0;i<8&&!start;i++){
      const a=trench.angle+Math.PI/2+i*Math.PI/4,x=trench.cx+Math.cos(a)*trench.b*.86,z=trench.cz+Math.sin(a)*trench.b*.86,s=Terrain.sample(x,z);
      if(s.biome===BIO_TRENCH&&s.h<-16&&s.h>trench.floor+160)start={x:floor(x),y:s.h-1,z:floor(z)};
    }
    if(!start){if(force)return null;this.siteCache.set(key,null);return null;}
    const site={key,rx,rz,trench,start,center:{x:floor(trench.cx),z:floor(trench.cz)},exitY:trench.floor-64,voidRadius:this.voidRadius,pathColumns:null};
    if(!force){this.siteCache.set(key,site);if(this.siteCache.size>512)this.siteCache.delete(this.siteCache.keys().next().value);}
    return site;
  },
  ensureCave(site){
    if(site.pathColumns)return site.pathColumns;
    const dx=site.center.x-site.start.x,dz=site.center.z-site.start.z,length=Math.hypot(dx,dz),ux=dx/(length||1),uz=dz/(length||1),px=-uz,pz=ux;
    const phase=new Rand(hashString(site.key+':passage')).next()*Math.PI*2,steps=Math.ceil(length/2),columns=new Map();
    for(let i=0;i<=steps;i++){
      const t=i/steps,wave=Math.sin(t*Math.PI*13+phase)*26*Math.sin(Math.PI*t)+Math.sin(t*Math.PI*5+phase*.7)*11*Math.sin(Math.PI*t),x=site.start.x+dx*t+px*wave,z=site.start.z+dz*t+pz*wave,ground=this.column(x,z).h,descent=smoothstep(.78,1,t);
      const y=i===0?ground-1:Math.min(ground-3,lerp(ground-3,site.exitY,descent));
      for(let ax=-3;ax<=3;ax++)for(let az=-3;az<=3;az++)if(ax*ax+az*az<=8){const k=(floor(x)+ax)+','+(floor(z)+az),lo=floor(y-2),hi=Math.ceil(y+2),old=columns.get(k);if(old){old[0]=Math.min(old[0],lo);old[1]=Math.max(old[1],hi);}else columns.set(k,[lo,hi]);}
    }
    const sections=new Set();for(const [key,band]of columns){const [x,z]=key.split(',').map(Number);for(let cy=Math.floor(band[0]/128);cy<=Math.floor(band[1]/128);cy++)sections.add((x>>4)+','+cy+','+(z>>4));}
    site.pathColumns=columns;site.pathSections=sections;return columns;
  },
  featureSites(x,z){
    const gx=floor(x/128),gz=floor(z/128),key=gx+','+gz;if(this.featureCells.has(key))return this.featureCells.get(key);
    const rx=floor(x/4096),rz=floor(z/4096),sites=[];
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){const s=this.siteRegion(rx+dx,rz+dz);if(s&&Math.hypot(s.center.x-x,s.center.z-z)<=s.voidRadius+128)sites.push(s);}
    if(this.featureCells.size>1024)this.featureCells.clear();this.featureCells.set(key,sites);return sites;
  },
  caveColumn(site,x,z,y){const band=this.ensureCave(site).get(x+','+z);return !!band&&y>=band[0]&&y<=band[1];},
  voidAt(site,x,y,z){const dx=x-site.center.x,dz=z-site.center.z;return y<=site.trench.floor-64&&dx*dx+dz*dz<=site.voidRadius*site.voidRadius;},
  naturalSiteAt(rx,rz){return this.siteRegion(rx,rz);},
  nearestSite(radius=24,force=false){
    if(!this.enabled())throw Error('Ocean void caves require an infinite Overworld.');
    const rx=floor(player.x/4096),rz=floor(player.z/4096),found=[];
    for(let dx=-radius;dx<=radius;dx++)for(let dz=-radius;dz<=radius;dz++){const s=this.siteRegion(rx+dx,rz+dz,force);if(s)found.push(s);}
    const site=found.sort((a,b)=>Math.hypot(a.start.x-player.x,a.start.z-player.z)-Math.hypot(b.start.x-player.x,b.start.z-player.z))[0]||null;
    if(force&&site){this.testSites.set(site.key,site);this.featureCells.clear();this.serial++;this.clearMeshes();}
    return site;
  },
  visit(site){
    if(this.busy||Survey.busy)throw Error('Ocean cave preparation is already running.');
    this.busy=true;const token=++Survey.serial,epoch=world.epoch;
    Survey.pending=(async()=>{try{await Survey.warm(site.start.x,site.start.z,token,epoch);if(token!==Survey.serial||epoch!==world.epoch)throw Error('Ocean cave travel cancelled.');
      Watercraft.leave(false);RagerMount.leave(false);Fishing.cancel();Input.reset();Object.assign(player,{x:site.start.x+.5,y:site.start.y-1,z:site.start.z+.5,vx:0,vy:0,vz:0,fallStart:site.start.y,visualStep:0,onGround:false,inWater:false,headInWater:false});Avatar.resetMotion();ChunkManager.needsScan=true;Survey.sync();return true;
      }catch(error){if(epoch===world.epoch){HUD.message(error.message);Chat.add('error',error.message);}return false;}finally{this.busy=false;Survey.pending=null;Survey.busy=false;}})();Survey.busy=true;return 'Preparing cave entrance…';
  },
  command(args=[]){
    if(args.length>1||args.length===1&&!['locate','generate','info','reset'].includes(args[0]))throw Error('Use /oceanvoid [locate|generate|info|reset].');
    const action=args[0]||'visit';
    if(action==='info'){
      const site=this.featureSites(player.x,player.z).find(s=>this.voidAt(s,floor(player.x),floor(player.y),floor(player.z))||this.caveColumn(s,floor(player.x),floor(player.z),floor(player.y)));
      return site?'Abyss seam active · same Overworld coordinates · cave '+site.start.x+' / '+site.start.y+' / '+site.start.z+' · depth '+Math.max(0,SEA_LEVEL+1-player.y).toFixed(0)+' · lower world limit '+this.MIN_Y+' · cave columns '+this.ensureCave(site).size+'.':'No special cave/void volume at your position · coordinates '+Survey.coordinates()+'.';
    }
    if(action==='reset'){
      if(!this.testSites.size)return 'No test-generated ocean caves to reset.';
      const prior=[...this.testSites.values()];this.testSites.clear();this.featureCells.clear();this.clearMeshes();this.serial++;
      for(const s of prior){const px=floor(player.x),py=floor(player.y),pz=floor(player.z);if(this.voidAt(s,px,py,pz)||this.caveColumn(s,px,pz,py)){player.y=SEA_LEVEL+3;player.vx=player.vy=player.vz=0;player.onGround=false;player.inWater=false;player.headInWater=false;Avatar.resetMotion();ChunkManager.needsScan=true;break;}}
      return 'Test cave overlays cleared; native terrain, saved edits and the natural cave rarity are unchanged.';
    }
    const site=action==='generate'?this.nearestSite(24,true):this.nearestSite(24,false);
    if(!site)throw Error(action==='generate'?'No eligible seeded Mariana trench in the bounded test search. Try a different seed or move to another region.':'No natural abyss cave found in this bounded search. Try /oceanvoid generate for a deterministic test cave.');
    if(action==='locate')return 'Nearest special cave entrance: '+site.start.x+' / '+site.start.y+' / '+site.start.z+' · '+Math.hypot(site.start.x-player.x,site.start.z-player.z).toFixed(0)+' blocks away. No marker is placed. Use /oceanvoid to begin at the entrance.';
    return this.visit(site);
  },
  lightFactor(depth){return .015+.985*(1-smoothstep(1000,1950,depth));},
  baseBlock(x,y,z){
    if(y<this.MIN_Y||y===this.MIN_Y)return B.bedrock;
    const c=this.column(x,z);
    for(const site of this.featureSites(x,z)){
      if(this.voidAt(site,x,y,z)||this.caveColumn(site,x,z,y))return B.water;
    }
    if(y>c.h)return B.water;
    const depth=c.h-y,noise=Terrain.nDetail.noise2(x*.018,z*.018),grain=Terrain.nDetail.noise2(x*.061+71,z*.061-31);
    if(depth<3){
      if(c.marine==='hadal')return noise>.15?B.basalt:B.marine_sediment;
      if(c.marine==='abyssal'||c.marine==='rise')return grain>.28?B.silt:B.mudstone;
      if(c.marine==='ridge'||c.marine==='seamount')return noise>.15?B.basalt:B.granite;
      if(c.marine==='canyon')return B.shale;
      if(c.marine==='reef'||c.marine==='guyot')return B.limestone;
      if(c.biome===BIO_DEEP_OCEAN)return grain>.28?B.silt:B.gravel;
      return grain>.48?B.limestone:noise>.12?B.sand:B.marine_sediment;
    }
    if(c.marine==='hadal'){if(depth<48)return noise>.05?B.basalt:B.shale;return depth%173<31?B.basalt:depth%71<18?B.shale:B.mudstone;}
    if(c.marine==='ridge'||c.marine==='seamount')return depth%97<36?B.basalt:B.granite;
    if(c.marine==='canyon')return depth%67<22?B.shale:B.mudstone;
    if(c.marine==='reef'||c.marine==='guyot')return depth%83<28?B.limestone:B.sandstone;
    if(c.marine==='abyssal'||c.marine==='rise'||c.marine==='kelp')return depth%121<22?B.limestone:depth%53<16?B.mudstone:depth%41<10?B.silt:B.stone;
    if(c.biome===BIO_TRENCH)return depth%173<31?B.basalt:depth%71<18?B.shale:B.mudstone;
    if(c.biome===BIO_DEEP_OCEAN)return depth%121<22?B.limestone:depth%53<16?B.mudstone:depth%41<10?B.silt:B.stone;
    if(depth%83<18)return B.sandstone;
    if(depth%37<12)return B.granite;
    return B.stone;
  },
  getBlock(x,y,z){if(!this.enabled())return AIR;return this.edits.get(this.key(x,y,z))?.id??this.baseBlock(x,y,z);},
  getMeta(x,y,z){return this.edits.get(this.key(x,y,z))?.meta||0;},
  skyAt(x,y,z,id,col){
    if(Blocks.byId[id].opaque||y<=col.h)return 0;
    if(this.roofVersion!==this.serial){this.roofs=new Map();for(const e of this.edits.values())if(Blocks.byId[e.id].opaque){const key=e.x+','+e.z;this.roofs.set(key,Math.max(this.roofs.get(key)??this.MIN_Y,e.y));}this.roofVersion=this.serial;}
    if((this.roofs.get(x+','+z)??this.MIN_Y)>=y)return 0;
    return Math.round(15*this.lightFactor(SEA_LEVEL+1-y));
  },
  getSky(x,y,z){return this.skyAt(x,y,z,this.getBlock(x,y,z),this.column(x,z));},
  lightField(cx,cy,cz){
    const key=cx+','+cy+','+cz;if(this.lightFields.has(key))return this.lightFields.get(key);
    // Same finite-radius flood as native block light, with sparse storage and
    // solid occlusion. Never shine through a trench wall to light hidden actors.
    const ox=cx*16-15,oy=cy*128-15,oz=cz*16-15,W=46,H=158,D=46;
    const sources=[...this.edits.values()].filter(e=>Blocks.byId[e.id].light>0&&e.x>=ox&&e.x<ox+W&&e.y>=oy&&e.y<oy+H&&e.z>=oz&&e.z<oz+D);
    let field=null;
    if(sources.length){
      const light=new Uint8Array(W*H*D),known=new Uint8Array(light.length),buckets=Array.from({length:16},()=>[]),index=(x,y,z)=>(x*H+y)*D+z;
      for(const e of sources){const i=index(e.x-ox,e.y-oy,e.z-oz),level=Blocks.byId[e.id].light;if(level>light[i]){light[i]=level;buckets[level].push(i);}}
      for(let level=15;level>1;level--)for(const i of buckets[level]){
        if(light[i]!==level)continue;const z=i%D,y=Math.floor(i/D)%H,x=Math.floor(i/(H*D));
        for(const [dx,dy,dz]of DIRS){const nx=x+dx,ny=y+dy,nz=z+dz;if(nx<0||nx>=W||ny<0||ny>=H||nz<0||nz>=D)continue;
          const j=index(nx,ny,nz);if(light[j]>=level-1)continue;
          let blocked=known[j];if(!blocked){const wy=oy+ny,id=wy>=0?world.getBlock(ox+nx,wy,oz+nz):this.getBlock(ox+nx,wy,oz+nz);blocked=known[j]=Blocks.byId[id].opaque?2:1;}
          if(blocked===2)continue;light[j]=level-1;buckets[level-1].push(j);
        }
      }
      field={light,ox,oy,oz,index};
    }
    if(this.lightFields.size>=8)this.lightFields.delete(this.lightFields.keys().next().value);this.lightFields.set(key,field);return field;
  },
  getLight(x,y,z){const f=this.lightField(x>>4,Math.floor(y/128),z>>4);return f?f.light[f.index(x-f.ox,y-f.oy,z-f.oz)]:0;},
  setBlock(x,y,z,id,meta=0,flags=0){
    if(![x,y,z].every(Number.isInteger)||Math.abs(x)>523990||Math.abs(z)>523990||y<this.MIN_Y||y>=0||!Number.isInteger(id)||!Blocks.byId[id])return false;
    meta=meta&255;const old=this.getBlock(x,y,z),oldMeta=this.getMeta(x,y,z),key=this.key(x,y,z);if(old===id&&oldMeta===meta)return false;
    if(!this.edits.has(key)&&this.edits.size>=32768){HUD.message('Deep-ocean edit budget reached; export a backup');return false;}
    const previous=this.edits.get(key),sameFurnace=[B.furnace,B.furnace_lit].includes(old)&&[B.furnace,B.furnace_lit].includes(id);if(previous?.tile&&old!==id&&!sameFurnace&&!(flags&SET_SILENT))Events.emit('tileRemoved',x,y,z,previous.tile,old);
    this.edits.set(key,{x,y,z,id,meta,...((old===id||sameFurnace)&&previous?.tile?{tile:previous.tile}:{})});
    const current=this.edits.get(key);if(current.tile)this.tileKeys.add(key);else this.tileKeys.delete(key);if(Blocks.byId[id].onRandomTick)this.randomKeys.add(key);else this.randomKeys.delete(key);
    this.lightFields.clear();this.serial++;for(const section of this.sections.values())if(Math.abs(section.cx*16+8-x)<32&&Math.abs(section.cz*16+8-z)<32&&Math.abs(section.cy*128+64-y)<160){section.dirty=true;if(section.job)section.job.cancel();section.job=null;}
    Interaction.invalidate(x,y,z);
    if(!(flags&(SET_NO_NOTIFY|SET_SILENT))){Events.emit('blockChanged',x,y,z,old,id,oldMeta,meta);world.notifyNeighbors(x,y,z);}return true;
  },
  getTile(x,y,z){return this.edits.get(this.key(x,y,z))?.tile||null;},
  setTile(x,y,z,tile){const key=this.key(x,y,z),entry=this.edits.get(key)||{x,y,z,id:this.getBlock(x,y,z),meta:0};if(tile){entry.tile=tile;this.tileKeys.add(key);}else{delete entry.tile;this.tileKeys.delete(key);}this.edits.set(key,entry);},
  snapshot(){return this.enabled()&&this.edits.size?{version:1,cells:[...this.edits.values()].map(e=>JSON.parse(JSON.stringify(e)))}:undefined;},
  validate(data){
    if(data===undefined)return;if(!data||data.version!==1||!Array.isArray(data.cells)||data.cells.length>32768)throw Error('Invalid deep ocean data');const keys=new Set();
    const stack=s=>s===null||(s&&Items.get(s.name)&&Number.isInteger(s.count)&&s.count>0&&s.count<=Inventory.maxStack(s.name)&&(!s.dur||(Number.isInteger(s.dur)&&s.dur>0&&s.dur<=1000000)));
    for(const e of data.cells){
      if(!e||![e.x,e.y,e.z,e.id,e.meta].every(Number.isInteger)||Math.abs(e.x)>523990||Math.abs(e.z)>523990||e.y<this.MIN_Y||e.y>=0||!Blocks.byId[e.id]||e.meta<0||e.meta>255)throw Error('Invalid deep ocean cell');
      const key=this.key(e.x,e.y,e.z);if(keys.has(key))throw Error('Duplicate deep ocean cell');keys.add(key);
      const t=e.tile;if(t){
        if(!['chest','furnace','spawner'].includes(t.type))throw Error('Invalid deep ocean tile');
        if(t.type==='chest'&&(!Array.isArray(t.slots)||t.slots.length!==27||!t.slots.every(stack)))throw Error('Invalid deep ocean chest');
        if(t.type==='furnace'&&(![t.input,t.fuel,t.output].every(stack)||!['burn','burnTotal','cook'].every(k=>Number.isFinite(t[k])&&t[k]>=0&&t[k]<=1000000)))throw Error('Invalid deep ocean furnace');
        if(t.type==='spawner'&&(!MOB_TYPES[t.mob]||!Number.isFinite(t.cooldown)||Math.abs(t.cooldown)>100000))throw Error('Invalid deep ocean spawner');
      }
    }
  },
  restore(data){this.validate(data);if(this.enabled()&&data)for(const e of data.cells){const key=this.key(e.x,e.y,e.z);this.edits.set(key,JSON.parse(JSON.stringify(e)));if(e.tile)this.tileKeys.add(key);if(Blocks.byId[e.id].onRandomTick)this.randomKeys.add(key);}},
  tick(){
    if(!this.enabled()||!Game.running||!Game.ready||Game.paused)return;
    const nearby=e=>e&&Math.abs((e.x>>4)-ChunkManager.pcx)<=4&&Math.abs((e.z>>4)-ChunkManager.pcz)<=4;
    for(const key of this.tileKeys){const e=this.edits.get(key);if(nearby(e)&&e.tile?.type==='furnace')Furnace.tick(e.tile,e.x,e.y,e.z);}
    // Match native random-tick chance for player-placed crops/leaves/ice, rather
    // than scanning or allocating every solid cell in the virtual deep volume.
    for(const key of this.randomKeys){const e=this.edits.get(key);if(nearby(e)&&Math.abs(e.y-player.y)<192&&rng.chance(24/CHUNK_VOL))Blocks.byId[e.id].onRandomTick?.(e.x,e.y,e.z,e.meta);}
  },
  dispose(s){if(s.job)s.job.cancel();for(const mesh of s.meshes||[]){mesh.parent?.remove(mesh);mesh.geometry.dispose();}},
  clearMeshes(){for(const s of this.sections.values())this.dispose(s);this.sections.clear();},
  reset(){this.clearMeshes();this.edits.clear();this.columns.clear();this.siteCache.clear();this.featureCells.clear();this.testSites.clear();this.lightFields.clear();this.tileKeys.clear();this.randomKeys.clear();this.serial++;},
  needed(cx,cy,cz){
    const low=cy*128,high=low+127;let min=Infinity,max=-Infinity;
    for(const [dx,dz]of [[-1,-1],[16,-1],[-1,16],[16,16],[8,8]]){const h=this.column(cx*16+dx,cz*16+dz).h;min=Math.min(min,h);max=Math.max(max,h);}
    if(max>=low-8&&min<=high+8)return true;
    for(const e of this.edits.values())if(Math.abs(e.x-(cx*16+8))<24&&Math.abs(e.z-(cz*16+8))<24&&Math.abs(e.y-(cy*128+64))<80)return true;
    const key=cx+','+cy+','+cz;for(const site of this.featureSites(cx*16+8,cz*16+8))if(this.ensureCave(site)&&site.pathSections.has(key))return true;
    return false;
  },
  payload(s){
    const pb=new Uint8Array(PX*PY*PZ),pm=new Uint8Array(pb.length),ps=new Uint8Array(pb.length),pl=new Uint8Array(pb.length),height=new Uint8Array(256),biomes=new Uint8Array(256);height.fill(128);biomes.fill(BIO_TRENCH);
    const ox=s.cx*16,oz=s.cz*16,oy=s.cy*128,field=this.lightField(s.cx,s.cy,s.cz);
    for(let x=-1;x<=16;x++)for(let z=-1;z<=16;z++){
      const wx=ox+x,wz=oz+z,col=this.column(wx,wz);
      for(let y=-1;y<=128;y++){
        const wy=oy+y,i=pidx(x,y,z),edit=this.edits.get(this.key(wx,wy,wz));let id=edit?.id;
        if(id===undefined)id=wy>=0?world.getBlock(wx,wy,wz):this.baseBlock(wx,wy,wz);
        pb[i]=id;pm[i]=edit?.meta||0;ps[i]=wy>=0?world.getSky(wx,wy,wz):this.skyAt(wx,wy,wz,id,col);
        if(field)pl[i]=field.light[field.index(wx-field.ox,wy-field.oy,wz-field.oz)];
      }
    }
    const payload={compute:false,pb,pm,ps,pl,chunk:{height,biomes}};return {payload,transfer:WorkerProtocol.buffers(payload)};
  },
  dispatch(s,distance){
    const epoch=world.epoch,serial=this.serial,atlas=WorkerIntegration.atlasRevision;
    const job=WorkerIntegration.enqueue('chunk.mesh',{scope:WorkerIntegration.scope(),key:'depth:'+s.key,priority:distance<2?'critical':'high',distance,forceFallback:s.failures>1,payloadFactory:()=>this.payload(s)});
    if(!job)return;s.job=job;s.dirty=false;
    job.promise.then(data=>{
      if(world.epoch!==epoch||this.sections.get(s.key)!==s||this.serial!==serial||WorkerIntegration.atlasRevision!==atlas){s.dirty=true;return;}
      for(const mesh of s.meshes||[]){mesh.parent?.remove(mesh);mesh.geometry.dispose();}s.meshes=[];
      for(const [name,material]of [['opaque',Mesher.material],['water',Mesher.waterMaterial],['glass',Mesher.glassMaterial]]){
        // Internal ocean water is already represented by the underwater medium;
        // only solid/placed glass surfaces need geometry at negative depth.
        if(name==='water')continue;const g=meshGeometry(data[name]);if(!g)continue;const mesh=new THREE.Mesh(g,material);mesh.position.set(s.cx*16,s.cy*128,s.cz*16);mesh.updateMatrix();mesh.matrixAutoUpdate=false;if(name==='glass')mesh.layers.set(2);else mesh.layers.enable(1);Game.scene.add(mesh);s.meshes.push(mesh);
      }s.ready=true;s.failures=0;
    }).catch(e=>{if(e.code!=='CANCELLED'){WorkerIntegration.report(e);s.failures=(s.failures||0)+1;}s.dirty=true;}).finally(()=>{if(s.job===job)s.job=null;});
  },
  update(budget=2){
    if(!this.enabled()||!Game.ready||player.y>90){for(const s of this.sections.values())for(const m of s.meshes||[])m.visible=false;return;}
    const start=performance.now(),cx=floor(player.x)>>4,cz=floor(player.z)>>4,cy=Math.min(-1,Math.floor(player.y/128)),radius=Math.min(4,ChunkManager.renderDistance),keep=new Set(),candidates=[];
    // Only sections close to the eye can be visible through underwater fog.
    for(let dy=-1;dy<=1;dy++){const y=cy+dy;if(y>=0||y*128<this.MIN_Y)continue;for(let dx=-radius;dx<=radius;dx++)for(let dz=-radius;dz<=radius;dz++){
      const key=(cx+dx)+','+y+','+(cz+dz);keep.add(key);let s=this.sections.get(key);
      if(!s){s={key,cx:cx+dx,cy:y,cz:cz+dz,dirty:this.needed(cx+dx,y,cz+dz),meshes:[]};this.sections.set(key,s);}
      for(const m of s.meshes)m.visible=true;if(s.dirty&&!s.job)candidates.push({s,distance:Math.hypot(dx,dz,dy*8)});
    }}
    for(const [key,s]of this.sections)if(!keep.has(key)){this.dispose(s);this.sections.delete(key);}
    candidates.sort((a,b)=>a.distance-b.distance);let outstanding=[...this.sections.values()].filter(s=>s.job).length;
    let launched=0;for(const c of candidates){if(outstanding>=Math.max(1,EngineWorkers.limit)||(launched&&performance.now()-start>budget))break;this.dispatch(c.s,c.distance);outstanding++;launched++;}
  }
};
