/* Large native encounters. Pure seeded plans; publication writes ONLY the
   generating chunk. No world-sized registry, cross-chunk pending edits or loop. */
const DungeonWorld = {
  sites:new Map(), plans:new Map(), themes:['ossuary','archive','cistern','bastion','labyrinth'],
  stats:{plans:0,lastMs:0,maxMs:0,lastBlocks:0},
  remember(map,key,value,limit){if(map.has(key))map.delete(key);map.set(key,value);while(map.size>limit)map.delete(map.keys().next().value);return value;},
  reset(){this.sites.clear();this.plans.clear();DungeonTraps.active.clear();},
  region(seed,rx,rz) {
    const key=String(seed)+':'+Terrain.worldType+':'+rx+':'+rz;
    if(this.sites.has(key))return this.sites.get(key);
    const r=new Rand(hashString(seed+':underworks:v1:'+rx+':'+rz));
    const cx=rx*16+5+r.int(6),cz=rz*16+5+r.int(6),x=cx*16+8,z=cz*16+8;
    if((Math.abs(cx)<5&&Math.abs(cz)<5)||!r.chance(.88))return this.remember(this.sites,key,null,32);
    const kind=r.chance(.35)?'mineshaft':'dungeon',theme=kind==='mineshaft'?'mineshaft':r.pick(this.themes);
    // Dry, covered land only; selection never depends on loaded neighbors.
    const samples=[[-38,-38],[0,0],[30,30],[-30,30],[30,-30]].map(([a,b])=>Terrain.sample(x+a,z+b));
    if(samples.some(s=>s.h<SEA_LEVEL+1||s.h>94||[BIO_OCEAN,BIO_DEEP_OCEAN,BIO_TRENCH,BIO_MARSH,BIO_HIDDEN_HIGHLANDS,BIO_HIDDEN_FOREST,BIO_ANTARCTIC,BIO_POLAR_OCEAN].includes(s.biome)))return this.remember(this.sites,key,null,32);
    const entranceH=Terrain.heightAt(x-36,z-36);
    if(entranceH<SEA_LEVEL+1||entranceH>94)return this.remember(this.sites,key,null,32);
    const y=24+r.int(9);
    const site={id:key,cx,cz,x,z,y,kind,theme,seed:hashString(key+':layout'),entrance:{x:x-36,y:entranceH+1,z:z-36},entranceH};
    return this.remember(this.sites,key,site,32);
  },
  forChunk(cx,cz) {
    const rx=Math.floor(cx/16),rz=Math.floor(cz/16);
    // Centers are >=5 chunks inside each region; an 80m plan cannot cross it.
    const site=this.region(Terrain.seed,rx,rz);
    return site&&Math.abs(cx*16+8-site.x)<=55&&Math.abs(cz*16+8-site.z)<=55?site:null;
  },
  plan(site) {
    const key=site.id+':'+site.seed+':'+site.theme;
    if(this.plans.has(key))return this.plans.get(key);
    const started=performance.now(),r=new Rand(site.seed),writes=new Map(),tiles=new Map(),rooms=[],edges=[];
    const mine=site.kind==='mineshaft',wall=mine?B.stone:site.theme==='ossuary'?B.sandstone_bricks:site.theme==='cistern'?B.mossy_cobblestone:B.stone_bricks;
    const floorBlock=mine?B.spruce_planks:site.theme==='archive'?B.carved_oak_planks:B.slate_tiles;
    const put=(x,h,z,id,meta=0)=>{
      if(Math.abs(x)>40||Math.abs(z)>40||h<8||h>115)throw Error('Encounter plan exceeded bounds');
      writes.set(x+','+h+','+z,{x:site.x+x,y:h,z:site.z+z,id,meta});
    };
    const box=(x0,h0,z0,x1,h1,z1,id,meta=0)=>{for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)for(let h=h0;h<=h1;h++)put(x,h,z,id,meta);};
    const tile=(x,h,z,id,data)=>{put(x,h,z,id);tiles.set(x+','+h+','+z,{x:site.x+x,y:h,z:site.z+z,data});};
    const chest=(x,h,z,rich=false)=>tile(x,h,z,B.chest,{type:'chest',slots:Terrain.lootChest(r,rich?'portal':'dungeon')});
    const room=(x,z,y,radius=4,height=5)=>{
      box(x-radius,y,z-radius,x+radius,y+height,z+radius,wall);
      box(x-radius+1,y+1,z-radius+1,x+radius-1,y+height-1,z+radius-1,AIR);
      box(x-radius+1,y,z-radius+1,x+radius-1,y,z+radius-1,floorBlock);
    };
    const corridor=(ax,az,bx,bz,y)=>{
      // Axis-aligned 3-wide galleries, four clear blocks, sealed boundaries.
      const x0=Math.min(ax,bx),x1=Math.max(ax,bx),z0=Math.min(az,bz),z1=Math.max(az,bz);
      for(let x=x0-2;x<=x1+2;x++)for(let z=z0-2;z<=z1+2;z++)for(let h=y;h<=y+5;h++)if(!writes.has(x+','+h+','+z))put(x,h,z,wall);
      box(x0-1,y+1,z0-1,x1+1,y+4,z1+1,AIR);box(x0-1,y,z0-1,x1+1,y,z1+1,floorBlock);
    };
    // A randomized spanning tree gives every room an exit. Optional loops vary
    // routes without making the layout depend on chunk generation order.
    const seen=new Set([0]),stack=[0];
    while(stack.length){const at=stack[stack.length-1],x=at%5,z=Math.floor(at/5),neighbors=[];
      for(const [dx,dz]of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,nz=z+dz,n=nz*5+nx;if(nx>=0&&nx<5&&nz>=0&&nz<5&&!seen.has(n))neighbors.push(n);}
      if(!neighbors.length){stack.pop();continue;}const next=r.pick(neighbors);seen.add(next);stack.push(next);edges.push([at,next]);
    }
    // Different architectural backbones, not only a new wall tint. Archives
    // and mines use long parallel galleries on a service spine; bastions have
    // a perimeter patrol route, cross-court and four side chambers. Crypts and
    // labyrinths retain irregular branching (with fewer loops in the maze).
    const edge=(a,b)=>{if(!edges.some(([x,z])=>x===a&&z===b||x===b&&z===a))edges.push([a,b]);};
    if(mine||site.theme==='archive'){
      edges.length=0;
      for(let row=0;row<5;row++)for(let col=0;col<4;col++)edge(row*5+col,row*5+col+1);
      const spine=mine?0:2;for(let row=0;row<4;row++)edge(row*5+spine,(row+1)*5+spine);
    }else if(site.theme==='bastion'){
      edges.length=0;
      for(let i=0;i<4;i++){edge(i,i+1);edge(20+i,21+i);edge(i*5,(i+1)*5);edge(i*5+4,(i+1)*5+4);edge(10+i,11+i);edge(i*5+2,(i+1)*5+2);}
      for(const [a,b]of [[6,5],[8,9],[16,15],[18,19]])edge(a,b);
    }
    for(let i=0;i<25;i++)for(const j of [i%5<4?i+1:-1,i<20?i+5:-1])if(j>=0&&r.chance(site.theme==='labyrinth'?.06:.2)&&!edges.some(([a,b])=>a===i&&b===j||a===j&&b===i))edges.push([i,j]);
    const types=['crypt','archive','cistern','armory','vault','forge','shrine','store','pillars'];
    const themed={ossuary:['crypt','crypt','crypt','shrine','vault','pillars'],archive:['archive','archive','store','forge','vault','pillars'],cistern:['cistern','cistern','cistern','shrine','store','pillars'],bastion:['armory','armory','forge','store','vault','pillars']};
    for(let i=0;i<25;i++){
      const x=(i%5-2)*10,z=(Math.floor(i/5)-2)*10,type=i===0?'entry':mine?(i%6===0?'ore_hall':'gallery'):r.pick(themed[site.theme]||types),radius=mine&&type==='gallery'||site.theme==='labyrinth'&&i%3===1?3:!mine&&i===12&&['bastion','cistern'].includes(site.theme)?5:4;
      room(x,z,site.y,radius,mine?5:site.theme==='bastion'&&i===12?9:5+(type==='vault'?2:0));rooms.push({x:site.x+x,y:site.y+1,z:site.z+z,type,index:i,radius});
    }
    // Carve connections after room shells, before furnishings; paths are real
    // walkable spaces, not disconnected diorama rooms.
    for(const [a,b]of edges)corridor((a%5-2)*10,(Math.floor(a/5)-2)*10,(b%5-2)*10,(Math.floor(b/5)-2)*10,site.y);
    for(const roomInfo of rooms){
      const x=roomInfo.x-site.x,z=roomInfo.z-site.z,y=site.y,type=roomInfo.type;
      // All furnishing stays off centerlines/doorways.
      for(const dx of [-2,2]){put(x+dx,y+1,z+2,mine?B.oak_log:wall);if(mine)box(x+dx,y+1,z+2,x+dx,y+3,z+2,B.oak_log);}
      if(mine){
        box(x-2,y+4,z+2,x+2,y+4,z+2,B.oak_planks);
        for(const dx of [-2,2])put(x+dx,y+2,z-2,roomInfo.index%2?B.iron_ore:B.coal_ore);
        if(type==='ore_hall'){chest(x+2,y+1,z+1);put(x-2,y+1,z-2,B.furnace);}
      }else if(type==='archive'){
        for(const dx of [-2,1])box(x+dx,y+1,z-2,x+dx+1,y+3,z-2,B.bookshelf);chest(x+2,y+1,z+1);
      }else if(type==='crypt'){
        for(const dx of [-2,2])box(x+dx,y+1,z-2,x+dx,y+1,z+1,B.sandstone_bricks);
      }else if(type==='cistern'){
        for(const dx of [-2,2]){put(x+dx,y,z-2,B.water);put(x+dx,y-1,z-2,wall);put(x+dx,y,z+2,B.water);put(x+dx,y-1,z+2,wall);}
      }else if(type==='vault'){chest(x+2,y+1,z+2,true);box(x-2,y+1,z-2,x-2,y+3,z-2,B.gold_block);}
      else if(type==='forge'){put(x-2,y+1,z-2,B.furnace);chest(x+2,y+1,z-2);}
      else if(type==='armory'){chest(x+2,y+1,z+2);put(x-2,y+1,z-2,B.iron_block);}
      else if(type==='shrine'){put(x+2,y+1,z-2,wall);put(x+2,y+2,z-2,B.glowstone);}
      else if(type==='store')chest(x+2,y+1,z+2);
      // Intentional low lighting, with regular warm navigational landmarks.
      if(roomInfo.index%3===0||type==='entry')put(x-2,y+3,z+2,B.glowstone);
      if(roomInfo.index>0&&roomInfo.index%4===0){
        const mob=mine?r.pick(['zombie','creeper','skeleton']):r.pick(['zombie','skeleton','skeleton','creeper','cave_spider']);
        tile(x+2,y+1,z+2,B.spawner,{type:'spawner',mob,cooldown:40+r.int(80),encounter:site.kind,site:site.id,charges:3});
      }
      if(roomInfo.index%5===2){put(x+1,y,z-1,B.spike_trap);put(x+2,y,z-1,B.spike_trap);}
      // A visible, avoidable pit branch. Centerlines remain complete.
      if(roomInfo.index%7===3){box(x-2,y-3,z+1,x-1,y,z+2,AIR);box(x-2,y-4,z+1,x-1,y-4,z+2,wall);put(x-2,y-3,z+1,B.cactus);}
    }
    // Service level: lower galleries, storage and ore faces in the giant mine.
    if(mine){
      const lower=site.y-8;corridor(-12,28,20,28,lower);corridor(0,28,0,10,lower);corridor(20,28,20,10,lower);corridor(-20,20,-20,28,site.y);
      for(const x of [0,20]){room(x,10,lower,4,5);corridor(x,10,x,28,lower);chest(x+2,lower+1,8);put(x-2,lower+3,12,B.glowstone);rooms.push({x:site.x+x,y:lower+1,z:site.z+10,type:'deep_store',radius:4,index:rooms.length});}
      for(let i=0;i<=8;i++){const x=-20+i,h=site.y-i;box(x,h+1,27,x,h+4,29,AIR);box(x,h,27,x,h,29,B.spruce_planks);}
    }
    // Surface ruin and a continuous three-wide return stair, never a sealed box.
    const depth=site.entranceH-site.y,end=-36+depth;
    for(let i=0;i<=depth;i++){const x=-36+i,h=site.entranceH-i;box(x-1,h,-38,x+1,h+5,-34,wall);}
    for(let i=0;i<=depth;i++){const x=-36+i,h=site.entranceH-i;box(x,h+1,-37,x,h+4,-35,AIR);box(x,h,-37,x,h,-35,B.stone_bricks);}
    corridor(end,-36,end,-28,site.y);corridor(end,-28,-20,-28,site.y);corridor(-20,-28,-20,-20,site.y);
    // Re-open lower stair approach after corridors which meet its landing.
    for(let i=Math.max(0,depth-5);i<=depth;i++){const x=-36+i,h=site.entranceH-i;box(x,h+1,-37,x,h+4,-35,AIR);box(x,h,-37,x,h,-35,B.stone_bricks);}
    const top=site.entranceH;box(-38,top,-38,-36,top,-34,wall);box(-37,top+1,-37,-35,top+3,-35,AIR);
    for(const z of [-38,-34]){box(-38,top+1,z,-38,top+4,z,wall);put(-38,top+4,z,B.glowstone);}
    box(-39,top,-37,-39,top,-35,B.gravel);box(-40,top-1,-37,-40,top-1,-35,B.cobblestone);
    // Group final writes by ownership; modifying a generated neighbor is forbidden.
    const chunks=new Map();for(const p of writes.values()){const k=chunkKey(p.x>>4,p.z>>4);if(!chunks.has(k))chunks.set(k,{blocks:[],tiles:[]});chunks.get(k).blocks.push(p);}
    for(const [k,p]of tiles){const block=writes.get(k);if(!block||block.id!==B.spawner&&block.id!==B.chest)continue;chunks.get(chunkKey(p.x>>4,p.z>>4)).tiles.push(p);}
    const plan={site,rooms,edges,chunks,blocks:writes.size};this.stats.plans++;this.stats.lastMs=performance.now()-started;this.stats.maxMs=Math.max(this.stats.maxMs,this.stats.lastMs);this.stats.lastBlocks=writes.size;
    return this.remember(this.plans,key,plan,4);
  },
  decorate(c) {
    if(c.modified||Game.worldInfo?.rules?.structures===false||VoxelRuntime.dimensions.active!=='engine:overworld')return false;
    const site=this.forChunk(c.cx,c.cz);if(!site)return false;
    const part=this.plan(site).chunks.get(c.key);if(!part)return false;
    for(const p of part.blocks){const i=bidx(p.x&15,p.y,p.z&15);c.blocks[i]=p.id;c.meta[i]=p.meta;c.tiles.delete(i);}
    for(const p of part.tiles)c.tiles.set(bidx(p.x&15,p.y,p.z&15),JSON.parse(JSON.stringify(p.data)));
    c.recomputeHeights();return true;
  },
  locate(kind='dungeon') {
    if(VoxelRuntime.dimensions.active!=='engine:overworld')throw Error('Dungeon entrances are in the overworld.');
    let best=null,distance=Infinity;const rx=Math.floor(player.x/256),rz=Math.floor(player.z/256);
    for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++){
      const site=this.region(Terrain.seed,rx+a,rz+b);if(!site||kind!=='any'&&site.kind!==kind)continue;
      const d=Math.hypot(site.entrance.x-player.x,site.entrance.z-player.z);if(d<distance){best=site;distance=d;}
    }return best;
  }
};

