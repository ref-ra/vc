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
    message.message('Pocket Realms: beacon and purple portal nearby. Aim and Use / right-click.');
  }
  ctx.hook('start',prepareWorld);
  ctx.hook('ready',populate);
  if (game.running) { prepareWorld(); if (game.ready) populate(); }

  // HTML/CSS assets use owned DOM, not a separate UI or asset runtime.
  const note = document.createElement('div');
  note.className = 'realm-note'; note.textContent = 'POCKET REALMS · beacon + portal';
  const shadow = ctx.ui.mount(note,ctx.package.text('style.css'));
  shadow.host.hidden = !game.running;
  ctx.hook('start',()=>{shadow.host.hidden=false;});
  ctx.hook('stop',()=>{shadow.host.hidden=true;});
};
