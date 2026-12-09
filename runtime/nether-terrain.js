/* Native Nether terrain worker: existing block IDs and 128-high storage.
   Keep worker-safe: no DOM, world mutation, or cross-chunk writes. */
async function netherTerrainJob(p,job){
  const blocks=new Uint8Array(32768),meta=new Uint8Array(32768),biomes=new Uint8Array(256),height=new Uint8Array(256);
  const noise=new Noise(p.seed+':nether');
  for(let x=0;x<16;x++){
    for(let z=0;z<16;z++){
      const wx=p.cx*16+x,wz=p.cz*16+z,base=(x<<11)|(z<<7),safe=Math.hypot(wx,wz)<24;
      const h=Math.hypot(wx,wz)<10?49:Math.floor(42+noise.noise2(wx*.035,wz*.035)*8+noise.noise2(wx*.09,wz*.09)*3);
      const roof=94+Math.floor(noise.noise2(wx*.027+400,wz*.027)*5);
      const region=noise.noise2(wx*.006+830,wz*.006-210),dark=region<-.16,vault=region>.16;
      const spire=!safe&&dark&&noise.noise2(wx*.12,wz*.12)>.46?Math.floor(5+noise.noise2(wx*.05+53,wz*.05)*9):0;
      const pendant=!safe&&vault&&noise.noise2(wx*.16+71,wz*.16-29)>.38?2+Math.floor((noise.noise2(wx*.1,wz*.1)+1)*3):0;
      for(let y=0;y<128;y++){
        if(y===0||y===127)blocks[base|y]=B.bedrock;
        else if(y<=h||y>=roof){
          const crust=!safe&&dark&&y>h-3&&y<=h;
          blocks[base|y]=crust?B.obsidian:B.netherrack;
          if(y===roof&&((wx*17+wz*31)&31)===0)blocks[base|y]=B.glowstone;
          // Mineable gold seams beneath the vault, not a cosmetic surface tint.
          if(!safe&&y>h-8&&y<h-2&&((wx*73+wz*37+y*19)&127)===0)blocks[base|y]=B.gold_ore;
        }else if(y<39)blocks[base|y]=B.lava;
        else if(spire>0&&y<=h+spire)blocks[base|y]=B.obsidian;
        else if(pendant>0&&y>=roof-pendant)blocks[base|y]=y===roof-pendant?B.glowstone:B.netherrack;
      }
      biomes[x*16+z]=BIO_DESERT;height[x*16+z]=roof;
    }
    await job.cooperate();
  }
  return {blocks,meta,biomes,height,cols:Array(256).fill(null)};
}
