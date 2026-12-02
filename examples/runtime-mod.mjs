/* Architectural example, not an automatically installed gameplay feature.
   Serve the project over HTTP, start a world, then in the browser console:
   const sample = await import('./examples/runtime-mod.mjs');
   const ctx = await sample.installRuntimeExample();
   await ctx.dimensions.transition('sample:flat');
   See ../APIs.md for ownership, persistence, permissions and limitations. */
export async function installRuntimeExample(runtime = window.VoxelRuntime) {
  if (!runtime.systems['engine:Game'].running) throw new Error('Start a world first');
  const permissions = ['classes','systems','events','entities','physics','render','dimensions','workers'];
  return runtime.mods.load({id:'sample',version:'1.0.0',engine:'^1.0.0',permissions}, ctx => {
    const THREE = ctx.systems.get('engine:THREE');
    const Entity = ctx.classes.get('engine:RuntimeEntity');
    const Dimension = ctx.classes.get('engine:RuntimeDimension');
    const player = ctx.systems.get('engine:player');
    const blocks = ctx.systems.get('engine:Blocks');
    const stone = blocks.byName.stone.id;

    // The same bounded pool used by the engine; source-visible and closure-free.
    ctx.workers.register('sample.flat', {
      category:'world',
      validate:p => Number.isInteger(p.block) && p.block >= 0 && p.block < blocks.byId.length,
      handler:async function flat(p, job) {
        const blocks = new Uint8Array(32768), meta = new Uint8Array(32768);
        const biomes = new Uint8Array(256), height = new Uint8Array(256);
        for (let x=0; x<16; x++) {
          for (let z=0; z<16; z++) {
            for (let y=0; y<70; y++) blocks[(x<<11)|(z<<7)|y] = p.block;
            height[x*16+z] = 70;
          }
          await job.cooperate();
        }
        return {blocks,meta,biomes,height,cols:Array(256).fill(null)};
      }
    });

    ctx.classes.component('sample:Pulse', {
      pulse(dt) { this.mesh.rotation.y += dt * .3; }
    });
    ctx.classes.define('sample:Beacon', {
      extends:'engine:RuntimeEntity', components:['sample:Pulse'],
      metadata:{description:'A new solid, animated, interactable entity'},
      initialize(data={}) {
        Object.assign(this,{x:player.x+3,y:player.y,z:player.z,solid:true},data);
        this.mesh = new THREE.Group();
        const column = new THREE.Mesh(new THREE.BoxGeometry(.6,1,.6),new THREE.MeshBasicMaterial({color:0x44ddff}));
        column.position.y = .5; this.mesh.add(column);
      },
      methods:{
        animate(dt) { this.pulse(dt); },
        interact({action}) { if(action==='use') { this.emit('activated',this.runtimeId); ctx.events.emit('sample:beacon-used',{id:this.runtimeId}); } },
        serialize() { return {x:this.x,y:this.y,z:this.z}; }
      }
    });

    ctx.classes.register('sample:Portal', class extends Entity {
      constructor(data={}) {
        super(data); this.destination = data.destination || 'sample:flat';
        this.mesh = new THREE.Group(); this.w = .8; this.h = 2.8;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(.85,.12,6,16),new THREE.MeshBasicMaterial({color:0xbb55ff}));
        ring.position.y = 1.3; ring.scale.y = 1.4; this.mesh.add(ring);
        // Visual emission is not world illumination; this adds no fake light.
      }
      interact({action}) {
        if(action==='use') void ctx.dimensions.transition(this.destination).catch(error => console.warn('Portal refused:',error.message));
      }
      serialize() { return {...super.serialize(),destination:this.destination}; }
    });

    function ensureObjects(destination) {
      // Called after persisted objects restore, so saving/loading never duplicates.
      if(!ctx.entities.list().some(o=>runtime.classes.isA(o,'sample:Portal')))
        ctx.entities.spawn('sample:Portal',{x:player.x+3,y:player.y,z:player.z+3,destination});
      if(!ctx.entities.list().some(o=>runtime.classes.isA(o,'sample:Beacon')))
        ctx.entities.spawn('sample:Beacon',{x:player.x+3,y:player.y,z:player.z});
    }
    ctx.classes.register('sample:FlatDimension', class extends Dimension {
      constructor(options) {
        super(options); this.terrainTask = 'sample.flat'; this.terrainPayload = {block:stone}; this.spawn = [.5,70,.5];
      }
      onEnter() { ensureObjects('engine:overworld'); }
    });
    ctx.dimensions.create('sample:flat','sample:FlatDimension',{seed:'sample-flat-v1'});
    ensureObjects('sample:flat');
    // The dimension owns no separate renderer/physics engine; the engine's normal
    // loading, mesh workers, lighting, simulation and save paths remain in charge.
  }, {trusted:true,grants:permissions});
}
