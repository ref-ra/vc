// Native named inventory stacks without allocating unstable Uint8 terrain IDs.
module.exports=function(ctx){
  const get=n=>ctx.systems.get('engine:'+n),items=get('Items'),atlas=get('Atlas'),player=get('player'),inventory=get('Inventory'),screens=get('Screens');
  const GUN='looking_glass_portal_gun',MIRROR='looking_glass_mirror';
  if(items.get(GUN)||items.get(MIRROR))throw Error('Looking Glass item names already registered.');
  const owned=[items.define(GUN,{displayName:'Portal Gun · Blue / Orange',type:'weapon',stack:1,tex:'iron_ingot',creativeTab:'tools'}),items.define(MIRROR,{displayName:'Full-body Mirror Block',stack:16,tex:'glass',creativeTab:'blocks'})];
  const icons={};
  for(const name of [GUN,MIRROR]){
    const cv=document.createElement('canvas');cv.width=cv.height=48;const c=cv.getContext('2d');
    if(name===GUN){
      c.fillStyle='#161f27';c.fillRect(15,23,10,18);c.fillRect(5,13,35,16);c.fillStyle='#e5eddf';c.fillRect(5,13,25,12);c.fillStyle='#415360';c.fillRect(27,12,14,16);c.fillStyle='#55deff';c.fillRect(10,11,15,4);c.fillStyle='#ffac50';c.fillRect(33,15,6,10);c.fillStyle='#89a0ac';c.fillRect(16,30,7,8);
    }else{
      c.fillStyle='#4c5847';c.fillRect(8,3,32,41);c.fillStyle='#d9dab6';c.fillRect(11,5,26,36);c.fillStyle='#8ab1bd';c.fillRect(14,8,20,30);c.fillStyle='#d5ece8';c.beginPath();c.moveTo(14,8);c.lineTo(34,8);c.lineTo(14,30);c.fill();c.fillStyle='#adbda2';c.fillRect(5,42,38,3);
    }
    icons[name]=cv.toDataURL();
  }
  const world=get('world');
  const entities=get('Entities'),avatar=get('Avatar'),hud=get('HUD'),dimensions=window.VoxelRuntime.dimensions.records;
  // Disable is non-destructive to native save validity. Convert only owned live
  // stacks, not unrelated items or disk saves. Keep the ZIP with modded backups.
  ctx.defer(()=>{
    const seen=new WeakSet(),fallback={[GUN]:'iron_ingot',[MIRROR]:'glass'};
    function clean(value){
      if(!value||typeof value!=='object'||ArrayBuffer.isView(value)||seen.has(value))return;seen.add(value);
      if(Object.hasOwn(fallback,value.name)){value.name=fallback[value.name];delete value.dur;}
      if(Array.isArray(value)&&typeof value[0]==='number')return;
      if(value instanceof Map){for(const v of value.values())clean(v);}else for(const v of Object.values(value))clean(v);
    }
    for(const v of [player.inventory,player.offhand,screens.craft2,screens.craft9,screens.cursor,screens.containers])clean(v);
    for(const c of world.chunks.values())clean(c.tiles);
    for(const c of world.stored.values())clean(c.tiles);
    for(const d of dimensions.values()){clean(d.save);d.objects=d.objects.filter(o=>!o.classId.startsWith('looking_glass:'));}
    for(const e of entities.list)if(e.kind==='item'&&fallback[e.stack.name]){e.stack.name=fallback[e.stack.name];e.mesh.geometry.dispose();e.mesh.geometry=entities.itemGeometry(e.stack.name,e.x,e.y,e.z);}
    for(const it of owned){if(items.byName[it.name]===it)delete items.byName[it.name];const i=items.list.indexOf(it);if(i>=0)items.list.splice(i,1);}
    avatar.heldName=avatar.offName=null;hud.refreshHotbar();if(screens.isOpen())screens.render();
  });
  ctx.patch('engine:Atlas','getIcon',(next,name)=>icons[name]||next(name));
  const builder=new (ctx.classes.get('engine:MeshBuilder'))(),mesher=get('Mesher');
  ctx.patch('engine:Entities','itemGeometry',function(next,name,x,y,z){
    if(name!==GUN&&name!==MIRROR)return next(name,x,y,z);
    builder.reset();builder.environment=false;builder.setBlock({wind:0,wetness:0,emission:0,emissionColor:[0,0,0]},0);
    const sky=world.getSky(Math.floor(x),Math.floor(y),Math.floor(z)),light=world.getBlockLight(Math.floor(x),Math.floor(y),Math.floor(z)),cl=Array.from({length:4},()=>[sky,light,3]),tile=atlas.index('snow');
    function box(x,y,z,w,h,d,color){const tint=new (get('THREE').Color)(color).toArray();for(let f=0;f<6;f++)mesher.emitFace(builder,f,x-w/2,y-h/2,z-d/2,x+w/2,y+h/2,z+d/2,tile,cl,tint,[.8,.8,1,.6,.9,.9][f],null,false);}
    if(name===GUN){box(0,.08,-.08,.19,.17,.42,'#dce5da');box(0,-.08,.04,.09,.25,.11,'#39424c');box(0,.08,-.32,.15,.14,.14,'#3b4b56');box(0,.165,-.13,.06,.035,.19,'#53cbec');box(0,.08,-.399,.10,.09,.012,'#ee9b45');}
    else{box(0,.15,0,.36,.54,.06,'#a9b597');box(0,.15,-.035,.30,.47,.012,'#8bb2c1');box(0,-.13,0,.43,.035,.11,'#4a5d47');}
    return builder.toGeometry();
  });
  function give(){
    if(!get('Game').running||!get('Game').ready)return false;
    const messages=[];
    for(const [name,count]of [[GUN,1],[MIRROR,4]]){
      if(player.inventory.some(s=>s?.name===name)||player.offhand.some(s=>s?.name===name))continue;
      const left=inventory.addToPlayer({name,count});if(left)messages.push(name===GUN?'gun':'mirrors');
    }
    get('HUD').message(messages.length?'Inventory full: make room, then tap Get items again.':'Portal gun + mirrors are in your inventory. Select the gun; Mine = blue, Use = orange.');return !messages.length;
  }
  return {GUN,MIRROR,give,owned,icons};
};
