module.exports=function(E,W,G){
 const T=E.THREE,group=new T.Group();E.Game.scene.add(group);group.visible=false;
 const points=[];let s=7381;const rand=()=>{s=Math.imul(s,1664525)+1013904223|0;return (s>>>0)/4294967296;};for(let i=0;i<700;i++){const a=rand()*Math.PI*2,z=rand()*2-1,r=Math.sqrt(1-z*z);points.push(r*Math.cos(a)*400,z*400,r*Math.sin(a)*400);}
 const stars=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(points,3)),new T.PointsMaterial({color:0xbfd4e8,size:1.5,sizeAttenuation:false,fog:false,depthWrite:false}));stars.frustumCulled=false;group.add(stars);
 const sun=new T.Mesh(new T.SphereGeometry(7,8,6),new T.MeshBasicMaterial({color:0xffe8b5,fog:false}));group.add(sun);
 const ambient=new T.AmbientLight(0xffffff,.36),directional=new T.DirectionalLight(0xfff4df,1);group.add(ambient,directional);
 const rainData=new Float32Array(128*6),rainGeometry=new T.BufferGeometry();rainGeometry.setAttribute('position',new T.BufferAttribute(rainData,3).setUsage(T.DynamicDrawUsage));const rain=new T.LineSegments(rainGeometry,new T.LineBasicMaterial({color:0x9fbfdd,transparent:true,opacity:.45,depthWrite:false}));rain.frustumCulled=false;group.add(rain);
 const cloudGroup=new T.Group();group.add(cloudGroup);const cloudMat=new T.MeshLambertMaterial({color:0xc8d7df,transparent:true,opacity:.32,side:T.DoubleSide,depthWrite:false});const cloudGeo=new T.PlaneGeometry(12,10);
 for(let f=0;f<6;f++)for(let i=0;i<12;i++){const u=(rand()-.5)*W.state.config.size*.9,v=(rand()-.5)*W.state.config.size*.9,at=W.state.kernel.point(f,u,v,12+rand()*4),mesh=new T.Mesh(cloudGeo,cloudMat);mesh.position.fromArray(at);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(...W.state.kernel.normal(at)));cloudGroup.add(mesh);}
 const sunDir=new T.Vector3();
 function render(next,dt){const game=E.Game,p=E.player,scene=game.scene,sky=E.Sky,renderer=game.renderer;
  const prior={background:scene.background,fog:scene.fog,sky:sky.group.visible,rain:E.Weather.points.visible,hemi:sky.hemisphere.visible,dir:sky.directional.visible,color:renderer.getClearColor(new T.Color()).clone(),alpha:renderer.getClearAlpha()};
  const phase=W.state.time/24000*Math.PI*2;sunDir.set(Math.cos(phase),Math.sin(phase),.3).normalize();sun.position.copy(sunDir).multiplyScalar(Math.max(450,W.state.config.size*2));directional.position.copy(sunDir);const n=new T.Vector3(...W.state.kernel.normal([p.x,p.y,p.z])),day=Math.max(.04,n.dot(sunDir));ambient.intensity=.2+day*.2;directional.intensity=.8;W.material.uniforms.uSkyBright.value=.25+day*.75;
  const eye=G.eye();stars.position.fromArray(eye);const depth=Math.max(0,W.state.kernel.sdf(eye)),near=35+depth*8,far=100+depth*18;
  const fog=new T.Fog(p.headInWater?0x142b46:0x060c16,p.headInWater?1:near,p.headInWater?22:far);
  rain.visible=!!W.state.weather&&W.state.config.weather&&!p.headInWater;const up=G.state.up,forward=G.state.forward,right=forward.clone().cross(up).normalize();for(let i=0;i<128;i++){const a=i*6,px=Math.sin(i*19.23)*10,pz=Math.cos(i*17.12)*10,h=((i*.37-W.state.time*.06)%12+12)%12,pos=new T.Vector3(...eye).addScaledVector(right,px).addScaledVector(forward,pz).addScaledVector(up,h);rainData[a]=pos.x;rainData[a+1]=pos.y;rainData[a+2]=pos.z;pos.addScaledVector(up,-.7);rainData[a+3]=pos.x;rainData[a+4]=pos.y;rainData[a+5]=pos.z;}rainGeometry.attributes.position.needsUpdate=true;
  try{group.visible=true;scene.background=new T.Color(0x010207);scene.fog=fog;sky.group.visible=false;sky.hemisphere.visible=false;sky.directional.visible=false;E.Weather.points.visible=false;renderer.setClearColor(0x010207);return next(dt);}
  finally{group.visible=false;scene.background=prior.background;scene.fog=prior.fog;sky.group.visible=prior.sky;sky.hemisphere.visible=prior.hemi;sky.directional.visible=prior.dir;E.Weather.points.visible=prior.rain;renderer.setClearColor(prior.color,prior.alpha);}
 }
 function dispose(){E.Resources.disposeTree(group);}
 return {render,dispose};
};
