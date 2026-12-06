/* Solid native held/dropped tools. Batched cuboids, one existing atlas material.
   Custom/mod item names retain their own sprite path. */
const SolidTools = {
  supports(item){return item?.name==='shield'||!!(item?.tool&&TOOL_TIERS[item.tool.tier]&&item.name===item.tool.tier+'_'+item.tool.kind&&['sword','pickaxe','axe','shovel','hoe'].includes(item.tool.kind));},
  geometry(item,sky,light,b) {
    const kind=item.tool.kind,tier=item.tool.tier;
    const metal={wooden:'oak_planks',stone:'cobblestone',iron:'iron_block',golden:'gold_block',diamond:'diamond_block'}[tier]||'iron_block';
    const cl=Array.from({length:4},()=>[sky,light,3]);
    const box=(x0,y0,z0,x1,y1,z1,texture)=>{
      const tile=Atlas.index(texture);for(let f=0;f<6;f++)Mesher.emitFace(b,f,x0,y0,z0,x1,y1,z1,tile,cl,WHITE_RGB,FACE_SHADE[f],null,false);
    };
    if(kind==='shield'){
      box(-.16,0,-.045,.16,.40,.025,'spruce_planks');
      for(const x of [-.18,.16])box(x,-.01,-.05,x+.02,.41,.04,'iron_block');
      box(-.16,.40,-.05,.16,.425,.04,'iron_block');box(-.16,-.025,-.05,.16,0,.04,'iron_block');
      box(-.13,-.06,-.04,.13,-.025,.025,'spruce_planks');box(-.09,-.085,-.04,.09,-.06,.025,'iron_block');
      box(-.13,.09,.025,.13,.12,.045,'iron_block');box(-.13,.29,.025,.13,.32,.045,'iron_block');
      box(-.045,.16,.025,.045,.25,.085,'iron_block');box(-.025,.11,-.09,.025,.29,-.045,'oak_log');
    }else{
      box(-.022,-.04,-.023,.022,.26,.023,'oak_log');
      if(kind==='sword'){
        box(-.035,-.055,-.035,.035,-.02,.035,metal);box(-.10,.11,-.035,.10,.145,.035,metal);
        box(-.032,.145,-.018,.032,.46,.018,metal);box(-.020,.46,-.014,.020,.50,.014,metal);box(-.009,.50,-.009,.009,.52,.009,metal);
        box(-.010,.17,-.022,.010,.45,-.018,'iron_block');
      }else if(kind==='pickaxe'){
        box(-.14,.25,-.035,.14,.29,.035,metal);box(-.18,.21,-.032,-.12,.26,.032,metal);box(.12,.21,-.032,.18,.26,.032,metal);
      }else if(kind==='axe'){
        box(-.025,.20,-.05,.12,.34,.05,metal);box(.10,.18,-.045,.16,.35,.045,metal);
      }else if(kind==='shovel'){
        box(-.065,.25,-.025,.065,.38,.025,metal);box(-.045,.38,-.025,.045,.415,.025,metal);
      }else if(kind==='hoe'){
        box(-.11,.27,-.032,.035,.305,.032,metal);box(-.14,.22,-.03,-.10,.29,.03,metal);
      }
    }
    const geometry=b.toGeometry();geometry.userData.solidTool=true;return geometry;
  }
};
