/* Seeded, chunk-owned surface settlements. Plans never edit resident neighbors. */
const LifeSites={
  cache:new Map(),plans:new Map(),
  names:['Market Cross','Twin Courts','Long Green','Citadel Ward','Orchard Ring','Riverside Row','Three Commons','Crescent Yard','Four Gates','Craft Quarter','Watch Hill','Garden Borough'],
  layouts:[
    [[-20,-17],[0,-20],[20,-17],[-20,6],[20,6],[0,22]],
    [[-24,-20],[-9,-20],[13,-22],[27,-7],[-24,4],[-9,19],[12,20]],
    [[-21,-25],[0,-25],[21,-25],[-21,-8],[21,-8],[-21,14],[21,14]],
    [[-20,-20],[0,-20],[20,-20],[-20,0],[20,0],[-20,20],[0,20],[20,20]],
    [[-24,-16],[-8,-24],[12,-24],[26,-8],[-26,4],[-13,21],[8,24],[25,14]],
    [[-23,-22],[-6,-22],[12,-22],[26,-7],[-23,7],[-6,22],[12,22]],
    [[-25,-24],[-9,-24],[13,-23],[27,-8],[-25,0],[-25,19],[-7,22],[14,22]],
    [[-26,-19],[-8,-25],[12,-22],[26,-6],[23,14],[5,25],[-17,19]],
    [[-24,-24],[-5,-24],[17,-24],[-24,-5],[22,-3],[-24,18],[-4,23],[19,21]],
    [[-25,-21],[-9,-21],[9,-21],[25,-21],[-23,4],[-7,23],[11,23],[27,5]],
    [[-23,-25],[-4,-25],[18,-25],[-26,-5],[26,-2],[-20,18],[0,24],[20,18]],
    [[-26,-22],[-8,-25],[13,-24],[27,-7],[-25,1],[-22,20],[-3,24],[18,20]]
  ],
  outpostNames:['Axe Camp','Split Stockade','Ranger Yard','Broken Keep','Twin Bastions','Long Barracks','Quarry Fort','Watch Ring','Caravan Trap','Three Towers','Timber Redoubt','Leader Stronghold'],
  // Independently arranged camps: axe lodges, split courts, range wings,
  // keep compound, paired bastions, long barracks, quarry rim, watch ring,
  // caravan ambush lane, triangular forts, timber zigzag, leader precinct.
  // Entries carry their own footprint; these are not town subsets/rotations.
  outpostLayouts:[
    [[-18,-16,5,4],[17,-11,4,3],[-11,17,3,4]],
    [[-23,-20,4,4],[-23,5,4,5],[20,-17,5,3],[20,18,4,4]],
    [[-24,-23,4,3],[-24,-6,4,3],[-24,15,4,4],[12,-22,6,3],[20,16,4,5]],
    [[0,-23,6,5],[-22,-6,4,4],[22,-6,4,4],[-14,20,4,3],[15,20,4,3]],
    [[-21,-21,6,5],[21,18,6,5],[-23,17,3,3],[22,-20,3,3]],
    [[-22,-22,4,4],[-6,-22,3,4],[15,-22,6,4],[-21,12,5,6],[16,17,6,3]],
    [[-24,-20,3,5],[-9,-25,3,3],[15,-21,5,3],[25,-4,3,3],[19,18,4,4],[-17,21,5,3]],
    [[0,-25,3,3],[22,-14,3,4],[24,10,3,3],[6,25,4,3],[-18,20,3,3],[-25,-4,3,5]],
    [[-23,-23,5,3],[20,-24,4,3],[-24,-5,4,3],[22,9,5,3],[-21,19,4,4],[15,26,6,3]],
    [[0,-24,5,4],[-23,17,5,4],[23,17,5,4],[-20,-7,3,3],[20,-7,3,3]],
    [[-24,-22,4,4],[-7,-13,3,3],[14,-24,5,3],[25,-7,3,3],[-22,12,5,3],[-5,25,3,3],[17,17,4,4]],
    [[0,-24,6,5],[-24,-18,3,3],[24,-18,3,3],[-23,2,4,4],[23,2,4,4],[-17,23,5,3],[17,23,5,3]]
  ],
  region(seed,rx,rz){
    const key=String(seed)+':'+Terrain.worldType+':'+rx+':'+rz;if(this.cache.has(key))return this.cache.get(key);
    const r=new Rand(hashString(key+':life-sites:1'));let site=null;
    if(r.chance(.62)){
      const x=rx*768+176+r.int(400),z=rz*768+176+r.int(400),kind=r.chance(.65)?'life_town':'bandit_outpost';
      const samples=[];for(let a=-42;a<=42;a+=14)for(let b=-42;b<=42;b+=14)samples.push(Terrain.sample(x+a,z+b));
      const low=Math.min(...samples.map(s=>s.h)),high=Math.max(...samples.map(s=>s.h));
      let valid=low>=SEA_LEVEL+1&&high<=99&&high-low<=5&&samples.every(s=>![BIO_OCEAN,BIO_DEEP_OCEAN,BIO_TRENCH,BIO_MARSH,BIO_MOUNTAINS,BIO_HIDDEN_HIGHLANDS,BIO_HIDDEN_FOREST,BIO_ANTARCTIC,BIO_POLAR_OCEAN].includes(s.biome));
      // No interpenetrating dungeon stairs or old discoveries in this footprint.
      if(valid)for(let a=-3;a<=3&&valid;a++)for(let b=-3;b<=3&&valid;b++){
        const cx=(x>>4)+a,cz=(z>>4)+b;
        if(DungeonWorld.forChunk(cx,cz)||Structures.candidate(Terrain.seed,cx,cz))valid=false;
      }
      if(valid)site={id:'life.'+rx+'.'+rz+'.'+(hashString(String(seed))>>>0).toString(36),kind,x,z,y:high+1,variant:r.int(12),seed:hashString(key+':plan'),name:''};
      if(site)site.name=(kind==='life_town'?this.names:this.outpostNames)[site.variant]+' '+((hashString(key+':name')>>>0)%900+100);
    }
    return DungeonWorld.remember(this.cache,key,site,64);
  },
  forChunk(cx,cz){const s=this.region(Terrain.seed,Math.floor(cx*16/768),Math.floor(cz*16/768));return s&&Math.abs(cx*16+8-s.x)<52&&Math.abs(cz*16+8-s.z)<52?s:null;},
  locate(kind){
    if(VoxelRuntime.dimensions.active!=='engine:overworld')throw Error('Life settlements are in the overworld.');
    if(Game.worldInfo.rules?.structures===false)throw Error('Structures are disabled in this world.');
    let best=null,dist=Infinity;const rx=Math.floor(player.x/768),rz=Math.floor(player.z/768);
    for(let a=-4;a<=4;a++)for(let b=-4;b<=4;b++){const s=this.region(Terrain.seed,rx+a,rz+b);if(!s||s.kind!==kind)continue;const d=Math.hypot(s.x-player.x,s.z-player.z);if(d<dist){dist=d;best=s;}}
    return best;
  },
  plan(site){
    const key=[site.id,site.variant,site.kind,site.seed,site.x,site.y,site.z].join(':');if(this.plans.has(key))return this.plans.get(key);
    const writes=new Map(),tiles=[],r=new Rand(site.seed),houses=[],posts=[],roads=new Set(),blocked=new Set(),y=site.y-1,town=site.kind==='life_town',v=site.variant;
    const put=(x,h,z,id,meta=0)=>{if(Math.abs(x)>40||Math.abs(z)>40||h<1||h>115)throw Error('Life site bounds');writes.set(x+','+h+','+z,{x:site.x+x,y:h,z:site.z+z,id,meta});};
    const box=(x0,h0,z0,x1,h1,z1,id)=>{for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)for(let h=h0;h<=h1;h++)put(x,h,z,id);};
    // Low-slope sites get supported foundations and a walkable common grade.
    for(let x=-38;x<=38;x++)for(let z=-38;z<=38;z++){const h=Terrain.heightAt(site.x+x,site.z+z);box(x,Math.max(1,Math.min(h,y)-2),z,x,y,z,B.dirt);put(x,y,z,B.grass_block);box(x,y+1,z,x,y+15,z,AIR);}
    const wood=[B.oak_planks,B.spruce_planks,B.birch_planks][v%3],wall=v%3===0?B.cobblestone:v%3===1?B.stone_bricks:wood;
    const building=(x,z,rx,rz,i,tower=false)=>{
      const h=tower?7:4+(i+v)%2;
      box(x-rx,y+1,z-rz,x+rx,y+h,z+rz,wall);box(x-rx+1,y+1,z-rz+1,x+rx-1,y+h-1,z+rz-1,AIR);box(x-rx,y,z-rz,x+rx,y,z+rz,wood);
      box(x-rx,y+h,z-rz,x+rx,y+h,z+rz,wood);
      if(!tower&&(i+v)%3!==0)for(let k=1;k<=rx;k++)box(x-rx+k,y+h+k,z-rz,x+rx-k,y+h+k,z+rz,wood);
      // Clear two-wide open doorways: NPCs use real paths, never phase through walls.
      box(x,y+1,z+rz,x+1,y+3,z+rz,AIR);put(x-rx,y+2,z,B.glass);put(x+rx,y+2,z,B.glass);put(x-rx+1,y+1,z-rz+1,(i+v)%3===0?B.furnace:B.crafting_table);put(x+rx-1,y+2,z-rz+1,B.glowstone);
      for(let xx=x-rx;xx<=x+rx;xx++)for(let zz=z-rz;zz<=z+rz;zz++)blocked.add(xx+','+zz);
      blocked.delete(x+','+(z+rz));blocked.delete((x+1)+','+(z+rz));
      const home={x:site.x+x+.5,y:site.y,z:site.z+z+.5},door={x,z:z+rz+1};
      for(const [xx,zz]of [[x-rx,z-rz],[x+rx,z-rz],[x-rx,z+rz],[x+rx,z+rz]])box(xx,y+1,zz,xx,y+h-1,zz,B.oak_log);
      if(!tower&&i===0&&!town){const xx=x+rx-1,zz=z-rz+1;put(xx,y+1,zz,B.chest);tiles.push({x:site.x+xx,y:y+1,z:site.z+zz,data:{type:'chest',slots:Terrain.lootChest(r,'dungeon')}});}
      houses.push({x,z,rx,rz,h,home,door,tower});return home;
    };
    const chosen=town?this.layouts[v]:this.outpostLayouts[v];
    for(const [i,[x,z,rx,rz]]of chosen.entries())building(x,z,rx??3+(i+v)%2,rz??3+(i*2+v)%2,i);
    const corners=[[-33,-32],[33,-32],[-33,30],[33,30]],towerCount=town?2+v%3:2+Math.floor(v/4);
    for(let i=0;i<towerCount;i++){const [x,z]=corners[(i+v)%4];building(x,z,2,2,20+i,true);posts.push({x:site.x+x,y:site.y,z:site.z+z+4});}
    // Different palisade lengths, gaps and bastions; gates align with road exits.
    for(let x=-37;x<=37;x++)if(Math.abs(x)>3){if(town?v%3!==1:true)box(x,y+1,-37,x,y+2+(v%2),-37,B.oak_log);if(v%3!==2)box(x,y+1,37,x,y+2,37,B.oak_log);}
    if(v%2||!town)for(let z=-36;z<=36;z++)if(Math.abs(z)>3){box(-37,y+1,z,-37,y+2,z,B.oak_log);box(37,y+1,z,37,y+2,z,B.oak_log);}
    // Connected roads are found around actual building footprints. Interiors
    // connect through their open doorway; furnishings stay off that route.
    const connect=(tx,tz)=>{
      const queue=[[0,0]],prev=new Map([['0,0',null]]);let end=null;
      for(let k=0;k<queue.length;k++){const [x,z]=queue[k],key=x+','+z;if(x===tx&&z===tz){end=key;break;}for(const [dx,dz]of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,nz=z+dz,n=nx+','+nz;if(Math.abs(nx)>36||Math.abs(nz)>36||blocked.has(n)||prev.has(n))continue;prev.set(n,key);queue.push([nx,nz]);}}
      if(!end)throw Error('Disconnected life building '+v+' '+tx+','+tz);
      for(let key=end;key;key=prev.get(key)){roads.add(key);const [x,z]=key.split(',').map(Number);put(x,y,z,B.gravel);}
    };
    for(const h of houses)connect(h.door.x,h.door.z);
    for(const [x,z]of [[0,-36],[0,36],[-36,0],[36,0]])connect(x,z);
    box(-4,y,-4,4,y,4,town?B.stone_bricks:B.gravel);
    // Square fountain/firepit, benches and lamps leave cross-axis paths open.
    box(-3,y+1,-3,-2,y+1,-2,B.cobblestone);put(-3,y+2,-3,town?B.glowstone:B.fire);
    for(const [x,z]of [[6,6],[-6,6],[6,-6],[-6,-6]]){box(x,y+1,z,x,y+3,z,B.oak_log);put(x,y+4,z,B.glowstone);}
    for(let i=0;i<3+v%4;i++){const x=-5+i*3;put(x,y+1,9,B.oak_planks);}
    // An ordinary native chest tile carries a deterministic generation marker.
    // Its metadata survives native/worker save paths; old chunks without this
    // marker never acquire phantom inhabitants just because the seed matches.
    put(-2,y+1,-3,B.chest);tiles.push({x:site.x-2,y:y+1,z:site.z-3,data:{type:'chest',slots:town?new Array(27).fill(null):Terrain.lootChest(r,'discovery'),lifeSite:site.id}});
    // Gate approaches descend by at most one block per step into surrounding
    // terrain, so raiders/visitors can reach a raised foundation naturally.
    for(const [dx,dz]of [[1,0],[-1,0],[0,1],[0,-1]]){
      const end=Terrain.heightAt(site.x+dx*40,site.z+dz*40);
      for(let k=34;k<=40;k++){const h=Math.round(lerp(y,end,(k-34)/6));for(let side=-2;side<=2;side++){
        const x=dx*k+dz*side,z=dz*k+dx*side;box(x,h+1,z,x,y+8,z,AIR);box(x,Math.min(h,y)-3,z,x,h,z,B.dirt);put(x,h,z,B.gravel);
      }}
    }
    const chunks=new Map();for(const p of writes.values()){const k=chunkKey(p.x>>4,p.z>>4);if(!chunks.has(k))chunks.set(k,[]);chunks.get(k).push(p);}
    return DungeonWorld.remember(this.plans,key,{site,houses,posts,roads,chunks,tiles,blocks:writes.size},2);
  },
  decorate(c){
    if(c.modified||Game.worldInfo?.rules?.structures===false||VoxelRuntime.dimensions.active!=='engine:overworld')return false;
    const site=this.forChunk(c.cx,c.cz);if(!site)return false;const part=this.plan(site).chunks.get(c.key);if(!part)return false;
    for(const p of part){const i=bidx(p.x&15,p.y,p.z&15);c.blocks[i]=p.id;c.meta[i]=p.meta;c.tiles.delete(i);}for(const p of this.plan(site).tiles)if((p.x>>4)===c.cx&&(p.z>>4)===c.cz)c.tiles.set(bidx(p.x&15,p.y,p.z&15),JSON.parse(JSON.stringify(p.data)));c.lifeSite={...site};c.recomputeHeights();return true;
  }
};
