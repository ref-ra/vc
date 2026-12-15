const Structures = {
  additions:['windmill','watermill','hunting_lodge','desert_temple','forest_ruins','quarry','orchard','caravanserai','signal_tower','herbalist_hut','ruined_keep','monastery'],
  kinds:['dungeon','portal','cabin','watchtower','well','camp','stone_circle','shrine','obelisk','waystation','cellar','mineshaft','arch','cache','shipwreck','abandoned_house','hamlet','bell_tower','aqueduct','crypt','greenhouse','survey_camp','windmill','watermill','hunting_lodge','desert_temple','forest_ruins','quarry','orchard','caravanserai','signal_tower','herbalist_hut','ruined_keep','monastery'],
  candidate(seed,cx,cz){
    if(Math.abs(cx)<4&&Math.abs(cz)<4)return null;
    return this.regionCandidates(seed,Math.floor(cx/12),Math.floor(cz/12)).find(p=>p.cx===cx&&p.cz===cz)||null;
  },
  regionCandidates(seed,rx,rz){
    const rows=[];
    for(let slot=0;slot<2;slot++){
      const r=new Rand(hashString(seed+':discovery'+(slot?'-extra':'')+':'+rx+':'+rz)),cx=rx*12+2+r.int(8),cz=rz*12+2+r.int(8);
      if(!r.chance(slot?.55:.72)||Math.abs(cx)<4&&Math.abs(cz)<4||rows.some(p=>Math.max(Math.abs(cx-p.cx),Math.abs(cz-p.cz))<2))continue;
      rows.push({cx,cz,kind:this.kinds[r.int(this.kinds.length)],seed:hashString(seed+':site:'+cx+':'+cz)});
    }
    return rows;
  },
  biomeAllows(kind,biome){
    if([BIO_HIDDEN_HIGHLANDS,BIO_HIDDEN_FOREST,BIO_ANTARCTIC,BIO_POLAR_OCEAN].includes(biome))return false;
    if(kind==='shipwreck')return [BIO_OCEAN,BIO_DEEP_OCEAN,BIO_TRENCH].includes(biome);
    if([BIO_OCEAN,BIO_DEEP_OCEAN,BIO_TRENCH].includes(biome))return false;
    if(['obelisk','desert_temple','caravanserai'].includes(kind))return [BIO_DESERT,BIO_BADLANDS].includes(biome);
    if(['greenhouse','orchard','herbalist_hut','windmill'].includes(kind))return [BIO_PLAINS,BIO_FOREST,BIO_BIRCH,BIO_MEADOW].includes(biome);
    if(['hamlet','well','bell_tower','cabin','abandoned_house','waystation','watermill','hunting_lodge','monastery'].includes(kind))return ![BIO_MARSH,BIO_RAINFOREST,BIO_MOUNTAINS].includes(biome);
    if(kind==='aqueduct')return [BIO_PLAINS,BIO_MEADOW,BIO_DESERT,BIO_BADLANDS].includes(biome);
    return true;
  },
  decorate(c,cols){
    if(Game.worldInfo?.rules?.structures===false||VoxelRuntime.dimensions.active!=='engine:overworld')return false;
    const site=this.candidate(Terrain.seed,c.cx,c.cz);if(!site)return false;const r=new Rand(site.seed),region=Terrain.sample(c.cx*16+8,c.cz*16+8).biome;
    if([BIO_HIDDEN_HIGHLANDS,BIO_HIDDEN_FOREST,BIO_ANTARCTIC,BIO_POLAR_OCEAN].includes(region))return false;
    if(site.kind==='dungeon')return Terrain.placeDungeon(c,r)===true;
    if(site.kind==='portal'){const built=Terrain.placeRuinedPortal(c,cols,r)===true;if(built)c.discovery={kind:'portal',x:c.cx*16+8,y:Math.max(...cols.map(s=>s.h))+1,z:c.cz*16+8};return built;}
    const samples=[];for(let x=2;x<=14;x++)for(let z=2;z<=14;z++)samples.push(cols[x*16+z]);
    if(samples.some(s=>!s))return false;
    const lo=Math.min(...samples.map(s=>s.h)),hi=Math.max(...samples.map(s=>s.h));
    if(samples.every(s=>s.h<SEA_LEVEL-5)){
      if(hi<1||hi+8>=SEA_LEVEL||hi-lo>4)return false;
      return this.build('shipwreck',c,hi+1,r,{natural:true,cols});
    }
    const kind=site.kind==='shipwreck'?'abandoned_house':site.kind;
    if(samples.some(s=>s.h<SEA_LEVEL||s.h>110||!this.biomeAllows(kind,s.biome))||hi-lo>3)return false;
    return this.build(kind,c,hi+1,r,{natural:true,cols});
  },
  validatePlan(plan,c,y,kind,underground){
    const anchors=new Map(),natural=id=>id===AIR||id===B.water||id===B.snow||Blocks.byId[id].model==='cross';
    let supported=0;
    for(const p of plan.values()){
      const def=Blocks.byId[p.id],old=world.getBlock(p.x,p.y,p.z);
      if(old===B.lava||(underground&&old===B.water))return false;
      if(!underground&&p.y>=y&&!natural(old))return false;
      if(def.solid&&p.y<=y){const key=p.x+','+p.z,previous=anchors.get(key);if(!previous||p.y<previous.y)anchors.set(key,p);}
    }
    if(!anchors.size||(kind==='shipwreck'&&![...plan.values()].some(p=>world.getBlock(p.x,p.y,p.z)===B.water)))return false;
    for(const p of anchors.values()){
      const below=world.getDef(p.x,p.y-1,p.z);if(below.solid&&!below.liquid)supported++;
      else if(kind==='shipwreck'&&[1,2,3].some(d=>world.isSolid(p.x,p.y-d,p.z))){ /* Attached hull ribs may sit slightly above the seabed. */ }
      else return false; // No foundation that stops in midair or over a crack.
    }
    if(kind==='shipwreck'&&supported<Math.max(3,anchors.size*.2))return false;
    if(underground){let cover=0,total=0;for(const p of plan.values())if(p.id===AIR){total++;if(world.isSolid(p.x,p.y,p.z))cover++;}if(total&&cover/total<.7)return false;}
    return true;
  },
  build(kind,c,y,r,options={}){
    const underground=kind==='cellar'||kind==='mineshaft';if(underground)y=Math.max(9,y-18);
    if(y<2||y+13>=CHUNK_H||!this.kinds.includes(kind))return false;
    const variant=this.additions.includes(kind)?(options.variant??r.int(4)):0;
    if(!Number.isInteger(variant)||variant<0||variant>3)throw Error('Invalid structure variant');
    const v=variant,plan=new Map(),tiles=[];
    const ox=c.cx*16+8,oz=c.cz*16+8,put=(x,h,z,id,meta=0)=>{if(!Number.isInteger(id)||!Blocks.byId[id])throw Error('Unknown structure block in '+kind+': '+id);if(Math.abs(x)>6||Math.abs(z)>6||h+y<1||h+y>=127)throw Error('Structure exceeded footprint');const p={x:ox+x,y:y+h,z:oz+z,id,meta};plan.set(p.x+','+p.y+','+p.z,p);};
    const box=(x0,h0,z0,x1,h1,z1,id)=>{for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)for(let h=h0;h<=h1;h++)put(x,h,z,id);};
    const floorPad=(rad=3,block=B.cobblestone)=>{for(let x=-rad;x<=rad;x++)for(let z=-rad;z<=rad;z++){put(x,-1,z,block);for(let h=-2;h>=-4;h--){if(world.isSolid(ox+x,y+h,oz+z))break;put(x,h,z,block);}}};
    const region=world.getBiome(ox,oz);
    const loot=(x,h,z,rich=false)=>{put(x,h,z,B.chest);tiles.push({x:ox+x,y:y+h,z:oz+z,tile:{type:'chest',slots:Terrain.lootChest(r,rich?'portal':'discovery',region)}});};
    const post=(x,z,h=4,block=B.oak_log)=>box(x,0,z,x,h-1,z,block);
    const room=(wall=B.oak_planks,roof=B.spruce_planks)=>{floorPad();box(-3,0,-3,3,3,3,wall);box(-2,0,-2,2,3,2,AIR);for(let h=0;h<4;h++)box(-4+h,4+h,-4,4-h,4+h,4,roof);
      for(const x of [-3,3])for(const z of [-3,3])post(x,z,4,B.oak_log);
      box(0,0,-3,0,1,-3,AIR);put(-3,2,0,B.glass);put(3,2,0,B.glass);box(2,4,2,2,8,2,B.cobblestone);box(-1,-1,-5,1,-1,-4,B.cobblestone);};
    switch(kind){
      case 'shipwreck':{
        // Broken keel, exposed curved ribs, flooded hold, split deck and mast.
        for(let z=-6;z<=6;z++){
          const width=Math.abs(z)>4?1:Math.abs(z)>2?2:3;
          box(-width,0,z,width,0,z,B.spruce_planks);
          for(const side of [-1,1]){put(side*width,1,z,B.spruce_planks);if(z%3!==0)put(side*(width+1),2,z,B.oak_log);if(z<1&&z>-5)put(side*(width+1),3,z,B.oak_planks);}
          if(z<0||z>3)for(let x=-width;x<=width;x++)if(r.chance(.7))put(x,3,z,B.oak_planks);
        }
        box(0,1,-3,0,6,-3,B.spruce_log);box(0,5,-3,3,5,-3,B.spruce_log);put(2,4,-3,B.white_wool);put(3,4,-3,B.white_wool);
        for(const [x,z]of [[-2,1],[2,2],[-1,4]])put(x,1,z,B.mossy_cobblestone);loot(0,1,1,true);break;
      }
      case 'abandoned_house':{
        floorPad(4,B.mossy_cobblestone);box(-3,0,-3,3,3,3,B.oak_planks);box(-2,0,-2,2,3,2,AIR);
        for(const x of [-3,3])for(const z of [-3,3])post(x,z,5,B.spruce_log);
        for(let layer=0;layer<4;layer++)for(let x=-4+layer;x<=4-layer;x++)for(let z=-4;z<=4;z++)if((x*3+z+layer)%7!==0)put(x,4+layer,z,B.spruce_planks);
        box(-1,0,-3,0,2,-3,AIR);box(3,1,-1,3,3,1,AIR);put(-3,2,0,B.glass);put(-2,0,2,B.furnace);put(-2,1,2,B.bookshelf||B.brown_mushroom||B.dead_bush);loot(2,0,2);
        box(-1,0,1,0,0,1,B.oak_planks);put(0,1,1,B.white_wool);put(2,0,-1,B.mossy_cobblestone);break;
      }
      case 'hamlet':{
        // Three separate little ruined dwellings around a path and dry well.
        floorPad(6,B.dirt_path);
        for(const [cx,cz]of [[-4,-3],[4,-3],[3,4]]){
          box(cx-2,0,cz-2,cx+2,2,cz+2,B.cobblestone);box(cx-1,0,cz-1,cx+1,2,cz+1,AIR);put(cx,0,cz-2,AIR);put(cx,1,cz-2,AIR);
          for(let h=0;h<3;h++)for(let x=-2+h;x<=2-h;x++)for(let z=-2;z<=2;z++)if(r.chance(.84))put(cx+x,3+h,cz+z,B.spruce_planks);
          put(cx-2,1,cz,B.glass);put(cx+1,0,cz+1,B.crafting_table);
        }
        box(-1,0,1,1,0,3,B.stone_bricks);put(0,0,2,AIR);put(-1,1,2,B.mossy_cobblestone);loot(-4,0,-2);break;
      }
      case 'bell_tower':{
        floorPad(3,B.stone_bricks);box(-2,0,-2,2,7,2,B.stone_bricks);box(-1,0,-1,1,10,1,AIR);box(0,0,-2,0,2,-2,AIR);
        for(let h=0;h<8;h++){const [x,z]=[[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]][h];put(x,h,z,B.oak_planks);}
        for(const x of [-2,2])for(const z of [-2,2])post(x,z,11,B.mossy_cobblestone);
        box(-3,11,-3,3,11,3,B.spruce_planks);box(-2,12,-2,2,12,2,B.spruce_planks);put(0,9,0,B.gold_block);put(0,10,0,B.oak_log);loot(1,8,0);break;
      }
      case 'aqueduct':{
        floorPad(6,B.gravel);for(const x of [-5,0,5])for(const z of [-2,2])post(x,z,5,B.stone_bricks);
        for(let x=-6;x<=6;x++){put(x,5,-2,B.stone_bricks);put(x,5,2,B.stone_bricks);for(let z=-1;z<=1;z++)put(x,4,z,B.mossy_cobblestone);if(x<2)put(x,5,0,B.water);}
        for(const x of [-3,2]){box(x,3,-2,x+1,3,-2,B.stone_bricks);box(x,3,2,x+1,3,2,B.stone_bricks);}loot(5,0,0);break;
      }
      case 'crypt':{
        floorPad(4,B.stone_bricks);box(-4,0,-4,4,4,4,B.mossy_cobblestone);box(-3,0,-3,3,3,3,AIR);box(0,0,-4,0,2,-4,AIR);
        box(-2,0,-1,-2,0,2,B.stone_bricks);box(2,0,-1,2,0,2,B.stone_bricks);for(const x of [-2,2]){put(x,1,0,B.stone_slab||B.stone_bricks);put(x,2,0,B.torch);}
        box(-3,5,-3,3,5,3,B.stone_bricks);box(-1,6,-1,1,6,1,B.mossy_cobblestone);loot(0,0,3,true);break;
      }
      case 'greenhouse':{
        floorPad(4,B.cobblestone);for(const x of [-4,4])for(const z of [-4,4])post(x,z,4,B.oak_log);
        box(-3,0,-3,3,0,3,B.dirt);for(const x of [-4,4])box(x,1,-3,x,3,3,B.glass);for(const z of [-4,4])box(-3,1,z,3,3,z,B.glass);box(-4,4,-4,4,4,4,B.glass);box(0,1,-4,0,2,-4,AIR);
        for(const x of [-2,2])for(let z=-2;z<=2;z++)put(x,1,z,(x+z)%2?B.poppy:B.fern);box(0,0,-3,0,0,3,B.water);loot(3,1,3);break;
      }
      case 'survey_camp':{
        floorPad(4,B.gravel);for(const x of [-3,3])for(const z of [-3,3])post(x,z,3,B.spruce_log);box(-3,3,-3,3,3,3,B.white_wool);put(0,3,0,B.red_wool);box(-2,0,2,2,0,2,B.oak_planks);put(-2,1,2,B.crafting_table);put(2,1,2,B.furnace);loot(2,0,-2);put(-2,0,-2,B.bed,1);put(-1,0,-2,B.bed_head,1);break;
      }
      case 'windmill':{
        const width=2+v%2,height=6+(v>=2?2:0);floorPad(5,B.gravel);
        box(-width,0,-width,width,height,width,B.oak_planks);box(1-width,0,1-width,width-1,height-1,width-1,AIR);box(0,0,-width,0,2,-width,AIR);
        for(let h=0;h<=width;h++)box(-width+h,height+h,-width,width-h,height+h,width,B.spruce_planks);
        box(-4,height-1,-width-1,4,height-1,-width-1,B.white_wool);box(0,height-4,-width-1,0,height+2,-width-1,B.white_wool);put(0,height-1,-width-1,B.oak_log);
        box(-5,0,3,5,0,5,B.farmland);for(let x=-5;x<=5;x++)put(x,1,4,B.wheat,7);put(-1,0,0,B.crafting_table);loot(1,0,1);break;
      }
      case 'watermill':{
        const depth=2+v%2;floorPad(6,B.cobblestone);box(-5,0,-depth,0,3,depth,B.spruce_planks);box(-4,0,1-depth,-1,2,depth-1,AIR);box(-3,0,-depth,-3,1,-depth,AIR);box(-5,4,-depth-1,0,4,depth+1,B.spruce_planks);
        box(2,-1,-5,4,-1,5,B.stone_bricks);for(const x of [2,4])box(x,0,-5,x,0,5,B.stone_bricks);box(3,0,-4,3,0,4,B.water);
        for(let h=0;h<5;h++)for(let z=-2;z<=2;z++)if(h===0||h===4||Math.abs(z)===2||h===2||z===0)put(1,h,z,B.oak_log);
        if(v>=2){box(-5,0,4,0,0,5,B.oak_planks);for(const x of [-5,0])post(x,5,3);box(-5,3,4,0,3,5,B.white_wool);}loot(-4,0,1);put(-1,0,0,B.furnace);break;
      }
      case 'hunting_lodge':{
        room(B.spruce_planks,B.spruce_log);const side=v%2?1:-1;box(side>0?3:-6,0,-2,side>0?6:-3,2,2,B.oak_log);box(side>0?4:-5,0,-1,side>0?5:-4,1,1,AIR);box(side>0?3:-4,0,0,side>0?4:-3,1,0,AIR);
        if(v>=2){for(const x of [-3,3])post(x,-5,3);box(-3,3,-5,3,3,-4,B.spruce_planks);box(-3,-1,-5,3,-1,-4,B.oak_planks);}put(-2,0,1,B.furnace);put(0,0,2,B.bed,1);put(1,0,2,B.bed_head,1);loot(2,0,1);break;
      }
      case 'desert_temple':{
        const width=4+v%2,levels=4+(v>=2?2:0);floorPad(6,B.sandstone);for(let h=0;h<levels;h++){const w=Math.max(1,width-h);box(-w,h,-w,w,h,w,B.sandstone);}box(-1,0,-width,1,2,1,AIR);put(0,2,1,B.glowstone);loot(0,0,2,true);for(const x of [-width,width])post(x,-width,3+(v>=2?2:0),B.sandstone);break;
      }
      case 'forest_ruins':{
        const span=3+v%2;floorPad(5,B.mossy_cobblestone);for(const x of [-span,span])for(const z of [-span,span])post(x,z,3+(v>=2?2:0),B.stone_bricks);
        box(-span,0,span,span,1,span,B.mossy_cobblestone);box(-span,0,-span,-span,2,span,B.mossy_cobblestone);box(-span,4,span,span,4,span,B.stone_bricks);
        if(v>=2){box(0,0,-2,2,0,1,B.stone_bricks);put(1,1,0,B.gold_block);}else{box(-1,0,-1,1,0,1,B.dirt);put(0,1,0,B.fern);}loot(span-1,0,span-1);break;
      }
      case 'quarry':{
        const depth=3+v%2;floorPad(6,B.stone);box(-4,-depth,-4,4,1,4,AIR);box(-4,-depth-1,-4,4,-depth-1,4,B.stone);
        for(let h=0;h<=depth;h++)box(-1,-h,-5+h,1,-h,-5+h,B.cobblestone);for(const x of [-5,5])post(x,4,5+(v>=2?2:0));box(-5,4,4,5,4,4,B.spruce_log);box(0,-1,4,0,4,4,B.oak_log);put(0,-2,4,B.iron_block);
        for(const x of [-3,3])put(x,-depth,2,v>=2?B.gold_ore:B.iron_ore);loot(3,0,-5);break;
      }
      case 'orchard':{
        floorPad(6,B.grass_block);for(const x of [-4,0,4])for(const z of [-3,3]){post(x,z,3+(v%2));const h=3+v%2;box(x-1,h,z-1,x+1,h+1,z+1,v>=2?B.birch_leaves:B.oak_leaves);put(x,h-1,z,v>=2?B.birch_log:B.oak_log);}
        box(-5,0,-6,5,0,-6,B.oak_planks);if(v>=2){box(-5,0,-1,5,0,1,B.farmland);for(let x=-5;x<=5;x++){put(x,1,-1,B.carrot_crop,7);put(x,1,1,B.wheat,7);}put(0,0,0,B.water);}else box(-5,0,0,5,0,0,B.gravel);loot(5,0,5);break;
      }
      case 'caravanserai':{
        const wall=v%2?B.sandstone:B.cobblestone;floorPad(6,wall);for(const x of [-5,5])box(x,0,-5,x,3,5,wall);for(const z of [-5,5])box(-5,0,z,5,3,z,wall);box(-1,0,-5,1,2,-5,AIR);
        for(const x of [-4,4])box(x,3,-4,x,3,4,B.spruce_planks);box(-4,0,2,4,0,2,B.oak_planks);put(-4,1,2,B.crafting_table);put(4,1,2,B.furnace);
        if(v>=2){for(const x of [-2,2])for(const z of [-2,2])post(x,z,3,B.spruce_log);box(-2,3,-2,2,3,2,B.white_wool);}else{box(-1,-1,-1,1,-1,1,B.stone_bricks);put(0,0,0,B.water);}loot(4,0,4);break;
      }
      case 'signal_tower':{
        const height=6+v%2*2;floorPad(4,B.stone_bricks);for(const x of [-2,2])for(const z of [-2,2])post(x,z,height,B.oak_log);box(-2,height,-2,2,height,2,B.oak_planks);
        for(let h=0;h<height;h++)put(h%2?-1:0,h,0,B.oak_planks);for(const x of [-2,2])for(const z of [-2,2])put(x,height+1,z,B.stone_bricks);
        if(v>=2){post(0,0,height+5,B.oak_log);box(1,height+2,0,3,height+4,0,B.red_wool);}else{box(-1,height+1,-1,1,height+1,1,B.netherrack);put(0,height+2,0,B.fire);}loot(1,height+1,1);break;
      }
      case 'herbalist_hut':{
        room(B.birch_planks,B.oak_planks);const x=v%2?5:-5;box(x-1,0,-3,x+1,0,3,B.farmland);for(let z=-2;z<=2;z++)put(x,1,z,v>=2?B.carrot_crop:B.wheat,7);
        if(v>=2){for(const z of [-3,3])post(x,z,3,B.birch_log);box(x-1,3,-3,x+1,3,3,B.glass);}put(-2,0,1,B.crafting_table);put(2,0,1,B.bookshelf);loot(2,0,2);break;
      }
      case 'ruined_keep':{
        const height=3+v%2*2;floorPad(6,B.stone_bricks);for(const x of [-5,5])box(x,0,-5,x,height,5,B.mossy_cobblestone);for(const z of [-5,5])box(-5,0,z,5,height,z,B.stone_bricks);box(-1,0,-5,1,2,-5,AIR);box(3,1,5,5,height,5,AIR);
        const x=v>=2?-4:4;box(x-1,0,2,x+1,height+3,4,B.stone_bricks);box(x,0,2,x,height+2,3,AIR);put(x,height+3,3,B.glowstone);loot(-3,0,3,true);break;
      }
      case 'monastery':{
        const depth=3+v%2;floorPad(6,B.stone_bricks);box(-4,0,-depth,4,4,depth,B.stone_bricks);box(-3,0,1-depth,3,3,depth-1,AIR);box(0,0,-depth,0,2,-depth,AIR);for(let h=0;h<4;h++)box(-5+h,5+h,-depth-1,5-h,5+h,depth+1,B.spruce_planks);
        for(const x of [-3,3])box(x,0,-1,x,0,1,B.oak_planks);box(-3,0,depth-1,3,2,depth-1,B.bookshelf);put(0,3,0,B.glowstone);
        if(v>=2){for(const x of [-5,5])post(x,-5,4,B.stone_bricks);box(-5,4,-5,5,4,-4,B.stone_bricks);}loot(2,0,depth-2);break;
      }
      case 'cabin':room();put(-2,0,1,B.crafting_table);put(-2,0,2,B.furnace);loot(2,0,2);put(0,3,0,B.glowstone);break;
      case 'waystation':room(B.cobblestone,B.oak_planks);box(-2,0,1,2,0,1,B.oak_planks);put(-2,1,2,B.crafting_table);loot(2,0,2);break;
      case 'watchtower':floorPad(2);for(const x of [-2,2])for(const z of [-2,2])post(x,z,8);box(-2,4,-2,2,4,2,B.oak_planks);box(-2,8,-2,2,8,2,B.oak_planks);box(-2,9,-2,2,9,2,B.oak_log);box(-1,9,-1,1,9,1,AIR);for(let h=0;h<8;h++){const [x,z]=[[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]][h];box(x,h+1,z,x,h+2,z,AIR);put(x,h,z,B.oak_planks);}loot(1,9,1);break;
      case 'well':floorPad(2,B.stone_bricks);box(-1,-3,-1,1,-1,1,B.cobblestone);put(0,-2,0,B.water);put(0,-1,0,B.water);for(const x of [-1,1])for(const z of [-1,1])post(x,z,3,B.oak_log);box(-2,3,-2,2,3,2,B.oak_planks);break;
      case 'camp':floorPad(3,B.dirt);for(let z=-2;z<=2;z++){for(const x of [-2,2])put(x,0,z,B.white_wool);for(const x of [-1,1])put(x,1,z,B.white_wool);put(0,2,z,B.white_wool);}put(0,0,-2,AIR);put(0,0,2,AIR);put(4,0,0,B.crafting_table);loot(4,0,2);break;
      case 'stone_circle':floorPad(4,B.mossy_cobblestone);for(const[x,z]of [[-3,-3],[0,-4],[3,-3],[-4,0],[4,0],[-3,3],[0,4],[3,3]])post(x,z,2+r.int(3),r.chance(.5)?B.stone_bricks:B.mossy_cobblestone);put(0,0,0,B.chiseled_stone_bricks||B.stone_bricks);loot(0,-1,1);break;
      case 'shrine':floorPad(3,B.stone_bricks);for(const x of [-2,2])for(const z of [-2,2])post(x,z,4,B.stone_bricks);box(-3,4,-3,3,4,3,B.stone_bricks);put(0,3,0,B.glowstone);put(0,0,1,B.gold_block);loot(0,0,2);break;
      case 'obelisk':floorPad(3,B.sandstone);box(-2,0,-2,2,0,2,B.sandstone);box(-1,1,-1,1,5,1,B.sandstone);post(0,0,9,B.sandstone);put(0,9,0,B.glowstone);loot(2,0,2);break;
      case 'arch':floorPad(4,B.cobblestone);for(const x of [-3,3]){box(x,0,0,x,3,0,B.stone_bricks);put(x,4,0,B.mossy_cobblestone);}box(-2,5,0,2,5,0,B.stone_bricks);put(-2,4,0,B.stone_bricks);put(2,4,0,B.stone_bricks);loot(4,0,1);break;
      case 'cache':floorPad(2);box(-2,0,-2,2,1,2,B.mossy_cobblestone);box(-1,0,-1,1,1,1,AIR);loot(0,0,0);for(const[x,z]of [[-2,-2],[2,-2],[-2,2]])post(x,z,3,B.stone_bricks);break;
      case 'cellar':room(B.stone_bricks,B.mossy_cobblestone);box(-2,0,1,-2,2,2,B.bookshelf);put(2,0,1,B.furnace);loot(2,0,2);put(0,3,0,B.glowstone);break;
      case 'mineshaft':
        // Intersecting galleries, collapsed side branch and storage alcove.
        box(-2,-1,-6,2,4,6,B.stone);box(-1,0,-6,1,3,6,AIR);
        for(const z of [-5,0,5]){for(const x of [-1,1])post(x,z,3);box(-1,3,z,1,3,z,B.oak_planks);}
        box(-1,-1,-6,1,-1,6,B.spruce_planks);box(-1,0,5,0,1,6,B.gravel);put(1,2,-4,B.torch);
        box(-5,-1,-2,5,4,2,B.stone);box(-5,0,-1,5,3,1,AIR);for(const x of [-4,0,4]){for(const z of [-1,1])post(x,z,3);box(x,3,-1,x,3,1,B.oak_planks);}box(-5,-1,-1,5,-1,1,B.oak_planks);put(-3,2,0,B.glowstone);loot(4,0,0);break;
      default:return false;
    }
    if(options.natural&&!this.validatePlan(plan,c,y,kind,underground))return false;
    for(const p of plan.values())world.setBlockGen(p.x,p.y,p.z,p.id,p.meta);
    for(const p of tiles)world.setTileGen(p.x,p.y,p.z,p.tile);
    c.discovery={kind,x:ox,y,z:oz,variant};c.recomputeHeights();return true;
  }
};
