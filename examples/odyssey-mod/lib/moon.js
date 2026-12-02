const rocketModel=require('./rocket');
const makePlanets=require('./planets');
module.exports=function(ctx,engine,returnHome,isSeated){
  const T=engine.THREE,game=engine.Game,world=engine.world,p=engine.player,sky=engine.Sky,resources=engine.Resources;
  const blocks=ctx.systems.get('engine:Blocks').byName,mesher=ctx.systems.get('engine:Mesher');
  const Dimension=ctx.classes.get('engine:RuntimeDimension'),Entity=ctx.classes.get('engine:RuntimeEntity');
  let active=false,current=null,backdrop=null,art=null;
  ctx.workers.register('odyssey.lunarTerrain',{
    category:'world',validate:p=>Number.isInteger(p.stone)&&Number.isInteger(p.surface)&&Number.isInteger(p.bedrock),
    handler:async function lunarTerrain(p,job){
      const blocks=new Uint8Array(32768),meta=new Uint8Array(32768),biomes=new Uint8Array(256),height=new Uint8Array(256);
      const hash=(x,z)=>{let n=Math.imul(x,374761393)^Math.imul(z,668265263)^71331;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
      for(let x=0;x<16;x++){
        for(let z=0;z<16;z++){
          const wx=p.cx*16+x,wz=p.cz*16+z;let h=70+3*Math.sin(wx*.027)*Math.cos(wz*.033);
          const gx=Math.floor(wx/56),gz=Math.floor(wz/56);
          for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
            const a=gx+dx,b=gz+dz,cx=a*56+hash(a,b)*40+8,cz=b*56+hash(b,a+3)*40+8,r=9+hash(a+7,b)*13,d=Math.hypot(wx-cx,wz-cz)/r;
            if(d<1.25)h+=d<.82?-7*(1-d*d):2.8*Math.exp(-Math.pow((d-1)*7,2));
          }
          const blend=Math.max(0,Math.min(1,(Math.hypot(wx,wz)-12)/12));h=Math.max(50,Math.min(82,Math.round(70+(h-70)*blend)));
          const base=(x<<11)|(z<<7);for(let y=0;y<h;y++)blocks[base|y]=y===0?p.bedrock:y>=h-3?p.surface:p.stone;
          height[x*16+z]=h;
        }await job.cooperate();
      }
      return {blocks,meta,biomes,height,cols:Array(256).fill(null)};
    }
  });
  ctx.classes.register('odyssey:Moon',class Moon extends Dimension{
    constructor(o){super(o);this.seed='odyssey-moon-v1';this.spawn=[.5,70,5.5];this.terrainTask='odyssey.lunarTerrain';this.terrainPayload={stone:blocks.stone.id,surface:blocks.andesite.id,bedrock:blocks.bedrock.id};this.decorate=false;this.samples=0;}
    onEnter(){active=true;current=this;}
    onLeave(){active=false;current=null;}
    serialize(){return {samples:this.samples};}
    restore(d){this.samples=Number.isInteger(d?.samples)?Math.max(0,Math.min(4,d.samples)):0;}
    dispose(){if(current===this){active=false;current=null;}super.dispose();}
  });
  ctx.classes.register('odyssey:Lander',class Lander extends Entity{
    constructor(d={}){super(d);this.w=.9;this.h=4.8;this.solid=true;this.mesh=new T.Group();const model=rocketModel(T);model.booster.visible=false;model.plume.visible=false;model.root.position.y=-5.6;this.mesh.add(model.root);
      const metal=new T.MeshStandardMaterial({color:0xc0c8c9,metalness:.6,roughness:.4});
      for(let i=0;i<4;i++){const a=i*Math.PI/2,leg=new T.Mesh(new T.CylinderGeometry(.07,.1,1.8,8),metal);leg.position.set(Math.sin(a)*1.2,.8,Math.cos(a)*1.2);leg.rotation.z=Math.sin(a)*.45;leg.rotation.x=Math.cos(a)*.45;this.mesh.add(leg);const foot=new T.Mesh(new T.CylinderGeometry(.36,.36,.1,12),metal);foot.position.set(Math.sin(a)*1.6,.07,Math.cos(a)*1.6);this.mesh.add(foot);}
      const mast=new T.Mesh(new T.CylinderGeometry(.035,.035,3.7,8),metal);mast.position.set(3,1.85,0);this.mesh.add(mast);const flag=new T.Mesh(new T.BoxGeometry(1.3,.8,.025),new T.MeshBasicMaterial({color:0x73d9e0}));flag.position.set(3.65,3.1,0);this.mesh.add(flag);
    }
    interact({action}){if(action==='use')returnHome();}
  });
  ctx.classes.register('odyssey:Sample',class Sample extends Entity{
    constructor(d={}){super(d);this.taken=!!d.taken;this.w=.45;this.h=.8;this.mesh=new T.Group();const stone=new T.Mesh(new T.DodecahedronGeometry(.38,0),new T.MeshStandardMaterial({color:0xb7c9ce,roughness:.8}));stone.position.y=.3;this.mesh.add(stone);const marker=new T.Mesh(new T.TorusGeometry(.5,.025,5,24),new T.MeshBasicMaterial({color:0x8ff5ed}));marker.rotation.x=Math.PI/2;marker.position.y=.08;this.mesh.add(marker);this.mesh.visible=!this.taken;}
    interact({action}){if(action==='use'&&!this.taken&&current){this.taken=true;this.mesh.visible=false;current.samples=Math.min(4,current.samples+1);engine.HUD.message('Lunar sample '+current.samples+' / 4 collected. Your survey is saved with this Moon.');}}
    bounds(){return this.taken?null:super.bounds();}
    serialize(){return {...super.serialize(),taken:this.taken};}
  });
  function prepare(){if(!ctx.discover().dimensions.some(d=>d.id==='odyssey:moon'))ctx.dimensions.create('odyssey:moon','odyssey:Moon',{});}
  function ready(){
    if(!active)return;const entities=ctx.entities.list();
    if(!entities.some(e=>e instanceof ctx.classes.get('odyssey:Lander')))ctx.entities.spawn('odyssey:Lander',{x:.5,y:70,z:.5});
    if(!entities.some(e=>e instanceof ctx.classes.get('odyssey:Sample')))for(const [x,z]of [[8,7],[-7,9],[13,-9],[-16,-4]]){
      if(world.isLoaded(x,z))ctx.entities.spawn('odyssey:Sample',{x:x+.5,y:world.getHeight(x,z),z:z+.5});
    }
    engine.HUD.message('TOUCHDOWN. Walk with WASD / stick; jump in low gravity. Aim at glowing samples and Use. O / Return to Earth is always available.');
  }
  function sync(){active=ctx.dimensions.current()==='odyssey:moon';if(!active)current=null;}
  ctx.hook('start',()=>{prepare();sync();if(active)document.getElementById('loadtext').textContent='Preparing lunar terrain and landing site…';});ctx.hook('ready',ready);
  ctx.patch('engine:Mobs','spawnTick',function(next,...a){if(!active)return next(...a);});
  for(const method of ['tick','update','toggle'])ctx.patch('engine:Weather',method,function(next,...a){if(!active&&!isSeated())return next(...a);});
  ctx.patch('engine:Environment','update',function(next,...a){const result=next(...a);if(active){for(const material of engine.Environment.materials()){material.uniforms.uAtmosphere.value=0;material.uniforms.uRain.value=0;material.uniforms.uCloudShadow.value=0;material.uniforms.uWetness.value=0;material.uniforms.uWind.value.set(0,0);}sky.fogColor.setHex(0x010207);game.scene.fog.color.copy(sky.fogColor);}return result;});
  ctx.patch('engine:HUD','update',function(next,...a){const result=next(...a);if(active)document.getElementById('mode').textContent='MOON · LOW GRAVITY · SUIT ONLINE';return result;});
  function render(next,dt){
    if(!backdrop){art=makePlanets(T);backdrop=new T.Group();art.earth.scale.setScalar(.055);art.earth.position.set(32,27,-75);art.stars.scale.setScalar(.055);art.cloudSphere.material.fog=false;art.stars.material.fog=false;art.stars.material.sizeAttenuation=false;art.stars.material.size=1;backdrop.add(art.earth,art.stars);game.scene.add(backdrop);}
    const visible=sky.group.visible,background=game.scene.background,fogColor=game.scene.fog.color.clone(),near=game.scene.fog.near,far=game.scene.fog.far,hemi=sky.hemisphere.intensity,sun=sky.directional.intensity,rain=engine.Weather.points.visible,direction=sky.directional.position.clone(),bright=sky.skyBright,day=sky.dayFactor,clear=game.renderer.getClearColor(new T.Color()).clone(),alpha=game.renderer.getClearAlpha();
    try{backdrop.visible=true;backdrop.position.copy(game.camera.position);sky.group.visible=false;game.scene.background=new T.Color(0x010207);sky.hemisphere.intensity=.28;sky.directional.intensity=1.4;sky.directional.position.set(-.7,1,.4);engine.Weather.points.visible=false;sky.skyBright=.95;sky.dayFactor=1;mesher.setSkyBrightness(.95);sky.fogColor.setHex(0x010207);game.scene.fog.color.copy(sky.fogColor);game.scene.fog.near=far*.82;game.renderer.setClearColor(0x010207);return next(dt);}
    finally{backdrop.visible=false;sky.group.visible=visible;game.scene.background=background;game.scene.fog.color.copy(fogColor);game.scene.fog.near=near;game.scene.fog.far=far;sky.hemisphere.intensity=hemi;sky.directional.intensity=sun;engine.Weather.points.visible=rain;sky.directional.position.copy(direction);sky.skyBright=bright;sky.dayFactor=day;mesher.setSkyBrightness(bright);game.renderer.setClearColor(clear,alpha);}
  }
  ctx.defer(()=>{active=false;if(backdrop)resources.disposeTree(backdrop);if(art){resources.disposeTree(art.moon);art.dispose();}});
  prepare();sync();
  return {get active(){return active;},get samples(){return current?.samples||0;},prepare,ready,sync,render};
};
