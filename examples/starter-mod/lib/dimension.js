module.exports = function(ctx) {
  const Dimension=ctx.classes.get('engine:RuntimeDimension');
  const stone=ctx.systems.get('engine:Blocks').byName.stone.id;
  const grass=ctx.systems.get('engine:Blocks').byName.grass_block.id;
  ctx.workers.register('starter.terrain',{
    category:'world',
    validate:p=>Number.isInteger(p.stone)&&Number.isInteger(p.grass),
    handler:async function terrain(p,job) {
      const blocks=new Uint8Array(32768),meta=new Uint8Array(32768),biomes=new Uint8Array(256),height=new Uint8Array(256);
      for(let x=0;x<16;x++) {
        for(let z=0;z<16;z++) {
          for(let y=0;y<69;y++)blocks[(x<<11)|(z<<7)|y]=p.stone;
          blocks[(x<<11)|(z<<7)|69]=p.grass; height[x*16+z]=70;
        }
        await job.cooperate();
      }
      return {blocks,meta,biomes,height,cols:Array(256).fill(null)};
    }
  });
  ctx.classes.register('starter:Pocket',class Pocket extends Dimension {
    constructor(options) { super(options); this.spawn=[.5,70,.5]; this.terrainTask='starter.terrain'; this.terrainPayload={stone,grass}; }
  });
};
