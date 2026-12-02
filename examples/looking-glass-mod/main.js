const createItems=require('./lib/items');
const createPortals=require('./lib/portals');
const createMirrors=require('./lib/mirrors');
exports.activate=function(ctx){
  for(const key of ['engine:Interaction.update','engine:Interaction.use','engine:Entities.itemGeometry','engine:Atlas.getIcon'])if(window.VoxelRuntime.patches.has(key))throw Error('Looking Glass needs '+key+'. Disable Nexus or any mod patching this method first; no items were registered.');
  const get=n=>ctx.systems.get('engine:'+n),game=get('Game'),p=get('player'),player=get('Player'),input=get('Input'),interaction=get('Interaction'),world=get('world'),hud=get('HUD');
  const item=createItems(ctx),portals=createPortals(ctx),mirrors=createMirrors(ctx,portals,item);
  let cooldown=0,shots=0;
  const playable=()=>game.running&&game.ready&&!game.paused&&!p.dead&&!get('Screens').isOpen();
  const ready=()=>playable()&&input.active();
  const armed=()=>player.held()?.name===item.GUN;
  const say=text=>hud.message(text);
  function validApproach(site){
    const T=get('THREE'),n=portals.normal(site),side=new T.Vector3(Math.cos(site.yaw),0,-Math.sin(site.yaw));
    if(site.y<1||site.y+4>=128)return false;
    for(const u of [-1,0,1])for(const distance of [.5,1]){
      const x=Math.floor(site.x+n.x*distance+side.x*u),z=Math.floor(site.z+n.z*distance+side.z*u);
      if(!world.isLoaded(x,z)||!world.getDef(x,site.y-1,z).solid||world.getDef(x,site.y-1,z).liquid)return false;
      for(let h=0;h<4;h++){const b=world.getDef(x,site.y+h,z);if(b.solid||b.liquid)return false;}
    }
    return true;
  }
  function siteFor(t){
    if(!t)return null;
    if(t.face===2){const site=portals.safeSite(t.x,t.z);return site?{...site,yaw:Math.round(Math.atan2(p.x-site.x,p.z-site.z)/(Math.PI/2))*Math.PI/2}:null;}
    const normals={0:[1,0],1:[-1,0],4:[0,1],5:[0,-1]},n=normals[t.face];if(!n)return null;
    const site={x:t.x+.5+n[0]*.52,z:t.z+.5+n[1]*.52,y:t.y,yaw:Math.atan2(n[0],n[1])};
    // A shot at head height finds the supported base below it, without carving.
    for(let down=0;down<=3;down++){const candidate={...site,y:t.y-down};if(validApproach(candidate))return candidate;}
    return null;
  }
  function shoot(slot,gesture=false){
    if(!(gesture?playable():ready())||(!armed()&&player.held()?.name!==item.GUN)||cooldown>0)return false;
    cooldown=.28;const eye=player.eye(),dir=player.lookDir(),t=interaction.raycast(...eye,...dir,48),site=siteFor(t);
    if(!site){say('Aim at flat loaded ground or a vertical wall with a clear, supported 3 × 4 approach. Ceiling/floor-facing portals are not supported.');return false;}
    if(!portals.place(slot===1?1:0,site)){say('Portals must be at least 3.5 blocks apart. Existing portals kept.');return false;}
    shots++;ctx.audio.play('ui-click');say((slot?'Orange':'Blue')+' portal placed'+(portals.list().length<2?' — shoot the other color to link.':'. Walk into the bright side.'));return true;
  }
  item.owned[0].onUse=()=>{shoot(1);return true;};
  item.owned[1].onUse=t=>{mirrors.place(t);return true;};
  ctx.patch('engine:Interaction','update',function(next,dt){
    if(!armed())return next(dt);
    const left=input.buttons[0],right=input.buttons[2],off=input.keys.KeyV;
    try{input.buttons[0]=input.buttons[2]=false;input.keys.KeyV=false;next(dt);}
    finally{input.buttons[0]=left;input.buttons[2]=right;if(off===undefined)delete input.keys.KeyV;else input.keys.KeyV=off;}
    interaction.breaking=null;interaction.highlight.visible=interaction.crack.visible=false;
    if(ready()){if(left)shoot(0);else if(right)shoot(1);}
  });
  ctx.patch('engine:Interaction','use',function(next,...args){if(player.held()?.name===item.GUN){shoot(1);return;}return next(...args);});
  const panel=document.createElement('section');panel.setAttribute('aria-label','Looking Glass portal gun and mirrors');
  panel.innerHTML='<div class="brand">LOOKING GLASS <span>PORTAL GUN + MIRRORS</span></div><p class="status"></p><div class="actions"><button data-action="blue">Blue · Mine / B</button><button data-action="orange">Orange · Use / N</button><button data-action="give">Get inventory items</button><button data-action="clear">Clear portals</button></div><p class="tip">Select Portal Gun in your hotbar. Mirror blocks: Use to place, Mine to pick up.</p>';
  const shadow=ctx.ui.mount(panel,ctx.package.text('style.css'));
  panel.querySelector('[data-action="blue"]').onclick=()=>shoot(0,true);panel.querySelector('[data-action="orange"]').onclick=()=>shoot(1,true);panel.querySelector('[data-action="give"]').onclick=()=>item.give();
  panel.querySelector('[data-action="clear"]').onclick=()=>{if(!game.running||game.paused)return;for(const e of portals.list())ctx.entities.destroy(e);portals.reset();say('Portal pair cleared. Mirror blocks kept.');};
  ctx.events.onEngine('keypress',code=>{if(ready()&&armed()&&['KeyB','KeyN'].includes(code))shoot(code==='KeyN'?1:0);});
  function reset(){cooldown=0;portals.reset();}
  function refresh(){
    shadow.host.hidden=!game.running||!game.ready||game.paused||p.dead||get('Screens').isOpen();
    panel.querySelector('.status').textContent=(armed()?'Portal gun selected':'Select the gun / mirror in your hotbar')+' · '+portals.list().length+'/2 portals · '+mirrors.list().length+'/4 mirrors';
    for(const action of ['blue','orange'])panel.querySelector('[data-action="'+action+'"]').disabled=!armed();
  }
  ctx.hook('start',reset);ctx.hook('stop',()=>{reset();refresh();});
  ctx.hook('ready',()=>{reset();item.give();});
  ctx.hook('update',dt=>{cooldown=Math.max(0,cooldown-dt);if(!game.paused)portals.traverse(dt);});
  ctx.hook('beforeRender',args=>{
    if(game.running&&game.ready){
      // One bounce only: mirrors and portal surfaces never sample one another.
      const list=mirrors.list(),saved=list.map(e=>e.mesh.visible);
      try{list.forEach(e=>e.mesh.visible=false);portals.render(args);}finally{list.forEach((e,i)=>e.mesh.visible=saved[i]);}
      mirrors.render(args);
    }
    refresh();
  });
  // Test/author API, with the same runtime ownership/lifecycle as the package.
  ctx.systems.register('looking_glass:tools',{item,portals,mirrors,shoot,siteFor,validApproach,reset,refresh,get shots(){return shots;}});
  if(game.running&&game.ready)item.give();refresh();
};
