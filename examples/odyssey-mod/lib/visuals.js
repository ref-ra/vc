const rocketModel=require('./rocket');
const makePlanets=require('./planets');
const {sample,smooth}=require('./timeline');
module.exports=function(T,game,avatar,resources){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(58,1,.08,7000),planets=makePlanets(T);
  scene.add(planets.earth,planets.moon,planets.stars);
  const sun=new T.DirectionalLight(0xfff1d8,2.4);sun.position.set(-700,350,650);scene.add(sun,new T.AmbientLight(0x8495ba,.15));
  const ship=rocketModel(T),groundShip=rocketModel(T),separated=rocketModel(T);scene.add(ship.root,separated.root);separated.capsule.visible=false;separated.plume.visible=false;
  const worldGroup=new T.Group();worldGroup.visible=false;worldGroup.add(groundShip.root);game.scene.add(worldGroup);
  function exhaust(){
    const seed=new Float32Array(240*3);for(let i=0;i<240;i++)seed.set([Math.sin(i*143.3)*.8,((i*73)%241)/241,Math.cos(i*93.7)*.8],i*3);
    const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(seed,3));
    const material=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:{value:0},power:{value:0}},vertexShader:'uniform float time;uniform float power;varying float life;void main(){float q=fract(position.y+time*.65);life=(1.-q)*power;vec3 p=vec3(position.x*(.3+q*4.),-q*19.,position.z*(.3+q*4.));vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp((15.+q*80.)*100./max(1.,-mv.z),1.,120.);}',fragmentShader:'varying float life;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;vec3 c=mix(vec3(.58,.65,.72),vec3(1.,.62,.18),pow(life,3.));gl_FragColor=vec4(c,pow(1.-d,2.)*life*.5);}'});
    const points=new T.Points(geometry,material);points.frustumCulled=false;return points;
  }
  const groundExhaust=exhaust(),spaceExhaust=exhaust();groundShip.root.add(groundExhaust);ship.root.add(spaceExhaust);
  const cockpit=new T.Group();camera.add(cockpit);scene.add(camera);
  const metal=new T.MeshBasicMaterial({color:0x111f2b}),trim=new T.MeshBasicMaterial({color:0x69b8c6});
  const bar=(x,y,z,w,h,d,m=metal)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);cockpit.add(o);return o;};
  bar(0,-.63,-1.35,1.8,.3,.2);bar(-.75,0,-1.35,.055,1.3,.08);bar(.75,0,-1.35,.055,1.3,.08);bar(0,.62,-1.35,1.55,.07,.08);bar(-.48,-.49,-1.23,.3,.025,.03,trim);bar(.48,-.49,-1.23,.3,.025,.03,trim);
  for(let i=0;i<12;i++){bar(-.6+i*.11,-.55,-1.23,.035,.02,.02,new T.MeshBasicMaterial({color:i%3?0x5bdbdb:0xf2b86f}));}
  cockpit.visible=false;
  const overlayScene=new T.Scene(),overlayCamera=new T.Camera();
  const overlay=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,uniforms:{cloud:{value:0},dark:{value:0},time:{value:0}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform float cloud;uniform float dark;uniform float time;varying vec2 vUv;void main(){float n=.92+.08*sin(vUv.x*19.+time)*sin(vUv.y*17.-time*.3);float d=dark*pow(vUv.y,2.);float c=cloud*(n+(1.-n)*cloud);gl_FragColor=vec4(mix(vec3(.005,.015,.035),vec3(.86,.93,1.),c/max(.001,c+d)),max(c,d));}'}));overlayScene.add(overlay);
  let disposed=false;
  function frame(time,view,anchor,activeFlight,calm){
    const s=sample(time),point=new T.Vector3(...s.position),next=new T.Vector3(...sample(Math.min(110,time+.15)).position),nose=s.space?next.sub(point).normalize():new T.Vector3(0,1,0);
    if(nose.lengthSq()<.001)nose.set(.04,0,-1);if(s.space)nose.lerp(new T.Vector3(.04,0,-1),smooth(88,110,time)).normalize();
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),nose),power=activeFlight?s.throttle:0;
    ship.root.position.copy(point);ship.root.quaternion.copy(q);ship.update(time,power,s.stage);
    groundShip.root.position.set(anchor.x,anchor.y+Math.max(0,s.position[1]),anchor.z);groundShip.update(time,power,1);
    for(const points of [groundExhaust,spaceExhaust]){points.material.uniforms.time.value=time;points.material.uniforms.power.value=power;points.visible=power>0;}
    spaceExhaust.position.y=s.stage===2?5.7:0;
    const separation=sample(38).position;separated.root.visible=time>=38&&time<49;separated.root.position.set(separation[0]+(time-38)*2,separation[1]-(time-38)*4,separation[2]+(time-38)*2);separated.root.rotation.z=(time-38)*.2;
    planets.stars.material.opacity=s.stars;planets.cloudSphere.rotation.y=2.1+time*.0015;scene.background=new T.Color().setRGB(.035*(1-s.stars),.08*(1-s.stars),.18*(1-s.stars));
    const position=s.space?point:groundShip.root.position,eye=new T.Vector3(),target=new T.Vector3();camera.up.set(0,1,0);
    if(view==='cockpit'){
      eye.copy(position).addScaledVector(s.space?nose:new T.Vector3(0,1,0),8.25);target.copy(eye).addScaledVector(s.space?nose:new T.Vector3(0,1,.1).normalize(),100);camera.up.set(0,0,-1).applyQuaternion(s.space?q:new T.Quaternion());
    }else if(view==='earth'&&s.space){eye.copy(point).add(new T.Vector3(0,6,0));target.copy(planets.earth.position);}
    else if(!s.space){eye.copy(position).add(new T.Vector3(17+s.position[1]*.05,14+s.position[1]*.1,24+s.position[1]*.025));target.copy(position).add(new T.Vector3(0,2,0));}
    else{
      const approach=smooth(77,88,time);eye.copy(point).add(new T.Vector3(27,14,-42+87*approach));target.copy(point).add(new T.Vector3(0,-9,18-63*approach));
      const reveal=smooth(26,33,time)*(1-smooth(38,47,time));eye.lerp(new T.Vector3(360,210,550),reveal);target.lerp(new T.Vector3(-100,-210,0),reveal);
    }
    if(!calm&&activeFlight&&time<14){const shake=.018*smooth(0,3,time)*(1-smooth(10,14,time));eye.x+=Math.sin(time*47)*shake;eye.y+=Math.sin(time*39)*shake;}
    camera.position.copy(eye);camera.lookAt(target);camera.updateMatrixWorld(true);cockpit.visible=view==='cockpit';ship.root.visible=view!=='cockpit'&&view!=='earth';
    overlay.material.uniforms.cloud.value=s.cloud;overlay.material.uniforms.dark.value=s.space?0:smooth(6,14,time)*.75;overlay.material.uniforms.time.value=time;
    return s;
  }
  function render(renderer,time,view,anchor,activeFlight,calm,rocket,output=null){
    if(disposed)throw new Error('Flight visuals have been disposed');
    const oldTarget=renderer.getRenderTarget(),viewport=renderer.getViewport(new T.Vector4()),scissor=renderer.getScissor(new T.Vector4()),test=renderer.getScissorTest(),auto=renderer.autoClear,color=renderer.getClearColor(new T.Color()).clone(),alpha=renderer.getClearAlpha();
    const hand=avatar.hand.visible,body=avatar.root.visible,rocketVisible=rocket?.mesh.visible;
    const s=frame(time,view,anchor,activeFlight,calm);
    try{
      const w=output?output.width:renderer.domElement.width,h=output?output.height:renderer.domElement.height;
      camera.aspect=w/h;cockpit.scale.x=Math.min(1,camera.aspect/1.3);camera.updateProjectionMatrix();renderer.setRenderTarget(output);renderer.setViewport(0,0,output?w:w/renderer.getPixelRatio(),output?h:h/renderer.getPixelRatio());renderer.setScissorTest(false);renderer.autoClear=true;renderer.setClearColor(0x01040a,1);renderer.clear();
      avatar.hand.visible=avatar.root.visible=false;if(rocket)rocket.mesh.visible=false;
      if(s.space)renderer.render(scene,camera);
      else{
        worldGroup.visible=true;cockpit.visible=false;renderer.render(game.scene,camera);
        if(view==='cockpit'){cockpit.visible=true;const background=scene.background;try{scene.background=null;ship.root.visible=false;planets.earth.visible=planets.moon.visible=planets.stars.visible=false;renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,camera);}finally{scene.background=background;planets.earth.visible=planets.moon.visible=planets.stars.visible=true;}}
      }
      renderer.autoClear=false;renderer.render(overlayScene,overlayCamera);
    }finally{
      worldGroup.visible=false;avatar.hand.visible=hand;avatar.root.visible=body;if(rocket)rocket.mesh.visible=rocketVisible;
      renderer.setRenderTarget(oldTarget);renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(test);renderer.autoClear=auto;renderer.setClearColor(color,alpha);
    }
    return s;
  }
  return {scene,camera,planets,ship,groundShip,worldGroup,separated,overlay,frame,render,get disposed(){return disposed;},dispose(){if(disposed)return;disposed=true;resources.disposeTree(worldGroup);resources.disposeTree(scene);resources.disposeTree(overlayScene);planets.dispose();}};
};
