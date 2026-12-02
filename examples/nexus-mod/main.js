const createPortals=require('./lib/portals');
const createWeapons=require('./lib/weapons');
exports.activate=function(ctx){
  const get=n=>ctx.systems.get('engine:'+n),game=get('Game'),p=get('player');
  const portals=createPortals(ctx),weapons=createWeapons(ctx,portals);
  const panel=document.createElement('section');panel.setAttribute('aria-label','Nexus portals and weapons');
  panel.innerHTML='<div class="brand">NEXUS <span>LIVE PORTALS / ARMORY</span></div><div class="status"></div><div class="location"></div><div class="actions"><button data-action="toggle">Equip · V</button><button data-action="cycle">Switch · B</button><button data-action="reload">Reload · X</button><button data-action="move">Move portals · P</button><button data-action="fire">FIRE</button></div><div class="tip">Walk into the bright side. No click, frame or flint needed.</div>';
  const shadow=ctx.ui.mount(panel,ctx.package.text('style.css')),status=panel.querySelector('.status'),location=panel.querySelector('.location');
  let firing=false;
  ctx.patch('engine:Input','reset',function(next,...args){firing=false;return next(...args);});
  const allowed=()=>weapons.ready();
  function populate(){
    if(ctx.dimensions.current()!=='engine:overworld')return;
    if(portals.list().length!==2)portals.place();
    if(!ctx.entities.list().some(e=>e instanceof ctx.classes.get('nexus:Target'))){
      const b=portals.list()[1];if(b){const n=portals.normal(b),world=get('world');for(const side of [-1,1]){
        const x=b.x+n.x*4+Math.cos(b.yaw)*side*2,z=b.z+n.z*4-Math.sin(b.yaw)*side*2;
        if(world.isLoaded(Math.floor(x),Math.floor(z))){const y=world.getHeight(Math.floor(x),Math.floor(z));if(Math.abs(y-b.y)<3)ctx.entities.spawn('nexus:Target',{x,y,z});}
      }}
    }
    get('HUD').message('NEXUS: walk through cyan/orange windows. V equips a gun; hold Mine / left-click to fire. X reloads. P moves portals.');
  }
  const actions={toggle:weapons.toggle,cycle:weapons.cycle,reload:weapons.reload,move:()=>{if(allowed())portals.place();}};
  for(const [name,fn]of Object.entries(actions))panel.querySelector('[data-action="'+name+'"]').onclick=()=>{fn();refresh();};
  const fire=panel.querySelector('[data-action="fire"]');
  fire.onpointerdown=e=>{e.preventDefault();if(!allowed())return;fire.setPointerCapture(e.pointerId);firing=true;weapons.fire();};
  fire.onpointerup=fire.onpointercancel=fire.onlostpointercapture=()=>firing=false;
  ctx.events.onEngine('unlock',()=>firing=false);
  ctx.events.onEngine('keypress',code=>{if(!allowed())return;const name={KeyV:'toggle',KeyB:'cycle',KeyX:'reload',KeyP:'move'}[code];if(name)actions[name]();});
  function refresh(){
    const visible=game.running&&game.ready&&ctx.dimensions.current()==='engine:overworld';shadow.host.hidden=!visible;
    const s=weapons.state,spec=weapons.specs[s.weapon];
    status.textContent=s.armed?spec.name+' · '+s.ammo[s.weapon]+' / '+spec.capacity+(s.reload?' · RELOADING':'')+(s.hitTime?' · HIT ✕':''):'Gun holstered · normal building enabled';
    panel.querySelector('[data-action="toggle"]').textContent=s.armed?'Holster · V':'Equip · V';
    const pair=portals.list();location.textContent=pair.length===2?pair.map(e=>{const a=Math.atan2(e.x-p.x,e.z-p.z)-p.yaw;const angle=Math.atan2(Math.sin(a),Math.cos(a));const hint=Math.abs(angle)<Math.PI/3?'behind':Math.abs(angle)>2*Math.PI/3?'ahead':angle>0?'right':'left';return (e.slot?'ORANGE':'CYAN')+' '+Math.round(Math.hypot(e.x-p.x,e.z-p.z))+'m '+hint+' · '+Math.floor(e.x)+', '+Math.floor(e.y)+', '+Math.floor(e.z);}).join(' / '):'Find open flat ground, then Move portals / P.';
    panel.querySelector('.tip').textContent=game.paused?'Paused — Back to Game to play.':s.armed?'Hold left-click / Mine / FIRE · B switch · X reload · infinite reserve ammo':'Walk into the bright side. No click, frame or flint needed.';
  }
  ctx.hook('ready',populate);
  ctx.hook('start',()=>{weapons.reset();portals.reset();firing=false;});
  ctx.hook('stop',()=>{weapons.reset();portals.reset();firing=false;refresh();});
  ctx.hook('update',dt=>{if(ctx.dimensions.current()==='engine:overworld'){portals.traverse(dt);weapons.update(dt);if(firing&&get('Input').active())weapons.fire();}else{firing=false;portals.reset();}});
  ctx.hook('beforeRender',args=>{
    weapons.model.visible=false;
    if(game.running&&game.ready&&ctx.dimensions.current()==='engine:overworld')portals.render(args);
    weapons.present();refresh();
  });
  // Discoverable author/debug API; all objects and functions are still owned by this mod.
  ctx.systems.register('nexus:demo',{portals,weapons,populate});
  if(game.running&&game.ready)populate();refresh();
};
