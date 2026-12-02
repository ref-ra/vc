// One-hop, perspective-correct portals in the current active world.
module.exports = function(ctx) {
  const get=n=>ctx.systems.get('engine:'+n), T=get('THREE'), p=get('player'), world=get('world'), physics=get('Physics');
  const Entity=ctx.classes.get('engine:RuntimeEntity');
  const normal=a=>new T.Vector3(Math.sin(a.yaw),0,Math.cos(a.yaw));
  const pos=a=>new T.Vector3(a.x,a.y,a.z);
  const rotation=(a,b)=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),b.yaw-a.yaw+Math.PI);
  const map=(v,a,b)=>v.clone().sub(pos(a)).applyQuaternion(rotation(a,b)).add(pos(b));
  const local=(v,a)=>v.clone().sub(pos(a)).applyAxisAngle(new T.Vector3(0,1,0),-a.yaw);
  ctx.classes.register('looking_glass:Portal',class Portal extends Entity {
    constructor(d={}) {
      super(d);this.yaw=Number.isFinite(d.yaw)?d.yaw:0;this.slot=d.slot===1?1:0;this.w=1.5;this.h=3.5;
      this.mesh=new T.Group();this.mesh.rotation.y=this.yaw;
      const material=new T.MeshBasicMaterial({color:this.slot?0xffaa48:0x47e8ff});
      const bar=(x,y,w,h)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,.18),material);m.position.set(x,y,0);this.mesh.add(m);};
      bar(-1.55,1.75,.18,3.7);bar(1.55,1.75,.18,3.7);bar(0,3.55,3.25,.18);bar(0,-.05,3.25,.12);
      this.target=new T.WebGLRenderTarget(512,512,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true});
      const shader=new T.ShaderMaterial({uniforms:{view:{value:this.target.texture}},vertexShader:'varying vec4 clip; void main(){clip=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=clip;}',fragmentShader:'uniform sampler2D view; varying vec4 clip; void main(){vec2 uv=clip.xy/clip.w*.5+.5;gl_FragColor=texture2D(view,uv);}',side:T.FrontSide});
      this.surface=new T.Mesh(new T.PlaneGeometry(3,3.5),shader);this.surface.position.y=1.75;this.mesh.add(this.surface);
      // Back is explicitly solid-colored, not a misleading reversed destination view.
      const back=new T.Mesh(new T.PlaneGeometry(3,3.5),new T.MeshBasicMaterial({color:0x101a2b,side:T.BackSide}));back.position.y=1.75;this.mesh.add(back);
      this.viewCamera=new T.PerspectiveCamera();this.renders=0;
    }
    bounds(){return [this.x-.01,this.y,this.z-.01,this.x+.01,this.y+.01,this.z+.01];}
    serialize(){return {...super.serialize(),yaw:this.yaw,slot:this.slot};}
    onDestroy(){this.target.dispose();}
  });
  function list(){return ctx.entities.list().filter(e=>e instanceof ctx.classes.get('looking_glass:Portal')).sort((a,b)=>a.slot-b.slot);}
  // A whole aperture, supported front approach and exit: never carve someone's world.
  function safeSite(x,z){
    x=Math.floor(x)+.5;z=Math.floor(z)+.5;if(!world.isLoaded(Math.floor(x),Math.floor(z)))return null;
    const y=world.getHeight(Math.floor(x),Math.floor(z));
    if(y<2)return null;
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
      if(!world.isLoaded(Math.floor(x+dx),Math.floor(z+dz)))return null;
      const ground=world.getDef(Math.floor(x+dx),y-1,Math.floor(z+dz));if(!ground.solid||ground.liquid)return null;
      for(let dy=0;dy<4;dy++){const b=world.getDef(Math.floor(x+dx),y+dy,Math.floor(z+dz));if(b.solid||b.liquid)return null;}
    }
    return {x,y,z};
  }
  let previous=null,cooldown=0;
  function reset(){previous=null;cooldown=0;}
  function place(slot,site){
    const pair=list(),other=pair.find(e=>e.slot!==slot);
    if(other&&Math.hypot(site.x-other.x,site.z-other.z)<3.5&&Math.abs(site.y-other.y)<4)return false;
    const old=pair.find(e=>e.slot===slot);
    const next=ctx.entities.spawn('looking_glass:Portal',{...site,slot});
    if(old)ctx.entities.destroy(old);reset();return next;
  }
  function crossing(a,from,to,margin=0,threshold=0){
    const f=local(from,a),t=local(to,a);f.z-=threshold;t.z-=threshold;if(f.z<=0||t.z>0)return null;
    const ratio=f.z/(f.z-t.z),hit=f.clone().lerp(t,ratio);
    if(Math.abs(hit.x)>1.5-margin||hit.y<0||hit.y>3.5)return null;
    return {ratio,point:from.clone().lerp(to,ratio)};
  }
  function traverse(dt){
    const now=new T.Vector3(p.x,p.y,p.z),pair=list();cooldown=Math.max(0,cooldown-dt);
    if(previous&&cooldown===0&&!p.dead&&pair.length===2&&previous.distanceTo(now)<5){
      for(const a of pair){const b=pair.find(e=>e!==a),hit=crossing(a,previous,now,p.w+.03,.5);if(!hit||hit.point.y-a.y+p.h>3.5)continue;
        const dest=map(now,a,b),n=normal(b);const depth=local(dest,b).z;dest.addScaledVector(n,.58-depth);
        const probe={...p,x:dest.x,y:dest.y,z:dest.z};
        const loaded=[-p.w,p.w].every(dx=>[-p.w,p.w].every(dz=>world.isLoaded(Math.floor(dest.x+dx),Math.floor(dest.z+dz))));
        const liquid=[-p.w,p.w].some(dx=>[-p.w,p.w].some(dz=>[.05,p.h*.5,p.h-.05].some(dy=>world.getDef(Math.floor(dest.x+dx),Math.floor(dest.y+dy),Math.floor(dest.z+dz)).liquid)));
        if(!loaded||liquid||physics.intersects(probe)||!world.getDef(Math.floor(dest.x),Math.floor(dest.y-.1),Math.floor(dest.z)).solid){
          const front=hit.point.clone().addScaledVector(normal(a),p.w+.12);Object.assign(p,{x:front.x,z:front.z,vx:0,vz:0});get('HUD').message('Portal exit blocked or not loaded. Clear the exit or shoot a new portal.');cooldown=.4;break;
        }
        const v=new T.Vector3(p.vx,p.vy,p.vz).applyQuaternion(rotation(a,b));
        Object.assign(p,{x:dest.x,y:dest.y,z:dest.z,vx:v.x,vy:v.y,vz:v.z,yaw:p.yaw+b.yaw-a.yaw+Math.PI,fallStart:dest.y});cooldown=.25;break;
      }
    }
    previous=new T.Vector3(p.x,p.y,p.z);
  }
  // Oblique near-plane clipping works even for the game's custom terrain shaders.
  function clipCamera(camera,b){
    const plane=new T.Plane().setFromNormalAndCoplanarPoint(normal(b),pos(b).addScaledVector(normal(b),.015));
    plane.applyMatrix4(camera.matrixWorldInverse);
    const c=new T.Vector4(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant),m=camera.projectionMatrix.elements;
    const q=new T.Vector4((Math.sign(c.x)+m[8])/m[0],(Math.sign(c.y)+m[9])/m[5],-1,(1+m[10])/m[14]);
    c.multiplyScalar(2/c.dot(q));m[2]=c.x;m[6]=c.y;m[10]=c.z+1;m[14]=c.w;camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  function render({renderer,scene,camera}){
    const pair=list();if(pair.length!==2)return;
    const saved=pair.map(e=>e.mesh.visible),target=renderer.getRenderTarget(),viewport=renderer.getViewport(new T.Vector4()),scissor=renderer.getScissor(new T.Vector4()),test=renderer.getScissorTest(),auto=renderer.autoClear;
    const avatar=get('Avatar'),hand=avatar.hand.visible,root=avatar.root.visible;
    try{
      pair.forEach(e=>e.mesh.visible=false);avatar.hand.visible=false;avatar.root.visible=false;
      renderer.autoClear=true;renderer.setScissorTest(false);
      camera.updateMatrixWorld();
      const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      for(const a of pair){const b=pair.find(e=>e!==a);if(local(camera.position,a).z<=.02||camera.position.distanceTo(pos(a))>80||!frustum.intersectsSphere(new T.Sphere(pos(a).add(new T.Vector3(0,1.75,0)),2.5)))continue;
        const size=renderer.getDrawingBufferSize(new T.Vector2()),w=Math.min(get('TouchControls').enabled?320:512,size.x),h=Math.max(1,Math.round(w*size.y/size.x));if(a.target.width!==w||a.target.height!==h)a.target.setSize(w,h);
        const c=a.viewCamera;c.copy(camera,false);c.position.copy(map(camera.position,a,b));c.quaternion.copy(rotation(a,b)).multiply(camera.quaternion);c.updateMatrixWorld(true);c.projectionMatrix.copy(camera.projectionMatrix);clipCamera(c,b);
        renderer.setRenderTarget(a.target);renderer.clear();renderer.render(scene,c);a.renders++;
      }
    }finally{pair.forEach((e,i)=>e.mesh.visible=saved[i]);avatar.hand.visible=hand;avatar.root.visible=root;renderer.setRenderTarget(target);renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(test);renderer.autoClear=auto;}
  }
  return {list,place,map,normal,rotation,local,crossing,traverse,render,reset,safeSite,clipCamera};
};
