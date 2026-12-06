/* Save-compatible hostile redesign. Old zombie/skeleton/creeper IDs remain;
   per-actor visual/role variants are explicit and persisted, not global defs. */
const DungeonActors = {
  init(){Events.on('atlasRebuilt',()=>{for(const m of Mobs.list)if(m.hostileName&&!m.dead)Mobs.rebuild(m);});},
  variants:['whole','headless','one_arm','crawler','miner','ragged'],
  configure(m,options={}) {
    if(!['zombie','skeleton','creeper'].includes(m.type))return;
    const r=new Rand(hashString(Game.seed+':actor:'+m.type+':'+m.x+':'+m.y+':'+m.z));
    m.variant=this.variants.includes(options.variant)?options.variant:m.type==='creeper'?'miner':r.pick(this.variants);
    m.role=m.type==='skeleton'?(options.role==='sword'||options.role==='archer'?options.role:r.chance(.45)?'sword':'archer'):m.type==='creeper'?'tnt':m.variant==='miner'?'miner':'melee';
    m.hostileName=m.type==='zombie'?(m.variant==='miner'?'Walking Dead Miner':'Walking Dead'):m.type==='skeleton'?'Curse Bone':'TNT Miner';
    if(m.variant==='crawler'&&m.type!=='creeper'){m.h=.85;m.stepHeight=.45;}
    m.fuse=Number.isInteger(options.fuse)&&options.fuse>=-1&&options.fuse<=46?options.fuse:-1;m.igniteStage=Number.isInteger(options.igniteStage)?clamp(options.igniteStage,0,14):0;
  },
  build(m,g,parts) {
    const bone=m.type==='skeleton',tnt=m.type==='creeper',miner=tnt||m.variant==='miner';
    const skin=bone?'#c7c7ab':'#8a9280',coat=bone?'#4c4c55':miner?'#65533b':'#52615a',lw=bone?2.3:4;
    const box=(parent,w,h,d,x,y,z,color,opts={})=>Mobs.box(parent,w,h,d,x,y,z,color,opts);
    parts.body=box(g,8,11,4.5,0,17.5,0,coat);
    parts.head=box(g,7.5,7.5,7,0,27.5,0,skin,{face:Mobs.faceTexture(m.type,skin),neck:true});
    for(const x of [-2.2,2.2])parts.legs.push(box(g,lw,12,lw,x,12,0,bone?skin:'#3d4241',{pivotTop:true}));
    for(const x of [-6,6])parts.arms.push(box(g,lw,12,lw,x,23,0,skin,{pivotTop:true}));
    // Torn coat lapels, belt, boot cuffs and a physical neck stump tell the
    // silhouette apart from the previous green/flat gray default humanoids.
    box(parts.body,1.2,8,1,-2,0,-2.6,bone?'#877b8b':'#a29b7e');box(parts.body,8.5,1.2,5,0,-3,0,'#302f2e');
    if(bone){
      for(const y of [-2,0,2])box(parts.body,6,.65,1.2,0,y,-2.8,'#c7c7ab');
      box(parts.head,6,.8,1,0,2,-3.7,'#423c46');box(parts.head,1.2,2,1,-1.9,5,-3.8,'#8bc2bd');box(parts.head,1.2,2,1,1.9,5,-3.8,'#8bc2bd');
    }else{
      box(parts.body,2,4,1.3,2,1,-2.7,'#797256');box(parts.body,2,2,1.1,-2,-2,-2.7,'#303f37');
      for(const leg of parts.legs)box(leg,lw+.6,2,lw+1,0,-11,0,'#292c2b');
    }
    if(miner){
      box(parts.head,9,2.5,8,0,8,0,tnt?'#9e7443':'#806a45');box(parts.head,10,.8,9,0,6.7,-.4,'#443c31');box(parts.head,2.5,2,1.5,0,8,-4.7,'#e6d19d');
      box(parts.body,1,10,1,-2.6,0,-2.7,'#b69b67');box(parts.body,1,10,1,2.6,0,-2.7,'#b69b67');
    }
    if(m.variant==='headless'&&!tnt){parts.head.visible=false;box(g,3,2.5,3,0,24,0,'#66594b');}
    if(m.variant==='one_arm'&&!tnt){parts.arms[0].visible=false;box(parts.body,2,3,3,-5,4,0,bone?'#9b987c':'#696657');}
    if(m.variant==='ragged'){box(parts.body,3,3,1.1,-2,-5,-2.7,'#8a7c62');box(parts.head,8,1,7.5,0,1,0,'#59554f');}
    if(m.variant==='crawler'&&!tnt){
      for(const leg of parts.legs)leg.visible=false;
      parts.body.position.y=.35;parts.body.rotation.x=-.85;parts.head.position.y=.38;parts.head.position.z=-.30;
      for(const arm of parts.arms){arm.position.y=.55;arm.position.z=-.13;}
    }
    const held=(name,arm,scale=1.1)=>{
      const geometry=Entities.itemGeometry(name,m.x,m.y+1,m.z),uv=geometry.getAttribute('uv'),tiles=geometry.getAttribute('tile');
      for(let i=0;i<uv.count;i++){const tile=tiles.getX(i);uv.setXY(i,((tile%Atlas.tilesPerRow)+clamp(uv.getX(i),.002,.998))/Atlas.tilesPerRow,(Math.floor(tile/Atlas.tilesPerRow)+clamp(uv.getY(i),.002,.998))/Atlas.tilesPerRow);}
      const mesh=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({map:Atlas.texture,alphaTest:.1}));mesh.scale.setScalar(scale);mesh.position.set(0,-.66,-.1);mesh.rotation.set(-.3,0,-.12);arm.add(mesh);return mesh;
    };
    if(tnt){
      // A real six-face TNT block, not a sprite glued to a creeper body.
      const bomb=held('tnt',parts.arms[1],1.5);bomb.position.set(-.10,-.50,-.24);parts.bomb=bomb;
      parts.fuse=Mobs.box(bomb,1,4,1,0,5,0,'#342d21');parts.spark=Mobs.box(bomb,1.8,1.8,1.8,0,7.5,0,'#ffc472');parts.spark.visible=false;parts.spark.userData.mesh.material.emissive.set('#ff6c23');
      parts.igniter=held('flint_and_steel',parts.arms[0],.65);
    }else if(bone&&m.role==='archer'){
      parts.weapon=held('bow',parts.arms[1],.9);BowDraw.rig(parts.weapon);
    }else if(bone){parts.weapon=held('iron_sword',parts.arms[1]);}
    else if(miner){parts.weapon=held('iron_pickaxe',parts.arms[1]);}
  },
  // Called from the ordinary hostile AI after line-of-sight/creative/death
  // checks. Ignition requires continued proximity; a lit fuse cannot reset.
  explosiveTick(m,distance,canSee) {
    if(m.type!=='creeper')return false;
    if(m.fuse>=0){
      m.state='lit';m.moveX=m.moveZ=0;m.fuse--;
      if(m.fuse<=0){Mobs.remove(m);Entities.explode(m.x,m.y+.8,m.z,3);}
      return true;
    }
    if(canSee&&distance<3){
      m.igniteStage=Math.min(14,m.igniteStage+1);m.state='igniting';m.moveX=m.moveZ=0;
      if(m.igniteStage===14){m.fuse=46;HUD.message('TNT Miner lit the charge — get clear!');Events.emit('tntMinerIgnited',m);}
      return true;
    }
    m.igniteStage=Math.max(0,m.igniteStage-2);return false;
  },
  pose(m,dt) {
    if(!m.hostileName)return;
    if(m.variant==='crawler'&&m.type!=='creeper'){
      m.parts.body.rotation.x=-.85;for(const a of m.parts.arms)a.rotation.x=.9+Math.sin(m.walkPhase)*.35;
    }
    if(m.type==='creeper'){
      const ignite=m.igniteStage/14,lit=m.fuse>=0;
      m.parts.arms[1].rotation.x=.8+ignite*.35;
      m.parts.arms[0].rotation.x=.2+ignite*1.1;
      m.parts.arms[0].rotation.z=.1+Math.sin(ignite*Math.PI)*.5;
      m.parts.spark.visible=lit;m.parts.spark.userData.lit=lit;
      if(lit){m.parts.spark.rotation.y+=dt*9;m.parts.spark.visible=Math.floor(m.fuse/3)%2===0;}
      m.mesh.scale.setScalar(1); // No old whole-body balloon animation.
      m.parts.bomb.scale.setScalar(1.5*(lit?1+.05*Math.sin(m.fuse*1.7):1));
    }else if(m.type==='skeleton'){
      if(m.role==='archer'){m.parts.arms[1].rotation.x=1.25;m.parts.arms[0].rotation.x=.8;BowDraw.pose(m.parts.weapon,m.state==='chase'?clamp(1-m.attackCooldown/40,0,1):0);ActorLighting.sample(m.parts.weapon.userData.bowRig.root,m.x,m.y+m.h*.8,m.z);}
      else{m.parts.arms[1].rotation.x=m.attackCooldown>12?1.5:.25+Math.sin(m.walkPhase)*.25;}
    }
  },
  onDeath(m){if(m.type==='creeper'&&m.fuse>=0){Entities.spawnTNT(m.x,m.y+.3,m.z,Math.max(8,m.fuse));m.fuse=-1;}},
  spawnEncounters() {
    if(Game.worldInfo?.rules?.hostiles===false||VoxelRuntime.dimensions.active!=='engine:overworld')return;
    const p=player;let total=Mobs.list.reduce((n,m)=>n+(!m.dead&&m.def.hostile?1:0),0);
    if(total>=24)return;
    for(const c of world.chunks.values()){
      if(c.state<CH_GENERATED||Math.abs(c.cx-ChunkManager.pcx)>2||Math.abs(c.cz-ChunkManager.pcz)>2)continue;
      for(const [i,t]of c.tiles){
        if(t.type!=='spawner'||!MOB_TYPES[t.mob]?.hostile||t.charges===0)continue;
        const x=c.cx*16+(i>>11),y=i&127,z=c.cz*16+((i>>7)&15);
        if(world.getBlock(x,y,z)!==B.spawner||dist2(x,y,z,p.x,p.y,p.z)>256)continue;
        // An intact native spawner is the encounter anchor. Untagged old-save
        // dungeon spawners remain usable; no darkness/night ambient path exists.
        if(--t.cooldown>0)continue;
        const local=Mobs.list.filter(m=>!m.dead&&m.def.hostile&&dist2(m.x,m.y,m.z,x,y,z)<196).length;
        if(local>=3){t.cooldown=40;continue;}
        let spawned=false;
        for(let k=0;k<8;k++){
          const sx=x+rng.irange(-3,3),sz=z+rng.irange(-3,3),sy=y;
          if(Math.hypot(sx+.5-p.x,sz+.5-p.z)<4||!Mobs.canStand(sx,sy,sz,MOB_TYPES[t.mob]))continue;
          Mobs.spawnMob(t.mob,sx+.5,sy,sz+.5,{variant:t.encounter==='mineshaft'&&t.mob==='zombie'?'miner':undefined});total++;spawned=true;break;
        }
        t.cooldown=spawned?160+rng.int(160):30;
        if(spawned&&Number.isInteger(t.charges))t.charges=Math.max(0,t.charges-1);
        c.modified=true;if(total>=24)return;
      }
    }
  },
  disable(value) {
    Game.worldInfo.rules||={structures:true,hostiles:true};Game.worldInfo.rules.hostiles=!value;
    if(value)for(const m of Mobs.list)if(m.def.hostile&&!m.dead)Mobs.remove(m);
    HUD.message(value?'Hostiles disabled. Dungeon traps remain active.':'Dungeon hostiles enabled. No ambient night spawning.');
  }
};