const DungeonTraps = {
  active:new Map(),
  tick() {
    if(!Game.running||Game.paused||player.dead||Player.isCreative())return;
    const x=floor(player.x),y=floor(player.y-.05),z=floor(player.z),key=x+','+y+','+z;
    if(world.getBlock(x,y,z)===B.spike_trap&&world.getMeta(x,y,z)<2&&!this.active.has(key)&&this.active.size<32){
      world.setMeta(x,y,z,1);this.active.set(key,{x,y,z,ticks:16});HUD.message('Click! Spike plate — move away.');
    }
    for(const [key,t]of this.active){
      if(world.getBlock(t.x,t.y,t.z)!==B.spike_trap){this.active.delete(key);continue;}
      if(--t.ticks>0)continue;
      if(Math.abs(player.x-t.x-.5)<.8&&Math.abs(player.z-t.z-.5)<.8&&Math.abs(player.y-t.y-1)<1.2)Player.damage(5,'was caught by a spike plate');
      world.setMeta(t.x,t.y,t.z,2);Particles.burst(t.x+.5,t.y+1,t.z+.5,5,[.65,.67,.62],2);this.active.delete(key);
    }
  },
  rearm(x,y,z){if(world.getMeta(x,y,z)===2){world.setMeta(x,y,z,0);HUD.message('Spike plate reset — stand clear.');}}
};
