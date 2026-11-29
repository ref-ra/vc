const registerEntities = require('./lib/entities');
const registerDimension = require('./lib/dimension');
const config = require('./config.json');

exports.activate = function(ctx) {
  const game = ctx.systems.get('engine:Game');
  const player = ctx.systems.get('engine:player');
  registerEntities(ctx);
  registerDimension(ctx);

  // Only register reusable capabilities at activation. A new world clears
  // dimension instances, so install world content in lifecycle callbacks.
  function prepareWorld() {
    if (!ctx.discover().dimensions.some(d => d.id === 'starter:pocket'))
      ctx.dimensions.create('starter:pocket','starter:Pocket',{seed:config.seed});
  }
  let updateHelp = () => {};
  function populate() {
    prepareWorld();
    const existing = ctx.entities.list();
    const x = player.x + 3, z = player.z;
    const world = ctx.systems.get('engine:world');
    const ground = (px,pz) => world.isLoaded(Math.floor(px),Math.floor(pz)) ? world.getHeight(Math.floor(px),Math.floor(pz)) : player.y;
    const y = ground(x,z);
    if (!existing.some(o => o.constructor === ctx.classes.get('starter:Beacon')))
      ctx.entities.spawn('starter:Beacon',{x,y,z});
    if (!existing.some(o => o.constructor === ctx.classes.get('starter:Portal')))
      ctx.entities.spawn('starter:Portal',{x,y:ground(x,z+3),z:z+3,destination:ctx.dimensions.current()==='starter:pocket'?'engine:overworld':'starter:pocket'});
    const message = ctx.systems.get('engine:HUD');
    message.message('Pocket Realm demo: use the spawned PURPLE RING. No obsidian or flint & steel. Right-click / tap Use.');
    updateHelp();
  }
  ctx.hook('start',prepareWorld);
  ctx.hook('ready',populate);
  if (game.running) { prepareWorld(); if (game.ready) populate(); }

  // HTML/CSS assets use owned DOM, not a separate UI or asset runtime.
  const note = document.createElement('div');
  note.className = 'realm-note';
  const shadow = ctx.ui.mount(note,ctx.package.text('style.css'));
  shadow.host.hidden = !game.running;
  updateHelp = function() {
    const portal=ctx.entities.list().find(o=>o.constructor===ctx.classes.get('starter:Portal'));
    let location='Loading: the purple ring appears when the world is ready.';
    if(portal) {
      const dx=portal.x-player.x, dz=portal.z-player.z;
      const direction=ctx.systems.get('engine:Player').lookDir();
      const angle=Math.atan2(-direction[2]*dx+direction[0]*dz,direction[0]*dx+direction[2]*dz)*180/Math.PI;
      const hint=Math.abs(angle)>120?'behind you':angle>20?'to your right':angle< -20?'to your left':'ahead';
      location='Ring '+Math.round(Math.hypot(dx,dz))+' blocks '+hint+' · X '+Math.floor(portal.x)+' Y '+Math.floor(portal.y)+' Z '+Math.floor(portal.z);
    }
    note.textContent='POCKET REALM DEMO — NOT THE NETHER\nNo obsidian / flint & steel. Aim at the purple ring, then right-click / tap Use.\n'+location;
  };
  updateHelp();
  let helpTicks=0;
  ctx.hook('tick',()=>{if(++helpTicks%10===0)updateHelp();});
  ctx.hook('start',()=>{shadow.host.hidden=false;updateHelp();});
  ctx.hook('stop',()=>{shadow.host.hidden=true;});
};
