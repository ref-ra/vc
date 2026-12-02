// Planar reflection of the REAL world/player; not a flipped screen screenshot.
module.exports=function(ctx,portals,item){
  const get=n=>ctx.systems.get('engine:'+n),T=get('THREE'),Entity=ctx.classes.get('engine:RuntimeEntity'),avatar=get('Avatar'),world=get('world'),p=get('player'),inventory=get('Inventory'),hud=get('HUD');
  const normal=portals.normal,pos=e=>new T.Vector3(e.x,e.y,e.z);
  const message=text=>hud.message(text);
  ctx.classes.register('looking_glass:Mirror',class Mirror extends Entity{
    constructor(d={}){
      super(d);this.yaw=Number.isFinite(d.yaw)?Math.round(d.yaw/(Math.PI/2))*Math.PI/2:0;this.w=1.05;this.h=3;this.solid=true;
      this.mesh=new T.Group();this.mesh.rotation.y=this.yaw;
      const frame=new T.MeshLambertMaterial({color:0x8b9c72}),back=new T.MeshLambertMaterial({color:0x343e31});this.frameMaterial=frame;this.backMaterial=back;this.lightTimer=0;
      const box=(x,y,z,w,h,d,material)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),material);m.position.set(x,y,z);this.mesh.add(m);};
      box(-.97,1.5,0,.12,3,.18,frame);box(.97,1.5,0,.12,3,.18,frame);box(0,2.96,0,2.06,.10,.18,frame);box(0,.05,0,2.06,.10,.18,frame);box(0,1.5,-.07,1.9,2.9,.05,back);
      this.target=new T.WebGLRenderTarget(256,256,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true});
      this.surface=new T.Mesh(new T.PlaneGeometry(1.82,2.8),new T.ShaderMaterial({uniforms:{view:{value:this.target.texture},ready:{value:0}},vertexShader:'varying vec4 clip;void main(){clip=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=clip;}',fragmentShader:'uniform sampler2D view;uniform float ready;varying vec4 clip;void main(){vec3 c=texture2D(view,clip.xy/clip.w*.5+.5).rgb;gl_FragColor=vec4(mix(vec3(.15,.20,.22),c,ready),1.);}',side:T.FrontSide}));
      this.surface.position.set(0,1.5,.031);this.mesh.add(this.surface);this.viewCamera=new T.PerspectiveCamera();this.renders=0;
    }
    onSpawn(){this.update(1);}
    update(dt){
      this.lightTimer-=dt;if(this.lightTimer>0)return;this.lightTimer=.25;
      const x=Math.floor(this.x),y=Math.floor(this.y+1.5),z=Math.floor(this.z),day=Math.max(0,Math.min(1,get('Sky').dayFactor));
      const light=.015+.985*Math.max(world.getSky(x,y,z)/15*(.045+.955*day),world.getBlockLight(x,y,z)/15);
      this.frameMaterial.color.setHex(0x8b9c72).multiplyScalar(light);this.backMaterial.color.setHex(0x343e31).multiplyScalar(light);
    }
    bounds(){const across=Math.abs(Math.cos(this.yaw))>.5;return [this.x-(across?1.03:.11),this.y,this.z-(across?.11:1.03),this.x+(across?1.03:.11),this.y+3,this.z+(across?.11:1.03)];}
    serialize(){return {...super.serialize(),yaw:this.yaw};}
    interact({action}){
      if(action!=='attack'){message('Full-body mirror — Mine / left-click to pick it up.');return;}
      if(!get('Player').isCreative()&&inventory.addToPlayer({name:item.MIRROR,count:1})!==0){message('Inventory full. Make space to pick up this mirror.');return;}
      ctx.entities.destroy(this);
    }
    onDestroy(){this.target.dispose();}
  });
  function list(){const C=ctx.classes.get('looking_glass:Mirror');return ctx.entities.list().filter(e=>e instanceof C);}
  function place(t){
    if(!t){message('Aim at loaded ground to place a mirror.');return false;}
    if(list().length>=4){message('Four mirrors maximum. Mine an existing mirror to move it.');return false;}
    const dirs=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],d=dirs[t.face];
    if(!d||t.face===3){message('Place the mirror on the ground or beside a wall, not under a ceiling.');return false;}
    const x=t.x+d[0]+.5,z=t.z+d[2]+.5,y=t.face===2?t.y+1:t.y;
    const yaw=Math.round(Math.atan2(p.x-x,p.z-z)/(Math.PI/2))*Math.PI/2,across=Math.abs(Math.cos(yaw))>.5;
    for(let u=-1;u<=1;u++){
      const wx=Math.floor(x+(across?u:0)),wz=Math.floor(z+(across?0:u));
      if(!world.isLoaded(wx,wz)||!world.getDef(wx,y-1,wz).solid){message('Mirror needs a supported, level three-block-wide site.');return false;}
      for(let h=0;h<3;h++)if(world.getDef(wx,y+h,wz).solid||world.getDef(wx,y+h,wz).liquid){message('Mirror needs three blocks of clear height and width.');return false;}
    }
    if(Math.abs(p.x-x)<1.3&&Math.abs(p.z-z)<1.3&&p.y<y+3&&p.y+p.h>y){message('Step back before placing the mirror.');return false;}
    const a=across?[x-1.03,y,z-.11,x+1.03,y+3,z+.11]:[x-.11,y,z-1.03,x+.11,y+3,z+1.03];
    for(const e of list()){const b=e.bounds();if(a[0]<b[3]&&a[3]>b[0]&&a[1]<b[4]&&a[4]>b[1]&&a[2]<b[5]&&a[5]>b[2]){message('A mirror already occupies that space.');return false;}}
    ctx.entities.spawn('looking_glass:Mirror',{x,y,z,yaw});inventory.consumeHeld();message('Mirror placed. Stand in front and step back to see your full body.');return true;
  }
  function render({renderer,scene,camera}){
    const mirrors=list(),all=[...mirrors,...portals.list()];if(!mirrors.length)return;
    const visible=all.map(e=>e.mesh.visible),hand=avatar.hand.visible,body=avatar.root.visible;
    const target=renderer.getRenderTarget(),viewport=renderer.getViewport(new T.Vector4()),scissor=renderer.getScissor(new T.Vector4()),test=renderer.getScissorTest(),auto=renderer.autoClear;
    try{
      all.forEach(e=>e.mesh.visible=false);avatar.hand.visible=false;avatar.root.visible=true;
      renderer.autoClear=true;renderer.setScissorTest(false);camera.updateMatrixWorld(true);
      const eye=camera.getWorldPosition(new T.Vector3()),direction=camera.getWorldDirection(new T.Vector3()),up=new T.Vector3(0,1,0).transformDirection(camera.matrixWorld);
      const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      const nearest=mirrors.filter(m=>eye.clone().sub(pos(m)).dot(normal(m))>.08&&eye.distanceTo(pos(m))<48&&frustum.intersectsSphere(new T.Sphere(pos(m).add(new T.Vector3(0,1.5,0)),2))).sort((a,b)=>eye.distanceToSquared(pos(a))-eye.distanceToSquared(pos(b))).slice(0,2);
      for(const m of nearest){
        const n=normal(m),origin=pos(m).addScaledVector(n,.031),plane=new T.Plane().setFromNormalAndCoplanarPoint(n,origin),c=m.viewCamera;
        const size=renderer.getDrawingBufferSize(new T.Vector2()),w=Math.min(get('TouchControls').enabled?320:512,size.x),h=Math.max(1,Math.round(w*size.y/size.x));if(m.target.width!==w||m.target.height!==h)m.target.setSize(w,h);
        c.copy(camera,false);c.position.copy(eye).addScaledVector(n,-2*plane.distanceToPoint(eye));c.up.copy(up).reflect(n);c.lookAt(c.position.clone().add(direction.clone().reflect(n)));c.updateMatrixWorld(true);c.projectionMatrix.copy(camera.projectionMatrix);portals.clipCamera(c,{x:origin.x,y:origin.y,z:origin.z,yaw:m.yaw});
        renderer.setRenderTarget(m.target);renderer.clear();renderer.render(scene,c);m.surface.material.uniforms.ready.value=1;m.renders++;
      }
    }finally{all.forEach((e,i)=>e.mesh.visible=visible[i]);avatar.hand.visible=hand;avatar.root.visible=body;renderer.setRenderTarget(target);renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(test);renderer.autoClear=auto;}
  }
  return {list,place,render};
};
